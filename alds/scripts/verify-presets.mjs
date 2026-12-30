#!/usr/bin/env node
// Render-verify ALDS presets through the real Workbench Remotion entry.
//
//   node alds/scripts/verify-presets.mjs                 # every preset
//   node alds/scripts/verify-presets.mjs --only alds-reveal-spotlight,alds-end-lockup
//   node alds/scripts/verify-presets.mjs --no-write      # check without updating verification.json
//
// For each preset: renders its default composition (1080×1920, 30 fps, H.264) with the Remotion
// CLI, probes the file with ffprobe, samples three frames and rejects flat (blank) ones, and
// writes a contact sheet to alds/out/verify/<id>.jpg. Only presets that pass every check are
// recorded as "render-verified" in alds/catalog/verification.json, which the Workbench reads
// for its status badges. A render error (for example a missing image) fails that preset.
//
// Each preset is rendered and checked in its own working folder, <id>.mp4-rendering/; its MP4 and sheet in
// alds/out/verify/ are replaced only when the render finished (workbench/scripts/render-output.mjs). A preset
// that another process is verifying fails with the reason. verification.json is replaced in one step, so a
// write that fails part-way leaves the previous record whole.
//
// "render-verified" means: renders without error at default settings, 1080×1920 H.264, sampled
// frames not blank. It does not check layout, other aspect ratios or other machines. Each entry
// records the machine it was checked on (OS, CPU, graphics, Node and Remotion versions).
//
// WebGL presets (`webgl: true`) render in one browser tab (ALDS_WEBGL_CONCURRENCY=2 allows two) and only
// while no other render runs; every render, and the WebGL check of the machine at the start, waits while a WebGL
// render runs, in any checkout on this machine (workbench/scripts/render-slots.mjs). A wait gives up after
// 30 minutes (ALDS_RENDER_SLOT_WAIT_SECONDS changes that) and the run stops with the reason.
//
// Needs: workbench dependencies installed (cd workbench && npm install), ffmpeg/ffprobe.
// Offline / sandboxed machines: set REMOTION_BROWSER_EXECUTABLE to a chrome-headless-shell.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
// One public/ copy per render (shared with the Workbench export), so parallel renders never delete each other's files
import { prepareRenderPublic } from "../../workbench/scripts/render-public.mjs";
// Each render works in a folder of its own beside its output and publishes when finished
import { claimOutput } from "../../workbench/scripts/render-output.mjs";
// The record is replaced in one step
import { writeFileAtomic } from "../../workbench/scripts/replace-file.mjs";
// WebGL render policy: WebGL presets render in one browser tab and never beside another render (render-slots.mjs)
import { explainWebglFailure, waitForRenderSlot, webglConcurrency } from "../../workbench/scripts/render-slots.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const wb = join(repo, "workbench");
const outDir = join(repo, "alds", "out", "verify");
const verificationFile = join(repo, "alds", "catalog", "verification.json");
const args = process.argv.slice(2);
const only = (() => {
  const i = args.indexOf("--only");
  return i >= 0 ? new Set(args[i + 1].split(",")) : null;
})();
const write = !args.includes("--no-write");

const run = (cmd, argv, opts = {}) => spawnSync(cmd, argv, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...opts });
const fail = (msg) => {
  console.error(`verify-presets: ${msg}`);
  process.exit(1);
};

if (!existsSync(join(wb, "node_modules", "@remotion", "cli"))) fail("run `npm install` in workbench/ first");
if (run("ffprobe", ["-version"]).status !== 0) fail("ffprobe not found (install ffmpeg)");

// Preset ids straight from the source registry (no hand-kept list to drift).
const indexSrc = readFileSync(join(repo, "alds", "src", "index.ts"), "utf8");
const cardFiles = [...indexSrc.matchAll(/from "\.\/presets\/([\w-]+)"/g)].map((m) => m[1]);
const ids = [];
const overlay = new Set();
const webgl = new Set();
for (const f of cardFiles) {
  const src = readFileSync(join(repo, "alds", "src", "presets", `${f}.tsx`), "utf8");
  for (const m of src.matchAll(/^\s*id: "(alds-[\w-]+)"/gm)) {
    ids.push(m[1]);
    // transitions are empty at both ends and one flat colour at full cover (mid-clip) by design:
    // sample them while their edges are moving instead
    if (/overlay: true/.test(src)) overlay.add(m[1]);
    if (/webgl: true/.test(src)) webgl.add(m[1]);
  }
}
const targets = ids.filter((id) => !only || only.has(id));
if (!targets.length) fail("no matching presets");

// Same public/ preparation as the Workbench export: links resolved into real files. A step that fails stops
// the run with its reason: a preset verified from a stale card index would be recorded as good.
const index = run(process.execPath, [join(wb, "scripts", "gen-index.mjs")], { cwd: wb });
if (index.status !== 0) {
  const said = String(index.error?.message ?? (index.stderr || index.stdout) ?? "").trim().split("\n").slice(-8).join("\n");
  fail(`the card index could not be built (workbench/scripts/gen-index.mjs), so nothing was rendered.\n${said}`);
}
let renderPublic;
let dropRenderPublic = () => {};
try {
  ({ dir: renderPublic, cleanup: dropRenderPublic } = prepareRenderPublic(wb, "verify-presets"));
} catch (e) {
  fail(`workbench/public could not be copied for the render: ${e?.message ?? e}`);
}
process.on("exit", dropRenderPublic); // every exit path removes the copy; a killed process leaves it for the 24 h sweep

// The render slot (render-slots.mjs) and the working folder (render-output.mjs) this process holds. A wait
// that gives up returns no slot: the run stops with the reason and holds nothing.
let heldSlot = null;
let heldJob = null;
process.on("exit", () => {
  heldSlot?.release(); // a killed process leaves its slot file, pruned once its process id is gone
  heldJob?.release(); // and its working folder, removed by the next render into alds/out/verify
});
const holdSlot = (job) => {
  const slot = waitForRenderSlot(job);
  if (!slot.ok) fail(slot.message);
  heldSlot = slot;
};
const dropSlot = () => {
  heldSlot?.release();
  heldSlot = null;
};

/** The machine this run renders on (decision D8). The WebGL renderer is read from the same headless
 *  browser and GL backend (angle, as in workbench/remotion.config.ts) that the renders use. */
const renderEnvironment = async () => {
  const wbRequire = createRequire(join(wb, "package.json"));
  const cpus = os.cpus();
  const env = {
    os: `${os.type()} ${os.release()} (${process.platform} ${process.arch})`,
    cpu: `${cpus[0]?.model?.trim() || "unknown"} × ${os.availableParallelism?.() ?? cpus.length}`,
    node: process.version,
    remotion: wbRequire("remotion/package.json").version,
    graphics: {
      chromiumGl: "angle",
      browserExecutable: process.env.REMOTION_BROWSER_EXECUTABLE ? "REMOTION_BROWSER_EXECUTABLE" : "Remotion-managed chrome-headless-shell",
    },
  };
  let browser;
  try {
    const { openBrowser } = wbRequire("@remotion/renderer");
    browser = await openBrowser("chrome", { browserExecutable: process.env.REMOTION_BROWSER_EXECUTABLE ?? null, chromiumOptions: { gl: "angle" }, logLevel: "error" });
    const page = await browser.newPage({ context: () => null, logLevel: "error", indent: false, pageIndex: 0, onBrowserLog: null, onLog: () => {} });
    await page.goto({ url: "about:blank", timeout: 10000 });
    const { webgl, ua } = await page.evaluate(() => {
      const gl = document.createElement("canvas").getContext("webgl");
      const ext = gl?.getExtension("WEBGL_debug_renderer_info");
      return { webgl: gl ? String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "WebGL unavailable", ua: navigator.userAgent };
    });
    env.graphics.webglRenderer = webgl;
    env.graphics.browser = /(?:Headless)?Chrome\/[\d.]+/.exec(ua)?.[0] ?? ua;
  } catch (e) {
    env.graphics.webglRenderer = `not detected (${e instanceof Error ? e.message.split("\n")[0] : String(e)})`;
  } finally {
    await browser?.close({ silent: true }).catch(() => undefined);
  }
  return env;
};
// Opening the headless browser with a WebGL context is render work too: it takes a DOM render slot (so it
// waits while a WebGL render runs) and releases it right after.
holdSlot({ webgl: false, label: "verify-presets render environment" });
const environment = await renderEnvironment();
dropSlot();
console.log(`environment: ${environment.os} · ${environment.cpu} · ${environment.graphics.webglRenderer} · Node ${environment.node} · Remotion ${environment.remotion}`);

const cli = join(wb, "node_modules", "@remotion", "cli", "remotion-cli.js");
const glTabs = webglConcurrency(process.env);
if (glTabs.warning && targets.some((id) => webgl.has(id))) console.warn(`verify-presets: ${glTabs.warning}`);
const results = {};
const dropJob = () => {
  heldJob?.release();
  heldJob = null;
};
for (const id of targets) {
  // This preset's own folder beside its MP4: the render and every check below use the copy in there, and the
  // MP4 and sheet in alds/out/verify/ are replaced only for a render that finished.
  const job = claimOutput(join(outDir, `${id}.mp4`), { label: `verify-presets ${id}` });
  if (!job.ok) {
    console.log(`• ${id} … FAILED (output in use)`);
    console.log(job.message);
    results[id] = { ok: false, reason: "output in use" };
    continue;
  }
  heldJob = job;
  const mp4 = job.staged;
  // one render slot per preset: waits while a WebGL render runs, and a WebGL preset waits for every render
  holdSlot({ webgl: webgl.has(id), label: `verify-presets ${id}` });
  process.stdout.write(`• ${id} … `);
  const glArgs = webgl.has(id) ? [`--concurrency=${glTabs.concurrency}`] : [];
  const r = run(process.execPath, [cli, "render", "src/remotion/index.ts", id, mp4, `--public-dir=${renderPublic}`, "--codec=h264", "--log=error", ...glArgs], { cwd: wb });
  dropSlot();
  if (r.status !== 0) {
    console.log("FAILED (render)");
    console.log((r.stderr || r.stdout).split("\n").filter((l) => /error/i.test(l)).slice(0, 6).join("\n"));
    const glError = webgl.has(id) && explainWebglFailure(`${r.stderr ?? ""}\n${r.stdout ?? ""}`.split("\n"));
    if (glError) console.log(glError);
    results[id] = { ok: false, reason: "render failed" };
    dropJob(); // the earlier MP4 and sheet were never touched
    continue;
  }
  const probe = JSON.parse(
    run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,width,height,r_frame_rate,nb_frames:format=duration", "-of", "json", mp4]).stdout,
  );
  const st = probe.streams[0];
  const [fn, fd] = st.r_frame_rate.split("/").map(Number);
  const fps = fn / fd;
  const frames = Number(st.nb_frames);
  const checks = [];
  if (st.codec_name !== "h264") checks.push(`codec ${st.codec_name}`);
  if (st.width !== 1080 || st.height !== 1920) checks.push(`size ${st.width}x${st.height}`);
  if (Math.abs(fps - 30) > 0.01) checks.push(`fps ${fps}`);
  // Sample three moments and reject flat frames (min≈max luma = blank or missing content).
  const picks = (overlay.has(id) ? [0.15, 0.62, 0.8] : [0.3, 0.65, 0.97]).map((f) => Math.min(frames - 1, Math.round(frames * f)));
  const flat = [];
  for (const n of picks) {
    const s = run("ffmpeg", ["-v", "error", "-i", mp4, "-vf", `select=eq(n\\,${n}),signalstats,metadata=print:file=-`, "-frames:v", "1", "-f", "null", "-"]).stdout;
    const ymin = Number(/YMIN=(\d+)/.exec(s)?.[1] ?? 0);
    const ymax = Number(/YMAX=(\d+)/.exec(s)?.[1] ?? 0);
    if (ymax - ymin < 24) flat.push(n);
  }
  if (flat.length) checks.push(`flat frames ${flat.join(",")}`);
  run("ffmpeg", ["-v", "error", "-y", "-i", mp4, "-vf", `select=${picks.map((n) => `eq(n\\,${n})`).join("+")},scale=360:-1,tile=3x1`, "-frames:v", "1", "-q:v", "4", job.file("sheet.jpg")]);
  // The evidence files take their places together: the MP4 that was checked, then its sheet.
  const published = job.publish();
  if (!published.ok) checks.push(published.message);
  else if (existsSync(job.file("sheet.jpg"))) {
    const sheet = job.publish(job.file("sheet.jpg"), join(outDir, `${id}.jpg`));
    if (!sheet.ok) console.log(`\n  (${sheet.message})`);
  }
  dropJob();
  const ok = checks.length === 0;
  console.log(ok ? `ok (${st.width}x${st.height} @${fps}fps, ${frames} frames)` : `FAILED (${checks.join("; ")})`);
  results[id] = ok
    ? { ok, width: st.width, height: st.height, fps, frames, durationSec: Number(Number(probe.format.duration).toFixed(2)), codec: st.codec_name, sampledFrames: picks }
    : { ok, reason: checks.join("; ") };
}
dropRenderPublic();

if (write) {
  const prev = existsSync(verificationFile) ? JSON.parse(readFileSync(verificationFile, "utf8")) : { presets: {} };
  const presets = { ...prev.presets };
  const now = new Date().toISOString();
  for (const [id, r] of Object.entries(results)) {
    if (r.ok) presets[id] = { status: "render-verified", checkedAt: now, ...r, ok: undefined, environment };
    else delete presets[id];
  }
  for (const id of Object.keys(presets)) if (!ids.includes(id)) delete presets[id];
  mkdirSync(dirname(verificationFile), { recursive: true });
  const record =
    JSON.stringify(
      {
        $comment:
          "Written by alds/scripts/verify-presets.mjs. render-verified = rendered without error at default settings, 1080x1920 H.264, sampled frames not blank (codec/size/fps probed). It does not check layout, other aspect ratios or other machines. `environment` is the machine of that run. Do not edit by hand.",
        presets: Object.fromEntries(Object.entries(presets).sort(([a], [b]) => a.localeCompare(b))),
      },
      null,
      2,
    ) + "\n";
  // one step: a write that fails part-way (disk full, process ended) leaves the previous record whole
  try {
    writeFileAtomic(verificationFile, record);
  } catch (e) {
    fail(`${relative(repo, verificationFile).split("\\").join("/")} could not be updated (${e?.message ?? e}); it is unchanged.`);
  }
  console.log(`updated ${relative(repo, verificationFile)}`);
}
const failed = Object.entries(results).filter(([, r]) => !r.ok);
console.log(`${targets.length - failed.length}/${targets.length} presets render-verified · contact sheets in ${relative(repo, outDir)}/`);
process.exit(failed.length ? 1 : 0);
