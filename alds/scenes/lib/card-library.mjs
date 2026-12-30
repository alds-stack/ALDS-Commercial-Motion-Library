// ALDS Phase 3B.0: the ids of the cards the Workbench can draw, read from its real registry
// (workbench/src/cards/registry.ts) with the Workbench's own TypeScript. A clip whose card the library does
// not have draws nothing, without an error: a render of a scene with a mistyped card id would be missing a
// layer and still finish. The render script asks here before it starts.
//
// Run after workbench/scripts/gen-index.mjs (the registry imports the index it writes). Takes a few seconds.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * @param {string} wb absolute path of the workbench folder (with its dependencies installed)
 * @returns {Set<string>} every card id of the registry; throws when the registry cannot be loaded
 */
export const loadCardIds = (wb) => {
  const ts = createRequire(path.join(wb, "package.json"))("typescript");
  const stubs = {
    window: { location: { search: "" }, addEventListener() {}, history: { replaceState() {} } },
    document: { addEventListener() {} },
    localStorage: { getItem: () => null, setItem() {} },
  };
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
      const base = resolve(spec);
      if (!base) return require(spec);
      const file = [base, `${base}.ts`, `${base}.tsx`, `${base}.json`].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
      if (!file) throw new Error(`Cannot resolve ${spec} from ${filename}`);
      return load(file);
    };
    const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX, resolveJsonModule: true },
    }).outputText;
    new Function("require", "module", "exports", "window", "document", "localStorage", code)(localRequire, mod, mod.exports, stubs.window, stubs.document, stubs.localStorage);
    return mod.exports;
  };
  const { CARDS } = load(path.join(wb, "src", "cards", "registry.ts"));
  if (!CARDS || typeof CARDS !== "object" || !Object.keys(CARDS).length) throw new Error("the card registry is empty");
  return new Set(Object.keys(CARDS));
};

/**
 * The same ids, read in a process of its own. Reading the registry loads the TypeScript compiler, which stays
 * resident once loaded (about 250 MB, measured): a render script that called loadCardIds itself carried it
 * through the whole render. This is the one a long-running script calls.
 * @param {string} wb absolute path of the workbench folder
 * @returns {Set<string>} throws with the reason when the registry cannot be read
 */
export const readCardIds = (wb) => {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), CARD_IDS_FLAG, wb], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024, windowsHide: true });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(String(r.stderr ?? "").trim().split("\n").filter(Boolean).pop() || `reading the card registry ended with code ${r.status}`);
  const ids = JSON.parse(r.stdout);
  if (!Array.isArray(ids) || !ids.length) throw new Error("the card registry is empty");
  return new Set(ids);
};
const CARD_IDS_FLAG = "--card-ids";

/**
 * Cards used by resolved scene instances that the library does not have.
 * @param {{ id: string, scene: string, cards: string[] }[]} instances from resolveProjectScenes
 * @param {Set<string>} known
 * @returns {{ instance: string, scene: string, cardId: string }[]}
 */
export const unknownSceneCards = (instances, known) =>
  instances.flatMap((i) => i.cards.filter((id) => !known.has(id)).map((cardId) => ({ instance: i.id, scene: i.scene, cardId })));

export const describeUnknownCards = (unknown) =>
  [
    `${unknown.length === 1 ? "A scene uses a card" : "The scenes use cards"} this library does not have:`,
    ...unknown.map((u) => `• "${u.cardId}" in the scene "${u.scene}" (instance "${u.instance}")`),
    "A clip of a card the library lacks draws nothing, so the render would be missing that layer. Correct the cardId in the scene file. Nothing was rendered.",
  ].join("\n");

// As a process of its own (readCardIds): prints the ids as JSON; a registry that cannot be read is exit code 1
// with the reason as the last line of stderr.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] === CARD_IDS_FLAG) {
  try {
    process.stdout.write(JSON.stringify([...loadCardIds(path.resolve(process.argv[3] ?? ""))]));
  } catch (e) {
    console.error(String(e?.message ?? e).split("\n")[0]);
    process.exit(1);
  }
}
