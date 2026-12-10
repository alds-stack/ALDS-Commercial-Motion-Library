#!/usr/bin/env node
// Render a saved Workbench project file (the JSON from Export JSON, or one in alds/projects/) to H.264 MP4
// through the Workbench's `Main` composition, the same one the editor previews and exports.
//
//   node alds/scripts/render-project.mjs alds/projects/aldreen-portfolio.json
//   node alds/scripts/render-project.mjs alds/projects/aldreen-portfolio.json --scale=0.5   # quick draft
//
// Output: alds/out/projects/<file name>.mp4 plus <file name>-sheet.jpg (8 frames) and a probe summary.
// Same render policy as render-commercials.mjs: a project with a WebGL card renders in one browser tab and
// only while no other render runs. Needs workbench dependencies (cd workbench && npm install) and ffmpeg/ffprobe.
// Offline / sandboxed machines: set REMOTION_BROWSER_EXECUTABLE to a chrome-headless-shell.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { prepareRenderPublic } from "../../workbench/scripts/render-public.mjs";
import { WEBGL_CONCURRENCY_ENV, projectUsesWebgl, waitForRenderSlot, webglConcurrency } from "../../workbench/scripts/render-slots.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const wb = join(repo, "workbench");
const out = join(repo, "alds", "out", "projects");
const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith("--"));
const extra = args.filter((a) => a.startsWith("--"));
const run = (cmd, argv, opts = {}) => spawnSync(cmd, argv, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...opts });
const fail = (message) => {
  console.error(`render-project: ${message}`);
  process.exit(1);
};

if (files.length !== 1) fail("pass one project file, e.g. alds/projects/aldreen-portfolio.json");
if (!existsSync(join(wb, "node_modules", "@remotion", "cli"))) fail("run `npm install` in workbench/ first");
const file = resolve(files[0]);
let project;
try {
  project = JSON.parse(readFileSync(file, "utf8"));
} catch (e) {
  fail(`could not read ${files[0]}: ${e.message}`);
}
if (!project || !Array.isArray(project.tracks)) fail(`${files[0]} is not a Workbench project file (no tracks)`);

const webgl = projectUsesWebgl(project);
const glTabs = webglConcurrency(process.env);
const glExtra = extra.filter((a) => !/^--concurrency(=|$)/.test(a));
const flags = webgl ? [...glExtra, `--concurrency=${glTabs.concurrency}`] : extra;
if (webgl && glTabs.warning) console.warn(`render-project: ${glTabs.warning}`);
if (webgl && glExtra.length < extra.length) console.warn(`render-project: --concurrency is ignored for WebGL projects; set ${WEBGL_CONCURRENCY_ENV}=2 for two browser tabs`);

run(process.execPath, [join(wb, "scripts", "gen-index.mjs")], { cwd: wb });
const { dir: renderPublic, cleanup: dropRenderPublic } = prepareRenderPublic(wb, "render-project");
mkdirSync(out, { recursive: true });
const id = basename(file).replace(/\.json$/i, "");
const mp4 = join(out, `${id}.mp4`);
const propsFile = join(out, `${id}.props.json`);
let heldSlot = null;
process.on("exit", () => {
  dropRenderPublic();
  rmSync(propsFile, { force: true });
  heldSlot?.release();
});
writeFileSync(propsFile, JSON.stringify({ project, renderExact: true }));

const slot = waitForRenderSlot({ webgl, label: `render-project ${id}` });
if (!slot.ok) fail(slot.message);
heldSlot = slot;
console.log(`• ${relative(repo, file)} → ${relative(repo, mp4)}`);
const cli = join(wb, "node_modules", "@remotion", "cli", "remotion-cli.js");
const r = run(process.execPath, [cli, "render", "src/remotion/index.ts", "Main", mp4, `--props=${propsFile}`, `--public-dir=${renderPublic}`, "--codec=h264", ...flags], { cwd: wb, stdio: "inherit" });
slot.release();
heldSlot = null;
if (r.status !== 0) process.exit(1);

const probe = run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,width,height,r_frame_rate,nb_frames,pix_fmt:format=duration,size", "-of", "default=nw=1", mp4]).stdout.trim();
console.log(probe.split("\n").map((l) => `    ${l}`).join("\n"));
const duration = /duration=([\d.]+)/.exec(probe)?.[1] ?? "20";
run("ffmpeg", ["-v", "error", "-y", "-i", mp4, "-vf", `fps=8/${duration},scale=270:-1,tile=8x1`, "-frames:v", "1", "-q:v", "4", join(out, `${id}-sheet.jpg`)]);
