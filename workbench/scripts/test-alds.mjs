// ALDS commercial workspace: integrity checks on the real registry, brand resolver and demo
// commercials (evaluated with the project's TypeScript compiler, same loader as test-legacy).
// Run: npm --prefix workbench run test:alds
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import ts from "typescript";

const wb = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.join(wb, "..");
const stubs = {
  window: { location: { search: "" }, addEventListener() {}, history: { replaceState() {} } },
  document: { addEventListener() {} },
  localStorage: { getItem: () => null, setItem() {} },
};
// makeLoader({ mocks }) gives a loader with its own module cache; `mocks` replaces bare imports
// (e.g. "remotion") for every module it loads. `load` is the plain loader used by most tests.
// `globals` replaces the window / document / localStorage stubs for that loader's modules.
const makeLoader = ({ mocks = {}, globals = {} } = {}) => {
const g = { ...stubs, ...globals };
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
    const file = [base, base + ".ts", base + ".tsx", base + ".json"].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
    if (!file) throw new Error(`Cannot resolve ${spec} from ${filename}`);
    return load(file);
  };
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX, resolveJsonModule: true },
  }).outputText;
  new Function("require", "module", "exports", "window", "document", "localStorage", code)(localRequire, mod, mod.exports, g.window, g.document, g.localStorage);
  return mod.exports;
};
return load;
};
const load = makeLoader();

const { CARDS } = load(path.join(wb, "src/cards/registry.ts"));
const alds = load(path.join(wb, "alds-lib/src/index.ts"));
const aldsCards = Object.values(CARDS).filter((c) => c.alds);
// The library: the 11 presets of the first release (ids unchanged) and the 3 Phase 2C pilots.
const ORIGINAL_PRESET_IDS = [
  "alds-type-headline", "alds-type-behind-subject", "alds-reveal-spotlight", "alds-reveal-crane", "alds-callout-leaders", "alds-callout-loupe",
  "alds-cta-offer", "alds-end-lockup", "alds-tr-band-wipe", "alds-tr-iris", "alds-bg-stage",
];
const PILOT_PRESET_IDS = ["alds-reveal-dual-layer", "alds-callout-screenshot-tour", "alds-pack-label-wrap"];
// Added after Phase 2C.
const ADDED_PRESET_IDS = ["alds-bg-water-drip", "alds-fx-impact-splash"];

test("curated preset set covers the brief and every preset is schema-editable", () => {
  assert.ok(aldsCards.length >= 8, `expected ≥ 8 ALDS presets, got ${aldsCards.length}`);
  const by = (cat) => aldsCards.filter((c) => c.alds.category === cat).map((c) => c.id);
  assert.ok(by("typography").length >= 2, "two typography presets");
  assert.ok(by("typography").includes("alds-type-behind-subject"), "behind-subject typography");
  assert.ok(by("reveal").length >= 2, "two product presentations");
  assert.ok(by("callout").length >= 2, "two feature callouts");
  assert.ok(by("cta").length >= 1, "one CTA / offer");
  assert.ok(by("endcard").length >= 1, "one end card");
  for (const c of aldsCards) {
    assert.match(c.id, /^alds-[a-z0-9-]+$/);
    assert.equal(c.width, 1080);
    assert.equal(c.height, 1920);
    assert.ok(c.schema.length > 0, `${c.id} has editable fields`);
    const keys = new Set();
    for (const f of c.schema) {
      assert.ok(!keys.has(f.key), `${c.id}: duplicate field ${f.key}`);
      keys.add(f.key);
      const want = { text: "string", textarea: "string", image: "string", brandColor: "string", color: "string", select: "string", number: "number", slider: "number", boolean: "boolean" }[f.type];
      assert.equal(typeof f.default, want, `${c.id}.${f.key} default type`);
      if (f.type === "select") assert.ok(f.options.some((o) => o.value === f.default), `${c.id}.${f.key} default is an option`);
      if (f.type === "image" && f.default) assert.ok(fs.existsSync(path.join(repo, "alds/public", f.default.replace(/^alds\//, ""))), `${c.id}.${f.key}: ${f.default} exists`);
    }
    if (!c.alds.overlay && c.alds.category !== "background") {
      assert.ok(keys.has("exit") && keys.has("exitDur"), `${c.id} exposes exit timing`);
      assert.ok(keys.has("inDur") || keys.has("lockAt"), `${c.id} exposes entrance timing`);
    }
  }
});

test("brand profile: defaults, validation, overrides and colour tokens", () => {
  const def = JSON.parse(fs.readFileSync(path.join(repo, "alds/config/brand.json"), "utf8"));
  assert.equal(alds.DEFAULT_BRAND.accent, "#2BAEB0");
  assert.equal(alds.DEFAULT_BRAND.background, def.background);
  const b = alds.resolveBrand({ accent: "#123456", text: "red", logo: "https://evil.example/x.png", displayFont: "Comic Sans", grain: 5 });
  assert.equal(b.accent, "#123456");
  assert.equal(b.text, def.text, "invalid colour ignored");
  assert.equal(b.logo, def.logo, "remote logo refused");
  assert.equal(b.displayFont, def.displayFont, "unknown font refused");
  assert.equal(b.grain, 0.2, "grain clamped");
  assert.deepEqual(alds.brandOverrides(b), { accent: "#123456", grain: 0.2 });
  assert.equal(alds.resolveColor("accent", b), "#123456");
  assert.equal(alds.resolveColor("#abcdef", b), "#abcdef");
  assert.equal(alds.isLocalAsset("uploads/a.png"), true);
  for (const bad of ["http://x/a.png", "//x/a.png", "data:image/png;base64,AA", "../etc/passwd", "a/../../b.png"]) assert.equal(alds.isLocalAsset(bad), false, bad);
  for (const f of fs.readdirSync(path.join(repo, "alds/config/clients"))) {
    const client = JSON.parse(fs.readFileSync(path.join(repo, "alds/config/clients", f), "utf8"));
    const resolved = alds.resolveBrand(client.overrides);
    for (const [k, v] of Object.entries(client.overrides)) assert.equal(resolved[k], v, `${f}: ${k} survives validation`);
  }
});

test("demo commercials are complete 9:16 projects built from existing cards, fields and assets", () => {
  assert.equal(alds.ALDS_COMMERCIALS.length, 6);
  for (const c of alds.ALDS_COMMERCIALS) {
    const p = c.build();
    assert.equal(p.width, 1080);
    assert.equal(p.height, 1920);
    assert.equal(p.fps, 30);
    const ids = new Set();
    for (const t of p.tracks)
      for (const clip of t.clips) {
        assert.ok(!ids.has(clip.id), `${c.id}: duplicate clip id ${clip.id}`);
        ids.add(clip.id);
        const card = CARDS[clip.cardId];
        assert.ok(card, `${c.id}: unknown card ${clip.cardId}`);
        assert.ok(clip.start >= 0 && clip.duration > 0);
        const keys = new Set(card.schema.map((f) => f.key));
        for (const [k, v] of Object.entries(clip.props)) {
          assert.ok(keys.has(k), `${c.id}/${clip.id}: ${k} is not a field of ${card.id}`);
          const f = card.schema.find((x) => x.key === k);
          if (f.type === "image" && v) assert.ok(fs.existsSync(path.join(repo, "alds/public", String(v).replace(/^alds\//, ""))), `${c.id}: ${v} exists`);
        }
      }
    const shots = p.tracks.find((t) => t.name === "Shots").clips.sort((a, b) => a.start - b.start);
    for (let i = 1; i < shots.length; i++) assert.equal(shots[i].start, shots[i - 1].start + shots[i - 1].duration, `${c.id}: shots are contiguous`);
    assert.equal(shots[0].start, 0);
    assert.equal(shots.at(-1).cardId, "alds-end-lockup", `${c.id} ends on the end card`);
    const end = alds.commercialEnd(p);
    for (const tr of p.tracks.find((t) => t.name === "Transitions").clips) assert.ok(tr.start + tr.duration <= end, `${c.id}: transition inside the film`);
  }
});

test("catalog files reference real upstream demos and only verified presets", () => {
  const upstream = JSON.parse(fs.readFileSync(path.join(repo, "alds/catalog/upstream-curated.json"), "utf8"));
  for (const u of upstream.items) {
    assert.ok(CARDS[u.cardId], `upstream demo ${u.cardId} is registered`);
    assert.ok(fs.existsSync(path.join(repo, "references/shots", `${u.recipe}.md`)), `recipe ${u.recipe} exists`);
  }
  const verification = JSON.parse(fs.readFileSync(path.join(repo, "alds/catalog/verification.json"), "utf8"));
  for (const [id, v] of Object.entries(verification.presets)) {
    assert.ok(CARDS[id]?.alds, `verified id ${id} is an ALDS preset`);
    assert.equal(v.status, "render-verified");
    assert.equal(v.width, 1080);
    assert.equal(v.height, 1920);
    assert.equal(v.codec, "h264");
  }
});

// —— R5: one strict local-path check (thumbnails, brand resolver, profile import, render) ——
test("R5: local image paths accept public/-relative files only, and every accepted path works with staticFile()", () => {
  const { staticFile } = createRequire(path.join(wb, "package.json"))("remotion");
  const accept = [
    "uploads/logo-1a2b3c4d.png",
    "alds/products/tote.svg",
    "textures/live/paper.jpg",
    "uploads/my product shot.png",
    "uploads/产品图-1a2b3c4d.png",
    "bgmlib/cover.webp",
  ];
  const reject = [
    "",
    "/uploads/a.png", // leading slash: the editor thumbnail would request //uploads/a.png
    "/host.example/a.png", // becomes a protocol-relative request to host.example
    "\\uploads\\a.png",
    "uploads\\a.png",
    "./uploads/a.png",
    "public/uploads/a.png",
    "C:/Users/me/a.png",
    "c:\\Users\\me\\a.png",
    "D:a.png",
    "@fs/etc/passwd",
    "http://x/a.png",
    "https://x/a.png",
    "//x/a.png",
    "data:image/png;base64,AA",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "../etc/passwd",
    "a/../../b.png",
    "uploads//a.png",
    "uploads/a.png/",
    "uploads/./a.png",
    "uploads/a\u0000.png",
    "uploads/a\n.png",
    "uploads/\u007fa.png",
  ];
  for (const p of accept) {
    assert.equal(alds.isLocalAsset(p), true, `accept ${JSON.stringify(p)}`);
    assert.doesNotThrow(() => staticFile(p), `staticFile accepts ${JSON.stringify(p)}`);
  }
  const wronglyAccepted = reject.filter((p) => alds.isLocalAsset(p));
  assert.deepEqual(wronglyAccepted, [], "paths that must be rejected");
  for (const p of [null, undefined, 42, {}]) assert.equal(alds.isLocalAsset(p), false);
  // the brand resolver and profile import use the same check
  assert.equal(alds.resolveBrand({ logo: "/host.example/logo.png" }).logo, alds.DEFAULT_BRAND.logo);
  assert.equal(alds.resolveBrand({ logo: "uploads/logo-1a2b3c4d.png" }).logo, "uploads/logo-1a2b3c4d.png");
});

// —— R10: editor placeholders never reach an export ——
// AssetImg rendered with react-dom/server and a stubbed "remotion" module (isRendering switched per case).
const realRemotion = createRequire(path.join(wb, "package.json"))("remotion");
const { renderToStaticMarkup } = createRequire(path.join(wb, "package.json"))("react-dom/server");
const React = createRequire(path.join(wb, "package.json"))("react");
const remotionStub = (rendering) => {
  const calls = { cancel: [], delay: [], cont: [] };
  let next = 1;
  const stub = {
    ...realRemotion,
    getRemotionEnvironment: () => ({ isRendering: rendering, isStudio: false, isPlayer: !rendering, isReadOnlyStudio: false, isClientSideRendering: false }),
    cancelRender: (err) => {
      calls.cancel.push(err instanceof Error ? err.message : String(err));
      throw err instanceof Error ? err : new Error(String(err));
    },
    delayRender: (label) => {
      calls.delay.push(label);
      return next++;
    },
    continueRender: (h) => calls.cont.push(h),
    Img: (props) => React.createElement("img", { src: props.src, style: props.style, "data-alds-field": props["data-alds-field"] }),
  };
  return { stub, calls };
};
const renderAsset = (rendering, props) => {
  const { stub, calls } = remotionStub(rendering);
  const ui = makeLoader({ mocks: { remotion: stub } })(path.join(wb, "alds-lib/src/ui.tsx"));
  let html = "";
  let thrown = null;
  try {
    html = renderToStaticMarkup(React.createElement(ui.AssetImg, props));
  } catch (e) {
    thrown = e;
  }
  return { html, thrown, calls };
};

test("R10: an empty or non-local image stops a render with a message naming the field", () => {
  const empty = renderAsset(true, { src: "", fieldKey: "product", emptyLabel: "Add a product image" });
  assert.equal(empty.calls.cancel.length, 1, "cancelRender is called while rendering");
  assert.match(empty.calls.cancel[0], /"product"/);
  assert.match(empty.calls.cancel[0], /empty/i);
  assert.doesNotMatch(empty.html, /Add a product image|Add image/, "no placeholder text in the frame");

  const remote = renderAsset(true, { src: "https://cdn.example/p.png", fieldKey: "product" });
  assert.equal(remote.calls.cancel.length, 1);
  assert.match(remote.calls.cancel[0], /"product"/);
  assert.match(remote.calls.cancel[0], /not a local image/i);
  assert.doesNotMatch(remote.html, /Use a local image/);

  const ok = renderAsset(true, { src: "uploads/p-1a2b3c4d.png", fieldKey: "product" });
  assert.deepEqual(ok.calls.cancel, []);
  assert.match(ok.html, /src="\/uploads\/p-1a2b3c4d.png"/);
});

test("R10: the live preview keeps the placeholder as an editing guide", () => {
  const empty = renderAsset(false, { src: "", fieldKey: "product", emptyLabel: "Add a product image" });
  assert.deepEqual(empty.calls.cancel, []);
  assert.equal(empty.thrown, null);
  assert.match(empty.html, /Add a product image/);
  const remote = renderAsset(false, { src: "https://cdn.example/p.png", fieldKey: "product" });
  assert.match(remote.html, /Use a local image/);
});

// —— R4: Behind-Subject holds the frame until its CSS mask image has loaded ——
// Remotion waits for its own <Img> and explicit delayRender() calls only; a CSS mask-image is not
// waited for, so a render could capture a frame before the mask arrived.
test("R4: a masked image requests a frame hold while it renders", () => {
  const r = renderAsset(true, { src: "alds/products/tote-plate.svg", maskSrc: "alds/products/tote-cutout.svg", fieldKey: "mask" });
  assert.equal(r.thrown, null);
  const holds = r.calls.delay.filter((l) => /mask/i.test(l));
  assert.equal(holds.length, 1, `one frame hold for the mask (delayRender calls: ${JSON.stringify(r.calls.delay)})`);
  assert.match(holds[0], /tote-cutout\.svg/);
  assert.deepEqual(r.calls.cont, [], "the hold is not released before the mask has loaded");
  const plain = renderAsset(true, { src: "alds/products/tote.svg", fieldKey: "product" });
  assert.deepEqual(plain.calls.delay.filter((l) => /mask/i.test(l)), [], "no hold without a mask");
});

test("R4: the mask hold is released only after the image decodes, and a failed mask cancels the render", async () => {
  const { stub, calls } = remotionStub(true);
  const ui = makeLoader({ mocks: { remotion: stub } })(path.join(wb, "alds-lib/src/ui.tsx"));
  assert.equal(typeof ui.waitForMask, "function", "ui.tsx exports waitForMask");
  let resolveLoad;
  const pending = ui.waitForMask("alds/products/tote-cutout.svg", 7, () => new Promise((res) => (resolveLoad = res)));
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls.cont, [], "still held while the mask is loading");
  resolveLoad();
  await pending;
  assert.deepEqual(calls.cont, [7], "released after decode");

  await assert.rejects(ui.waitForMask("uploads/missing-mask.png", 8, () => Promise.reject(new Error("404"))));
  assert.equal(calls.cancel.length, 1);
  assert.match(calls.cancel[0], /missing-mask\.png/);
  assert.deepEqual(calls.cont, [7], "a failed mask is never released into a frame");
});

// The server renderer above never runs effects, so this drives AssetImg's own effect: React's
// useState / useEffect are captured, everything else is the real component and the real waitForMask.
test("R4: AssetImg's effect releases the mask hold once the mask image decodes", async () => {
  const { stub, calls } = remotionStub(true);
  const effects = [];
  const react = { ...React, default: React, useState: (init) => [typeof init === "function" ? init() : init, () => {}], useEffect: (fn) => effects.push(fn) };
  const requested = [];
  let decoded;
  globalThis.Image = class { set src(url) { requested.push(url); } decode() { return new Promise((res) => (decoded = res)); } };
  try {
    const ui = makeLoader({ mocks: { remotion: stub, react } })(path.join(wb, "alds-lib/src/ui.tsx"));
    ui.AssetImg({ src: "alds/products/tote-plate.svg", maskSrc: "alds/products/tote-cutout.svg", fieldKey: "mask" });
    const holds = calls.delay.filter((l) => /mask/i.test(l));
    assert.equal(holds.length, 1, "one hold for the mask");
    const handle = calls.delay.indexOf(holds[0]) + 1;
    for (const fn of effects) fn();
    await new Promise((r) => setImmediate(r));
    assert.ok(requested.some((u) => /tote-cutout\.svg$/.test(u)), `the effect loads the mask (requested: ${JSON.stringify(requested)})`);
    assert.deepEqual(calls.cont, [], "held while the mask decodes");
    assert.equal(typeof decoded, "function", "the mask is being decoded");
    decoded();
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(calls.cont, [handle], "the effect releases exactly that hold after decode");
  } finally {
    delete globalThis.Image;
  }
});

// —— R1: upstream cards render as before unless a fit mode is chosen ——
// Before the PR every card rendered at the project frame size. The PR wrapped every non-ALDS card
// whose declared size differs (no declared size = 1920×1080) in a "contain" fit box by default.
test("R1: an upstream card is drawn as before (no fit wrapper) unless a fit mode is picked", () => {
  const bridge = load(path.join(wb, "src/alds/bridge.ts"));
  // the Composition's decision; before this fix it was needsFit(card, project) ? fitBox(card, project, clip.fit) : null
  const box = (card, project, fit) =>
    typeof bridge.clipFitBox === "function" ? bridge.clipFitBox(card, project, fit) : bridge.needsFit(card, project) ? bridge.fitBox(card, project, fit) : null;
  const text = CARDS["text-basic"];
  const bg = CARDS["bg-paper-glow"];
  assert.ok(text && bg, "upstream cards exist");
  for (const card of [text, bg]) {
    for (const [w, h] of [[1080, 1920], [1080, 1350], [1080, 1080]]) {
      const project = { width: w, height: h };
      assert.equal(bridge.needsFit(card, project), true, `${card.id} ${w}x${h}: the inspector still offers a fit choice`);
      assert.equal(box(card, project, undefined), null, `${card.id} ${w}x${h}: no fit set → drawn as before`);
      assert.equal(box(card, project, "original"), null, `${card.id} ${w}x${h}: "original" → drawn as before`);
      const contain = box(card, project, "contain");
      assert.ok(contain, `${card.id} ${w}x${h}: "contain" → wrapped`);
      assert.equal(contain.cw, 1920);
      assert.equal(contain.transform, `scale(${w / 1920})`);
    }
    assert.equal(box(card, { width: 1920, height: 1080 }, "contain"), null, "same size: never wrapped");
  }
  const aldsCard = CARDS["alds-cta-offer"];
  assert.equal(box(aldsCard, { width: 1080, height: 1350 }, "contain"), null, "ALDS presets lay themselves out");
});

// —— R2: a demo link (?alds=<id>) never replaces a saved project silently ——
const STORE_KEY = "shotcraft-workbench-project-v1";
const savedProject = () => ({
  name: "My client cut",
  fps: 30,
  width: 1080,
  height: 1920,
  tracks: [{ id: "t1", name: "Shots", clips: [{ id: "c1", cardId: "alds-cta-offer", start: 0, duration: 90, inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0, props: { headline: "Mine" } }] }],
});
const bootStore = ({ saved, search = "?alds=tote", answer = true }) => {
  const storage = new Map(saved ? [[STORE_KEY, JSON.stringify(saved)]] : []);
  const log = { writes: [], confirms: [], replaced: [] };
  const window = {
    location: { search, pathname: "/" },
    addEventListener() {},
    history: { replaceState: (_s, _t, url) => log.replaced.push(url) },
    confirm: (msg) => {
      log.confirms.push(msg);
      return answer;
    },
  };
  const localStorage = {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => {
      log.writes.push(k);
      storage.set(k, v);
    },
  };
  const store = makeLoader({ globals: { window, localStorage } })(path.join(wb, "src/store.ts"));
  return { store, log, storage };
};

test("R2: ?alds= with an edited project changes and saves nothing before you answer", () => {
  const saved = savedProject();
  const { store, log, storage } = bootStore({ saved });
  assert.deepEqual(store.useStore.getState().project, saved, "the saved project is what loads");
  assert.deepEqual(log.writes.filter((k) => k === STORE_KEY), [], "nothing is saved before the question is answered");
  assert.equal(JSON.parse(storage.get(STORE_KEY)).name, "My client cut");
});

test("R2: confirming the prompt opens the demo, with the previous project one Undo away", () => {
  const saved = savedProject();
  const { store, log } = bootStore({ saved, answer: true });
  assert.equal(typeof store.resolveAldsLink, "function", "store.ts exports resolveAldsLink (run once by App on start)");
  assert.equal(store.resolveAldsLink(), true);
  assert.equal(log.confirms.length, 1);
  assert.match(log.confirms[0], /Export JSON/, "the prompt recommends exporting the current project first");
  const p = store.useStore.getState().project;
  assert.notEqual(p.name, "My client cut");
  assert.ok(p.tracks.some((t) => t.clips.some((c) => c.cardId === "alds-end-lockup")), "the tote demo is open");
  store.useStore.getState().undo();
  assert.equal(store.useStore.getState().project.name, "My client cut", "Undo restores it");
  assert.ok(log.replaced.length >= 1, "the parameter is removed from the address");
  assert.equal(store.resolveAldsLink(), false, "the link is handled once");
});

test("R2: cancelling keeps the project and removes the parameter", () => {
  const saved = savedProject();
  const { store, log } = bootStore({ saved, answer: false });
  assert.equal(store.resolveAldsLink(), false);
  assert.equal(log.confirms.length, 1);
  assert.deepEqual(store.useStore.getState().project, saved);
  assert.deepEqual(log.writes.filter((k) => k === STORE_KEY), []);
  assert.ok(log.replaced.length >= 1, "the parameter is removed from the address");
});

test("R2: with no saved project (or an empty one) the demo opens without a prompt", () => {
  for (const saved of [null, { ...savedProject(), tracks: [{ id: "t1", name: "Shots", clips: [] }] }]) {
    const { store, log } = bootStore({ saved });
    store.resolveAldsLink?.();
    assert.deepEqual(log.confirms, []);
    assert.ok(store.useStore.getState().project.tracks.some((t) => t.clips.some((c) => c.cardId === "alds-end-lockup")), "the demo is open");
  }
});

test("R2: a project with brand settings but no clips also asks before a demo link replaces it", () => {
  const saved = { ...savedProject(), tracks: [{ id: "t1", name: "Shots", clips: [] }], brand: { accent: "#ff5500", name: "Client Co" }, brandProfile: "client-co" };
  const cancelled = bootStore({ saved, answer: false });
  assert.deepEqual(cancelled.log.writes.filter((k) => k === STORE_KEY), [], "nothing is saved before the answer");
  cancelled.store.resolveAldsLink?.();
  assert.equal(cancelled.log.confirms.length, 1, "the link asks first");
  assert.deepEqual(cancelled.store.useStore.getState().project.brand, saved.brand, "Cancel keeps the brand settings");
  const accepted = bootStore({ saved, answer: true });
  accepted.store.resolveAldsLink?.();
  assert.equal(accepted.log.confirms.length, 1);
  assert.ok(accepted.store.useStore.getState().project.tracks.some((t) => t.clips.some((c) => c.cardId === "alds-end-lockup")), "OK opens the demo");
});

// —— R3: text boxes stay inside the vertical safe zone (right-hand action rail) ——
test("R3: no preset text box uses the left margin on its right side", () => {
  const offenders = [];
  for (const f of fs.readdirSync(path.join(repo, "alds/src/presets"))) {
    const src = fs.readFileSync(path.join(repo, "alds/src/presets", f), "utf8");
    src.split("\n").forEach((line, i) => {
      if (/right:\s*safe\.left\b/.test(line)) offenders.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(offenders, []);
});

test("R3: text insets keep the right edge inside the safe margin; centred text is symmetric", () => {
  const layout = load(path.join(wb, "alds-lib/src/layout.ts"));
  assert.equal(typeof layout.textInsets, "function", "layout.ts exports textInsets");
  for (const [w, h] of [[1080, 1920], [1080, 1350], [1080, 1080], [1920, 1080]]) {
    const safe = layout.safeInsets(w, h);
    for (const align of ["center", "left"]) {
      const box = layout.textInsets(safe, align);
      assert.ok(box.right >= safe.right, `${w}x${h} ${align}: right inset ${box.right} ≥ safe ${safe.right}`);
      assert.ok(box.left >= safe.left, `${w}x${h} ${align}: left inset ${box.left} ≥ safe ${safe.left}`);
      if (align === "center") assert.equal(box.left, box.right, `${w}x${h}: centred text stays centred`);
      else assert.deepEqual(box, { left: safe.left, right: safe.right }, `${w}x${h}: other alignments keep the asymmetric margins`);
    }
  }
  const portrait = layout.safeInsets(1080, 1920);
  assert.ok(portrait.right > portrait.left, "portrait frames reserve more space on the right");
});

// —— R8 / D8: "render-verified" says what it checked, and on which machine ——
// —— R10/R4: the stop message is visible in the top bar, not only in the failed button's tooltip ——
test("R10/R4: a failed export's ALDS stop message is shown as text", () => {
  const bridge = load(path.join(wb, "src/alds/bridge.ts"));
  assert.equal(typeof bridge.aldsExportError, "function", "bridge.ts exports aldsExportError");
  assert.equal(
    bridge.aldsExportError('Error  ALDS: image field "product" is empty (Add a product image). Choose or upload an image in the Inspector, then export again.'),
    'image field "product" is empty (Add a product image). Choose or upload an image in the Inspector, then export again.',
  );
  assert.equal(
    bridge.aldsExportError('CancelledError  Error: ALDS: mask image "uploads/x.png" could not be loaded (404). Choose another mask or clear the field.'),
    'mask image "uploads/x.png" could not be loaded (404). Choose another mask or clear the field.',
  );
  for (const other of [undefined, "", "Error: spawn ENOENT", "Rendered 3/150"]) assert.equal(bridge.aldsExportError(other), null, String(other));
});

// Found in the 4:5 / 9:16 render comparison: Spotlight Reveal and End Card shrink their name to fit one
// line, but sized it for 86 % / 84 % of the frame. In portrait the centred safe box is 74 % wide, so the
// Spotlight name wrapped (pushing its detail line into the caption zone) and the End Card wordmark ran
// into the right margin. The sizing must target the box the text is drawn in.
test("R3: auto-sized names fit the centred safe box in portrait (Spotlight name, End Card wordmark)", () => {
  const layout = load(path.join(wb, "alds-lib/src/layout.ts"));
  const fontPx = (html, key) => {
    const m = html.match(new RegExp(`data-alds-field="${key}"[^>]*style="[^"]*font:\\s*\\d+\\s+([\\d.]+)px`));
    assert.ok(m, `${key} font size found`);
    return Number(m[1]);
  };
  const cases = [
    { file: "spotlight-reveal.tsx", comp: "SpotlightReveal", key: "name", text: "The Everyday Tote", perChar: 0.52, frame: 149, dur: 165 },
    { file: "end-lockup.tsx", comp: "EndLockup", key: "wordmark", text: "ALDS Studio", perChar: 0.56, frame: 135, dur: 150 },
  ];
  for (const [w, h] of [[1080, 1920], [1080, 1350]]) {
    const safe = layout.safeInsets(w, h);
    const box = w - 2 * Math.max(safe.left, safe.right);
    for (const c of cases) {
      const { stub } = remotionStub(false); // live preview: an empty product image is a slot, not a stop
      Object.assign(stub, { useCurrentFrame: () => c.frame, useVideoConfig: () => ({ width: w, height: h, fps: 30, durationInFrames: c.dur, id: "t", defaultProps: {}, props: {} }) });
      const mod = makeLoader({ mocks: { remotion: stub } })(path.join(wb, `alds-lib/src/presets/${c.file}`));
      const html = renderToStaticMarkup(React.createElement(mod[c.comp], {}));
      assert.ok(html.replace(/<[^>]+>/g, "").includes(c.text), `${c.comp} draws its default text`);
      const est = fontPx(html, c.key) * c.text.length * c.perChar;
      assert.ok(est <= box + 0.5, `${c.comp} ${w}x${h}: ${c.key} sized for ${est.toFixed(0)} px, centred safe box is ${box.toFixed(0)} px`);
    }
  }
});

test("R8/D8: every render-verified entry records the machine it was checked on", () => {
  const verification = JSON.parse(fs.readFileSync(path.join(repo, "alds/catalog/verification.json"), "utf8"));
  assert.match(verification.$comment, /does not check layout, other aspect ratios or other machines/);
  assert.equal(Object.keys(verification.presets).length, aldsCards.length, "all presets are verified");
  for (const [id, v] of Object.entries(verification.presets)) {
    const env = v.environment;
    assert.ok(env && typeof env === "object", `${id}: environment recorded`);
    for (const k of ["os", "cpu", "node", "remotion"]) assert.equal(typeof env[k], "string", `${id}: environment.${k}`);
    assert.equal(typeof env.graphics?.webglRenderer, "string", `${id}: environment.graphics.webglRenderer`);
    assert.equal(env.graphics.chromiumGl, "angle", `${id}: GL backend`);
  }
  const { EN } = { EN: load(path.join(wb, "src/i18n.ts")).STRINGS.en };
  assert.match(EN["alds.status.render-verified.title"], /does not check layout/);
});

// —— Phase 2A: external motion references (link-only) ——
const refsDoc = JSON.parse(fs.readFileSync(path.join(repo, "alds/catalog/external-references.json"), "utf8"));
const REF_KEYS = ["id", "slug", "title", "creator", "links", "categories", "techniques", "applications", "sourceTech", "sourceCategory", "prompt", "reconstruction", "informs", "coveredBy", "limitations", "added", "note"].sort();
const REF_LIMITS = ["third-party-brand", "real-footage", "gsap", "interactive", "webgpu", "ai-imagery", "ai-model", "code-audio", "partial-prompt"];
const PILOTS_APPROVED = ["dual-layer-reveal", "screenshot-feature-tour", "label-wrap-pack-shot", "shape-morph-ui-story"];
const PILOTS_DEFERRED = ["shader-brand-backdrop", "3d-logo-sting"];

test("2A: the reference catalog is a curated 40–60 set that covers every commercial category", () => {
  const items = refsDoc.items;
  assert.ok(items.length >= 40 && items.length <= 60, `${items.length} references`);
  assert.equal(new Set(items.map((r) => r.id)).size, items.length, "unique ids");
  assert.equal(new Set(items.map((r) => r.slug)).size, items.length, "one entry per source item");
  const cats = refsDoc.categories.map((c) => c.id);
  assert.equal(cats.length, 12, "twelve categories from the brief");
  for (const c of cats) assert.ok(items.some((r) => r.categories.includes(c)), `category ${c} has references`);
  const pilots = refsDoc.pilots.map((p) => p.id);
  assert.deepEqual([...pilots].sort(), [...PILOTS_APPROVED, ...PILOTS_DEFERRED].sort());
  for (const p of PILOTS_APPROVED) assert.ok(items.some((r) => r.informs === p), `pilot ${p} has a reference`);
  for (const r of items) {
    assert.ok(r.categories.length && r.categories.every((c) => cats.includes(c)), `${r.id}: categories`);
    assert.ok(["pilot-candidate", "covered", "deferred", "reference-only", "out-of-scope"].includes(r.reconstruction), `${r.id}: status`);
    if (r.reconstruction === "pilot-candidate") assert.ok(PILOTS_APPROVED.includes(r.informs), `${r.id}: informs an approved pilot`);
    else if (r.reconstruction === "deferred") assert.ok(PILOTS_DEFERRED.includes(r.informs), `${r.id}: informs a deferred candidate`);
    else assert.equal(r.informs, null, `${r.id}: informs nothing`);
    assert.equal(r.coveredBy.length > 0, r.reconstruction === "covered", `${r.id}: names covering presets exactly when its status is "covered"`);
    for (const id of r.coveredBy) assert.ok(CARDS[id]?.alds, `${r.id}: coveredBy ${id} is an ALDS preset`);
    assert.ok(r.techniques.length && r.applications.length, `${r.id}: techniques and applications`);
  }
});

test("2A: every reference is attributed and link-only (no prompt text, media or code)", () => {
  assert.match(refsDoc.source.commit, /^[0-9a-f]{40}$/, "source pinned to a commit");
  assert.equal(refsDoc.source.list, "https://github.com/yihui-dev/awesome-opus5-5-videos");
  assert.match(refsDoc.source.listLicenseScope, /not licensed to ALDS/);
  for (const r of refsDoc.items) {
    assert.deepEqual(Object.keys(r).sort(), REF_KEYS, `${r.id}: only catalogue fields (no prompt, poster or media field)`);
    assert.match(r.creator.handle, /^[A-Za-z0-9_]+$/, `${r.id}: creator handle`);
    assert.equal(r.creator.url, `https://x.com/${r.creator.handle}`, `${r.id}: creator link`);
    assert.match(r.links.post, new RegExp(`^https://x\\.com/${r.creator.handle}/status/\\d+$`), `${r.id}: post link is the creator's own post`);
    assert.ok(r.links.remake === null || r.links.remake === `https://skillry.dev/ai-videos/opus-5-5/${r.slug}`, `${r.id}: remake link`);
    assert.equal(r.id, `ref-${r.slug}`);
    assert.ok(["full", "partial"].includes(r.prompt), `${r.id}: prompt availability is a flag, not text`);
    assert.equal(r.prompt === "partial", r.limitations.includes("partial-prompt"), `${r.id}: partial prompt flagged`);
    for (const l of r.limitations) assert.ok(REF_LIMITS.includes(l), `${r.id}: known limitation ${l}`);
    assert.ok(r.title.length <= 80 && r.note.length <= 200, `${r.id}: short ALDS-written title and note`);
  }
  // every URL in the file points at the list, the gallery, or a creator on X: no media or code hosts
  const urls = JSON.stringify(refsDoc).match(/https?:\/\/[^"\s)]+/g) ?? [];
  for (const u of urls) assert.match(u, /^https:\/\/(x\.com\/[A-Za-z0-9_]+(\/status\/\d+)?|skillry\.dev\/ai-videos\/opus-5-5(\/[\w-]+)?|github\.com\/yihui-dev\/awesome-opus5-5-videos)$/, `allowed link: ${u}`);
});

test("2A: references stay out of the preset catalog and filter by text, category, status, pilot and prompt", () => {
  const refs = load(path.join(wb, "src/alds/references.ts"));
  const bridge = load(path.join(wb, "src/alds/bridge.ts"));
  assert.equal(refs.REFERENCES.length, refsDoc.items.length);
  assert.deepEqual(
    aldsCards.map((c) => c.id).sort(),
    [...ORIGINAL_PRESET_IDS, ...PILOT_PRESET_IDS, ...ADDED_PRESET_IDS].sort(),
    "the 16-preset library: the 11 original presets, the 3 Phase 2C pilots, the Water Drip background and the Impact Splash effect",
  );
  assert.ok(!bridge.CATALOG.some((i) => i.cardId.startsWith("ref-")), "no reference in the preset catalog");
  assert.ok(!Object.keys(CARDS).some((id) => id.startsWith("ref-")), "no reference is a card");
  const all = refs.searchReferences(refs.REFERENCES, {});
  assert.equal(all.length, refs.REFERENCES.length, "no filter = everything");
  const label = refs.searchReferences(refs.REFERENCES, { query: "LABEL" });
  assert.ok(label.some((r) => r.slug === "per-simmons-944727"), "text search is case-insensitive over title / techniques");
  assert.ok(refs.searchReferences(refs.REFERENCES, { query: "twoclipping" }).length >= 2, "search by creator");
  const prod = refs.searchReferences(refs.REFERENCES, { category: "product-ad" });
  assert.ok(prod.length && prod.every((r) => r.categories.includes("product-ad")));
  const tour = refs.searchReferences(refs.REFERENCES, { pilot: "screenshot-feature-tour", status: "pilot-candidate" });
  assert.ok(tour.length && tour.every((r) => r.informs === "screenshot-feature-tour"));
  const partial = refs.searchReferences(refs.REFERENCES, { prompt: "partial" });
  assert.ok(partial.length && partial.every((r) => r.prompt === "partial"));
  assert.equal(refs.searchReferences(refs.REFERENCES, { query: "no-such-technique-xyz" }).length, 0);
  for (const s of refs.REF_STATUSES) assert.ok(refs.REF_STATUS[s].label && refs.REF_STATUS[s].title, `status ${s} labelled`);
  for (const l of REF_LIMITS) assert.ok(refs.REF_LIMITATION[l], `limitation ${l} explained`);
});

test("2A: the References panel shows text and plain links only, opened in a new tab without referrer", () => {
  const src = fs.readFileSync(path.join(wb, "src/alds/ReferencesPanel.tsx"), "utf8");
  for (const bad of ["<img", "<iframe", "<video", "<audio", "<embed", "<object", "<source", "dangerouslySetInnerHTML", "fetch(", "new Image", "import(", "draggable", "onDragStart", "setDragPayload", "setPreview"])
    assert.ok(!src.includes(bad), `ReferencesPanel never uses ${bad}`);
  // the reference styles load nothing either (no background images, fonts or imports)
  const css = fs.readFileSync(path.join(wb, "src/styles.css"), "utf8");
  const refRules = css.match(/[^{}]*(alds-ref|s-reference|\.r-(pilot-candidate|covered|deferred|out-of-scope))[^{}]*\{[^}]*\}/g) ?? [];
  assert.ok(refRules.length >= 8, "reference styles found");
  for (const rule of refRules) assert.ok(!/url\(|@import/.test(rule), `reference style loads nothing: ${rule.trim().slice(0, 60)}`);
  const { ReferencesPanel } = load(path.join(wb, "src/alds/ReferencesPanel.tsx"));
  const html = renderToStaticMarkup(React.createElement(ReferencesPanel));
  assert.equal((html.match(/<article /g) ?? []).length, refsDoc.items.length, "one card per reference");
  assert.ok(!/<(img|iframe|video|audio|embed|object|source)\b/.test(html), "no media elements rendered");
  assert.ok(!/draggable="true"/.test(html), "nothing in the panel can be dragged onto the timeline");
  const anchors = html.match(/<a [^>]*>/g) ?? [];
  assert.ok(anchors.length >= refsDoc.items.length * 2, "creator and post links rendered");
  for (const a of anchors) {
    assert.match(a, /target="_blank"/, a);
    assert.match(a, /rel="noopener noreferrer nofollow"/, a);
    assert.match(a, /referrerPolicy="no-referrer"|referrerpolicy="no-referrer"/, a);
    assert.match(a, /href="https:\/\/(x\.com|skillry\.dev)\//, a);
  }
  assert.ok(html.includes("not presets"), "the panel says references are not presets");
});

// —— Phase 2B: disposable WebGL probe ——
test("2B: the WebGL probe is a hidden compatibility card, never a preset or library item", () => {
  const registry = load(path.join(wb, "src/cards/registry.ts"));
  const bridge = load(path.join(wb, "src/alds/bridge.ts"));
  const id = "x-alds-webgl-probe";
  assert.ok(registry.CARDS[id], "saved projects and exports can resolve the probe");
  assert.equal(registry.CARDS[id].alds, undefined, "no ALDS preset metadata");
  assert.ok(!registry.CARD_LIST.some((c) => c.id === id), "not offered in the library or Remotion Studio");
  assert.ok(!bridge.CATALOG.some((i) => i.cardId === id), "not in the ALDS preset catalog");
  const project = JSON.parse(fs.readFileSync(path.join(repo, "alds/experiments/webgl-feasibility/probe-project.json"), "utf8"));
  assert.deepEqual(project.tracks.flatMap((t) => t.clips.map((c) => c.cardId)), [id], "probe project holds only the probe clip");
  const src = fs.readFileSync(path.join(repo, "alds/experiments/webgl-feasibility/card.tsx"), "utf8");
  assert.match(src, /import\("\.\/LabelWrapProbe"\)/, "Three.js scene is loaded on demand");
  assert.ok(!/from "\.\/LabelWrapProbe"/.test(src.replace(/import type[^\n]+\n/g, "")), "no static import of the Three.js scene");
});

test("2B: the probe scene is a pure function of the frame and only loads uploaded labels", () => {
  const raw = fs.readFileSync(path.join(repo, "alds/experiments/webgl-feasibility/LabelWrapProbe.tsx"), "utf8");
  const code = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, ""); // comments mention what is not used
  for (const bad of ["Math.random", "Date.now", "new Date", "useFrame", "setTimeout", "setInterval", "requestAnimationFrame", "clock."])
    assert.ok(!code.includes(bad), `no ${bad} in the scene`);
  // performance.now() is only the timestamp handed to advance(); no material or transform reads time
  assert.deepEqual(code.match(/performance\.now\(\)/g), ["performance.now()"]);
  assert.match(code, /advance\(performance\.now\(\)\)/);
  assert.match(code, /if \(!isLocalAsset\(src\)\)/, "a label that is not an uploaded file stops the render");
});

// —— Phase 2C: pilots in the library, three new demo commercials and their brand profiles ——
const sha256 = (s) => createHash("sha256").update(s).digest("hex");
const NEW_COMMERCIALS = {
  "sneaker-foam": { hero: "alds-reveal-dual-layer", heroKey: "headline", profile: "Foamwell", client: "foamwell.json" },
  "querra-analytics": { hero: "alds-callout-screenshot-tour", heroKey: "headline", profile: "Querra", client: "querra.json" },
  "wavelet-sparkling": { hero: "alds-pack-label-wrap", heroKey: "name", profile: "Wavelet", client: "wavelet.json" },
};
const commercial = (id) => alds.ALDS_COMMERCIALS.find((c) => c.id === id);
const allClips = (p) => p.tracks.flatMap((t) => t.clips);

// sha256 of JSON.stringify(build()) for the original three, computed from the committed version
// (git show 1f2c1c7:alds/src/commercials/index.ts). Adding commercials must not change these.
const ORIGINAL_COMMERCIAL_SHA256 = {
  tote: "c4b071eab91300a1bd209bc5417be43ea4bc1585e6d42081364fb5033628a00c",
  "power-puck": "e1d6e1b6f246aefe43b0df7ca9281546b9e3272672f8a274cd82cfc293bac8f7",
  "studio-service": "ef595291fe9c96cd65da57355b28a30330ddcc9e12c8482a1144c37db491dbf8",
};

test("2C: the three original demo commercials are byte-for-byte unchanged and stay first", () => {
  assert.deepEqual(alds.ALDS_COMMERCIALS.map((c) => c.id), [...Object.keys(ORIGINAL_COMMERCIAL_SHA256), ...Object.keys(NEW_COMMERCIALS)]);
  for (const [id, hash] of Object.entries(ORIGINAL_COMMERCIAL_SHA256)) assert.equal(sha256(JSON.stringify(commercial(id).build())), hash, `${id} is unchanged`);
});

test("2C: each new commercial is a 12–18 s ad on its own example brand, with its pilot as the hero", async () => {
  const { projectUsesWebgl } = await import(pathToFileURL(path.join(wb, "scripts/render-slots.mjs")).href);
  for (const [id, want] of Object.entries(NEW_COMMERCIALS)) {
    const c = commercial(id);
    const p = c.build();
    const secs = alds.commercialEnd(p) / p.fps;
    assert.ok(secs >= 12 && secs <= 18, `${id}: ${secs} s`);
    const shots = p.tracks.find((t) => t.name === "Shots").clips;
    assert.ok(shots.length >= 3, `${id}: at least three shots`);
    assert.ok(shots.some((s) => s.cardId === want.hero), `${id}: ${want.hero} is in the cut`);
    const heroSecs = shots.filter((s) => s.cardId === want.hero).reduce((a, s) => a + s.duration, 0) / p.fps;
    assert.ok(heroSecs >= Math.max(...shots.filter((s) => s.cardId !== want.hero).map((s) => s.duration)) / p.fps, `${id}: the pilot has the longest screen time`);
    assert.ok(p.tracks.find((t) => t.name === "Transitions").clips.length >= 2, `${id}: transitions`);
    const client = JSON.parse(fs.readFileSync(path.join(repo, "alds/config/clients", want.client), "utf8"));
    assert.equal(p.brandProfile, want.profile);
    assert.equal(client.name, want.profile);
    assert.deepEqual(p.brand, client.overrides, `${id}: the project carries the client overrides`);
    assert.equal(p.background, client.overrides.background);
    assert.equal(projectUsesWebgl(p), want.hero === "alds-pack-label-wrap", `${id}: WebGL render policy applies only to the Label-Wrap demo`);
  }
});

test("2C: new commercials survive a JSON round trip (Export JSON / Import JSON) and build deterministically", () => {
  for (const id of Object.keys(NEW_COMMERCIALS)) {
    const p = commercial(id).build();
    const text = JSON.stringify(p);
    assert.ok(!/NaN|Infinity|undefined/.test(text), `${id}: only JSON values`);
    assert.deepEqual(JSON.parse(text), p, `${id}: round trip`);
    assert.equal(JSON.stringify(commercial(id).build()), text, `${id}: same project every build`);
  }
});

// The real Workbench store (zustand) in node: Import JSON is App.importJson → setProject; the ALDS panel uses openAldsCommercial.
test("2C: new commercials import into the Workbench store unchanged, and Undo restores an edited pilot prop", () => {
  const { store } = bootStore({ saved: null, search: "" });
  const st = () => store.useStore.getState();
  const heroOf = (p, cardId) => allClips(p).find((c) => c.cardId === cardId);
  for (const [id, want] of Object.entries(NEW_COMMERCIALS)) {
    const built = commercial(id).build();
    st().setProject(JSON.parse(JSON.stringify(built))); // Import JSON
    assert.deepEqual(st().project, built, `${id}: imported unchanged`);
    const hero = heroOf(st().project, want.hero);
    const before = hero.props[want.heroKey];
    assert.equal(typeof before, "string");
    st().commit(); // the Inspector commits once per edit gesture
    st().updateClipProps(hero.id, { [want.heroKey]: "Edited in the Inspector" });
    assert.equal(heroOf(st().project, want.hero).props[want.heroKey], "Edited in the Inspector");
    st().undo();
    assert.equal(heroOf(st().project, want.hero).props[want.heroKey], before, `${id}: Undo restores the pilot prop`);
    assert.deepEqual(st().project, built, `${id}: Undo restores the imported project exactly`);
    st().redo();
    assert.equal(heroOf(st().project, want.hero).props[want.heroKey], "Edited in the Inspector", `${id}: Redo`);
    assert.equal(store.openAldsCommercial(id, () => true), true, `${id}: opens from the ALDS panel`);
    assert.deepEqual(st().project, built, `${id}: the panel opens the same project`);
    st().undo();
    assert.equal(heroOf(st().project, want.hero).props[want.heroKey], "Edited in the Inspector", `${id}: the previous project is one Undo away`);
  }
});

// WCAG contrast ratio of two #rrggbb colours.
const contrast = (a, b) => {
  const lum = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, bl] = [16, 8, 0].map((s) => ((n >> s) & 255) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

test("2C: the new example brand profiles are listed after Tessel and Kilo, valid, legible and have a small local logo", () => {
  const profiles = load(path.join(wb, "src/alds/profiles.ts"));
  assert.deepEqual(profiles.EXAMPLE_PROFILES.map((p) => p.name), ["Tessel Goods", "Kilo Labs", "Foamwell", "Querra", "Wavelet"]);
  for (const [id, want] of Object.entries(NEW_COMMERCIALS)) {
    const o = JSON.parse(fs.readFileSync(path.join(repo, "alds/config/clients", want.client), "utf8")).overrides;
    const listed = profiles.EXAMPLE_PROFILES.find((p) => p.name === want.profile);
    assert.deepEqual(alds.resolveBrand(listed.overrides), alds.resolveBrand(o), `${want.profile}: listed profile = client file`);
    assert.deepEqual(alds.resolveBrand(commercial(id).build().brand), alds.resolveBrand(o), `${id}: commercial uses the profile`);
    for (const k of ["displayFont", "bodyFont"]) assert.ok(alds.FONT_FAMILIES.includes(o[k]), `${want.profile}: bundled ${k}`);
    // legible everywhere a preset puts these colours together (AA for text, AAA-level for body text on the backdrop)
    for (const [fg, bg, min] of [["text", "background", 7], ["text", "surface", 7], ["muted", "background", 4.5], ["muted", "surface", 4.5], ["accent", "background", 4.5], ["accent", "surface", 4.5], ["accentText", "accent", 4.5]])
      assert.ok(contrast(o[fg], o[bg]) >= min, `${want.profile}: ${fg} on ${bg} contrast ${contrast(o[fg], o[bg]).toFixed(2)} ≥ ${min}`);
    assert.ok(alds.isLocalAsset(o.logo) && /^alds\/clients\/[\w-]+\.svg$/.test(o.logo), `${want.profile}: local logo`);
    const svg = fs.readFileSync(path.join(repo, "alds/public", o.logo.replace(/^alds\//, "")), "utf8");
    assert.ok(Buffer.byteLength(svg) < 20 * 1024, `${want.profile}: logo under 20 KB`);
    assert.match(svg, /^<svg [^>]*viewBox="0 0 240 240"/);
    assert.ok(!/<(image|script|foreignObject|text)\b|href=|url\(http|@import/i.test(svg), `${want.profile}: self-contained vector logo`);
  }
});

// —— the three pilot presets ——
const PILOT_META = {
  "alds-reveal-dual-layer": { file: "dual-layer-reveal.tsx", category: "ALDS · Product reveal", group: "reveal", formats: ["9:16", "4:5", "1:1"] },
  "alds-callout-screenshot-tour": { file: "screenshot-tour.tsx", category: "ALDS · Feature callout", group: "callout", formats: ["9:16", "4:5", "16:9", "1:1"] },
  "alds-pack-label-wrap": { file: "label-wrap.tsx", category: "ALDS · Product reveal", group: "reveal", formats: ["9:16", "4:5", "16:9", "1:1"], webgl: true },
};

test("2C: pilot card metadata (category, formats, duration prop, WebGL flag on Label-Wrap only)", () => {
  for (const [id, want] of Object.entries(PILOT_META)) {
    const card = alds.ALDS_CARDS.find((c) => c.id === id);
    assert.ok(card && CARDS[id]?.alds, `${id} is registered`);
    assert.equal(card.category, want.category, `${id}: category`);
    assert.equal(card.alds.category, want.group, `${id}: catalog group`);
    assert.deepEqual(card.alds.formats, want.formats, `${id}: formats`);
    assert.equal(card.durationProp, "duration", `${id}: clip length reaches the preset`);
    assert.equal(card.accent, "#2BAEB0");
    assert.equal(card.alds.webgl === true, !!want.webgl, `${id}: webgl flag`);
    assert.match(fs.readFileSync(path.join(repo, "alds/src/presets", want.file), "utf8"), new RegExp(`^\\s*id: "${id}",$`, "m"), `${id}: verify-presets can find the id`);
  }
  assert.deepEqual(aldsCards.filter((c) => c.alds.webgl).map((c) => c.id), ["alds-pack-label-wrap"], "no other preset is flagged WebGL");
});

/** A preset component rendered with react-dom/server at one frame (stubbed "remotion"). Its props are built
 *  like the Workbench's: schema defaults, then the clip's props (bridge.cardProps), then the clip length. */
const aldsBridge = load(path.join(wb, "src/alds/bridge.ts"));
const renderPreset = (card, file, comp, props, { frame, dur, w = 1080, h = 1920, rendering = false, mocks = {} }) => {
  const { stub, calls } = remotionStub(rendering);
  Object.assign(stub, { useCurrentFrame: () => frame, useVideoConfig: () => ({ width: w, height: h, fps: 30, durationInFrames: dur, id: "t", defaultProps: {}, props: {} }) });
  const mod = makeLoader({ mocks: { remotion: stub, ...mocks } })(path.join(wb, `alds-lib/src/presets/${file}`));
  let html = "";
  let thrown = null;
  try {
    html = renderToStaticMarkup(React.createElement(mod[comp], aldsBridge.cardProps(CARDS[card], {}, props)));
  } catch (e) {
    thrown = e;
  }
  return { html, thrown, calls };
};
const textOf = (html) => html.replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
// The Three.js canvas is replaced by an empty element: node has no WebGL. The scene's DOM layer
// (background, type, guides) and its prop coercion run for real.
const NO_WEBGL = { "@remotion/three": { ThreeCanvas: () => null }, "@react-three/fiber": { useThree: () => undefined } };

test("2C: Dual-Layer Reveal and Screenshot Tour draw their default headline", () => {
  const dl = renderPreset("alds-reveal-dual-layer", "dual-layer-reveal.tsx", "DualLayerReveal", { duration: 150 }, { frame: 120, dur: 150 });
  assert.equal(dl.thrown, null, String(dl.thrown));
  assert.match(textOf(dl.html), /Ten minutes to box-fresh\./);
  assert.match(textOf(dl.html), /BEFORE.*AFTER|AFTER.*BEFORE/, "layer labels");
  assert.match(dl.html, /src="\/alds\/demo\/dual-layer\/sneaker-before\.svg"/);
  assert.match(dl.html, /src="\/alds\/demo\/dual-layer\/sneaker-after\.svg"/);
  const st = renderPreset("alds-callout-screenshot-tour", "screenshot-tour.tsx", "ScreenshotTour", { duration: 420 }, { frame: 30, dur: 420 });
  assert.equal(st.thrown, null, String(st.thrown));
  assert.match(textOf(st.html), /Ask your data anything\./);
  assert.match(st.html, /src="\/alds\/demo\/screenshot-tour\/querra-dashboard\.svg"/);
  assert.ok(st.calls.delay.some((l) => /screenshot size/.test(l)), "the first frame waits for the screenshot's pixel size");
});

test("2C: an empty required image stops a render with a message naming the field", () => {
  const dl = renderPreset("alds-reveal-dual-layer", "dual-layer-reveal.tsx", "DualLayerReveal", { duration: 150, imageB: "" }, { frame: 60, dur: 150, rendering: true });
  assert.equal(dl.calls.cancel.length, 1, "Dual-Layer Reveal cancels the render");
  assert.match(dl.calls.cancel[0], /"imageB"/);
  assert.match(dl.calls.cancel[0], /empty/i);
  const st = renderPreset("alds-callout-screenshot-tour", "screenshot-tour.tsx", "ScreenshotTour", { duration: 420, screenshot: "" }, { frame: 60, dur: 420, rendering: true });
  assert.equal(st.calls.cancel.length, 1, "Screenshot Tour cancels the render");
  assert.match(st.calls.cancel[0], /"screenshot"/);
  assert.match(st.calls.cancel[0], /empty/i);
  // the live preview keeps an editing slot instead
  const preview = renderPreset("alds-reveal-dual-layer", "dual-layer-reveal.tsx", "DualLayerReveal", { duration: 150, imageB: "" }, { frame: 60, dur: 150 });
  assert.equal(preview.thrown, null);
  assert.deepEqual(preview.calls.cancel, []);
});

test("2C: garbage props (strings for numbers, out-of-range numbers, unknown options) never throw or reach a style", () => {
  const junk = { kicker: 42, sub: {}, exit: "explode", exitDur: "slow", delay: -9, inDur: 1e9, stagger: Infinity, ease: "bouncy", textColor: "rgb(0,0,0)", bgColor: "#12", size: 99, textPos: "middle", align: "justify" };
  const dualJunk = {
    ...junk, headline: null, direction: "sideways", tilt: "steep", revealStart: -500, revealLen: 1e9, holdAt: "half", sweep: "yes", softness: NaN, originX: Infinity, originY: -Infinity,
    zoomA: "2x", zoomB: 0, focusAX: 400, focusBY: -3, fitA: "fill", tintA: "teal", tintAmtA: 5, depthA: "deep", depthB: 7, textNudge: "up", scrim: -3, labels: "on", labelA: 7,
    dividerWidth: 1e6, handlePos: -40, revealEase: "springy", push: "far", depthBlur: -1, liftShadow: 9, textDepth: "behind",
  };
  const tourJunk = {
    ...junk, headline: 5, outro: [], aspect: "21:9", frame: "tablet", frameTheme: "neon", zoom: -1, maxZoom: 1e9, drift: "x", pullBack: "no", dim: 7, blur: -3, glow: 1, cardPos: "left",
    counter: "true", textSize: 0, s1Title: 5, s1X: 1e9, s1Y: -50, s1W: "wide", s1H: NaN, s1Click: "yes", s1ClickX: 900, s2Title: "", s3Title: "Long ".repeat(80), s4Title: "Fourth",
    s4X: 99, s4W: 50, entrance: "spin", hlColor: 12, url: null, showBg: "no",
  };
  const wrapJunk = {
    ...junk, labelFit: "squash", shape: "bottle", diameter: "wide", bodyHeight: 1e9, coverage: -20, bodyColor: "red", lidColor: 5, finish: "chrome", showBg: "yes", glowColor: null, glow: 9,
    shadow: "on", keyLight: -5, lightSide: "top", rimColor: [], rimLight: NaN, turns: "many", restAngle: 1e9, spinDur: 0, spinEase: "snappy", drift: -50, entrance: "teleport", float: 7,
    tilt: 90, posY: 1e5, dolly: 2, camAngle: "drone", showText: "true", name: {}, camera: "x",
    zoomMove: "wobble", zoomAmount: "far", zoomPeak: 1e9, zoomHold: -5,
  };
  const cases = [
    ...["wipe", "iris", "split", "lift", "zigzag"].map((style) => ["alds-reveal-dual-layer", "dual-layer-reveal.tsx", "DualLayerReveal", { ...dualJunk, style }, 150]),
    ["alds-callout-screenshot-tour", "screenshot-tour.tsx", "ScreenshotTour", tourJunk, 420],
    ["alds-callout-screenshot-tour", "screenshot-tour.tsx", "ScreenshotTour", { ...tourJunk, aspect: "9:19.5", frame: "phone", screenshot: "alds/demo/screenshot-tour/querra-mobile.svg" }, 420],
    ["alds-pack-label-wrap", "label-wrap-scene.tsx", "LabelWrapScene", wrapJunk, 150],
  ];
  for (const [card, file, comp, props, dur] of cases)
    for (const duration of [dur, "long", -30])
      for (const frame of [0, Math.round(dur / 2), dur - 1])
        for (const [w, h] of [[1080, 1920], [1920, 1080]]) {
          const r = renderPreset(card, file, comp, { ...props, duration }, { frame, dur, w, h, mocks: NO_WEBGL });
          const where = `${comp} ${props.style ?? ""} ${w}x${h} frame ${frame} duration ${duration}`;
          assert.equal(r.thrown, null, `${where}: ${r.thrown}`);
          assert.ok(r.html.length > 1000, `${where}: the frame is drawn`);
          assert.ok(!/NaN|Infinity/.test(r.html), `${where}: no NaN / Infinity in the markup`);
          assert.ok(!/explode|bouncy|sideways|teleport|wobble|rgb\(0,0,0\)/.test(r.html), `${where}: unknown option values are not used`);
        }
});

test("2C: Label-Wrap's card is a light wrapper: Three.js loads only with its scene, on demand", () => {
  const src = fs.readFileSync(path.join(repo, "alds/src/presets/label-wrap.tsx"), "utf8");
  const statics = [...src.matchAll(/^\s*import\s+(?!type\b)[^;]*?\bfrom\s+"([^"]+)"/gm)].map((m) => m[1]);
  for (const heavy of ["three", "@react-three/fiber", "@remotion/three", "./label-wrap-scene"]) assert.ok(!statics.includes(heavy), `label-wrap.tsx does not import ${heavy} statically`);
  assert.match(src, /import\("\.\/label-wrap-scene"\)/, "the scene is a dynamic import");
  // loading the card, and the whole preset registry, never touches Three.js
  const trap = {};
  for (const spec of ["three", "@react-three/fiber", "@remotion/three"])
    Object.defineProperty(trap, spec, { enumerable: true, get: () => assert.fail(`${spec} was loaded with the preset registry`) });
  const strict = makeLoader({ mocks: trap });
  assert.equal(strict(path.join(wb, "alds-lib/src/presets/label-wrap.tsx")).labelWrapCard.id, "alds-pack-label-wrap");
  assert.ok(strict(path.join(wb, "alds-lib/src/index.ts")).ALDS_CARDS.some((c) => c.id === "alds-pack-label-wrap"));
});

test("2C: the Label-Wrap scene is a pure function of the frame, takes uploaded labels only and guards blank / lost WebGL", () => {
  // the scene and its guard functions (label-wrap-guards.ts); the comments name what is not used
  const read = (f) => fs.readFileSync(path.join(repo, "alds/src/presets", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  const scene = read("label-wrap-scene.tsx");
  const code = scene + read("label-wrap-guards.ts");
  for (const bad of ["Math.random", "Date.now", "new Date", "setTimeout", "setInterval", "requestAnimationFrame", "clock."]) assert.ok(!code.includes(bad), `no ${bad} in the scene`);
  assert.doesNotMatch(code, /\buseFrame\s*\(/, "no useFrame render loop");
  assert.match(code, /frameloop="never"/, "the canvas never runs its own loop");
  // performance.now() is only the timestamp handed to advance(); no pose, light or material reads time
  assert.deepEqual(code.match(/performance\.now\(\)/g), ["performance.now()"]);
  assert.match(code, /advance\(performance\.now\(\)\)/);
  assert.match(code, /import \{[^}]*\bisLocalAsset\b[^}]*\} from "\.\.\/brand"/);
  assert.match(code, /if \(!isLocalAsset\(src\)\)/, "a label that is not an uploaded local file stops the render");
  assert.match(code, /\.readPixels\(/, "blank-canvas guard reads the drawn pixels back");
  assert.match(code, /preserveDrawingBuffer: true/);
  assert.match(code, /addEventListener\("webglcontextlost"/, "a lost WebGL context is handled");
  assert.match(code, /cancelRender\(/);
  // the scene acts on the guards' verdicts (unit-tested below)
  assert.match(scene, /const problem = labelProblem\(src\);\s*if \(problem\) \{\s*fail\(problem\);\s*return;/, "a rejected label stops before anything loads");
  assert.match(scene, /bodyMissingAt\(points, ctx\.drawingBufferWidth, ctx\.drawingBufferHeight/);
});

test("2C: Label-Wrap safeguards decide from plain values: label check, blank-canvas verdict, WebGL messages", () => {
  const g = load(path.join(wb, "alds-lib/src/presets/label-wrap-guards.ts"));
  // SAFEGUARD 3: only an uploaded local file is loaded; anything else stops with a message naming the field
  for (const ok of ["alds/demo/label-wrap/sparkling-yuzu-can.svg", "uploads/my-label.png"]) assert.equal(g.labelProblem(ok), null, ok);
  for (const [bad, why] of [
    ["", /is empty\. Upload a wrap-around label image/],
    [undefined, /is empty/],
    [null, /is empty/],
    ["https://cdn.example/label.png", /is set to "https:\/\/cdn\.example\/label\.png", which is not a local image/],
    ["/abs/label.png", /not a local image/],
    ["../label.png", /not a local image/],
    [42, /is set to "42"/],
  ]) {
    const m = g.labelProblem(bad);
    assert.match(m, /^ALDS: the "Label artwork" field of Label-Wrap Pack Shot /, String(bad));
    assert.match(m, why, String(bad));
  }
  assert.match(g.labelLoadError("uploads/x.png"), /^ALDS: the label artwork "uploads\/x\.png" \("Label artwork" field of Label-Wrap Pack Shot\) could not be loaded/);

  // SAFEGUARD 6: the verdict from an RGBA drawing buffer (8 × 8, origin bottom left, as readPixels)
  const W = 8;
  const H = 8;
  const buffer = (...drawn) => {
    const b = new Uint8Array(W * H * 4);
    for (const [x, y] of drawn) b[(y * W + x) * 4 + 3] = 255;
    return b;
  };
  const reads = [];
  const alphaAt = (b) => (x, y) => (reads.push([x, y]), b[(y * W + x) * 4 + 3]);
  const probes = [{ x: 0, y: 0, z: 0.5 }, { x: 0, y: 0.5, z: 0.5 }, { x: 0, y: -0.5, z: 0.5 }]; // centre, above, below
  assert.equal(g.bodyMissingAt(probes, W, H, alphaAt(buffer())), true, "transparent at every probe: the package was not drawn");
  reads.length = 0;
  assert.equal(g.bodyMissingAt(probes, W, H, alphaAt(buffer([4, 4]))), false, "drawn at the centre");
  assert.deepEqual(reads, [[4, 4]], "reading stops at the first drawn pixel");
  assert.equal(g.bodyMissingAt(probes, W, H, alphaAt(buffer([4, 2]))), false, "a drawn pixel at any probe counts");
  const outside = [{ x: 1.5, y: 0, z: 0.5 }, { x: 0, y: -0.99, z: 0.5 }, { x: 0, y: 0, z: 1.2 }];
  assert.equal(g.bodyMissingAt(outside, W, H, alphaAt(buffer([4, 4]))), null, "off-screen or beyond the far plane: no verdict");
  assert.equal(g.bodyMissingAt([outside[2], probes[0]], W, H, alphaAt(buffer())), true, "a skipped point does not hide a blank frame");

  // SAFEGUARD 4, 5, 6: messages
  for (const e of [new Error("Error creating WebGL context."), "THREE.WebGLRenderer: Context Lost.", new Error("GPU process isn't usable")]) {
    const m = g.sceneMessage(e);
    assert.match(m, /^ALDS: WebGL is not available in this render browser, so Label-Wrap Pack Shot cannot draw its 3D package/, String(e));
    assert.match(m, /--gl=angle.*--gl=swangle/);
  }
  assert.equal(g.sceneMessage(new Error("bad geometry")), "ALDS: Label-Wrap Pack Shot could not draw its 3D scene (bad geometry). Check the packaging and label settings, then export again.");
  assert.ok(g.webglMessage(new Error("x".repeat(500))).length < 600, "the reason is shortened");
  assert.match(g.contextLostMessage(false), /lost its WebGL context.*Reload the preview/);
  assert.doesNotMatch(g.contextLostMessage(true), /Reload the preview/, "a render is cancelled: nothing to reload");
  assert.match(g.blankFrameMessage(37), /^ALDS: the 3D package was not drawn at frame 37 of Label-Wrap Pack Shot/);
});

// Review fix: Label-Wrap sized its name for 0.56 em per character with no line limit, so a long or upper-case
// name in a wide face (Montserrat) wrapped to three lines and pushed the block into the 9:16 caption zone.
test("2C: Label-Wrap clamps name and detail to two lines and keeps the text block inside the safe area", () => {
  const layout = load(path.join(wb, "alds-lib/src/layout.ts"));
  const NAME = "EXTRA SPARKLING YUZU & LIME SELTZER"; // 35 characters, upper case
  const SUB = "Zero sugar · 330 ml · Natural yuzu and lime flavour with a squeeze of grapefruit · $2.49 each, 4 for $8.99";
  const css = (html, key, prop) => {
    const m = html.match(new RegExp(`data-alds-field="${key}" style="([^"]*)"`));
    assert.ok(m, `${key} found`);
    return new RegExp(`(?:^|;)${prop}:([^;]+)`).exec(m[1])?.[1];
  };
  for (const [w, h] of [[1080, 1920], [1080, 1350]])
    for (const textPos of ["bottom", "top"])
      for (const brand of [{}, { displayFont: "Montserrat", bodyFont: "Montserrat" }]) {
        const where = `${w}x${h} ${textPos} ${brand.displayFont ?? "default fonts"}`;
        const { stub } = remotionStub(false);
        Object.assign(stub, { useCurrentFrame: () => 140, useVideoConfig: () => ({ width: w, height: h, fps: 30, durationInFrames: 150, id: "t", defaultProps: {}, props: {} }) });
        const mod = makeLoader({ mocks: { remotion: stub, ...NO_WEBGL } })(path.join(wb, "alds-lib/src/presets/label-wrap-scene.tsx"));
        const props = { ...aldsBridge.cardProps(CARDS["alds-pack-label-wrap"], {}, { duration: 150, textPos, name: NAME, sub: SUB }), brand };
        const html = renderToStaticMarkup(React.createElement(mod.LabelWrapScene, props));
        const u = Math.min(w, h) / 1080;
        const safe = layout.safeInsets(w, h);
        const top = Number(/<div style="position:absolute;left:[\d.]+px;right:[\d.]+px;top:(-?[\d.]+)px;text-align:center">/.exec(html)?.[1]);
        assert.ok(Number.isFinite(top), `${where}: text block found`);
        const px = (key) => Number(/\d+ ([\d.]+)px\//.exec(css(html, key, "font"))[1]);
        const nameLines = Number(css(html, "name", "-webkit-line-clamp"));
        const subLines = Number(css(html, "sub", "-webkit-line-clamp"));
        assert.equal(nameLines, 2, `${where}: the long name is set on two clamped lines`);
        assert.equal(subLines, 2, `${where}: the detail line is clamped to two lines`);
        assert.ok(px("name") >= 44 * u - 0.01, `${where}: the name stays at a readable size (${px("name")} px)`);
        // the block as drawn: kicker line, the name's mask padding (10u + 12u) and lines, the detail lines
        const blockH = px("kicker") * 1.3 + 22 * u + px("name") * 1.05 * nameLines + px("sub") * 1.35 * subLines;
        assert.ok(top >= safe.top - 0.5, `${where}: block top ${top.toFixed(0)} ≥ safe top ${safe.top.toFixed(0)}`);
        assert.ok(top + blockH <= h - safe.bottom + 0.5, `${where}: block bottom ${(top + blockH).toFixed(0)} ≤ ${(h - safe.bottom).toFixed(0)}`);
      }
});

// Review fix: a ±20 % nudge moved the block up to 384 px past the top or bottom edge of the safe area. The
// un-nudged top and bottom positions are the edges of the text zone, so every nudged block must lie between them.
test("2C: Dual-Layer Reveal's text nudge never moves the block into the top or bottom UI zone", () => {
  const layout = load(path.join(wb, "alds-lib/src/layout.ts"));
  const safe = layout.safeInsets(1080, 1920);
  const topOf = (textPos, textNudge) => {
    const r = renderPreset("alds-reveal-dual-layer", "dual-layer-reveal.tsx", "DualLayerReveal", { duration: 150, textPos, textNudge }, { frame: 120, dur: 150 });
    assert.equal(r.thrown, null, String(r.thrown));
    const top = Number(/<div style="position:absolute;left:[\d.]+px;width:[\d.]+px;top:(-?[\d.]+)px;text-align:center">/.exec(r.html)?.[1]);
    assert.ok(Number.isFinite(top), `${textPos} ${textNudge}: text block found`);
    return top;
  };
  const highest = topOf("top", 0); // the block at the top of the text zone
  const lowest = topOf("bottom", 0); // the block ending at the bottom of the text zone
  assert.ok(highest >= safe.top && lowest > highest);
  assert.equal(topOf("top", -20), highest, "nudged up from the top: stays at the top of the safe area");
  assert.equal(topOf("bottom", 20), lowest, "nudged down from the bottom: stays above the caption zone");
  assert.ok(topOf("top", 20) > highest && topOf("bottom", -20) < lowest, "nudges inside the zone still move the block");
  for (const n of [-20, 20]) {
    const c = topOf("center", n);
    assert.ok(c >= highest && c <= lowest, `centre ${n}: ${c} within [${highest}, ${lowest}]`);
  }
});

test("2C: the Wavelet commercial's summary names the camera angle its pack shots use", () => {
  const c = commercial("wavelet-sparkling");
  const angles = allClips(c.build()).filter((k) => k.cardId === "alds-pack-label-wrap").map((k) => k.props.camAngle ?? "above");
  for (const [word, angle] of [["low", "low"], ["high", "high"], ["eye", "eye"]])
    if (new RegExp(`\\b${word}\\b`, "i").test(c.summary)) assert.ok(angles.includes(angle), `the summary says "${word}" but the pack shots use ${angles.join(", ")}`);
  assert.match(c.summary, /\bhigh angle\b/);
});

// —— Water Drip background (added after Phase 2C) ——
const dripAt = (props, frame, { w = 1080, h = 1920 } = {}) =>
  renderPreset("alds-bg-water-drip", "water-drip.tsx", "WaterDrip", { duration: 120, ...props }, { frame, dur: 120, w, h });

test("Water Drip: a pure function of the frame whose water moves, and every water control changes the drawing", () => {
  const card = CARDS["alds-bg-water-drip"];
  assert.equal(card.alds.category, "background");
  assert.equal(card.durationProp, "duration");
  assert.ok(!card.alds.webgl, "SVG and CSS only");
  const a = dripAt({}, 45);
  assert.equal(a.thrown, null, String(a.thrown));
  assert.equal(dripAt({}, 45).html, a.html, "the same frame draws the same markup (no Math.random, no clock)");
  assert.notEqual(dripAt({}, 46).html, a.html, "the next frame differs: the water moves");
  assert.notEqual(dripAt({ seed: 2 }, 45).html, a.html, "Variation gives another arrangement");
  const drops = (html) => (html.match(/<ellipse/g) ?? []).length;
  assert.ok(drops(a.html) > 100, `the default glass carries drops (${drops(a.html)})`);
  assert.equal(drops(dripAt({ density: 0, runners: 0, drips: 0 }, 45).html), 0, "condensation, running drops and drips off: no drops");
  for (const [key, value] of [["density", 0.2], ["runners", 0], ["drips", 0], ["dropSize", 1.5], ["speed", 2], ["focus", 0], ["bokeh", 0], ["pool", 0.6], ["sweep", false], ["push", 0]])
    assert.notEqual(dripAt({ [key]: value }, 45).html, a.html, `${key} changes the frame`);
});

test("Water Drip: garbage props never throw or reach the markup, at 9:16, 16:9, 1:1 and 4:5", () => {
  const junk = {
    base: 5, glow: "teal", glowStrength: "max", glowY: 1e9, grain: NaN, density: -3, runners: "many", drips: 1e6, dropSize: 0, speed: Infinity, focus: -Infinity,
    seed: "x", light: [], shine: 1e9, sweep: "yes", bokeh: {}, pool: 9, poolY: -40, push: 5,
    zoomMove: "wobble", zoomAmount: Infinity, zoomPeak: NaN, zoomHold: "long",
  };
  for (const duration of [120, "long", -30])
    for (const frame of [0, 60, 119])
      for (const [w, h] of [[1080, 1920], [1920, 1080], [1080, 1080], [1080, 1350]]) {
        const r = dripAt({ ...junk, duration }, frame, { w, h });
        const where = `${w}x${h} frame ${frame} duration ${duration}`;
        assert.equal(r.thrown, null, `${where}: ${r.thrown}`);
        assert.ok(r.html.length > 1000, `${where}: the frame is drawn`);
        assert.ok(!/NaN|Infinity|teal|wobble/.test(r.html), `${where}: no NaN / Infinity / unknown value in the markup`);
      }
});

// —— the ALDS zero can-spin project (alds/projects/alds-zero-can-spin.json, opened with Import JSON) ——
test("ALDS zero project: a 4 s 9:16 project whose clips use registered cards, real fields and a local label", async () => {
  const { projectUsesWebgl } = await import(pathToFileURL(path.join(wb, "scripts/render-slots.mjs")).href);
  const p = JSON.parse(fs.readFileSync(path.join(repo, "alds/projects/alds-zero-can-spin.json"), "utf8"));
  assert.deepEqual([p.width, p.height, p.fps], [1080, 1920, 30]);
  assert.ok(Array.isArray(p.tracks), "Import JSON accepts it");
  assert.equal(alds.commercialEnd(p), 120, "4 seconds");
  assert.equal(projectUsesWebgl(p), true, "renders under the WebGL policy (one tab)");
  for (const clip of allClips(p)) {
    const card = CARDS[clip.cardId];
    for (const k of ["id", "cardId", "start", "duration", "inOffset", "speed", "opacity", "scale", "x", "y", "props"]) assert.ok(k in clip, `${clip.id}.${k}`);
    if (card?.kind === "audio") continue; // the SFX tracks, checked in "ALDS zero sound" below
    assert.ok(card?.alds, `${clip.id}: ${clip.cardId} is an ALDS preset`);
    const fields = new Map(card.schema.map((f) => [f.key, f]));
    for (const [key, value] of Object.entries(clip.props)) {
      const f = fields.get(key);
      assert.ok(f, `${clip.id}: "${key}" is a field of ${card.name}`);
      if (f.type === "select") assert.ok(f.options.some((o) => o.value === value), `${clip.id}.${key}: ${value} is an option`);
      if (f.type === "slider") assert.ok(value >= f.min && value <= f.max, `${clip.id}.${key}: ${value} in range`);
      if (f.type === "image") assert.ok(fs.existsSync(path.join(repo, "alds/public", value.replace(/^alds\//, ""))), `${clip.id}.${key}: ${value} exists`);
    }
  }
  const can = allClips(p).find((c) => c.cardId === "alds-pack-label-wrap");
  const water = allClips(p).find((c) => c.cardId === "alds-bg-water-drip");
  assert.ok(p.tracks.findIndex((t) => t.clips.includes(can)) < p.tracks.findIndex((t) => t.clips.includes(water)), "the can is above the water");
  assert.equal(can.props.showBg, false, "the can's own backdrop is off, so the water shows");
  for (const k of ["zoomMove", "zoomPeak", "zoomHold"]) assert.equal(can.props[k], water.props[k], `${k}: the can and the water zoom as one camera`);
  assert.equal(can.props.zoomMove, "in-out");
  assert.ok(water.props.zoomAmount > 1 && water.props.zoomAmount < can.props.zoomAmount, "the water zooms less than the can (depth)");
  assert.equal([can.start, can.duration].join(), [water.start, water.duration].join(), "same clip timing, so the turning point is the same frame");
});

// —— zoom move (alds/src/camera.ts), shared by Label-Wrap Pack Shot and Water Drip Background ——
test("Zoom move: zooms in to the amount at the turning point, holds, zooms back out; out-in mirrors it", () => {
  const cam = load(path.join(wb, "alds-lib/src/camera.ts"));
  const z = { move: "in-out", amount: 1.7, peak: 55, hold: 0.5 };
  const clip = 4; // seconds; turning point 2.2 s, held 1.95–2.45 s
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  assert.equal(cam.zoomAt(z, 0, clip), 1, "starts at 1×");
  assert.ok(near(cam.zoomAt(z, clip, clip), 1), "back to 1× at the end of the clip");
  for (const t of [2, 2.2, 2.4]) assert.ok(near(cam.zoomAt(z, t, clip), 1.7), `held at 1.7× at ${t} s`);
  let prev = 1;
  let biggest = 0;
  for (let f = 1; f <= 120; f++) {
    const v = cam.zoomAt(z, f / 30, clip);
    if (f <= 58) assert.ok(v >= prev, `frame ${f}: still zooming in`);
    if (f >= 74) assert.ok(v <= prev, `frame ${f}: still zooming out`);
    biggest = Math.max(biggest, Math.abs(Math.log(v / prev)));
    prev = v;
  }
  assert.ok(biggest < 0.05, `no jumps: the largest frame-to-frame change is ${(Math.exp(biggest) - 1) * 100} %`);
  const o = { ...z, move: "out-in" };
  assert.ok(near(cam.zoomAt(o, 0, clip), 1.7) && cam.zoomAt(o, 2.2, clip) === 1 && near(cam.zoomAt(o, clip, clip), 1.7), "out-in starts and ends close, widest at the turning point");
  for (const off of [{ ...z, move: "none" }, { ...z, move: "wobble" }, { ...z, amount: 1 }, { ...z, amount: NaN }]) assert.equal(cam.zoomAt(off, 2.2, clip), 1, JSON.stringify(off));
  for (const [t, c, zz] of [[NaN, 4, z], [2, NaN, z], [2, 0, z], [-1, 4, z], [2, 4, { ...z, peak: NaN, hold: -3 }], [3, 4, { ...z, hold: 1e9 }]]) {
    const v = cam.zoomAt(zz, t, c);
    assert.ok(Number.isFinite(v) && v >= 1 && v <= 1.7, `t=${t} clip=${c}: ${v}`);
  }
});

test("Zoom move: both presets apply it at the turning point and draw the same frame when it is off", () => {
  const zoom = { zoomMove: "in-out", zoomAmount: 1.7, zoomPeak: 50, zoomHold: 0.5 };
  // Water Drip: the backdrop's transform is the camera push times the zoom
  const scaleOf = (html) => Number(/transform:scale\(([\d.]+)\)/.exec(html)?.[1]);
  const water = (props) => dripAt(props, 60).html;
  assert.ok(Math.abs(scaleOf(water(zoom)) / scaleOf(water({})) - 1.7) < 1e-6, "Water Drip zooms by the amount at the turning point");
  assert.equal(water({ ...zoom, zoomMove: "none" }), water({}), "Water Drip: zoom off changes nothing");
  // Label-Wrap: the camera comes closer, so the lit floor under the package (drawn at its on-screen size) grows by the zoom
  const wrap = (props) => renderPreset("alds-pack-label-wrap", "label-wrap-scene.tsx", "LabelWrapScene", { duration: 120, ...props }, { frame: 60, dur: 120, mocks: NO_WEBGL });
  const poolW = (html) => Number(/width:([\d.]+)px;height:[\d.]+px;border-radius:50%/.exec(html)?.[1]);
  const [w0, w1] = [wrap({}), wrap(zoom)];
  assert.equal(w1.thrown, null, String(w1.thrown));
  assert.ok(Math.abs(poolW(w1.html) / poolW(w0.html) - 1.7) < 1e-6, `Label-Wrap: the package is 1.7× larger at the turning point (${poolW(w1.html)} vs ${poolW(w0.html)})`);
  assert.equal(wrap({ ...zoom, zoomMove: "none" }).html, w0.html, "Label-Wrap: zoom off changes nothing");
  const schemaKeys = (id) => CARDS[id].schema.filter((f) => f.key.startsWith("zoom")).map((f) => `${f.key}:${f.type}:${f.default === "none" ? "none" : typeof f.default}`);
  assert.deepEqual(schemaKeys("alds-pack-label-wrap"), schemaKeys("alds-bg-water-drip"), "the same zoom fields on both presets");
  assert.ok(CARDS["alds-bg-water-drip"].schema.find((f) => f.key === "zoomAmount").default < CARDS["alds-pack-label-wrap"].schema.find((f) => f.key === "zoomAmount").default, "the background's default zoom is smaller than the product's");
});

// —— Impact Splash FX (added after Phase 2C): the transparent hit layer of the ALDS zero spot ——
const fxAt = (props, frame, { w = 1080, h = 1920, dur = 75 } = {}) =>
  renderPreset("alds-fx-impact-splash", "impact-fx.tsx", "ImpactFx", { duration: dur, ...props }, { frame, dur, w, h });
// what each part draws: flash rect, lens streak, droplets (one ellipse each), glints (one halo each)
const fxParts = (html) => ({
  flash: /-flash\)/.test(html),
  streak: /-streak\)/.test(html),
  drops: (html.match(/-drop\)/g) ?? []).length,
  glints: (html.match(/-halo\)/g) ?? []).length,
});

test("Impact Splash FX: nothing before the hit, then flash, streak and droplets, then glints; every control works", () => {
  const card = CARDS["alds-fx-impact-splash"];
  assert.equal(card.alds.category, "effect");
  assert.equal(card.alds.overlay, true, "an overlay: no backdrop of its own");
  assert.equal(card.durationProp, "duration");
  assert.ok(!card.alds.webgl, "SVG only");
  for (const locale of ["en", "zh", "ru"])
    for (const c of aldsCards) assert.ok(load(path.join(wb, "src/i18n.ts")).STRINGS[locale][`alds.cat.${c.alds.category}`], `${locale}: ${c.alds.category} has a label`);
  const panel = fs.readFileSync(path.join(wb, "src/alds/AldsPanel.tsx"), "utf8");
  for (const c of aldsCards) assert.ok(panel.includes(`"${c.alds.category}"`), `the library panel has a ${c.alds.category} tab`);
  // hit at 1 s (frame 30); glints at 1.6, 1.9 and 2.2 s (frames 48, 57, 66)
  const base = { hitAt: 1, glintDelay: 0.6, glintGap: 0.3, glints: 3 };
  const at = (frame, props = {}) => fxAt({ ...base, ...props }, frame);
  const before = at(29);
  assert.equal(before.thrown, null, String(before.thrown));
  assert.ok(!before.html.includes("<svg"), "before the hit the layer is empty");
  assert.deepEqual(fxParts(at(30).html), { flash: true, streak: true, drops: 0, glints: 0 }, "the hit frame: flash and streak");
  const burst = fxParts(at(33).html);
  assert.ok(burst.drops > 20, `0.1 s later the droplets fly (${burst.drops})`);
  assert.equal(fxParts(at(50).html).glints, 1, "the first glint");
  assert.equal(fxParts(at(60).html).glints, 2, "the first two glints overlap as one fades");
  assert.equal(at(33).html, at(33).html, "the same frame draws the same markup");
  for (const [key, value, frame] of [["seed", 2, 33], ["dropSize", 1.5, 33], ["light", "#FF0000", 33], ["tint", "#00FF00", 33], ["flash", 0.9, 31], ["streak", 0.3, 31], ["glintSize", 2, 50], ["cx", 30, 50], ["boxH", 70, 50]])
    assert.notEqual(at(frame, { [key]: value }).html, at(frame).html, `${key} changes frame ${frame}`);
  assert.ok(!fxParts(at(31, { flash: 0 }).html).flash, "flash 0: no flash");
  assert.ok(!fxParts(at(31, { streak: 0 }).html).streak, "streak 0: no streak");
  assert.equal(fxParts(at(33, { droplets: 0 }).html).drops, 0, "droplets 0: no droplets");
  assert.equal(fxParts(at(50, { glints: 0 }).html).glints, 0, "glints 0: no glints");
  const off = { flash: 0, streak: 0, droplets: 0, glints: 0 };
  for (const frame of [30, 33, 50, 60]) assert.ok(!at(frame, off).html.includes("<svg"), `everything off: empty at frame ${frame}`);
});

test("Impact Splash FX: the glints follow the zoom move on the product box; the flash and streak do not", () => {
  // 2.5 s clip, 2× close-up held 1.05–1.45 s; the first glint (1.2 s) is drawn at 1.3 s (frame 39)
  const props = { hitAt: 0.2, glintDelay: 1, glints: 1, cx: 50, cy: 45 };
  const zoom = { zoomMove: "in-out", zoomAmount: 2, zoomPeak: 50, zoomHold: 0.4 };
  const pos = (html) => html.match(/translate\(([-\d.]+) ([-\d.]+)\)/).slice(1).map(Number);
  const [x1, y1] = pos(fxAt(props, 39).html);
  const [x2, y2] = pos(fxAt({ ...props, ...zoom }, 39).html);
  const [cx, cy] = [540, 0.45 * 1920];
  assert.ok(Math.abs((x2 - cx) / (x1 - cx) - 2) < 1e-3 && Math.abs((y2 - cy) / (y1 - cy) - 2) < 1e-3, "twice as far from the box centre at 2×");
  assert.ok(x1 < cx && y1 < cy, "the first glint catches the top-left of the lid");
  assert.equal(fxAt({ ...props, ...zoom }, 6).html, fxAt(props, 6).html, "the hit frame is the same with and without the zoom");
});

test("Impact Splash FX: glint i starts at hitAt + glintDelay + i × glintGap, within the fields' ranges", () => {
  const { glintTimes } = load(path.join(wb, "alds-lib/src/presets/impact-fx.tsx"));
  const near = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
  assert.ok(near(glintTimes({ hitAt: 1.95, glintDelay: 1.05, glintGap: 0.27, glints: 3 }), [3, 3.27, 3.54]));
  assert.ok(near(glintTimes({}), [1.35, 1.62, 1.89]), "defaults");
  assert.deepEqual(glintTimes({ glints: 0 }), []);
  assert.equal(glintTimes({ glints: 99 }).length, 6, "at most six");
  assert.ok(near(glintTimes({ hitAt: "soon", glintDelay: NaN, glintGap: 0, glints: 2.4 }), [1.35, 1.4]), "junk falls back, the gap is at least 0.05 s, the count is rounded");
});

test("Impact Splash FX: garbage props never throw or reach the markup, at 9:16, 16:9, 1:1 and 4:5", () => {
  const junk = {
    hitAt: "soon", cx: NaN, cy: Infinity, boxW: -5, boxH: 1e9, light: [], tint: {}, flash: "max", streak: -Infinity, droplets: 1e6, dropSize: 0,
    seed: "x", glints: 99, glintDelay: NaN, glintGap: 0, glintSize: "big", zoomMove: "wobble", zoomAmount: Infinity, zoomPeak: NaN, zoomHold: "long",
  };
  for (const duration of [75, "long", -30])
    for (const frame of [0, 10, 14, 42, 74])
      for (const [w, h] of [[1080, 1920], [1920, 1080], [1080, 1080], [1080, 1350]]) {
        const r = fxAt({ ...junk, duration }, frame, { w, h });
        const where = `${w}x${h} frame ${frame} duration ${duration}`;
        assert.equal(r.thrown, null, `${where}: ${r.thrown}`);
        assert.ok(!/NaN|Infinity|wobble|soon|big/.test(r.html), `${where}: no NaN / Infinity / unknown value in the markup`);
      }
  assert.ok(fxParts(fxAt(junk, 14).html).drops > 0, "junk props still draw the burst after the default hit time");
});

// —— the ALDS zero sound: alds/scripts/build-sfx.py writes the stems and the SFX tracks ——
const ZERO = () => JSON.parse(fs.readFileSync(path.join(repo, "alds/projects/alds-zero-can-spin.json"), "utf8"));
const wavInfo = (file) => {
  const b = fs.readFileSync(file);
  assert.equal(b.toString("latin1", 0, 4) + b.toString("latin1", 8, 12), "RIFFWAVE", `${file} is a WAV file`);
  let fmt = null;
  let data = 0;
  for (let o = 12; o + 8 <= b.length; ) {
    const id = b.toString("latin1", o, o + 4);
    const size = b.readUInt32LE(o + 4);
    if (id === "fmt ") fmt = { format: b.readUInt16LE(o + 8), channels: b.readUInt16LE(o + 10), rate: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) };
    if (id === "data") data = size;
    o += 8 + size + (size & 1);
  }
  return { ...fmt, samples: data / (fmt.channels * (fmt.bits / 8)) };
};

test("ALDS zero sound: seven stems on their own tracks, each clip exactly as long as its 48 kHz file", () => {
  const p = ZERO();
  const sfx = p.tracks.filter((t) => t.id.startsWith("trk-sfx-"));
  assert.deepEqual(sfx.map((t) => t.id.slice(8)), ["water-bed", "spin-whoosh", "zoom-riser", "impact", "can-open", "pull-back", "sparkle"]);
  assert.deepEqual(p.tracks.slice(-sfx.length), sfx, "the sound tracks come after the picture tracks");
  for (const t of sfx) {
    assert.equal(t.clips.length, 1, t.id);
    const [c] = t.clips;
    assert.equal(CARDS[c.cardId]?.kind, "audio", `${c.id}: an audio clip`);
    assert.equal(c.props.volume, 1, `${c.id}: the stems are balanced as one mix, at volume 1`);
    assert.match(c.props.file, /^alds\/audio\/alds-zero\/[a-z-]+\.wav$/);
    const file = path.join(repo, "alds/public", c.props.file.replace(/^alds\//, ""));
    assert.ok(fs.existsSync(file), `${c.props.file} exists`);
    const w = wavInfo(file);
    assert.deepEqual([w.format, w.channels, w.rate, w.bits], [1, 2, 48000, 16], `${c.id}: 16-bit stereo PCM at 48 kHz`);
    assert.equal(w.samples, c.duration * 1600, `${c.id}: the file is exactly ${c.duration} frames long`);
    assert.ok(Number.isInteger(c.start) && c.start >= 0 && c.start + c.duration <= 120, `${c.id}: inside the 4 s spot`);
    assert.equal([c.inOffset, c.speed].join(), "0,1");
  }
});

test("ALDS zero: the hit effect and the sounds are timed to the can's zoom", () => {
  const p = ZERO();
  const clips = allClips(p);
  const can = clips.find((c) => c.cardId === "alds-pack-label-wrap");
  const fxc = clips.find((c) => c.cardId === "alds-fx-impact-splash");
  const sfx = (name) => clips.find((c) => c.id === `sfx-${name}`);
  assert.equal(p.tracks.findIndex((t) => t.clips.includes(fxc)), 0, "the effect is the top layer");
  assert.equal([fxc.start, fxc.duration].join(), [can.start, can.duration].join(), "same clip timing as the can");
  for (const k of ["zoomMove", "zoomAmount", "zoomPeak", "zoomHold"]) assert.equal(fxc.props[k], can.props[k], `${k}: the glints zoom with the can`);
  // camera.ts: the close-up is reached at peak − hold / 2 and left at peak + hold / 2
  const peak = (can.props.zoomPeak / 100) * (can.duration / 30);
  const [reach, leave] = [peak - can.props.zoomHold / 2, peak + can.props.zoomHold / 2];
  assert.ok(Math.abs(fxc.props.hitAt - reach) < 1e-9, `the hit is where the camera reaches the close-up (${reach} s)`);
  const hitFrame = Math.ceil(fxc.props.hitAt * 30 - 1e-6);
  const fxFrame = (f) => renderPreset("alds-fx-impact-splash", "impact-fx.tsx", "ImpactFx", { duration: fxc.duration, ...fxc.props }, { frame: f, dur: fxc.duration });
  assert.ok(!fxFrame(hitFrame - 1).html.includes("<svg") && fxParts(fxFrame(hitFrame).html).flash, `the flash first shows on frame ${hitFrame}`);
  assert.equal(sfx("impact").start, hitFrame, "the hit sound starts on the flash frame");
  assert.ok(sfx("zoom-riser").start + sfx("zoom-riser").duration <= hitFrame, "the riser stops before the hit");
  assert.ok(sfx("can-open").start >= Math.floor(leave * 30), "the can opens as the camera pulls back");
  assert.ok(sfx("pull-back").start >= Math.floor(leave * 30), "the pull-back air starts with the pull-back");
  const { glintTimes } = load(path.join(wb, "alds-lib/src/presets/impact-fx.tsx"));
  const first = glintTimes(fxc.props)[0] * 30;
  assert.ok(sfx("sparkle").start >= Math.floor(first) && sfx("sparkle").start <= Math.ceil(first) + 1, "the tings start with the first glint");
});

test("ALDS zero sound: the generator reads the can and the effect with the presets' defaults and ranges", () => {
  const py = fs.readFileSync(path.join(repo, "alds/scripts/build-sfx.py"), "utf8");
  const canFields = new Map(CARDS["alds-pack-label-wrap"].schema.map((f) => [f.key, f]));
  const ranges = [...py.match(/CAN_RANGES = \{([\s\S]*?)\n\}/)[1].matchAll(/"(\w+)": \(([-\d.]+), ([-\d.]+)\)/g)];
  assert.equal(ranges.length, 7);
  for (const [, k, lo, hi] of ranges) assert.deepEqual([Number(lo), Number(hi)], [canFields.get(k).min, canFields.get(k).max], `can ${k} range`);
  const defaults = [...py.matchAll(/num\("(\w+)", ([-\d.]+)\)/g)];
  assert.ok(defaults.length >= 7);
  for (const [, k, d] of defaults) assert.equal(Number(d), canFields.get(k).default, `can ${k} default`);
  const fxFields = new Map(CARDS["alds-fx-impact-splash"].schema.map((f) => [f.key, f]));
  const fx = [...py.matchAll(/slider\(fp, "(\w+)", ([-\d.]+), ([-\d.]+), ([-\d.]+)\)/g)];
  assert.equal(fx.length, 4);
  for (const [, k, d, lo, hi] of fx) assert.deepEqual([d, lo, hi].map(Number), [fxFields.get(k).default, fxFields.get(k).min, fxFields.get(k).max], `effect ${k}`);
  for (const id of ["alds-pack-label-wrap", "alds-fx-impact-splash"]) assert.ok(py.includes(`"${id}"`), `reads the ${id} clip`);
});

// —— Sound effects: the earshot step (alds/scripts/make-sfx.mjs) and the kit it wrote into alds/public/sfx ——
const sfx = await import(pathToFileURL(path.join(repo, "alds/scripts/make-sfx.mjs")).href);

test("SFX: earshot always runs through uv at one reviewed commit, never an unpinned or installed copy", () => {
  assert.match(sfx.EARSHOT.commit, /^[0-9a-f]{40}$/, "a full commit id, not a branch or tag that can move");
  const plans = [sfx.parseArgs([]), sfx.parseArgs(["--set", "ui"]), sfx.parseArgs(["a soft whoosh", "--name", "card-whoosh", "--seed", "2", "--dur", "0.6"])];
  for (const plan of plans) {
    const argv = sfx.uvArgs(plan, "/somewhere/out");
    assert.deepEqual(argv.slice(0, 2), ["tool", "run"], "uv tool run: nothing is installed on PATH");
    assert.equal(argv[argv.indexOf("--from") + 1], `earshot @ git+${sfx.EARSHOT.repo}@${sfx.EARSHOT.commit}`);
    assert.equal(argv.filter((a) => a.includes("git+")).length, 1, "one source only");
    assert.ok(!argv.includes("--listen"), "the listening models (torch, 2 GB) are never pulled in");
  }
  assert.deepEqual(sfx.parseArgs([]), { mode: "set", set: "film" }, "no arguments: the film kit");
  assert.deepEqual(sfx.uvArgs(plans[2], "/o/x.wav").slice(-9), ["make", "a soft whoosh", "-o", "/o/x.wav", "--json", "--seed", "2", "--dur", "0.6"]);
});

test("SFX: a custom sound needs a plain file name, and unknown options are refused before anything runs", () => {
  assert.equal(sfx.parseArgs(["a paper slide", "--name", "card-slide_2"]).name, "card-slide_2");
  for (const name of ["../escape", "a/b", "a\\b", ".hidden", "x.wav", "with space", ""])
    assert.throws(() => sfx.parseArgs(["a paper slide", "--name", name]), /--name/, `name ${JSON.stringify(name)}`);
  assert.throws(() => sfx.parseArgs(["a paper slide"]), /--name/, "a custom sound without a name");
  assert.throws(() => sfx.parseArgs(["--set", "arcade"]), /film, ui/, "a set this library does not offer");
  assert.throws(() => sfx.parseArgs(["a whoosh", "--name", "w", "--listen"]), /--listen/, "an earshot option this script does not pass on");
  assert.throws(() => sfx.parseArgs(["a whoosh", "--name", "w", "--seed", "abc"]), /--seed/);
  assert.throws(() => sfx.parseArgs(["a whoosh", "--name", "w", "--dur", "-1"]), /--dur/);
  assert.equal(sfx.parseArgs(["a paper slide", "--name", "s", "--sound", "slide/paper"]).sound, "slide/paper");
  assert.throws(() => sfx.parseArgs(["a paper slide", "--name", "s", "--sound", "--listen"]), /--sound/, "a design id, never another option");
  assert.throws(() => sfx.parseArgs(["one sound", "another sound", "--name", "w"]), /one sound at a time/i);
});

test("SFX: the film kit matches its manifest, was made by the pinned earshot and is listed for the Sound tab", () => {
  const dir = path.join(repo, "alds/public/sfx/film");
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
  const source = JSON.parse(fs.readFileSync(path.join(dir, "source.json"), "utf8"));
  assert.equal(source.commit, sfx.EARSHOT.commit, "the kit was rendered by another earshot commit than the script pins: run node alds/scripts/make-sfx.mjs");
  assert.equal(manifest.sounds.length, 17);
  const { MEDIA_ITEMS } = load(path.join(wb, "src/mediaManifest.ts"));
  for (const s of manifest.sounds) {
    assert.equal(s.ok, true, `${s.file}: earshot's own check (clicks, cut tails, clipping, DC)`);
    const wav = fs.readFileSync(path.join(dir, s.file));
    assert.equal(wav.toString("latin1", 0, 4) + wav.toString("latin1", 8, 16), "RIFFWAVEfmt ", `${s.file} is a WAV file`);
    assert.equal(wav.readUInt32LE(24), 48000, `${s.file}: 48 kHz`);
    assert.ok(MEDIA_ITEMS.some((m) => m.kind === "audio" && m.file === `alds/sfx/film/${s.file}`), `${s.file} is in the Sound tab's project audio`);
  }
  const onDisk = fs.readdirSync(dir).filter((f) => f.endsWith(".wav")).sort();
  assert.deepEqual(onDisk, manifest.sounds.map((s) => s.file).sort(), "no stray or missing sound files");
});

// —— Audio start of H.264 MP4 exports: workbench/scripts/audio-sync.mjs, measured by alds/scripts/verify-audio-sync.mjs ——
// Remotion encodes AAC to a raw .aac file and copies it into the MP4, so the encoder's start-up samples are
// played as sound and everything is heard late. The export corrects the MP4's header, never the media.
const audioSync = await import(pathToFileURL(path.join(wb, "scripts/audio-sync.mjs")).href);
// the bytes of a synthetic export, built from numbers (shared with test-render-output.mjs)
const { mp4 } = await import(pathToFileURL(path.join(wb, "scripts/test-util-mp4.mjs")).href);
const tmpMp4 = (t, bytes, name = "export.mp4") => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "alds-audio-sync-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, name);
  fs.writeFileSync(file, bytes);
  return file;
};
const audioTrack = (file) => audioSync.readMp4Timing(file).tracks.find((t) => t.handler === "soun");

test("Audio start: the reader finds the timing fields of an H.264 + AAC export without touching the media", (t) => {
  const file = tmpMp4(t, mp4.file({ tracks: [mp4.video, mp4.aac], movieDuration: 5056 }));
  const timing = audioSync.readMp4Timing(file);
  assert.equal(timing.ok, true);
  assert.deepEqual([timing.fragmented, timing.movie.timescale, timing.movie.duration], [false, 1000, 5056]);
  const [v, a] = timing.tracks;
  assert.deepEqual([v.handler, v.format, v.mediaTimescale, v.mediaDuration, v.trackDuration], ["vide", "avc1", 90000, 450000, 5000]);
  assert.deepEqual([a.handler, a.format, a.objectType, a.mediaTimescale, a.mediaDuration, a.trackDuration], ["soun", "mp4a", 0x40, 48000, 242688, 5056]);
  assert.deepEqual(a.edits.map((e) => [e.segmentDuration, e.mediaTime, e.rate]), [[5056, 0, 1]], "Remotion's export: the sound starts at media time 0, start-up samples included");
  assert.deepEqual(a.sampleRuns, [{ count: 237, delta: 1024 }]);
  for (const bad of [Buffer.from("not a video file"), Buffer.alloc(0), mp4.file({ tracks: [mp4.video, mp4.aac], movieDuration: 5056 }).subarray(0, 300)]) {
    const r = audioSync.readMp4Timing(tmpMp4(t, bad));
    assert.equal(r.ok, false, "a file that is not a complete MP4 is reported, never thrown");
    assert.equal(typeof r.reason, "string");
  }
  assert.equal(audioSync.readMp4Timing(path.join(os.tmpdir(), "alds-no-such-file.mp4")).ok, false);
});

test("Audio start: the correction rewrites three header fields to what ffmpeg's own remux writes, and no media byte", (t) => {
  for (const v1 of [false, true]) {
    const before = mp4.file({ tracks: [mp4.video, mp4.aac], movieDuration: 5056, v1 });
    const file = tmpMp4(t, before);
    const r = audioSync.applyAacStartFix(file, 2048);
    assert.equal(r.status, "corrected", r.message);
    assert.match(r.message, /42\.7 ms/, "the message says how much sound start-up was removed");
    const after = fs.readFileSync(file);
    assert.equal(after.length, before.length, "the file keeps its size: nothing is re-muxed or re-encoded");
    const changed = [...after.keys()].filter((i) => after[i] !== before[i]);
    assert.ok(changed.length > 0 && changed.length <= (v1 ? 32 : 16), `${changed.length} bytes differ (${v1 ? "64" : "32"}-bit fields)`);
    assert.ok(after.includes(mp4.MEDIA), "the media bytes are untouched");
    const timing = audioSync.readMp4Timing(file);
    const [v, a] = timing.tracks;
    // measured on a real export: `ffmpeg -i in.mp4 -itsoffset -0.042666667 -i in.mp4 -map 0:v -map 1:a -c copy` writes exactly these
    assert.deepEqual(a.edits.map((e) => [e.segmentDuration, e.mediaTime]), [[5013, 2048]], "the sound now starts after the 2048 start-up samples");
    assert.equal(a.trackDuration, 5014);
    assert.equal(timing.movie.duration, 5014);
    assert.deepEqual([v.trackDuration, v.edits[0].segmentDuration, v.edits[0].mediaTime, v.mediaDuration], [5000, 5000, 6000, 450000], "the picture track is not changed");
    const again = audioSync.applyAacStartFix(file, 2048);
    assert.equal(again.status, "not-needed", "a corrected file is never corrected twice");
    assert.deepEqual(fs.readFileSync(file), after);
  }
});

test("Audio start: lengths are rounded up the way ffmpeg rounds them, at another frame rate", (t) => {
  // 4 s of picture at 25 fps
  const video = { ...mp4.video, count: 100, delta: 3600, trackDuration: 4000, edit: [4000, 7200] };
  const aac = { ...mp4.aac, count: 190, trackDuration: 4054, edit: [4054, 0] };
  const file = tmpMp4(t, mp4.file({ tracks: [video, aac], movieDuration: 4054 }));
  assert.equal(audioSync.applyAacStartFix(file, 2048).status, "corrected");
  assert.equal(audioSync.readMp4Timing(file).movie.duration, 4011, "190 × 1024 − 2048 samples = 4010.67 ms, rounded up like ffmpeg does");
});

test("Audio start: files that need no correction, or do not look like the measured export, are left exactly as they are", (t) => {
  const cases = {
    "MP3 in MP4 (ffmpeg already signals its delay)": [{ tracks: [mp4.video, { ...mp4.aac, objectType: 0x6b, count: 210, delta: 1152, trackDuration: 5016, edit: [5016, 1105] }], movieDuration: 5016 }, "not-needed"],
    "PCM sound (ProRes .mov)": [{ tracks: [{ ...mp4.video, format: "ap4h", edit: [5000, 0] }, { ...mp4.aac, format: "sowt", objectType: 0, count: 240016, delta: 1, trackDuration: 5001, edit: [5001, 0] }], movieDuration: 5001 }, "not-needed"],
    "no sound track": [{ tracks: [mp4.video], movieDuration: 5000 }, "not-needed"],
    "AAC whose start is already signalled": [{ tracks: [mp4.video, { ...mp4.aac, trackDuration: 5014, edit: [5013, 2048] }], movieDuration: 5014 }, "not-needed"],
    "AAC without the two start-up frames (an encoder that already trims them)": [{ tracks: [mp4.video, { ...mp4.aac, count: 235, trackDuration: 5014, edit: [5014, 0] }], movieDuration: 5014 }, "skipped"],
    "AAC with one start-up frame (another encoder)": [{ tracks: [mp4.video, { ...mp4.aac, count: 236, trackDuration: 5035, edit: [5035, 0] }], movieDuration: 5035 }, "skipped"],
    "AAC with far more sound than picture": [{ tracks: [mp4.video, { ...mp4.aac, count: 300, trackDuration: 6400, edit: [6400, 0] }], movieDuration: 6400 }, "skipped"],
    "AAC with no edit list to adjust": [{ tracks: [mp4.video, { ...mp4.aac, edit: null }], movieDuration: 5056 }, "skipped"],
    "a fragmented MP4": [{ tracks: [mp4.video, mp4.aac], movieDuration: 5056, fragmented: true }, "skipped"],
  };
  for (const [name, [spec, status]] of Object.entries(cases)) {
    const bytes = mp4.file(spec);
    const file = tmpMp4(t, bytes);
    const r = audioSync.applyAacStartFix(file, 2048);
    assert.equal(r.status, status, `${name}: ${r.message}`);
    assert.ok(r.message.length > 10, `${name}: says why`);
    assert.deepEqual(fs.readFileSync(file), bytes, `${name}: not one byte changed`);
  }
  const junk = tmpMp4(t, Buffer.from("not a video file"));
  assert.equal(audioSync.applyAacStartFix(junk, 2048).status, "skipped");
  for (const bad of [0, -2048, 2048.5, NaN, "2048", 1e9]) {
    const bytes = mp4.file({ tracks: [mp4.video, mp4.aac], movieDuration: 5056 });
    const file = tmpMp4(t, bytes);
    assert.equal(audioSync.applyAacStartFix(file, bad).status, "skipped", `start-up of ${String(bad)} samples is refused`);
    assert.deepEqual(fs.readFileSync(file), bytes);
  }
});

test("Audio start: an export applies only the delay that was measured for the installed Remotion, and can be switched off", (t) => {
  const record = { remotion: "4.0.484", sampleRate: 48000, aacPrimingSamples: 2048 };
  const fresh = (name) => tmpMp4(t, mp4.file({ tracks: [mp4.video, mp4.aac], movieDuration: 5056 }), name);
  const run = (file, o) => audioSync.correctExportAudioStart(file, { env: {}, record, remotionVersion: "4.0.484", ...o });
  const ok = run(fresh());
  assert.equal(ok.status, "corrected", ok.message);
  const other = run(fresh(), { remotionVersion: "4.0.999" });
  assert.equal(other.status, "skipped");
  assert.match(other.message, /4\.0\.999/, "names the Remotion version that has no measurement");
  assert.match(other.message, /verify-audio-sync/, "names the command that measures it");
  assert.equal(run(fresh(), { record: null }).status, "skipped", "no measurement on file: nothing is assumed");
  assert.equal(run(fresh(), { record: { ...record, aacPrimingSamples: 0 } }).status, "not-needed", "a measured delay of 0 means there is nothing to correct");
  const off = run(fresh(), { env: { [audioSync.AUDIO_SYNC_ENV]: "off" } });
  assert.equal(off.status, "skipped");
  assert.match(off.message, new RegExp(audioSync.AUDIO_SYNC_ENV));
  const rate = run(tmpMp4(t, mp4.file({ tracks: [mp4.video, { ...mp4.aac, timescale: 44100 }], movieDuration: 5056 })));
  assert.equal(rate.status, "skipped", "another sample rate than the measured one");
  for (const name of ["export-alpha.mov", "frame.png"]) assert.equal(run(fresh(name)).status, "not-needed", `${name}: only .mp4 files are looked at`);
  assert.equal(audioSync.AUDIO_SYNC_ENV, "ALDS_AUDIO_SYNC");
});

// —— ALDS Phase 3A.1: the correction is a transaction ——
// It used to write its four numbers into the export itself, one after the other. A failure after the first
// write left that field changed while the result said "not corrected". These tests break the file system at
// every stage (node:fs itself is made to fail, so they do not depend on how the correction is written) and
// require the export to be byte-for-byte what the encoder wrote whenever the result is not "corrected".
/** Run `fn` while some node:fs functions misbehave; they are always put back. `patches`: name → (real) => stand-in. */
const withBrokenFs = (patches, fn) => {
  const real = {};
  for (const [name, make] of Object.entries(patches)) {
    real[name] = fs[name];
    fs[name] = make(real[name]);
  }
  syncBuiltinESMExports();
  try {
    return fn();
  } finally {
    Object.assign(fs, real);
    syncBuiltinESMExports();
  }
};
const diskError = (code, what) => Object.assign(new Error(`${code}: ${what}`), { code });
const renderedExport = () => mp4.file({ tracks: [mp4.video, mp4.aac], movieDuration: 5056 });
/** What a correct result is: the rendered bytes with the planned numbers in the planned places, and nothing else. */
const correctedBytes = (t, rendered) => {
  const plan = audioSync.planAacStartFix(audioSync.readMp4Timing(tmpMp4(t, rendered)), 2048);
  const out = Buffer.from(rendered);
  for (const w of plan.writes) w.bytes === 8 ? out.writeBigUInt64BE(BigInt(w.value), w.offset) : out.writeUInt32BE(w.value, w.offset);
  return out;
};
/** The export is exactly as rendered, nothing was left beside it, and it can still be corrected. */
const assertUntouched = (t, file, rendered, r, code, why) => {
  assert.equal(r.status, "skipped", `${why}: ${r.message}`);
  assert.equal(r.code, code, `${why}: ${r.message}`);
  assert.match(r.message, /^Audio start not corrected: .+ The export is unchanged\.$/, why);
  assert.deepEqual(fs.readFileSync(file), rendered, `${why}: not one byte of the export changed`);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), [path.basename(file)], `${why}: no working copy is left beside the export`);
  assert.equal(audioSync.applyAacStartFix(file, 2048).status, "corrected", `${why}: the same file is still correctable afterwards`);
  assert.deepEqual(fs.readFileSync(file), correctedBytes(t, rendered));
};

test("Audio start: a correction that fails at any of its four header writes leaves the export exactly as rendered", (t) => {
  const rendered = renderedExport();
  assert.equal(audioSync.planAacStartFix(audioSync.readMp4Timing(tmpMp4(t, rendered)), 2048).writes.length, 4);
  for (let failAt = 1; failAt <= 4; failAt++) {
    const file = tmpMp4(t, rendered);
    let writes = 0;
    const r = withBrokenFs({ writeSync: (real) => (...a) => {
      if (++writes === failAt) throw diskError("EIO", "i/o error, write");
      return real(...a);
    } }, () => audioSync.applyAacStartFix(file, 2048));
    assert.match(r.message, /EIO/);
    assertUntouched(t, file, rendered, r, "write-failed", `write ${failAt} of 4 failed`);
  }
});

test("Audio start: a write that stores only part of a field is finished, and one that stores nothing is a failure", (t) => {
  const rendered = renderedExport();
  // the system stores 2 of the 4 bytes of the second field and says so: the rest must follow
  const part = tmpMp4(t, rendered);
  let writes = 0;
  const finished = withBrokenFs({ writeSync: (real) => (fd, buf, offset, length, position) =>
    ++writes === 2 ? real(fd, buf, offset, 2, position) : real(fd, buf, offset, length, position),
  }, () => audioSync.applyAacStartFix(part, 2048));
  assert.equal(finished.status, "corrected", finished.message);
  assert.deepEqual(fs.readFileSync(part), correctedBytes(t, rendered), "every byte of every field arrived");
  assert.equal(writes, 5, "the remaining two bytes were written by a further call");

  // a full disk: the third write stores nothing and reports no error
  const none = tmpMp4(t, rendered);
  writes = 0;
  const r = withBrokenFs({ writeSync: (real) => (...a) => (++writes >= 3 ? 0 : real(...a)) }, () => audioSync.applyAacStartFix(none, 2048));
  assertUntouched(t, none, rendered, r, "write-failed", "a write that stored nothing");
});

test("Audio start: a correction whose working copy cannot be made, completed or saved leaves the export exactly as rendered", (t) => {
  const rendered = renderedExport();
  const stages = {
    "no room for the working copy": ["copy-failed", { copyFileSync: () => () => { throw diskError("ENOSPC", "no space left on device, copyfile"); } }],
    "the working copy was cut short": ["check-failed", { copyFileSync: (real) => (from, to, ...rest) => {
      real(from, to, ...rest);
      fs.truncateSync(to, fs.statSync(to).size - 7);
    } }],
    "the working copy could not be saved to disk": ["write-failed", { fsyncSync: () => () => { throw diskError("EIO", "i/o error, fsync"); } }],
    "closing the working copy reported a late write error": ["write-failed", { closeSync: (real) => (fd) => {
      real(fd);
      if (closed++ === 1) throw diskError("EIO", "i/o error, close"); // the first close is the reader's, the second the working copy's
    } }],
  };
  let closed = 0;
  for (const [why, [code, patches]] of Object.entries(stages)) {
    const file = tmpMp4(t, rendered);
    closed = 0;
    const r = withBrokenFs(patches, () => audioSync.applyAacStartFix(file, 2048));
    assertUntouched(t, file, rendered, r, code, why);
  }
});

test("Audio start: the corrected copy is checked before it replaces the export, so a write that lies changes nothing", (t) => {
  const rendered = renderedExport();
  const lies = {
    // the disk says "written" but stores other bytes in the third field
    "a field holds other bytes than were written": (real) => (fd, buf, offset, length, position) =>
      real(fd, ++writes === 3 ? Buffer.from(buf).fill(0x55) : buf, offset, length, position),
    // or stores a field somewhere else in the file, damaging what was there
    "a field landed in the wrong place": (real) => (fd, buf, offset, length, position) =>
      real(fd, buf, offset, length, ++writes === 4 ? 40 : position),
    // or stores more than was written: the four numbers are right, but the copy is longer than the export
    // (the extra bytes are an empty "free" box, so the copy still reads as a correct MP4)
    "the copy is longer than the export": (real) => (fd, buf, offset, length, position) => {
      if (++writes === 4) real(fd, Buffer.from([0, 0, 0, 8, 0x66, 0x72, 0x65, 0x65]), 0, 8, rendered.length);
      return real(fd, buf, offset, length, position);
    },
  };
  let writes = 0;
  for (const [why, writeSync] of Object.entries(lies)) {
    const file = tmpMp4(t, rendered);
    writes = 0;
    const r = withBrokenFs({ writeSync }, () => audioSync.applyAacStartFix(file, 2048));
    assertUntouched(t, file, rendered, r, "check-failed", why);
  }

  // a copy whose header cannot be read back is not trusted either, even though its bytes compare equal
  const file = tmpMp4(t, rendered);
  let reads = 0;
  const r = withBrokenFs({ openSync: (real) => (target, flags, ...rest) => {
    if (flags === "r" && String(target).endsWith(".tmp") && reads++ === 0) throw diskError("EIO", "i/o error, open");
    return real(target, flags, ...rest);
  } }, () => audioSync.applyAacStartFix(file, 2048));
  assert.equal(reads > 0, true, "the corrected copy was read back");
  assertUntouched(t, file, rendered, r, "check-failed", "the corrected copy could not be read back");
});

test("Audio start: an export that cannot be replaced is left as rendered; a short lock on it is waited out", (t) => {
  const rendered = renderedExport();
  // Windows: the export is open in a player, or the virus scanner still has it. The rename fails for as long as it is.
  const open = tmpMp4(t, rendered);
  let tries = 0;
  const stuck = withBrokenFs({ renameSync: () => () => {
    tries++;
    throw diskError("EPERM", "operation not permitted, rename");
  } }, () => audioSync.applyAacStartFix(open, 2048, { retryDelayMs: 1 }));
  assert.ok(tries > 1, "the rename was tried again before giving up");
  assert.match(stuck.message, /open in another program/);
  assertUntouched(t, open, rendered, stuck, "replace-failed", "the export stayed locked");

  // a lock that goes away: the correction lands
  const brief = tmpMp4(t, rendered);
  tries = 0;
  const landed = withBrokenFs({ renameSync: (real) => (from, to) => {
    if (++tries <= 2) throw diskError(tries === 1 ? "EBUSY" : "EPERM", "resource busy or locked, rename");
    return real(from, to);
  } }, () => audioSync.applyAacStartFix(brief, 2048, { retryDelayMs: 1 }));
  assert.equal(landed.status, "corrected", landed.message);
  assert.deepEqual(fs.readFileSync(brief), correctedBytes(t, rendered));
  assert.deepEqual(fs.readdirSync(path.dirname(brief)), ["export.mp4"]);

  // an error that waiting cannot cure is not retried
  const other = tmpMp4(t, rendered);
  tries = 0;
  const failed = withBrokenFs({ renameSync: () => () => {
    tries++;
    throw diskError("EROFS", "read-only file system, rename");
  } }, () => audioSync.applyAacStartFix(other, 2048, { retryDelayMs: 1 }));
  assert.equal(tries, 1);
  assertUntouched(t, other, rendered, failed, "replace-failed", "the folder is read-only");
});

test("Audio start: the transaction changes nothing about a successful correction, and the export policy reports a failed one", (t) => {
  const rendered = renderedExport();
  const file = tmpMp4(t, rendered);
  const modes = process.platform !== "win32"; // Windows keeps no such permission bits
  if (modes) fs.chmodSync(file, 0o640);
  assert.equal(audioSync.applyAacStartFix(file, 2048).status, "corrected");
  assert.deepEqual(fs.readFileSync(file), correctedBytes(t, rendered), "exactly the four planned numbers, as before");
  if (modes) assert.equal(fs.statSync(file).mode & 0o777, 0o640, "the corrected export keeps the file permissions of the rendered one");
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ["export.mp4"]);

  // through the export policy (what the Workbench and the render scripts call): the failure is reported, the file kept
  const viaPolicy = tmpMp4(t, rendered);
  const r = withBrokenFs({ writeSync: () => () => { throw diskError("ENOSPC", "no space left on device, write"); } },
    () => audioSync.correctExportAudioStart(viaPolicy, { env: {}, record: { remotion: "4.0.484", sampleRate: 48000, aacPrimingSamples: 2048 }, remotionVersion: "4.0.484" }));
  assert.equal(r.status, "skipped");
  assert.match(r.message, /^Audio start not corrected: .*ENOSPC.* The export is unchanged\.$/);
  assert.deepEqual(fs.readFileSync(viaPolicy), rendered);
});

test("Audio start: the measurement on file was made by real renders with the pinned Remotion", () => {
  const record = audioSync.loadAudioSyncRecord();
  assert.ok(record, "alds/catalog/audio-sync.json exists: run node alds/scripts/verify-audio-sync.mjs");
  const pinned = JSON.parse(fs.readFileSync(path.join(wb, "package.json"), "utf8")).dependencies.remotion;
  assert.equal(record.remotion, pinned, `Remotion is pinned at ${pinned} but the audio start was measured with ${record.remotion}: run node alds/scripts/verify-audio-sync.mjs`);
  assert.ok(Number.isInteger(record.aacPrimingSamples) && record.aacPrimingSamples >= 0 && record.aacPrimingSamples < 48000);
  assert.equal(record.sampleRate, 48000);
  const aac = record.paths["mp4-h264-aac"];
  assert.equal(aac.lagBeforeSamples, record.aacPrimingSamples, "the correction is exactly the measured delay");
  assert.ok(Math.abs(aac.lagAfterSamples) <= 1, "after the correction the clicks are on their frames");
  assert.ok(Math.abs(record.paths["mov-prores4444-pcm"].lagSamples) <= 1, "the PCM path was measured as already exact, so it is never corrected");
  for (const k of ["os", "node", "decoder"]) assert.equal(typeof record.environment[k], "string", `environment.${k}`);
  assert.match(record.checkedAt, /^\d{4}-\d\d-\d\dT/);
});

// —— opening a project the editor did not write itself: a file chosen with Import, or the project saved by an
// earlier session. A project the preview cannot draw must never become the current one, because the editor
// saves every change and would then come back blank on every reload. ——
const projectFile = load(path.join(wb, "src/alds/project-file.ts"));
const knownCard = (id) => id in CARDS;

test("Project files: the editor's own exports and the bundled projects are read exactly as written", () => {
  const files = [ZERO(), savedProject(), ...alds.ALDS_COMMERCIALS.map((c) => JSON.parse(JSON.stringify(c.build())))];
  for (const p of files) {
    const read = projectFile.readProjectFile(JSON.parse(JSON.stringify(p)), knownCard);
    assert.equal(read.ok, true, `${p.name}: ${read.detail ?? ""}`);
    assert.deepEqual(read.project, p, `${p.name}: nothing is added, removed or changed`);
    assert.deepEqual(read.unknownCards, [], `${p.name}: every card is in the library`);
    assert.deepEqual(read.repairedIds, [], `${p.name}: every clip and track already has an id of its own`);
  }
});

test("Project files: a file without a frame size or frame rate is refused by name (it used to blank the editor for good)", () => {
  const tracks = [{ id: "t1", name: "A", clips: [{ id: "c1", cardId: "alds-bg-stage", start: 0, duration: 60 }] }];
  const read = projectFile.readProjectFile({ name: "no numbers", tracks }, knownCard);
  assert.equal(read.ok, false);
  assert.equal(read.problem, "no-frame");
  assert.equal(read.detail, "width, height, fps");
  const one = projectFile.readProjectFile({ ...savedProject(), fps: "30" }, knownCard);
  assert.deepEqual([one.ok, one.problem, one.detail], [false, "no-frame", "fps"], "a number written as text is not a frame rate");
  for (const bad of [0, -30, NaN, Infinity, null]) assert.equal(projectFile.readProjectFile({ ...savedProject(), height: bad }, knownCard).ok, false, `height ${bad}`);
});

test("Project files: anything that is not a project, or has a track or clip the timeline cannot place, is refused and says where", () => {
  for (const junk of [null, undefined, 7, "text", [], {}, { tracks: "no" }, { fps: 30, width: 1080, height: 1920 }])
    assert.deepEqual([projectFile.readProjectFile(junk, knownCard).ok, projectFile.readProjectFile(junk, knownCard).problem], [false, "not-a-project"], JSON.stringify(junk));
  const base = savedProject();
  const withTrack = (track) => projectFile.readProjectFile({ ...base, tracks: [base.tracks[0], track] }, knownCard);
  for (const track of [null, "Shots", { id: "t2", name: "Captions" }, { id: "t2", name: "Captions", clips: {} }]) {
    const r = withTrack(track);
    assert.deepEqual([r.ok, r.problem], [false, "bad-track"], JSON.stringify(track));
    assert.match(r.detail, /2/, "names the second track");
  }
  const clip = base.tracks[0].clips[0];
  const withClip = (c) => projectFile.readProjectFile({ ...base, tracks: [{ ...base.tracks[0], clips: [clip, c] }] }, knownCard);
  const cases = [
    [null, /clip 2/], [{ ...clip, cardId: undefined }, /cardId/], [{ ...clip, cardId: "" }, /cardId/], [{ ...clip, start: undefined }, /start/],
    [{ ...clip, start: -1 }, /start/], [{ ...clip, duration: 0 }, /duration/], [{ ...clip, duration: "90" }, /duration/], [{ ...clip, speed: 0 }, /speed/],
    [{ ...clip, props: "x" }, /props/], [{ ...clip, opacity: "1" }, /opacity/],
  ];
  for (const [c, what] of cases) {
    const r = withClip(c);
    assert.deepEqual([r.ok, r.problem], [false, "bad-clip"], JSON.stringify(c));
    assert.match(r.detail, what, JSON.stringify(c));
    assert.match(r.detail, /Shots/, "names the track");
  }
});

test("Project files: a hand-written file may leave out the neutral clip values; they are filled in and nothing else changes", () => {
  const read = projectFile.readProjectFile(
    { name: "By hand", fps: 30, width: 1080, height: 1920, note: "kept", tracks: [{ clips: [{ cardId: "alds-bg-stage", start: 0, duration: 60 }, { id: "mine", cardId: "alds-cta-offer", start: 60, duration: 90, scale: 0.8, props: { headline: "Hi" }, label: "Offer" }] }] },
    knownCard,
  );
  assert.equal(read.ok, true, read.detail);
  assert.equal(read.project.note, "kept", "fields this check does not know are kept");
  const [a, b] = read.project.tracks[0].clips;
  assert.deepEqual({ ...a, id: "" }, { id: "", cardId: "alds-bg-stage", start: 0, duration: 60, inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0, props: {} });
  assert.deepEqual(b, { id: "mine", cardId: "alds-cta-offer", start: 60, duration: 90, inOffset: 0, speed: 1, opacity: 1, scale: 0.8, x: 0, y: 0, props: { headline: "Hi" }, label: "Offer" });
  assert.ok(a.id && a.id !== b.id && read.project.tracks[0].id && typeof read.project.tracks[0].name === "string", "missing ids and the track name are given");
});

test("Project files: clips made with cards this library does not have are counted, so Import can say what will draw nothing", () => {
  const p = ZERO();
  p.tracks[0].clips[0].cardId = "aizero-custom-hook";
  p.tracks[1].clips.push({ ...p.tracks[1].clips[0], id: "extra", cardId: "aizero-custom-hook" }, { ...p.tracks[1].clips[0], id: "extra2", cardId: "another-card" });
  const read = projectFile.readProjectFile(p, knownCard);
  assert.equal(read.ok, true, "the project still opens: the clips stay on the timeline");
  assert.deepEqual(read.unknownCards, [{ cardId: "aizero-custom-hook", clips: 2 }, { cardId: "another-card", clips: 1 }]);
});

test("Project files: a saved project the preview cannot draw does not load at start, and its text is kept aside", () => {
  const broken = { name: "no numbers", tracks: [{ id: "t1", name: "A", clips: [{ id: "c1", cardId: "alds-bg-stage", start: 0, duration: 60 }] }] };
  const { store, storage } = bootStore({ saved: broken, search: "" });
  const p = store.useStore.getState().project;
  assert.ok(Number.isFinite(p.width) && Number.isFinite(p.height) && Number.isFinite(p.fps), "the editor starts with a project it can draw");
  assert.notEqual(p.name, "no numbers");
  assert.deepEqual(JSON.parse(storage.get(`${STORE_KEY}-unreadable`)), broken, "the saved text is kept under a second key, not thrown away");
  const fine = bootStore({ saved: savedProject(), search: "" });
  assert.deepEqual(fine.store.useStore.getState().project, savedProject(), "a normal saved project loads as before");
  assert.equal(fine.storage.has(`${STORE_KEY}-unreadable`), false);
});

// —— ids: the editor finds a clip or a track by its id, so two that share one were selected, changed and deleted
// together. A file or a saved project with shared ids keeps every clip and track; each later holder of an id
// gets a new one, the same one every time, and the editor says so. ——
const idProject = (tracks) => ({ name: "Shared ids", fps: 30, width: 1080, height: 1920, tracks });
const idClip = (id, label, start = 0) => ({ ...(id === undefined ? {} : { id }), cardId: "alds-cta-offer", start, duration: 30, inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0, props: {}, label });
const idsOf = (project) => project.tracks.map((t) => t.clips.map((c) => c.id));
const labelsOf = (project) => project.tracks.map((t) => t.clips.map((c) => c.label));
const sharedIds = () =>
  idProject([
    { id: "t1", name: "Shots", clips: [idClip("c1", "first"), idClip("c1", "second", 30)] },
    { id: "t1", name: "Captions", clips: [idClip("c1", "third", 60)] },
  ]);

test("Project ids: two clips in one track that share an id are both kept, and the later one gets a new id", () => {
  const read = projectFile.readProjectFile(idProject([{ id: "t1", name: "Shots", clips: [idClip("c1", "first"), idClip("c1", "second", 30), idClip("c2", "third", 60)] }]), knownCard);
  assert.equal(read.ok, true, read.detail);
  assert.deepEqual(idsOf(read.project), [["c1", "c1-2", "c2"]]);
  assert.deepEqual(labelsOf(read.project), [["first", "second", "third"]], "no clip is dropped or reordered");
  assert.deepEqual(read.repairedIds, [{ kind: "clip", from: "c1", to: "c1-2", at: "track “Shots”, clip 2" }]);
});

test("Project ids: clips in different tracks that share an id are both kept, and the later one gets a new id", () => {
  const read = projectFile.readProjectFile(
    idProject([
      { id: "t1", name: "Shots", clips: [idClip("c1", "upper")] },
      { id: "t2", name: "Captions", clips: [idClip("c9", "other"), idClip("c1", "lower", 30)] },
    ]),
    knownCard,
  );
  assert.equal(read.ok, true, read.detail);
  assert.deepEqual(idsOf(read.project), [["c1"], ["c9", "c1-2"]]);
  assert.deepEqual(labelsOf(read.project), [["upper"], ["other", "lower"]]);
  assert.deepEqual(read.repairedIds, [{ kind: "clip", from: "c1", to: "c1-2", at: "track “Captions”, clip 2" }]);
});

test("Project ids: two tracks that share an id are both kept with their clips, and the later one gets a new id", () => {
  const read = projectFile.readProjectFile(
    idProject([
      { id: "t1", name: "Shots", clips: [idClip("a", "upper")] },
      { id: "t1", name: "Captions", clips: [idClip("b", "lower")] },
    ]),
    knownCard,
  );
  assert.equal(read.ok, true, read.detail);
  assert.deepEqual(read.project.tracks.map((t) => [t.id, t.name, t.clips.length]), [["t1", "Shots", 1], ["t1-2", "Captions", 1]]);
  assert.deepEqual(read.repairedIds, [{ kind: "track", from: "t1", to: "t1-2", at: "track 2 “Captions”" }]);
});

test("Project ids: a new id never lands on an id the file uses anywhere else, before or after it", () => {
  const read = projectFile.readProjectFile(
    idProject([
      { id: "t1", name: "Shots", clips: [idClip("c1-2", "holds the first candidate"), idClip("c1", "first"), idClip("c1", "second", 30)] },
      { id: "t2", name: "Captions", clips: [idClip("c1-3", "holds the next candidate, later in the file")] },
    ]),
    knownCard,
  );
  assert.deepEqual(idsOf(read.project), [["c1-2", "c1", "c1-4"], ["c1-3"]]);
});

test("Project ids: clips without an id and clips that share one never end up with the same id", () => {
  const file = () =>
    idProject([
      { name: "Shots", clips: [idClip(undefined, "a"), idClip("clip-1", "b"), idClip("clip-1", "c"), idClip(undefined, "d"), idClip("", "e"), idClip(7, "f")] },
      { name: "More", clips: [idClip(undefined, "g")] },
    ]);
  const read = projectFile.readProjectFile(file(), knownCard);
  const ids = idsOf(read.project).flat();
  assert.deepEqual(labelsOf(read.project), [["a", "b", "c", "d", "e", "f"], ["g"]], "every clip is still there");
  assert.equal(new Set(ids).size, 7, `seven clips, seven ids: ${ids.join(", ")}`);
  assert.equal(ids[1], "clip-1", "the first clip to hold an id keeps it");
  assert.ok(ids.every((id) => typeof id === "string" && id), "every id is text");
  assert.equal(new Set(read.project.tracks.map((t) => t.id)).size, 2, "tracks without an id get different ones");
  assert.deepEqual(idsOf(projectFile.readProjectFile(file(), knownCard).project).flat(), ids, "the same file gets the same ids every time");
});

test("Project ids: a clip and a track may share an id, and ids that are already their own are never touched", () => {
  const p = idProject([{ id: "intro", name: "Shots", clips: [idClip("intro", "same id as its track"), idClip("intro-2", "looks like a new id")] }]);
  const read = projectFile.readProjectFile(JSON.parse(JSON.stringify(p)), knownCard);
  assert.deepEqual(read.project, p, "nothing is changed");
  assert.deepEqual(read.repairedIds, [], "nothing is reported");
});

test("Project ids: the warning names each clip and track that got a new id, and shortens a long list", () => {
  const repairs = [
    { kind: "clip", from: "c1", to: "c1-2", at: "track “Shots”, clip 2" },
    { kind: "track", from: "t1", to: "t1-2", at: "track 2 “Captions”" },
  ];
  assert.equal(projectFile.listRepairedIds(repairs), "track “Shots”, clip 2 (“c1” → “c1-2”); track 2 “Captions” (“t1” → “t1-2”)");
  const many = Array.from({ length: 9 }, (_, i) => ({ kind: "clip", from: "c", to: `c-${i + 2}`, at: `track “A”, clip ${i + 2}` }));
  const text = projectFile.listRepairedIds(many);
  assert.match(text, /clip 7 \(“c” → “c-7”\) … \+3$/, "six are named and the other three are counted");
  const { STRINGS } = load(path.join(wb, "src/i18n.ts"));
  for (const locale of ["en", "zh", "ru"])
    for (const key of ["alds.import.repairedIds", "alds.start.repairedIds"]) assert.match(STRINGS[locale][key] ?? "", /\{list\}/, `${locale}: ${key} carries the list`);
});

test("Project ids: a saved project with shared ids starts with every clip, and select, edit, delete and undo act on one clip", () => {
  const { store } = bootStore({ saved: sharedIds(), search: "" });
  const s = () => store.useStore.getState();
  assert.deepEqual(labelsOf(s().project), [["first", "second"], ["third"]], "nothing is dropped at start");
  const [first, second] = s().project.tracks[0].clips;
  const third = s().project.tracks[1].clips[0];
  s().select(second.id);
  assert.equal(store.findClip(s().project, s().selectedClipId).clip.label, "second", "the selected clip is the one that was clicked");
  assert.equal(new Set([first.id, second.id, third.id]).size, 3, "three clips, three ids");
  s().updateClip(third.id, { start: 200 });
  assert.deepEqual(s().project.tracks.flatMap((t) => t.clips.map((c) => c.start)), [0, 30, 200], "an edit changes one clip");
  s().removeClip(second.id);
  assert.deepEqual(labelsOf(s().project), [["first"], ["third"]], "deleting one clip leaves the others");
  s().undo();
  assert.deepEqual(labelsOf(s().project), [["first", "second"], ["third"]], "Undo brings back exactly that clip");
  assert.deepEqual(idsOf(s().project), [[first.id, second.id], [third.id]], "with the ids it had");
});

test("Project ids: a saved project with two tracks that share an id keeps both, and track actions reach the right one", () => {
  const { store } = bootStore({ saved: sharedIds(), search: "" });
  const s = () => store.useStore.getState();
  const lower = s().project.tracks[1];
  s().addClip("alds-cta-offer", lower.id, 300);
  assert.deepEqual(s().project.tracks.map((t) => t.clips.length), [2, 2], "a clip dropped on the lower track lands on the lower track");
  s().toggleTrackHidden(lower.id);
  assert.deepEqual(s().project.tracks.map((t) => !!t.hidden), [false, true], "hiding the lower track hides the lower track");
  s().removeTrack(lower.id);
  assert.deepEqual(s().project.tracks.map((t) => t.name), ["Shots"], "deleting one track leaves the other");
});

test("Project ids: after such a start the saved copy is the corrected one, the earlier text is kept aside, and the warning is handed over once", () => {
  const { store, storage } = bootStore({ saved: sharedIds(), search: "" });
  const saved = JSON.parse(storage.get(STORE_KEY));
  assert.deepEqual(idsOf(saved), [["c1", "c1-2"], ["c1-3"]], "a reload starts from ids that are each clip's own");
  assert.deepEqual(saved.tracks.map((t) => t.id), ["t1", "t1-2"]);
  assert.deepEqual(JSON.parse(storage.get(`${STORE_KEY}-before-id-repair`)), sharedIds(), "the project as it was saved is kept under a second key");
  assert.equal(store.takeStartupRepairs().length, 3, "two clips and one track got new ids");
  assert.deepEqual(store.takeStartupRepairs(), [], "the warning is shown once");
  const again = bootStore({ saved, search: "" });
  assert.deepEqual(again.store.useStore.getState().project, saved, "the corrected project reloads unchanged");
  assert.deepEqual(again.store.takeStartupRepairs(), [], "and is not reported a second time");
  assert.equal(again.storage.has(`${STORE_KEY}-before-id-repair`), false, "a project with nothing to correct writes no second copy");
});

test("Project ids: a full browser store does not stop a project with shared ids from opening with every clip", () => {
  const storage = new Map([[STORE_KEY, JSON.stringify(sharedIds())]]);
  const refused = [];
  const localStorage = {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k) => {
      refused.push(k);
      throw new Error("QuotaExceededError");
    },
  };
  const window = { location: { search: "", pathname: "/" }, addEventListener() {}, history: { replaceState() {} }, confirm: () => true };
  const store = makeLoader({ globals: { window, localStorage } })(path.join(wb, "src/store.ts"));
  const p = store.useStore.getState().project;
  assert.equal(p.name, "Shared ids", "the saved project opens, not the demo project");
  assert.deepEqual(labelsOf(p), [["first", "second"], ["third"]]);
  assert.deepEqual(idsOf(p), [["c1", "c1-2"], ["c1-3"]]);
  assert.ok(refused.includes(`${STORE_KEY}-before-id-repair`), "it tried to keep the saved text first");
  assert.equal(storage.get(STORE_KEY), JSON.stringify(sharedIds()), "and what was saved is still there, untouched");
});

// —— finding the new work in the ALDS tab ——
test("ALDS tab: the ALDS zero can spin project is offered next to the demo commercials and opens as the file's own data", () => {
  assert.ok(Array.isArray(alds.ALDS_PROJECTS), "alds/src/index.ts exports ALDS_PROJECTS");
  const zero = alds.ALDS_PROJECTS.find((x) => x.id === "alds-zero-can-spin");
  assert.ok(zero, "the can spin project is listed");
  assert.equal(zero.file, "alds/projects/alds-zero-can-spin.json");
  assert.ok(fs.existsSync(path.join(repo, zero.file)), "the listed file exists (the command line renders it by this path)");
  assert.deepEqual(JSON.parse(JSON.stringify(zero.project)), ZERO(), "what opens is the file, not a second copy of it");
  for (const x of alds.ALDS_PROJECTS) {
    assert.ok(x.name && x.summary, `${x.id}: has a name and a one-line summary`);
    assert.equal(projectFile.readProjectFile(JSON.parse(JSON.stringify(x.project)), knownCard).unknownCards.length, 0, `${x.id}: every card is in the library`);
    assert.deepEqual(projectFile.readProjectFile(JSON.parse(JSON.stringify(x.project)), knownCard).repairedIds, [], `${x.id}: every clip and track has an id of its own (the ALDS tab opens the file as it is)`);
    assert.equal(alds.ALDS_COMMERCIALS.some((c) => c.id === x.id), false, `${x.id}: not also a demo commercial`);
  }
  const { store, log } = bootStore({ saved: savedProject(), search: "", answer: true });
  assert.equal(typeof store.openAldsProject, "function", "store.ts exports openAldsProject");
  assert.equal(store.openAldsProject("nope"), false);
  assert.equal(store.openAldsProject("alds-zero-can-spin"), true);
  assert.equal(log.confirms.length, 1, "it asks before replacing a project that has work in it");
  assert.equal(store.useStore.getState().project.name, ZERO().name);
  store.useStore.getState().undo();
  assert.equal(store.useStore.getState().project.name, "My client cut", "the previous project is one Undo away");
});

test("ALDS tab: a preset whose middle frame is empty names the frame its library thumbnail rests on", () => {
  const fx = CARDS["alds-fx-impact-splash"];
  const hit = Math.round(fx.schema.find((f) => f.key === "hitAt").default * 30);
  assert.ok(Number.isInteger(fx.posterFrame), "Impact Splash FX sets posterFrame (its 45% frame falls between the splash and the first glint)");
  assert.ok(fx.posterFrame > hit && fx.posterFrame <= hit + 8, `the thumbnail rests inside the splash (hit at frame ${hit}, poster ${fx.posterFrame})`);
  for (const c of aldsCards) if (c.posterFrame !== undefined) assert.ok(Number.isInteger(c.posterFrame) && c.posterFrame >= 0 && c.posterFrame < c.durationInFrames, `${c.id}: posterFrame is a frame of the preset`);
  const panel = fs.readFileSync(path.join(wb, "src/panels/LibraryPanel.tsx"), "utf8");
  assert.match(panel, /card\.posterFrame/, "the library thumbnail uses it");
});

// —— ALDS Phase 3B.0: reusable scenes. The engine's own tests are in test-scenes.mjs (no registry needed);
// these compare the engine and the shipped scene files with the real cards. ——
const sceneEngine = await import(pathToFileURL(path.join(repo, "alds/scenes/lib/scene-engine.mjs")).href);
const SCENE_FILES = fs.readdirSync(path.join(repo, "alds/scenes")).filter((n) => n.endsWith(".scene.json"));
const sceneDef = (file) => JSON.parse(fs.readFileSync(path.join(repo, "alds/scenes", file), "utf8"));
const sceneHost = (def, instance = {}) => ({ name: "Host", fps: def.fps, width: def.width, height: def.height, tracks: [], scenes: [{ id: "s", scene: def.id, ...instance }] });

test("Scenes: every parameter of a shipped scene is a control its preset really has, inside that control's range", () => {
  assert.ok(SCENE_FILES.length >= 2, "the can scene and one scene of another kind");
  const fits = { color: ["color", "brandColor"], image: ["image"], text: ["text", "textarea"], number: ["slider", "number"] };
  for (const file of SCENE_FILES) {
    const def = sceneDef(file);
    const clips = new Map(def.tracks.flatMap((t) => t.clips).map((c) => [c.id, c]));
    for (const p of def.parameters)
      for (const target of p.targets) {
        const card = CARDS[clips.get(target.clip).cardId];
        const field = card.schema.find((f) => f.key === target.prop);
        const at = `${file}: ${p.id} → ${target.clip}.${target.prop}`;
        assert.ok(field, `${at}: ${card.id} has no such control`);
        assert.ok(fits[p.type].includes(field.type), `${at}: a ${p.type} parameter on a ${field.type} control`);
        if (p.type !== "number") continue;
        // what the control receives at both ends of the parameter's range
        for (const end of [p.min, p.max]) {
          const got = sceneEngine.resolveProjectScenes(sceneHost(def, { parameters: { [p.id]: end }, cues: Object.fromEntries((def.cues ?? []).map((c) => [c.id, { omit: true }])) }), () => def);
          if (!got.ok) continue; // a value the scene's timing rules refuse is never handed to the control
          const v = got.project.tracks.flatMap((t) => t.clips).find((c) => c.id === `s.${target.clip}`).props[target.prop];
          assert.ok((field.min === undefined || v >= field.min - 1e-9) && (field.max === undefined || v <= field.max + 1e-9), `${at}: ${v} is outside the control's ${field.min} to ${field.max}`);
        }
      }
    for (const b of def.bindings ?? []) assert.ok(CARDS[clips.get(b.clip).cardId].schema.some((f) => f.key === b.prop), `${file}: the binding ${b.clip}.${b.prop} is a control of its preset`);
  }
});

test("Scenes: a resolved scene is an ordinary project to the project reader, and a card the library lacks is named", () => {
  for (const file of SCENE_FILES) {
    const def = sceneDef(file);
    const resolved = sceneEngine.resolveProjectScenes(sceneHost(def), () => def);
    assert.equal(resolved.ok, true, `${file}: ${resolved.errors?.map((e) => e.message).join("\n")}`);
    const read = projectFile.readProjectFile(JSON.parse(JSON.stringify(resolved.project)), knownCard);
    assert.equal(read.ok, true, file);
    assert.deepEqual(read.unknownCards, [], `${file}: every card is in the library`);
    assert.deepEqual(read.repairedIds, [], `${file}: no id had to be changed`);
    assert.deepEqual(read.project, resolved.project, `${file}: it opens value for value`);
    assert.deepEqual(resolved.instances[0].cards.filter((id) => !knownCard(id)), []);
  }
  const def = sceneDef("alds-can-spin.scene.json");
  def.tracks[0].clips[0].cardId = "aizero-custom-hook";
  const resolved = sceneEngine.resolveProjectScenes(sceneHost(def), () => def);
  assert.deepEqual(projectFile.readProjectFile(resolved.project, knownCard).unknownCards, [{ cardId: "aizero-custom-hook", clips: 1 }]);
  assert.deepEqual(resolved.instances[0].cards.filter((id) => !knownCard(id)), ["aizero-custom-hook"], "the same list a render checks before it starts");
});

// Until Phase 3B.1A the editor refused every project that held scene instances: opened as it was, it showed an
// empty timeline and saved that. It now opens such a project as its source (the references; their clips are
// worked out for the preview and never stored: scripts/test-workbench-scenes.mjs). What is still refused is a
// project whose scenes this library cannot resolve.
test("Scenes: the editor opens a project that holds scene instances as its source, and refuses one it cannot resolve", () => {
  const def = sceneDef("alds-can-spin.scene.json");
  const read = projectFile.readProjectFile(sceneHost(def), knownCard);
  assert.equal(read.ok, true, read.detail);
  assert.deepEqual(read.project.tracks, [], "the references are opened, not the clips they resolve to");
  assert.deepEqual(read.project.scenes, [{ id: "s", scene: def.id, sceneVersion: def.version }], "with the version they were resolved against written in");
  assert.deepEqual(read.pinnedScenes, [{ instance: "s", scene: def.id, version: def.version }], "which the reader reports, so the editor can say it");
  // still refused, with the scene and the instance named: a scene the library lacks, a version it does not hold
  const lost = projectFile.readProjectFile({ ...sceneHost(def), scenes: [{ id: "hero", scene: "no-such-scene" }] }, knownCard);
  assert.equal(lost.ok, false);
  assert.equal(lost.problem, "scenes");
  assert.match(lost.detail, /"hero"[\s\S]*no scene "no-such-scene"/);
  const other = projectFile.readProjectFile(sceneHost(def, { sceneVersion: def.version + 1 }), knownCard);
  assert.deepEqual([other.ok, other.problem], [false, "scenes"]);
  const { STRINGS } = load(path.join(wb, "src/i18n.ts"));
  for (const locale of ["en", "zh", "ru"]) {
    assert.match(STRINGS[locale]["alds.import.scenes"] ?? "", /\{detail\}/, `${locale}: the refusal carries the reason`);
    assert.doesNotMatch(STRINGS[locale]["alds.import.scenes"], /render-project\.mjs/, `${locale}: it no longer sends every scene project to the terminal`);
  }
  // a saved project of that kind loads at start, as the project that was saved
  const { store } = bootStore({ saved: sceneHost(def, { sceneVersion: def.version }), search: "" });
  assert.deepEqual(store.useStore.getState().project, sceneHost(def, { sceneVersion: def.version }));
  // one that cannot be resolved does not: the demo project is shown and the saved text is kept
  const unopened = bootStore({ saved: sceneHost(def, { scene: "no-such-scene" }), search: "" });
  assert.notEqual(unopened.store.useStore.getState().project.name, "Host");
  assert.equal(unopened.store.takeStartupFailure().problem, "scenes");
  // an empty list of scenes is an ordinary project
  assert.equal(projectFile.readProjectFile({ ...sceneHost(def), scenes: [] }, knownCard).ok, true);
});

test("Scenes: zoom events use the camera's own arithmetic", () => {
  const camera = load(path.join(wb, "alds-lib/src/camera.ts"));
  for (const clipSec of [2, 4, 7.5])
    for (const peak of [10, 35, 50, 55, 90])
      for (const hold of [0, 0.1, 0.5, 1, 3]) {
        const { reach, leave } = sceneEngine.zoomTurn({ zoomPeak: peak, zoomHold: hold }, clipSec);
        const z = (t) => camera.zoomAt({ move: "in-out", amount: 2, peak, hold }, t, clipSec);
        const at = `clip ${clipSec} s, peak ${peak} %, hold ${hold} s`;
        if (reach > 0.01) assert.ok(z(reach - 0.005) < 2, `${at}: still moving just before ${reach}`);
        assert.ok(Math.abs(z(reach) - 2) < 1e-9, `${at}: arrived at ${reach}`);
        assert.ok(Math.abs(z(leave) - 2) < 1e-9, `${at}: still there at ${leave}`);
        if (leave < clipSec - 0.01) assert.ok(z(leave + 0.005) < 2, `${at}: leaving just after ${leave}`);
      }
  // outside its control's range a value is held at the range, as the preset holds it
  assert.deepEqual(sceneEngine.zoomTurn({ zoomPeak: 99, zoomHold: 9 }, 4), sceneEngine.zoomTurn({ zoomPeak: 90, zoomHold: 3 }, 4));
  assert.deepEqual(sceneEngine.zoomTurn({}, 4), { reach: 1.8, leave: 2.2 }, "the camera fields' own defaults: 50 %, 0.4 s");
});

test("Scenes: glint events are the moments the effect layer lights its glints, and the hit is the moment it flashes", () => {
  const def = sceneDef("alds-can-spin.scene.json");
  const fxPreset = load(path.join(wb, "alds-lib/src/presets/impact-fx.tsx"));
  for (const parameters of [{}, { zoomPeak: 50 }, { zoomPeak: 40, zoomHold: 1, glintDelay: 0.6 }, { impactOffset: 0.1, glintGap: 0.31 }]) {
    const r = sceneEngine.resolveProjectScenes(sceneHost(def, { sound: "regenerate", parameters }), () => def);
    assert.equal(r.ok, true, JSON.stringify(parameters));
    const fx = r.project.tracks.flatMap((t) => t.clips).find((c) => c.id === "s.zero-fx");
    const ev = r.instances[0].events;
    const drawn = fxPreset.glintTimes(fx.props).map((t) => fx.start / def.fps + t);
    assert.equal(drawn.length, 3);
    drawn.forEach((t, i) => assert.ok(Math.abs(t - ev[`glint-${i + 1}`].seconds) < 1e-6, `${JSON.stringify(parameters)}: glint ${i + 1} is drawn at ${t}, the event says ${ev[`glint-${i + 1}`].seconds}`));
    assert.ok(Math.abs(fx.start / def.fps + fx.props.hitAt - ev.impact.seconds) < 1e-9, "the flash starts at the impact event");
  }
});

test("Scenes: the sound of a resolved scene plays through the audio card at speed 1, never through the Freeze path", () => {
  // Composition.tsx wraps a retimed picture clip in <Freeze>, which silences sound; an audio card is never wrapped.
  assert.equal(CARDS["audio-clip"].kind, "audio");
  const composition = fs.readFileSync(path.join(wb, "src/preview/Composition.tsx"), "utf8");
  assert.match(composition, /if \(card\.kind === "audio"\) \{\s*return \(\s*<Sequence[^>]*>\s*<Comp \{\.\.\.props\} inOffset=\{clip\.inOffset\} speed=\{clip\.speed\} \/>/, "an audio card is returned before the TimeRemap / Freeze wrapper");
  for (const file of SCENE_FILES) {
    const def = sceneDef(file);
    // also with a cue pushed before the scene start, which trims the head of its file
    const early = Object.fromEntries((def.cues ?? []).map((c) => [c.id, { offsetFrames: -200 }]));
    for (const cues of [{}, early]) {
      const resolved = sceneEngine.resolveProjectScenes(sceneHost(def, { cues }), () => def);
      assert.equal(resolved.ok, true, file);
      const sounds = resolved.project.tracks.flatMap((t) => t.clips).filter((c) => c.id.includes(".sfx-"));
      if (cues === early) assert.ok(sounds.every((c) => c.start === 0), `${file}: pushed before the scene, every sound starts at its first frame`);
      else assert.equal(sounds.length, (def.cues ?? []).length);
      for (const c of sounds) {
        assert.equal(c.cardId, "audio-clip", `${file}: ${c.id}`);
        assert.equal(c.speed, 1, `${file}: ${c.id} is not retimed`);
        assert.ok(Number.isInteger(c.inOffset) && c.inOffset >= 0, `${file}: ${c.id} trims whole frames`);
      }
    }
  }
});
