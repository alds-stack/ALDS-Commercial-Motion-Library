#!/usr/bin/env node
// Render the ALDS demo commercials (or one of them) to H.264 MP4 through the Workbench's Remotion
// entry, the same composition the editor previews and exports.
//
//   node alds/scripts/render-commercials.mjs                 # all three
//   node alds/scripts/render-commercials.mjs tote            # one: tote | power-puck | studio-service
//   node alds/scripts/render-commercials.mjs tote --scale=0.5  # quick draft
//
// Output: alds/out/commercials/<id>.mp4 plus <id>-sheet.jpg (8 frames) and a probe summary.
// Needs workbench dependencies (cd workbench && npm install) and ffmpeg/ffprobe.
// Offline / sandboxed machines: set REMOTION_BROWSER_EXECUTABLE to a chrome-headless-shell.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
// One public/ copy per render (shared with the Workbench export), so parallel renders never delete each other's files
import { prepareRenderPublic } from "../../workbench/scripts/render-public.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const wb = join(repo, "workbench");
const out = join(repo, "alds", "out", "commercials");
const ALL = ["tote", "power-puck", "studio-service"];
const args = process.argv.slice(2);
const ids = args.filter((a) => !a.startsWith("--"));
const extra = args.filter((a) => a.startsWith("--"));
const targets = ids.length ? ids : ALL;
const run = (cmd, argv, opts = {}) => spawnSync(cmd, argv, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...opts });

for (const id of targets) if (!ALL.includes(id)) {
  console.error(`unknown commercial "${id}" (choose: ${ALL.join(", ")})`);
  process.exit(1);
}
if (!existsSync(join(wb, "node_modules", "@remotion", "cli"))) {
  console.error("run `npm install` in workbench/ first");
  process.exit(1);
}

run(process.execPath, [join(wb, "scripts", "gen-index.mjs")], { cwd: wb });
const { dir: renderPublic, cleanup: dropRenderPublic } = prepareRenderPublic(wb, "render-commercials");
process.on("exit", dropRenderPublic); // every exit path removes the copy; a killed process leaves it for the 24 h sweep
mkdirSync(out, { recursive: true });

const cli = join(wb, "node_modules", "@remotion", "cli", "remotion-cli.js");
let failed = 0;
for (const id of targets) {
  const mp4 = join(out, `${id}.mp4`);
  console.log(`• ALDS-${id} → ${relative(repo, mp4)}`);
  const r = run(process.execPath, [cli, "render", "src/remotion/index.ts", `ALDS-${id}`, mp4, `--public-dir=${renderPublic}`, "--codec=h264", ...extra], { cwd: wb, stdio: "inherit" });
  if (r.status !== 0) {
    failed++;
    continue;
  }
  const probe = run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,width,height,r_frame_rate,nb_frames,pix_fmt:format=duration,size", "-of", "default=nw=1", mp4]).stdout.trim();
  console.log(probe.split("\n").map((l) => `    ${l}`).join("\n"));
  run("ffmpeg", ["-v", "error", "-y", "-i", mp4, "-vf", "fps=8/${duration},scale=270:-1,tile=8x1".replace("${duration}", /duration=([\d.]+)/.exec(probe)?.[1] ?? "20"), "-frames:v", "1", "-q:v", "4", join(out, `${id}-sheet.jpg`)]);
}
dropRenderPublic();
process.exit(failed ? 1 : 0);
