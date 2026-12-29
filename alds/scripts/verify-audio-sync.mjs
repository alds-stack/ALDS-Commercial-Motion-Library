#!/usr/bin/env node
// Measure where sound lands in real exports, and record it for the MP4 export's audio-start correction.
//
//   node alds/scripts/verify-audio-sync.mjs              # measure, check the correction, update the record
//   node alds/scripts/verify-audio-sync.mjs --no-write   # measure only
//
// It renders a 5 s test project through the Workbench's `Main` composition with the same Remotion CLI
// arguments as the Workbench export: a white flash and a click start together on frames 0, 30, 60 and 90.
// The clicks are then found in the decoded sound of each file (cross-correlation with the click), which
// gives how many samples after its frame each click is heard:
//
//   MP4 · H.264 + AAC         the path the correction is for
//   MOV · ProRes 4444 + PCM   the control: no AAC encoder, expected exact, never corrected
//
// The MP4 is then corrected with exactly the measured delay (workbench/scripts/audio-sync.mjs) and measured
// again. Only if the clicks are then on their frames, and the PCM path was exact, is the delay written to
// alds/catalog/audio-sync.json together with the Remotion version it was measured with. The Workbench
// export and the render scripts apply it only while that version is the installed one.
//
// Run it again after every Remotion upgrade (test:alds fails until you do), and once on each kind of
// machine you export on. It measures what a decoder that follows the file plays; it cannot tell you how a
// particular player or social platform treats the file, and nobody listens to anything here.
//
// One run at a time: a second run is refused while the first is measuring (its probe renders and settings
// file are in alds/out/audio-sync/), and the record is replaced in one step.
//
// Needs: workbench dependencies installed (cd workbench && npm install), ffmpeg on PATH.
// Offline / sandboxed machines: set REMOTION_BROWSER_EXECUTABLE to a chrome-headless-shell.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { applyAacStartFix, installedRemotionVersion, readMp4Timing } from "../../workbench/scripts/audio-sync.mjs";
import { exportPlan } from "../../workbench/scripts/export-plan.mjs";
import { claimOutput } from "../../workbench/scripts/render-output.mjs";
import { prepareRenderPublic } from "../../workbench/scripts/render-public.mjs";
import { waitForRenderSlot } from "../../workbench/scripts/render-slots.mjs";
import { writeFileAtomic } from "../../workbench/scripts/replace-file.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const wb = join(repo, "workbench");
const outDir = join(repo, "alds", "out", "audio-sync");
const recordFile = join(repo, "alds", "catalog", "audio-sync.json");
const write = !process.argv.includes("--no-write");
const RATE = 48000;
const FPS = 30;
const CLICK_FRAMES = [0, 30, 60, 90]; // whole milliseconds at 30 fps: Remotion places sound at whole milliseconds
const FRAMES = 150;
const BURST = 192; // 4 ms

const run = (cmd, argv, opts = {}) => spawnSync(cmd, argv, { maxBuffer: 256 * 1024 * 1024, ...opts });
const fail = (msg) => {
  console.error(`verify-audio-sync: ${msg}`);
  process.exit(1);
};

const cli = join(wb, "node_modules", "@remotion", "cli", "remotion-cli.js");
if (!existsSync(cli)) fail("run `npm install` in workbench/ first");
const ffmpegVersion = /ffmpeg version (\S+)/.exec(run("ffmpeg", ["-version"], { encoding: "utf8" }).stdout ?? "")?.[1];
if (!ffmpegVersion) fail("ffmpeg not found (install ffmpeg)");
const remotion = installedRemotionVersion(wb);
if (!remotion) fail("Remotion is not installed in workbench/node_modules");

/** The click: 4 ms of decaying noise with a hard start, the same numbers on every machine. */
const click = (() => {
  let seed = 7;
  const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
  const raw = Array.from({ length: BURST }, (_, n) => noise() * Math.exp(-n / 58));
  const soft = raw.map((v, n) => (v + (raw[n - 1] ?? 0)) / 2); // keeps it below the AAC encoder's 18 kHz cut
  const peak = Math.max(...soft.map(Math.abs));
  return soft.map((v) => Math.round((0.8 * v * 32767) / peak));
})();

const writeProbeWav = (file) => {
  const samples = RATE / 4; // 250 ms
  const data = Buffer.alloc(samples * 4);
  click.forEach((v, n) => {
    data.writeInt16LE(v, n * 4);
    data.writeInt16LE(v, n * 4 + 2);
  });
  const head = Buffer.alloc(44);
  head.write("RIFF", 0, "latin1");
  head.writeUInt32LE(36 + data.length, 4);
  head.write("WAVEfmt ", 8, "latin1");
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 4, 28);
  head.writeUInt16LE(4, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36, "latin1");
  head.writeUInt32LE(data.length, 40);
  writeFileSync(file, Buffer.concat([head, data]));
};

const PROBE_FILE = "alds-audio-sync-probe.wav";
const clip = (cardId, i, start, duration, props) => ({ id: `${cardId}-${i}`, cardId, start, duration, inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0, props });
const project = {
  name: "audio-sync-probe",
  fps: FPS,
  width: 360,
  height: 640,
  background: "#000000",
  tracks: [
    { id: "trk-flash", name: "flash", clips: CLICK_FRAMES.map((f, i) => clip("bg-white", i, f, 2, { color: "#ffffff" })) },
    { id: "trk-click", name: "click", clips: CLICK_FRAMES.map((f, i) => clip("audio-clip", i, f, 8, { file: PROBE_FILE, volume: 1 })) },
    { id: "trk-bg", name: "bg", clips: [clip("bg-ink", 0, 0, FRAMES, { color: "#000000" })] },
  ],
};

/** Decode the first sound track to mono 16-bit samples with ffmpeg. */
const decode = (file) => {
  const r = run("ffmpeg", ["-v", "error", "-i", file, "-map", "0:a:0", "-ac", "1", "-ar", String(RATE), "-c:a", "pcm_s16le", "-f", "wav", "-"]);
  if (r.status !== 0) fail(`ffmpeg could not decode ${relative(repo, file)}: ${String(r.stderr).trim().split("\n").pop()}`);
  const at = r.stdout.indexOf("data", 0, "latin1");
  if (at < 0) fail(`ffmpeg returned no sound for ${relative(repo, file)}`);
  const bytes = r.stdout.subarray(at + 8);
  return new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length >> 1);
};

/** For each click frame: how many samples after the frame's start the click is found, and how well it matches. */
const measureClicks = (file) => {
  const x = decode(file);
  const energy = Math.sqrt(click.reduce((s, v) => s + v * v, 0));
  return CLICK_FRAMES.map((frame) => {
    const nominal = Math.round((frame / FPS) * RATE);
    let best = -Infinity;
    let bestAt = 0;
    for (let k = Math.max(0, nominal - 2400); k <= Math.min(x.length - BURST, nominal + 7200); k++) {
      let dot = 0;
      for (let n = 0; n < BURST; n++) dot += x[k + n] * click[n];
      if (dot > best) {
        best = dot;
        bestAt = k;
      }
    }
    let own = 0;
    for (let n = 0; n < BURST; n++) own += x[bestAt + n] * x[bestAt + n];
    return { frame, lag: bestAt - nominal, match: own > 0 ? best / (energy * Math.sqrt(own)) : 0 };
  });
};

/** Frames of the picture that are white (the flashes). */
const flashFrames = (file) => {
  const r = run("ffmpeg", ["-v", "error", "-i", file, "-map", "0:v:0", "-vf", "scale=8:8,format=gray", "-f", "rawvideo", "-"]);
  if (r.status !== 0) fail(`ffmpeg could not read the picture of ${relative(repo, file)}`);
  const lit = [];
  for (let f = 0; f * 64 < r.stdout.length; f++) {
    let sum = 0;
    for (let i = 0; i < 64; i++) sum += r.stdout[f * 64 + i];
    if (sum / 64 > 128) lit.push(f);
  }
  return lit;
};

/** One lag for the file: every click must agree, and must really be the click. */
const lagOf = (label, clicks) => {
  const lags = [...new Set(clicks.map((c) => c.lag))];
  const weakest = Math.min(...clicks.map((c) => c.match));
  if (weakest < 0.9) fail(`${label}: a click was not found clearly (match ${weakest.toFixed(3)}); nothing was recorded`);
  if (lags.length !== 1) fail(`${label}: the clicks disagree (${clicks.map((c) => c.lag).join(", ")} samples); nothing was recorded`);
  return lags[0];
};
const describe = (lag) => (lag === 0 ? "on their frames" : `${Math.abs(lag)} samples (${((Math.abs(lag) / RATE) * 1000).toFixed(2)} ms, ${((Math.abs(lag) / RATE) * FPS).toFixed(2)} frames) ${lag > 0 ? "late" : "early"}`);

// Preparation. A step that fails stops here with its reason: a measurement from a stale card index, or
// beside another run writing the same probe files, would be recorded as if it were good.
const index = run(process.execPath, [join(wb, "scripts", "gen-index.mjs")], { cwd: wb, encoding: "utf8" });
if (index.status !== 0) {
  const said = String(index.error?.message ?? (index.stderr || index.stdout) ?? "").trim().split("\n").slice(-8).join("\n");
  fail(`the card index could not be built (workbench/scripts/gen-index.mjs), so nothing was measured.\n${said}`);
}
// One run at a time (workbench/scripts/render-output.mjs): the working folder of the first probe is this
// run's hold on alds/out/audio-sync/ and keeps its settings file. The probe renders themselves are scratch
// measurements, rendered again on every run and written in place.
const job = claimOutput(join(outDir, "probe.mp4"), { label: "verify-audio-sync" });
if (!job.ok) fail(job.message);
let dropRenderPublic = () => {};
let heldSlot = null;
process.on("exit", () => {
  dropRenderPublic();
  heldSlot?.release();
  job.release();
});
let renderPublic;
try {
  ({ dir: renderPublic, cleanup: dropRenderPublic } = prepareRenderPublic(wb, "audio-sync"));
} catch (e) {
  fail(`workbench/public could not be copied for the render: ${e?.message ?? e}`);
}
const propsFile = job.file("props.json");
writeProbeWav(join(renderPublic, PROBE_FILE));

// The Workbench export's own arguments for each format (workbench/scripts/export-plan.mjs).
const PATHS = [
  { key: "mp4-h264-aac", label: "MP4 · H.264 + AAC", ...exportPlan("mp4", join(outDir, "probe")) },
  { key: "mov-prores4444-pcm", label: "MOV · ProRes 4444 + PCM", ...exportPlan("prores", join(outDir, "probe")) },
];
console.log(`Audio start check · Remotion ${remotion} · decoder ffmpeg ${ffmpegVersion}`);
const expectedFlashes = CLICK_FRAMES.flatMap((f) => [f, f + 1]).join(" ");
const results = {};
for (const p of PATHS) {
  const out = p.output;
  rmSync(out, { force: true });
  writeFileSync(propsFile, JSON.stringify({ project, renderExact: true, transparent: p.transparent }));
  const slot = waitForRenderSlot({ webgl: false, label: `verify-audio-sync ${p.key}` });
  if (!slot.ok) fail(slot.message);
  heldSlot = slot;
  const r = run(process.execPath, [cli, p.cmd, "src/remotion/index.ts", "Main", out, `--props=${propsFile}`, `--public-dir=${renderPublic}`, ...p.args], { cwd: wb, encoding: "utf8" });
  slot.release();
  heldSlot = null;
  if (r.status !== 0) fail(`${p.label}: the render failed\n${String(r.stderr || r.stdout).trim().split("\n").slice(-12).join("\n")}`);
  const flashes = flashFrames(out).join(" ");
  if (flashes !== expectedFlashes) fail(`${p.label}: the flashes are on frames ${flashes || "(none)"}, expected ${expectedFlashes}; nothing was recorded`);
  const lag = lagOf(p.label, measureClicks(out));
  console.log(`  ${p.label.padEnd(26)} picture on its frames · clicks ${describe(lag)}`);
  results[p.key] = { out, lag };
}

const mp4 = results["mp4-h264-aac"];
const pcm = results["mov-prores4444-pcm"];
if (Math.abs(pcm.lag) > 1) fail(`the PCM control is not exact (${pcm.lag} samples): the measurement itself cannot be trusted; nothing was recorded`);
if (mp4.lag < 0 || mp4.lag >= RATE / 2) fail(`the MP4 delay of ${mp4.lag} samples is not something this correction handles; nothing was recorded`);

const paths = { "mov-prores4444-pcm": { lagSamples: pcm.lag, corrected: false } };
if (mp4.lag === 0) {
  console.log("  MP4 sound already starts on time: the export will not correct anything.");
  paths["mp4-h264-aac"] = { lagBeforeSamples: 0, lagAfterSamples: 0, corrected: false };
} else {
  const corrected = join(outDir, "probe-corrected.mp4");
  copyFileSync(mp4.out, corrected);
  const fix = applyAacStartFix(corrected, mp4.lag);
  if (fix.status !== "corrected") fail(`the MP4 was not corrected: ${fix.message}`);
  const after = lagOf("MP4 after the correction", measureClicks(corrected));
  const flashes = flashFrames(corrected).join(" ");
  console.log(`  ${"… after the correction".padEnd(26)} picture on its frames · clicks ${describe(after)}`);
  if (flashes !== expectedFlashes) fail(`after the correction the flashes are on frames ${flashes}; nothing was recorded`);
  if (Math.abs(after) > 1) fail(`the correction left the clicks ${describe(after)}; nothing was recorded`);
  const edit = readMp4Timing(corrected).tracks.find((t) => t.handler === "soun")?.edits?.[0];
  paths["mp4-h264-aac"] = { lagBeforeSamples: mp4.lag, lagAfterSamples: after, corrected: true, editAfter: { segmentDuration: edit?.segmentDuration, mediaTime: edit?.mediaTime } };
}

const record = {
  $comment:
    "Written by alds/scripts/verify-audio-sync.mjs from real renders; do not edit by hand. Clicks placed on frames were located in each export's decoded sound. `aacPrimingSamples` is how late they were in the H.264 + AAC MP4; the MP4 export removes exactly that, and only while `remotion` is the installed version. It records what a decoder that follows the file plays, not a listening test and not any particular player.",
  remotion,
  checkedAt: new Date().toISOString(),
  sampleRate: RATE,
  aacPrimingSamples: mp4.lag,
  paths,
  probe: { fps: FPS, clickFrames: CLICK_FRAMES, frames: FRAMES, width: project.width, height: project.height },
  environment: { os: `${os.type()} ${os.release()} (${process.platform} ${process.arch})`, node: process.version, decoder: `ffmpeg ${ffmpegVersion}` },
};
if (write) {
  // one step: a write that fails part-way leaves the previous record, which the export's correction reads, whole
  try {
    writeFileAtomic(recordFile, `${JSON.stringify(record, null, 2)}\n`);
  } catch (e) {
    fail(`${relative(repo, recordFile).split("\\").join("/")} could not be updated (${e?.message ?? e}); it is unchanged.`);
  }
  console.log(`Recorded in ${relative(repo, recordFile)} (files kept in ${relative(repo, outDir)}/).`);
} else console.log("--no-write: the record was not updated.");
