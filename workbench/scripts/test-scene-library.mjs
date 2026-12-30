// ALDS Phase 3B.1C: a commercial put together from scenes inside the Workbench: a blank project, the scene
// library, adding a scene, duplicating one, naming one. Run: node --test scripts/test-scene-library.mjs
//
// The rules under test are in alds/scenes/lib/scene-edit.mjs (pure) and workbench/src/alds/scene-library.ts
// (the editor's side: the same checks a project file passes when it is opened, then one undo step).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { resolveProjectScenes, validateSceneDefinition } from "../../alds/scenes/lib/scene-engine.mjs";
import * as edit from "../../alds/scenes/lib/scene-edit.mjs";
import { listScenes, sceneLibrary } from "../../alds/scenes/lib/scene-files.mjs";
import { makeLoader, memoryStorage, repo, wb } from "./ts-loader.mjs";

const getScene = sceneLibrary();
const CAN = "alds-can-spin";
const HOOK = "alds-hook-reveal";
const PROOFS = path.join(repo, "alds/projects/scenes");
const proof = (name) => JSON.parse(fs.readFileSync(path.join(PROOFS, `${name}.json`), "utf8"));
const frozen = (v) => {
  if (v && typeof v === "object") {
    Object.freeze(v);
    for (const x of Object.values(v)) frozen(x);
  }
  return v;
};
const empty = (extra = {}) => ({ name: "t", fps: 30, width: 1080, height: 1920, background: "#0B0B0C", tracks: [], ...extra });
const instance = (id, scene, start, extra = {}) => ({ id, scene, sceneVersion: 1, start, ...extra });
const resolved = (project) => {
  const r = resolveProjectScenes(project, getScene);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  return r;
};
const soundClips = (r) => r.project.tracks.flatMap((t) => t.clips).filter((c) => c.cardId === "audio-clip");
const clip = (id, start, duration) => ({ id, cardId: "text-title", start, duration, inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0, props: {} });

// ———————————————————————————————————————— where the commercial ends ————————————————————————————————————————

test("the end of a commercial is its last frame of content; the second of room the editor adds for the preview is not content", () => {
  assert.equal(edit.contentEnd(empty(), []), 0, "nothing in it");
  const one = empty({ scenes: [instance("a", CAN, 0)] });
  assert.equal(edit.contentEnd(one, resolved(one).instances), 120, "a 120-frame scene ends at 120, though the editor previews 150 frames");
  const late = empty({ scenes: [instance("a", CAN, 0)], tracks: [{ id: "t", name: "Own", clips: [clip("c", 200, 100)] }] });
  assert.equal(edit.contentEnd(late, resolved(late).instances), 300, "a clip of the project's own counts as content");
  const gap = empty({ scenes: [instance("a", CAN, 0), instance("b", CAN, 400)] });
  assert.equal(edit.contentEnd(gap, resolved(gap).instances), 520, "a gap a person made is kept; the end is the end of the last scene");
});

// ———————————————————————————————————————— a new instance ————————————————————————————————————————

test("a new instance gets an id no other instance has, built from its scene's id and accepted by the engine", () => {
  assert.equal(edit.newInstanceId(empty(), CAN), "can-spin");
  assert.equal(edit.newInstanceId(empty({ scenes: [instance("can-spin", CAN, 0)] }), CAN), "can-spin-2");
  assert.equal(edit.newInstanceId(empty({ scenes: [instance("can-spin", CAN, 0), instance("can-spin-2", CAN, 0)] }), CAN), "can-spin-3");
  assert.equal(edit.newInstanceId(empty({ scenes: [instance("can-spin", CAN, 0), instance("can-spin-3", CAN, 0)] }), CAN), "can-spin-2", "the lowest number that is free");
  assert.equal(edit.newInstanceId(empty({ scenes: [instance("zero", CAN, 0)] }), HOOK), "hook-reveal");
  // an id is also the first part of every clip id the scene resolves to: it must not meet a clip or a track of the project's own
  const own = empty({ tracks: [{ id: "can-spin.trk-can", name: "x", clips: [] }] });
  assert.equal(edit.newInstanceId(own, CAN), "can-spin-2", "a track of the project's own already begins with that id");
  for (const weird of ["Scène Ünïque", "___", "", "9"]) assert.match(edit.newInstanceId(empty(), weird), /^[A-Za-z0-9][A-Za-z0-9_-]*$/, `from "${weird}"`);
});

test("adding a scene appends one reference at its scene's own settings; nothing else in the project is touched", () => {
  const before = frozen(empty({ scenes: [instance("zero", CAN, 0, { parameters: { bodyColor: "#101010" } })], tracks: [{ id: "t", name: "Own", clips: [clip("c", 0, 30)] }] }));
  const def = getScene(HOOK);
  const made = edit.withNewInstance(before, def, 120);
  assert.equal(made.id, "hook-reveal");
  assert.notEqual(made.project, before);
  assert.equal(made.project.tracks, before.tracks, "the project's own tracks are the same object");
  assert.equal(made.project.scenes[0], before.scenes[0], "the scene that was there is the same object");
  assert.deepEqual(made.project.scenes[1], { id: "hook-reveal", scene: HOOK, sceneVersion: def.version, start: 120 }, "a reference: id, scene, the version it was made with, start; no copy of a setting");
  const r = resolved(made.project);
  const defaults = Object.fromEntries(def.parameters.filter((p) => p.default !== undefined).map((p) => [p.id, p.default]));
  for (const [key, value] of Object.entries(defaults)) assert.deepEqual(r.instances[1].parameters[key], value, `${key} is the scene's own`);
  assert.equal(r.instances[1].durationInFrames, 240);
  assert.equal(JSON.stringify(getScene(HOOK)), JSON.stringify(def), "the scene file is not written to");
  assert.equal(edit.withNewInstance(before, def, -7.4).project.scenes[1].start, 0, "never before frame 0, always a whole frame");
  assert.equal(edit.withNewInstance(before, def, 59.6).project.scenes[1].start, 60);
  assert.equal(edit.withNewInstance(empty(), def, 0).project.scenes.length, 1, "a project with no scenes yet gets its list");
});

test("whether a scene fits a project's frame is said in words before anything is added", () => {
  const def = getScene(CAN);
  assert.deepEqual(edit.sceneFit(empty(), def), { ok: true, reasons: [] });
  const wide = edit.sceneFit(empty({ width: 1920, height: 1080 }), def);
  assert.equal(wide.ok, false);
  assert.match(wide.reasons.join(" "), /1080×1920/);
  assert.match(wide.reasons.join(" "), /1920×1080/);
  assert.match(wide.reasons.join(" "), /not stretched/i);
  const slow = edit.sceneFit(empty({ fps: 25 }), def);
  assert.equal(slow.ok, false);
  assert.match(slow.reasons.join(" "), /30 frames per second/);
  assert.match(slow.reasons.join(" "), /25 frames per second/);
  assert.equal(edit.sceneFit(empty(), undefined).ok, false, "a scene that is not there fits nothing");
  // the engine says the same of a project that holds such an instance: the editor's sentence is a kinder one, not another rule
  assert.equal(resolveProjectScenes(empty({ width: 1920, height: 1080, scenes: [instance("a", CAN, 0)] }), getScene).errors[0].code, "frame-mismatch");
});

// ———————————————————————————————————————— a duplicate ————————————————————————————————————————

const customized = () =>
  empty({
    scenes: [
      instance("hook", HOOK, 0),
      instance("zero", CAN, 240, { name: "Peach Edition", parameters: { bodyColor: "#101010", spinTurns: -1, labelArt: "uploads/peach.svg" }, cues: { sparkle: { volume: 0.5 }, "water-bed": { omit: true } } }),
    ],
  });

test("a duplicate holds everything its original holds, under an id of its own, and shares no object with it", () => {
  const before = frozen(customized());
  const made = edit.withDuplicate(before, "zero", resolved(before).instances, getScene);
  assert.equal(made.id, "zero-2");
  const [, original, copy] = made.project.scenes;
  assert.equal(original, before.scenes[1], "the original is the same object, untouched");
  assert.equal(made.project.scenes.length, 3);
  assert.deepEqual({ ...copy, id: "zero", start: 240, name: "Peach Edition" }, original, "scene, version, artwork, colors, motion, cue settings: all there");
  assert.notEqual(copy.parameters, original.parameters, "its settings are its own object");
  assert.notEqual(copy.cues, original.cues);
  assert.notEqual(copy.cues.sparkle, original.cues.sparkle);
  assert.equal(copy.sceneVersion, 1);
  assert.equal(copy.name, "Peach Edition copy", "a suggested name that tells the two apart");
  assert.equal(made.name, "Peach Edition copy");
  // changing, resetting, moving or removing the copy never reaches the original
  const edited = edit.withParameters(made.project, "zero-2", { bodyColor: "#FFFFFF", spinTurns: undefined }, getScene);
  assert.equal(edited.scenes[1], original);
  assert.deepEqual(original.parameters, { bodyColor: "#101010", spinTurns: -1, labelArt: "uploads/peach.svg" });
  assert.equal(edit.withStart(made.project, "zero-2", 900).scenes[1], original);
  assert.equal(edit.withoutParameters(made.project, "zero-2").scenes[1], original);
  assert.deepEqual(edit.withoutInstance(made.project, "zero-2"), before, "without the copy the project is what it was");
  // and the other way round: the original can go, the copy stays whole
  const alone = edit.withoutInstance(made.project, "zero");
  assert.deepEqual(alone.scenes.map((i) => i.id), ["hook", "zero-2"]);
  assert.equal(alone.scenes[1], copy);
});

test("a duplicate is placed right after its original when that room is free, else at the real end of the commercial, and says which", () => {
  const before = customized();
  const made = edit.withDuplicate(before, "zero", resolved(before).instances, getScene);
  assert.equal(made.start, 360, "240 + 120: right after the original");
  assert.equal(made.placed, "after");
  assert.deepEqual(made.project.scenes.map((i) => i.id), ["hook", "zero", "zero-2"], "listed right after its original");

  // the hook scene is followed at once by the can scene: a copy of the hook has no room there
  const hook = edit.withDuplicate(before, "hook", resolved(before).instances, getScene);
  assert.equal(hook.placed, "end");
  assert.equal(hook.start, 360, "the end of the last scene, not the end of the padded preview (390)");
  assert.deepEqual(hook.project.scenes.map((i) => i.id), ["hook", "hook-2", "zero"]);
  const r = resolved(hook.project);
  assert.equal(edit.overlapsOf(r.instances, "hook-2").length, 0, "it covers no other scene");

  // room that is only partly free is not free
  const tight = empty({ scenes: [instance("a", CAN, 0), instance("b", CAN, 200)] });
  const copy = edit.withDuplicate(tight, "a", resolved(tight).instances, getScene);
  assert.deepEqual([copy.start, copy.placed], [320, "end"], "120–240 would run into the scene at 200");
  // a clip of the project's own lies on top of scenes by design; it does not take a scene's room, but it is content
  const mixed = empty({ scenes: [instance("a", CAN, 0)], tracks: [{ id: "t", name: "Own", clips: [clip("c", 100, 500)] }] });
  assert.deepEqual([edit.withDuplicate(mixed, "a", resolved(mixed).instances, getScene).start, edit.withDuplicate(mixed, "a", resolved(mixed).instances, getScene).placed], [120, "after"]);
  const blocked = empty({ scenes: [instance("a", CAN, 0), instance("b", CAN, 120)], tracks: [{ id: "t", name: "Own", clips: [clip("c", 100, 500)] }] });
  assert.deepEqual([edit.withDuplicate(blocked, "a", resolved(blocked).instances, getScene).start, edit.withDuplicate(blocked, "a", resolved(blocked).instances, getScene).placed], [600, "end"], "after everything, the project's own clip included");
});

test("duplicating again and again gives each copy an id and a name of its own", () => {
  let project = empty({ scenes: [instance("can-spin", CAN, 0)] });
  const ids = [];
  const names = [];
  for (let i = 0; i < 4; i++) {
    const made = edit.withDuplicate(project, "can-spin", resolved(project).instances, getScene);
    project = made.project;
    ids.push(made.id);
    names.push(made.name);
  }
  assert.deepEqual(ids, ["can-spin-2", "can-spin-3", "can-spin-4", "can-spin-5"]);
  assert.deepEqual(names, ["Can spin with impact copy", "Can spin with impact copy 2", "Can spin with impact copy 3", "Can spin with impact copy 4"]);
  assert.equal(new Set(project.scenes.map((i) => i.id)).size, 5);
  assert.deepEqual(resolved(project).instances.map((i) => i.start).sort((a, b) => a - b), [0, 120, 240, 360, 480], "no copy lies on another");
  // a copy of a copy does not grow "copy copy"
  const again = edit.withDuplicate(project, "can-spin-2", resolved(project).instances, getScene);
  assert.equal(again.name, "Can spin with impact copy 5");
  assert.equal(again.id, "can-spin-6");
  assert.equal(edit.withDuplicate(project, "nobody", resolved(project).instances, getScene), null, "an instance that is not there has no copy");
});

test("a duplicate keeps the sound standing of its original: approximate stays approximate, picture-only stays picture-only", () => {
  const approximate = empty({ scenes: [instance("zero", CAN, 0, { parameters: { zoomPeak: 50 } })] });
  const a = edit.withDuplicate(approximate, "zero", resolved(approximate).instances, getScene);
  const ra = resolved(a.project);
  for (const i of ra.instances) assert.equal(i.cues.filter((c) => c.sync === "approximate").length, 6, `${i.id}: six sounds approximate`);
  assert.equal(edit.judgeProjectInstance(a.project, a.id, getScene).kind, "approximate");

  const pictureOnly = empty({ scenes: [instance("zero", CAN, 0, { parameters: { spinDuration: 2.5 }, sound: "regenerate" })] });
  const p = edit.withDuplicate(pictureOnly, "zero", resolved(pictureOnly).instances, getScene);
  assert.equal(p.project.scenes[1].sound, "regenerate");
  assert.deepEqual(resolved(p.project).pendingSound.map((x) => x.instance), ["zero", "zero-2"], "the copy's sound is as missing as the original's");
  assert.equal(edit.judgeProjectInstance(p.project, p.id, getScene).kind, "picture-only");
});

// ———————————————————————————————————————— a name for an instance ————————————————————————————————————————

test("an instance can carry a name of its own; the id, the scene and its files stay as they are", () => {
  const before = frozen(customized());
  const named = edit.withName(before, "hook", "  Opening   Product Reveal ");
  assert.equal(named.scenes[0].name, "Opening Product Reveal", "outer spaces go, runs of spaces become one");
  assert.deepEqual({ ...named.scenes[0], name: undefined }, { ...before.scenes[0], name: undefined });
  assert.equal(named.scenes[1], before.scenes[1]);
  assert.equal(edit.withName(named, "hook", "Opening Product Reveal"), named, "the same name changes nothing");
  assert.equal(Object.hasOwn(edit.withName(named, "hook", "   ").scenes[0], "name"), false, "an empty name removes it: the scene's own name shows again");
  assert.equal(edit.withName(before, "hook", ""), before, "no name where there was none: nothing changes");
  assert.equal(edit.withName(before, "hook", "Line one\nLine\ttwo").scenes[0].name, "Line one Line two", "one line");
  assert.equal(edit.withName(before, "hook", "x".repeat(200)).scenes[0].name.length, edit.NAME_MAX);
  assert.equal(edit.withName(before, "hook", 42), before, "a name is text");
  assert.equal(edit.withName(before, "nobody", "x"), before);
  assert.equal(JSON.stringify(getScene(HOOK)).includes("Opening Product Reveal"), false, "the scene file is not renamed");
});

test("what an instance is called on screen: its own name, else its scene's name, else the scene id", () => {
  assert.equal(edit.instanceLabel({ id: "a", scene: CAN, name: "Peach Edition" }, getScene(CAN)), "Peach Edition");
  assert.equal(edit.instanceLabel({ id: "a", scene: CAN }, getScene(CAN)), "Can spin with impact");
  assert.equal(edit.instanceLabel({ id: "a", scene: "gone" }, undefined), "gone");
});

test("the engine accepts a name, refuses one that is not a short line of text, and resolves to the same film with or without it", () => {
  const plain = customized();
  plain.scenes[1] = { ...plain.scenes[1], parameters: { bodyColor: "#101010" } }; // artwork that is on disk
  delete plain.scenes[1].name;
  const named = { ...plain, scenes: [{ ...plain.scenes[0], name: "Opening Product Reveal" }, { ...plain.scenes[1], name: "Peach Edition" }] };
  const a = resolved(plain);
  const b = resolved(named);
  assert.deepEqual(b.project, a.project, "tracks, clips, ids, sounds, timing: identical. A name is for people");
  assert.deepEqual(b.instances.map((i) => i.name), ["Opening Product Reveal", "Peach Edition"], "the report carries it");
  assert.deepEqual(a.instances.map((i) => i.name), [undefined, undefined]);
  for (const bad of [42, "", "   ", "two\nlines", "x".repeat(edit.NAME_MAX + 1), { text: "x" }]) {
    const r = resolveProjectScenes({ ...plain, scenes: [{ ...plain.scenes[0], name: bad }, plain.scenes[1]] }, getScene);
    assert.equal(r.ok, false, `name ${JSON.stringify(bad).slice(0, 30)}`);
    assert.equal(r.errors[0].code, "invalid-instance");
    assert.match(r.errors[0].message, /"name"/);
  }
  // every other setting an instance does not have is still refused
  for (const extra of [{ trim: 10 }, { label: "x" }, { displayName: "x" }, { scenes: [] }]) {
    const r = resolveProjectScenes({ ...plain, scenes: [{ ...plain.scenes[0], ...extra }, plain.scenes[1]] }, getScene);
    assert.equal(r.ok, false, JSON.stringify(extra));
  }
});

// ———————————————————————————————————————— scenes that lie on each other ————————————————————————————————————————

test("where two scenes share frames, it is said which one is drawn on top; both keep their sound", () => {
  const project = empty({ scenes: [instance("first", CAN, 0), instance("second", HOOK, 100), instance("third", CAN, 500)] });
  const r = resolved(project);
  assert.deepEqual(edit.overlapsOf(r.instances, "second"), [{ id: "first", from: 100, to: 120, frames: 20, onTop: "first" }], "the instance listed first is drawn over the later one");
  assert.deepEqual(edit.overlapsOf(r.instances, "first"), [{ id: "second", from: 100, to: 120, frames: 20, onTop: "first" }]);
  assert.deepEqual(edit.overlapsOf(r.instances, "third"), []);
  assert.deepEqual(edit.overlapsOf(r.instances, "nobody"), []);
  // scenes that meet end to start do not overlap
  const tidy = empty({ scenes: [instance("a", HOOK, 0), instance("b", CAN, 240)] });
  assert.deepEqual(edit.overlapsOf(resolved(tidy).instances, "b"), []);
  // drawn order is the resolver's: the first instance's tracks come first, and tracks listed first are drawn on top
  const order = r.project.tracks.map((t) => t.id.split(".")[0]);
  assert.ok(order.indexOf("first") < order.indexOf("second"));
});

// ════════════════════════════════════════ in the editor ════════════════════════════════════════
// workbench/src/alds/scene-library.ts: what the library shows, and the actions that change the project.

const STORE_KEY = "shotcraft-workbench-project-v1";
const openEditor = ({ saved, storage } = {}) => {
  storage ??= memoryStorage(saved === undefined ? {} : { [STORE_KEY]: JSON.stringify(saved) });
  const listeners = {};
  const window = { location: { search: "", pathname: "/" }, addEventListener: (name, fn) => (listeners[name] = fn), history: { replaceState() {} }, confirm: () => true };
  const load = makeLoader({ globals: { window, document: { addEventListener() {}, visibilityState: "visible" }, localStorage: storage } });
  const store = load(path.join(wb, "src/store.ts"));
  const scenes = load(path.join(wb, "src/alds/scenes.ts"));
  const lib = load(path.join(wb, "src/alds/scene-library.ts"));
  const types = load(path.join(wb, "src/types.ts"));
  return {
    load,
    store,
    scenes,
    lib,
    types,
    storage,
    get state() {
      return store.useStore.getState();
    },
    view: () => scenes.sceneView(store.shownProject(store.useStore.getState())),
    close: () => listeners.beforeunload(),
    saved: () => JSON.parse(storage.getItem(STORE_KEY)),
    reopen: () => openEditor({ storage }),
  };
};
const history = (e) => ({ project: e.state.project, past: e.state.past, future: e.state.future });
const assertNoStep = (e, before, what) => {
  assert.equal(e.state.project, before.project, `${what}: the project is the same object`);
  assert.equal(e.state.past, before.past, `${what}: no undo step`);
  assert.equal(e.state.future, before.future, `${what}: redo untouched`);
};
const PUBLIC_ALDS = path.join(repo, "alds/public");
const MIME = { ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".wav": "audio/wav" };
const answer = (status, type, bytes = Buffer.alloc(0)) => ({ ok: status >= 200 && status < 300, status, headers: { get: (k) => (k.toLowerCase() === "content-type" ? type : null) }, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
/** A file server over alds/public, as the Workbench serves it under /alds/. `over` replaces the answer for some paths. */
const fileServer = (over = {}) => {
  const asked = [];
  const fetchFile = async (url) => {
    asked.push(url);
    if (Object.hasOwn(over, url)) return over[url]();
    const file = url.startsWith("/alds/") ? path.join(PUBLIC_ALDS, decodeURIComponent(url.slice("/alds/".length))) : null;
    if (!file || !fs.existsSync(file)) return answer(404, "text/plain");
    return answer(200, MIME[path.extname(file)] ?? "application/octet-stream", fs.readFileSync(file));
  };
  return { fetchFile, asked };
};
const server = fileServer();
const add = (e, scene, where, options = {}) => e.lib.addScene(scene, where, { fetchFile: server.fetchFile, ...options });
const duplicate = (e, id, options = {}) => e.lib.duplicateScene(id, { fetchFile: server.fetchFile, ...options });
const blank = (e) => (e.lib.startNewCommercial(), e);

// ———————————————————————————————————————— the library ————————————————————————————————————————

test("the library lists every scene file of the folder, and what it says of each is read from the file", () => {
  const e = openEditor();
  const entries = e.lib.sceneEntries();
  assert.deepEqual(entries.map((x) => x.id).sort(), listScenes(), "the folder is the list");
  for (const entry of entries) {
    const def = getScene(entry.id);
    assert.equal(entry.name, def.name);
    assert.equal(entry.summary, def.summary);
    assert.deepEqual([entry.width, entry.height, entry.fps, entry.durationInFrames], [def.width, def.height, def.fps, def.durationInFrames]);
    assert.equal(entry.seconds, def.durationInFrames / def.fps);
    assert.deepEqual(entry.groups, def.groups, "what can be customized: the file's own groups");
    assert.equal(entry.settings, def.parameters.length);
    assert.equal(entry.sounds, def.cues.length);
    assert.equal(entry.retimable, def.soundGenerator !== undefined);
    assert.deepEqual(entry.problems, []);
    assert.equal(entry.thumbnail, `alds/scenes/${def.id}.jpg`, "a still by the scene's id, by convention");
  }
  const can = entries.find((x) => x.id === CAN);
  assert.deepEqual([can.seconds, can.sounds, can.retimable, can.artwork], [4, 7, true, 1]);
  const hook = entries.find((x) => x.id === HOOK);
  assert.deepEqual([hook.seconds, hook.sounds, hook.retimable, hook.artwork], [8, 2, false, 1]);
});

test("a scene file the Workbench has never seen gets an entry from its own contents; one that is broken is listed with what is wrong", () => {
  const e = openEditor();
  const future = { ...JSON.parse(JSON.stringify(getScene(CAN))), id: "bottle-pour", name: "Bottle pour", summary: "A bottle tips and pours.", durationInFrames: 120 };
  const entry = e.lib.sceneEntry(future);
  assert.deepEqual([entry.id, entry.name, entry.summary, entry.thumbnail, entry.problems.length], ["bottle-pour", "Bottle pour", "A bottle tips and pours.", "alds/scenes/bottle-pour.jpg", 0]);
  const broken = e.lib.sceneEntry({ ...future, durationInFrames: -3 });
  assert.equal(broken.name, "Bottle pour");
  assert.ok(broken.problems.length > 0);
  assert.match(broken.problems.join(" "), /durationInFrames/);
  assert.equal(e.lib.sceneEntry({ nonsense: true }).problems.length > 0, true, "anything at all can be listed without a crash");
});

test("the list of scene files the Workbench is built with is written from the folder: a new file appears without a line of code", async () => {
  const { sceneIndexSource } = await import("../../alds/scripts/gen-scene-index.mjs");
  const current = fs.readFileSync(path.join(repo, "alds/src/scenes.ts"), "utf8");
  assert.equal(current, sceneIndexSource(path.join(repo, "alds/scenes")), "alds/src/scenes.ts is what the folder gives today");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "scene-index-"));
  for (const f of fs.readdirSync(path.join(repo, "alds/scenes")).filter((f) => f.endsWith(".scene.json"))) fs.copyFileSync(path.join(repo, "alds/scenes", f), path.join(dir, f));
  fs.writeFileSync(path.join(dir, "bottle-pour.scene.json"), "{}");
  fs.writeFileSync(path.join(dir, "notes.txt"), "not a scene");
  const withNew = sceneIndexSource(dir);
  assert.match(withNew, /from "\.\.\/scenes\/bottle-pour\.scene\.json";/);
  assert.doesNotMatch(withNew, /notes/);
  assert.equal((withNew.match(/^import /gm) ?? []).length, 3);
});

// ———————————————————————————————————————— a new commercial ————————————————————————————————————————

test("a new commercial is an empty portrait project: 1080×1920, 30 frames a second, no clip, no scene, nothing to lose", () => {
  const e = openEditor({ saved: proof("proof-c-two-scenes") });
  const made = e.lib.blankCommercial();
  assert.deepEqual([made.width, made.height, made.fps], [1080, 1920, 30]);
  assert.equal(typeof made.name, "string");
  assert.ok(made.name.trim());
  assert.match(made.background, /^#[0-9A-Fa-f]{6}$/);
  assert.equal(made.tracks.flatMap((t) => t.clips).length, 0, "no clip");
  assert.equal(made.scenes, undefined, "no scene");
  assert.equal(made.brand, undefined);
  assert.equal(e.store.hasWork(made), false, "replacing it later needs no question");
  assert.equal(e.lib.commercialLength(made).frames, 0);
  const file = e.load(path.join(wb, "src/alds/project-file.ts"));
  assert.equal(file.readProjectFile(JSON.parse(JSON.stringify(made)), () => true).ok, true, "it is a project the editor opens again");
  assert.equal(e.lib.blankCommercial("  Lumen launch  ").name, "Lumen launch");
});

test("starting a new commercial replaces the project in one step; Undo brings the whole previous project back", () => {
  const e = openEditor({ saved: proof("proof-c-two-scenes") });
  const before = e.state.project;
  e.state.selectScene("yuzu");
  e.state.setPlayhead(77);
  e.lib.startNewCommercial();
  assert.equal(e.view().hasScenes, false);
  assert.equal(e.state.selectedSceneId, null);
  assert.equal(e.state.playhead, 0);
  assert.equal(e.state.past.length, 1);
  e.close();
  assert.equal(e.saved().scenes, undefined, "the blank project is what is saved now");
  e.state.undo();
  assert.deepEqual(e.state.project, before, "one Undo: scenes, settings, everything");
});

// ———————————————————————————————————————— adding a scene ————————————————————————————————————————

test("the required assembly, in the editor: hook at 0, can at 240, a duplicate at 360; 480 frames, sixteen sounds, impacts at 299 and 419", async () => {
  const e = blank(openEditor());
  const first = await add(e, HOOK, "end");
  assert.deepEqual([first.ok, first.id, first.start], [true, "hook-reveal", 0]);
  assert.equal(e.lib.commercialLength(e.state.project).frames, 240);
  assert.equal(e.types.projectDuration(e.view().project), 270, "the editor previews a second more than there is");
  const second = await add(e, CAN, "end");
  assert.deepEqual([second.ok, second.id, second.start], [true, "can-spin", 240], "at the end of the content, not at 270");
  const third = await duplicate(e, "can-spin");
  assert.deepEqual([third.ok, third.id, third.start, third.placed], [true, "can-spin-2", 360, "after"]);
  const view = e.view();
  assert.equal(view.ok, true);
  assert.deepEqual(view.instances.map((i) => [i.id, i.start, i.end]), [["hook-reveal", 0, 240], ["can-spin", 240, 360], ["can-spin-2", 360, 480]]);
  assert.deepEqual(e.lib.commercialLength(e.state.project), { frames: 480, seconds: 16, previewFrames: 510 });
  assert.equal(soundClips(view).length, 16, "2 + 7 + 7");
  assert.deepEqual(view.instances.map((i) => i.events.impact?.timelineFrame), [undefined, 299, 419]);
  assert.equal(e.state.past.length, 4, "new commercial, add, add, duplicate: four steps");
  assert.deepEqual(e.state.project.scenes.map((i) => Object.keys(i)), [["id", "scene", "sceneVersion", "start"], ["id", "scene", "sceneVersion", "start"], ["id", "scene", "sceneVersion", "name", "start"]], "references only; no clip of a scene is in the project");
  assert.equal(e.state.project.tracks.flatMap((t) => t.clips).length, 0);
});

test("an added scene is selected, is one undo step, and leaves what was there untouched", async () => {
  const e = openEditor({ saved: proof("mixed-scene-and-clips") });
  const before = history(e);
  const ownEnd = Math.max(...before.project.tracks.flatMap((t) => t.clips).map((c) => c.start + c.duration));
  const sceneEnd = e.view().instances[0].end;
  const made = await add(e, HOOK, "end");
  assert.equal(made.ok, true);
  assert.equal(made.start, Math.max(ownEnd, sceneEnd), "after the last content, the project's own clips included");
  assert.equal(e.state.selectedSceneId, made.id, "its settings open");
  assert.equal(e.state.selectedClipId, null);
  assert.equal(e.state.past.length, before.past.length + 1);
  assert.equal(e.state.project.tracks, before.project.tracks, "the project's own tracks are the same object");
  assert.equal(e.state.project.scenes[0], before.project.scenes[0]);
  e.state.undo();
  assert.equal(e.state.project, before.project);
  assert.equal(e.state.selectedSceneId, null, "the scene that is gone is not selected");
  e.state.redo();
  assert.equal(e.state.project.scenes.length, 2);
});

test("a scene can be put at the playhead or at a frame; where it shares frames with another scene, the answer says which one covers which, and nothing is moved", async () => {
  const e = blank(openEditor());
  await add(e, CAN, "end");
  e.state.setPlayhead(100);
  const made = await add(e, HOOK, "playhead");
  assert.deepEqual([made.ok, made.start], [true, 100]);
  assert.deepEqual(made.overlaps, [{ id: "can-spin", from: 100, to: 120, frames: 20, onTop: "can-spin" }]);
  assert.deepEqual(e.view().instances.map((i) => i.start), [0, 100], "the first scene stays where it was");
  const far = await add(e, CAN, { frame: 900 });
  assert.deepEqual([far.start, far.overlaps.length], [900, 0]);
  assert.deepEqual(e.lib.sceneOverlaps(e.view(), "hook-reveal").map((o) => o.id), ["can-spin"], "and it can be asked again later, for the inspector");
  assert.equal(e.lib.commercialLength(e.state.project).frames, 1020);
});

test("a scene that does not fit the project's frame is refused in words; the project, its history and what is saved stay as they were", async () => {
  const wide = { name: "Wide", fps: 30, width: 1920, height: 1080, background: "#000000", tracks: [{ id: "t1", name: "Shots", clips: [clip("c1", 0, 60)] }] };
  const e = openEditor({ saved: wide });
  const before = history(e);
  for (const where of ["end", "playhead", { frame: 30 }]) {
    const made = await add(e, CAN, where);
    assert.equal(made.ok, false);
    assert.match(made.reasons.join(" "), /1080×1920/);
    assert.match(made.reasons.join(" "), /1920×1080/);
    assertNoStep(e, before, "a refused scene");
  }
  assert.deepEqual([e.state.project.width, e.state.project.height], [1920, 1080], "the project's frame is never changed for a scene");
  assert.equal(e.lib.sceneFits(e.state.project, CAN).ok, false, "and the library can say so before anything is tried");
  assert.equal(e.lib.sceneFits(e.lib.blankCommercial(), CAN).ok, true);
});

test("a scene that is not in the library, a scene file that is broken, a scene whose files are missing: each is refused and changes nothing", async () => {
  const e = blank(openEditor());
  await add(e, HOOK, "end");
  const before = history(e);
  const unknown = await add(e, "no-such-scene", "end");
  assert.equal(unknown.ok, false);
  assert.match(unknown.reasons.join(" "), /not in this Workbench's scene library/);
  assertNoStep(e, before, "an unknown scene");

  const broken = { ...JSON.parse(JSON.stringify(getScene(CAN))), durationInFrames: -3 };
  const bad = await add(e, CAN, "end", { getScene: (id) => (id === CAN ? broken : getScene(id)) });
  assert.equal(bad.ok, false);
  assert.match(bad.reasons.join(" "), /durationInFrames/);
  assertNoStep(e, before, "a broken scene file");

  const gone = fileServer({ "/alds/demo/label-wrap/alds-zero-can.svg": () => answer(404, "text/plain"), "/alds/audio/alds-zero/impact.wav": () => answer(200, "text/html") });
  const missing = await add(e, CAN, "end", { fetchFile: gone.fetchFile });
  assert.equal(missing.ok, false);
  assert.match(missing.reasons.join("\n"), /alds-zero-can\.svg/);
  assert.match(missing.reasons.join("\n"), /impact\.wav/);
  assertNoStep(e, before, "missing files");
  assert.equal(e.view().instances.length, 1);
});

test("the project changes while a scene's files are being checked: the scene is not added to whatever is open by then", async () => {
  const e = blank(openEditor());
  let release;
  const slow = { fetchFile: (url) => new Promise((yes) => (release = () => yes(server.fetchFile(url)))) };
  const pending = e.lib.addScene(CAN, "end", slow);
  await Promise.resolve();
  e.state.setProject(proof("proof-e-hook-reveal")); // another project is opened meanwhile
  const other = history(e);
  let made;
  pending.then((outcome) => (made = outcome));
  while (!made) {
    const go = release;
    release = undefined;
    go?.();
    await new Promise((r) => setTimeout(r, 1));
  }
  assert.equal(made.ok, false);
  assert.match(made.reasons.join(" "), /changed/i);
  assertNoStep(e, other, "a late answer");
});

// ———————————————————————————————————————— duplicating ————————————————————————————————————————

test("Duplicate makes an independent second instance in one step and selects it; the original never changes with it", async () => {
  const e = blank(openEditor());
  await add(e, HOOK, "end");
  await add(e, CAN, "end");
  e.state.commitScene(edit.withParameters(e.state.project, "can-spin", { bodyColor: "#3A1F14", zoomPeak: 50 }, getScene));
  e.lib.renameScene("can-spin", "Coffee Product Spin");
  const original = e.state.project.scenes[1];
  const steps = e.state.past.length;
  const made = await duplicate(e, "can-spin");
  assert.deepEqual([made.ok, made.id, made.name, made.start, made.placed], [true, "can-spin-2", "Coffee Product Spin copy", 360, "after"]);
  assert.equal(e.state.past.length, steps + 1, "one step");
  assert.equal(e.state.selectedSceneId, "can-spin-2");
  assert.equal(e.state.project.scenes[1], original, "the original is the same object");
  assert.deepEqual(e.state.project.scenes[2].parameters, original.parameters);
  assert.notEqual(e.state.project.scenes[2].parameters, original.parameters);
  // six sounds of each are approximate, and each says so for itself
  assert.deepEqual(e.view().sound.map((s) => s.headline), ["none", "approximate", "approximate"]);

  // edit, reset, move and remove the copy: the original is the same object after each
  e.state.commitScene(edit.withParameters(e.state.project, "can-spin-2", { bodyColor: "#F2C1A0" }, getScene));
  assert.equal(e.state.project.scenes[1], original);
  e.state.commitScene(edit.withoutParameters(e.state.project, "can-spin-2"));
  assert.equal(e.state.project.scenes[1], original);
  assert.deepEqual(e.view().sound.map((s) => s.headline), ["none", "approximate", "none"], "the copy at the scene's own timing is exact again; the original is not");
  e.state.commitScene(edit.withStart(e.state.project, "can-spin-2", 600));
  assert.equal(e.state.project.scenes[1], original);
  // remove the original: the copy stays whole
  e.state.removeScene("can-spin");
  assert.deepEqual(e.state.project.scenes.map((i) => i.id), ["hook-reveal", "can-spin-2"]);
  assert.equal(e.view().ok, true);
  // undo all the way back to the moment before the duplicate
  for (let i = 0; i < 5; i++) e.state.undo();
  assert.deepEqual(e.state.project.scenes.map((i) => i.id), ["hook-reveal", "can-spin"]);
  assert.equal(e.state.project.scenes[1], original);
});

test("Duplicate says where the copy went when the room after the original is taken", async () => {
  const e = blank(openEditor());
  await add(e, HOOK, "end");
  await add(e, CAN, "end");
  const made = await duplicate(e, "hook-reveal");
  assert.deepEqual([made.ok, made.start, made.placed], [true, 360, "end"]);
  assert.deepEqual(e.lib.sceneOverlaps(e.view(), made.id), [], "it lies on no other scene");
  assert.equal(e.state.selectedSceneId, made.id);
});

test("a picture-only scene stays picture-only as a duplicate, and the film still may not be exported as finished", async () => {
  const e = blank(openEditor());
  await add(e, CAN, "end");
  e.state.commitScene(edit.withSound(edit.withParameters(e.state.project, "can-spin", { spinDuration: 2.5 }, getScene), "can-spin", "regenerate"));
  await add(e, HOOK, "end"); // a scene whose sound is all there
  assert.deepEqual(e.view().pendingSound, ["can-spin"]);
  assert.equal(e.scenes.needsSoundRender(e.view()), true, "sound that works elsewhere does not hide the sound that is missing here");
  const made = await duplicate(e, "can-spin");
  assert.equal(made.ok, true);
  assert.deepEqual(e.view().pendingSound, ["can-spin", "can-spin-2"]);
  assert.equal(e.scenes.needsSoundRender(e.view()), true);
  e.state.removeScene("can-spin");
  assert.deepEqual(e.view().pendingSound, ["can-spin-2"], "with its original gone the copy is still picture-only");
});

test("Duplicate of a scene that is not there, or in a project whose scenes cannot be resolved, changes nothing", async () => {
  const e = blank(openEditor());
  await add(e, CAN, "end");
  const before = history(e);
  const made = await duplicate(e, "nobody");
  assert.equal(made.ok, false);
  assertNoStep(e, before, "no such instance");
});

// ———————————————————————————————————————— naming ————————————————————————————————————————

test("renaming is one undo step, is saved and reopened, and changes nothing that is drawn or heard", async () => {
  const e = blank(openEditor());
  await add(e, HOOK, "end");
  await add(e, CAN, "end");
  const drawn = JSON.stringify(e.view().project);
  const steps = e.state.past.length;
  assert.equal(e.lib.renameScene("hook-reveal", "Opening Product Reveal"), true);
  assert.equal(e.state.past.length, steps + 1);
  assert.equal(e.lib.renameScene("hook-reveal", "Opening Product Reveal"), false, "the same name again is no step");
  assert.equal(e.state.past.length, steps + 1);
  assert.equal(JSON.stringify(e.view().project), drawn, "the resolved project is identical");
  assert.deepEqual(e.scenes.sceneBlocks(e.view()).map((b) => [b.id, b.label, b.name]), [["hook-reveal", "Opening Product Reveal", "Headline hook into product reveal"], ["can-spin", "Can spin with impact", "Can spin with impact"]]);
  e.close();
  const again = e.reopen();
  assert.equal(again.state.project.scenes[0].name, "Opening Product Reveal");
  assert.equal(again.state.project.scenes[0].id, "hook-reveal", "the id is what it was");
  e.state.undo();
  assert.equal(e.state.project.scenes[0].name, undefined);
  e.state.redo();
  assert.equal(e.state.project.scenes[0].name, "Opening Product Reveal");
  assert.equal(e.lib.renameScene("hook-reveal", ""), true, "an empty name goes back to the scene's own");
  assert.equal(e.scenes.sceneBlocks(e.view())[0].label, "Headline hook into product reveal");
});

// ———————————————————————————————————————— keeping the project ————————————————————————————————————————

test("all scenes removed: the commercial is empty again, and a scene can be added as into a new one", async () => {
  const e = blank(openEditor());
  await add(e, HOOK, "end");
  await add(e, CAN, "end");
  e.state.removeScene("hook-reveal");
  e.state.removeScene("can-spin");
  assert.equal(e.state.project.scenes, undefined);
  assert.equal(e.view().hasScenes, false);
  assert.equal(e.lib.commercialLength(e.state.project).frames, 0);
  const made = await add(e, CAN, "end");
  assert.deepEqual([made.ok, made.id, made.start], [true, "can-spin", 0]);
});

test("many edits, then save and reopen: the saved text is the source project, and it opens as the same film", async () => {
  const e = blank(openEditor());
  await add(e, HOOK, "end");
  await add(e, CAN, "end");
  await duplicate(e, "can-spin");
  e.lib.renameScene("can-spin-2", "Peach Edition");
  e.state.commitScene(edit.withParameters(e.state.project, "can-spin-2", { accentColor: "#E88A6A", headline: undefined }, getScene));
  e.state.commitScene(edit.withParameters(e.state.project, "hook-reveal", { headline: "Cold brew,\nno queue" }, getScene));
  e.state.commitScene(edit.withStart(e.state.project, "can-spin-2", 400));
  e.state.undo();
  e.state.redo();
  e.state.commitScene(edit.withStart(e.state.project, "can-spin-2", 360));
  const source = JSON.parse(JSON.stringify(e.state.project));
  const drawn = JSON.stringify(e.view().project);
  e.close();
  assert.deepEqual(e.saved(), source);
  assert.equal(JSON.stringify(e.saved()).includes("audio-clip"), false, "no resolved clip is ever saved");
  const again = e.reopen();
  assert.deepEqual(again.state.project, source);
  assert.equal(JSON.stringify(again.view().project), drawn);
  // and as an exported file through Import
  const open = again.load(path.join(wb, "src/alds/open-project.ts"));
  const blankAgain = blank(again);
  const result = await open.openProjectText(JSON.stringify(source, null, 2), server.fetchFile);
  assert.equal(result.opened, true, result.messages.join(" "));
  assert.deepEqual(blankAgain.state.project.scenes, source.scenes);
});

test("the scene files are never written to by adding, duplicating, renaming or editing", async () => {
  const sums = () => fs.readdirSync(path.join(repo, "alds/scenes")).filter((f) => f.endsWith(".json")).map((f) => [f, fs.readFileSync(path.join(repo, "alds/scenes", f), "utf8").length]);
  const before = sums();
  const e = blank(openEditor());
  const held = JSON.stringify(e.scenes.sceneDefinition(CAN));
  await add(e, CAN, "end");
  await duplicate(e, "can-spin");
  e.lib.renameScene("can-spin-2", "Second");
  e.state.commitScene(edit.withParameters(e.state.project, "can-spin-2", { bodyColor: "#FFFFFF" }, getScene));
  assert.equal(JSON.stringify(e.scenes.sceneDefinition(CAN)), held, "the definition in memory is what it was");
  assert.deepEqual(sums(), before);
});

// ———————————————————————————————————————— keys ————————————————————————————————————————

test("Ctrl+D and Command+D duplicate the selected scene, a selected clip as before, and nothing while a field has the keyboard", () => {
  const e = openEditor();
  const keys = e.load(path.join(wb, "src/alds/scene-keys.ts"));
  const body = { tagName: "BODY" };
  const press = (extra, state) => keys.duplicateKeyAction({ key: "d", target: body, ...extra }, { selectedSceneId: null, selectedClipId: null, ...state });
  assert.equal(press({ ctrlKey: true }, { selectedSceneId: "a" }), "duplicate-scene");
  assert.equal(press({ metaKey: true }, { selectedSceneId: "a" }), "duplicate-scene");
  assert.equal(press({ metaKey: true, key: "D" }, { selectedSceneId: "a" }), "duplicate-scene");
  assert.equal(press({ ctrlKey: true }, { selectedClipId: "c" }), "duplicate-clip", "an ordinary clip is duplicated as it always was");
  assert.equal(press({ ctrlKey: true }, {}), "nothing", "the browser's own Ctrl+D (bookmark) is still held back, as before");
  assert.equal(press({}, { selectedSceneId: "a" }), null, "a plain d is a letter");
  assert.equal(press({ ctrlKey: true, target: { tagName: "INPUT", type: "text" } }, { selectedSceneId: "a" }), null, "in a text field the key belongs to the field");
  assert.equal(press({ ctrlKey: true, target: { tagName: "INPUT", type: "range" } }, { selectedSceneId: "a" }), "duplicate-scene", "a slider holds no text");
});

test("after a number was typed in a setting, Ctrl+D still duplicates the scene; where words are typed the key stays with the field", () => {
  const e = openEditor();
  const keys = e.load(path.join(wb, "src/alds/scene-keys.ts"));
  const press = (target) => keys.duplicateKeyAction({ key: "d", ctrlKey: true, target }, { selectedSceneId: "a", selectedClipId: null });
  assert.equal(press({ tagName: "INPUT", type: "number" }), "duplicate-scene", "a number field: Ctrl+D edits nothing in it");
  assert.equal(press({ tagName: "SELECT" }), "duplicate-scene", "a list");
  assert.equal(press({ tagName: "BUTTON" }), "duplicate-scene", "a button that still has the keyboard after a click");
  for (const type of ["text", "search", "url", "email", "password", "tel", ""]) assert.equal(press({ tagName: "INPUT", type }), null, `an input of type "${type}"`);
  assert.equal(press({ tagName: "TEXTAREA" }), null, "a text area");
  assert.equal(press({ tagName: "DIV", isContentEditable: true }), null, "editable text on the canvas");
});

// ———————————————————————————————————————— what a scene file says for the library ————————————————————————————————————————

test("a scene file can say which frame stands for it and that it fills the frame; a wrong value is refused, and neither is needed", () => {
  for (const id of [CAN, HOOK]) {
    const def = getScene(id);
    assert.equal(def.fillsFrame, true, `${id} paints its own background`);
    assert.ok(Number.isInteger(def.posterFrame) && def.posterFrame >= 0 && def.posterFrame < def.durationInFrames, `${id}: a frame of its own for the still`);
  }
  const said = (change) => validateSceneDefinition({ ...JSON.parse(JSON.stringify(getScene(CAN))), ...change }).map((e) => e.message).join(" ");
  assert.match(said({ posterFrame: 120 }), /posterFrame/, "a frame the scene does not have");
  assert.match(said({ posterFrame: 1.5 }), /posterFrame/);
  assert.match(said({ posterFrame: -1 }), /posterFrame/);
  assert.match(said({ fillsFrame: "yes" }), /fillsFrame/);
  assert.equal(said({ posterFrame: undefined, fillsFrame: undefined }), "", "both are optional");
  // neither is read when a scene is resolved: the film is the same without them
  const project = empty({ scenes: [instance("a", CAN, 0)] });
  const bare = { ...getScene(CAN) };
  delete bare.posterFrame;
  delete bare.fillsFrame;
  assert.deepEqual(resolveProjectScenes(project, () => bare).project, resolved(project).project);
});

test("each scene of the library has its still where the library looks for it, small enough to show several at once", () => {
  for (const id of listScenes()) {
    const file = path.join(PUBLIC_ALDS, "scenes", `${id}.jpg`);
    assert.ok(fs.existsSync(file), `${id}: alds/public/scenes/${id}.jpg (node alds/scripts/render-scene-stills.mjs)`);
    const bytes = fs.readFileSync(file);
    assert.deepEqual([bytes[0], bytes[1]], [0xff, 0xd8], `${id}: a JPEG`);
    assert.ok(bytes.length < 80_000, `${id}: ${bytes.length} bytes`);
  }
});

// ———————————————————————————————————————— what the editor says after an action ————————————————————————————————————————

test("after adding or duplicating, the editor says where the scene went and, if it shares frames, which scene hides which", async () => {
  const e = blank(openEditor());
  const first = await add(e, CAN, "end");
  assert.deepEqual(e.lib.outcomeLines("added", first, e.state.project), ['Added "Can spin with impact" (can-spin) at 0.00 s (frame 0).']);
  e.state.setPlayhead(100);
  const second = await add(e, HOOK, "playhead");
  const said = e.lib.outcomeLines("added", second, e.state.project);
  assert.equal(said[0], 'Added "Headline hook into product reveal" (hook-reveal) at 3.33 s (frame 100).');
  assert.match(said[1], /"Can spin with impact" \(can-spin\) is drawn on top of it from frame 100 to frame 120 \(0\.67 s\)\./);
  assert.match(said[1], /fills the frame, so this scene cannot be seen there/);
  assert.match(said[2], /sounds of both still play\. Nothing was moved/);
  // the same lines, for the inspector, for as long as the two share frames; seen from the scene on top it reads the other way round
  assert.deepEqual(e.lib.overlapLines(e.state.project, "hook-reveal"), said.slice(1));
  assert.match(e.lib.overlapLines(e.state.project, "can-spin")[0], /^It is drawn on top of "Headline hook into product reveal" \(hook-reveal\) .* It fills the frame, so .* cannot be seen there\.$/);
  e.state.commitScene(edit.withStart(e.state.project, "hook-reveal", 120));
  assert.deepEqual(e.lib.overlapLines(e.state.project, "hook-reveal"), [], "moved apart: nothing to say");

  e.lib.renameScene("hook-reveal", "Opening");
  const copy = await duplicate(e, "can-spin");
  assert.match(e.lib.outcomeLines("duplicated", copy, e.state.project)[0], /^The frames right after the original are taken by another scene, so the copy "Can spin with impact copy" was placed at the end of the commercial, at 12\.00 s \(frame 360\)\.$/);
  const next = await duplicate(e, copy.id);
  assert.equal(e.lib.outcomeLines("duplicated", next, e.state.project)[0], 'Duplicated as "Can spin with impact copy 2", right after the original, at 16.00 s (frame 480).');
  assert.deepEqual(e.lib.outcomeLines("added", { ok: false, reasons: ["Because."], overlaps: [] }, e.state.project), ["Because."], "a refusal is said as it is");
  assert.equal(e.lib.calledName(e.state.project, "hook-reveal"), '"Opening"', "a scene with a name of its own is called by it");
});
