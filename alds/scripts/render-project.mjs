#!/usr/bin/env node
// Render a saved Workbench project file (the JSON from Export JSON, or one in alds/projects/) from a terminal,
// through the Workbench's `Main` composition and with the same arguments as the Workbench's Export button.
//
//   node alds/scripts/render-project.mjs alds/projects/alds-zero-can-spin.json                  # MP4 · H.264
//   node alds/scripts/render-project.mjs my-project.json --scale=0.5                            # quick half-size draft
//   node alds/scripts/render-project.mjs my-project.json --format=prores                        # MOV · ProRes 4444 with alpha
//   node alds/scripts/render-project.mjs my-project.json --format=png-seq                       # PNG sequence with alpha
//   node alds/scripts/render-project.mjs my-project.json --format=still --frame=45              # one PNG frame
//   node alds/scripts/render-project.mjs other/promo.json --name=client-b-promo                 # output name of your choice
//   node alds/scripts/render-project.mjs alds/projects/scenes/proof-c-two-scenes.json           # a project made of scenes
//
// Scenes (alds/scenes/, Phase 3B.0): a project can hold scene instances in place of clips. They are turned into
// ordinary tracks and clips here, before any check reads the project, so the checks below (missing files, WebGL
// policy, output protection) and the composition see the scenes' contents. The files and cards a scene needs
// are checked first. The events and sound cues of each instance are printed and written to <name>-scenes.json.
// An instance with "sound": "regenerate" has its sounds made again for its timing (python3 + numpy) into this
// render's own copy of public/; the committed sound files are never written.
//
// Output: alds/out/projects/<file name>.mp4 (or -alpha.mov, -alpha-png/, .png). For a video it also writes
// <file name>-sheet.jpg (8 frames; -sheet-alpha.jpg for ProRes) and prints what ffprobe found (if ffmpeg is
// installed). An MP4's sound start is corrected like in the Workbench export (workbench/scripts/audio-sync.mjs).
// The output is named after the project file, so two files with the same name in different folders have the
// same output: --name=<name> gives one of them its own.
//
// Nothing is written to those paths until the render and its sound correction have finished: the job works in
// <output>-rendering/ (workbench/scripts/render-output.mjs) and moves the finished file or folder into place at
// the end. A render that is refused, fails or is interrupted therefore leaves the previous output as it was,
// and a second render of the same output is refused while the first is running. After Ctrl-C the working
// folder is removed at once; after a kill or a crash the next render here removes it.
// Before anything renders, sound / video / image clips whose file is not in workbench/public/ are listed.
// Same render policy as the other scripts: a project with a WebGL card renders in one browser tab and only
// while no other render runs (workbench/scripts/render-slots.mjs).
// Needs workbench dependencies (cd workbench && npm install); ffmpeg/ffprobe only for the summary and sheet.
// Offline / sandboxed machines: set REMOTION_BROWSER_EXECUTABLE to a chrome-headless-shell.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { correctExportAudioStart } from "../../workbench/scripts/audio-sync.mjs";
import { EXPORT_FORMATS, exportPlan } from "../../workbench/scripts/export-plan.mjs";
import { describeMissingMedia, missingMediaFiles } from "../../workbench/scripts/project-check.mjs";
import { claimOutput } from "../../workbench/scripts/render-output.mjs";
import { prepareRenderPublic } from "../../workbench/scripts/render-public.mjs";
import { WEBGL_CONCURRENCY_ENV, projectUsesWebgl, waitForRenderSlot, webglConcurrency } from "../../workbench/scripts/render-slots.mjs";
// ALDS Phase 3B.0: reusable scenes
import { describeUnknownCards, readCardIds, unknownSceneCards } from "../scenes/lib/card-library.mjs";
import { describeSceneSound, hasSceneInstances } from "../scenes/lib/scene-engine.mjs";
import { makeSceneSound, resolveSceneProject } from "../scenes/lib/scene-files.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const wb = join(repo, "workbench");
const out = join(repo, "alds", "out", "projects");
const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith("--"));
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
// --format, --frame, --scale and --name are this script's; any other --flag goes to the Remotion CLI unchanged
const passThrough = args.filter((a) => a.startsWith("--") && !/^--(format|frame|scale|name)=/.test(a));
const run = (cmd, argv, opts = {}) => spawnSync(cmd, argv, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...opts });
const fail = (message) => {
  console.error(`render-project: ${message}`);
  process.exit(1);
};

if (files.length !== 1) fail("pass one project file, e.g. alds/projects/alds-zero-can-spin.json");
const format = option("format") ?? "mp4";
if (!EXPORT_FORMATS.includes(format)) fail(`unknown --format=${format} (choose: ${EXPORT_FORMATS.join(", ")})`);
const named = option("name");
if (named !== undefined && (!named || /[\\/]/.test(named) || named === "." || named === "..")) fail("--name must be a file name without folders, e.g. --name=client-b-promo");
if (!existsSync(join(wb, "node_modules", "@remotion", "cli"))) fail("run `npm install` in workbench/ first");
const file = resolve(files[0]);
let project;
try {
  project = JSON.parse(readFileSync(file, "utf8"));
} catch (e) {
  fail(`could not read ${files[0]}: ${e.message}`);
}
if (!project || typeof project !== "object" || !Array.isArray(project.tracks)) fail(`${files[0]} is not a Workbench project file (it has no tracks)`);
for (const k of ["fps", "width", "height"]) if (!(Number.isFinite(project[k]) && project[k] > 0)) fail(`${files[0]}: "${k}" must be a positive number`);
// Scenes: from here on `project` is an ordinary project; `sourceProject` keeps the references as the file has them.
const sourceProject = project;
let scenes = null;
if (hasSceneInstances(project)) {
  scenes = resolveSceneProject(project, { publicDir: join(wb, "public") });
  if (!scenes.ok) fail(scenes.message);
  project = scenes.project;
}
const missing = missingMediaFiles(project, join(wb, "public"));
if (missing.length) fail(describeMissingMedia(missing));

const webgl = projectUsesWebgl(project);
const glTabs = webglConcurrency(process.env);
const glExtra = passThrough.filter((a) => !/^--concurrency(=|$)/.test(a));
if (webgl && glTabs.warning) console.warn(`render-project: ${glTabs.warning}`);
if (webgl && glExtra.length < passThrough.length) console.warn(`render-project: --concurrency is ignored for WebGL projects; set ${WEBGL_CONCURRENCY_ENV}=2 for two browser tabs`);

const id = named ?? basename(file).replace(/\.json$/i, "");
const plan = exportPlan(format, join(out, id), { frame: option("frame"), scale: option("scale") });
const flags = [...plan.args, ...(webgl && plan.cmd === "render" ? [...glExtra, `--concurrency=${glTabs.concurrency}`] : passThrough)];

// Preparation. Each step that fails stops here with its reason: a render from a stale card index or a
// half-copied public/ would look like a good one.
const index = run(process.execPath, [join(wb, "scripts", "gen-index.mjs")], { cwd: wb });
if (index.status !== 0) {
  const said = String(index.error?.message ?? (index.stderr || index.stdout) ?? "").trim().split("\n").slice(-8).join("\n");
  fail(`the card index could not be built (workbench/scripts/gen-index.mjs), so nothing was rendered.\n${said}`);
}
// Scenes: a clip of a card the library lacks draws nothing and reports nothing. Checked against the real registry.
if (scenes) {
  let known = null;
  try {
    known = readCardIds(wb); // in a process of its own: the compiler it needs must not stay in this one for the whole render
  } catch (e) {
    console.warn(`render-project: the cards of the scenes could not be checked against the library (${e?.message ?? e}). A clip of a card the library lacks draws nothing.`);
  }
  const unknown = known ? unknownSceneCards(scenes.instances, known) : [];
  if (unknown.length) fail(describeUnknownCards(unknown));
}
// This job's own folder beside the output (workbench/scripts/render-output.mjs). It is also the claim on the
// output: while this process runs, no other render can write there.
const job = claimOutput(plan.output, { label: `render-project ${id}`, source: file });
if (!job.ok) fail(job.busy ? `${job.message} To render this project as well, give it its own output name with --name=<name>.` : job.message);
let dropRenderPublic = () => {};
let heldSlot = null;
process.on("exit", () => {
  dropRenderPublic(); // every exit path removes the copy; a killed process leaves it for the 24 h sweep
  heldSlot?.release();
  job.release(); // the settings file and whatever was not published; a killed process leaves it for the next render here
});
let renderPublic;
try {
  ({ dir: renderPublic, cleanup: dropRenderPublic } = prepareRenderPublic(wb, "render-project"));
} catch (e) {
  fail(`workbench/public could not be copied for the render: ${e?.message ?? e}`);
}
// The renderer writes here. A sequence goes to a folder without a dot in its name (see below).
const staged = format === "png-seq" ? job.file("frames") : job.staged;
// Remotion's CLI reads any dot in a sequence folder's path as a file extension and stops ("The output directory
// of the image sequence cannot have an extension"). Said here, before the public/ copy and the wait for a slot.
if (format === "png-seq" && staged.includes("."))
  fail(
    `a PNG sequence cannot be rendered into a folder whose path contains a dot, because the renderer reads the dot as a file extension: ${plan.output}\n` +
      (id.includes(".")
        ? `Give the output a name without dots, e.g. --name=${id.replace(/\./g, "-")}`
        : "The dot is in the path of this checkout. Move the repository to a path without dots, export the PNG sequence from the Workbench (its export is not affected), or use --format=prores."),
  );
// Scenes: sound an instance asked to have made again is made now, into this render's own copy of public/.
if (scenes?.pendingSound.length) {
  console.log(`render-project: making the sound of ${scenes.pendingSound.map((p) => `"${p.instance}"`).join(", ")} again for its timing (alds/scripts/build-sfx.py) …`);
  const made = makeSceneSound(sourceProject, scenes, { renderPublic, workDir: job.file("scene-sound") });
  if (!made.ok) fail(made.message);
  scenes = made;
  project = made.project;
  const lost = missingMediaFiles(project, renderPublic);
  if (lost.length) fail(describeMissingMedia(lost));
}
let scenesReport = null;
if (scenes) {
  console.log(describeSceneSound(scenes.instances));
  for (const w of scenes.warnings) console.warn(`render-project: ${w}`);
  scenesReport = job.file("scenes.json");
  const report = { project: basename(file), output: basename(plan.output), instances: scenes.instances, warnings: scenes.warnings, generatedSound: scenes.generated ?? [] };
  try {
    writeFileSync(scenesReport, `${JSON.stringify(report, null, 2)}\n`);
  } catch (e) {
    fail(`the scene report could not be written to ${scenesReport}: ${e?.message ?? e}`);
  }
}
const propsFile = job.file("props.json");
try {
  writeFileSync(propsFile, JSON.stringify({ project, renderExact: true, transparent: plan.transparent }));
} catch (e) {
  fail(`the render settings could not be written to ${propsFile}: ${e?.message ?? e}`);
}

const slot = waitForRenderSlot({ webgl, label: `render-project ${id}` });
if (!slot.ok) fail(slot.message);
heldSlot = slot;
// a project file outside the repository is shown by its own path, not as ../../..
console.log(`• ${relative(repo, file).startsWith("..") ? file : relative(repo, file)} → ${relative(repo, plan.output)}`);
const cli = join(wb, "node_modules", "@remotion", "cli", "remotion-cli.js");
// Ctrl-C reaches the renderer as well. With a listener this script outlives it, sees the render fail and
// cleans up on its way out; without one it would end at once and leave its working folder behind.
const onInterrupt = () => {};
process.on("SIGINT", onInterrupt);
const r = run(process.execPath, [cli, plan.cmd, "src/remotion/index.ts", "Main", staged, `--props=${propsFile}`, `--public-dir=${renderPublic}`, ...flags], { cwd: wb, stdio: "inherit" });
process.off("SIGINT", onInterrupt);
slot.release();
heldSlot = null;
if (r.status !== 0) process.exit(1); // the previous output was never touched

// Everything below works on the job's own copy; the output is replaced only once it is complete.
const audio = correctExportAudioStart(staged);
if (audio.status !== "not-needed") console.log(`    ${audio.message}`);
const publish = (from, to) => {
  const done = job.publish(from, to);
  if (!done.ok) fail(done.message);
};
const publishScenesReport = () => scenesReport && publish(scenesReport, join(out, `${id}-scenes.json`));
if (format === "still" || format === "png-seq") {
  publish(staged);
  publishScenesReport();
  process.exit(0);
}
const probe = run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,profile,width,height,r_frame_rate,nb_frames,pix_fmt,sample_rate,channels:format=duration,size", "-of", "default=nw=1", staged]);
// one sheet per output: an MP4 and a ProRes render of the same project no longer share theirs
const sheet = join(out, `${id}-sheet${format === "prores" ? "-alpha" : ""}.jpg`);
let sheetMade = false;
if (probe.status === 0) {
  const duration = /duration=([\d.]+)/.exec(probe.stdout)?.[1] ?? "20";
  const made = run("ffmpeg", ["-v", "error", "-y", "-i", staged, "-vf", `fps=8/${duration},scale=270:-1,tile=8x1`, "-frames:v", "1", "-q:v", "4", job.file("sheet.jpg")]);
  sheetMade = made.status === 0 && existsSync(job.file("sheet.jpg"));
}
publish(staged);
publishScenesReport();
if (probe.status === 0) console.log(probe.stdout.trim().split("\n").map((l) => `    ${l}`).join("\n"));
if (sheetMade) publish(job.file("sheet.jpg"), sheet);
else {
  // a sheet of the render that was just replaced would look like this one's
  const stale = existsSync(sheet);
  rmSync(sheet, { force: true });
  console.log(`    (${probe.status === 0 ? "the contact sheet was not made: ffmpeg failed" : "ffprobe not found: no summary or contact sheet"}${stale ? "; the sheet of the earlier render was removed" : ""})`);
}
