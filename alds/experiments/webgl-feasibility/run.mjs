#!/usr/bin/env node
// ALDS Phase 2B — DISPOSABLE WebGL feasibility harness. Not part of the production toolchain.
//
//   node alds/experiments/webgl-feasibility/run.mjs                       # angle + swangle, 90 frames
//   node alds/experiments/webgl-feasibility/run.mjs --gl angle             # one GL backend
//   node alds/experiments/webgl-feasibility/run.mjs --frames 0-29          # shorter run
//   node alds/experiments/webgl-feasibility/run.mjs --workbench http://localhost:5198
//        # also export through a running Workbench (real /api/alds/upload + /api/export)
//
// Each render goes through the same path as the Workbench Export button: Remotion CLI, entry
// workbench/src/remotion/index.ts, composition "Main", the project as a props file, a private copy of
// public/ (workbench/scripts/render-public.mjs) and workbench/remotion.config.ts.
//
// Per GL backend it renders the probe project three times as an alpha PNG sequence (A: default
// concurrency, B and C: --concurrency=1) and checks: frame count, identical files frame by frame (A vs B,
// B vs C), black / empty-alpha / can-missing frames, alpha range, render time, peak memory of the render's
// own process tree, leftover processes and temp folders. On the first backend it also renders the probe
// with MSAA off, as H.264 MP4 and as ProRes 4444. It then applies the README's pass gate and exits 1 if
// it fails. Results: alds/out/webgl-feasibility/<stamp>/results.json + summary.md + contact sheets
// (git-ignored).
//
// Needs: workbench dependencies (npm ci in workbench/) and ffmpeg/ffprobe on PATH. Adds no dependency.
import { execFile, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { prepareRenderPublic } from "../../../workbench/scripts/render-public.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..", "..");
const wb = join(repo, "workbench");
const cli = join(wb, "node_modules", "@remotion", "cli", "remotion-cli.js");
const args = process.argv.slice(2);
const arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const GLS = arg("--gl", "angle,swangle").split(",").filter(Boolean);
const FRAMES = arg("--frames", null); // e.g. "0-29"
if (FRAMES && !/^\d+-\d+$/.test(FRAMES)) {
  console.error(`webgl-feasibility: --frames must look like 0-29, not "${FRAMES}"`);
  process.exit(1);
}
const WORKBENCH = arg("--workbench", null);
const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
const out = join(repo, "alds", "out", "webgl-feasibility", stamp);
mkdirSync(out, { recursive: true });

const run = (cmd, argv, opts = {}) => spawnSync(cmd, argv, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, ...opts });
const fail = (m) => {
  console.error(`webgl-feasibility: ${m}`);
  process.exit(1);
};
if (!existsSync(cli)) fail("run `npm ci` in workbench/ first");
if (run("ffprobe", ["-version"]).status !== 0) fail("ffprobe not found (install ffmpeg)");
const log = (s) => console.log(s);

// —— environment ——
const wbRequire = createRequire(join(wb, "package.json"));
const ver = (p) => {
  try {
    return JSON.parse(readFileSync(join(wb, "node_modules", p, "package.json"), "utf8")).version;
  } catch {
    return "?";
  }
};
const gpus = () => {
  if (process.platform === "win32") {
    const r = run("powershell.exe", ["-NoProfile", "-Command", "Get-CimInstance Win32_VideoController | ForEach-Object { $_.Name + ' (driver ' + $_.DriverVersion + ')' }"]);
    return r.stdout.trim().split(/\r?\n/).filter(Boolean);
  }
  if (process.platform === "darwin") return [run("system_profiler", ["SPDisplaysDataType"]).stdout.match(/Chipset Model: (.+)/)?.[1] ?? "?"];
  return [run("sh", ["-c", "lspci 2>/dev/null | grep -i -E 'vga|3d|display'"]).stdout.trim() || "n/a"];
};
const env = {
  os: `${os.type()} ${os.release()} (${process.platform} ${process.arch})`,
  cpu: `${os.cpus()[0]?.model?.trim()} × ${os.availableParallelism?.() ?? os.cpus().length}`,
  ramGB: +(os.totalmem() / 2 ** 30).toFixed(1),
  gpus: gpus(),
  node: process.version,
  versions: { remotion: ver("remotion"), "@remotion/three": ver("@remotion/three"), three: ver("three"), "@react-three/fiber": ver("@react-three/fiber"), react: ver("react") },
  ffmpeg: run("ffmpeg", ["-version"]).stdout.split("\n")[0],
  browserExecutable: process.env.REMOTION_BROWSER_EXECUTABLE ? "REMOTION_BROWSER_EXECUTABLE" : "Remotion chrome-headless-shell",
  webgl: {},
};
const { openBrowser } = wbRequire("@remotion/renderer");
for (const gl of GLS) {
  let browser;
  try {
    browser = await openBrowser("chrome", { browserExecutable: process.env.REMOTION_BROWSER_EXECUTABLE ?? null, chromiumOptions: { gl }, logLevel: "error" });
    const page = await browser.newPage({ context: () => null, logLevel: "error", indent: false, pageIndex: 0, onBrowserLog: null, onLog: () => {} });
    env.webgl[gl] = await page.evaluate(() => {
      const c = document.createElement("canvas");
      const g = c.getContext("webgl2") || c.getContext("webgl");
      if (!g) return { renderer: "WebGL unavailable" };
      const ext = g.getExtension("WEBGL_debug_renderer_info");
      return { renderer: String(g.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : g.RENDERER)), webgl2: typeof WebGL2RenderingContext !== "undefined" && g instanceof WebGL2RenderingContext, maxTexture: g.getParameter(g.MAX_TEXTURE_SIZE) };
    });
  } catch (e) {
    env.webgl[gl] = { renderer: `not detected (${String(e?.message ?? e).split("\n")[0]})` };
  } finally {
    await browser?.close({ silent: true }).catch(() => {});
  }
}
log(`environment: ${env.os} · ${env.cpu} · ${env.ramGB} GB · ${env.gpus.join("; ")} · Node ${env.node} · Remotion ${env.versions.remotion}`);
for (const [gl, w] of Object.entries(env.webgl)) log(`  WebGL [${gl}]: ${w.renderer}${w.webgl2 ? " (WebGL2)" : ""}`);

// —— process / memory sampling: only the render's own process tree ——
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

// —— one CLI render, sampled ——
const renderPublicFor = (label) => {
  const prepared = prepareRenderPublic(wb, `x-webgl-${label}`);
  mkdirSync(join(prepared.dir, "experiments"), { recursive: true });
  copyFileSync(join(here, "label-probe.svg"), join(prepared.dir, "experiments", "label-probe.svg"));
  return prepared;
};
const project = JSON.parse(readFileSync(join(here, "probe-project.json"), "utf8"));
const CLIP_FRAMES = project.tracks[0].clips[0].duration; // Workbench exports always render the whole clip
const EXPECTED = FRAMES ? Number(FRAMES.split("-")[1]) - Number(FRAMES.split("-")[0]) + 1 : CLIP_FRAMES;
const withClipProps = (extra) => {
  const p = structuredClone(project);
  Object.assign(p.tracks[0].clips[0].props, extra);
  return p;
};
const cliRender = (label, { gl, transparent, format, concurrency, clipProps = {} }) =>
  new Promise((resolve) => {
    const prepared = renderPublicFor(label);
    const propsFile = join(wb, "exports", `.props-xwebgl${Date.now().toString(36)}.json`);
    mkdirSync(dirname(propsFile), { recursive: true });
    writeFileSync(propsFile, JSON.stringify({ project: withClipProps(clipProps), renderExact: true, transparent }));
    const target = join(out, label + (format === "mp4" ? ".mp4" : format === "prores" ? ".mov" : ""));
    const fmt =
      format === "png-seq"
        ? ["--sequence", "--image-format=png"]
        : format === "prores"
          ? ["--codec=prores", "--prores-profile=4444", "--pixel-format=yuva444p10le", "--image-format=png"]
          : ["--codec=h264"];
    const argv = [cli, "render", "src/remotion/index.ts", "Main", target, `--props=${propsFile}`, `--public-dir=${prepared.dir}`, `--gl=${gl}`, "--log=verbose", ...fmt];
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
      const t1 = Date.now();
      writeFileSync(join(out, `${label}.log`), lines.join("\n") + "\n");
      rmSync(propsFile, { force: true });
      prepared.cleanup();
      setTimeout(() => {
        // processes of this render's tree that are still running (matched by PID and name)
        const alive = procs();
        const leftover = [...tree.state.seen]
          .filter(([pid, name]) => pid !== child.pid && alive.some((a) => a.pid === pid && a.name.toLowerCase() === name.toLowerCase()))
          .map(([pid, name]) => `${name} (${pid})`);
        resolve({
          label,
          gl,
          format,
          transparent,
          concurrency: concurrency ?? "config default",
          ok: code === 0,
          exitCode: code,
          seconds: +((t1 - t0) / 1000).toFixed(1),
          renderSeconds: tFirstFrame ? +((t1 - tFirstFrame) / 1000).toFixed(1) : null,
          peakRenderProcessMB: tree.state.samples ? Math.round(tree.state.peakKb / 1024) : null,
          memorySamples: tree.state.samples,
          minSystemFreeMB: Math.round(minFreeMB),
          leftoverProcesses: leftover,
          publicCopyRemoved: !existsSync(prepared.dir),
          propsRemoved: !existsSync(propsFile),
          probeRenderer: [...new Set(lines.map((l) => /ALDS_PROBE renderer=(.+?)(?:\s*$|")/.exec(l)?.[1]).filter(Boolean))],
          errors: lines.filter((l) => /\b(Error|THREE\.WebGLRenderer|CONTEXT_LOST|GL_INVALID|WebGL: )/i.test(l) && !/^\s*at /.test(l)).slice(0, 12),
          output: target,
        });
      }, 1500);
    });
  });

// —— checks ——
const seqFiles = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".png")).sort() : []);
const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
// The probe draws a DOM caption near the bottom of every frame. Measured on the whole frame, that caption
// would hide a blank WebGL canvas from the black / empty-alpha checks, so frames are measured on the top
// 85 % only (the can and its shadow, without the caption), and the can must cover part of that area.
const CROP = "crop=iw:trunc(ih*0.85/2)*2:0:0";
const MIN_COVERAGE = 20; // average alpha (0–255) in the crop; the can and its shadow give about 95
/** Per-frame luma and alpha ranges of a PNG sequence, caption excluded (two ffmpeg passes). */
const seqStats = (dir, files) => {
  const m = /^(.*?)(\d+)\.png$/.exec(files[0]);
  const pattern = join(dir, `${m[1]}%0${m[2].length}d.png`);
  const pass = (vf) => {
    const r = run("ffmpeg", ["-v", "error", "-start_number", String(Number(m[2])), "-i", pattern, "-vf", `${CROP},${vf},signalstats,metadata=print:file=-`, "-f", "null", "-"]);
    const frames = [];
    let cur = null;
    for (const l of r.stdout.split(/\r?\n/)) {
      if (/^frame:\d+/.test(l)) frames.push((cur = {}));
      const kv = /lavfi\.signalstats\.(YMIN|YMAX|YAVG)=([\d.]+)/.exec(l);
      if (kv && cur) cur[kv[1]] = Number(kv[2]);
    }
    return frames;
  };
  const luma = pass("format=rgb24");
  const alpha = pass("format=rgba,alphaextract");
  return files.map((f, i) => ({ file: f, luma: luma[i], alpha: alpha[i] }));
};
/** Black (luma max ≤ 24), empty-alpha and can-missing frames of one sequence, plus fully opaque frames. */
const frameChecks = (tag, stats) => ({
  black: stats.filter((x) => !x.luma || x.luma.YMAX <= 24).map((x) => tag + x.file),
  emptyAlpha: stats.filter((x) => !x.alpha || x.alpha.YMAX === 0).map((x) => tag + x.file),
  lowCoverage: stats.filter((x) => !x.alpha || x.alpha.YAVG < MIN_COVERAGE).map((x) => tag + x.file),
  opaque: stats.filter((x) => x.alpha && x.alpha.YMIN > 0).length,
});
const probe = (file) => {
  const r = run("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=codec_name,profile,pix_fmt,width,height,r_frame_rate,nb_read_frames:format=duration", "-of", "json", file]);
  if (r.status !== 0) return { error: r.stderr.trim().split("\n")[0] };
  const j = JSON.parse(r.stdout);
  return { ...j.streams[0], duration: Number(j.format.duration) };
};
const sampleStats = (file, n, vf) => {
  const r = run("ffmpeg", ["-v", "error", "-i", file, "-vf", `select=eq(n\\,${n}),${CROP},${vf},signalstats,metadata=print:file=-`, "-frames:v", "1", "-f", "null", "-"]);
  const g = (k) => Number(new RegExp(`${k}=([\\d.]+)`).exec(r.stdout)?.[1]);
  return { YMIN: g("YMIN"), YMAX: g("YMAX"), YAVG: g("YAVG") };
};
const contact = (dir, files, outFile) => {
  if (files.length < 4) return;
  const picks = [0, 0.33, 0.66, 1].map((p) => files[Math.min(files.length - 1, Math.round(p * (files.length - 1)))]);
  const ins = picks.flatMap((f) => ["-i", join(dir, f)]);
  const fc = `color=c=0x3a3a3a:s=1080x1920,split=4[b0][b1][b2][b3];${picks.map((_, i) => `[b${i}][${i}]overlay=shortest=1[o${i}]`).join(";")};[o0][o1][o2][o3]hstack=4,scale=1440:-1`;
  run("ffmpeg", ["-v", "error", "-y", ...ins, "-filter_complex", fc, "-frames:v", "1", "-q:v", "3", outFile]);
};

const results = { stamp, env, frames: FRAMES ?? "all", backends: {}, workbench: null };
// temp folders already there (an interrupted earlier run; the Workbench sweeps them after 24 h) are not
// this run's leftovers
const TMP = join(wb, ".render-tmp");
const tmpBefore = new Set(existsSync(TMP) ? readdirSync(TMP) : []);
run(process.execPath, [join(wb, "scripts", "gen-index.mjs")], { cwd: wb });

/** Decoded RGBA bytes of one frame (ffmpeg), to measure how far two "different" files really differ. */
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
const compareSeqs = (dirA, fa, dirB, fb) => {
  const differing = fa.filter((f, i) => !fb[i] || sha(join(dirA, f)) !== sha(join(dirB, fb[i])));
  const diffs = differing.filter((f) => fb.includes(f)).map((f) => pixelDiff(join(dirA, f), join(dirB, f)));
  return {
    identical: fa.length > 0 && fa.length === fb.length && differing.length === 0,
    differingFrames: differing.length,
    maxChannelDiff: diffs.length ? Math.max(...diffs.map((d) => d.maxChannelDiff)) : 0,
    maxDifferingPixelsPerFrame: diffs.length ? Math.max(...diffs.map((d) => d.pixels)) : 0,
  };
};

/** Three alpha PNG renders of the same frames: A (config concurrency, several tabs), B and C (--concurrency=1,
 *  one tab). A vs B: does the tab split change pixels? B vs C: does the same render repeat exactly? */
const seqPair = async (gl, tag, clipProps = {}) => {
  log(`\n[${gl}${tag}] alpha PNG sequence, run A (config concurrency)…`);
  const a = await cliRender(`${gl}${tag}-seq-A`, { gl, transparent: true, format: "png-seq", clipProps });
  log(`  ${a.ok ? "ok" : "FAILED"} in ${a.seconds}s, peak ${a.peakRenderProcessMB} MB`);
  log(`[${gl}${tag}] alpha PNG sequence, run B (--concurrency=1)…`);
  const b = await cliRender(`${gl}${tag}-seq-B`, { gl, transparent: true, format: "png-seq", concurrency: 1, clipProps });
  log(`  ${b.ok ? "ok" : "FAILED"} in ${b.seconds}s, peak ${b.peakRenderProcessMB} MB`);
  log(`[${gl}${tag}] alpha PNG sequence, run C (--concurrency=1 again)…`);
  const c = await cliRender(`${gl}${tag}-seq-C`, { gl, transparent: true, format: "png-seq", concurrency: 1, clipProps });
  log(`  ${c.ok ? "ok" : "FAILED"} in ${c.seconds}s, peak ${c.peakRenderProcessMB} MB`);
  const runs = [a, b, c];
  const files = runs.map((r) => seqFiles(r.output));
  const [fa, fb, fc] = files;
  // a run that failed or is missing frames makes every comparison it is part of FAILED
  const runProblems = runs.map((r, i) =>
    !r.ok ? `run ${"ABC"[i]} exit ${r.exitCode}` : files[i].length !== EXPECTED ? `run ${"ABC"[i]} ${files[i].length}/${EXPECTED} frames` : null,
  );
  const stats = runs.map((r, i) => (files[i].length ? seqStats(r.output, files[i]) : []));
  const checks = stats.map((st, i) => frameChecks(`${"ABC"[i]}:`, st));
  const ab = compareSeqs(a.output, fa, b.output, fb);
  contact(a.output, fa, join(out, `contact-${gl}${tag}.jpg`));
  return {
    clipProps,
    runs,
    runProblems,
    frameCount: { expected: EXPECTED, runA: fa.length, runB: fb.length, runC: fc.length },
    identicalAcrossRuns: ab.identical,
    differingFrames: ab.differingFrames,
    maxChannelDiff: ab.maxChannelDiff,
    maxDifferingPixelsPerFrame: ab.maxDifferingPixelsPerFrame,
    singleTabRepeat: compareSeqs(b.output, fb, c.output, fc),
    blackFrames: checks.flatMap((x) => x.black),
    emptyAlphaFrames: checks.flatMap((x) => x.emptyAlpha),
    lowCoverageFrames: checks.flatMap((x) => x.lowCoverage),
    framesWithoutTransparency: checks.reduce((n, x) => n + x.opaque, 0),
    lumaRange: stats[0].length ? [Math.min(...stats[0].map((x) => x.luma?.YMIN ?? 0)), Math.max(...stats[0].map((x) => x.luma?.YMAX ?? 0))] : null,
    alphaAverageRange: stats[0].length ? [Math.min(...stats[0].map((x) => x.alpha?.YAVG ?? 0)), Math.max(...stats[0].map((x) => x.alpha?.YAVG ?? 0))].map(Math.round) : null,
    msPerFrame: a.renderSeconds && fa.length ? Math.round((a.renderSeconds * 1000) / fa.length) : null,
  };
};
const verdictOf = (cmp, problems = []) =>
  problems.length ? `FAILED (${problems.join(", ")})` : cmp.identical ? "bit-identical" : `${cmp.differingFrames} frames differ, max ${cmp.maxChannelDiff}/255 on ≤${cmp.maxDifferingPixelsPerFrame} px`;
const verdict = (e) => verdictOf({ ...e, identical: e.identicalAcrossRuns }, e.runProblems.slice(0, 2).filter(Boolean));
const repeatVerdict = (e) => verdictOf(e.singleTabRepeat, e.runProblems.slice(1).filter(Boolean));

for (const [gi, gl] of GLS.entries()) {
  const entry = await seqPair(gl, "");
  if (gi === 0) {
    // variant: same backend without MSAA, to see whether multisampling causes run-to-run differences
    entry.msaaOff = await seqPair(gl, "-nomsaa", { msaa: false });
    log(`[${gl}] H.264 MP4…`);
    const mp4 = await cliRender(`${gl}-h264`, { gl, transparent: false, format: "mp4" });
    const mp4Probe = mp4.ok ? probe(mp4.output) : null;
    const mid = mp4Probe ? Math.floor((mp4Probe.nb_read_frames ?? 1) / 2) : 0;
    log(`[${gl}] ProRes 4444…`);
    const mov = await cliRender(`${gl}-prores4444`, { gl, transparent: true, format: "prores" });
    const movProbe = mov.ok ? probe(mov.output) : null;
    entry.h264 = { ...mp4, probe: mp4Probe, midFrameLuma: mp4.ok ? sampleStats(mp4.output, mid, "format=rgb24") : null };
    entry.prores4444 = { ...mov, probe: movProbe, midFrameAlpha: mov.ok ? sampleStats(mov.output, mid, "format=rgba,alphaextract") : null };
  }
  results.backends[gl] = entry;
  log(`  frames ${entry.frameCount.runA}/${entry.frameCount.expected} · A/B: ${verdict(entry)} · B/C: ${repeatVerdict(entry)} · black: ${entry.blackFrames.length} · empty alpha: ${entry.emptyAlphaFrames.length} · can missing: ${entry.lowCoverageFrames.length} · ${entry.msPerFrame ?? "?"} ms/frame`);
  if (entry.msaaOff) log(`  MSAA off: A/B ${verdict(entry.msaaOff)} · B/C: ${repeatVerdict(entry.msaaOff)}`);
}

// —— optional: through a running Workbench (real upload + export endpoints) ——
if (WORKBENCH) {
  const base = WORKBENCH.replace(/\/$/, "");
  const wbRes = { url: base, exports: [] };
  try {
    const up = await fetch(`${base}/api/alds/upload?name=label-probe.svg`, { method: "POST", headers: { "X-ALDS-Upload": "1" }, body: readFileSync(join(here, "label-probe.svg")) }).then((r) => r.json());
    if (!up.path) throw new Error(`upload failed: ${JSON.stringify(up)}`);
    wbRes.uploadedLabel = up.path;
    const proj = structuredClone(project);
    proj.tracks[0].clips[0].props.label = up.path;
    for (const format of ["mp4", "png-seq", "prores"]) {
      log(`\n[workbench] /api/export ${format}…`);
      const t0 = Date.now();
      const { id, error } = await fetch(`${base}/api/export`, { method: "POST", body: JSON.stringify({ project: proj, format }) }).then((r) => r.json());
      if (!id) throw new Error(`export refused: ${error}`);
      let job;
      for (;;) {
        await new Promise((r) => setTimeout(r, 1500));
        job = await fetch(`${base}/api/export/${id}`).then((r) => r.json());
        if (job.status !== "running") break;
      }
      const abs = join(wb, job.output);
      const e = { format, status: job.status, seconds: +((Date.now() - t0) / 1000).toFixed(1), output: relative(repo, abs), alpha: job.alpha ?? null, lastLine: job.status === "done" ? undefined : job.lastLine };
      if (job.status === "done") {
        if (format === "png-seq") {
          const files = seqFiles(abs);
          const fc = frameChecks("", files.length ? seqStats(abs, files) : []);
          e.frames = files.length;
          e.blackFrames = fc.black.length;
          e.emptyAlphaFrames = fc.emptyAlpha.length;
          e.lowCoverageFrames = fc.lowCoverage.length;
          e.opaqueFrames = fc.opaque;
          // the Workbench export also splits frames across tabs, so compare it with CLI run A (same split)
          const cliA = results.backends[GLS[0]]?.runs[0];
          if (cliA && GLS[0] === "angle" && !FRAMES) e.vsCliRunA = compareSeqs(abs, files, cliA.output, seqFiles(cliA.output));
        } else e.probe = probe(abs);
      }
      log(`  ${job.status} in ${e.seconds}s${e.alpha ? ` · ${e.alpha}` : ""}`);
      wbRes.exports.push(e);
    }
  } catch (err) {
    wbRes.error = String(err?.message ?? err);
    log(`  workbench run failed: ${wbRes.error}`);
  }
  results.workbench = wbRes;
}

// leftover temp folders from this run's renders only
results.leftoverTempFolders = existsSync(TMP) ? readdirSync(TMP).filter((n) => n.startsWith("x-webgl-") && !tmpBefore.has(n)) : [];
results.earlierTempFolders = [...tmpBefore].filter((n) => n.startsWith("x-webgl-"));

// —— pass / fail gate (README "Pass"), evaluated for every backend tested ——
const MAX_AB_DIFF = 1; // largest channel difference allowed between a tab-split and a one-tab render…
const MAX_AB_PIXELS = 64; // …on at most this many pixels per frame
const reasons = [];
const frames = (pr) => (pr && !pr.error ? Number(pr.nb_read_frames) : NaN);
for (const [gl, e] of Object.entries(results.backends)) {
  for (const [name, x] of [[gl, e], ...(e.msaaOff ? [[`${gl}, MSAA off`, e.msaaOff]] : [])]) {
    for (const prob of x.runProblems) if (prob) reasons.push(`${name}: ${prob}`);
    if (x.blackFrames.length) reasons.push(`${name}: ${x.blackFrames.length} black frame(s), first ${x.blackFrames[0]}`);
    if (x.emptyAlphaFrames.length) reasons.push(`${name}: ${x.emptyAlphaFrames.length} empty-alpha frame(s), first ${x.emptyAlphaFrames[0]}`);
    if (x.lowCoverageFrames.length) reasons.push(`${name}: can missing or too small in ${x.lowCoverageFrames.length} frame(s), first ${x.lowCoverageFrames[0]}`);
    if (x.framesWithoutTransparency) reasons.push(`${name}: ${x.framesWithoutTransparency} alpha PNG frame(s) have no transparent pixel`);
    if (!x.runProblems.slice(1).some(Boolean) && !x.singleTabRepeat.identical) reasons.push(`${name}: one-tab runs B and C are not bit-identical`);
    if (x.maxChannelDiff > MAX_AB_DIFF || x.maxDifferingPixelsPerFrame > MAX_AB_PIXELS)
      reasons.push(`${name}: runs A and B differ by up to ${x.maxChannelDiff}/255 on up to ${x.maxDifferingPixelsPerFrame} px per frame`);
  }
  const renders = [...e.runs, ...(e.msaaOff?.runs ?? []), e.h264, e.prores4444].filter(Boolean);
  for (const r of renders) {
    if (!r.ok && (r === e.h264 || r === e.prores4444)) reasons.push(`${gl}: ${r.label} failed (exit ${r.exitCode})`);
    if (r.leftoverProcesses.length) reasons.push(`${gl}: ${r.label} left ${r.leftoverProcesses.join(", ")} running`);
    if (!r.publicCopyRemoved || !r.propsRemoved) reasons.push(`${gl}: ${r.label} left its public/ copy or props file`);
    // --gl angle must really draw on the GPU, not silently fall back to SwiftShader
    if (gl === "angle" && r.ok && (!r.probeRenderer.length || r.probeRenderer.some((t) => /swiftshader/i.test(t))))
      reasons.push(`${gl}: ${r.label} did not draw on the GPU (${r.probeRenderer.join("; ") || "no renderer logged"})`);
  }
  if (e.h264?.ok) {
    if (frames(e.h264.probe) !== EXPECTED) reasons.push(`${gl}: H.264 has ${frames(e.h264.probe)} frames, expected ${EXPECTED}`);
    else if (!(e.h264.midFrameLuma?.YMAX > 24)) reasons.push(`${gl}: H.264 mid frame is black`);
  }
  if (e.prores4444?.ok) {
    const a = e.prores4444.midFrameAlpha;
    if (frames(e.prores4444.probe) !== EXPECTED) reasons.push(`${gl}: ProRes 4444 has ${frames(e.prores4444.probe)} frames, expected ${EXPECTED}`);
    else if (a?.YMIN !== 0 || a?.YMAX !== 255) reasons.push(`${gl}: ProRes 4444 mid-frame alpha is ${a?.YMIN}–${a?.YMAX}, not 0–255`);
  }
}
if (results.leftoverTempFolders.length) reasons.push(`leftover temp folders: ${results.leftoverTempFolders.join(", ")}`);
if (results.workbench) {
  if (results.workbench.error) reasons.push(`workbench: ${results.workbench.error}`);
  for (const e of results.workbench.exports) {
    if (e.status !== "done") reasons.push(`workbench ${e.format}: ${e.status}${e.lastLine ? ` (${e.lastLine})` : ""}`);
    else if (e.format === "png-seq") {
      if (e.frames !== CLIP_FRAMES || e.blackFrames || e.emptyAlphaFrames || e.lowCoverageFrames || e.opaqueFrames)
        reasons.push(`workbench png-seq: ${e.frames}/${CLIP_FRAMES} frames, ${e.blackFrames} black, ${e.emptyAlphaFrames} empty alpha, ${e.lowCoverageFrames} can missing, ${e.opaqueFrames} without transparency`);
    } else if (frames(e.probe) !== CLIP_FRAMES) reasons.push(`workbench ${e.format}: ${frames(e.probe)} frames, expected ${CLIP_FRAMES}`);
    else if (e.format === "prores" && e.probe.pix_fmt !== "yuva444p12le") reasons.push(`workbench prores: ${e.probe.pix_fmt}, not yuva444p12le (no alpha)`);
  }
}
results.gate = { pass: reasons.length === 0, reasons };

writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
const md = [
  `# WebGL feasibility probe — ${stamp}`,
  "",
  `Machine: ${env.os} · ${env.cpu} · ${env.ramGB} GB · ${env.gpus.join("; ")} · Node ${env.node}`,
  `Stack: ${Object.entries(env.versions).map(([k, v]) => `${k} ${v}`).join(" · ")} · ${env.ffmpeg}`,
  "",
  "Run A: config concurrency (several browser tabs). Runs B and C: `--concurrency=1` (one tab), the same render twice.",
  "",
  `**Gate: ${results.gate.pass ? "PASS" : "FAIL"}**${results.gate.reasons.map((r) => `\n- ${r}`).join("")}`,
  "",
  "Frames are checked on the top 85 % of the picture (the caption is left out); black = luma max ≤ 24, empty alpha = alpha max 0,",
  `can missing = average alpha below ${MIN_COVERAGE}. Black, empty-alpha and can-missing counts cover runs A, B and C. Peak MB: the render's own process tree.`,
  "",
  "| GL | WebGL renderer | frames | A (tabs) vs B (1 tab) | B vs C (1 tab, repeated) | black | empty alpha | can missing | render ms/frame | wall s (A / B / C) | peak MB (A / B / C) | min free RAM MB | leftover procs |",
  "|---|---|---|---|---|---|---|---|---|---|---|---|---|",
  ...Object.entries(results.backends).flatMap(([gl, e]) =>
    [[gl, e], ...(e.msaaOff ? [[`${gl}, MSAA off`, e.msaaOff]] : [])].map(
      ([name, x]) =>
        `| ${name} | ${env.webgl[gl]?.renderer ?? "?"} | ${x.frameCount.runA}/${x.frameCount.expected} | ${verdict(x)} | ${repeatVerdict(x)} | ${x.blackFrames.length} | ${x.emptyAlphaFrames.length} | ${x.lowCoverageFrames.length} | ${x.msPerFrame ?? "?"} | ${x.runs.map((r) => r.seconds).join(" / ")} | ${x.runs.map((r) => r.peakRenderProcessMB ?? "?").join(" / ")} | ${Math.min(...x.runs.map((r) => r.minSystemFreeMB))} | ${x.runs.reduce((s, r) => s + r.leftoverProcesses.length, 0)} |`,
    ),
  ),
  "",
  ...Object.entries(results.backends)
    .filter(([, e]) => e.h264)
    .flatMap(([gl, e]) => [
      `H.264 [${gl}]: ${e.h264.ok && e.h264.probe && !e.h264.probe.error ? `${e.h264.probe.codec_name} ${e.h264.probe.width}x${e.h264.probe.height} ${e.h264.probe.pix_fmt}, ${e.h264.probe.nb_read_frames} frames, mid-frame luma ${e.h264.midFrameLuma.YMIN}–${e.h264.midFrameLuma.YMAX}` : "FAILED"}`,
      `ProRes 4444 [${gl}]: ${e.prores4444.ok && e.prores4444.probe && !e.prores4444.probe.error ? `${e.prores4444.probe.codec_name} ${e.prores4444.probe.profile} ${e.prores4444.probe.pix_fmt}, ${e.prores4444.probe.nb_read_frames} frames, mid-frame alpha ${e.prores4444.midFrameAlpha.YMIN}–${e.prores4444.midFrameAlpha.YMAX}` : "FAILED"}`,
    ]),
  results.workbench ? `\nWorkbench (${results.workbench.url}): ${results.workbench.error ?? results.workbench.exports.map((e) => `${e.format} ${e.status} ${e.seconds}s${e.frames != null ? ` (${e.frames} frames, ${e.blackFrames} black, ${e.emptyAlphaFrames} empty alpha, ${e.lowCoverageFrames} can missing, ${e.opaqueFrames} without transparency${e.vsCliRunA ? `, vs CLI run A: ${verdictOf(e.vsCliRunA)}` : ""})` : ""}`).join(" · ")}` : "",
  `\nLeftover temp folders from this run: ${results.leftoverTempFolders.length}${results.earlierTempFolders.length ? ` (${results.earlierTempFolders.length} from an earlier run, not counted)` : ""}`,
  "",
  "Flagged log lines (errors, WebGL warnings, context loss; full text in results.json and the .log files):",
  ...(() => {
    const all = Object.values(results.backends).flatMap((e) => [...e.runs, ...(e.msaaOff?.runs ?? []), e.h264, e.prores4444].filter(Boolean));
    const flagged = all.filter((r) => r.errors.length);
    return flagged.length
      ? flagged.map((r) => `- ${r.label}: ${r.errors.length} line(s), first: ${(r.errors[0].split("]").pop().trim() || r.errors[0]).slice(0, 160)}`)
      : ["- none"];
  })(),
].join("\n");
writeFileSync(join(out, "summary.md"), md + "\n");
log(`\n${md}\n\nresults: ${relative(repo, out)}`);
process.exitCode = results.gate.pass ? 0 : 1;
