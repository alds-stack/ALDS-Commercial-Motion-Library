// ALDS Phase 3A.1: what a render leaves on disk, whatever happens to it.
//
// Found by an independent review and reproduced with the real renderer before these tests were written:
//   - a render killed while it wrote its final file left the previous good MP4 as 48 invalid bytes;
//   - a render that was refused its slot had already deleted the previous PNG sequence;
//   - two project files with the same name shared one settings file and one output path.
//
// The first half runs the real alds/scripts/render-project.mjs as real processes in a throw-away copy of the
// repository layout. Only the renderer is a stand-in (the "Remotion CLI" below plays the render that the
// project file describes), so claims, staging, publishing, exit codes and clean-up are the shipped code.
// The second half tests workbench/scripts/render-output.mjs directly.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { syncBuiltinESMExports } from "node:module";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const wb = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(wb, "..");
const { mp4 } = await import(pathToFileURL(path.join(wb, "scripts/test-util-mp4.mjs")).href);
const audioSync = await import(pathToFileURL(path.join(wb, "scripts/audio-sync.mjs")).href);
const loadOutput = () => import(pathToFileURL(path.join(wb, "scripts/render-output.mjs")).href);
const POSIX = process.platform !== "win32";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, cond, ms = 20_000) => {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) assert.fail(`timed out waiting for ${what}`);
    await sleep(15);
  }
};

// —— stand-ins ——
// The renderer: reads the settings file it is given, like the real CLI does at start, and plays what the
// project's "standIn" says. Like the real one it writes a video in place at the path it is given, and a
// sequence frame by frame into the folder it is given.
const STAND_IN_RENDERER = String.raw`
const fs = require("node:fs");
const path = require("node:path");
const [, , , output, ...flags] = process.argv.slice(2);
const flag = (n) => flags.find((f) => f.startsWith("--" + n + "="))?.slice(n.length + 3);
const { project } = JSON.parse(fs.readFileSync(flag("props"), "utf8"));
const act = project.standIn ?? {};
const clips = (project.tracks ?? []).flatMap((t) => t.clips.map((c) => [c.id, c.cardId, c.start, c.duration]));
const note = (what) => act.log && fs.appendFileSync(act.log, JSON.stringify({ what, name: project.name, pid: process.pid, output, props: flag("props"), flags, clips, sceneReferences: Array.isArray(project.scenes) ? project.scenes.length : 0 }) + "\n");
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
note("start");
const sequence = flags.includes("--sequence");
// The real CLI (4.0.484, get-filename.js) splits the whole path at "." and refuses a sequence folder "with an extension".
if (sequence && output.includes(".")) {
  console.error("Error: The output directory of the image sequence cannot have an extension. Got: " + output.split(".").pop());
  process.exit(1);
}
const frames = act.frames ?? 3;
const stopAt = act.failAfter ?? act.holdAfter; // write this much, then fail or hold
const frame = (i) => fs.writeFileSync(path.join(output, "element-" + String(i).padStart(2, "0") + ".png"), project.name + " frame " + i);
if (sequence) {
  fs.mkdirSync(output, { recursive: true });
  for (let i = 0; i < (stopAt ?? frames); i++) frame(i);
} else if (stopAt !== undefined) fs.writeFileSync(output, "partial");
if (act.failAfter !== undefined) {
  console.error("Error: the stand-in render failed as scripted");
  process.exit(1);
}
if (act.holdAfter !== undefined) {
  note("holding");
  const end = Date.now() + 30000;
  while (!fs.existsSync(act.release)) {
    if (Date.now() > end) process.exit(98);
    sleep(10);
  }
  if (sequence) for (let i = stopAt; i < frames; i++) frame(i);
}
if (!sequence && !act.writeNothing) fs.writeFileSync(output, act.bytes ? Buffer.from(act.bytes, "base64") : project.name + " finished");
note("done");
`;
// The card index step: fails when <root>/gen-index.fail exists, printing that file.
const STAND_IN_GEN_INDEX = String.raw`
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const told = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "gen-index.fail");
if (fs.existsSync(told)) {
  console.error(fs.readFileSync(told, "utf8"));
  process.exit(3);
}
`;
// ffprobe and ffmpeg (POSIX only: found through PATH): any existing file "is a video", and its contact
// sheet is a text file naming the start of its content. <root>/ffmpeg.fail makes the sheet step fail.
const STAND_IN_FFPROBE = String.raw`#!/usr/bin/env node
const fs = require("node:fs");
if (process.argv.includes("-version")) process.exit(0);
const file = process.argv.at(-1);
if (!fs.existsSync(file)) {
  console.error(file + ": No such file or directory");
  process.exit(1);
}
console.log("codec_name=h264\nduration=1.000000\nsize=" + fs.statSync(file).size);
`;
const STAND_IN_FFMPEG = String.raw`#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
if (args.includes("-version")) {
  console.log("ffmpeg version 0.0-stand-in");
  process.exit(0);
}
const input = args[args.indexOf("-i") + 1];
const output = args.at(-1);
if (fs.existsSync(path.join(__dirname, "..", "ffmpeg.fail"))) {
  fs.writeFileSync(output, "partial sheet");
  console.error("ffmpeg failed as scripted");
  process.exit(1);
}
fs.writeFileSync(output, "sheet of " + fs.readFileSync(input, "latin1").slice(0, 40));
`;

/** A throw-away repository layout holding the real scripts, with the stand-ins where a render would start. */
function renderFixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "alds-render-output-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const w = path.join(root, "workbench");
  fs.mkdirSync(path.join(root, "alds/scripts"), { recursive: true });
  for (const script of ["render-project.mjs", "verify-audio-sync.mjs"]) fs.copyFileSync(path.join(repoRoot, "alds/scripts", script), path.join(root, "alds/scripts", script));
  // Phase 3B.0: the real scene modules the render script imports (the fixture's scene library starts empty)
  fs.mkdirSync(path.join(root, "alds/scenes/lib"), { recursive: true });
  for (const f of fs.readdirSync(path.join(repoRoot, "alds/scenes/lib"))) fs.copyFileSync(path.join(repoRoot, "alds/scenes/lib", f), path.join(root, "alds/scenes/lib", f));
  fs.mkdirSync(path.join(w, "scripts"), { recursive: true });
  for (const f of fs.readdirSync(path.join(wb, "scripts")))
    if (f.endsWith(".mjs") && !/^(test-|gen-index)/.test(f)) fs.copyFileSync(path.join(wb, "scripts", f), path.join(w, "scripts", f));
  fs.writeFileSync(path.join(w, "scripts/gen-index.mjs"), STAND_IN_GEN_INDEX);
  fs.mkdirSync(path.join(w, "node_modules/@remotion/cli"), { recursive: true });
  fs.writeFileSync(path.join(w, "node_modules/@remotion/cli/remotion-cli.js"), STAND_IN_RENDERER);
  fs.mkdirSync(path.join(w, "node_modules/remotion"), { recursive: true });
  fs.writeFileSync(path.join(w, "node_modules/remotion/package.json"), JSON.stringify({ version: "0.0.0-stand-in" }));
  // the audio-start measurement "made" for the stand-in version, so the real correction runs on real MP4 bytes
  fs.mkdirSync(path.join(root, "alds/catalog"), { recursive: true });
  fs.writeFileSync(path.join(root, "alds/catalog/audio-sync.json"), JSON.stringify({ remotion: "0.0.0-stand-in", sampleRate: 48000, aacPrimingSamples: 2048 }));
  fs.mkdirSync(path.join(w, "public"));
  fs.writeFileSync(path.join(w, "public/asset.txt"), "asset");
  fs.mkdirSync(path.join(root, "bin"));
  fs.writeFileSync(path.join(root, "bin/ffprobe"), STAND_IN_FFPROBE, { mode: 0o755 });
  fs.writeFileSync(path.join(root, "bin/ffmpeg"), STAND_IN_FFMPEG, { mode: 0o755 });
  const fx = { root, w, out: path.join(root, "alds/out/projects"), slots: path.join(root, "slots"), log: path.join(root, "renders.log"), release: path.join(root, "release") };
  fs.mkdirSync(fx.slots);
  return fx;
}

/** Writes <dir>/<fileName>.json: a valid Workbench project whose "standIn" tells the renderer what to play. */
const projectFile = (fx, dir, fileName, name, standIn = {}) => {
  fs.mkdirSync(path.join(fx.root, dir), { recursive: true });
  const file = path.join(fx.root, dir, `${fileName}.json`);
  const clip = { id: "c1", cardId: "bg-ink", start: 0, duration: 30, inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0, props: {} };
  fs.writeFileSync(file, JSON.stringify({ name, fps: 30, width: 360, height: 640, background: "#000000", tracks: [{ id: "t1", name: "Track", clips: [clip] }], standIn: { log: fx.log, release: fx.release, ...standIn } }));
  return file;
};

/** Starts the real script as its own process (and process group, so a test can interrupt the whole job). */
const start = (fx, args, env = {}, script = "render-project.mjs") => {
  const child = spawn(process.execPath, [path.join(fx.root, "alds/scripts", script), ...args], {
    cwd: fx.root,
    detached: POSIX,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PATH: `${path.join(fx.root, "bin")}${path.delimiter}${process.env.PATH}`, ALDS_RENDER_SLOTS_DIR: fx.slots, ALDS_AUDIO_SYNC: "", ...env },
  });
  const job = { child, out: "", err: "", exited: false };
  child.stdout.on("data", (d) => (job.out += d));
  child.stderr.on("data", (d) => (job.err += d));
  job.done = new Promise((resolve) => child.on("close", (code, signal) => {
    job.exited = true;
    resolve({ code, signal, out: job.out, err: job.err });
  }));
  return job;
};
const run = (fx, args, env) => start(fx, args, env).done;

/** What the stand-in renderer noted: one entry per "start", "holding" and "done". */
const renders = (fx, what) => {
  const all = fs.existsSync(fx.log) ? fs.readFileSync(fx.log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
  return what ? all.filter((r) => r.what === what) : all;
};
/** Every file under `dir` with its content, by relative path; an empty folder is listed as "<path>/". */
const snapshot = (dir) => {
  const found = {};
  const walk = (d, rel) => {
    const entries = fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    if (rel && !entries.length) found[`${rel}/`] = "(empty folder)";
    for (const e of entries) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(d, e.name), r);
      else found[r] = fs.readFileSync(path.join(d, e.name), "latin1");
    }
  };
  if (fs.existsSync(dir)) walk(dir, "");
  return found;
};
const seed = (fx, files) => {
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(fx.out, rel)), { recursive: true });
    fs.writeFileSync(path.join(fx.out, rel), content);
  }
};
const PREVIOUS_SEQUENCE = Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`promo-alpha-png/element-0${i}.png`, `previous frame ${i}`]));
const PREVIOUS = { "promo.mp4": "previous video", "promo-sheet.jpg": "previous sheet", ...PREVIOUS_SEQUENCE };
/** Names in the output folder, without contact sheets (those need the POSIX stand-ins and have their own test). */
const outputs = (fx) => (fs.existsSync(fx.out) ? fs.readdirSync(fx.out).filter((n) => !n.endsWith(".jpg")).sort() : []);
/** Temporary things a finished run must not leave: public copies and render slots. */
const leftBehind = (fx) => ({
  publicCopies: fs.existsSync(path.join(fx.w, ".render-tmp")) ? fs.readdirSync(path.join(fx.w, ".render-tmp")) : [],
  slots: fs.readdirSync(fx.slots).filter((f) => f.endsWith(".json")),
});
const NOTHING = { publicCopies: [], slots: [] };
/** A render slot held by another live process (this test), as render-slots.mjs writes it. */
const otherWebglRender = (fx) => {
  const file = path.join(fx.slots, "other-render.json");
  fs.writeFileSync(file, JSON.stringify({ pid: process.pid, label: "another WebGL render", webgl: true, started: new Date().toISOString(), host: os.hostname() }));
  return file;
};
const deadPid = () => spawnSync(process.execPath, ["-e", ""]).pid;

// —— 1. identical project file names in different folders ——

test("same file name in two folders: each render uses its own settings, and the second is refused while the first is under way", async (t) => {
  const fx = renderFixture(t);
  const a = projectFile(fx, "client-a", "promo", "Project A");
  const b = projectFile(fx, "client-b", "promo", "Project B");
  // Both would otherwise write alds/out/projects/promo.mp4. The first is made to wait for its render slot,
  // which is when its settings file used to be overwritten by the second.
  const blocker = otherWebglRender(fx);
  const first = start(fx, [a]);
  await until("the first render to wait for its slot", () => first.exited || /waiting for another WebGL render/.test(first.out));
  const second = start(fx, [b]);
  await until("the second render to be refused or to wait", () => second.exited || /waiting for another WebGL render/.test(second.out));
  fs.rmSync(blocker);
  const [ra, rb] = await Promise.all([first.done, second.done]);

  assert.deepEqual(renders(fx, "start").map((r) => r.name), ["Project A"], "exactly one render ran, with the first project's own settings");
  assert.equal(rb.code, 1, `the second was refused:\n${rb.err}`);
  assert.match(rb.err, /^render-project: Another render is writing .*promo\.mp4/m);
  assert.ok(rb.err.includes(a), `the message names the project file that is being rendered:\n${rb.err}`);
  assert.match(rb.err, /--name=/, "and says how to render both");
  assert.equal(ra.code, 0, ra.err);
  assert.equal(fs.readFileSync(path.join(fx.out, "promo.mp4"), "utf8"), "Project A finished");
  assert.deepEqual(outputs(fx), ["promo.mp4"], "no settings file and no working folder stay behind");
  assert.deepEqual(leftBehind(fx), NOTHING);
});

test("--name gives a render its own output beside another project with the same file name", async (t) => {
  const fx = renderFixture(t);
  const a = projectFile(fx, "client-a", "promo", "Project A");
  const b = projectFile(fx, "client-b", "promo", "Project B");
  assert.equal((await run(fx, [a])).code, 0);
  const named = await run(fx, [b, "--name=promo-b"]);
  assert.equal(named.code, 0, named.err);
  assert.deepEqual(outputs(fx), ["promo-b.mp4", "promo.mp4"]);
  assert.equal(fs.readFileSync(path.join(fx.out, "promo.mp4"), "utf8"), "Project A finished", "the other project's output is untouched");
  assert.equal(fs.readFileSync(path.join(fx.out, "promo-b.mp4"), "utf8"), "Project B finished");
  assert.deepEqual(renders(fx, "start").at(-1).flags.filter((f) => f.startsWith("--name")), [], "--name is this script's own option, not passed to the renderer");
  for (const bad of ["--name=", "--name=../elsewhere", "--name=a/b", "--name=.."]) {
    const r = await run(fx, [b, bad]);
    assert.equal(r.code, 1, `${bad} is refused`);
    assert.match(r.err, /^render-project: --name must be a file name/m, bad);
  }
  assert.deepEqual(outputs(fx), ["promo-b.mp4", "promo.mp4"], "a refused name renders nothing");
});

// —— 2. simultaneous render requests ——

test("simultaneous requests for one output: one renders, the others are refused by name, and the output is the finished file", async (t) => {
  const fx = renderFixture(t);
  const file = projectFile(fx, "projects", "promo", "Solo", { holdAfter: 0 });
  const jobs = Array.from({ length: 5 }, () => start(fx, [file]));
  await until("every request to be rendering or refused", () => jobs.filter((j) => j.exited).length + renders(fx, "holding").length === jobs.length);
  assert.equal(renders(fx, "holding").length, 1, "one render is under way; the other four were turned away before they rendered");
  fs.writeFileSync(fx.release, "");
  const results = await Promise.all(jobs.map((j) => j.done));

  assert.deepEqual(results.map((r) => r.code).sort(), [0, 1, 1, 1, 1]);
  for (const r of results.filter((x) => x.code === 1)) {
    assert.match(r.err, /^render-project: Another render is writing .*promo\.mp4: render-project promo/m);
    assert.match(r.err, /process \d+/);
  }
  assert.equal(renders(fx, "start").length, 1);
  assert.equal(fs.readFileSync(path.join(fx.out, "promo.mp4"), "utf8"), "Solo finished");
  assert.deepEqual(outputs(fx), ["promo.mp4"]);
  assert.deepEqual(leftBehind(fx), NOTHING);
});

test("renders of different outputs run side by side, each from its own working folder, and neither touches the other's files", async (t) => {
  const fx = renderFixture(t);
  const one = projectFile(fx, "projects", "one", "One", { holdAfter: 0 });
  const two = projectFile(fx, "projects", "two", "Two");
  const held = start(fx, [one]);
  await until("the first render to be under way", () => renders(fx, "holding").length === 1);
  const [working] = renders(fx, "start");
  const other = await run(fx, [two]); // starts, renders and cleans up while the first is still rendering
  assert.equal(other.code, 0, other.err);
  assert.ok(fs.existsSync(working.props), "the running render's settings file is still there after the other job finished");
  assert.equal(fs.readFileSync(working.output, "utf8"), "partial", "and so is what it has rendered so far");
  assert.notEqual(path.dirname(working.props), path.dirname(renders(fx, "start")[1].props), "the two jobs kept their settings in different folders");
  fs.writeFileSync(fx.release, "");
  assert.equal((await held.done).code, 0);
  assert.deepEqual(snapshot(fx.out), POSIX
    ? { "one-sheet.jpg": "sheet of One finished", "one.mp4": "One finished", "two-sheet.jpg": "sheet of Two finished", "two.mp4": "Two finished" }
    : { "one.mp4": "One finished", "two.mp4": "Two finished" });
  assert.deepEqual(leftBehind(fx), NOTHING);
});

// —— 3. render slot refusal · 6. existing PNG sequences ——

test("a render that is refused its slot leaves the existing PNG sequence, MP4 and sheet exactly as they were", async (t) => {
  const fx = renderFixture(t);
  const file = projectFile(fx, "projects", "promo", "Refused");
  seed(fx, PREVIOUS);
  otherWebglRender(fx);
  for (const args of [[file, "--format=png-seq"], [file], [file, "--format=prores"]]) {
    const r = await run(fx, args, { ALDS_RENDER_SLOT_WAIT_SECONDS: "0.2" });
    assert.equal(r.code, 1, `${args.slice(1).join(" ") || "mp4"}: refused`);
    assert.match(r.err, /^render-project: Gave up after waiting 1 s\. Another render is running: another WebGL render/m);
    assert.deepEqual(snapshot(fx.out), PREVIOUS, `${args.slice(1).join(" ") || "mp4"}: nothing in the output folder changed`);
  }
  assert.deepEqual(renders(fx), [], "no renderer was started");
  assert.deepEqual(leftBehind(fx), { publicCopies: [], slots: ["other-render.json"] }, "only the other render's slot remains");
});

// —— 4. failed rendering ——

test("a failed render leaves the previous MP4, its sheet and the previous PNG sequence untouched", async (t) => {
  const fx = renderFixture(t);
  const file = projectFile(fx, "projects", "promo", "Failing", { failAfter: 2 });
  seed(fx, PREVIOUS);
  for (const args of [[file], [file, "--format=png-seq"]]) {
    const r = await run(fx, args);
    assert.equal(r.code, 1, "the script reports the failure");
    assert.match(r.err, /the stand-in render failed as scripted/, "the renderer's own error is shown");
    assert.deepEqual(snapshot(fx.out), PREVIOUS, `${args[1] ?? "mp4"}: the partly written render was thrown away, the previous outputs are intact`);
  }
  assert.equal(renders(fx, "start").length, 2, "both renders really started and wrote part of their output");
  assert.deepEqual(leftBehind(fx), NOTHING);
});

test("a render that ends without an output is reported as a failure, and the previous output stays", async (t) => {
  const fx = renderFixture(t);
  const file = projectFile(fx, "projects", "promo", "Silent", { writeNothing: true });
  seed(fx, { "promo.png": "previous still" });
  const r = await run(fx, [file, "--format=still"]);
  assert.equal(renders(fx, "done").length, 1, "the renderer itself reported success");
  assert.equal(r.code, 1, `the script does not: ${r.out}${r.err}`);
  assert.match(r.err, /promo\.png was not written: the render left no output/);
  assert.deepEqual(snapshot(fx.out), { "promo.png": "previous still" });
  assert.deepEqual(leftBehind(fx), NOTHING);
});

// —— 5. interrupted rendering ——

test("a killed render leaves the previous outputs untouched, and the next render removes what it left", { skip: !POSIX && "needs POSIX process groups to interrupt the whole job" }, async (t) => {
  const fx = renderFixture(t);
  const held = projectFile(fx, "projects", "promo", "Killed", { holdAfter: 2 });
  seed(fx, PREVIOUS);
  for (const [n, args] of [[1, [held]], [2, [held, "--format=png-seq"]]]) {
    const job = start(fx, args);
    await until("the render to be part-way", () => renders(fx, "holding").length === n);
    process.kill(-job.child.pid, "SIGKILL"); // the script and its renderer, like a crash or a closed terminal
    assert.equal((await job.done).signal, "SIGKILL");
    assert.deepEqual(Object.fromEntries(Object.entries(snapshot(fx.out)).filter(([k]) => k in PREVIOUS)), PREVIOUS, `${args[1] ?? "mp4"}: every previous file is intact`);
  }
  // the same project renders again: what the killed jobs left is removed, and the outputs are replaced
  const again = projectFile(fx, "projects", "promo", "Second try");
  for (const args of [[again], [again, "--format=png-seq"]]) {
    const r = await run(fx, args);
    assert.equal(r.code, 0, r.err);
  }
  assert.deepEqual(snapshot(fx.out), {
    "promo-alpha-png/element-00.png": "Second try frame 0",
    "promo-alpha-png/element-01.png": "Second try frame 1",
    "promo-alpha-png/element-02.png": "Second try frame 2",
    "promo-sheet.jpg": "sheet of Second try finished",
    "promo.mp4": "Second try finished",
  });
});

// The Windows check of the Phase 3A assessment (§11.7, check 4) ends the verification render with
// `taskkill /F /T /PID <the id of that render>`. It used to select every Node process whose command line
// named render-project.mjs, which would also have ended any other render on the PC. This is the property
// the corrected step relies on, shown with the POSIX equivalent (the job's own process group).
test("ending one render job by its own process id, with the renderer it started, leaves another render job running", { skip: !POSIX && "needs POSIX process groups to end one whole job" }, async (t) => {
  const fx = renderFixture(t);
  seed(fx, { "verify.mp4": "previous verify" });
  const target = start(fx, [projectFile(fx, "projects", "verify", "Verification render", { holdAfter: 2 })]);
  const other = start(fx, [projectFile(fx, "projects", "client", "Client render", { holdAfter: 2 })]);
  await until("both renders to be part-way", () => renders(fx, "holding").length === 2);
  process.kill(-target.child.pid, "SIGKILL"); // this job and its children only
  assert.equal((await target.done).signal, "SIGKILL");
  await sleep(150);
  assert.equal(other.exited, false, "the other render-project job is still running");
  const renderer = renders(fx, "holding").find((r) => r.name === "Client render");
  assert.doesNotThrow(() => process.kill(renderer.pid, 0), "and so is the renderer it started");
  fs.writeFileSync(fx.release, "");
  const r = await other.done;
  assert.equal(r.code, 0, r.err);
  const left = snapshot(fx.out);
  assert.equal(left["client.mp4"], "Client render finished", "the other render finished and was published");
  assert.equal(left["verify.mp4"], "previous verify", "the output of the render that was ended is as it was");
  assert.ok(Object.keys(left).some((k) => k.startsWith("verify.mp4-rendering/")), "its working folder stays for the next render to remove");
});

test("Ctrl-C during a render leaves the previous output untouched and nothing behind", { skip: !POSIX && "needs POSIX process groups to send Ctrl-C to the whole job" }, async (t) => {
  const fx = renderFixture(t);
  const file = projectFile(fx, "projects", "promo", "Interrupted", { holdAfter: 2 });
  seed(fx, PREVIOUS);
  const job = start(fx, [file, "--format=png-seq"]);
  await until("the render to be part-way", () => renders(fx, "holding").length === 1);
  process.kill(-job.child.pid, "SIGINT"); // what a terminal sends to the script and its renderer on Ctrl-C
  const r = await job.done;
  assert.deepEqual([r.code, r.signal], [1, null], "the script ended by itself, after cleaning up");
  assert.deepEqual(snapshot(fx.out), PREVIOUS);
  assert.deepEqual(leftBehind(fx), NOTHING);
});

// —— 6. existing PNG sequences · 8. successful replacement ——

test("a finished PNG sequence replaces the previous one completely, including frames the new render does not have", async (t) => {
  const fx = renderFixture(t);
  const file = projectFile(fx, "projects", "promo", "Shorter", { frames: 3 });
  seed(fx, PREVIOUS_SEQUENCE); // five frames
  const r = await run(fx, [file, "--format=png-seq"]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(snapshot(fx.out), {
    "promo-alpha-png/element-00.png": "Shorter frame 0",
    "promo-alpha-png/element-01.png": "Shorter frame 1",
    "promo-alpha-png/element-02.png": "Shorter frame 2",
  });
  assert.deepEqual(leftBehind(fx), NOTHING);
});

test("a successful render replaces the previous MP4 and sheet, and the published file is the one with the corrected audio start", { skip: !POSIX && "needs the POSIX ffprobe / ffmpeg stand-ins" }, async (t) => {
  const fx = renderFixture(t);
  const exported = mp4.file({ tracks: [mp4.video, mp4.aac], movieDuration: 5056 }); // the header layout of a real export
  const file = projectFile(fx, "projects", "promo", "With sound", { bytes: exported.toString("base64") });
  seed(fx, { "promo.mp4": "previous video", "promo-sheet.jpg": "previous sheet" });
  const r = await run(fx, [file]);
  assert.equal(r.code, 0, r.err);
  const final = path.join(fx.out, "promo.mp4");
  const [rendered] = renders(fx, "start");
  assert.notEqual(rendered.output, final, "the renderer was not given the final path");
  assert.equal(path.dirname(rendered.output), `${final}-rendering`, "it rendered into the job's own folder beside the output");
  assert.equal(path.dirname(rendered.props), `${final}-rendering`, "where the job's settings file is too");
  const sound = audioSync.readMp4Timing(final).tracks.find((track) => track.handler === "soun");
  assert.deepEqual(sound.edits.map((e) => [e.segmentDuration, e.mediaTime]), [[5013, 2048]], "the published MP4 skips the 2048 start-up samples");
  assert.match(r.out, /Audio start aligned/);
  assert.ok(fs.readFileSync(final).includes(mp4.MEDIA), "the media bytes are the rendered ones");
  assert.match(r.out, /codec_name=h264/, "the summary is printed");
  assert.match(fs.readFileSync(path.join(fx.out, "promo-sheet.jpg"), "latin1"), /^sheet of /, "the sheet was made again");
  assert.deepEqual(Object.keys(snapshot(fx.out)), ["promo-sheet.jpg", "promo.mp4"]);
  assert.deepEqual(leftBehind(fx), NOTHING);
});

test("a PNG sequence whose folder path has a dot is refused with the reason and the way out, before anything renders", async (t) => {
  const fx = renderFixture(t);
  const file = projectFile(fx, "projects", "promo-v1.2", "Dotted");
  seed(fx, PREVIOUS);
  const r = await run(fx, [file, "--format=png-seq"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /^render-project: a PNG sequence cannot be rendered into a folder whose path contains a dot/m);
  assert.match(r.err, /promo-v1\.2-alpha-png/, "names the path");
  assert.match(r.err, /--name=/, "and says how to render it");
  assert.deepEqual(renders(fx), [], "no renderer was started");
  assert.deepEqual(snapshot(fx.out), PREVIOUS);
  assert.deepEqual(leftBehind(fx), NOTHING);
  // the same project with a name without dots renders, and so does its MP4 under its own name
  assert.equal((await run(fx, [file, "--format=png-seq", "--name=promo-v1-2"])).code, 0);
  assert.equal((await run(fx, [file])).code, 0);
  assert.deepEqual(outputs(fx), ["promo-alpha-png", "promo-v1-2-alpha-png", "promo-v1.2.mp4", "promo.mp4"]);
});

// —— the sound measurement (alds/scripts/verify-audio-sync.mjs) uses the same guards ——
test("verify-audio-sync: a second run is refused while one is measuring, and a failing card index stops it before anything renders", { skip: process.platform === "win32" && "the stand-in ffmpeg is a POSIX script" }, async (t) => {
  const fx = renderFixture(t);
  const probes = path.join(fx.root, "alds/out/audio-sync");
  const record = path.join(fx.root, "alds/catalog/audio-sync.json");
  const recordBefore = fs.readFileSync(record, "utf8");
  const measure = (env) => start(fx, [], env, "verify-audio-sync.mjs").done;

  // another run of it is measuring: its two probe renders and its settings file must not be written over
  const theirs = foreignJob(probes, "probe.mp4", { label: "verify-audio-sync" }, { "props.json": "their settings" });
  const second = await measure();
  assert.equal(second.code, 1);
  assert.match(second.err, /^verify-audio-sync: Another render is writing .*probe\.mp4: verify-audio-sync \(process \d+/m);
  assert.deepEqual(renders(fx), [], "no render was started");
  assert.equal(fs.readFileSync(path.join(theirs, "props.json"), "utf8"), "their settings");
  assert.deepEqual(fs.readdirSync(probes), ["probe.mp4-rendering"], "nothing was written beside the other run's folder");
  assert.deepEqual(leftBehind(fx), NOTHING);
  fs.rmSync(theirs, { recursive: true });

  fs.writeFileSync(path.join(fx.root, "gen-index.fail"), "Error: the card index broke");
  const broken = await measure();
  assert.equal(broken.code, 1);
  assert.match(broken.err, /^verify-audio-sync: the card index could not be built \(workbench\/scripts\/gen-index\.mjs\), so nothing was measured\.\nError: the card index broke/m);
  assert.deepEqual(renders(fx), []);
  assert.deepEqual(fs.existsSync(probes) ? fs.readdirSync(probes) : [], [], "no working folder is left");
  assert.deepEqual(leftBehind(fx), NOTHING);
  assert.equal(fs.readFileSync(record, "utf8"), recordBefore, "the record is untouched");
});

// —— contact sheets ——

test("MP4 and ProRes renders of one project keep separate contact sheets, and a sheet that cannot be made does not stay as a stale one", { skip: !POSIX && "needs the POSIX ffprobe / ffmpeg stand-ins" }, async (t) => {
  const fx = renderFixture(t);
  const file = projectFile(fx, "projects", "promo", "Sheets");
  assert.equal((await run(fx, [file])).code, 0);
  assert.equal((await run(fx, [file, "--format=prores"])).code, 0);
  assert.deepEqual(snapshot(fx.out), {
    "promo-alpha.mov": "Sheets finished",
    "promo-sheet-alpha.jpg": "sheet of Sheets finished",
    "promo-sheet.jpg": "sheet of Sheets finished",
    "promo.mp4": "Sheets finished",
  });
  // the sheet step fails: the render itself still counts, and no sheet of the earlier render is left to mislead
  const next = projectFile(fx, "projects", "promo", "Newer");
  fs.writeFileSync(path.join(fx.root, "ffmpeg.fail"), "");
  const r = await run(fx, [next]);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /contact sheet was not made/);
  assert.deepEqual(snapshot(fx.out), {
    "promo-alpha.mov": "Sheets finished",
    "promo-sheet-alpha.jpg": "sheet of Sheets finished",
    "promo.mp4": "Newer finished",
  }, "the new video is published; the MP4's old sheet is gone; the ProRes sheet is not touched");
});

// —— preparation steps ——

test("a failing preparation step stops before anything renders, with its reason, and leaves the previous outputs alone", async (t) => {
  const fx = renderFixture(t);
  const file = projectFile(fx, "projects", "promo", "Unprepared");
  seed(fx, PREVIOUS);
  fs.writeFileSync(path.join(fx.root, "gen-index.fail"), "boom: gallery/api/library.json is damaged");
  const index = await run(fx, [file, "--format=png-seq"]);
  assert.equal(index.code, 1, "a failed card index is a failed render");
  assert.match(index.err, /^render-project: the card index could not be built \(workbench\/scripts\/gen-index\.mjs\)/m);
  assert.match(index.err, /boom: gallery\/api\/library\.json is damaged/, "with the step's own error");
  fs.rmSync(path.join(fx.root, "gen-index.fail"));
  if (POSIX) {
    // a link in public/ that points nowhere: the copy for the render fails
    fs.symlinkSync(path.join(fx.root, "missing.png"), path.join(fx.w, "public/broken.png"));
    const copy = await run(fx, [file, "--format=png-seq"]);
    assert.equal(copy.code, 1);
    assert.match(copy.err, /^render-project: workbench\/public could not be copied for the render/m);
    assert.doesNotMatch(copy.err, /^\s+at /m, "a plain message, not a stack trace");
  }
  assert.deepEqual(renders(fx), [], "no renderer was started");
  assert.deepEqual(snapshot(fx.out), PREVIOUS);
  assert.deepEqual(leftBehind(fx), NOTHING);
});

// —— workbench/scripts/render-output.mjs itself ——

const tmpDir = (t) => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "alds-claim-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
/** A working folder as another process would have left or be holding it. */
const foreignJob = (dir, name, owner, files = {}) => {
  const folder = path.join(dir, `${name}-rendering`);
  fs.mkdirSync(folder, { recursive: true });
  if (owner) fs.writeFileSync(path.join(folder, "owner.json"), JSON.stringify({ pid: process.ppid, host: os.hostname(), started: new Date().toISOString(), label: "another render", token: "foreign", ...owner }));
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(folder, rel)), { recursive: true });
    fs.writeFileSync(path.join(folder, rel), content);
  }
  return folder;
};

test("render-output: a second claim on an output is refused by name until the first is released", async (t) => {
  const { claimOutput } = await loadOutput();
  const dir = tmpDir(t);
  const final = path.join(dir, "promo.mp4");
  const first = claimOutput(final, { label: "render-project promo", source: "/projects/a/promo.json" });
  assert.equal(first.ok, true, first.message);
  const second = claimOutput(final, { label: "render-project promo", source: "/projects/b/promo.json" });
  assert.equal(second.ok, false);
  assert.match(second.message, /^Another render is writing .*promo\.mp4: render-project promo, from \/projects\/a\/promo\.json \(process \d+, started \d\d:\d\d\)\./);
  assert.ok(second.message.includes(String(process.pid)));
  assert.ok(second.message.includes(`delete ${final}-rendering`), "and which folder to delete if that render is gone");
  const other = claimOutput(path.join(dir, "other.mp4"), { label: "x" });
  assert.equal(other.ok, true, "another output in the same folder is free");
  first.release();
  first.release(); // releasing twice is harmless
  const again = claimOutput(final, { label: "again" });
  assert.equal(again.ok, true, "free again after the release");
  again.release();
  other.release();
  assert.deepEqual(fs.readdirSync(dir), [], "released claims leave nothing behind");
});

test("render-output: publishing replaces a file or a whole folder, only once the new one is complete", async (t) => {
  const { claimOutput } = await loadOutput();
  const dir = tmpDir(t);
  // a file
  const video = path.join(dir, "promo.mp4");
  fs.writeFileSync(video, "previous");
  const job = claimOutput(video, { label: "file" });
  assert.equal(path.dirname(job.staged), `${video}-rendering`);
  assert.equal(path.extname(job.staged), ".mp4", "the staged file keeps the extension the renderer goes by");
  const nothing = job.publish();
  assert.equal(nothing.ok, false, "nothing was rendered yet");
  assert.match(nothing.message, /was not written/);
  assert.equal(fs.readFileSync(video, "utf8"), "previous");
  fs.writeFileSync(job.staged, "new");
  assert.equal(fs.readFileSync(video, "utf8"), "previous", "rendering does not touch the output");
  assert.deepEqual(job.publish(), { ok: true, path: video });
  assert.equal(fs.readFileSync(video, "utf8"), "new");
  // a second finished file of the same job, e.g. its contact sheet
  const sheet = path.join(dir, "promo-sheet.jpg");
  fs.writeFileSync(sheet, "previous sheet");
  fs.writeFileSync(job.file("sheet.jpg"), "new sheet");
  assert.deepEqual(job.publish(job.file("sheet.jpg"), sheet), { ok: true, path: sheet });
  job.release();
  // a folder: frames of the previous, longer sequence must not stay
  const frames = path.join(dir, "promo-alpha-png");
  fs.mkdirSync(frames);
  for (let i = 0; i < 5; i++) fs.writeFileSync(path.join(frames, `element-0${i}.png`), `previous ${i}`);
  const seq = claimOutput(frames, { label: "folder" });
  fs.mkdirSync(seq.staged);
  for (let i = 0; i < 3; i++) fs.writeFileSync(path.join(seq.staged, `element-0${i}.png`), `new ${i}`);
  assert.deepEqual(seq.publish(), { ok: true, path: frames });
  seq.release();
  assert.deepEqual(snapshot(dir), {
    "promo-alpha-png/element-00.png": "new 0",
    "promo-alpha-png/element-01.png": "new 1",
    "promo-alpha-png/element-02.png": "new 2",
    "promo-sheet.jpg": "new sheet",
    "promo.mp4": "new",
  });
});

test("render-output: an output that cannot be replaced is kept, and the finished render is saved beside it", async (t) => {
  const { claimOutput } = await loadOutput();
  const dir = tmpDir(t);
  const video = path.join(dir, "promo.mp4");
  const busy = (code) => Object.assign(new Error(`${code}: resource busy or locked`), { code });
  // Windows: the file is open in a player or being scanned. A short lock is waited out…
  fs.writeFileSync(video, "previous");
  let attempts = 0;
  const brief = claimOutput(video, { label: "brief lock", retryDelayMs: 1, rename: (from, to) => (++attempts < 3 ? (() => { throw busy("EBUSY"); })() : fs.renameSync(from, to)) });
  fs.writeFileSync(brief.staged, "new");
  assert.deepEqual(brief.publish(), { ok: true, path: video });
  assert.equal(attempts, 3, "tried again until the lock was gone");
  brief.release();
  // …a lasting one is not: the previous output stays, the new one is kept under a name of its own
  fs.writeFileSync(video, "previous");
  const lasting = claimOutput(video, { label: "lasting lock", retryDelayMs: 1, rename: (from, to) => (to === video ? (() => { throw busy("EPERM"); })() : fs.renameSync(from, to)) });
  fs.writeFileSync(lasting.staged, "new");
  const kept = lasting.publish();
  assert.equal(kept.ok, false);
  assert.equal(kept.kept, path.join(dir, "promo.new.mp4"));
  assert.match(kept.message, /promo\.mp4 could not be replaced \(EPERM/);
  assert.match(kept.message, /promo\.new\.mp4/, "the message says where the finished render is");
  lasting.release();
  assert.deepEqual(snapshot(dir), { "promo.mp4": "previous", "promo.new.mp4": "new" });
  // a folder whose files are open: the previous sequence is not moved, the new one is kept beside it
  const frames = path.join(dir, "seq");
  fs.mkdirSync(frames);
  fs.writeFileSync(path.join(frames, "element-00.png"), "previous 0");
  const seq = claimOutput(frames, { label: "locked folder", retryDelayMs: 1, rename: (from, to) => (from === frames ? (() => { throw busy("EPERM"); })() : fs.renameSync(from, to)) });
  fs.mkdirSync(seq.staged);
  fs.writeFileSync(path.join(seq.staged, "element-00.png"), "new 0");
  const keptSeq = seq.publish();
  assert.equal(keptSeq.ok, false);
  assert.equal(keptSeq.kept, path.join(dir, "seq.new"));
  seq.release();
  assert.deepEqual(snapshot(dir), { "promo.mp4": "previous", "promo.new.mp4": "new", "seq/element-00.png": "previous 0", "seq.new/element-00.png": "new 0" });
});

// Found by an independent review after Phase 3A.1 and reproduced by the four tests below before the code
// changed: the render kept beside a locked output always took the name <name>.new.<ext>, and whatever had
// that name was deleted first. A second kept render therefore replaced the first, any other file of that
// name was lost, and when the move then failed nothing was left under that name at all.
const lockedTarget = (target) => (from, to) => {
  if (to === target || from === target) throw Object.assign(new Error("EPERM: operation not permitted, rename"), { code: "EPERM" });
  return fs.renameSync(from, to);
};

test("render-output: each render kept beside a locked output gets a name of its own, and none replaces an earlier one", async (t) => {
  const { claimOutput } = await loadOutput();
  const dir = tmpDir(t);
  const video = path.join(dir, "commercial.mp4");
  fs.writeFileSync(video, "previous");
  const keep = (content) => {
    const job = claimOutput(video, { label: content, retryDelayMs: 1, rename: lockedTarget(video) });
    fs.writeFileSync(job.staged, content);
    const result = job.publish();
    job.release();
    return result;
  };
  const first = keep("render 1");
  assert.equal(first.kept, path.join(dir, "commercial.new.mp4"));
  const second = keep("render 2");
  assert.equal(second.ok, false);
  assert.equal(second.kept, path.join(dir, "commercial.new-2.mp4"), "the name the first kept render has is not used again");
  assert.ok(second.message.includes(path.join(dir, "commercial.new-2.mp4")), `the message names the file that was written: ${second.message}`);
  assert.doesNotMatch(second.message, /commercial\.new\.mp4/, "and not the one it did not write");
  const third = keep("render 3");
  assert.equal(third.kept, path.join(dir, "commercial.new-3.mp4"));
  assert.deepEqual(snapshot(dir), {
    "commercial.mp4": "previous",
    "commercial.new-2.mp4": "render 2",
    "commercial.new-3.mp4": "render 3",
    "commercial.new.mp4": "render 1",
  });
  // a name that was freed (the owner took the first kept render away) is used again; the others stay
  fs.rmSync(path.join(dir, "commercial.new.mp4"));
  assert.equal(keep("render 4").kept, path.join(dir, "commercial.new.mp4"));
  assert.equal(fs.readFileSync(path.join(dir, "commercial.new-2.mp4"), "utf8"), "render 2");
});

test("render-output: a file that already has the name of a kept render is never deleted, also when the finished render cannot be kept", async (t) => {
  const { claimOutput } = await loadOutput();
  const dir = tmpDir(t);
  const video = path.join(dir, "commercial.mp4");
  fs.writeFileSync(video, "previous");
  // a finished export of a project that happens to be called "commercial.new", and an earlier kept render
  fs.writeFileSync(path.join(dir, "commercial.new.mp4"), "another export");
  fs.writeFileSync(path.join(dir, "commercial.new-2.mp4"), "kept earlier");
  // nothing can be moved out of the working folder at all (Windows: the new file is still being scanned)
  const stuck = () => {
    throw Object.assign(new Error("EBUSY: resource busy or locked, rename"), { code: "EBUSY" });
  };
  const job = claimOutput(video, { label: "nothing moves", retryDelayMs: 1, rename: stuck });
  fs.writeFileSync(job.staged, "new");
  const result = job.publish();
  assert.equal(result.ok, false);
  assert.equal(result.kept, undefined, "nothing was kept, and the result does not claim otherwise");
  assert.match(result.message, /could not be kept either \(EBUSY/);
  job.release();
  assert.deepEqual(snapshot(dir), { "commercial.mp4": "previous", "commercial.new-2.mp4": "kept earlier", "commercial.new.mp4": "another export" });
  // the same when it can be kept: it goes to the first free name
  const next = claimOutput(video, { label: "kept", retryDelayMs: 1, rename: lockedTarget(video) });
  fs.writeFileSync(next.staged, "new");
  assert.equal(next.publish().kept, path.join(dir, "commercial.new-3.mp4"));
  next.release();
  assert.deepEqual(snapshot(dir), { "commercial.mp4": "previous", "commercial.new-2.mp4": "kept earlier", "commercial.new-3.mp4": "new", "commercial.new.mp4": "another export" });
  // a name held by a link that points nowhere is taken too: a rename onto it would replace the link
  if (POSIX) {
    fs.rmSync(path.join(dir, "commercial.new.mp4"));
    fs.symlinkSync(path.join(dir, "not-there.mp4"), path.join(dir, "commercial.new.mp4"));
    const linked = claimOutput(video, { label: "link", retryDelayMs: 1, rename: lockedTarget(video) });
    fs.writeFileSync(linked.staged, "newer");
    assert.equal(linked.publish().kept, path.join(dir, "commercial.new-4.mp4"));
    linked.release();
    assert.equal(fs.readlinkSync(path.join(dir, "commercial.new.mp4")), path.join(dir, "not-there.mp4"), "the link is as it was");
  }
});

test("render-output: a PNG sequence kept beside a locked folder never replaces or empties a folder that is already there", async (t) => {
  const { claimOutput } = await loadOutput();
  const dir = tmpDir(t);
  const frames = path.join(dir, "seq");
  fs.mkdirSync(frames);
  fs.writeFileSync(path.join(frames, "element-00.png"), "previous 0");
  const keep = (content, rename = lockedTarget(frames)) => {
    const job = claimOutput(frames, { label: content, retryDelayMs: 1, rename });
    fs.mkdirSync(job.staged);
    fs.writeFileSync(path.join(job.staged, "element-00.png"), content);
    const result = job.publish();
    job.release();
    return result;
  };
  assert.equal(keep("first 0").kept, path.join(dir, "seq.new"));
  // the owner has added a file to the kept folder; a second kept sequence must leave all of it alone
  fs.writeFileSync(path.join(dir, "seq.new", "notes.txt"), "keep me");
  const second = keep("second 0");
  assert.equal(second.kept, path.join(dir, "seq.new-2"));
  assert.ok(second.message.includes(path.join(dir, "seq.new-2")), second.message);
  // a third that cannot be moved anywhere costs none of them
  const lost = keep("third 0", () => {
    throw Object.assign(new Error("EPERM: operation not permitted, rename"), { code: "EPERM" });
  });
  assert.equal(lost.ok, false);
  assert.equal(lost.kept, undefined);
  assert.deepEqual(snapshot(dir), {
    "seq.new-2/element-00.png": "second 0",
    "seq.new/element-00.png": "first 0",
    "seq.new/notes.txt": "keep me",
    "seq/element-00.png": "previous 0",
  });
  // the second step of the swap fails (the previous sequence goes back): the new one still gets a free name
  const stuck = keep("fourth 0", (from, to) => (to === frames && path.basename(from) === "out" ? lockedTarget(frames)(from, to) : fs.renameSync(from, to)));
  assert.equal(stuck.kept, path.join(dir, "seq.new-3"));
  assert.equal(fs.readFileSync(path.join(frames, "element-00.png"), "utf8"), "previous 0");
  assert.equal(fs.readFileSync(path.join(dir, "seq.new", "notes.txt"), "utf8"), "keep me");
});

test("render-output: a kept render never takes a name that another render job is writing to", async (t) => {
  const { claimOutput } = await loadOutput();
  const dir = tmpDir(t);
  const video = path.join(dir, "commercial.mp4");
  fs.writeFileSync(video, "previous");
  // a running render of a project called "commercial.new": its output does not exist yet, its claim does
  const live = foreignJob(dir, "commercial.new.mp4", {}, { "out.mp4": "partial" });
  // and what a render that ended left for "commercial.new-2.mp4": not this job's to judge or to write over
  foreignJob(dir, "commercial.new-2.mp4", null, { "out.mp4": "partial" });
  const job = claimOutput(video, { label: "kept", retryDelayMs: 1, rename: lockedTarget(video) });
  fs.writeFileSync(job.staged, "new");
  const result = job.publish();
  assert.equal(result.kept, path.join(dir, "commercial.new-3.mp4"), "the names two other jobs hold are passed over");
  job.release();
  assert.equal(fs.existsSync(path.join(dir, "commercial.new.mp4")), false, "nothing was put where the running render will publish");
  assert.equal(fs.readFileSync(path.join(live, "out.mp4"), "utf8"), "partial", "the running render's folder was not touched");
  // the same for a sequence folder
  const frames = path.join(dir, "seq");
  fs.mkdirSync(frames);
  fs.writeFileSync(path.join(frames, "element-00.png"), "previous 0");
  foreignJob(dir, "seq.new", {}, { "frames/element-00.png": "partial" });
  const seq = claimOutput(frames, { label: "kept folder", retryDelayMs: 1, rename: lockedTarget(frames) });
  fs.mkdirSync(seq.staged);
  fs.writeFileSync(path.join(seq.staged, "element-00.png"), "new 0");
  assert.equal(seq.publish().kept, path.join(dir, "seq.new-2"));
  seq.release();
  assert.equal(fs.existsSync(path.join(dir, "seq.new")), false);
});

test("render-output: a new sequence that cannot be moved into place never costs the previous one", async (t) => {
  const { claimOutput } = await loadOutput();
  const dir = tmpDir(t);
  const frames = path.join(dir, "seq");
  const locked = () => {
    throw Object.assign(new Error("EPERM: operation not permitted, rename"), { code: "EPERM" });
  };
  const previousSequence = () => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(frames, { recursive: true });
    fs.writeFileSync(path.join(frames, "element-00.png"), "previous 0");
  };
  const render = (job) => {
    fs.mkdirSync(job.staged);
    fs.writeFileSync(path.join(job.staged, "element-00.png"), "new 0");
  };

  // The previous sequence has been moved aside; then the new one cannot be moved in (Windows: one of its
  // files is still open). The previous one goes back to its place and the new one is kept beside it.
  previousSequence();
  const stuck = claimOutput(frames, { label: "second step fails", retryDelayMs: 1, rename: (from, to) => (to === frames && path.basename(from) === "out" ? locked() : fs.renameSync(from, to)) });
  render(stuck);
  const kept = stuck.publish();
  assert.equal(kept.ok, false);
  assert.equal(kept.kept, path.join(dir, "seq.new"));
  assert.match(kept.message, /seq could not be replaced \(EPERM/);
  stuck.release();
  assert.deepEqual(snapshot(dir), { "seq/element-00.png": "previous 0", "seq.new/element-00.png": "new 0" });

  // Nothing can be moved to the output's place at all, so the previous sequence cannot go back either. Its only
  // copy is in the working folder: the message says so, and the folder is not removed when the job ends.
  previousSequence();
  const worse = claimOutput(frames, { label: "no step works", retryDelayMs: 1, rename: (from, to) => (to === frames ? locked() : fs.renameSync(from, to)) });
  render(worse);
  const stranded = worse.publish();
  assert.equal(stranded.ok, false);
  assert.ok(stranded.message.includes(path.join(worse.folder, "previous")), `the message names where the previous sequence is: ${stranded.message}`);
  worse.release();
  assert.equal(fs.readFileSync(path.join(worse.folder, "previous", "element-00.png"), "utf8"), "previous 0", "the only copy of the previous sequence outlives the job");
  // the next render of that output puts it back before it starts
  const next = claimOutput(frames, { label: "next render" });
  assert.equal(next.ok, true, next.message);
  next.release();
  assert.deepEqual(snapshot(dir), { "seq/element-00.png": "previous 0" });
});

test("render-output: a dead job's folder that is still in use is reported as that, and removed once it can be", async (t) => {
  const { claimOutput } = await loadOutput();
  const dir = tmpDir(t);
  const video = path.join(dir, "promo.mp4");
  const dead = foreignJob(dir, "promo.mp4", { pid: deadPid() }, { "out.mp4": "partial" });
  // Windows: the job was ended but the renderer it had started still writes there, so the folder cannot be moved
  const realRename = fs.renameSync;
  fs.renameSync = (from, to) => {
    if (from === dead) throw Object.assign(new Error("EPERM: operation not permitted, rename"), { code: "EPERM" });
    return realRename(from, to);
  };
  syncBuiltinESMExports();
  let refused;
  try {
    refused = claimOutput(video, { label: "mine" });
  } finally {
    fs.renameSync = realRename;
    syncBuiltinESMExports();
  }
  assert.equal(refused.ok, false);
  assert.equal(refused.busy, false, "no live job holds it, so another output name is not the advice");
  assert.match(refused.message, /promo\.mp4-rendering was left by a render that has ended/);
  assert.match(refused.message, /still in use/);
  assert.doesNotMatch(refused.message, /no record/, "it does hold a record: of a job that has ended");
  assert.equal(fs.readFileSync(path.join(dead, "out.mp4"), "utf8"), "partial", "nothing in it was touched");
  // once nothing holds it any more, the next claim removes it and goes ahead
  const next = claimOutput(video, { label: "mine" });
  assert.equal(next.ok, true, next.message);
  next.release();
  assert.deepEqual(snapshot(dir), {});
});

test("render-output: what a dead job left is removed by the next claim in that folder; what a live job holds, or what is not a job's, is not", async (t) => {
  const { claimOutput } = await loadOutput();
  const dir = tmpDir(t);
  const dead = foreignJob(dir, "dead.mp4", { pid: deadPid() }, { "out.mp4": "partial", "props.json": "{}" });
  const live = foreignJob(dir, "live.mp4", {}, { "out.mp4": "partial" }); // owned by this test's parent process, which is running
  const far = foreignJob(dir, "far.mp4", { pid: deadPid(), host: "another-machine" }, { "out.mp4": "partial" }); // cannot be checked from here
  const notes = foreignJob(dir, "notes", null, { "my-notes.txt": "not a render" }); // a folder that only happens to have the name

  const job = claimOutput(path.join(dir, "mine.mp4"), { label: "mine" });
  assert.equal(job.ok, true);
  assert.equal(fs.existsSync(dead), false, "the dead job's folder is gone");
  for (const kept of [live, far, notes]) assert.ok(fs.existsSync(kept), `${path.basename(kept)} is left alone`);
  job.release();

  const taken = claimOutput(path.join(dir, "live.mp4"), { label: "mine" });
  assert.equal(taken.ok, false, "an output a live job is writing cannot be claimed");
  assert.match(taken.message, /another render \(process \d+/);
  const elsewhere = claimOutput(path.join(dir, "far.mp4"), { label: "mine" });
  assert.equal(elsewhere.ok, false, "nor one held from another machine");
  assert.match(elsewhere.message, /on another-machine/);
  const unknown = claimOutput(path.join(dir, "notes"), { label: "mine" });
  assert.equal(unknown.ok, false, "a folder with no record of a render is never taken or deleted");
  assert.match(unknown.message, /notes-rendering/);
  assert.equal(fs.readFileSync(path.join(notes, "my-notes.txt"), "utf8"), "not a render");
  assert.equal(fs.readFileSync(path.join(live, "out.mp4"), "utf8"), "partial");
});

test("render-output: a swap that a dead job left half done is undone, so the previous output is back in its place", async (t) => {
  const { claimOutput } = await loadOutput();
  const dir = tmpDir(t);
  // the job had moved the previous sequence aside and died before the new one was in place
  foreignJob(dir, "seq", { pid: deadPid() }, { "previous/element-00.png": "previous 0", "previous/element-01.png": "previous 1", "out/element-00.png": "new 0" });
  const job = claimOutput(path.join(dir, "other.mp4"), { label: "mine" });
  assert.equal(job.ok, true);
  job.release();
  assert.deepEqual(snapshot(dir), { "seq/element-00.png": "previous 0", "seq/element-01.png": "previous 1" });
});

test("render-output: a job whose folder was taken over neither publishes nor cleans up there", async (t) => {
  const { claimOutput } = await loadOutput();
  const dir = tmpDir(t);
  const final = path.join(dir, "promo.mp4");
  fs.writeFileSync(final, "previous");
  const first = claimOutput(final, { label: "first" });
  fs.writeFileSync(first.staged, "first's render");
  fs.rmSync(first.folder, { recursive: true }); // someone deleted the folder by hand while the job ran…
  const second = claimOutput(final, { label: "second" }); // …and another job took the output
  assert.equal(second.ok, true);
  fs.writeFileSync(second.staged, "second's unfinished render");
  const late = first.publish();
  assert.equal(late.ok, false, "the first job must not publish the second job's unfinished file");
  assert.match(late.message, /no longer holds/);
  first.release();
  assert.equal(fs.readFileSync(second.staged, "utf8"), "second's unfinished render", "nor delete the second job's folder");
  assert.equal(fs.readFileSync(final, "utf8"), "previous");
  second.release();
  assert.deepEqual(fs.readdirSync(dir), ["promo.mp4"]);
});

// —— replace-file.mjs: the one-step replacement used for outputs, records and the corrected MP4 ——
const loadReplace = () => import(pathToFileURL(path.join(wb, "scripts/replace-file.mjs")).href);
const locked = (code) => Object.assign(new Error(`${code}: resource busy or locked, rename`), { code });

test("replace-file: a rename waits out a short lock, gives up on a lasting one, and does not retry other errors", async (t) => {
  const { renameWithRetry } = await loadReplace();
  const dir = tmpDir(t);
  const from = path.join(dir, "new.txt");
  const to = path.join(dir, "target.txt");
  fs.writeFileSync(from, "new");
  fs.writeFileSync(to, "old");

  let tries = 0;
  const brieflyLocked = (a, b) => {
    if (++tries <= 2) throw locked(tries === 1 ? "EBUSY" : "EPERM"); // antivirus still has the file
    fs.renameSync(a, b);
  };
  assert.equal(renameWithRetry(from, to, { rename: brieflyLocked, delayMs: 1 }), null);
  assert.equal(tries, 3);
  assert.equal(fs.readFileSync(to, "utf8"), "new");
  assert.equal(fs.existsSync(from), false);

  tries = 0;
  const stays = renameWithRetry(from, to, { rename: () => { tries++; throw locked("EBUSY"); }, tries: 4, delayMs: 1 });
  assert.equal(stays?.code, "EBUSY", "the error is returned, not thrown");
  assert.equal(tries, 4);

  tries = 0;
  const other = renameWithRetry(from, to, { rename: () => { tries++; throw locked("ENOSPC"); }, delayMs: 1 });
  assert.equal(other?.code, "ENOSPC");
  assert.equal(tries, 1, "an error that waiting cannot cure is reported at once");
});

test("replace-file: a file is replaced in one step, and a write or rename that fails leaves it whole with no temporary file", async (t) => {
  const { writeFileAtomic } = await loadReplace();
  const dir = tmpDir(t);
  const file = path.join(dir, "record.json");
  fs.writeFileSync(file, "previous");

  writeFileAtomic(file, "next");
  assert.equal(fs.readFileSync(file, "utf8"), "next");
  assert.deepEqual(fs.readdirSync(dir), ["record.json"]);

  // the disk fills up part-way through the write
  const halfWrite = (target, data) => {
    fs.writeFileSync(target, String(data).slice(0, 3));
    throw locked("ENOSPC");
  };
  assert.throws(() => writeFileAtomic(file, "never arrives", { writeFile: halfWrite }), { code: "ENOSPC" });
  assert.equal(fs.readFileSync(file, "utf8"), "next", "the target still has its complete previous content");
  assert.deepEqual(fs.readdirSync(dir), ["record.json"], "the half-written temporary file is removed");

  // the target is open in another program for longer than the wait
  assert.throws(() => writeFileAtomic(file, "cannot land", { rename: () => { throw locked("EPERM"); }, delayMs: 1 }), { code: "EPERM" });
  assert.equal(fs.readFileSync(file, "utf8"), "next");
  assert.deepEqual(fs.readdirSync(dir), ["record.json"]);

  // a file that does not exist yet is simply created
  writeFileAtomic(path.join(dir, "new.json"), "{}");
  assert.equal(fs.readFileSync(path.join(dir, "new.json"), "utf8"), "{}");
});

// —— scenes (Phase 3B.0): the real script turns a project made of scenes into ordinary tracks before anything
// else looks at it, and treats it like any other render from there on ——

/** A scene with one picture clip and one sound, and its sound file, in the fixture's own library and public folder. */
const sceneFixture = (fx) => {
  const tick = "tick sound";
  fs.writeFileSync(path.join(fx.w, "public/tick.wav"), tick);
  const scene = {
    format: "alds-scene", formatVersion: 1, id: "tiny", version: 1, name: "Tiny", width: 360, height: 640, fps: 30, durationInFrames: 30,
    parameters: [{ id: "tone", label: "Tone", type: "color", default: "#112233", targets: [{ clip: "card", prop: "color" }] }],
    events: { "scene-start": { at: "start" }, beat: { after: "scene-start", plus: 0.5 }, "scene-end": { at: "end" } },
    tracks: [{ id: "t", name: "Card", clips: [{ id: "card", cardId: "bg-ink", start: 0, duration: 30, inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0, props: { color: "#112233" } }] }],
    cues: [{ id: "tick", label: "Tick", file: "tick.wav", sha256: createHash("sha256").update(tick).digest("hex"), event: "beat", anchor: { sample: 0, sampleRate: 48000, method: "clip-start", status: "authored" }, offsetFrames: 0, volume: 0.5, lengthFrames: 3 }],
  };
  fs.writeFileSync(path.join(fx.root, "alds/scenes/tiny.scene.json"), JSON.stringify(scene));
  const file = path.join(fx.root, "work", "two-tiny.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const scenes = [{ id: "one", scene: "tiny" }, { id: "two", scene: "tiny", start: 30, parameters: { tone: "#FF0000" } }];
  fs.writeFileSync(file, JSON.stringify({ name: "Two tiny scenes", fps: 30, width: 360, height: 640, background: "#000000", tracks: [], scenes, standIn: { log: fx.log, release: fx.release } }));
  return file;
};

test("a project made of scenes reaches the renderer as ordinary tracks, and its scene report is published with the output", async (t) => {
  const fx = renderFixture(t);
  const file = sceneFixture(fx);
  const r = await run(fx, [file]);
  assert.equal(r.code, 0, r.err);
  const [seen] = renders(fx, "start");
  assert.equal(seen.sceneReferences, 0, "the renderer is handed no scene reference");
  assert.deepEqual(seen.clips, [
    ["one.card", "bg-ink", 0, 30],
    ["one.sfx-tick", "audio-clip", 15, 3],
    ["two.card", "bg-ink", 30, 30],
    ["two.sfx-tick", "audio-clip", 45, 3],
  ]);
  assert.deepEqual(outputs(fx), ["two-tiny-scenes.json", "two-tiny.mp4"]);
  const report = JSON.parse(fs.readFileSync(path.join(fx.out, "two-tiny-scenes.json"), "utf8"));
  assert.deepEqual(report.instances.map((i) => [i.id, i.scene, i.start, i.parameters.tone, i.cues[0].timelineStart, i.cues[0].sync]), [["one", "tiny", 0, "#112233", 15, "exact"], ["two", "tiny", 30, "#FF0000", 45, "exact"]]);
  assert.match(r.out, /scene "two" \(tiny v1\), frames 30–60/, "what plays where is printed before the render");
  assert.deepEqual(leftBehind(fx), NOTHING);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).scenes.length, 2, "the project file still holds its two references");
});

test("a project whose scene cannot be used is refused before anything renders, and the previous output stays", async (t) => {
  const fx = renderFixture(t);
  const file = sceneFixture(fx);
  seed(fx, { "two-tiny.mp4": "previous video", "two-tiny-scenes.json": "previous report" });
  const before = snapshot(fx.out);
  const refused = async (change, message) => {
    const undo = change();
    const r = await run(fx, [file]);
    undo();
    assert.equal(r.code, 1, r.out);
    assert.match(r.err, message);
    assert.match(r.err, /Nothing was rendered/);
    assert.deepEqual(renders(fx), [], "no renderer was started");
    assert.deepEqual(snapshot(fx.out), before, "the previous output and report are untouched");
    assert.deepEqual(leftBehind(fx), NOTHING);
  };
  const tick = path.join(fx.w, "public/tick.wav");
  const original = fs.readFileSync(tick);
  // the sound file is gone
  await refused(() => (fs.rmSync(tick), () => fs.writeFileSync(tick, original)), /tick\.wav: missing\. Used by scene "one" for the sound "tick"/);
  // the sound file is another sound than the one the cue was timed for
  await refused(() => (fs.writeFileSync(tick, "another sound"), () => fs.writeFileSync(tick, original)), /tick\.wav: changed/);
  // a value the scene does not allow, and a scene that is not in the library
  const text = fs.readFileSync(file, "utf8");
  const withScenes = (scenes) => () => (fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(text), scenes })), () => fs.writeFileSync(file, text));
  await refused(withScenes([{ id: "one", scene: "tiny", parameters: { tone: "red" } }]), /Scene instance "one": "tone".*#rrggbb/);
  await refused(withScenes([{ id: "one", scene: "bigger" }]), /no scene "bigger"[\s\S]*Scenes in the library.*tiny/);
  // and with everything back in place it renders
  const ok = await run(fx, [file]);
  assert.equal(ok.code, 0, ok.err);
  assert.equal(fs.readFileSync(path.join(fx.out, "two-tiny.mp4"), "latin1").startsWith("Two tiny scenes finished"), true);
});
