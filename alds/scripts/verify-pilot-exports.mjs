#!/usr/bin/env node
// Verify the Phase 2C pilot presets (alds-reveal-dual-layer, alds-callout-screenshot-tour, alds-pack-label-wrap)
// end to end: every export format through the real Workbench export API, WebGL memory / tab / repeatability
// measurements, and a live test of the render-slot policy (workbench/scripts/render-slots.mjs).
//
//   node alds/scripts/verify-pilot-exports.mjs --workbench http://localhost:5198
//        # format matrix: each pilot × 9:16, 4:5, 16:9, 1:1 through POST /api/export
//   node alds/scripts/verify-pilot-exports.mjs --workbench <url> --only alds-reveal-dual-layer --aspects 1:1,9:16
//   node alds/scripts/verify-pilot-exports.mjs --workbench <url> --clip 30
//        # quick check: 30-frame clips (the preset compresses its timing, so the timing-dependent alpha rules are
//        # skipped; not a substitute for the full run)
//   node alds/scripts/verify-pilot-exports.mjs --measure [--frames 0-29]
//        # CLI renders, no Workbench: pack-shot WebGL memory, 1 vs 2 browser tabs, run-to-run repeatability
//   node alds/scripts/verify-pilot-exports.mjs --workbench <url> --concurrency-check
//        # live overlap test of the render-slot policy (starts verify-presets.mjs twice, --no-write)
//   node alds/scripts/verify-pilot-exports.mjs --workbench <url> --matrix --measure --concurrency-check
//        # everything, one summary
//
// Matrix (default when no other mode is given): one-clip project per pilot and aspect, default props, clip
// length = the card's default. MP4 and PNG still (middle frame) at every aspect; PNG sequence and ProRes 4444
// (alpha exports) at 9:16 with the background switched off where the card has a `showBg` toggle. An aspect the
// card does not list in `alds.formats` is rendered anyway and reported UNSUPPORTED; alpha exports of a pilot
// whose image layers fill the frame are reported OPAQUE-BY-DESIGN. Busy Workbench (HTTP 409): waits and retries.
// Checks — MP4: H.264, size, 30 fps, frame count, three sampled frames not flat (luma max−min ≥ 24, as
// verify-presets.mjs). Still: PNG, size, not flat. PNG sequence and ProRes: frame count (ProRes also profile 4444
// and an alpha pixel format), no black or empty frame mid-clip, transparency per pilot (rules above PILOTS).
//
// --concurrency-check: (a) starts a Workbench WebGL export (pack shot MP4), then verify-presets.mjs for a DOM preset,
// which must say it is waiting and take its slot only after the export finished; (b) starts verify-presets.mjs for
// the WebGL pack shot, then posts a Workbench DOM export, which must get HTTP 409 with the slot message; (c) no slot
// file of these jobs is left. Slot timing comes from watching the render-slot registry (renderSlotsDir(), machine-wide)
// every 250 ms; the Workbench dev server must see the same ALDS_RENDER_SLOTS_DIR as this script (by default both use
// the system temp folder).
//
// --measure renders the pack shot at 9:16, full size, as an alpha PNG sequence through the same entry as the
// Workbench export (composition Main, a props file, a private public/ copy): A one tab, B one tab again, C two
// tabs; plus the dual-layer pilot at the config's default concurrency for comparison. Each render is sampled with
// the process-tree memory sampler of alds/experiments/webgl-feasibility/run.mjs and takes a render slot first, so
// it never overlaps another tracked render. A vs B must be bit-identical (SHA-256); C vs A within 1/255 on ≤ 64 px.
//
// Output: alds/out/pilot-exports/<stamp>/ (git-ignored): summary.md, results.json, sheets/ (contact sheets),
// exports/ (the Workbench exports, moved out of workbench/exports/), measure/, concurrency/. Exit 1 on any FAIL.
// Needs: workbench dependencies (npm ci in workbench/), ffmpeg/ffprobe on PATH; matrix and concurrency check need
// a running Workbench dev server. Adds no dependency.
import { execFile, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { prepareRenderPublic } from "../../workbench/scripts/render-public.mjs";
import { renderSlotsDir, waitForRenderSlot } from "../../workbench/scripts/render-slots.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");
const wb = join(repo, "workbench");
const cli = join(wb, "node_modules", "@remotion", "cli", "remotion-cli.js");
const SLOTS = renderSlotsDir();

// —— options ——
const args = process.argv.slice(2);
const arg = (k, d = null) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const flag = (k) => args.includes(k);
const fail = (m) => {
  console.error(`verify-pilot-exports: ${m}`);
  process.exit(1);
};
const WORKBENCH = arg("--workbench")?.replace(/\/$/, "") ?? null;
const MEASURE = flag("--measure");
const CONCURRENCY = flag("--concurrency-check");
const MATRIX = flag("--matrix") || (!MEASURE && !CONCURRENCY);
const ONLY = arg("--only")?.split(",").filter(Boolean) ?? null;
const FRAMES = arg("--frames"); // --measure only, e.g. 0-29
const CLIP = arg("--clip") ? Number(arg("--clip")) : null; // matrix only: shorter clips for a quick check
if ((MATRIX || CONCURRENCY) && !WORKBENCH) fail("the format matrix and --concurrency-check need --workbench <url of a running Workbench dev server>");
if (FRAMES && !/^\d+-\d+$/.test(FRAMES)) fail(`--frames must look like 0-29, not "${FRAMES}"`);
if (CLIP !== null && !(Number.isInteger(CLIP) && CLIP >= 2)) fail("--clip must be a whole number of frames ≥ 2");
if (!existsSync(cli)) fail("run `npm ci` in workbench/ first");

const FPS = 30;
const ASPECTS = { "9:16": [1080, 1920], "4:5": [1080, 1350], "16:9": [1920, 1080], "1:1": [1080, 1080] };
const aspects = arg("--aspects")?.split(",").filter(Boolean) ?? Object.keys(ASPECTS);
for (const a of aspects) if (!ASPECTS[a]) fail(`unknown aspect "${a}" (choose: ${Object.keys(ASPECTS).join(", ")})`);

// Alpha-export expectations per pilot (background off where the card has a showBg toggle):
//   opaque      full-frame image layers: alpha exports are opaque by design (reported, never a failure)
//   overview    transparent around the device at the overview (start, and after the pull-back); while the
//               camera is zoomed in, the screenshot fills the frame by design
//   every-frame transparent corners on every frame with content, the subject opaque
const PILOTS = [
  { id: "alds-reveal-dual-layer", file: "dual-layer-reveal", alpha: "opaque", unsupported: "demo art crops" },
  { id: "alds-callout-screenshot-tour", file: "screenshot-tour", alpha: "overview" },
  { id: "alds-pack-label-wrap", file: "label-wrap", alpha: "every-frame" },
];
if (ONLY) for (const id of ONLY) if (!PILOTS.some((p) => p.id === id)) fail(`unknown pilot "${id}" (choose: ${PILOTS.map((p) => p.id).join(", ")})`);

/** Duration, formats, WebGL flag and background toggle, read from the card's source (no hand-kept copy). */
const readCard = (pilot) => {
  const src = readFileSync(join(repo, "alds", "src", "presets", `${pilot.file}.tsx`), "utf8");
  if (!new RegExp(`^\\s*id: "${pilot.id}"`, "m").test(src)) fail(`${pilot.file}.tsx no longer defines id "${pilot.id}"`);
  const durRef = /durationInFrames: (\w+)/.exec(src)?.[1];
  const duration = /^\d+$/.test(durRef ?? "") ? Number(durRef) : Number(new RegExp(`const ${durRef} = (\\d+)`).exec(src)?.[1]);
  if (!duration) fail(`could not read durationInFrames of ${pilot.id}`);
  const formats = [.../formats: \[([^\]]*)\]/.exec(src)?.[1].matchAll(/"([\d:]+)"/g) ?? []].map((m) => m[1]);
  const bgOff = /key: "showBg"|backgroundFields\(/.test(src) ? { showBg: false } : null;
  return { ...pilot, duration, formats, webgl: /webgl: true/.test(src), bgOff };
};
const pilots = PILOTS.map(readCard);
const byId = Object.fromEntries(pilots.map((p) => [p.id, p]));

const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
const out = join(repo, "alds", "out", "pilot-exports", stamp);
mkdirSync(join(out, "sheets"), { recursive: true });
const run = (cmd, argv, opts = {}) => spawnSync(cmd, argv, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, ...opts });
if (run("ffprobe", ["-version"]).status !== 0) fail("ffprobe not found (install ffmpeg)");
const log = (s) => console.log(s);
const secs = (ms) => +(ms / 1000).toFixed(1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const rel = (p) => relative(repo, p).replace(/\\/g, "/");

const env = {
  os: `${os.type()} ${os.release()} (${process.platform} ${process.arch})`,
  cpu: `${os.cpus()[0]?.model?.trim()} × ${os.availableParallelism?.() ?? os.cpus().length}`,
  ramGB: +(os.totalmem() / 2 ** 30).toFixed(1),
  gpus:
    process.platform === "win32"
      ? run("powershell.exe", ["-NoProfile", "-Command", "Get-CimInstance Win32_VideoController | ForEach-Object { $_.Name }"]).stdout.trim().split(/\r?\n/).filter(Boolean)
      : [],
  node: process.version,
  remotion: JSON.parse(readFileSync(join(wb, "node_modules", "remotion", "package.json"), "utf8")).version,
  ffmpeg: run("ffmpeg", ["-version"]).stdout.split("\n")[0],
};
// the Workbench config's default render concurrency (template/render-concurrency.ts): CPUs, capped at 4
const configConcurrency = /^\d+$/.test(process.env.REMOTION_CONCURRENCY ?? "") ? Number(process.env.REMOTION_CONCURRENCY) : Math.min(4, os.availableParallelism?.() ?? os.cpus().length);
const results = { stamp, env, workbench: WORKBENCH, options: { aspects, only: ONLY, clip: CLIP, frames: FRAMES }, pilots, matrix: [], measure: null, concurrencyCheck: null, failures: [] };

/** One-clip Workbench project, as the editor saves it (clip props = overrides on the card defaults). */
const projectFor = (name, cardId, [width, height], duration, props = {}) => ({
  name,
  fps: FPS,
  width,
  height,
  background: "#0B0B0C",
  tracks: [{ id: "track_pilot", name: "Pilot", clips: [{ id: "clip_pilot", cardId, start: 0, duration, inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0, props }] }],
});

// —— file checks (ffprobe / ffmpeg patterns of verify-presets.mjs and webgl-feasibility/run.mjs) ——
const probe = (file) => {
  const r = run("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=codec_name,profile,pix_fmt,width,height,r_frame_rate,nb_read_frames:format=duration", "-of", "json", file]);
  if (r.status !== 0) return { error: r.stderr.trim().split("\n")[0] || "ffprobe failed" };
  const j = JSON.parse(r.stdout);
  const [fn, fd] = String(j.streams[0]?.r_frame_rate ?? "0/1").split("/").map(Number);
  return { ...j.streams[0], fps: fn / fd, frames: Number(j.streams[0]?.nb_read_frames), duration: Number(j.format?.duration) };
};
/** Luma range of frame `n` (0 for a still). */
const lumaAt = (file, n) => {
  const s = run("ffmpeg", ["-v", "error", "-i", file, "-vf", `select=eq(n\\,${n}),signalstats,metadata=print:file=-`, "-frames:v", "1", "-f", "null", "-"]).stdout;
  return { YMIN: Number(/YMIN=(\d+)/.exec(s)?.[1] ?? 0), YMAX: Number(/YMAX=(\d+)/.exec(s)?.[1] ?? 0) };
};
const sizeProblems = (p, [w, h]) => (p.width !== w || p.height !== h ? [`size ${p.width}x${p.height}, expected ${w}x${h}`] : []);
const MP4_PICKS = [0.3, 0.65, 0.97];
/** Write a contact sheet with ffmpeg. Returns { sheet } or { problem }: a sheet that was not written is never listed. */
const writeSheet = (argv, sheet) => {
  rmSync(sheet, { force: true });
  const r = run("ffmpeg", ["-v", "error", "-y", ...argv, "-frames:v", "1", "-q:v", "4", sheet]);
  if (r.status === 0 && existsSync(sheet)) return { sheet: rel(sheet) };
  const why = (r.stderr || "").split(/\r?\n/).filter((l) => l.trim()).pop() ?? (r.error ? r.error.message : `exit ${r.status}`);
  return { problem: `contact sheet not written (${why})` };
};

const checkMp4 = (file, size, frames, sheet) => {
  const p = probe(file);
  if (p.error) return { problems: [`ffprobe: ${p.error}`] };
  const problems = [...sizeProblems(p, size)];
  if (p.codec_name !== "h264") problems.push(`codec ${p.codec_name}`);
  if (Math.abs(p.fps - FPS) > 0.01) problems.push(`fps ${p.fps}`);
  if (p.frames !== frames) problems.push(`${p.frames} frames, expected ${frames}`);
  const picks = MP4_PICKS.map((f) => Math.min(p.frames - 1, Math.round(p.frames * f)));
  const flat = picks.filter((n) => {
    const s = lumaAt(file, n);
    return s.YMAX - s.YMIN < 24;
  });
  if (flat.length) problems.push(`flat frames ${flat.join(",")}`);
  const sh = writeSheet(["-i", file, "-vf", `select=${picks.map((n) => `eq(n\\,${n})`).join("+")},scale=640:640:force_original_aspect_ratio=decrease,tile=3x1`], sheet);
  if (sh.problem) problems.push(sh.problem);
  return { problems, probe: { codec: p.codec_name, width: p.width, height: p.height, fps: p.fps, frames: p.frames }, sampledFrames: picks, sheet: sh.sheet ?? null };
};

const checkStill = (file, size) => {
  const p = probe(file);
  if (p.error) return { problems: [`ffprobe: ${p.error}`] };
  const problems = [...sizeProblems(p, size)];
  if (p.codec_name !== "png") problems.push(`codec ${p.codec_name}, not png`);
  const s = lumaAt(file, 0);
  if (s.YMAX - s.YMIN < 24) problems.push(`flat image (luma ${s.YMIN}–${s.YMAX})`);
  return { problems, probe: { codec: p.codec_name, width: p.width, height: p.height }, luma: [s.YMIN, s.YMAX] };
};

const seqFiles = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".png")).sort() : []);
/** ffmpeg input arguments for a PNG sequence folder (Remotion names frames element-000.png …). */
const seqInput = (dir, files) => {
  const m = /^(.*?)(\d+)\.png$/.exec(files[0]);
  return ["-start_number", String(Number(m[2])), "-i", join(dir, `${m[1]}%0${m[2].length}d.png`)];
};
/** One signalstats pass over every frame of `input`. */
const statsPass = (input, vf) => {
  const r = run("ffmpeg", ["-v", "error", ...input, "-vf", `${vf},signalstats,metadata=print:file=-`, "-f", "null", "-"]);
  const frames = [];
  let cur = null;
  for (const l of r.stdout.split(/\r?\n/)) {
    if (/^frame:\d+/.test(l)) frames.push((cur = {}));
    const kv = /lavfi\.signalstats\.(YMIN|YMAX|YAVG)=([\d.]+)/.exec(l);
    if (kv && cur) cur[kv[1]] = Number(kv[2]);
  }
  return frames;
};
/** Per frame: luma max (colour, alpha ignored), alpha min / max / average, and the alpha max of the four corners. */
const frameStats = (input, [w, h]) => {
  const c = Math.max(8, Math.round(Math.min(w, h) * 0.02)); // corner patch, 2 % of the short side
  const luma = statsPass(input, "format=rgb24");
  const alpha = statsPass(input, "format=rgba,alphaextract");
  const corners = statsPass(input, `format=rgba,alphaextract,split=4[a][b][c][d];[a]crop=${c}:${c}:0:0[p];[b]crop=${c}:${c}:iw-${c}:0[q];[c]crop=${c}:${c}:0:ih-${c}[r];[d]crop=${c}:${c}:iw-${c}:ih-${c}[s];[p][q][r][s]hstack=4`);
  return luma.map((l, i) => ({ yMax: l.YMAX, aMin: alpha[i]?.YMIN, aMax: alpha[i]?.YMAX, aAvg: Math.round(alpha[i]?.YAVG ?? 0), corner: corners[i]?.YMAX }));
};

/** Frame rules for an alpha export. Empty frames (nothing drawn) are allowed only as an entrance / exit at the
 *  clip edges (≤ 1 s each); every other frame must show something that is not black. Then per ALPHA rule (top).
 *  `timing: false` (a shortened clip or a frame range) skips the rules that depend on where the clip's moments
 *  fall: the opaque subject mid-clip and the overview thirds. */
const judgeFrames = (st, rule, { timing = true } = {}) => {
  const n = st.length;
  const empty = (x) => !(x.aMax > 0);
  let lead = 0;
  while (lead < n && empty(st[lead])) lead++;
  let tail = 0;
  while (tail < n - lead && empty(st[n - 1 - tail])) tail++;
  const inner = st.slice(lead, n - tail).map((x, k) => ({ ...x, i: lead + k }));
  const list = (xs) => `${xs.length} (first #${xs[0].i})`;
  if (!inner.length) return { problems: ["every frame is empty"], frames: n };
  const problems = [];
  if (lead > FPS || tail > FPS) problems.push(`${lead} empty frame(s) at the start and ${tail} at the end (more than 1 s)`);
  const emptyMid = inner.filter(empty);
  if (emptyMid.length) problems.push(`empty frames mid-clip: ${list(emptyMid)}`);
  const black = inner.filter((x) => !empty(x) && !(x.yMax > 24));
  if (black.length) problems.push(`black frames: ${list(black)}`);
  const clear = (x) => x.corner === 0 && x.aMax === 255;
  const mid = st[Math.floor(n / 2)];
  if (rule === "every-frame") {
    const covered = inner.filter((x) => !empty(x) && x.corner > 0);
    if (covered.length) problems.push(`corners not transparent in ${list(covered)} frame(s)`);
    if (timing && mid.aMax !== 255) problems.push(`subject not opaque mid-clip (alpha max ${mid.aMax})`);
  } else if (rule === "overview" && timing) {
    const third = Math.ceil(n / 3);
    if (!inner.some((x) => x.i < third && clear(x))) problems.push("no frame with transparent corners and an opaque subject in the first third");
    if (!inner.some((x) => x.i >= n - third && clear(x))) problems.push("no frame with transparent corners and an opaque subject in the last third");
  }
  return {
    problems,
    frames: n,
    emptyAtStart: lead,
    emptyAtEnd: tail,
    framesWithClearCorners: inner.filter(clear).length,
    fullyOpaqueFrames: st.filter((x) => x.aMin === 255).length,
    midFrameAlpha: [mid.aMin, mid.aMax],
  };
};

/** Alpha frames on grey (so transparency shows), three moments, longer side 640 px. */
const alphaSheet = (input, frames, sheet) => {
  const picks = MP4_PICKS.map((f) => Math.min(frames - 1, Math.round(frames * f)));
  // the grey backdrop is made from the frame itself (same timestamps), so overlay pairs them exactly.
  // Remotion writes a fully opaque frame as an RGB PNG and the others as RGBA. By default ffmpeg rebuilds the filter
  // graph when the format switches, which restarts select / tile and left the sheet empty; -reinit_filter 0 keeps
  // one graph, and the leading scale converts each frame from whatever format it arrives in.
  const vf = `select=${picks.map((n) => `eq(n\\,${n})`).join("+")},scale,format=rgba,split[fg][b];[b]lutrgb=r=58:g=58:b=58:a=255[bg];[bg][fg]overlay,scale=640:640:force_original_aspect_ratio=decrease,tile=3x1`;
  return writeSheet(["-reinit_filter", "0", ...input, "-vf", vf], sheet);
};

const checkSeq = (dir, size, frames, rule, sheet) => {
  const files = seqFiles(dir);
  if (!files.length) return { problems: ["no PNG frames"] };
  const problems = files.length !== frames ? [`${files.length} frames, expected ${frames}`] : [];
  const input = seqInput(dir, files);
  const j = judgeFrames(frameStats(input, size), rule, { timing: !CLIP });
  const sh = alphaSheet(input, files.length, sheet);
  return { ...j, problems: [...problems, ...j.problems, ...(sh.problem ? [sh.problem] : [])], sheet: sh.sheet ?? null };
};

const checkProres = (file, size, frames, rule) => {
  const p = probe(file);
  if (p.error) return { problems: [`ffprobe: ${p.error}`] };
  const problems = [...sizeProblems(p, size)];
  if (p.codec_name !== "prores" || p.profile !== "4444") problems.push(`${p.codec_name} ${p.profile}, not ProRes 4444`);
  if (!String(p.pix_fmt).startsWith("yuva")) problems.push(`pixel format ${p.pix_fmt} has no alpha`);
  if (p.frames !== frames) problems.push(`${p.frames} frames, expected ${frames}`);
  const j = judgeFrames(frameStats(["-i", file], size), rule, { timing: !CLIP });
  return { ...j, problems: [...problems, ...j.problems], probe: { codec: p.codec_name, profile: p.profile, pixFmt: p.pix_fmt, frames: p.frames } };
};

// —— Workbench export API ——
const getJson = async (url, init = {}) => {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};
const BUSY_GIVE_UP_MS = 30 * 60_000;
/** POST /api/export; while the Workbench is busy (409: another export or a render slot held elsewhere) it
 *  retries every 10 s, for up to 30 minutes. Returns { id, waitedSeconds } or { error }. */
const startExport = async (body) => {
  const t0 = Date.now();
  let said = "";
  for (;;) {
    const r = await getJson(`${WORKBENCH}/api/export`, { method: "POST", body: JSON.stringify(body) });
    if (r.body.id) return { id: r.body.id, waitedSeconds: secs(Date.now() - t0) };
    if (r.status !== 409) return { error: `HTTP ${r.status}: ${r.body.error ?? "no job id"}` };
    if (Date.now() - t0 > BUSY_GIVE_UP_MS) return { error: `Workbench still busy after 30 min: ${r.body.error}` };
    if (r.body.error !== said) log(`    Workbench busy, retrying every 10 s: ${r.body.error}`);
    said = r.body.error;
    await sleep(10_000);
  }
};
/** Polls GET /api/export/:id until the job is no longer running; `onRunning(time)` on every running poll. */
const waitExport = async (id, { every = 1500, onRunning } = {}) => {
  for (let misses = 0; ; ) {
    await sleep(every);
    let job;
    try {
      job = (await getJson(`${WORKBENCH}/api/export/${id}`)).body;
      misses = 0;
    } catch (e) {
      if (++misses >= 10) throw new Error(`lost contact with the Workbench while exporting: ${e?.message ?? e}`);
      continue; // a busy dev server can miss a poll
    }
    if (job.status !== "running") return job;
    onRunning?.(Date.now());
  }
};
/** Moves a finished export out of workbench/exports/ (retries a moment for Windows file locks). */
const keep = (wbRelative, dest) => {
  const src = join(wb, wbRelative);
  mkdirSync(dirname(dest), { recursive: true });
  for (let i = 0; i < 5; i++) {
    try {
      renameSync(src, dest);
      return dest;
    } catch {
      sleepSync(300);
    }
  }
  return src;
};
const EXT = { mp4: ".mp4", still: ".png", "png-seq": "-alpha-png", prores: "-alpha.mov" };

// —— mode 1: format matrix ——
const runMatrix = async () => {
  const up = await getJson(`${WORKBENCH}/api/export/none`).catch((e) => ({ error: e }));
  if (up.error || up.status !== 404) fail(`no Workbench export API at ${WORKBENCH} (${up.error?.message ?? `HTTP ${up.status}`})`);
  for (const pilot of pilots.filter((p) => !ONLY || ONLY.includes(p.id))) {
    const len = CLIP ?? pilot.duration;
    for (const aspect of aspects) {
      const size = ASPECTS[aspect];
      const tag = `${pilot.id}-${aspect.replace(":", "x")}`;
      const unsupported = pilot.formats.includes(aspect) ? null : (pilot.unsupported ?? "not in the card's formats");
      for (const format of ["mp4", "still", ...(aspect === "9:16" ? ["png-seq", "prores"] : [])]) {
        const alphaFmt = format === "png-seq" || format === "prores";
        const props = alphaFmt && pilot.bgOff ? pilot.bgOff : {};
        const cell = { pilot: pilot.id, aspect, format, props, clipFrames: len, problems: [] };
        process.stdout.write(`• ${tag} ${format} … `);
        try {
          if (alphaFmt && pilot.alpha !== "opaque" && !pilot.bgOff) cell.problems.push("the card has no showBg (background) toggle");
          const project = projectFor(`verify-pilot ${tag}${alphaFmt && pilot.bgOff ? " bg-off" : ""}`, pilot.id, size, len, props);
          const s = await startExport({ project, format, ...(format === "still" ? { frame: Math.floor(len / 2) } : {}) });
          if (s.error) throw new Error(s.error);
          const t0 = Date.now();
          const job = await waitExport(s.id);
          Object.assign(cell, { seconds: secs(Date.now() - t0), waitedSeconds: s.waitedSeconds, workbenchAlpha: job.alpha ?? null });
          if (job.status !== "done") throw new Error(`export ${job.status ?? "lost"}: ${job.lastLine ?? job.error ?? ""}`);
          const file = keep(job.output, join(out, "exports", `${tag}-${format}${EXT[format]}`));
          cell.output = rel(file);
          const r =
            format === "mp4"
              ? checkMp4(file, size, len, join(out, "sheets", `${tag}.jpg`))
              : format === "still"
                ? checkStill(file, size)
                : format === "png-seq"
                  ? checkSeq(file, size, len, pilot.alpha, join(out, "sheets", `${tag}-alpha-png.jpg`))
                  : checkProres(file, size, len, pilot.alpha);
          Object.assign(cell, r, { problems: [...cell.problems, ...r.problems] });
        } catch (e) {
          cell.problems.push(String(e?.message ?? e));
        }
        cell.result = unsupported ? "UNSUPPORTED" : cell.problems.length ? "FAIL" : alphaFmt && pilot.alpha === "opaque" ? "OPAQUE-BY-DESIGN" : "PASS";
        cell.note = unsupported ? `${unsupported}; ${cell.problems.length ? cell.problems.join("; ") : "renders, checks pass"}` : cell.problems.join("; ");
        if (cell.result === "OPAQUE-BY-DESIGN") cell.note = `${cell.fullyOpaqueFrames}/${cell.frames} frames fully opaque`;
        log(`${cell.result}${cell.seconds != null ? ` in ${cell.seconds}s` : ""}${cell.note ? ` (${cell.note})` : ""}`);
        if (cell.result === "FAIL") results.failures.push(`matrix ${tag} ${format}: ${cell.note}`);
        results.matrix.push(cell);
      }
    }
  }
};

// —— process / memory sampling: only the render's own process tree (copied from webgl-feasibility/run.mjs) ——
/** Running processes (pid + name), for the leftover check after a render. */
const procs = () => {
  if (process.platform === "win32") {
    return run("tasklist", ["/FO", "CSV", "/NH"])
      .stdout.split(/\r?\n/)
      .map((l) => l.match(/^"([^"]+)","(\d+)",/))
      .filter(Boolean)
      .map((m) => ({ name: m[1], pid: +m[2] }));
  }
  return run("ps", ["-eo", "pid=,comm="])
    .stdout.split("\n")
    .map((l) => l.trim().match(/^(\d+)\s+(.+)$/))
    .filter(Boolean)
    .map((m) => ({ name: m[2].split("/").pop(), pid: +m[1] }));
};
// Windows: one long-lived PowerShell loop prints the process table (pid, parent pid, working set,
// creation time, name) between BEGIN/END lines, so sampling never blocks this script (one sample about
// every 0.7 s). Elsewhere: `ps`, asynchronously.
const PS_LOOP =
  "while ($true) { $rows = Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,WorkingSetSize,CreationDate,Name | " +
  "ForEach-Object { '{0},{1},{2},{3},{4}' -f $_.ProcessId,$_.ParentProcessId,$_.WorkingSetSize," +
  "$(if ($_.CreationDate) { ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } else { 0 }),$_.Name }; " +
  "[Console]::Out.WriteLine('BEGIN'); foreach ($r in $rows) { [Console]::Out.WriteLine($r) }; [Console]::Out.WriteLine('END'); " +
  "[Console]::Out.Flush(); Start-Sleep -Milliseconds 500 }";
/** Peak summed working set of `rootPid` and every process below it (Remotion CLI, its browser tabs,
 *  compositor, ffmpeg), and every PID seen in that tree. Other programs (a desktop Chrome, another
 *  render) are not counted. Call it right after spawning `rootPid`: a "child" that started before then
 *  belongs to an older process whose PID Windows has given to one of ours, and is skipped. */
const treeSampler = (rootPid) => {
  const since = Date.now() - 2000; // slack for clock granularity
  const state = { peakKb: 0, samples: 0, seen: new Map() };
  const take = (rows) => {
    const kids = new Map();
    for (const r of rows) {
      if (!kids.has(r.ppid)) kids.set(r.ppid, []);
      kids.get(r.ppid).push(r);
    }
    const byPid = new Map(rows.map((r) => [r.pid, r]));
    const stack = [rootPid];
    const visited = new Set();
    let kb = 0;
    while (stack.length) {
      const pid = stack.pop();
      if (visited.has(pid)) continue;
      visited.add(pid);
      const p = byPid.get(pid);
      if (!p) continue;
      kb += p.kb;
      state.seen.set(pid, p.name);
      for (const c of kids.get(pid) ?? []) if (c.created == null || c.created >= since) stack.push(c.pid);
    }
    state.samples++;
    state.peakKb = Math.max(state.peakKb, kb);
  };
  let stop;
  if (process.platform === "win32") {
    const ps = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", PS_LOOP], { stdio: ["ignore", "pipe", "ignore"] });
    let buf = "";
    let rows = null;
    ps.stdout.on("data", (d) => {
      buf += d.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const l of lines) {
        if (l === "BEGIN") rows = [];
        else if (l === "END") {
          if (rows) take(rows);
          rows = null;
        } else if (rows) {
          const m = /^(\d+),(\d+),(\d+),(\d+),(.+)$/.exec(l);
          if (m) rows.push({ pid: +m[1], ppid: +m[2], kb: +m[3] / 1024, created: +m[4], name: m[5] });
        }
      }
    });
    stop = () => ps.kill();
  } else {
    const timer = setInterval(() => {
      execFile("ps", ["-eo", "pid=,ppid=,rss=,comm="], (err, stdout) => {
        if (err) return;
        take(
          stdout
            .split("\n")
            .map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.+)$/))
            .filter(Boolean)
            .map((m) => ({ pid: +m[1], ppid: +m[2], kb: +m[3], name: m[4].split("/").pop() })),
        );
      });
    }, 500);
    stop = () => clearInterval(timer);
  }
  return { state, stop };
};

// —— mode 2: --measure ——
let heldSlot = null;
process.on("exit", () => heldSlot?.release()); // a killed process leaves its slot file, pruned once its pid is gone
/** One CLI render of a 9:16 pilot as an alpha PNG sequence, the Workbench export's way, sampled. */
const measureRender = (label, pilot, { props = {}, concurrency = null } = {}) =>
  new Promise((resolve) => {
    const dir = join(out, "measure");
    mkdirSync(dir, { recursive: true });
    log(`\n[measure] ${label}: ${pilot.id}, ${concurrency ? `--concurrency=${concurrency}` : `config concurrency (${configConcurrency})`}${FRAMES ? `, frames ${FRAMES}` : ""}`);
    const slot = waitForRenderSlot({ webgl: pilot.webgl, label: `verify-pilot-exports ${label}` });
    if (!slot.ok) return resolve({ label, ok: false, error: slot.message });
    heldSlot = slot;
    const prepared = prepareRenderPublic(wb, "pilot-measure");
    const propsFile = join(dir, `.props-${label}.json`);
    writeFileSync(propsFile, JSON.stringify({ project: projectFor(`measure ${label}`, pilot.id, ASPECTS["9:16"], pilot.duration, props), renderExact: true, transparent: true }));
    const target = join(dir, label);
    const argv = [cli, "render", "src/remotion/index.ts", "Main", target, `--props=${propsFile}`, `--public-dir=${prepared.dir}`, "--sequence", "--image-format=png", "--log=verbose"];
    if (concurrency) argv.push(`--concurrency=${concurrency}`);
    if (FRAMES) argv.push(`--frames=${FRAMES}`);
    const t0 = Date.now();
    let tFirstFrame = null;
    let minFreeMB = os.freemem() / 2 ** 20;
    const lines = [];
    const child = spawn(process.execPath, argv, { cwd: wb });
    const tree = treeSampler(child.pid);
    const onData = (b) => {
      for (const raw of b.toString().split(/\r?\n/)) {
        const l = raw.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "");
        if (!l.trim()) continue;
        lines.push(`${((Date.now() - t0) / 1000).toFixed(2)}s ${l}`);
        // render phase = from the first frame request to exit (bundling and browser start excluded)
        if (tFirstFrame === null && /Setting the current frame to \d+|Rendered \d+\/\d+/.test(l)) tFirstFrame = Date.now();
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    const freeSampler = setInterval(() => (minFreeMB = Math.min(minFreeMB, os.freemem() / 2 ** 20)), 500);
    child.on("close", (code) => {
      clearInterval(freeSampler);
      tree.stop();
      slot.release();
      heldSlot = null;
      const t1 = Date.now();
      writeFileSync(join(dir, `${label}.log`), lines.join("\n") + "\n");
      rmSync(propsFile, { force: true });
      prepared.cleanup();
      setTimeout(() => {
        // processes of this render's tree that are still running (matched by PID and name)
        const alive = procs();
        const leftover = [...tree.state.seen]
          .filter(([pid, name]) => pid !== child.pid && alive.some((a) => a.pid === pid && a.name.toLowerCase() === name.toLowerCase()))
          .map(([pid, name]) => `${name} (${pid})`);
        const r = {
          label,
          pilot: pilot.id,
          tabs: concurrency ?? `config (${configConcurrency})`,
          ok: code === 0,
          exitCode: code,
          wallSeconds: secs(t1 - t0),
          renderSeconds: tFirstFrame ? secs(t1 - tFirstFrame) : null,
          peakRenderProcessMB: tree.state.samples ? Math.round(tree.state.peakKb / 1024) : null,
          memorySamples: tree.state.samples,
          minSystemFreeMB: Math.round(minFreeMB),
          leftoverProcesses: leftover,
          publicCopyRemoved: !existsSync(prepared.dir),
          errors: lines.filter((l) => /\b(Error|CONTEXT_LOST|GL_INVALID|WebGL: )/i.test(l) && !/^\S+\s+at /.test(l)).slice(0, 8),
          output: target,
        };
        r.frames = seqFiles(target).length;
        r.msPerFrame = r.renderSeconds && r.frames ? Math.round((r.renderSeconds * 1000) / r.frames) : null;
        log(`  ${r.ok ? "ok" : `FAILED (exit ${code})`}: ${r.frames} frames, wall ${r.wallSeconds}s, render ${r.renderSeconds}s, peak ${r.peakRenderProcessMB} MB, min free ${r.minSystemFreeMB} MB`);
        resolve(r);
      }, 1500);
    });
  });

const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
/** Decoded RGBA bytes of one frame, to measure how far two "different" files really differ. */
const rgba = (file) => run("ffmpeg", ["-v", "error", "-i", file, "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { encoding: "buffer" }).stdout;
const pixelDiff = (fa, fb) => {
  const a = rgba(fa);
  const b = rgba(fb);
  if (a.length !== b.length) return { maxChannelDiff: 255, pixels: -1 };
  let max = 0;
  let pixels = 0;
  for (let i = 0; i < a.length; i += 4) {
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]), Math.abs(a[i + 3] - b[i + 3]));
    if (d) {
      pixels++;
      if (d > max) max = d;
    }
  }
  return { maxChannelDiff: max, pixels };
};
/** Frame-by-frame comparison of two PNG sequences: SHA-256 first, decoded pixels for the files that differ. */
const compareSeqs = (dirA, dirB) => {
  const fa = seqFiles(dirA);
  const fb = seqFiles(dirB);
  const differing = fa.filter((f, i) => !fb[i] || sha(join(dirA, f)) !== sha(join(dirB, fb[i])));
  const diffs = differing.filter((f) => fb.includes(f)).map((f) => pixelDiff(join(dirA, f), join(dirB, f)));
  return {
    identical: fa.length > 0 && fa.length === fb.length && differing.length === 0,
    frames: [fa.length, fb.length],
    differingFrames: differing.length,
    maxChannelDiff: diffs.length ? Math.max(...diffs.map((d) => d.maxChannelDiff)) : 0,
    maxDifferingPixelsPerFrame: diffs.length ? Math.max(...diffs.map((d) => d.pixels)) : 0,
  };
};
const MAX_TAB_DIFF = 1; // two tabs vs one: largest channel difference allowed (as the 2B feasibility gate)…
const MAX_TAB_PIXELS = 64; // …on at most this many pixels per frame
const cmpText = (c) => (c.identical ? "bit-identical" : `${c.differingFrames} frame(s) differ, max ${c.maxChannelDiff}/255 on ≤ ${c.maxDifferingPixelsPerFrame} px per frame`);

const runMeasure = async () => {
  const pack = byId["alds-pack-label-wrap"];
  const dual = byId["alds-reveal-dual-layer"];
  const expected = FRAMES ? Number(FRAMES.split("-")[1]) - Number(FRAMES.split("-")[0]) + 1 : pack.duration;
  const runs = [];
  runs.push(await measureRender("A-pack-1tab", pack, { props: pack.bgOff ?? {}, concurrency: 1 }));
  runs.push(await measureRender("B-pack-1tab", pack, { props: pack.bgOff ?? {}, concurrency: 1 }));
  runs.push(await measureRender("C-pack-2tabs", pack, { props: pack.bgOff ?? {}, concurrency: 2 }));
  runs.push(await measureRender("D-dual-layer-config", dual, {}));
  const [a, b, c, d] = runs;
  const m = { expectedFrames: { pack: expected, dualLayer: FRAMES ? expected : dual.duration }, configConcurrency, runs, problems: [] };
  for (const r of runs) {
    const want = r === d ? m.expectedFrames.dualLayer : expected;
    if (!r.ok) m.problems.push(`${r.label}: ${r.error ?? `exit ${r.exitCode}`}`);
    else if (r.frames !== want) m.problems.push(`${r.label}: ${r.frames}/${want} frames`);
    if (r.leftoverProcesses?.length) m.problems.push(`${r.label} left ${r.leftoverProcesses.join(", ")} running`);
    if (r.ok && !r.publicCopyRemoved) m.problems.push(`${r.label} left its public/ copy`);
  }
  if (a.ok && b.ok) {
    m.aVsB = compareSeqs(a.output, b.output);
    if (!m.aVsB.identical) m.problems.push(`one-tab runs A and B are not bit-identical: ${cmpText(m.aVsB)}`);
  }
  if (a.ok && c.ok) {
    m.cVsA = compareSeqs(c.output, a.output);
    if (m.cVsA.maxChannelDiff > MAX_TAB_DIFF || m.cVsA.maxDifferingPixelsPerFrame > MAX_TAB_PIXELS) m.problems.push(`two tabs (C) vs one tab (A): ${cmpText(m.cVsA)}`);
  }
  const size = ASPECTS["9:16"];
  for (const [r, rule] of [[a, pack.alpha], [d, dual.alpha]]) {
    const files = r.ok ? seqFiles(r.output) : [];
    if (!files.length) continue;
    const input = seqInput(r.output, files);
    r.frameChecks = judgeFrames(frameStats(input, size), rule, { timing: !FRAMES });
    const sh = alphaSheet(input, files.length, join(out, "sheets", `measure-${r.label}.jpg`));
    r.sheet = sh.sheet ?? null;
    if (sh.problem) r.frameChecks.problems.push(sh.problem);
    for (const p of r.frameChecks.problems) m.problems.push(`${r.label}: ${p}`);
  }
  m.pass = m.problems.length === 0;
  for (const p of m.problems) results.failures.push(`measure: ${p}`);
  results.measure = m;
  log(`\n[measure] A vs B: ${m.aVsB ? cmpText(m.aVsB) : "n/a"} · C vs A: ${m.cVsA ? cmpText(m.cVsA) : "n/a"} · ${m.pass ? "PASS" : `FAIL (${m.problems.join("; ")})`}`);
};

// —— mode 3: --concurrency-check ——
/** Watches the render-slot registry (SLOTS): first / last time each slot file was seen. */
const slotWatcher = () => {
  const seen = new Map();
  const current = () => {
    const now = [];
    for (const f of existsSync(SLOTS) ? readdirSync(SLOTS) : []) {
      if (!f.endsWith(".json")) continue;
      try {
        now.push({ file: f, ...JSON.parse(readFileSync(join(SLOTS, f), "utf8")) });
      } catch {
        // released meanwhile
      }
    }
    return now;
  };
  const tick = () => {
    const t = Date.now();
    for (const e of current()) seen.set(e.file, { ...e, first: seen.get(e.file)?.first ?? t, last: t });
  };
  tick();
  const timer = setInterval(tick, 250);
  return {
    find: (re) => [...seen.values()].find((s) => re.test(s.label)),
    present: (re) => current().filter((e) => re.test(e.label)),
    stop: () => clearInterval(timer),
  };
};
/** Starts `verify-presets.mjs --only <id> --no-write`, keeping its output with arrival times. */
const startVerifyPresets = (id) => {
  const p = { id, t0: Date.now(), lines: [], exit: null };
  const child = spawn(process.execPath, [join(repo, "alds", "scripts", "verify-presets.mjs"), "--only", id, "--no-write"], { cwd: repo });
  let buf = "";
  const on = (b) => {
    buf += b.toString();
    const parts = buf.split(/\r?\n/);
    buf = parts.pop();
    for (const text of parts) if (text.trim()) p.lines.push({ t: Date.now(), text });
  };
  child.stdout.on("data", on);
  child.stderr.on("data", on);
  p.done = new Promise((r) =>
    child.on("close", (code) => {
      if (buf.trim()) p.lines.push({ t: Date.now(), text: buf });
      p.exit = code;
      p.t1 = Date.now();
      r(code);
    }),
  );
  return p;
};
const until = async (fn, timeoutMs, every = 250) => {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const v = fn();
    if (v || Date.now() > deadline) return v;
    await sleep(every);
  }
};

const runConcurrencyCheck = async () => {
  const pack = byId["alds-pack-label-wrap"];
  const dual = byId["alds-reveal-dual-layer"];
  const steps = [];
  const step = (name, pass, detail, timings) => {
    steps.push({ name, result: pass ? "PASS" : "FAIL", detail, timings });
    log(`  ${pass ? "PASS" : "FAIL"} ${name}: ${detail}`);
    if (!pass) results.failures.push(`concurrency-check ${name}: ${detail}`);
  };
  const slots = slotWatcher();
  const exportName = "verify-pilot slot-check pack shot";
  try {
    // (a) a WebGL Workbench export runs; a DOM verify-presets render must wait for it
    log("\n[concurrency] (a) Workbench WebGL export, then verify-presets alds-type-headline beside it");
    const s = await startExport({ project: projectFor(exportName, pack.id, ASPECTS["9:16"], pack.duration), format: "mp4" });
    if (s.error) step("a: DOM render waits for a WebGL export", false, `export refused: ${s.error}`, {});
    else {
      const tAccepted = Date.now();
      const wbSlot = slots.present(/^Workbench export "verify-pilot slot-check/)[0];
      const vp = startVerifyPresets("alds-type-headline");
      let lastRunning = tAccepted;
      const job = await waitExport(s.id, { every: 500, onRunning: (t) => (lastRunning = t) });
      const tDone = Date.now();
      await vp.done;
      if (job.status === "done") keep(job.output, join(out, "concurrency", "a-pack-shot-export.mp4"));
      const vpSlot = slots.find(/^verify-presets alds-type-headline$/);
      const waitLine = vp.lines.find((l) => /^waiting for .*Workbench export/.test(l.text));
      const timings = {
        exportSeconds: secs(tDone - tAccepted),
        verifyPresetsWaitedSeconds: vpSlot ? secs(vpSlot.first - vp.t0) : null,
        renderStartAfterExportLastSeenRunningSeconds: vpSlot ? secs(vpSlot.first - lastRunning) : null,
        verifyPresetsTotalSeconds: secs(vp.t1 - vp.t0),
      };
      const problems = [];
      if (!wbSlot?.webgl) problems.push("the Workbench export held no WebGL slot");
      if (job.status !== "done") problems.push(`export ${job.status}: ${job.lastLine}`);
      if (!waitLine) problems.push(vpSlot && vpSlot.first > lastRunning ? "inconclusive: the export finished before verify-presets reached its slot" : "verify-presets never said it was waiting for the Workbench export");
      if (!vpSlot) problems.push("verify-presets never took a render slot");
      else if (vpSlot.first <= lastRunning) problems.push(`verify-presets started rendering ${secs(lastRunning - vpSlot.first)} s before the export was last seen running`);
      if (vp.exit !== 0) problems.push(`verify-presets exit ${vp.exit}`);
      step(
        "a: DOM render waits for a WebGL export",
        !problems.length,
        problems.length ? problems.join("; ") : `verify-presets printed "${waitLine.text.slice(0, 110)}…" and took its slot ${timings.renderStartAfterExportLastSeenRunningSeconds} s after the export was last seen running`,
        timings,
      );
    }

    // (b) a WebGL verify-presets render runs; a DOM Workbench export must be refused with the slot message
    log("[concurrency] (b) verify-presets alds-pack-label-wrap, then a Workbench DOM export beside it");
    const vp2 = startVerifyPresets("alds-pack-label-wrap");
    const glSlot = await until(() => slots.present(/^verify-presets alds-pack-label-wrap$/)[0] ?? (vp2.exit !== null ? "exited" : null), 30 * 60_000);
    if (!glSlot || glSlot === "exited") {
      await vp2.done;
      step("b: DOM export refused beside a WebGL render", false, `verify-presets ${glSlot === "exited" ? `exited (${vp2.exit}) before taking its slot` : "took no slot within 30 min"}`, {});
    } else {
      const t = Date.now();
      const r = await getJson(`${WORKBENCH}/api/export`, { method: "POST", body: JSON.stringify({ project: projectFor("verify-pilot slot-check dual layer", dual.id, ASPECTS["9:16"], dual.duration), format: "mp4" }) });
      const responseMs = Date.now() - t;
      if (r.body.id) await waitExport(r.body.id); // the policy failed: let that export finish so nothing is left running
      await vp2.done;
      const msg = String(r.body.error ?? "");
      const ok = r.status === 409 && /^Another render is running: verify-presets alds-pack-label-wrap \(WebGL, process \d+/.test(msg) && msg.includes("nothing else renders while a WebGL render runs");
      step(
        "b: DOM export refused beside a WebGL render",
        ok,
        `HTTP ${r.status} in ${responseMs} ms: ${msg.slice(0, 220) || JSON.stringify(r.body)}${vp2.exit !== 0 ? ` (verify-presets itself exited ${vp2.exit})` : ""}`,
        { responseMs, verifyPresetsTotalSeconds: secs(vp2.t1 - vp2.t0) },
      );
    }

    // (c) no slot file of these jobs is left
    const left = slots.present(/^(verify-presets (alds-(type-headline|pack-label-wrap)|render environment)|Workbench export "verify-pilot slot-check.*")$/);
    step("c: slot files removed", !left.length, left.length ? `left: ${left.map((e) => `${e.file} (${e.label})`).join(", ")}` : "no slot file of these jobs remains", {});
  } catch (e) {
    step("run", false, String(e?.message ?? e), {});
  } finally {
    slots.stop();
  }
  results.concurrencyCheck = { steps };
};

// —— run the modes, then the summary ——
log(`verify-pilot-exports ${stamp} · ${env.os} · ${env.cpu} · ${env.ramGB} GB · Node ${env.node} · Remotion ${env.remotion}`);
if (MEASURE) run(process.execPath, [join(wb, "scripts", "gen-index.mjs")], { cwd: wb }); // CLI renders bundle the card index
for (const [on, name, fn] of [[MATRIX, "matrix", runMatrix], [MEASURE, "measure", runMeasure], [CONCURRENCY, "concurrency-check", runConcurrencyCheck]]) {
  if (!on) continue;
  try {
    await fn();
  } catch (e) {
    results.failures.push(`${name} stopped: ${e?.stack ?? e}`);
    log(`${name} stopped: ${e?.message ?? e}`);
  }
}

const FORMAT_COLS = [["mp4", "MP4 (H.264)"], ["still", "Still (PNG, mid frame)"], ["png-seq", "PNG sequence (alpha, bg off)"], ["prores", "ProRes 4444 (alpha, bg off)"]];
const cellText = (c) => (c ? `${c.result}${c.seconds != null ? ` · ${c.seconds} s` : ""}${c.note ? `: ${c.note}` : ""}`.replace(/\|/g, "/") : "—");
const md = [
  `# Pilot export verification — ${stamp}`,
  "",
  `Machine: ${env.os} · ${env.cpu} · ${env.ramGB} GB · ${env.gpus.join("; ") || "GPU ?"} · Node ${env.node} · Remotion ${env.remotion}`,
  `${env.ffmpeg}${WORKBENCH ? ` · Workbench ${WORKBENCH}` : ""}`,
  "",
  `**Result: ${results.failures.length ? "FAIL" : "PASS"}**${results.failures.map((f) => `\n- ${f}`).join("")}`,
];
if (results.matrix.length) {
  md.push(
    "",
    `## Format matrix${CLIP ? ` (quick check: ${CLIP}-frame clips; alpha rules that depend on timing skipped)` : ""}`,
    "",
    "Pilots: " + pilots.filter((p) => results.matrix.some((c) => c.pilot === p.id)).map((p) => `\`${p.id}\` ${CLIP ?? p.duration} frames, formats ${p.formats.join(" ")}, alpha: ${p.alpha}${p.bgOff ? " (showBg off)" : ""}`).join(" · "),
    "",
    "Seconds = export time after the Workbench accepted the job. PASS = every check of that export passed; UNSUPPORTED = aspect not in the card's formats (rendered and checked anyway); OPAQUE-BY-DESIGN = alpha export of full-frame image layers.",
    "",
    `| Pilot | Aspect | ${FORMAT_COLS.map(([, t]) => t).join(" | ")} |`,
    `|---|---|${FORMAT_COLS.map(() => "---").join("|")}|`,
    ...[...new Set(results.matrix.map((c) => `${c.pilot}|${c.aspect}`))].map((k) => {
      const [pilot, aspect] = k.split("|");
      return `| ${pilot} | ${aspect} | ${FORMAT_COLS.map(([f]) => cellText(results.matrix.find((c) => c.pilot === pilot && c.aspect === aspect && c.format === f))).join(" | ")} |`;
    }),
    "",
    "Alpha frame checks: " +
      (results.matrix
        .filter((c) => c.frames != null)
        .map((c) => `${c.pilot} ${c.format}: ${c.frames} frames, ${c.emptyAtStart}/${c.emptyAtEnd} empty at start/end, ${c.framesWithClearCorners} with clear corners + opaque subject, ${c.fullyOpaqueFrames} fully opaque, mid-frame alpha ${c.midFrameAlpha?.join("–")}`)
        .join(" · ") || "none run"),
    "",
    "Contact sheets: " + (results.matrix.filter((c) => c.sheet).map((c) => `\`${c.sheet}\``).join(", ") || "none"),
  );
}
if (results.measure) {
  const m = results.measure;
  md.push(
    "",
    `## WebGL measurements (CLI, 9:16 full size, alpha PNG sequence${FRAMES ? `, frames ${FRAMES}` : ""}) — ${m.pass ? "PASS" : "FAIL"}`,
    "",
    "Peak MB: summed working set of the render's own process tree (CLI, browser, compositor). Render s: first frame request to exit.",
    "",
    "| Run | Pilot | Browser tabs | Frames | Wall s | Render s | ms / frame | Peak MB | Min free system MB | Leftover processes |",
    "|---|---|---|---|---|---|---|---|---|---|",
    ...m.runs.map((r) => `| ${r.label} | ${r.pilot ?? "?"} | ${r.tabs ?? "?"} | ${r.frames ?? "—"} | ${r.wallSeconds ?? "—"} | ${r.renderSeconds ?? "—"} | ${r.msPerFrame ?? "—"} | ${r.peakRenderProcessMB ?? "—"} | ${r.minSystemFreeMB ?? "—"} | ${r.leftoverProcesses?.length ?? "—"} |`),
    "",
    `A vs B (one tab, repeated, SHA-256): ${m.aVsB ? cmpText(m.aVsB) : "not compared"}`,
    `C vs A (two tabs vs one, pixels): ${m.cVsA ? cmpText(m.cVsA) : "not compared"} (allowed: ≤ ${MAX_TAB_DIFF}/255 on ≤ ${MAX_TAB_PIXELS} px per frame)`,
    ...m.runs.filter((r) => r.frameChecks).map((r) => `${r.label} frames: ${r.frameChecks.problems.length ? r.frameChecks.problems.join("; ") : "ok"} (${r.frameChecks.framesWithClearCorners} clear-corner frames, ${r.frameChecks.fullyOpaqueFrames} fully opaque)${r.sheet ? ` · sheet \`${r.sheet}\`` : " · no sheet"}`),
    ...m.runs.filter((r) => r.errors?.length).map((r) => `${r.label} flagged log lines: ${r.errors.length}, first: ${r.errors[0].slice(0, 160)}`),
  );
}
if (results.concurrencyCheck) {
  md.push(
    "",
    "## Render-slot policy, live",
    "",
    "| Step | Result | Detail | Timings |",
    "|---|---|---|---|",
    ...results.concurrencyCheck.steps.map((s) => `| ${s.name} | ${s.result} | ${s.detail.replace(/\|/g, "/")} | ${Object.entries(s.timings ?? {}).map(([k, v]) => `${k} ${v}`).join(", ")} |`),
  );
}
writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
writeFileSync(join(out, "summary.md"), md.join("\n") + "\n");
log(`\n${md.join("\n")}\n\nresults: ${rel(out)}`);
process.exitCode = results.failures.length ? 1 : 0;
