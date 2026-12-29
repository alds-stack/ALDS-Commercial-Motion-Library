#!/usr/bin/env node
// Render the ALDS demo commercials (or one of them) to H.264 MP4 through the Workbench's Remotion
// entry, the same composition the editor previews and exports.
//
//   node alds/scripts/render-commercials.mjs                 # all (the list in alds/src/commercials/index.ts)
//   node alds/scripts/render-commercials.mjs tote            # one by id, e.g. tote | power-puck | studio-service
//   node alds/scripts/render-commercials.mjs tote --scale=0.5  # quick draft
//
// Output: alds/out/commercials/<id>.mp4 plus <id>-sheet.jpg (8 frames) and a probe summary.
// A commercial with a WebGL card renders in one browser tab (ALDS_WEBGL_CONCURRENCY=2 allows two; a
// --concurrency flag is ignored for it) and only while no other render runs; every render waits while a
// WebGL render runs, in any checkout on this machine (workbench/scripts/render-slots.mjs). A wait gives up after
// 30 minutes (ALDS_RENDER_SLOT_WAIT_SECONDS changes that) and the run stops with the reason.
// Needs workbench dependencies (cd workbench && npm install) and ffmpeg/ffprobe.
// Offline / sandboxed machines: set REMOTION_BROWSER_EXECUTABLE to a chrome-headless-shell.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
// One public/ copy per render (shared with the Workbench export), so parallel renders never delete each other's files
import { prepareRenderPublic } from "../../workbench/scripts/render-public.mjs";
// The sound start of each finished MP4 is corrected like in the Workbench export (header fields only)
import { correctExportAudioStart } from "../../workbench/scripts/audio-sync.mjs";
// WebGL render policy (one browser tab, no render beside a WebGL render), shared with the Workbench export
import { WEBGL_CONCURRENCY_ENV, projectUsesWebgl, waitForRenderSlot, webglConcurrency } from "../../workbench/scripts/render-slots.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const wb = join(repo, "workbench");
const out = join(repo, "alds", "out", "commercials");
const args = process.argv.slice(2);
const ids = args.filter((a) => !a.startsWith("--"));
const extra = args.filter((a) => a.startsWith("--"));
const run = (cmd, argv, opts = {}) => spawnSync(cmd, argv, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...opts });

if (!existsSync(join(wb, "node_modules", "@remotion", "cli"))) {
  console.error("run `npm install` in workbench/ first");
  process.exit(1);
}

/** The commercial registry, compiled with the Workbench's TypeScript (no hand-kept list to drift). It imports only JSON. */
const loadCommercials = () => {
  const file = join(repo, "alds", "src", "commercials", "index.ts");
  const ts = createRequire(join(wb, "package.json"))("typescript");
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, resolveJsonModule: true },
  }).outputText;
  const requireJson = (spec) => {
    if (!spec.startsWith(".") || !spec.endsWith(".json")) throw new Error(`${relative(repo, file)} may import only JSON files, not "${spec}"`);
    return JSON.parse(readFileSync(join(dirname(file), spec), "utf8"));
  };
  const mod = { exports: {} };
  new Function("require", "module", "exports", code)(requireJson, mod, mod.exports);
  return mod.exports.ALDS_COMMERCIALS;
};
const COMMERCIALS = loadCommercials();
const ALL = COMMERCIALS.map((c) => c.id);
const targets = ids.length ? ids : ALL;

for (const id of targets) if (!ALL.includes(id)) {
  console.error(`unknown commercial "${id}" (choose: ${ALL.join(", ")})`);
  process.exit(1);
}
const webgl = new Set(COMMERCIALS.filter((c) => targets.includes(c.id) && projectUsesWebgl(c.build())).map((c) => c.id));
const glTabs = webglConcurrency(process.env);
const glExtra = extra.filter((a) => !/^--concurrency(=|$)/.test(a));
if (webgl.size && glTabs.warning) console.warn(`render-commercials: ${glTabs.warning}`);
if (webgl.size && glExtra.length < extra.length) console.warn(`render-commercials: --concurrency is ignored for WebGL commercials (${[...webgl].join(", ")}); set ${WEBGL_CONCURRENCY_ENV}=2 for two browser tabs`);

run(process.execPath, [join(wb, "scripts", "gen-index.mjs")], { cwd: wb });
const { dir: renderPublic, cleanup: dropRenderPublic } = prepareRenderPublic(wb, "render-commercials");
process.on("exit", dropRenderPublic); // every exit path removes the copy; a killed process leaves it for the 24 h sweep
// The render slot this process holds; a wait that gives up returns no slot, so nothing is held then.
let heldSlot = null;
process.on("exit", () => heldSlot?.release()); // a killed process leaves its slot file, pruned once its process id is gone
mkdirSync(out, { recursive: true });

const cli = join(wb, "node_modules", "@remotion", "cli", "remotion-cli.js");
let failed = 0;
for (const id of targets) {
  const mp4 = join(out, `${id}.mp4`);
  // one render slot per commercial: waits while a WebGL render runs, and a WebGL commercial waits for every render
  const slot = waitForRenderSlot({ webgl: webgl.has(id), label: `render-commercials ALDS-${id}` });
  if (!slot.ok) {
    console.error(`render-commercials: ${slot.message}`);
    process.exit(1);
  }
  heldSlot = slot;
  console.log(`• ALDS-${id} → ${relative(repo, mp4)}`);
  const flags = webgl.has(id) ? [...glExtra, `--concurrency=${glTabs.concurrency}`] : extra;
  const r = run(process.execPath, [cli, "render", "src/remotion/index.ts", `ALDS-${id}`, mp4, `--public-dir=${renderPublic}`, "--codec=h264", ...flags], { cwd: wb, stdio: "inherit" });
  slot.release();
  heldSlot = null;
  if (r.status !== 0) {
    failed++;
    continue;
  }
  const audio = correctExportAudioStart(mp4);
  if (audio.status !== "not-needed") console.log(`    ${audio.message}`);
  const probe = run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,width,height,r_frame_rate,nb_frames,pix_fmt:format=duration,size", "-of", "default=nw=1", mp4]).stdout.trim();
  console.log(probe.split("\n").map((l) => `    ${l}`).join("\n"));
  run("ffmpeg", ["-v", "error", "-y", "-i", mp4, "-vf", "fps=8/${duration},scale=270:-1,tile=8x1".replace("${duration}", /duration=([\d.]+)/.exec(probe)?.[1] ?? "20"), "-frames:v", "1", "-q:v", "4", join(out, `${id}-sheet.jpg`)]);
}
dropRenderPublic();
process.exit(failed ? 1 : 0);
