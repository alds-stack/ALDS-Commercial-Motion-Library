#!/usr/bin/env node
// Render a saved Workbench project file (the JSON from Export JSON, or one in alds/projects/) from a terminal,
// through the Workbench's `Main` composition and with the same arguments as the Workbench's Export button.
//
//   node alds/scripts/render-project.mjs alds/projects/alds-zero-can-spin.json                  # MP4 · H.264
//   node alds/scripts/render-project.mjs my-project.json --scale=0.5                            # quick half-size draft
//   node alds/scripts/render-project.mjs my-project.json --format=prores                        # MOV · ProRes 4444 with alpha
//   node alds/scripts/render-project.mjs my-project.json --format=png-seq                       # PNG sequence with alpha
//   node alds/scripts/render-project.mjs my-project.json --format=still --frame=45              # one PNG frame
//
// Output: alds/out/projects/<file name>.mp4 (or -alpha.mov, -alpha-png/, .png). For a video it also writes
// <file name>-sheet.jpg (8 frames) and prints what ffprobe found (if ffmpeg is installed). An MP4's sound start
// is corrected like in the Workbench export (workbench/scripts/audio-sync.mjs).
// Before anything renders, sound / video / image clips whose file is not in workbench/public/ are listed.
// Same render policy as the other scripts: a project with a WebGL card renders in one browser tab and only
// while no other render runs (workbench/scripts/render-slots.mjs).
// Needs workbench dependencies (cd workbench && npm install); ffmpeg/ffprobe only for the summary and sheet.
// Offline / sandboxed machines: set REMOTION_BROWSER_EXECUTABLE to a chrome-headless-shell.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { correctExportAudioStart } from "../../workbench/scripts/audio-sync.mjs";
import { EXPORT_FORMATS, exportPlan } from "../../workbench/scripts/export-plan.mjs";
import { describeMissingMedia, missingMediaFiles } from "../../workbench/scripts/project-check.mjs";
import { prepareRenderPublic } from "../../workbench/scripts/render-public.mjs";
import { WEBGL_CONCURRENCY_ENV, projectUsesWebgl, waitForRenderSlot, webglConcurrency } from "../../workbench/scripts/render-slots.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const wb = join(repo, "workbench");
const out = join(repo, "alds", "out", "projects");
const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith("--"));
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
// --format, --frame and --scale are this script's; any other --flag goes to the Remotion CLI unchanged
const passThrough = args.filter((a) => a.startsWith("--") && !/^--(format|frame|scale)=/.test(a));
const run = (cmd, argv, opts = {}) => spawnSync(cmd, argv, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...opts });
const fail = (message) => {
  console.error(`render-project: ${message}`);
  process.exit(1);
};

if (files.length !== 1) fail("pass one project file, e.g. alds/projects/alds-zero-can-spin.json");
const format = option("format") ?? "mp4";
if (!EXPORT_FORMATS.includes(format)) fail(`unknown --format=${format} (choose: ${EXPORT_FORMATS.join(", ")})`);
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
const missing = missingMediaFiles(project, join(wb, "public"));
if (missing.length) fail(describeMissingMedia(missing));

const webgl = projectUsesWebgl(project);
const glTabs = webglConcurrency(process.env);
const glExtra = passThrough.filter((a) => !/^--concurrency(=|$)/.test(a));
if (webgl && glTabs.warning) console.warn(`render-project: ${glTabs.warning}`);
if (webgl && glExtra.length < passThrough.length) console.warn(`render-project: --concurrency is ignored for WebGL projects; set ${WEBGL_CONCURRENCY_ENV}=2 for two browser tabs`);

const id = basename(file).replace(/\.json$/i, "");
const plan = exportPlan(format, join(out, id), { frame: option("frame"), scale: option("scale") });
const flags = [...plan.args, ...(webgl && plan.cmd === "render" ? [...glExtra, `--concurrency=${glTabs.concurrency}`] : passThrough)];

run(process.execPath, [join(wb, "scripts", "gen-index.mjs")], { cwd: wb });
const { dir: renderPublic, cleanup: dropRenderPublic } = prepareRenderPublic(wb, "render-project");
mkdirSync(out, { recursive: true });
const propsFile = join(out, `${id}.props.json`);
let heldSlot = null;
process.on("exit", () => {
  dropRenderPublic(); // every exit path removes the copy; a killed process leaves it for the 24 h sweep
  rmSync(propsFile, { force: true });
  heldSlot?.release();
});
writeFileSync(propsFile, JSON.stringify({ project, renderExact: true, transparent: plan.transparent }));
if (format === "png-seq") rmSync(plan.output, { recursive: true, force: true }); // frames of an earlier, longer render must not stay

const slot = waitForRenderSlot({ webgl, label: `render-project ${id}` });
if (!slot.ok) fail(slot.message);
heldSlot = slot;
// a project file outside the repository is shown by its own path, not as ../../..
console.log(`• ${relative(repo, file).startsWith("..") ? file : relative(repo, file)} → ${relative(repo, plan.output)}`);
const cli = join(wb, "node_modules", "@remotion", "cli", "remotion-cli.js");
const r = run(process.execPath, [cli, plan.cmd, "src/remotion/index.ts", "Main", plan.output, `--props=${propsFile}`, `--public-dir=${renderPublic}`, ...flags], { cwd: wb, stdio: "inherit" });
slot.release();
heldSlot = null;
if (r.status !== 0) process.exit(1);

const audio = correctExportAudioStart(plan.output);
if (audio.status !== "not-needed") console.log(`    ${audio.message}`);
if (format === "still" || format === "png-seq") process.exit(0);
const probe = run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,profile,width,height,r_frame_rate,nb_frames,pix_fmt,sample_rate,channels:format=duration,size", "-of", "default=nw=1", plan.output]);
if (probe.status !== 0) {
  console.log("    (ffprobe not found: no summary or contact sheet)");
  process.exit(0);
}
console.log(probe.stdout.trim().split("\n").map((l) => `    ${l}`).join("\n"));
const duration = /duration=([\d.]+)/.exec(probe.stdout)?.[1] ?? "20";
run("ffmpeg", ["-v", "error", "-y", "-i", plan.output, "-vf", `fps=8/${duration},scale=270:-1,tile=8x1`, "-frames:v", "1", "-q:v", "4", join(out, `${id}-sheet.jpg`)]);
