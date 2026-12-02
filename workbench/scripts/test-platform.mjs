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

test("failed asset copy ends the export response, cleans props and permits a retry", async t => {
  const dir = fixture(t);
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

test("R7: a terminal render-commercials run does not delete the folder of a running Workbench export", async t => {
  const helper = await loadRenderPublic().catch(() => null);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "shotcraft-r7-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const w = path.join(root, "workbench");
  fs.mkdirSync(path.join(w, "public/alds"), { recursive: true });
  fs.writeFileSync(path.join(w, "public/alds/tote.svg"), "<svg/>");
  fs.mkdirSync(path.join(w, "node_modules/@remotion/cli"), { recursive: true });
  fs.writeFileSync(path.join(w, "proj-stub.ts"), "");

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
    ...(helper ? { "./scripts/render-public.mjs": helper } : {}),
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

  // 2. Meanwhile, the ALDS commercial script runs in a terminal (renders mocked as instant successes)
  const scriptFile = path.join(root, "alds/scripts/render-commercials.mjs");
  const source = fs.readFileSync(path.join(repoRoot, "alds/scripts/render-commercials.mjs"), "utf8")
    .replace(/^#![^\n]*\n/, "")
    .replaceAll("import.meta.url", JSON.stringify(pathToFileURL(scriptFile).href));
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const scriptMocks = {
    "node:child_process": { spawnSync: () => ({ status: 0, stdout: "duration=1\n", stderr: "" }) },
    ...(helper ? { "../../workbench/scripts/render-public.mjs": helper } : {}),
  };
  class Exit extends Error { constructor(c) { super(); this.code = c; } }
  let exitCode;
  const onExit = [];
  try {
    new Function("require", "module", "exports", "process", "console", code)(
      id => Object.hasOwn(scriptMocks, id) ? scriptMocks[id] : require(id), { exports: {} }, {},
      { argv: ["node", "render-commercials.mjs", "power-puck"], execPath: process.execPath, env: {}, platform: process.platform,
        on: (ev, fn) => { if (ev === "exit") onExit.push(fn); },
        exit: c => { for (const fn of onExit) fn(c); throw new Exit(c); } },
      { log() {}, error() {} },
    );
  } catch (e) { if (!(e instanceof Exit)) throw e; exitCode = e.code; }
  assert.equal(exitCode, 0, "the script itself succeeded");
  assert.ok(fs.existsSync(path.join(publicDir, "alds/tote.svg")), "the running export's public folder must survive the script");
});
