import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const wb = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

// Execute the actual CLI/plugin with the project's compiler. Only expensive
// rendering/process launches and Vite registration are stubbed; file operations
// use isolated real directories so cleanup and failed asset copies are exercised.
function compile(file, fixture) {
  const source = fs.readFileSync(path.join(wb, file), "utf8")
    .replace(/^#![^\n]*\n/, "")
    .replaceAll("import.meta.url", JSON.stringify(pathToFileURL(path.join(fixture, file)).href));
  return ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
}

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shotcraft-platform-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, "public"));
  fs.mkdirSync(path.join(dir, "proj"));
  fs.writeFileSync(path.join(dir, "proj/workbench.ts"), "export const WORKBENCH = {};");
  return dir;
}

// ALDS Phase 2C: the render slot registry (scripts/render-slots.mjs) is one folder for the whole machine. These
// tests never touch the real one: ALDS_RENDER_SLOTS_DIR points at a temp folder for this file, and
// slotRegistry(t) gives a test an empty folder of its own.
const loadSlots = () => import(pathToFileURL(path.join(wb, "scripts/render-slots.mjs")).href);
// ALDS: the other real helpers vite.config.ts imports (export formats, MP4 audio-start correction)
const exportHelpers = async () => ({
  "./scripts/export-plan.mjs": await import(pathToFileURL(path.join(wb, "scripts/export-plan.mjs")).href),
  "./scripts/audio-sync.mjs": await import(pathToFileURL(path.join(wb, "scripts/audio-sync.mjs")).href),
  "./scripts/project-check.mjs": await import(pathToFileURL(path.join(wb, "scripts/project-check.mjs")).href),
  // ALDS Phase 3A.1: each export works in its own folder beside its output and publishes when finished
  "./scripts/render-output.mjs": await import(pathToFileURL(path.join(wb, "scripts/render-output.mjs")).href),
  // ALDS Phase 3B.1A: a project that holds scene instances is resolved by the export itself
  "./scripts/scene-export.mjs": await import(pathToFileURL(path.join(wb, "scripts/scene-export.mjs")).href),
});
const SLOTS_BASE = fs.mkdtempSync(path.join(os.tmpdir(), "alds-slots-"));
process.env.ALDS_RENDER_SLOTS_DIR = SLOTS_BASE;
process.on("exit", () => fs.rmSync(SLOTS_BASE, { recursive: true, force: true }));
const slotRegistry = t => {
  const dir = fs.mkdtempSync(path.join(SLOTS_BASE, "t-"));
  process.env.ALDS_RENDER_SLOTS_DIR = dir;
  t.after(() => { process.env.ALDS_RENDER_SLOTS_DIR = SLOTS_BASE; });
  return dir;
};
/** Sets an environment variable for one test. */
const withEnv = (t, key, value) => {
  const prev = process.env[key];
  process.env[key] = value;
  t.after(() => (prev === undefined ? delete process.env[key] : (process.env[key] = prev)));
};
const slotFiles = dir => (fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith(".json")) : []);
const readSlots = dir => slotFiles(dir).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
/** A slot entry as another render process writes it; by default that process is our parent, which is alive. */
const writeSlot = (dir, entry = {}, name = `other-${Math.random().toString(36).slice(2)}.json`) => {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  fs.writeFileSync(file, JSON.stringify({ pid: process.ppid, label: "other render", webgl: false, started: new Date().toISOString(), host: os.hostname(), ...entry }));
  return file;
};
const GL_PROJECT = { name: "Label wrap", tracks: [{ id: "a", clips: [{ cardId: "alds-end-lockup" }] }, { id: "b", clips: [{ cardId: "alds-pack-label-wrap" }] }] };
const DOM_PROJECT = { name: "Spotlight", tracks: [{ id: "a", clips: [{ cardId: "alds-reveal-spotlight" }, { cardId: "alds-end-lockup" }] }] };

test("failed asset copy ends the export response, cleans props and permits a retry", async t => {
  const dir = fixture(t);
  const slots = slotRegistry(t);
  const broken = path.join(dir, "public/broken.png");
  fs.symlinkSync(path.join(dir, "missing.png"), broken);
  let launches = 0;
  const mocks = {
    vite: { defineConfig: config => config },
    "@vitejs/plugin-react": () => ({}),
    "node:child_process": { spawn: () => {
      launches++;
      const child = new EventEmitter();
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      return child;
    } },
    // ALDS R7: the export's public/ copy comes from this helper (real code, fixture folders)
    "./scripts/render-public.mjs": await import(pathToFileURL(path.join(wb, "scripts/render-public.mjs")).href),
    "./scripts/render-slots.mjs": await loadSlots(),
    ...(await exportHelpers()),
  };
  const mod = { exports: {} };
  new Function("require", "module", "exports", compile("vite.config.ts", dir))(
    id => Object.hasOwn(mocks, id) ? mocks[id] : require(id), mod, mod.exports,
  );
  let middleware;
  const plugin = mod.exports.default.plugins.find(p => p.name === "wb-render-export");
  plugin.configureServer({ middlewares: { use: (route, handler) => {
    assert.equal(route, "/api/export");
    middleware = handler;
  } } });
  const request = () => {
    const req = Object.assign(new EventEmitter(), { method: "POST", url: "/" });
    const res = { ends: 0, headers: {}, setHeader(k, v) { this.headers[k] = v; },
      end(body) { this.ends++; this.body = JSON.parse(body); } };
    middleware(req, res);
    req.emit("data", JSON.stringify({ project: { name: "Retry export" } }));
    req.emit("end");
    return res;
  };
  const failed = request();
  assert.equal(failed.ends, 1, "the failed POST must finish instead of hanging");
  assert.equal(failed.statusCode, 500);
  assert.equal(failed.headers["Content-Type"], "application/json");
  assert.match(failed.body.error, /素材同步失败/);
  assert.equal(launches, 0);
  assert.deepEqual(fs.readdirSync(path.join(dir, "exports")), []);
  assert.deepEqual(slotFiles(slots), [], "the failed export released its render slot");

  fs.unlinkSync(broken);
  fs.writeFileSync(path.join(dir, "public/asset.txt"), "valid asset");
  const retry = request();
  assert.equal(retry.ends, 1);
  assert.equal(retry.statusCode, 200);
  assert.match(retry.body.id, /^[a-z0-9]+$/);
  assert.equal(launches, 1);
});

for (const [platform, available] of [["win32", "python"], ["win32", "python3"], ["linux", "python"]]) {
  test(`parity reuses ${available} for every comparison on ${platform}`, async t => {
    const result = await runParity(t, platform, available);
    assert.equal(result.exitCode, 0);
    assert.equal(result.renders, 4);
    assert.equal(result.comparisons.length, 2);
    assert.ok(result.comparisons.every(call => call.command === available));
  });
}

test("parity exits before rendering if neither interpreter has Pillow", async t => {
  const result = await runParity(t, "win32", null);
  assert.equal(result.exitCode, 2);
  assert.equal(result.bundles, 0);
  assert.equal(result.renders, 0);
  assert.equal(result.comparisons.length, 0);
});

async function runParity(t, platform, available) {
  const dir = fixture(t);
  const result = { exitCode: 0, bundles: 0, renders: 0, comparisons: [] };
  class Exit extends Error { constructor(code) { super(); this.code = code; } }
  const mocks = {
    "@remotion/bundler": { bundle: async () => { result.bundles++; return "fixture"; } },
    "@remotion/renderer": {
      selectComposition: async ({ id }) => ({ id }),
      renderStill: async () => { result.renders++; },
    },
    "node:child_process": { spawnSync: (command, args) => {
      const probe = args[1] === "import PIL";
      if (!probe) result.comparisons.push({ command, args });
      if (command !== available) return { status: 1, stdout: "", stderr: "unavailable" };
      return { status: 0, stdout: probe ? "" : "0 100 0\n", stderr: "" };
    } },
  };
  const mod = { exports: {} };
  try {
    await new AsyncFunction("require", "module", "exports", "process", "console", compile("scripts/parity.mjs", dir))(
      id => Object.hasOwn(mocks, id) ? mocks[id] : require(id), mod, mod.exports,
      { platform, argv: ["node", "parity.mjs", "--frames", "1,2"], exit: code => { throw new Exit(code); } },
      { log() {}, error() {} },
    );
  } catch (error) {
    if (!(error instanceof Exit)) throw error;
    result.exitCode = error.code;
  }
  return result;
}

// —— Render concurrency (template/render-concurrency.ts, used by template/ and workbench/ remotion.config.ts) ——
// Each case simulates one machine: Node's CPU count, what `nproc` prints (null = command missing) and
// the OS. The helper and both real config files are evaluated against it, and every chosen value is
// checked with Remotion's own validator (the code that rejected the former fixed setConcurrency(4)).
const repoRoot = path.join(wb, "..");
const loadTs = (file, modules, scope) => {
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const mod = { exports: {} };
  const names = Object.keys(scope);
  new Function("require", "module", "exports", ...names, code)(
    id => { if (Object.hasOwn(modules, id)) return modules[id]; throw new Error(`unexpected require ${id}`); },
    mod, mod.exports, ...names.map(n => scope[n]),
  );
  return mod.exports;
};
const machine = ({ node, nproc, platform = "linux", env = {} }) => {
  const m = { nprocCalls: 0, warnings: [] };
  m.os = { availableParallelism: () => node, cpus: () => Array.from({ length: node }, () => ({})) };
  m.child = { execSync: cmd => {
    m.nprocCalls++;
    assert.equal(cmd, "nproc");
    if (nproc === null) throw new Error("nproc: command not found");
    return Buffer.from(`${nproc}\n`);
  } };
  m.scope = { process: { platform, env, cwd: () => wb }, console: { warn: (...a) => m.warnings.push(a.join(" ")) } };
  m.helper = () => loadTs(path.join(repoRoot, "template/render-concurrency.ts"), { "node:os": m.os, "node:child_process": m.child }, m.scope);
  return m;
};
const configConcurrency = (file, m) => {
  const calls = [];
  const Config = new Proxy({}, { get: (_, name) => (...args) => calls.push([name, ...args]) });
  const helper = m.helper();
  loadTs(file, {
    "@remotion/cli/config": { Config },
    "./render-concurrency": helper,
    "../template/render-concurrency": helper,
    "node:fs": { existsSync: () => false },
    "node:path": path,
  }, m.scope);
  const set = calls.filter(([name]) => name === "setConcurrency");
  assert.equal(set.length, 1, `${path.basename(path.dirname(file))} calls setConcurrency once`);
  return set[0][1];
};
// Remotion's real validator with the machine's CPU count injected.
const remotionResolve = cpus => {
  const file = path.join(wb, "node_modules/@remotion/renderer/dist/get-concurrency.js");
  const mod = { exports: {} };
  new Function("require", "module", "exports", fs.readFileSync(file, "utf8"))(
    id => (id === "./get-cpu-count" ? { getCpuCount: () => cpus } : require(id)), mod, mod.exports,
  );
  return mod.exports.resolveConcurrency;
};
const CONFIGS = [path.join(repoRoot, "template/remotion.config.ts"), path.join(wb, "remotion.config.ts")];

for (const c of [
  { name: "2-core Linux", node: 2, nproc: 2, cpus: 2, want: 2 },
  { name: "4-core Linux", node: 4, nproc: 4, cpus: 4, want: 4 },
  { name: "2-CPU container on a 16-core host (nproc sees the cpuset)", node: 16, nproc: 2, cpus: 2, want: 2 },
  { name: "2-core Windows (no nproc)", node: 2, nproc: null, platform: "win32", cpus: 2, want: 2 },
  { name: "4-core macOS without nproc", node: 4, nproc: null, platform: "darwin", cpus: 4, want: 4 },
  { name: "1-core machine", node: 1, nproc: 1, cpus: 1, want: 1 },
  { name: "16-core machine keeps the former cap of 4", node: 16, nproc: 16, cpus: 16, want: 4 },
]) {
  test(`render concurrency on a ${c.name}: both configs pick ${c.want} and Remotion accepts it`, () => {
    const resolve = remotionResolve(c.cpus);
    for (const file of CONFIGS) {
      const m = machine(c);
      const chosen = configConcurrency(file, m);
      assert.equal(chosen, c.want, path.relative(repoRoot, file));
      assert.equal(resolve(chosen), c.want, "Remotion's validator accepts the default");
      assert.deepEqual(m.warnings, []);
      if (c.platform === "win32") assert.equal(m.nprocCalls, 0, "nproc is not attempted on Windows");
    }
    if (c.cpus < 4) assert.throws(() => resolve(4), new RegExp(`Maximum for --concurrency is ${c.cpus}`), "the former fixed 4 is rejected here");
  });
}

test("REMOTION_CONCURRENCY overrides the default, clamped to the CPUs Remotion allows", () => {
  const pick = (env, node) => {
    const m = machine({ node, nproc: node, env });
    return { value: configConcurrency(CONFIGS[1], m), warnings: m.warnings };
  };
  assert.deepEqual(pick({ REMOTION_CONCURRENCY: "1" }, 4), { value: 1, warnings: [] });
  assert.deepEqual(pick({ REMOTION_CONCURRENCY: " 3 " }, 4), { value: 3, warnings: [] });
  assert.deepEqual(pick({ REMOTION_CONCURRENCY: "8" }, 16), { value: 8, warnings: [] }, "explicit values may exceed the default cap");
  const tooHigh = pick({ REMOTION_CONCURRENCY: "6" }, 2);
  assert.equal(tooHigh.value, 2);
  assert.match(tooHigh.warnings[0], /REMOTION_CONCURRENCY=6 exceeds the 2 available CPU\(s\); using 2/);
  for (const bad of ["abc", "0", "-2", "1.5", "50%"]) {
    const r = pick({ REMOTION_CONCURRENCY: bad }, 4);
    assert.equal(r.value, 4, `invalid "${bad}" falls back to the default`);
    assert.match(r.warnings[0], /ignoring REMOTION_CONCURRENCY/);
  }
  assert.deepEqual(pick({ REMOTION_CONCURRENCY: "" }, 4), { value: 4, warnings: [] });
  assert.equal(remotionResolve(2)(pick({ REMOTION_CONCURRENCY: "6" }, 2).value), 2);
});

// —— ALDS R7: every render gets its own public/ copy (scripts/render-public.mjs) ——
// Before this fix the Workbench export, verify-presets and render-commercials all deleted and
// refilled the one shared workbench/.render-public, so a terminal render could delete the files of
// an export that was still running.
const loadRenderPublic = () => import(pathToFileURL(path.join(wb, "scripts/render-public.mjs")).href);

test("R7: prepared render folders are separate, links resolved, cleanup and sweep touch only their own", async t => {
  const { prepareRenderPublic } = await loadRenderPublic();
  const dir = fixture(t);
  fs.mkdirSync(path.join(dir, "assets"));
  fs.writeFileSync(path.join(dir, "assets/logo.png"), "png");
  fs.symlinkSync(path.join(dir, "assets"), path.join(dir, "public/alds"));
  fs.mkdirSync(path.join(dir, "public/cardpreviews"));
  fs.writeFileSync(path.join(dir, "public/top.txt"), "top");

  const a = prepareRenderPublic(dir, "export");
  const b = prepareRenderPublic(dir, "verify-presets");
  assert.notEqual(a.dir, b.dir);
  for (const p of [a, b]) {
    assert.ok(p.dir.startsWith(path.join(dir, ".render-tmp") + path.sep), p.dir);
    assert.equal(fs.readFileSync(path.join(p.dir, "alds/logo.png"), "utf8"), "png");
    assert.equal(fs.lstatSync(path.join(p.dir, "alds")).isSymbolicLink(), false, "links are resolved into real files");
    assert.equal(fs.existsSync(path.join(p.dir, "cardpreviews")), false, "UI-only previews are not copied");
  }
  a.cleanup();
  assert.equal(fs.existsSync(a.dir), false);
  assert.equal(fs.readFileSync(path.join(b.dir, "top.txt"), "utf8"), "top", "cleaning one leaves the other intact");
  assert.equal(fs.existsSync(path.join(dir, "assets/logo.png")), true, "cleanup never follows links back to the source");

  // the sweep at the next start removes only folders older than 24 h
  const stale = path.join(dir, ".render-tmp", "export-stale");
  fs.mkdirSync(stale);
  const old = new Date(Date.now() - 25 * 3600 * 1000);
  fs.utimesSync(stale, old, old);
  const c = prepareRenderPublic(dir, "export");
  assert.equal(fs.existsSync(stale), false, "stale folder swept");
  assert.equal(fs.existsSync(b.dir), true, "fresh folder spared");
  b.cleanup();
  c.cleanup();
});

// Windows: antivirus or the indexer can hold a freshly copied file open for seconds. Removing the
// render's own copy must then not fail a render that succeeded, nor hide the error of a failed copy.
test("R7: a render folder that cannot be removed yet does not fail the render", async t => {
  const code = ts.transpileModule(fs.readFileSync(path.join(wb, "scripts/render-public.mjs"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const realFs = await import("node:fs");
  const busy = () => { throw Object.assign(new Error("EBUSY: resource busy or locked"), { code: "EBUSY" }); };
  const warnings = [];
  const helperWith = fsOverrides => {
    const mod = { exports: {} };
    new Function("require", "module", "exports", "console", code)(
      id => id === "node:fs" ? { ...realFs, ...fsOverrides } : require(id), mod, mod.exports, { warn: m => warnings.push(String(m)) },
    );
    return mod.exports;
  };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "shotcraft-r7-busy-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, "public/alds"), { recursive: true });
  fs.writeFileSync(path.join(root, "public/alds/tote.svg"), "<svg/>");

  const { dir, cleanup } = helperWith({ rmSync: busy }).prepareRenderPublic(root, "busy");
  assert.doesNotThrow(cleanup, "a locked copy is left for the 24 h sweep");
  assert.equal(warnings.length, 1, "and the user is told");
  assert.ok(warnings[0].includes(dir));

  const failingCopy = helperWith({ rmSync: busy, cpSync: () => { throw new Error("ENOSPC: no space left on device"); } });
  assert.throws(() => failingCopy.prepareRenderPublic(root, "nospace"), /ENOSPC/, "the copy error is reported, not the cleanup error");
});

// A fixture repository for the real alds/scripts/render-commercials.mjs: a workbench folder and the
// commercial registry it compiles (alds/src/commercials/index.ts, which imports only JSON).
function commercialsFixture(t, index) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "shotcraft-r7-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const w = path.join(root, "workbench");
  fs.mkdirSync(path.join(w, "public/alds"), { recursive: true });
  fs.writeFileSync(path.join(w, "public/alds/tote.svg"), "<svg/>");
  fs.mkdirSync(path.join(w, "node_modules/@remotion/cli"), { recursive: true });
  fs.writeFileSync(path.join(w, "proj-stub.ts"), "");
  fs.cpSync(path.join(repoRoot, "alds/config/clients"), path.join(root, "alds/config/clients"), { recursive: true });
  fs.mkdirSync(path.join(root, "alds/src/commercials"), { recursive: true });
  fs.writeFileSync(path.join(root, "alds/src/commercials/index.ts"), index ?? fs.readFileSync(path.join(repoRoot, "alds/src/commercials/index.ts"), "utf8"));
  return { root, w };
}

// ALDS Phase 3A.1: a stand-in renderer that is like the real one in the respect these scripts rely on: a render
// that reports success has written its output at the path it was given (args[4]). A stand-in may write the
// file itself first (a partial file before failing, real MP4 bytes); `noOutput: true` reports success without one.
const leavesOutput = spawnSync => (cmd, args, opts) => {
  const r = spawnSync(cmd, args, opts);
  if (r?.status === 0 && args?.[1] === "render" && !r.noOutput && !fs.existsSync(args[4])) fs.writeFileSync(args[4], "rendered");
  return r;
};
const realOutputHelper = () => import(pathToFileURL(path.join(wb, "scripts/render-output.mjs")).href);
/** A working folder that another running process holds for `final` (render-output.mjs): this test run's parent. */
function heldElsewhere(final, label) {
  const folder = `${final}-rendering`;
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "owner.json"), JSON.stringify({ pid: process.ppid, host: os.hostname(), started: new Date().toISOString(), label, token: "theirs" }));
  fs.writeFileSync(path.join(folder, "out.mp4"), "their render so far");
  return folder;
}

// Runs the script with renders mocked (spawnSync) and its console captured.
async function runCommercialsScript(root, { argv = [], spawnSync = () => ({ status: 0, stdout: "duration=1\n", stderr: "" }), env = {} } = {}) {
  const scriptFile = path.join(root, "alds/scripts/render-commercials.mjs");
  const source = fs.readFileSync(path.join(repoRoot, "alds/scripts/render-commercials.mjs"), "utf8")
    .replace(/^#![^\n]*\n/, "")
    .replaceAll("import.meta.url", JSON.stringify(pathToFileURL(scriptFile).href));
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const scriptMocks = {
    "node:child_process": { spawnSync: leavesOutput(spawnSync) },
    // the Workbench's own TypeScript, which createRequire(<workbench>/package.json) finds in a real checkout
    "node:module": { createRequire: base => { assert.equal(base, path.join(root, "workbench", "package.json")); return require; } },
    "../../workbench/scripts/render-public.mjs": await loadRenderPublic(),
    "../../workbench/scripts/render-slots.mjs": await loadSlots(),
    // ALDS Phase 3A: the real audio-start correction (a stand-in render's few bytes are not an MP4, so it changes nothing)
    "../../workbench/scripts/audio-sync.mjs": (await exportHelpers())["./scripts/audio-sync.mjs"],
    // ALDS Phase 3A.1: the real working-folder helper
    "../../workbench/scripts/render-output.mjs": await realOutputHelper(),
  };
  class Exit extends Error { constructor(c) { super(); this.code = c; } }
  const out = { exitCode: undefined, logs: [], errors: [], warnings: [] };
  const onExit = [];
  try {
    new Function("require", "module", "exports", "process", "console", code)(
      id => Object.hasOwn(scriptMocks, id) ? scriptMocks[id] : require(id), { exports: {} }, {},
      { argv: ["node", "render-commercials.mjs", ...argv], execPath: process.execPath, env, platform: process.platform,
        on: (ev, fn) => { if (ev === "exit") onExit.push(fn); },
        exit: c => { for (const fn of onExit) fn(c); throw new Exit(c); } },
      { log: (...a) => out.logs.push(a.join(" ")), error: (...a) => out.errors.push(a.join(" ")), warn: (...a) => out.warnings.push(a.join(" ")) },
    );
  } catch (e) { if (!(e instanceof Exit)) throw e; out.exitCode = e.code; }
  return out;
}

test("R7: a terminal render-commercials run does not delete the folder of a running Workbench export", async t => {
  const helper = await loadRenderPublic();
  const { root, w } = commercialsFixture(t);
  const slots = slotRegistry(t);

  // 1. A Workbench export whose render never finishes
  let exportArgs;
  const exportMocks = {
    vite: { defineConfig: config => config },
    "@vitejs/plugin-react": () => ({}),
    "node:child_process": { spawn: (_cmd, args) => {
      exportArgs = args;
      const child = new EventEmitter();
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      return child; // never emits close
    }, spawnSync: () => ({ status: 1, stdout: "" }) },
    "./scripts/render-public.mjs": helper,
    "./scripts/render-slots.mjs": await loadSlots(),
    ...(await exportHelpers()),
  };
  const mod = { exports: {} };
  new Function("require", "module", "exports", compile("vite.config.ts", w))(
    id => Object.hasOwn(exportMocks, id) ? exportMocks[id] : require(id), mod, mod.exports,
  );
  let middleware;
  mod.exports.default.plugins.find(p => p.name === "wb-render-export")
    .configureServer({ middlewares: { use: (route, handler) => { if (route === "/api/export") middleware = handler; } } });
  const req = Object.assign(new EventEmitter(), { method: "POST", url: "/" });
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(body) { this.body = JSON.parse(body); } };
  middleware(req, res);
  req.emit("data", JSON.stringify({ project: { name: "Running export" } }));
  req.emit("end");
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  const publicDir = exportArgs.find(a => a.startsWith("--public-dir=")).slice("--public-dir=".length);
  assert.ok(fs.existsSync(path.join(publicDir, "alds/tote.svg")), "export has its assets");

  // 2. Meanwhile, the ALDS commercial script runs in a terminal (renders mocked as instant successes).
  // Both are DOM-only, so the script's render slot is granted beside the export's.
  const { exitCode } = await runCommercialsScript(root, { argv: ["power-puck"] });
  assert.equal(exitCode, 0, "the script itself succeeded");
  assert.ok(fs.existsSync(path.join(publicDir, "alds/tote.svg")), "the running export's public folder must survive the script");
  assert.deepEqual(readSlots(slots).map(s => s.label), ['Workbench export "Running export"'], "the script released its slot, the export still holds its own");
});

// —— ALDS R6: export endpoint reliability ——
// The real vite.config.ts export middleware with mocked renderer processes and streams.
async function exportHarness(t, { spawnSync = () => ({ status: 1, stdout: "", stderr: "" }), fsOverrides = {} } = {}) {
  const dir = fixture(t);
  const slots = slotRegistry(t);
  fs.writeFileSync(path.join(dir, "public/asset.txt"), "asset");
  const children = [];
  // spawnError: set to make spawn throw synchronously. writes: false for a renderer that leaves no output.
  // bytes: what the renderer writes as its video (default: a few bytes that are not a real video).
  // cards: what the card registry answers for a scene's cards (an Error: it cannot be read). cardReads: times asked.
  const ctl = { spawnError: null, writes: true, bytes: "rendered", cards: { has: () => true }, cardReads: 0 };
  const sceneExport = await import(pathToFileURL(path.join(wb, "scripts/scene-export.mjs")).href);
  const realFs = await import("node:fs");
  const mocks = {
    vite: { defineConfig: config => config },
    "@vitejs/plugin-react": () => ({}),
    "node:fs": { ...realFs, ...fsOverrides },
    "node:child_process": {
      spawn: (_cmd, args) => {
        if (ctl.spawnError) throw ctl.spawnError;
        const child = new EventEmitter();
        child.stdout = new EventEmitter();
        child.stderr = new EventEmitter();
        child.args = args;
        // like a real renderer: the output is created at the path it was given (relative to the Workbench folder)
        child.target = path.resolve(dir, args[4]);
        if (ctl.writes) {
          if (args.includes("--sequence")) {
            fs.mkdirSync(child.target, { recursive: true });
            fs.writeFileSync(path.join(child.target, "element-00.png"), "frame 0");
          } else fs.writeFileSync(child.target, ctl.bytes);
        }
        children.push(child);
        return child;
      },
      spawnSync,
    },
    "./scripts/render-public.mjs": await import(pathToFileURL(path.join(wb, "scripts/render-public.mjs")).href),
    "./scripts/render-slots.mjs": await loadSlots(),
    ...(await exportHelpers()),
    // ALDS Phase 3B.1A: the real scene preparation. Only the card registry is answered here (ctl.cards): reading
    // the real one compiles the Workbench in a child process, a few seconds per export.
    "./scripts/scene-export.mjs": { ...sceneExport, prepareSceneExport: (project, options) => sceneExport.prepareSceneExport(project, { ...options, readCards: () => { ctl.cardReads++; if (ctl.cards instanceof Error) throw ctl.cards; return ctl.cards; } }) },
  };
  const mod = { exports: {} };
  new Function("require", "module", "exports", compile("vite.config.ts", dir))(
    id => Object.hasOwn(mocks, id) ? mocks[id] : require(id), mod, mod.exports,
  );
  let middleware;
  mod.exports.default.plugins.find(p => p.name === "wb-render-export")
    .configureServer({ middlewares: { use: (route, handler) => { if (route === "/api/export") middleware = handler; } } });
  const jsonRes = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(body) { this.body = JSON.parse(body); } });
  return {
    dir,
    slots,
    ctl,
    children,
    send(body) {
      const req = Object.assign(new EventEmitter(), { method: "POST", url: "/" });
      const res = jsonRes();
      middleware(req, res);
      req.emit("data", JSON.stringify(body));
      req.emit("end");
      return res;
    },
    post(body) {
      const res = this.send(body);
      assert.equal(res.statusCode, 200, JSON.stringify(res.body));
      return res.body.id;
    },
    status(id) {
      const res = jsonRes();
      middleware({ method: "GET", url: `/${id}` }, res);
      return res.body;
    },
    request(req, res) { middleware(req, res); },
  };
}

test("R6a: a successful MP4 export keeps its status even when the log contains 'Error'", async t => {
  const h = await exportHarness(t);
  const id = h.post({ project: { name: "R6a" } });
  const child = h.children[0];
  child.stderr.emit("data", Buffer.from("Error: harmless warning printed by a card\n"));
  child.stdout.emit("data", Buffer.from("Rendered 45/45\n"));
  child.emit("close", 0);
  const job = h.status(id);
  assert.equal(job.status, "done");
  assert.equal(job.lastLine, "Rendered 45/45", "a success must not be reported with an error line");
  // a failed export still promotes the informative error line
  const id2 = h.post({ project: { name: "R6a-fail" } });
  h.children[1].stderr.emit("data", Buffer.from("Error: Missing image: product\n    at stack frame\n"));
  h.children[1].emit("close", 1);
  assert.equal(h.status(id2).lastLine, "Error: Missing image: product");
});

// Found in a real Workbench export with a missing mask: Remotion prints a code frame before the
// error, and the frame's source line contains "new Error(", so it was promoted instead of the message.
test("R6a: a failed export promotes the error message, not a source line from Remotion's code frame", async t => {
  const h = await exportHarness(t);
  const id = h.post({ project: { name: "R6a-frame" } });
  const log = [
    "Rendered 0/150",
    "An error occurred:",
    "at alds-lib/src/ui.tsx:103",
    "102 │ } catch (err) {",
    "103 │   const error = new Error(`ALDS: mask image \"${src}\" could not be loaded`);",
    "104 │   if (getRemotionEnvironment().isRendering) cancelRender(error);",
    "CancelledError  Error: ALDS: mask image \"uploads/x.png\" could not be loaded (The source image cannot be decoded.). Choose another mask or clear the field.",
    "    at waitForMask (alds-lib/src/ui.tsx:104)",
  ];
  h.children[0].stderr.emit("data", Buffer.from(log.join("\n") + "\n"));
  h.children[0].emit("close", 1);
  assert.equal(h.status(id).lastLine, log[6]);
});

test("R6b: a download stream error answers 500 instead of crashing the Workbench server", async t => {
  const { PassThrough, Writable } = await import("node:stream");
  const h = await exportHarness(t, { fsOverrides: { createReadStream: () => {
    const s = new PassThrough();
    setImmediate(() => s.destroy(Object.assign(new Error("EIO: i/o error, read"), { code: "EIO" })));
    return s;
  } } });
  const id = h.post({ project: { name: "R6b" } });
  h.children[0].emit("close", 0);
  const output = h.status(id).output;
  fs.mkdirSync(path.dirname(path.join(h.dir, output)), { recursive: true });
  fs.writeFileSync(path.join(h.dir, output), "mp4");

  const uncaught = [];
  const onUncaught = e => uncaught.push(e);
  process.prependListener("uncaughtException", onUncaught);
  t.after(() => process.removeListener("uncaughtException", onUncaught));
  const chunks = [];
  const res = new Writable({ write(c, _e, cb) { chunks.push(c); cb(); } });
  Object.assign(res, { statusCode: 200, headersSent: false, _h: {},
    setHeader(k, v) { this._h[k.toLowerCase()] = v; }, removeHeader(k) { delete this._h[k.toLowerCase()]; } });
  const ended = new Promise(resolve => res.on("finish", resolve).on("close", resolve));
  h.request({ method: "GET", url: `/${id}/file` }, res);
  await Promise.race([ended, new Promise(r => setTimeout(r, 500))]);
  await new Promise(r => setImmediate(r));
  assert.deepEqual(uncaught.map(e => e.message), [], "no unhandled stream error");
  assert.equal(res.statusCode, 500);
  assert.match(Buffer.concat(chunks).toString(), /download failed/);
});

test("R6c: when ffmpeg fails the alpha result says 'not inspected', and both probes have timeouts", async t => {
  const calls = [];
  const h = await exportHarness(t, { spawnSync: (cmd, args, opts) => {
    calls.push({ cmd, timeout: opts?.timeout });
    if (cmd === "ffprobe") return { status: 0, stdout: "pix_fmt=yuva444p12le\nduration=1.50\n", stderr: "" };
    return { status: 1, stdout: "", stderr: "ffmpeg: decoder failure" };
  } });
  const id = h.post({ project: { name: "R6c" }, format: "prores" });
  h.children[0].emit("close", 0);
  const job = h.status(id);
  assert.equal(job.status, "done");
  assert.match(job.alpha, /not inspected/, `got "${job.alpha}"`);
  assert.doesNotMatch(job.alpha, /no alpha channel/);
  assert.deepEqual(calls.map(c => [c.cmd, c.timeout]), [["ffprobe", 30000], ["ffmpeg", 60000]]);

  // ffmpeg missing entirely (spawnSync reports an error, no status)
  const h2 = await exportHarness(t, { spawnSync: cmd => cmd === "ffprobe"
    ? { status: 0, stdout: "pix_fmt=rgba\n", stderr: "" }
    : { status: null, error: Object.assign(new Error("spawnSync ffmpeg ENOENT"), { code: "ENOENT" }), stdout: "", stderr: "" } });
  const id2 = h2.post({ project: { name: "R6c-missing" }, format: "prores" });
  h2.children[0].emit("close", 0);
  assert.match(h2.status(id2).alpha, /not inspected/);
});

// ALDS Phase 3A: a finished MP4 is passed to the audio-start correction (scripts/audio-sync.mjs, tested in
// test-alds.mjs) and its result is reported with the job; formats without AAC sound are never looked at.
test("R6d: a finished MP4 export reports the audio-start result; stills and alpha exports are not touched", async t => {
  const h = await exportHarness(t, { spawnSync: cmd => cmd === "ffprobe" ? { status: 0, stdout: "pix_fmt=yuva444p12le\nduration=1.50\n", stderr: "" } : { status: 1, stdout: "", stderr: "" } });
  const done = (body) => {
    const id = h.post(body);
    h.children.at(-1).emit("close", 0);
    return h.status(id);
  };
  // the mocked renderer's file is not a real video: the correction says so and changes nothing, and the export is still done
  const mp4 = done({ project: { name: "R6d" } });
  assert.equal(mp4.status, "done");
  assert.match(mp4.output, /\.mp4$/);
  assert.match(mp4.audio, /^Audio start not corrected: not an MP4 file/, `got "${mp4.audio}"`);
  assert.equal(fs.readFileSync(path.join(h.dir, mp4.output), "utf8"), "rendered", "published exactly as rendered");
  for (const format of ["still", "png-seq", "prores"]) assert.equal(done({ project: { name: `R6d-${format}` }, format }).audio, undefined, `${format}: no audio note`);
  const failed = h.post({ project: { name: "R6d-failed" } });
  h.children.at(-1).emit("close", 1);
  assert.equal(h.status(failed).audio, undefined, "a failed export is not looked at either");
});

// ALDS Phase 3A: found by exporting a project whose sound file was gone: the render failed part-way with
// "Error while downloading http://localhost:3000/public/…: 404" in a tooltip. It is now refused by name, first.
test("R6e: an export whose sound, video or image file is not in public/ is refused by name before anything renders", async t => {
  const h = await exportHarness(t);
  const clip = (cardId, file) => ({ id: `${cardId}-${file}`, cardId, start: 0, duration: 30, props: { file } });
  const project = { name: "R6e", tracks: [
    { id: "t1", name: "Voice", clips: [clip("audio-clip", "sfx/gone.wav"), clip("audio-clip", "asset.txt"), clip("audio-clip", "")] },
    { id: "t2", name: "Footage", clips: [clip("video-clip", "../outside.mp4"), clip("image-clip", "sfx/gone.wav"), clip("alds-end-lockup", "not-a-media-card.png")] },
    { id: "t3", name: "Muted", hidden: true, clips: [clip("audio-clip", "hidden/gone.wav")] },
  ] };
  const res = h.send({ project });
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /2 files that are not in workbench\/public/);
  assert.match(res.body.error, /• sfx\/gone\.wav \(sound, track "Voice"\)/, "each file once, with its kind and track");
  assert.match(res.body.error, /• \.\.\/outside\.mp4 \(video, track "Footage"\): not a path inside/);
  assert.doesNotMatch(res.body.error, /asset\.txt|not-a-media-card|hidden\/gone/, "present files, other cards and hidden tracks are not reported");
  assert.equal(h.children.length, 0, "no renderer was started");
  assert.deepEqual(readSlots(h.slots), [], "no render slot is held");
  assert.equal(fs.readdirSync(h.dir).includes("exports"), false, "nothing was written");
  // with the file back in place the same project exports
  fs.mkdirSync(path.join(h.dir, "public/sfx"));
  fs.writeFileSync(path.join(h.dir, "public/sfx/gone.wav"), "RIFF");
  project.tracks[1].clips.shift();
  h.post({ project });
  assert.equal(h.children.length, 1);
  const { describeMissingMedia, missingMediaFiles } = (await exportHelpers())["./scripts/project-check.mjs"];
  for (const junk of [null, 7, "x", {}, { tracks: "no" }, { tracks: [null, 5, { clips: [null, { cardId: "audio-clip" }, { cardId: "audio-clip", props: { file: 9 } }] }] }])
    assert.deepEqual(missingMediaFiles(junk, h.dir), [], `any JSON is tolerated: ${JSON.stringify(junk)}`);
  const many = Array.from({ length: 9 }, (_, i) => ({ file: `a${i}.wav`, kind: "sound", track: "T", problem: "missing" }));
  assert.match(describeMissingMedia(many), /… and 3 more/);
});

// —— ALDS Phase 3A.1: an export's files (scripts/render-output.mjs; alds/scripts tests in test-render-output.mjs) ——
// An export used to render straight to its final name in exports/, with its settings file beside it. It now
// works in a folder of its own and the final name appears only when the export is complete.
const exportsOf = h => (fs.existsSync(path.join(h.dir, "exports")) ? fs.readdirSync(path.join(h.dir, "exports")).sort() : []);

test("Export output: the renderer works in the export's own folder, and the final name appears only when the export is done", async t => {
  const h = await exportHarness(t);
  const id = h.post({ project: { name: "Staged" } });
  const child = h.children[0];
  const output = h.status(id).output;
  assert.match(output, /^exports\/Staged-[\d-]+\.mp4$/, "the job reports its final name, as before");
  assert.equal(child.args[4], `${output}-rendering/out.mp4`, "the renderer is given a path inside the export's own folder, relative as before");
  assert.equal(child.args[5], `--props=${path.join(h.dir, `${output}-rendering`, "props.json")}`, "where its settings file is too");
  assert.deepEqual(exportsOf(h), [`${path.basename(output)}-rendering`], "while it renders, nothing has the final name");
  assert.equal(h.status(id).status, "running");
  child.emit("close", 0);
  assert.equal(h.status(id).status, "done");
  assert.deepEqual(exportsOf(h), [path.basename(output)], "the finished file, and neither settings file nor working folder");
  assert.equal(fs.readFileSync(path.join(h.dir, output), "utf8"), "rendered");
});

test("Export output: a failed export, and one whose renderer wrote nothing, leave no file under the final name", async t => {
  const h = await exportHarness(t);
  const failed = h.post({ project: { name: "Failed" } });
  assert.equal(fs.readFileSync(h.children[0].target, "utf8"), "rendered", "the renderer had written part of its output");
  h.children[0].emit("close", 1);
  assert.equal(h.status(failed).status, "error");
  assert.deepEqual(exportsOf(h), [], "the partly written file is gone with the export's folder");

  h.ctl.writes = false;
  const empty = h.post({ project: { name: "Empty" } });
  h.children[1].emit("close", 0);
  const job = h.status(empty);
  assert.equal(job.status, "error", "a renderer that reports success without an output is not a finished export");
  assert.match(job.lastLine, /was not written: the render left no output/);
  assert.equal(job.audio, undefined);
  assert.deepEqual(exportsOf(h), []);
  assert.deepEqual(slotFiles(h.slots), []);
});

test("Export output: a PNG sequence is rendered into a folder without a dot in its path and published as a folder", async t => {
  const h = await exportHarness(t, { spawnSync: () => ({ status: 1, stdout: "", stderr: "" }) });
  const id = h.post({ project: { name: "Seq v1.2" }, format: "png-seq" });
  const output = h.status(id).output;
  assert.equal(h.children[0].args[4], `${output}-rendering/frames`);
  assert.doesNotMatch(h.children[0].args[4], /\./, "Remotion's CLI refuses a sequence folder whose path has a dot");
  h.children[0].emit("close", 0);
  assert.equal(h.status(id).status, "done");
  assert.deepEqual(exportsOf(h), [path.basename(output)]);
  assert.deepEqual(fs.readdirSync(path.join(h.dir, output)), ["element-00.png"]);
});

test("Export output: the audio start is corrected before the MP4 is published, so the file under the final name is the corrected one", async t => {
  const { mp4 } = await import(pathToFileURL(path.join(wb, "scripts/test-util-mp4.mjs")).href);
  const audioSync = (await exportHelpers())["./scripts/audio-sync.mjs"];
  const h = await exportHarness(t);
  h.ctl.bytes = mp4.file({ tracks: [mp4.video, mp4.aac], movieDuration: 5056 }); // the header layout of a real export
  const id = h.post({ project: { name: "Sound" } });
  h.children[0].emit("close", 0);
  const job = h.status(id);
  assert.equal(job.status, "done");
  assert.match(job.audio, /^Audio start aligned/);
  const sound = audioSync.readMp4Timing(path.join(h.dir, job.output)).tracks.find(track => track.handler === "soun");
  assert.deepEqual(sound.edits.map(e => [e.segmentDuration, e.mediaTime]), [[5013, 2048]]);
});

test("Export output: an export whose output is being written by another process is refused, and nothing of the other job is touched", async t => {
  const h = await exportHarness(t);
  // another Workbench of this checkout started the same export in the same second: its folder holds the output name
  const RealDate = Date;
  const frozen = new RealDate("2026-03-04T05:06:07Z");
  t.mock.method(globalThis, "Date", class extends RealDate { constructor(...a) { super(...(a.length ? a : [frozen])); } static now() { return frozen.getTime(); } });
  const folder = path.join(h.dir, "exports", "Twice-2026-03-04-05-06-07.mp4-rendering");
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "owner.json"), JSON.stringify({ pid: process.ppid, host: os.hostname(), started: frozen.toISOString(), label: 'Workbench export "Twice"', token: "theirs" }));
  fs.writeFileSync(path.join(folder, "out.mp4"), "their render so far");
  const res = h.send({ project: { name: "Twice" } });
  assert.equal(res.statusCode, 409);
  assert.match(res.body.error, /^Another render is writing .*Twice-2026-03-04-05-06-07\.mp4: Workbench export "Twice" \(process \d+/);
  assert.equal(h.children.length, 0, "no renderer started");
  assert.equal(fs.readFileSync(path.join(folder, "out.mp4"), "utf8"), "their render so far");
  assert.deepEqual(slotFiles(h.slots), [], "the refused export released its render slot");
  assert.equal(fs.existsSync(path.join(h.dir, ".render-tmp")), false, "no public/ copy made");
});

// —— ALDS Phase 2C: WebGL render policy (scripts/render-slots.mjs) ——
// WebGL cards render in one browser tab (two only with ALDS_WEBGL_CONCURRENCY=2), and no tracked render
// (Workbench export, verify-presets, render-commercials) overlaps a WebGL render. DOM renders are unchanged.
test("WebGL policy: ALDS_WEBGL_CONCURRENCY allows 1 or 2 browser tabs and nothing else", async () => {
  const { webglConcurrency } = await loadSlots();
  for (const env of [{}, { ALDS_WEBGL_CONCURRENCY: "" }, { ALDS_WEBGL_CONCURRENCY: "1" }, { REMOTION_CONCURRENCY: "4" }]) {
    assert.deepEqual(webglConcurrency(env), { concurrency: 1 }, JSON.stringify(env));
  }
  assert.deepEqual(webglConcurrency({ ALDS_WEBGL_CONCURRENCY: " 2 " }), { concurrency: 2 });
  for (const v of ["3", "16"]) {
    const r = webglConcurrency({ ALDS_WEBGL_CONCURRENCY: v });
    assert.equal(r.concurrency, 2, v);
    assert.match(r.warning, new RegExp(`ALDS_WEBGL_CONCURRENCY=${v} is above the WebGL limit of 2 browser tabs; using 2`));
  }
  for (const v of ["0", "abc", "1.5", "-2", "2x", "50%"]) {
    const r = webglConcurrency({ ALDS_WEBGL_CONCURRENCY: v });
    assert.equal(r.concurrency, 1, v);
    assert.match(r.warning, /^ignoring ALDS_WEBGL_CONCURRENCY=".*" \(expected 1 or 2\)/);
  }
});

test("WebGL policy: projectUsesWebgl finds a WebGL clip on any track; WEBGL_CARD_IDS matches the presets", async () => {
  const { projectUsesWebgl, WEBGL_CARD_IDS } = await loadSlots();
  assert.equal(projectUsesWebgl(GL_PROJECT), true);
  assert.equal(projectUsesWebgl(DOM_PROJECT), false);
  assert.equal(projectUsesWebgl({ tracks: [{ clips: [{ cardId: "x-alds-webgl-probe" }] }] }), true, "the hidden WebGL experiment card");
  for (const junk of [null, undefined, {}, { tracks: "x" }, { tracks: [null, { clips: {} }, { clips: [null] }] }]) {
    assert.equal(projectUsesWebgl(junk), false, JSON.stringify(junk));
  }
  // drift guard: every preset flagged `webgl: true` is listed, and every listed id exists
  const presets = path.join(repoRoot, "alds/src/presets");
  const flagged = [];
  for (const f of fs.readdirSync(presets).filter(f => f.endsWith(".tsx"))) {
    const src = fs.readFileSync(path.join(presets, f), "utf8");
    if (/webgl: true/.test(src)) for (const m of src.matchAll(/^\s*id: "(alds-[\w-]+)"/gm)) flagged.push(m[1]);
  }
  const probe = /WEBGL_PROBE_ID = "([\w-]+)"/.exec(fs.readFileSync(path.join(repoRoot, "alds/experiments/webgl-feasibility/card.tsx"), "utf8"))[1];
  assert.ok(flagged.includes("alds-pack-label-wrap"), "the label-wrap preset is flagged webgl: true");
  assert.deepEqual([...WEBGL_CARD_IDS].sort(), [...flagged, probe].sort());
});

test("WebGL policy: a WebGL slot excludes every render, DOM renders share, release removes the file", async t => {
  const { acquireRenderSlot } = await loadSlots();
  const dir = slotRegistry(t);

  const dom1 = acquireRenderSlot({ webgl: false, label: "dom one" });
  const dom2 = acquireRenderSlot({ webgl: false, label: "dom two" });
  assert.ok(dom1.ok && dom2.ok, "DOM renders run side by side as before");
  assert.equal(slotFiles(dir).length, 2);
  const gl = acquireRenderSlot({ webgl: true, label: "gl" });
  assert.equal(gl.ok, false, "a WebGL render waits for every render");
  assert.deepEqual(gl.holders.map(h => h.label).sort(), ["dom one", "dom two"]);
  assert.match(gl.message, /^Another render is running: dom (one|two) \(process \d+, started \d\d:\d\d\); dom (one|two) /);
  assert.match(gl.message, /this project contains a WebGL card, and WebGL renders run alone/);
  assert.ok(gl.message.includes(`If no render is actually running, delete ${path.join(dir, String(process.pid))}-`), `names the slot files by full path: ${gl.message}`);
  dom1.release();
  dom1.release(); // idempotent
  dom2.release();
  assert.deepEqual(slotFiles(dir), []);

  const gl2 = acquireRenderSlot({ webgl: true, label: "gl" });
  assert.ok(gl2.ok);
  const [entry] = readSlots(dir);
  assert.deepEqual(Object.keys(entry).sort(), ["host", "label", "pid", "started", "webgl"]);
  assert.deepEqual([entry.pid, entry.label, entry.webgl, entry.host], [process.pid, "gl", true, os.hostname()]);
  for (const webgl of [false, true]) {
    const r = acquireRenderSlot({ webgl, label: "late" });
    assert.equal(r.ok, false, `${webgl ? "WebGL" : "DOM"} render refused while a WebGL render runs`);
    assert.deepEqual(r.holders.map(h => h.label), ["gl"]);
    if (!webgl) assert.match(r.message, /^Another render is running: gl \(WebGL, process \d+, started \d\d:\d\d\)\. This render cannot start now: nothing else renders while a WebGL render runs/);
  }
  gl2.release();
  assert.deepEqual(fs.readdirSync(dir), [], "no slot file and no lock left behind");
});

test("WebGL policy: entries of ended processes are pruned, live ones respected, a stale lock recovered", async t => {
  const { spawnSync } = await import("node:child_process");
  const { acquireRenderSlot } = await loadSlots();
  const dir = slotRegistry(t);

  const deadPid = spawnSync(process.execPath, ["-e", ""]).pid;
  writeSlot(dir, { pid: deadPid, label: "killed export", webgl: true });
  writeSlot(dir, { pid: process.pid, label: "released but not deleted", webgl: true }); // ours, no longer held
  writeSlot(dir, { label: "older than 6 hours", webgl: true, started: new Date(Date.now() - 7 * 3600e3).toISOString() });
  fs.writeFileSync(path.join(dir, "torn.json"), "{\"pid\":");
  const r = acquireRenderSlot({ webgl: true, label: "next" });
  assert.ok(r.ok, r.message);
  assert.deepEqual(readSlots(dir).map(s => s.label), ["next"], "stale entries removed");
  r.release();

  // another live process (our parent) renders WebGL: refused, naming it
  const other = writeSlot(dir, { label: "render-commercials ALDS-gl-ad", webgl: true });
  const blocked = acquireRenderSlot({ webgl: false, label: "dom" });
  assert.equal(blocked.ok, false);
  assert.match(blocked.message, new RegExp(`render-commercials ALDS-gl-ad \\(WebGL, process ${process.ppid}, started`));
  fs.rmSync(other);

  // a lock left by a process that died inside the registry's critical section
  const lock = path.join(dir, ".lock");
  fs.mkdirSync(lock);
  const old = new Date(Date.now() - 60_000);
  fs.utimesSync(lock, old, old);
  const after = acquireRenderSlot({ webgl: true, label: "after crash" });
  assert.ok(after.ok, "stale lock recovered");
  after.release();
  assert.deepEqual(fs.readdirSync(dir), [], "lock and its moved-aside copy are gone");
});

test("WebGL policy: CLI renders wait with one line, continue when the slot frees, give up clearly", async t => {
  const { spawn } = await import("node:child_process");
  const { waitForRenderSlot } = await loadSlots();
  const dir = slotRegistry(t);

  // another process finishes its WebGL render 300 ms from now
  const holder = writeSlot(dir, { label: 'Workbench export "Bottle"', webgl: true });
  const finisher = spawn(process.execPath, ["-e", `setTimeout(() => require("fs").rmSync(${JSON.stringify(holder)}, { force: true }), 300)`], { stdio: "ignore" });
  await new Promise((resolve, reject) => finisher.once("spawn", resolve).once("error", reject));
  const lines = [];
  const started = Date.now();
  const slot = waitForRenderSlot({ webgl: false, label: "verify-presets alds-end-lockup" }, { timeoutMs: 20_000, pollMs: 25, log: l => lines.push(l) });
  assert.ok(slot.ok, slot.message);
  assert.ok(Date.now() - started >= 250, "it waited for the other render");
  assert.equal(lines.length, 1, lines.join("\n"));
  assert.match(lines[0], /^waiting for Workbench export "Bottle" \(WebGL, process \d+, started \d\d:\d\d\) to finish before verify-presets alds-end-lockup starts \(nothing else renders while a WebGL render runs/);
  slot.release();

  writeSlot(dir, { label: "render-commercials ALDS-tote" }); // a DOM render that does not end
  const gaveUp = waitForRenderSlot({ webgl: true, label: "verify-presets alds-pack-label-wrap" }, { timeoutMs: 120, pollMs: 20, log: l => lines.push(l) });
  assert.equal(gaveUp.ok, false);
  assert.equal(gaveUp.release, undefined, "a wait that gave up holds no slot");
  assert.match(gaveUp.message, /^Gave up after waiting 1 s\. Another render is running: render-commercials ALDS-tote/);
  assert.equal(lines.length, 2, "one line per wait");

  // the default time limit comes from ALDS_RENDER_SLOT_WAIT_SECONDS
  withEnv(t, "ALDS_RENDER_SLOT_WAIT_SECONDS", "0.1");
  const t0 = Date.now();
  const quick = waitForRenderSlot({ webgl: true, label: "verify-presets alds-pack-label-wrap" }, { pollMs: 20, log: () => {} });
  assert.equal(quick.ok, false);
  assert.ok(Date.now() - t0 < 5_000, "gave up after about 0.1 s, not 30 min");
});

test("WebGL policy: the Workbench export renders a WebGL project in one tab and leaves DOM arguments unchanged", async t => {
  const h = await exportHarness(t);
  const warn = t.mock.method(console, "warn", () => {});
  const flags = child => child.args.slice(7); // after cli, cmd, entry, composition, output, --props, --public-dir

  h.post({ project: DOM_PROJECT });
  assert.deepEqual(h.children[0].args.slice(1, 4), ["render", "src/remotion/index.ts", "Main"]);
  assert.deepEqual(flags(h.children[0]), ["--codec=h264"], "DOM project: exactly the former arguments");
  assert.deepEqual(readSlots(h.slots).map(s => [s.label, s.webgl]), [['Workbench export "Spotlight"', false]]);
  h.children[0].emit("close", 0);
  assert.deepEqual(slotFiles(h.slots), [], "slot released when the render ends");

  h.post({ project: GL_PROJECT });
  assert.deepEqual(flags(h.children[1]), ["--codec=h264", "--concurrency=1"]);
  assert.deepEqual(readSlots(h.slots).map(s => [s.label, s.webgl]), [['Workbench export "Label wrap"', true]]);
  h.children[1].emit("close", 0);

  const prev = process.env.ALDS_WEBGL_CONCURRENCY;
  t.after(() => (prev === undefined ? delete process.env.ALDS_WEBGL_CONCURRENCY : (process.env.ALDS_WEBGL_CONCURRENCY = prev)));
  process.env.ALDS_WEBGL_CONCURRENCY = "2";
  h.post({ project: GL_PROJECT, scale: 0.5, format: "png-seq" });
  assert.deepEqual(flags(h.children[2]), ["--sequence", "--image-format=png", "--scale=0.5", "--concurrency=2"], "explicit opt-in to two tabs");
  h.children[2].emit("close", 1);
  process.env.ALDS_WEBGL_CONCURRENCY = "8";
  h.post({ project: GL_PROJECT });
  assert.deepEqual(flags(h.children[3]), ["--codec=h264", "--concurrency=2"], "never more than two");
  assert.match(String(warn.mock.calls.at(-1)?.arguments[0]), /ALDS_WEBGL_CONCURRENCY=8 is above the WebGL limit of 2/);
  h.children[3].emit("close", 0);
  h.post({ project: GL_PROJECT, format: "still", frame: 3 });
  assert.deepEqual(flags(h.children[4]), ["--frame=3", "--image-format=png"], "a still opens one tab anyway");
  h.children[4].emit("close", 0);
  assert.deepEqual(slotFiles(h.slots), []);
});

test("WebGL policy: the Workbench answers 409 in English while another process renders against the policy", async t => {
  const h = await exportHarness(t);
  const other = writeSlot(h.slots, { label: "verify-presets alds-pack-label-wrap", webgl: true });
  const refused = h.send({ project: DOM_PROJECT });
  assert.equal(refused.statusCode, 409);
  assert.match(refused.body.error, /^Another render is running: verify-presets alds-pack-label-wrap \(WebGL, process \d+, started \d\d:\d\d\)\. This render cannot start now: nothing else renders while a WebGL render runs, to keep memory use in check\. Start it again when that render has finished\./);
  assert.equal(h.children.length, 0, "no renderer started");
  assert.equal(fs.existsSync(path.join(h.dir, "exports")), false, "no props file written");
  assert.equal(fs.existsSync(path.join(h.dir, ".render-tmp")), false, "no public/ copy made");

  // the other process renders DOM: a DOM export may run beside it, a WebGL export may not
  fs.rmSync(other);
  writeSlot(h.slots, { label: "render-commercials ALDS-tote", webgl: false });
  const gl = h.send({ project: GL_PROJECT });
  assert.equal(gl.statusCode, 409);
  assert.match(gl.body.error, /^Another render is running: render-commercials ALDS-tote \(process \d+, .*this project contains a WebGL card, and WebGL renders run alone/);
  h.post({ project: DOM_PROJECT });
  assert.equal(h.children.length, 1);
  h.children[0].emit("close", 0);
  assert.deepEqual(readSlots(h.slots).map(s => s.label), ["render-commercials ALDS-tote"], "the export released only its own slot");
});

test("WebGL policy: the export slot is released on spawn errors and failures; WebGL failures are explained", async t => {
  const h = await exportHarness(t);
  const glFail = (log, project = GL_PROJECT) => {
    const id = h.post({ project });
    const child = h.children.at(-1);
    child.stderr.emit("data", Buffer.from(log.join("\n") + "\n"));
    child.emit("close", 1);
    assert.deepEqual(slotFiles(h.slots), [], "released after a failed render");
    return h.status(id);
  };

  h.post({ project: GL_PROJECT });
  h.children[0].emit("error", Object.assign(new Error("spawn node ENOENT"), { code: "ENOENT" }));
  assert.deepEqual(slotFiles(h.slots), [], "released after a spawn error");

  const unavailable = glFail(["Rendered 0/90", "An error occurred:", "Error: THREE.WebGLRenderer: Error creating WebGL context.", "    at new WebGLRenderer (three.module.js:1)"]);
  assert.equal(unavailable.status, "error");
  assert.match(unavailable.lastLine, /^ALDS: WebGL is not available to the render browser on this machine.*\(log: Error: THREE\.WebGLRenderer: Error creating WebGL context\.\)/);
  const crashed = glFail(["Rendered 31/90", "Error: Page crashed!", "    at Page._onTargetCrashed"]);
  assert.match(crashed.lastLine, /^ALDS: The render browser lost its WebGL context or crashed.*leave ALDS_WEBGL_CONCURRENCY unset/);
  // an ALDS stop message (a missing image) keeps priority over the WebGL explanation
  const stop = 'CancelledError  Error: ALDS: Label artwork "uploads/x.png" could not be loaded. Choose another image.';
  assert.equal(glFail([stop, "WebGL: CONTEXT_LOST_WEBGL: loseContext: context lost"]).lastLine, stop);
  // a DOM project keeps the former behaviour: the raw error line
  assert.equal(glFail(["Error: Page crashed!", "    at Page._onTargetCrashed"], DOM_PROJECT).lastLine, "Error: Page crashed!");
});

// —— ALDS Phase 3B.1C: a failed export still says why when a long stack follows the message ——
// React prints well over 40 stack lines after an error in a component, and the export keeps the last 40 lines of
// the log. A 3D scene that could not start its WebGL context was reported with the last stack line.
test("Export failure: the message is reported when more stack lines follow it than the log tail holds", async t => {
  const h = await exportHarness(t);
  const stack = Array.from({ length: 170 }, (_, i) => `at commitLayoutEffectOnFiber (node_modules/react-dom/cjs/react-dom-client.production.js:${9000 + i})`);
  const last = "at performWorkUntilDeadline (node_modules/scheduler/cjs/scheduler.production.js:150)";
  const fail = (log, project) => {
    const id = h.post({ project });
    const child = h.children.at(-1);
    // as a renderer writes it: a few lines at a time
    for (let i = 0; i < log.length; i += 7) child.stderr.emit("data", Buffer.from(log.slice(i, i + 7).join("\n") + "\n"));
    child.emit("close", 1);
    return h.status(id);
  };
  // the 3D card's own stop message, as Remotion prints it, with the code frame and the stack after it
  const stop = " Error  ALDS: WebGL is not available in this render browser, so Label-Wrap Pack Shot cannot draw its 3D package (THREE.WebGLRenderer: Error creating WebGL context.). Update the graphics driver, then export again.";
  const frame = ["at alds-lib/src/presets/label-wrap-scene.tsx:637", "635 │ const [glError, setGlError] = useState<string | null>(null);", "638 │   if (rendering) cancelRender(new Error(msg));"];
  const own = fail(["Rendered 240/480", "An error occurred:", stop, ...frame, ...stack, last], GL_PROJECT);
  assert.equal(own.status, "error");
  assert.equal(own.lastLine, stop.trim(), "the scene's own message, not a line of the stack");
  // a WebGL failure the card did not word itself is still explained in plain words
  const raw = fail(["Rendered 240/480", "Error: THREE.WebGLRenderer: Error creating WebGL context.", ...stack, last], GL_PROJECT);
  assert.match(raw.lastLine, /^ALDS: WebGL is not available to the render browser on this machine.*\(log: Error: THREE\.WebGLRenderer: Error creating WebGL context\.\)/);
  // a project without 3D: the error line itself
  assert.equal(fail(["Rendered 12/90", "Error: Missing image: product", ...stack, last], DOM_PROJECT).lastLine, "Error: Missing image: product");
  // a stack frame is never taken for the message, whatever its function is called
  const named = fail(["Error: Missing image: product", ...stack, "at defaultOnUncaughtError (node_modules/react-dom/cjs/react-dom-client.production.js:1)", last], DOM_PROJECT);
  assert.equal(named.lastLine, "Error: Missing image: product");
  // with several messages, the one the render ended on
  assert.equal(fail(["Error: a warning a card printed early", ...stack, "Error: Missing image: product", ...stack, last], DOM_PROJECT).lastLine, "Error: Missing image: product");
});

test("WebGL policy: render-commercials reads its list from the registry, renders WebGL commercials in one tab with a slot each", async t => {
  const index = [
    'import client from "../../config/clients/kilo-labs.json";',
    "export interface Unused { id: string }",
    "const clip = (cardId: string) => ({ id: cardId, cardId, start: 0, duration: 30, props: { client: client.name } });",
    "export const ALDS_COMMERCIALS = [",
    '  { id: "dom-ad", build: () => ({ tracks: [{ clips: [clip("alds-end-lockup")] }] }) },',
    '  { id: "gl-ad", build: () => ({ tracks: [{ clips: [clip("alds-end-lockup")] }, { clips: [clip("alds-pack-label-wrap")] }] }) },',
    "];",
  ].join("\n");
  const { root } = commercialsFixture(t, index);
  const slots = slotRegistry(t);
  const renders = [];
  const spawnSync = (_cmd, args) => {
    if (args?.[1] === "render") renders.push({ composition: args[3], flags: args.slice(6), slots: readSlots(slots).map(s => [s.label, s.webgl]) });
    return { status: 0, stdout: "duration=1\n", stderr: "" };
  };
  const run = await runCommercialsScript(root, { argv: ["--scale=0.5", "--concurrency=4"], spawnSync });
  assert.equal(run.exitCode, 0, run.errors.join("\n"));
  assert.deepEqual(renders.map(r => r.composition), ["ALDS-dom-ad", "ALDS-gl-ad"], "all commercials of the registry");
  assert.deepEqual(renders[0].flags, ["--codec=h264", "--scale=0.5", "--concurrency=4"], "DOM commercial: arguments unchanged");
  assert.deepEqual(renders[1].flags, ["--codec=h264", "--scale=0.5", "--concurrency=1"], "WebGL commercial: one tab, --concurrency ignored");
  assert.deepEqual(renders.map(r => r.slots), [[["render-commercials ALDS-dom-ad", false]], [["render-commercials ALDS-gl-ad", true]]]);
  assert.match(run.warnings.join("\n"), /--concurrency is ignored for WebGL commercials \(gl-ad\); set ALDS_WEBGL_CONCURRENCY=2 for two browser tabs/);
  assert.deepEqual(slotFiles(slots), [], "no slot left behind");

  const two = await runCommercialsScript(root, { argv: ["gl-ad"], spawnSync, env: { ALDS_WEBGL_CONCURRENCY: "2" } });
  assert.equal(two.exitCode, 0);
  assert.deepEqual(renders.at(-1).flags, ["--codec=h264", "--concurrency=2"]);

  const unknown = await runCommercialsScript(root, { argv: ["nope"], spawnSync });
  assert.equal(unknown.exitCode, 1);
  assert.deepEqual(unknown.errors, ['unknown commercial "nope" (choose: dom-ad, gl-ad)']);
});

// —— Review fixes: render slots shared by every checkout on the machine, slots never leaked or misused ——
test("Render slots: one registry for the machine (temp folder or ALDS_RENDER_SLOTS_DIR); two checkouts see each other's renders", async t => {
  const { renderSlotsDir, slotWaitMs } = await loadSlots();
  const machineWide = path.join(os.tmpdir(), "alds-render-slots");
  assert.equal(renderSlotsDir({}), machineWide, "default: the system temp folder, not a checkout");
  assert.equal(renderSlotsDir({ ALDS_RENDER_SLOTS_DIR: "  " }), machineWide);
  assert.equal(renderSlotsDir({ ALDS_RENDER_SLOTS_DIR: " some/dir " }), path.resolve("some/dir"));
  assert.equal(slotWaitMs({}), 30 * 60_000);
  for (const v of ["", "0", "-5", "soon"]) assert.equal(slotWaitMs({ ALDS_RENDER_SLOT_WAIT_SECONDS: v }), 30 * 60_000, v);
  assert.equal(slotWaitMs({ ALDS_RENDER_SLOT_WAIT_SECONDS: "0.25" }), 250);

  // checkout A: its Workbench exports a WebGL project; checkout B, another folder: render-commercials
  const a = await exportHarness(t);
  a.post({ project: GL_PROJECT });
  const { root: b } = commercialsFixture(t);
  withEnv(t, "ALDS_RENDER_SLOT_WAIT_SECONDS", "0.1");
  const renders = [];
  const spawnSync = (_cmd, args) => {
    if (args?.[1] === "render") renders.push(args[3]);
    return { status: 0, stdout: "duration=1\n", stderr: "" };
  };
  // the wait gives up: a clear message and exit 1 (the harness rethrows anything else, e.g. a TypeError in an exit handler)
  const blocked = await runCommercialsScript(b, { argv: ["power-puck"], spawnSync });
  assert.equal(blocked.exitCode, 1);
  assert.equal(blocked.errors.length, 1, blocked.errors.join("\n"));
  assert.match(blocked.errors[0], /^render-commercials: Gave up after waiting 1 s\. Another render is running: Workbench export "Label wrap" \(WebGL, process \d+, started \d\d:\d\d\)\. This render cannot start now: nothing else renders while a WebGL render runs/);
  assert.deepEqual(renders, [], "nothing rendered beside the WebGL export");
  assert.deepEqual(readSlots(a.slots).map(s => s.label), ['Workbench export "Label wrap"'], "the script holds nothing; the export keeps its slot");
  a.children[0].emit("close", 0);
  const after = await runCommercialsScript(b, { argv: ["power-puck"], spawnSync });
  assert.equal(after.exitCode, 0, after.errors.join("\n"));
  assert.deepEqual(renders, ["ALDS-power-puck"]);
  assert.deepEqual(slotFiles(a.slots), []);
});

// A fixture repository for the real alds/scripts/verify-presets.mjs: one DOM and one WebGL preset.
function presetsFixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "shotcraft-vp-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, "workbench/public"), { recursive: true });
  fs.mkdirSync(path.join(root, "workbench/node_modules/@remotion/cli"), { recursive: true });
  fs.mkdirSync(path.join(root, "alds/src/presets"), { recursive: true });
  fs.writeFileSync(path.join(root, "alds/src/index.ts"), 'import { a } from "./presets/dom-card";\nimport { b } from "./presets/gl-card";\n');
  fs.writeFileSync(path.join(root, "alds/src/presets/dom-card.tsx"), 'export const a = {\n  id: "alds-dom-card",\n};\n');
  fs.writeFileSync(path.join(root, "alds/src/presets/gl-card.tsx"), 'export const b = {\n  id: "alds-gl-card",\n  alds: { webgl: true },\n};\n');
  return root;
}

// Runs the script with processes (spawnSync) and the headless browser (@remotion/renderer) mocked.
async function runVerifyPresets(root, { argv = [], spawnSync = () => ({ status: 0, stdout: "", stderr: "" }), onOpenBrowser = () => {}, fsOverrides = {} } = {}) {
  const scriptFile = path.join(root, "alds/scripts/verify-presets.mjs");
  const source = fs.readFileSync(path.join(repoRoot, "alds/scripts/verify-presets.mjs"), "utf8")
    .replace(/^#![^\n]*\n/, "")
    .replaceAll("import.meta.url", JSON.stringify(pathToFileURL(scriptFile).href));
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const browser = {
    newPage: async () => ({ goto: async () => {}, evaluate: async () => ({ webgl: "Test GL", ua: "HeadlessChrome/1.0" }) }),
    close: async () => {},
  };
  const replaceFile = await import(pathToFileURL(path.join(wb, "scripts/replace-file.mjs")).href);
  const wbModules = {
    "remotion/package.json": { version: "0.0.0-test" },
    "@remotion/renderer": { openBrowser: async () => { onOpenBrowser(); return browser; } },
  };
  const scriptMocks = {
    "node:child_process": { spawnSync: leavesOutput(spawnSync) },
    "node:module": { createRequire: () => spec => (Object.hasOwn(wbModules, spec) ? wbModules[spec] : assert.fail(`unexpected require ${spec}`)) },
    "node:fs": { ...fs, ...fsOverrides },
    "../../workbench/scripts/render-public.mjs": await loadRenderPublic(),
    "../../workbench/scripts/render-slots.mjs": await loadSlots(),
    // ALDS Phase 3A: the real audio-start correction (the mocked renders write no file, so it changes nothing)
    "../../workbench/scripts/audio-sync.mjs": (await exportHelpers())["./scripts/audio-sync.mjs"],
    // ALDS Phase 3A.1: the real working-folder helper
    "../../workbench/scripts/render-output.mjs": await realOutputHelper(),
    // and the real one-step file replacement, writing through this run's file system (fsOverrides: a failing disk)
    "../../workbench/scripts/replace-file.mjs": { ...replaceFile, writeFileAtomic: (file, data) => replaceFile.writeFileAtomic(file, data, { writeFile: fsOverrides.writeFileSync ?? fs.writeFileSync }) },
  };
  class Exit extends Error { constructor(c) { super(); this.code = c; } }
  const out = { exitCode: undefined, logs: [], errors: [] };
  const onExit = [];
  try {
    await new AsyncFunction("require", "module", "exports", "process", "console", code)(
      id => Object.hasOwn(scriptMocks, id) ? scriptMocks[id] : require(id), { exports: {} }, {},
      { argv: ["node", "verify-presets.mjs", ...argv], execPath: process.execPath, env: {}, platform: process.platform, arch: process.arch, version: process.version,
        stdout: { write: s => out.logs.push(String(s)) },
        on: (ev, fn) => { if (ev === "exit") onExit.push(fn); },
        exit: c => { for (const fn of onExit) fn(c); throw new Exit(c); } },
      { log: (...a) => out.logs.push(a.join(" ")), error: (...a) => out.errors.push(a.join(" ")), warn: (...a) => out.errors.push(a.join(" ")) },
    );
  } catch (e) { if (!(e instanceof Exit)) throw e; out.exitCode = e.code; }
  return out;
}

test("Render slots: verify-presets checks the machine's WebGL inside a DOM slot, then takes one slot per preset", async t => {
  const dir = slotRegistry(t);
  const root = presetsFixture(t);
  const seen = { renders: [] };
  const run = await runVerifyPresets(root, {
    argv: ["--no-write"],
    onOpenBrowser: () => (seen.browser = readSlots(dir).map(s => [s.label, s.webgl])),
    spawnSync: (_cmd, args) => {
      if (args?.[1] !== "render") return { status: 0, stdout: "", stderr: "" };
      seen.renders.push([args[3], readSlots(dir).map(s => [s.label, s.webgl])]);
      return { status: 1, stdout: "", stderr: "Error: not rendered in this test" };
    },
  });
  assert.equal(run.exitCode, 1, "the mocked renders fail");
  assert.deepEqual(seen.browser, [["verify-presets render environment", false]], "the headless browser opens inside a DOM slot");
  assert.deepEqual(seen.renders, [
    ["alds-dom-card", [["verify-presets alds-dom-card", false]]],
    ["alds-gl-card", [["verify-presets alds-gl-card", true]]],
  ], "the environment slot is released before the first render");
  assert.deepEqual(slotFiles(dir), [], "no slot left behind");
});

test("Render slots: verify-presets waits for a WebGL render before opening its browser; a wait that gives up stops with the reason", async t => {
  const dir = slotRegistry(t);
  const root = presetsFixture(t);
  withEnv(t, "ALDS_RENDER_SLOT_WAIT_SECONDS", "0.1");
  let opened = 0;
  const gl = writeSlot(dir, { label: "render-commercials ALDS-gl-ad", webgl: true });
  const blocked = await runVerifyPresets(root, { argv: ["--no-write"], onOpenBrowser: () => opened++ });
  assert.equal(blocked.exitCode, 1);
  assert.equal(opened, 0, "no browser is opened beside a WebGL render");
  assert.match(blocked.errors.join("\n"), /^verify-presets: Gave up after waiting 1 s\. Another render is running: render-commercials ALDS-gl-ad \(WebGL, process \d+/);
  fs.rmSync(gl);

  // a DOM render runs elsewhere: the machine check may run beside it, the WebGL preset waits and gives up
  // (the harness rethrows anything but process.exit, so a TypeError in the exit handler would fail here)
  writeSlot(dir, { label: "render-commercials ALDS-tote" });
  const renders = [];
  const glRun = await runVerifyPresets(root, {
    argv: ["--only", "alds-gl-card", "--no-write"],
    onOpenBrowser: () => opened++,
    spawnSync: (_cmd, args) => {
      if (args?.[1] === "render") renders.push(args[3]);
      return { status: 0, stdout: "", stderr: "" };
    },
  });
  assert.equal(glRun.exitCode, 1);
  assert.equal(opened, 1, "the machine check ran beside the DOM render");
  assert.deepEqual(renders, [], "the WebGL preset did not render");
  assert.equal(glRun.errors.length, 1, glRun.errors.join("\n"));
  assert.match(glRun.errors[0], /^verify-presets: Gave up after waiting 1 s\. Another render is running: render-commercials ALDS-tote \(process \d+.*this project contains a WebGL card/);
  assert.deepEqual(readSlots(dir).map(s => s.label), ["render-commercials ALDS-tote"], "the run holds no slot after giving up");
});

test("Render slots: a non-string project name is used as text; a failure before the renderer starts releases the slot", async t => {
  const h = await exportHarness(t);
  h.post({ project: { ...DOM_PROJECT, name: 42 } });
  assert.deepEqual(readSlots(h.slots).map(s => s.label), ['Workbench export "42"']);
  assert.match(h.children[0].args[4], /^exports\/42-\d{4}-/);
  h.children[0].emit("close", 0);
  h.post({ project: { ...DOM_PROJECT, name: { en: "Tote" } } });
  assert.match(h.children[1].args[4], /^exports\/_object_Object_-\d{4}-/);
  h.children[1].emit("close", 0);
  assert.deepEqual(slotFiles(h.slots), []);

  // spawn can also throw synchronously (e.g. EAGAIN when the system runs out of processes)
  h.ctl.spawnError = Object.assign(new Error("spawn EAGAIN"), { code: "EAGAIN" });
  const failed = h.send({ project: GL_PROJECT });
  assert.equal(failed.statusCode, 500);
  assert.equal(failed.body.error, "Could not start the export: spawn EAGAIN");
  assert.deepEqual(slotFiles(h.slots), [], "the slot is released");
  assert.deepEqual(fs.readdirSync(path.join(h.dir, "exports")).filter(f => f.startsWith(".props-")), [], "no render settings left");
  assert.deepEqual(fs.readdirSync(path.join(h.dir, ".render-tmp")), [], "no public/ copy left");
  h.ctl.spawnError = null;
  h.post({ project: GL_PROJECT }); // accepted: no job was left "running"
  h.children.at(-1).emit("close", 0);
  assert.deepEqual(slotFiles(h.slots), []);
});

test("WebGL policy: Chrome's software-WebGL notice is not reported as missing WebGL", async () => {
  const { explainWebglFailure } = await loadSlots();
  const notice = "[1203/101500.123:ERROR:gpu_init.cc(1)] Automatic fallback to software WebGL has been deprecated. Please use the --enable-unsafe-swiftshader flag to opt in to lower security guarantees for trusted content.";
  assert.equal(explainWebglFailure([notice]), null);
  assert.equal(explainWebglFailure([notice, "Error: ALDS: the image could not be loaded"]), null, "an unrelated failure is not blamed on WebGL");
  assert.match(explainWebglFailure([notice, "Error: Page crashed!"]), /^ALDS: The render browser lost its WebGL context or crashed/);
  for (const line of [
    "Error: THREE.WebGLRenderer: Error creating WebGL context.",
    "Requested GL implementation (gl=none,angle=none) not found in allowed implementations: [(gl=egl-angle,angle=d3d11)].",
    "WebGL is not supported",
    "THREE.WebGLRenderer: A WebGL context could not be created. Reason: WebGL is currently disabled.",
  ])
    assert.match(explainWebglFailure([notice, line]), /^ALDS: WebGL is not available to the render browser on this machine/, line);
});

// —— ALDS Phase 3A.1: the batch render scripts keep each output until its replacement is complete ——
// (scripts/render-output.mjs; render-project.mjs is tested with real processes in test-render-output.mjs)
const listing = dir => (fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []);
const isIndexStep = args => String(args?.[0] ?? "").endsWith("gen-index.mjs");

test("Render outputs: render-commercials renders each commercial in its own working folder; a failed one keeps its earlier MP4 and sheet", async t => {
  const { mp4 } = await import(pathToFileURL(path.join(wb, "scripts/test-util-mp4.mjs")).href);
  const audioSync = (await exportHelpers())["./scripts/audio-sync.mjs"];
  slotRegistry(t);
  const { root } = commercialsFixture(t);
  const out = path.join(root, "alds/out/commercials");
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "tote.mp4"), "previous tote");
  fs.writeFileSync(path.join(out, "tote-sheet.jpg"), "previous tote sheet");
  fs.writeFileSync(path.join(out, "power-puck.mp4"), "previous puck");
  const renders = [];
  const run = await runCommercialsScript(root, { argv: ["tote", "power-puck"], spawnSync: (cmd, args) => {
    if (args?.[1] === "render") {
      renders.push([args[3], args[4]]);
      if (args[3] === "ALDS-tote") {
        fs.writeFileSync(args[4], "partial"); // the encoder had begun its file when the render failed
        return { status: 1, stdout: "", stderr: "Error: tote did not render" };
      }
      fs.writeFileSync(args[4], mp4.file({ tracks: [mp4.video, mp4.aac], movieDuration: 5056 }));
      return { status: 0, stdout: "", stderr: "" };
    }
    if (cmd === "ffmpeg") fs.writeFileSync(args.at(-1), `sheet of ${path.basename(path.dirname(args[args.indexOf("-i") + 1]))}`);
    return { status: 0, stdout: "duration=1\n", stderr: "" };
  } });
  assert.equal(run.exitCode, 1, "one commercial failed");
  assert.deepEqual(renders, [
    ["ALDS-tote", path.join(out, "tote.mp4-rendering", "out.mp4")],
    ["ALDS-power-puck", path.join(out, "power-puck.mp4-rendering", "out.mp4")],
  ], "each renderer is given a path inside the working folder of its own output");
  assert.equal(fs.readFileSync(path.join(out, "tote.mp4"), "utf8"), "previous tote", "the failed render did not touch the earlier MP4");
  assert.equal(fs.readFileSync(path.join(out, "tote-sheet.jpg"), "utf8"), "previous tote sheet");
  const sound = audioSync.readMp4Timing(path.join(out, "power-puck.mp4")).tracks.find(track => track.handler === "soun");
  assert.deepEqual(sound.edits.map(e => [e.segmentDuration, e.mediaTime]), [[5013, 2048]], "the published MP4 is the new one, with its audio start corrected");
  assert.equal(fs.readFileSync(path.join(out, "power-puck-sheet.jpg"), "utf8"), "sheet of power-puck.mp4-rendering", "the sheet was made from the job's own copy");
  assert.deepEqual(listing(out), ["power-puck-sheet.jpg", "power-puck.mp4", "tote-sheet.jpg", "tote.mp4"], "no working folder or partial file is left");
});

test("Render outputs: render-commercials skips a commercial another process is rendering, says which, and renders the rest", async t => {
  slotRegistry(t);
  const { root } = commercialsFixture(t);
  const out = path.join(root, "alds/out/commercials");
  const theirs = heldElsewhere(path.join(out, "tote.mp4"), "render-commercials ALDS-tote");
  const rendered = [];
  const run = await runCommercialsScript(root, { argv: ["tote", "power-puck"], spawnSync: (_cmd, args) => {
    if (args?.[1] === "render") rendered.push(args[3]);
    return { status: 0, stdout: "duration=1\n", stderr: "" };
  } });
  assert.equal(run.exitCode, 1);
  assert.deepEqual(rendered, ["ALDS-power-puck"]);
  assert.match(run.errors.join("\n"), /^render-commercials: Another render is writing .*tote\.mp4: render-commercials ALDS-tote \(process \d+/m);
  assert.equal(fs.readFileSync(path.join(theirs, "out.mp4"), "utf8"), "their render so far", "the other job's working folder is untouched");
  assert.deepEqual(listing(out), ["power-puck.mp4", "tote.mp4-rendering"]);
});

test("Render outputs: render-commercials stops with the reason when the card index cannot be built, and counts a render without output as failed", async t => {
  slotRegistry(t);
  const { root } = commercialsFixture(t);
  const out = path.join(root, "alds/out/commercials");
  const calls = [];
  const broken = await runCommercialsScript(root, { argv: ["tote"], spawnSync: (cmd, args) => {
    calls.push(args?.[1] === "render" ? "render" : isIndexStep(args) ? "index" : cmd);
    return isIndexStep(args) ? { status: 1, stdout: "", stderr: "Error: ENOSPC: no space left on device, write\n    at stack" } : { status: 0, stdout: "duration=1\n", stderr: "" };
  } });
  assert.equal(broken.exitCode, 1);
  assert.deepEqual(calls, ["index"], "nothing renders from a stale card index");
  assert.match(broken.errors.join("\n"), /^render-commercials: the card index could not be built \(workbench\/scripts\/gen-index\.mjs\), so nothing was rendered\.\nError: ENOSPC/);
  assert.deepEqual(listing(path.join(root, "workbench/.render-tmp")), [], "no public/ copy was made");

  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "tote.mp4"), "previous tote");
  const empty = await runCommercialsScript(root, { argv: ["tote"], spawnSync: (_cmd, args) =>
    ({ status: 0, stdout: "duration=1\n", stderr: "", noOutput: args?.[1] === "render" }) });
  assert.equal(empty.exitCode, 1, "success without an output is not a finished commercial");
  assert.match(empty.errors.join("\n"), /tote\.mp4 was not written: the render left no output/);
  assert.deepEqual(listing(out), ["tote.mp4"]);
  assert.equal(fs.readFileSync(path.join(out, "tote.mp4"), "utf8"), "previous tote");
});

// verify-presets: ffprobe's answer for a good 1080×1920 render, and frames that are not flat
const goodProbe = JSON.stringify({ streams: [{ codec_name: "h264", width: 1080, height: 1920, r_frame_rate: "30/1", nb_frames: "90" }], format: { duration: "3.000000" } });
const verifyTools = (render, seen = []) => (cmd, args) => {
  if (args?.[1] === "render") return render(args);
  if (cmd === "ffprobe" && args.includes("json")) {
    seen.push(args.at(-1));
    return { status: 0, stdout: goodProbe, stderr: "" };
  }
  if (cmd === "ffmpeg" && args.includes("-y")) fs.writeFileSync(args.at(-1), "new sheet");
  return { status: 0, stdout: "YMIN=16\nYMAX=220\n", stderr: "" };
};

test("Render outputs: verify-presets checks each render in its own working folder and replaces the MP4 and sheet only for a finished render", async t => {
  slotRegistry(t);
  const root = presetsFixture(t);
  const out = path.join(root, "alds/out/verify");
  fs.mkdirSync(out, { recursive: true });
  for (const id of ["alds-dom-card", "alds-gl-card"]) {
    fs.writeFileSync(path.join(out, `${id}.mp4`), `previous ${id}`);
    fs.writeFileSync(path.join(out, `${id}.jpg`), `previous sheet ${id}`);
  }
  const probed = [];
  const renders = [];
  const run = await runVerifyPresets(root, { argv: ["--no-write"], spawnSync: verifyTools(args => {
    renders.push([args[3], args[4]]);
    if (args[3] === "alds-dom-card") {
      fs.writeFileSync(args[4], "partial");
      return { status: 1, stdout: "", stderr: "Error: not rendered" };
    }
    return { status: 0, stdout: "", stderr: "" };
  }, probed) });
  assert.equal(run.exitCode, 1, "one preset failed");
  assert.deepEqual(renders, [
    ["alds-dom-card", path.join(out, "alds-dom-card.mp4-rendering", "out.mp4")],
    ["alds-gl-card", path.join(out, "alds-gl-card.mp4-rendering", "out.mp4")],
  ]);
  assert.deepEqual(probed, [path.join(out, "alds-gl-card.mp4-rendering", "out.mp4")], "the checks read the job's own copy, never a file another run may be writing");
  assert.equal(fs.readFileSync(path.join(out, "alds-dom-card.mp4"), "utf8"), "previous alds-dom-card");
  assert.equal(fs.readFileSync(path.join(out, "alds-dom-card.jpg"), "utf8"), "previous sheet alds-dom-card");
  assert.equal(fs.readFileSync(path.join(out, "alds-gl-card.mp4"), "utf8"), "rendered");
  assert.equal(fs.readFileSync(path.join(out, "alds-gl-card.jpg"), "utf8"), "new sheet");
  assert.deepEqual(listing(out), ["alds-dom-card.jpg", "alds-dom-card.mp4", "alds-gl-card.jpg", "alds-gl-card.mp4"]);
  assert.match(run.logs.join(""), /• alds-gl-card … ok \(1080x1920 @30fps, 90 frames\)/);
});

test("Render outputs: verify-presets fails a preset another process is verifying, and stops when the card index cannot be built", async t => {
  slotRegistry(t);
  const root = presetsFixture(t);
  const out = path.join(root, "alds/out/verify");
  heldElsewhere(path.join(out, "alds-dom-card.mp4"), "verify-presets alds-dom-card");
  const rendered = [];
  const run = await runVerifyPresets(root, { argv: ["--no-write"], spawnSync: verifyTools(args => {
    rendered.push(args[3]);
    return { status: 0, stdout: "", stderr: "" };
  }) });
  assert.equal(run.exitCode, 1);
  assert.deepEqual(rendered, ["alds-gl-card"]);
  assert.match(run.logs.join(""), /• alds-dom-card … FAILED \(output in use\)Another render is writing .*alds-dom-card\.mp4: verify-presets alds-dom-card \(process \d+/);

  const calls = [];
  const broken = await runVerifyPresets(presetsFixture(t), { argv: ["--no-write"], spawnSync: (cmd, args) => {
    calls.push(args?.[1] === "render" ? "render" : isIndexStep(args) ? "index" : cmd);
    return isIndexStep(args) ? { status: 1, stdout: "", stderr: "Error: index broke" } : { status: 0, stdout: "", stderr: "" };
  } });
  assert.equal(broken.exitCode, 1);
  assert.deepEqual(calls, ["ffprobe", "index"], "nothing renders from a stale card index");
  assert.match(broken.errors.join("\n"), /^verify-presets: the card index could not be built \(workbench\/scripts\/gen-index\.mjs\), so nothing was rendered\.\nError: index broke/);
});

test("Render outputs: verify-presets replaces its record in one step, so a write that fails part-way leaves the previous record whole", async t => {
  slotRegistry(t);
  const root = presetsFixture(t);
  const catalog = path.join(root, "alds/catalog");
  const record = path.join(catalog, "verification.json");
  fs.mkdirSync(catalog, { recursive: true });
  const previous = JSON.stringify({ presets: { "alds-dom-card": { status: "render-verified", checkedAt: "2026-01-01T00:00:00.000Z" } } }, null, 2) + "\n";
  fs.writeFileSync(record, previous);
  const tools = verifyTools(() => ({ status: 0, stdout: "", stderr: "" }));

  // the disk fills up while the record is being written: half of it arrives, then the write fails
  const run = await runVerifyPresets(root, { spawnSync: tools, fsOverrides: { writeFileSync: (file, data, ...rest) => {
    if (!String(file).startsWith(record)) return fs.writeFileSync(file, data, ...rest);
    fs.writeFileSync(file, String(data).slice(0, String(data).length / 2));
    throw Object.assign(new Error("ENOSPC: no space left on device, write"), { code: "ENOSPC" });
  } } }).catch(crashed => ({ crashed }));
  assert.equal(fs.readFileSync(record, "utf8"), previous, "the previous record is still complete");
  assert.equal(run.crashed, undefined, "and the script reports the failure instead of crashing");
  assert.equal(run.exitCode, 1);
  assert.match(run.errors.join("\n"), /^verify-presets: alds\/catalog\/verification\.json could not be updated \(ENOSPC[^)]*\); it is unchanged\./m);
  assert.deepEqual(listing(catalog), ["verification.json"], "no half-written copy is left beside it");

  // and a normal run still writes the record
  const good = await runVerifyPresets(root, { spawnSync: tools });
  assert.equal(good.exitCode, 0);
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(record, "utf8")).presets), ["alds-dom-card", "alds-gl-card"]);
  assert.deepEqual(listing(catalog), ["verification.json"]);
});

// —— ALDS Phase 3B.0 / 3B.1A: scenes ——
// A scene instance is a reference. Until Phase 3B.1A this export refused every project that held one, because
// it would have rendered the project's own tracks alone. It now resolves the references itself
// (scripts/scene-export.mjs, the functions of alds/scripts/render-project.mjs) and renders the result. What
// stays refused: scenes that cannot be resolved, files or cards they need that are missing, and a film of a
// project whose sound has not been made.
const sceneProof = name => JSON.parse(fs.readFileSync(path.join(wb, "..", "alds/projects/scenes", `${name}.json`), "utf8"));
const sceneFilesLib = await import(pathToFileURL(path.join(wb, "..", "alds/scenes/lib/scene-files.mjs")).href);
/** The harness's public/ gets the library's assets, as workbench/public/alds links to alds/public. */
const withSceneAssets = h => { fs.symlinkSync(path.join(wb, "..", "alds/public"), path.join(h.dir, "public/alds"), "junction"); return h; };
const propsOf = child => JSON.parse(fs.readFileSync(child.args.find(a => a.startsWith("--props=")).slice("--props=".length), "utf8"));
const clipsIn = project => project.tracks.flatMap(tr => tr.clips);
const watchUncaught = t => {
  const uncaught = [];
  const onUncaught = e => uncaught.push(e);
  process.prependListener("uncaughtException", onUncaught);
  t.after(() => process.removeListener("uncaughtException", onUncaught));
  return uncaught;
};

test("scenes: the Workbench export resolves the references itself and renders the resolved project, in one tab for a 3D scene", async t => {
  const h = withSceneAssets(await exportHarness(t));
  const source = sceneProof("proof-c-two-scenes");
  const id = h.post({ project: source });
  assert.equal(h.children.length, 1, "one renderer");
  const props = propsOf(h.children[0]);
  assert.equal("scenes" in props.project, false, "the renderer is given an ordinary project");
  const clips = clipsIn(props.project);
  assert.equal(clips.length, 20, "the clips of both instances");
  assert.equal(new Set(clips.map(c => c.id)).size, 20);
  assert.equal(Math.max(...clips.map(c => c.start + c.duration)), 240, "so the film is 240 frames, not 0");
  assert.equal(clips.filter(c => c.cardId === "audio-clip").length, 14, "with the sound of both");
  assert.deepEqual(props.project, sceneFilesLib.resolveSceneProject(source).project, "exactly what a render from a terminal draws");
  assert.equal(props.renderExact, true);
  assert.ok(h.children[0].args.includes("--concurrency=1"), `a WebGL scene renders in one browser tab: ${h.children[0].args.join(" ")}`);
  assert.equal(readSlots(h.slots).length, 1);
  assert.equal(readSlots(h.slots)[0].webgl, true, "and holds the render slot as a WebGL render");
  assert.equal(h.ctl.cardReads, 1, "the cards of the scenes were checked against the library");
  h.children[0].emit("close", 0);
  const done = h.status(id);
  assert.equal(done.status, "done", done.lastLine);
  assert.equal(done.scenes, undefined, "scenes at their own timing: nothing to say about their sound");
  assert.deepEqual(readSlots(h.slots), []);
});

test("scenes: a scene of DOM cards keeps the ordinary tab count, and a retimed scene's export says what is approximate", async t => {
  const h = withSceneAssets(await exportHarness(t));
  h.post({ project: sceneProof("proof-e-hook-reveal") });
  assert.equal(h.children[0].args.some(a => a.startsWith("--concurrency=")), false);
  assert.equal(clipsIn(propsOf(h.children[0]).project).length, 5);
  h.children[0].emit("close", 0);
  const id = h.post({ project: sceneProof("proof-d-retimed") });
  const moved = Object.fromEntries(clipsIn(propsOf(h.children[1]).project).filter(c => c.cardId === "audio-clip").map(c => [c.id, c.start]));
  assert.deepEqual([moved["zero.sfx-impact"], moved["zero.sfx-water-bed"], moved["zero.sfx-spin-whoosh"]], [53, 0, 0], "the impact sound follows the retimed impact; the two that start the scene stay on frame 0");
  h.children[1].emit("close", 0);
  const done = h.status(id);
  assert.match(done.scenes, /^Scene "zero": 6 of its 7 sound effects use approximate timing\. Regenerate audio for the updated animation\./);
  assert.doesNotMatch(done.scenes, /approved/i);
});

test("scenes, Problem C: a film of a project whose sound is not made is refused before anything starts; a still is not", async t => {
  const h = withSceneAssets(await exportHarness(t));
  const uncaught = watchUncaught(t);
  const source = sceneProof("proof-d-retimed-new-sound");
  for (const format of [undefined, "mp4", "prores"]) {
    const res = h.send({ project: source, format });
    assert.equal(res.statusCode, 400, JSON.stringify(res.body));
    assert.match(res.body.error, /"sound": "regenerate"/);
    assert.match(res.body.error, /node alds\/scripts\/render-project\.mjs/, "it names the tool that makes the sound and renders");
    assert.match(res.body.error, /Nothing was rendered/);
  }
  assert.equal(h.children.length, 0, "no renderer was started");
  assert.deepEqual(readSlots(h.slots), [], "no render slot is held");
  assert.equal(fs.existsSync(path.join(h.dir, "exports")), false, "and no export folder was made");
  const id = h.post({ project: source, format: "still", frame: 53 });
  assert.equal(clipsIn(propsOf(h.children[0]).project).filter(c => c.cardId === "audio-clip").length, 0, "no sound was put in the place of the one to be made");
  h.children[0].emit("close", 0);
  assert.match(h.status(id).scenes, /^Picture only: the sound of scene "zero" is not in this export/);
  assert.deepEqual(uncaught, []);
});

test("scenes: a project whose scenes cannot be used is refused with the reason, and starts no renderer", async t => {
  const h = withSceneAssets(await exportHarness(t));
  const uncaught = watchUncaught(t);
  const base = { name: "Two cans", fps: 30, width: 1080, height: 1920, tracks: [] };
  const proofA = sceneProof("proof-a-zero-scene");
  const cases = {
    "a scene the library lacks": [{ ...base, scenes: [{ id: "a", scene: "no-such-scene" }] }, /no scene "no-such-scene"/],
    "another version of the scene": [{ ...base, scenes: [{ id: "zero", scene: "alds-can-spin", sceneVersion: 5 }] }, /version 5 of the scene "alds-can-spin"/],
    "artwork that is not in public/": [{ ...base, scenes: [{ id: "zero", scene: "alds-can-spin", parameters: { labelArt: "uploads/gone.png" } }] }, /uploads\/gone\.png: missing/],
    "another frame than the scene's": [{ ...base, width: 1920, height: 1080, scenes: [{ id: "zero", scene: "alds-can-spin" }] }, /1080/],
    // the browser's own resolved clips are not taken on trust: sent beside the references, they clash with them
    "resolved clips sent along with their references": [{ ...sceneFilesLib.resolveSceneProject(proofA).project, scenes: proofA.scenes }, /zero/],
  };
  for (const [what, [project, says]] of Object.entries(cases)) {
    const res = h.send({ project });
    assert.equal(res.statusCode, 400, `${what}: ${JSON.stringify(res.body)}`);
    assert.match(res.body.error, says, what);
    assert.match(res.body.error, /Nothing was rendered/, what);
  }
  h.ctl.cards = { has: id => id !== "alds-pack-label-wrap" };
  const res = h.send({ project: proofA });
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /"alds-pack-label-wrap"/, "a card the library lacks would draw nothing: the export stops");
  assert.equal(h.children.length, 0, "no renderer was started for any of them");
  assert.deepEqual(readSlots(h.slots), [], "and no render slot is held");
  assert.equal(fs.existsSync(path.join(h.dir, "exports")), false);
  assert.deepEqual(uncaught, []);
});

test("scenes: when the card registry cannot be read the export goes on and says so; a project without scenes never asks", async t => {
  const h = withSceneAssets(await exportHarness(t));
  h.ctl.cards = new Error("typescript is not installed");
  const id = h.post({ project: sceneProof("proof-e-hook-reveal") });
  h.children[0].emit("close", 0);
  assert.match(h.status(id).scenes, /could not be checked against the library \(typescript is not installed\)/);
  const reads = h.ctl.cardReads;
  // a project whose list of scenes is empty is an ordinary project
  h.post({ project: { name: "Plain", scenes: [] } });
  assert.equal(h.children.length, 2);
  assert.equal(h.ctl.cardReads, reads);
  assert.deepEqual(propsOf(h.children[1]).project, { name: "Plain", scenes: [] }, "an ordinary project is rendered as it was sent");
});
