// Loads the Workbench's own TypeScript sources in Node, for tests: each file is compiled with the project's
// TypeScript and run as CommonJS, with the aliases of vite.config.ts (@alds, @demos, @proj) and stand-ins for
// the three browser globals the sources touch while loading. The same approach as the loader inside
// test-alds.mjs and alds/scenes/lib/card-library.mjs; this copy also keeps the compiled text of a file between
// loaders, so a test that needs a fresh store (a module with state) does not pay for the compiler again.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const wb = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const repo = path.join(wb, "..");
const ts = createRequire(path.join(wb, "package.json"))("typescript");
const compiled = new Map(); // file → { mtimeMs, code }

const compile = (filename) => {
  const { mtimeMs } = fs.statSync(filename);
  const hit = compiled.get(filename);
  if (hit && hit.mtimeMs === mtimeMs) return hit.code;
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX, resolveJsonModule: true },
  }).outputText;
  compiled.set(filename, { mtimeMs, code });
  return code;
};

/** What a module sees as `window`, `document` and `localStorage` unless a test gives its own. */
export const browserStubs = () => ({
  window: { location: { search: "", pathname: "/" }, addEventListener() {}, history: { replaceState() {} }, confirm: () => true },
  document: { addEventListener() {}, visibilityState: "visible" },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
});

/**
 * A loader with a module cache of its own (so two loaders hold two separate stores).
 * @param {{ mocks?: Record<string, unknown>, globals?: Partial<ReturnType<typeof browserStubs>> }} [options]
 *   mocks: replaces an import by the exact text it is written with, e.g. { remotion: stub }
 * @returns {(filename: string) => any} loads a file by absolute path and returns its exports
 */
export const makeLoader = ({ mocks = {}, globals = {} } = {}) => {
  const g = { ...browserStubs(), ...globals };
  const cache = new Map();
  const load = (filename) => {
    if (cache.has(filename)) return cache.get(filename).exports;
    const mod = { exports: {} };
    cache.set(filename, mod);
    if (filename.endsWith(".json")) return (mod.exports = JSON.parse(fs.readFileSync(filename, "utf8")));
    const require = createRequire(filename);
    const resolve = (spec) => {
      if (spec.startsWith("@demos/")) return path.join(wb, "demosrc", spec.slice(7));
      if (spec.startsWith("@proj/")) return path.join(wb, "proj-stub", spec.slice(6));
      if (spec.startsWith("@alds/")) return path.join(wb, "alds-lib", spec.slice(6));
      if (spec.startsWith(".")) return path.resolve(path.dirname(filename), spec);
      return null;
    };
    const localRequire = (spec) => {
      if (Object.hasOwn(mocks, spec)) return mocks[spec];
      const base = resolve(spec);
      if (!base) return require(spec);
      const file = [base, `${base}.ts`, `${base}.tsx`, `${base}.json`].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
      if (!file) throw new Error(`Cannot resolve ${spec} from ${filename}`);
      return load(file);
    };
    new Function("require", "module", "exports", "window", "document", "localStorage", compile(filename))(localRequire, mod, mod.exports, g.window, g.document, g.localStorage);
    return mod.exports;
  };
  return load;
};

/** A localStorage that keeps what is written, and can be made to refuse writes like a full one. */
export const memoryStorage = (initial = {}) => {
  const data = new Map(Object.entries(initial));
  const storage = {
    /** set to a function to refuse the writes it returns true for, like a store with no room left */
    refuse: null,
    /** every key written, in order */
    writes: [],
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem(k, v) {
      if (storage.refuse?.(k, String(v))) throw new Error("QuotaExceededError");
      storage.writes.push(k);
      data.set(k, String(v));
    },
    removeItem: (k) => void data.delete(k),
    keys: () => [...data.keys()],
  };
  return storage;
};
