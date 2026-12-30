// ALDS Phase 3B.1A: scene projects in the Workbench — open, preview, play, save, reopen, export.
//
// The editor holds two things and must never confuse them:
//   the source project    what the person owns: ordinary tracks, scene references and each instance's settings.
//                         This is what is saved, exported as JSON and kept in the undo history.
//   the resolved project  ordinary tracks and clips worked out from it by alds/scenes/lib/scene-engine.mjs.
//                         This is what the preview draws and what durations are measured on. It is never stored.
// These tests run the Workbench's real sources (store, project reader, scene view) in Node; the six proof
// projects of Phase 3B.0 are the fixtures. Run: npm --prefix workbench run test:alds
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { makeLoader, memoryStorage, repo, wb } from "./ts-loader.mjs";

const load = makeLoader();
const types = load(path.join(wb, "src/types.ts"));
const scenes = load(path.join(wb, "src/alds/scenes.ts"));

const PROOFS = path.join(repo, "alds/projects/scenes");
const proof = (name) => JSON.parse(fs.readFileSync(path.join(PROOFS, `${name}.json`), "utf8"));
const clipsOf = (project) => project.tracks.flatMap((t) => t.clips);
const soundsOf = (project) => clipsOf(project).filter((c) => c.cardId === "audio-clip");
/** What each proof project must come to, from the Phase 3B.0 report. */
const EXPECTED = {
  "proof-a-zero-scene": { instances: 1, frames: 120, sounds: 7, clips: 10, impacts: [59] },
  "proof-b-yuzu": { instances: 1, frames: 120, sounds: 7, clips: 10, impacts: [59] },
  "proof-c-two-scenes": { instances: 2, frames: 240, sounds: 14, clips: 20, impacts: [59, 179] },
  "proof-d-retimed": { instances: 1, frames: 120, sounds: 7, clips: 10, impacts: [53] },
  "proof-d-retimed-new-sound": { instances: 1, frames: 120, sounds: 0, clips: 3, impacts: [53], pending: ["zero"] },
  "proof-e-hook-reveal": { instances: 1, frames: 240, sounds: 2, clips: 5, impacts: [] },
};

// —— the scene library the editor carries ——

test("the editor's scene library is the scene files of alds/scenes, every one of them", () => {
  const files = fs.readdirSync(path.join(repo, "alds/scenes")).filter((n) => n.endsWith(".scene.json")).sort();
  const onDisk = files.map((f) => JSON.parse(fs.readFileSync(path.join(repo, "alds/scenes", f), "utf8")));
  assert.deepEqual(scenes.sceneIds(), onDisk.map((d) => d.id).sort(), "a scene file that is not in alds/src/scenes.ts would open from a terminal and not in the editor");
  for (const def of onDisk) assert.deepEqual(scenes.sceneDefinition(def.id), def, `${def.id}: the editor reads the same definition as the render script`);
  assert.equal(scenes.sceneDefinition("no-such-scene"), undefined);
  assert.equal(scenes.sceneDefinition("../projects/alds-zero-can-spin"), undefined, "an id is a name, never a path");
  assert.equal(scenes.sceneDefinition("constructor"), undefined, "and never a property of the table it is kept in");
});

// —— Problem A: a scene project has a duration ——

test("Problem A: the six proof projects have their real length in the editor, with and without preview padding", () => {
  for (const [name, want] of Object.entries(EXPECTED)) {
    const source = proof(name);
    assert.equal(types.projectEndFrame(source), 0, `${name}: measured on the source alone, a scene project is empty (the reported problem)`);
    const view = scenes.sceneView(source);
    assert.equal(view.ok, true, `${name}: ${JSON.stringify(view.errors)}`);
    assert.equal(view.hasScenes, true);
    assert.equal(types.projectEndFrame(view.project), want.frames, `${name}: exact length, as an export uses it`);
    assert.equal(types.projectDuration(view.project), Math.max(5 * 30, want.frames + 30), `${name}: the preview keeps its one second of room after the content, and its 5 s minimum`);
    assert.equal(view.instances.length, want.instances, name);
    assert.equal(clipsOf(view.project).length, want.clips, `${name}: clips`);
    assert.equal(new Set(clipsOf(view.project).map((c) => c.id)).size, want.clips, `${name}: every resolved clip has an id of its own`);
    assert.equal(soundsOf(view.project).length, want.sounds, `${name}: sound clips`);
    assert.deepEqual(view.instances.flatMap((i) => (i.events.impact ? [i.events.impact.timelineFrame] : [])), want.impacts, `${name}: impact frames`);
    assert.deepEqual(view.pendingSound, want.pending ?? [], `${name}: sound still to be made`);
  }
});

test("no part of the editor measures the length of the source project", () => {
  // Timeline ruler, player, playhead range and the frame of a still export all need the resolved length.
  for (const file of ["src/timeline/Timeline.tsx", "src/preview/PreviewPanel.tsx", "src/App.tsx"]) {
    const src = fs.readFileSync(path.join(wb, file), "utf8");
    assert.doesNotMatch(src, /project(?:Duration|EndFrame)\(\s*project\s*\)/, `${file} measures the source project: a scene project would be 0 frames long there`);
    assert.match(src, /sceneView|useSceneView/, `${file} reads the resolved project`);
  }
});

// —— source and resolved stay apart ——

test("resolving never changes the source project, and never hands the source its resolved clips", () => {
  for (const name of Object.keys(EXPECTED)) {
    const source = proof(name);
    const before = JSON.stringify(source);
    const view = scenes.sceneView(source);
    assert.equal(JSON.stringify(source), before, `${name}: the source is untouched`);
    assert.notEqual(view.project, source);
    assert.equal("scenes" in view.project, false, `${name}: the resolved project is an ordinary project`);
    assert.equal(view.project.name, source.name);
    assert.deepEqual(view.project.brand, source.brand, `${name}: brand settings reach the preview`);
    // nothing of the resolved project is shared with the source, so drawing it cannot write into the source
    view.project.tracks.push({ id: "x", name: "x", clips: [] });
    assert.equal(source.tracks.length, 0);
  }
});

test("the resolved project is worked out once per source project, and an ordinary project is its own view", () => {
  const source = proof("proof-c-two-scenes");
  assert.equal(scenes.sceneView(source), scenes.sceneView(source), "the same source object gives the same view: the preview is not rebuilt on every repaint");
  assert.notEqual(scenes.sceneView(JSON.parse(JSON.stringify(source))), scenes.sceneView(source), "a new source object is resolved again");
  const plain = JSON.parse(fs.readFileSync(path.join(repo, "alds/projects/alds-zero-can-spin.json"), "utf8"));
  const view = scenes.sceneView(plain);
  assert.equal(view.project, plain, "a project without scenes is drawn as it is, not copied");
  assert.deepEqual([view.ok, view.hasScenes, view.instances.length, view.pendingSound.length], [true, false, 0, 0]);
  assert.equal(scenes.sceneView({ ...plain, scenes: [] }).hasScenes, false, "an empty list of scenes is an ordinary project");
});

test("two instances of one scene do not share settings: each resolved clip carries its own instance's values", () => {
  const view = scenes.sceneView(proof("proof-c-two-scenes"));
  const can = (instance) => clipsOf(view.project).find((c) => c.id === `${instance}.zero-can`);
  assert.equal(can("zero").start, 0);
  assert.equal(can("yuzu").start, 120);
  assert.equal(can("zero").props.label, "alds/demo/label-wrap/alds-zero-can.svg");
  assert.equal(can("yuzu").props.label, "alds/demo/label-wrap/sparkling-yuzu-can.svg", "each can has its own artwork");
  assert.notDeepEqual(can("zero").props, can("yuzu").props);
  assert.equal(view.instances[0].end, view.instances[1].start, "the second scene starts on the frame the first ends");
});

// —— opening: the project reader ——

const projectFile = load(path.join(wb, "src/alds/project-file.ts"));
const { CARDS } = load(path.join(wb, "src/cards/registry.ts"));
const knownCard = (id) => id in CARDS;
const read = (value, getScene) => projectFile.readProjectFile(value, knownCard, getScene);
const host = (instances, extra = {}) => ({ name: "Host", fps: 30, width: 1080, height: 1920, background: "#0B0B0C", tracks: [], scenes: instances, ...extra });
const zero = (extra = {}) => ({ id: "zero", scene: "alds-can-spin", sceneVersion: 1, ...extra });
const ordinaryClip = (id, extra = {}) => ({ id, cardId: "alds-cta-offer", start: 0, duration: 90, inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0, props: {}, ...extra });
/** A reading that was refused because of the project's scenes: its explanation. */
const refused = (reading) => {
  assert.equal(reading.ok, false, "the project must not open");
  assert.equal(reading.problem, "scenes");
  return reading.detail;
};

test("the reader opens all six proof projects and hands back the source, value for value", () => {
  for (const name of Object.keys(EXPECTED)) {
    const file = proof(name);
    const reading = read(file);
    assert.equal(reading.ok, true, `${name}: ${reading.detail}`);
    assert.deepEqual(reading.project, file, `${name}: what opens is the file's own data — references, settings, note and all`);
    assert.deepEqual(reading.project.tracks, [], `${name}: no resolved clip is put into the project that opens`);
    assert.deepEqual([reading.unknownCards, reading.repairedIds, reading.pinnedScenes], [[], [], []], name);
  }
});

test("a project that mixes its own clips with a scene opens with both, and only its own clips are in its tracks", () => {
  const file = host([{ id: "puck", scene: "alds-hook-reveal", sceneVersion: 1 }], { tracks: [{ id: "t1", name: "Offer", clips: [ordinaryClip("c1", { start: 240 }), ordinaryClip("c2", { cardId: "someone-elses-card", start: 330 })] }] });
  const reading = read(file);
  assert.equal(reading.ok, true, reading.detail);
  assert.deepEqual(reading.project.scenes, file.scenes);
  assert.deepEqual(reading.project.tracks.map((t) => t.clips.map((c) => c.id)), [["c1", "c2"]]);
  assert.deepEqual(reading.unknownCards, [{ cardId: "someone-elses-card", clips: 1 }], "a clip of the project's own with a card this library lacks is still reported, as before");
  const view = scenes.sceneView(reading.project);
  assert.equal(types.projectEndFrame(view.project), 420, "its length is the later of the scene's end and its own last clip");
  assert.deepEqual(view.project.tracks.map((t) => t.id).slice(0, 1), ["t1"], "its own tracks stay on top of the scene's");
});

test("a scene reference without a version opens with the version it was resolved against written into it, and says so", () => {
  const file = host([{ id: "zero", scene: "alds-can-spin" }, { id: "puck", scene: "alds-hook-reveal", sceneVersion: 1, start: 120 }]);
  const reading = read(file);
  assert.equal(reading.ok, true, reading.detail);
  assert.deepEqual(reading.project.scenes[0], { id: "zero", scene: "alds-can-spin", sceneVersion: 1 }, "a saved reference always says which version it was made with");
  assert.equal(reading.project.scenes[1], file.scenes[1], "a reference that names its version is passed through as it is");
  assert.deepEqual(reading.pinnedScenes, [{ instance: "zero", scene: "alds-can-spin", version: 1 }]);
  assert.equal("sceneVersion" in file.scenes[0], false, "the value that was read is not changed");
  assert.match(projectFile.listPinnedScenes(reading.pinnedScenes), /zero.*alds-can-spin.*1/);
});

test("a scene reference is never moved to another version: a version the library does not hold stops the import", () => {
  const detail = refused(read(host([zero({ sceneVersion: 2 })])));
  assert.match(detail, /"zero"/, "it names the instance");
  assert.match(detail, /version 2 of the scene "alds-can-spin"/);
  assert.match(detail, /library holds version 1/);
  // an older version than the library's is the case that matters once a scene has changed
  const newer = { ...scenes.sceneDefinition("alds-can-spin"), version: 2 };
  const older = refused(read(host([zero({ sceneVersion: 1 })]), (id) => (id === "alds-can-spin" ? newer : undefined)));
  assert.match(older, /was made with version 1 .* library holds version 2/, "the project is not quietly resolved against the new scene");
});

test("what is wrong with a project's scenes is said in plain words that name the scene or the instance", () => {
  const cases = [
    ["a scene the library does not have", host([{ id: "a", scene: "no-such-scene" }]), /no scene "no-such-scene"/, /alds-can-spin, alds-hook-reveal/],
    ["two instances with one id", host([zero(), zero({ start: 120 })]), /Two scene instances have the id "zero"/],
    ["an instance id with a dot", host([zero({ id: "zero.one" })]), /needs an "id" of letters, digits, hyphens and underscores/],
    ["an instance without an id", host([{ scene: "alds-can-spin" }]), /Scene instance 1 needs an "id"/],
    ["a start that is not a whole frame", host([zero({ start: 1.5 })]), /"zero".*"start" must be a whole frame/],
    ["a parameter outside its range", host([zero({ parameters: { zoomPeak: 99 } })]), /"zero"/, /zoomPeak/, /outside/],
    ["a parameter the scene does not have", host([zero({ parameters: { zoomWobble: 3 } })]), /"zero"/, /zoomWobble/],
    ["a colour that is not a colour", host([zero({ parameters: { bodyColor: "url(javascript:alert(1))" } })]), /bodyColor/, /#rrggbb/],
    ["another frame size", host([zero()], { width: 1920, height: 1080 }), /1080×1920 at 30 fps; the project is 1920×1080/],
    ["another frame rate", host([zero()], { fps: 25 }), /at 30 fps; the project is 1080×1920 at 25 fps/],
    ["a sound setting that does not exist", host([zero({ sound: "auto" })]), /"sound" is "cues" or "regenerate"/],
    ["a cue the scene does not have", host([zero({ cues: { kazoo: { omit: true } } })]), /no cue "kazoo"/],
    ["a scene written into the project instead of named", host([{ id: "a", scene: { id: "x", tracks: [] } }]), /must name its scene by id/, /cannot be written into the project/],
    ["a clip of the project's own under an id a scene gives", host([zero()], { tracks: [{ id: "t1", name: "Mine", clips: [ordinaryClip("zero.zero-can")] }] }), /Two clips would have the id "zero\.zero-can"/],
    ["a list of scenes that is not a list", { ...host([]), scenes: { id: "zero", scene: "alds-can-spin" } }, /"scenes" must be a list/],
  ];
  for (const [what, file, ...patterns] of cases) {
    const detail = refused(read(file));
    for (const pattern of patterns) assert.match(detail, pattern, what);
    assert.doesNotMatch(detail, /undefined|\[object Object\]|NaN/, `${what}: ${detail}`);
    assert.doesNotMatch(detail, /Nothing was rendered/, `${what}: nothing was being rendered; the import says what happened to the import`);
  }
});

test("artwork and sound are named by a path inside public/: an address, an absolute path or a way up stops the import", () => {
  for (const labelArt of ["https://example.com/label.png", "//example.com/label.png", "/etc/passwd", "C:\\Users\\me\\label.png", "../../.env", "uploads/../../secret.png", "javascript:alert(1)", "data:image/svg+xml,<svg onload=alert(1)>", ""]) {
    const detail = refused(read(host([zero({ parameters: { labelArt } })])));
    assert.match(detail, /labelArt/, labelArt);
    assert.match(detail, /inside workbench\/public/, labelArt);
  }
});

test("a scene inside a scene, a circle of scenes and an unreadable scene are refused by name", () => {
  const can = scenes.sceneDefinition("alds-can-spin");
  const lib = (defs) => (id) => defs[id];
  const nested = refused(read(host([{ id: "a", scene: "outer" }]), lib({ outer: { ...can, id: "outer", scenes: [{ id: "x", scene: "alds-can-spin" }] }, "alds-can-spin": can })));
  assert.match(nested, /"outer" contains the scene "alds-can-spin"/);
  assert.match(nested, /not supported/);
  const ring = refused(read(host([{ id: "a", scene: "one" }]), lib({ one: { ...can, id: "one", scenes: [{ id: "x", scene: "two" }] }, two: { ...can, id: "two", scenes: [{ id: "y", scene: "one" }] } })));
  assert.match(ring, /in a circle: one → two → one/);
  const broken = refused(read(host([{ id: "a", scene: "bad" }]), () => { throw new Error("unexpected token"); }));
  assert.match(broken, /The scene "bad" could not be read: unexpected token/);
});

test("a scene that uses a card this library lacks stops the import: its layer would draw nothing", () => {
  const can = scenes.sceneDefinition("alds-can-spin");
  const def = JSON.parse(JSON.stringify(can));
  def.tracks[0].clips[0].cardId = "alds-fx-gone";
  const detail = refused(read(host([zero()]), (id) => (id === "alds-can-spin" ? def : undefined)));
  assert.match(detail, /"alds-fx-gone" in the scene "alds-can-spin" \(instance "zero"\)/);
  assert.match(detail, /draws nothing/);
});

test("a retiming that leaves a sound file impossible to place is refused with the two ways out, as in a render", () => {
  // the spin whoosh was made for a spinning can: with no spin, moving the file cannot make it right
  const detail = refused(read(host([zero({ parameters: { spinTurns: 0 } })])));
  assert.match(detail, /"zero": the sound "spin-whoosh"/);
  assert.match(detail, /"sound": "regenerate"/);
  assert.match(detail, /"omit": true/);
  const without = read(host([zero({ parameters: { spinTurns: 0 }, cues: { "spin-whoosh": { omit: true } } })]));
  assert.equal(without.ok, true, without.detail);
});

test("a view that cannot be resolved draws nothing at all, and says why", () => {
  const view = scenes.sceneView(host([{ id: "a", scene: "no-such-scene" }], { tracks: [{ id: "t1", name: "Mine", clips: [ordinaryClip("c1")] }] }));
  assert.deepEqual([view.ok, view.hasScenes], [false, true]);
  assert.deepEqual(view.project.tracks, [], "its own tracks alone would look like the whole commercial");
  assert.equal("scenes" in view.project, false);
  assert.match(view.errors[0].message, /no scene "no-such-scene"/);
});

test("ordinary projects are read exactly as before", () => {
  const plain = JSON.parse(fs.readFileSync(path.join(repo, "alds/projects/alds-zero-can-spin.json"), "utf8"));
  const reading = read(plain);
  assert.equal(reading.ok, true);
  assert.deepEqual(reading.project, plain);
  assert.deepEqual(reading.pinnedScenes, []);
  assert.deepEqual(read({ ...plain, scenes: [] }).project.scenes, [], "an empty list of scenes is kept and is an ordinary project");
  assert.deepEqual(read({ name: "x", tracks: [] }), { ok: false, problem: "no-frame", detail: "width, height, fps" });
});

// —— sound: five statements that are kept apart ——
//
//   clip placement      the frame a sound clip starts on (and whether a retiming moved it)
//   internal timing     whether what happens inside the file still fits (declared, checked by arithmetic)
//   mix processing      the shipped stems carry one shared gain and limiter, set for the timing they were made for
//   audio source        the scene's shipped files, or files still to be made by a render
//   listening approval  whether a person heard it and accepted it (nobody has)

const soundOf = (name) => scenes.sceneView(proof(name)).sound;
const ids = (list) => list.map((x) => x.cue ?? x);

test("Proof D: five sound clips start six frames earlier, two stay at frame 0, and six are approximate inside", () => {
  const [s] = soundOf("proof-d-retimed");
  assert.equal(s.instance, "zero");
  assert.equal(s.clips, 7);
  assert.equal(s.source, "shipped", "the scene's own files; nothing was made again");
  assert.deepEqual(s.placement.moved.map((m) => [m.cue, m.from, m.to, m.delta]), [["zoom-riser", 16, 10, -6], ["impact", 59, 53, -6], ["can-open", 75, 69, -6], ["pull-back", 74, 68, -6], ["sparkle", 91, 85, -6]]);
  assert.deepEqual(s.placement.unchanged, ["water-bed", "spin-whoosh"], "the water bed and the spin whoosh start with the scene and stay");
  assert.deepEqual(ids(s.timing.approximate), ["water-bed", "zoom-riser", "impact", "can-open", "pull-back", "sparkle"], "the water bed did not move and is still approximate inside");
  assert.deepEqual(s.timing.matching, ["spin-whoosh"], "the whoosh's declared timing still holds");
  assert.match(s.timing.approximate[0].notes.join(" "), /dips under the hit/, "each one keeps the engine's own reason");
  assert.equal(s.mix, "may-differ", "the shipped stems carry a gain and limiter set for the original timing, the whoosh included");
  assert.deepEqual(s.approval, { approved: 0, measured: 0, authored: 7 }, "nobody listened");
  assert.equal(s.headline, "approximate");
});

test("a sound is not called approximate only because the stems share a gain and a limiter", () => {
  // decision on report §15 item 7: the timing classification stays what the cue declares
  for (const name of ["proof-a-zero-scene", "proof-b-yuzu"]) {
    const [s] = soundOf(name);
    assert.deepEqual([s.clips, s.placement.moved.length, s.placement.unchanged.length], [7, 0, 7], name);
    assert.deepEqual([s.timing.matching.length, s.timing.approximate.length], [7, 0], name);
    assert.equal(s.mix, "as-made", `${name}: at the timing they were made for, the stems are the mix as it was made`);
    assert.equal(s.headline, "none", `${name}: nothing to warn about`);
  }
});

test("a second instance later on the timeline is not a moved sound: placement is counted inside the scene", () => {
  const both = soundOf("proof-c-two-scenes");
  assert.deepEqual(both.map((s) => [s.instance, s.clips, s.placement.moved.length, s.timing.approximate.length, s.mix, s.headline]), [["zero", 7, 0, 0, "as-made", "none"], ["yuzu", 7, 0, 0, "as-made", "none"]]);
});

test("Problem C: an instance that asks for new sound is reported as waiting for it, with no sound clip standing in", () => {
  const view = scenes.sceneView(proof("proof-d-retimed-new-sound"));
  const [s] = view.sound;
  assert.equal(s.source, "to-be-made");
  assert.equal(s.clips, 0, "no shipped stem is put in its place");
  assert.equal(s.headline, "regenerate");
  assert.deepEqual(view.pendingSound, ["zero"]);
  assert.equal(soundsOf(view.project).length, 0);
  assert.equal(scenes.needsSoundRender(view), true, "this view is a picture, not a finished audiovisual project");
  assert.equal(scenes.needsSoundRender(scenes.sceneView(proof("proof-d-retimed"))), false);
});

test("Proof E: two kit sounds with measured anchors, none approved, and no shared mix to speak of", () => {
  const [s] = soundOf("proof-e-hook-reveal");
  assert.equal(s.clips, 2);
  assert.equal(s.mix, "separate-files", "the scene has no generator: each file is a sound of its own");
  assert.deepEqual(s.approval, { approved: 0, measured: 2, authored: 0 }, "measured is not approved");
  assert.equal(s.headline, "none");
});

test("sound that a render made again is reported as such, never as the shipped files", () => {
  const report = load(path.join(wb, "alds-lib/scenes/lib/scene-report.mjs"));
  const engine = load(path.join(wb, "alds-lib/scenes/lib/scene-engine.mjs"));
  const source = proof("proof-d-retimed-new-sound");
  const stems = ["water-bed", "spin-whoosh", "zoom-riser", "impact", "can-open", "pull-back", "sparkle"].map((cue, i) => ({ cue, file: `alds/generated/zero/${cue}.wav`, start: i, duration: 20 }));
  const resolved = engine.resolveProjectScenes(source, scenes.sceneDefinition, { generatedSound: { zero: stems } });
  const [s] = report.describeProjectSound(source, resolved, scenes.sceneDefinition);
  assert.deepEqual([s.source, s.clips, s.timing.regenerated.length, s.mix, s.headline], ["made-again", 7, 7, "made-again", "none"]);
  assert.deepEqual(s.approval, { approved: 0, measured: 0, authored: 7 });
});

test("the one-line warning says how many, and what to do, without the detail", () => {
  const report = load(path.join(wb, "alds-lib/scenes/lib/scene-report.mjs"));
  const line = (name) => scenes.sceneView(proof(name)).sound.map(report.soundHeadline);
  assert.deepEqual(line("proof-a-zero-scene"), [null]);
  assert.match(line("proof-d-retimed")[0], /^Scene "zero": 6 of its 7 sound effects use approximate timing\. Regenerate audio for the updated animation/);
  assert.match(line("proof-d-retimed")[0], /gain and limiter set for the original timing, so their mix may differ from a regenerated one/);
  assert.match(line("proof-d-retimed-new-sound")[0], /^Scene "zero": its sound has to be made again/);
  assert.doesNotMatch(line("proof-d-retimed").join(" "), /approved|listened/, "it claims nothing about listening");
});

// —— the store: one editor session with what the browser has saved ——

const STORE_KEY = "shotcraft-workbench-project-v1";
const UNOPENED_KEY = `${STORE_KEY}-unreadable`;
const plainProject = () => ({ name: "My client cut", fps: 30, width: 1080, height: 1920, tracks: [{ id: "t1", name: "Shots", clips: [ordinaryClip("c1", { props: { headline: "Mine" } })] }] });
const mixedProject = () => host([{ id: "puck", scene: "alds-hook-reveal", sceneVersion: 1 }], { name: "Mixed", tracks: [{ id: "t1", name: "Offer", clips: [ordinaryClip("c1", { start: 240 })] }] });
/**
 * Starts the editor's store as a browser tab would: with what is saved in this browser, and the page address.
 * `saved` is a project (or the saved text itself); `confirm` answers every "replace the current project?" question.
 */
const openEditor = ({ saved, search = "", storage, confirm = () => true } = {}) => {
  storage ??= memoryStorage(saved === undefined ? {} : { [STORE_KEY]: typeof saved === "string" ? saved : JSON.stringify(saved) });
  const listeners = {};
  const asked = [];
  const window = {
    location: { search, pathname: "/" },
    addEventListener: (name, fn) => (listeners[name] = fn),
    history: { replaceState: () => (window.location.search = "") },
    confirm: (message) => (asked.push(message), confirm(message)),
  };
  const editor = makeLoader({ globals: { window, document: { addEventListener() {}, visibilityState: "visible" }, localStorage: storage } });
  const store = editor(path.join(wb, "src/store.ts"));
  return {
    store,
    storage,
    asked,
    load: editor,
    view: () => editor(path.join(wb, "src/alds/scenes.ts")).sceneView(store.useStore.getState().project),
    get state() {
      return store.useStore.getState();
    },
    /** what closing the tab does: the pending save is written at once */
    close: () => listeners.beforeunload(),
    savedText: () => storage.getItem(STORE_KEY),
  };
};
const snapshot = (e) => ({ project: e.state.project, past: e.state.past, future: e.state.future });
const assertUntouched = (e, before, what) => {
  assert.equal(e.state.project, before.project, `${what}: the project is the same object as before`);
  assert.equal(e.state.past, before.past, `${what}: no undo step was added or lost`);
  assert.equal(e.state.future, before.future, `${what}: redo is still there`);
};

test("a saved scene project reopens as its source: references and settings, and none of the clips they resolve to", () => {
  for (const name of Object.keys(EXPECTED)) {
    const file = proof(name);
    const e = openEditor({ saved: file });
    assert.deepEqual(e.state.project, file, `${name}: the editor holds what was saved`);
    assert.deepEqual(e.storage.writes, [], `${name}: opening writes nothing`);
    assert.equal(e.store.takeStartupFailure(), null, name);
    assert.equal(types.projectEndFrame(e.view().project), EXPECTED[name].frames, `${name}: and shows it at its real length`);
  }
});

test("Problem B: a project that is only scenes counts as work, so nothing replaces it without asking", () => {
  const file = proof("proof-a-zero-scene");
  assert.deepEqual(file.tracks, [], "the fixture has no clip of its own and no brand: the old check called it empty");
  // a bundled commercial, then a bundled project file: both ask, and Cancel keeps everything
  const e = openEditor({ saved: file, confirm: () => false });
  const before = snapshot(e);
  assert.equal(e.store.openAldsCommercial("power-puck"), false);
  assert.equal(e.store.openAldsProject("alds-zero-can-spin"), false);
  assert.equal(e.asked.length, 2, "it asked both times");
  assertUntouched(e, before, "after two cancelled replacements");
  e.close();
  assert.deepEqual(JSON.parse(e.savedText()), file, "and the saved copy is still the scene project");
});

test("Problem B: accepting a replacement keeps the scene project one Undo away, whole", () => {
  const file = proof("proof-c-two-scenes");
  const e = openEditor({ saved: file });
  assert.equal(e.store.openAldsProject("alds-zero-can-spin"), true);
  assert.equal(e.asked.length, 1);
  assert.notDeepEqual(e.state.project, file);
  e.state.undo();
  assert.deepEqual(e.state.project, file, "Undo brings back both references with their settings");
  e.state.redo();
  assert.equal(e.state.project.scenes, undefined);
  e.state.undo();
  assert.deepEqual(e.state.project.scenes, file.scenes);
});

test("Problem B: a demo link opened over a saved scene project loads the saved project and asks first", () => {
  const file = proof("proof-b-yuzu");
  const e = openEditor({ saved: file, search: "?alds=power-puck", confirm: () => false });
  assert.deepEqual(e.state.project, file, "the saved scene project is on screen, not the demo");
  assert.deepEqual(e.storage.writes, [], "and nothing was saved over it at start");
  assert.equal(e.store.resolveAldsLink(), false, "Cancel keeps it");
  assert.equal(e.asked.length, 1);
  assert.deepEqual(e.state.project, file);
  e.close();
  assert.deepEqual(JSON.parse(e.savedText()), file);
});

test("saving writes the source project: three close-and-reopen cycles leave the scene structure exactly as it was", () => {
  for (const name of ["proof-c-two-scenes", "proof-d-retimed-new-sound", "proof-e-hook-reveal"]) {
    const file = proof(name);
    let saved = JSON.stringify(file);
    for (let cycle = 1; cycle <= 3; cycle++) {
      const e = openEditor({ saved });
      e.view(); // the preview has resolved it, as on screen
      e.store.useStore.setState((s) => ({ project: { ...s.project, name: `${file.name} · saved ${cycle}` } })); // a change, so the editor saves
      e.close();
      saved = e.savedText();
      const stored = JSON.parse(saved);
      assert.deepEqual({ ...stored, name: file.name }, file, `${name}, cycle ${cycle}: only the name that was changed differs from the original file`);
      assert.deepEqual(stored.tracks, [], `${name}, cycle ${cycle}: no resolved clip has been saved`);
      assert.doesNotMatch(saved, /\.zero-can|\.sfx-|trk-sfx/, `${name}, cycle ${cycle}: no id a scene gives its clips is in the saved text`);
    }
  }
});

test("a mixed project saves its own clips once and its scene as a reference, cycle after cycle", () => {
  let saved = JSON.stringify(mixedProject());
  for (let cycle = 1; cycle <= 3; cycle++) {
    const e = openEditor({ saved });
    assert.equal(clipsOf(e.view().project).length, 6, "five clips of the scene and one of its own are drawn");
    e.state.commit();
    e.state.updateClip("c1", { start: 240 + cycle });
    e.close();
    saved = e.savedText();
    const stored = JSON.parse(saved);
    assert.deepEqual(stored.tracks.map((t) => t.clips.map((c) => [c.id, c.start])), [[["c1", 240 + cycle]]], `cycle ${cycle}: one clip of its own, moved; nothing accumulated`);
    assert.deepEqual(stored.scenes, mixedProject().scenes);
  }
});

test("Export JSON of a scene project imports back as the same project, three times over", () => {
  // Export JSON writes JSON.stringify(project, null, 2) of the store's project (App.tsx)
  let text = JSON.stringify(proof("proof-c-two-scenes"), null, 2);
  for (let cycle = 1; cycle <= 3; cycle++) {
    const reading = read(JSON.parse(text));
    assert.equal(reading.ok, true, reading.detail);
    const e = openEditor();
    e.state.setProject(reading.project);
    const exported = JSON.stringify(e.state.project, null, 2);
    assert.equal(exported, text, `cycle ${cycle}: the exported text is the imported text`);
    text = exported;
  }
});

test("undo history holds source projects: no step of it contains a resolved clip", () => {
  const e = openEditor({ saved: plainProject() });
  e.state.setProject(proof("proof-c-two-scenes"));
  e.view();
  e.state.setProject(mixedProject());
  e.state.undo();
  e.state.undo();
  assert.deepEqual(e.state.project, plainProject());
  for (const step of [...e.state.past, ...e.state.future]) assert.doesNotMatch(JSON.stringify(step), /\.zero-can|\.sfx-|trk-sfx|puck\./);
  e.state.redo();
  assert.deepEqual(e.state.project, proof("proof-c-two-scenes"), "redo restores the scene project with both instances");
  assert.equal(types.projectEndFrame(e.view().project), 240);
});

test("scene content is locked: no editing action of the store reaches a clip or track a scene resolves to", () => {
  const e = openEditor({ saved: proof("proof-c-two-scenes") });
  const resolved = e.view().project;
  const s = e.state;
  s.commit(); // an undo step and, after an undo/redo pair, a redo step to watch
  s.undo();
  s.redo();
  s.undo();
  const before = snapshot(e);
  assert.equal(before.future.length, 1);
  for (const clip of clipsOf(resolved)) {
    s.updateClip(clip.id, { start: clip.start + 5, duration: 10, opacity: 0.2 });
    s.updateClipProps(clip.id, { label: "uploads/other.png", volume: 0 });
    s.removeClip(clip.id);
    s.splitClip(clip.id, clip.start + 10);
    s.duplicateClip(clip.id);
    s.moveClipToTrack(clip.id, "zero.trk-can");
    assert.deepEqual(e.state.project, before.project, `${clip.id}: unchanged`);
    assert.equal(e.state.past, before.past, `${clip.id}: no undo step was made for an action that did nothing`);
    assert.equal(e.state.future, before.future, `${clip.id}: and redo was not thrown away`);
  }
  for (const track of resolved.tracks) {
    s.removeTrack(track.id);
    s.toggleTrackHidden(track.id);
    s.moveTrack(track.id, 0);
    assert.deepEqual(e.state.project, before.project, `${track.id}: unchanged`);
    assert.equal(e.state.past, before.past, `${track.id}: no undo step`);
    assert.equal(e.state.future, before.future, `${track.id}: redo kept`);
  }
  assert.equal(e.state.selectedClipId, null);
});

test("picking a scene's layer selects the scene, not a clip: Delete, Split and Duplicate then have nothing to act on", () => {
  const e = openEditor({ saved: mixedProject() });
  e.state.select("puck.puck-s1"); // what a click on the canvas sends: the id of the layer under the pointer
  assert.equal(e.state.selectedClipId, null, "a resolved clip is never the selected clip");
  assert.equal(e.state.selectedSceneId, "puck");
  e.state.select("c1");
  assert.deepEqual([e.state.selectedClipId, e.state.selectedSceneId], ["c1", null], "the project's own clip is selected as always");
  e.state.selectScene("puck");
  assert.deepEqual([e.state.selectedClipId, e.state.selectedSceneId], [null, "puck"]);
  e.state.selectScene("no-such-instance");
  assert.equal(e.state.selectedSceneId, null);
  e.state.selectScene("puck");
  e.state.setProject(plainProject());
  assert.equal(e.state.selectedSceneId, null, "a new project starts with nothing selected");
  e.state.undo();
  assert.equal(e.state.selectedSceneId, null);
});

test("in a mixed project the project's own clips and tracks are edited as always", () => {
  const e = openEditor({ saved: mixedProject() });
  const s = e.state;
  s.commit();
  s.updateClip("c1", { start: 300 });
  s.updateClipProps("c1", { headline: "Now" });
  assert.deepEqual([e.state.project.tracks[0].clips[0].start, e.state.project.tracks[0].clips[0].props.headline], [300, "Now"]);
  s.splitClip("c1", 330);
  assert.equal(e.state.project.tracks[0].clips.length, 2);
  s.duplicateClip("c1");
  assert.equal(e.state.project.tracks[0].clips.length, 3);
  s.addTrack();
  s.addClip("alds-end-lockup", e.state.project.tracks[0].id, 400);
  assert.equal(e.state.project.tracks.length, 2);
  s.removeClip("c1");
  assert.equal(e.state.project.tracks[1].clips.some((c) => c.id === "c1"), false);
  s.removeTrack(e.state.project.tracks[0].id);
  assert.deepEqual(e.state.project.scenes, mixedProject().scenes, "through all of it the scene reference is untouched");
  assert.equal(e.view().instances.length, 1);
  assert.ok(e.state.past.length >= 5, "and each edit is undoable as before");
});

test("the frame of a project that holds scenes cannot be changed: a scene is used at the frame it was made for", () => {
  const e = openEditor({ saved: proof("proof-a-zero-scene") });
  const before = snapshot(e);
  e.state.setFormat(1920, 1080);
  assertUntouched(e, before, "a frame change");
  assert.equal(e.view().ok, true, "the project still resolves");
  const plain = openEditor({ saved: plainProject() });
  plain.state.setFormat(1920, 1080);
  assert.deepEqual([plain.state.project.width, plain.state.project.height, plain.state.past.length], [1920, 1080, 1], "an ordinary project changes frame as before");
});

// —— start-up with a saved project that can no longer be opened ——

const savedWithMissingScene = () => JSON.stringify(host([{ id: "hero", scene: "retired-scene", sceneVersion: 3, parameters: { tone: "#FF0000" } }], { name: "Spring launch" }));

test("a saved project whose scene is gone is not opened, not blanked and not lost: its text is kept and the reason is given", () => {
  const raw = savedWithMissingScene();
  const e = openEditor({ saved: raw });
  assert.ok(clipsOf(e.state.project).length > 0, "the editor shows a project (the demo), not an empty frame");
  assert.equal(e.state.project.scenes, undefined, "and not half of the saved one");
  assert.equal(e.savedText(), raw, "the saved project itself is still in place");
  assert.equal(e.storage.getItem(UNOPENED_KEY), raw, "and a second copy of its exact text is kept beside it");
  const failure = e.store.takeStartupFailure();
  assert.equal(failure.problem, "scenes");
  assert.match(failure.detail, /no scene "retired-scene"/);
  assert.match(failure.detail, /Scenes in this Workbench: alds-can-spin, alds-hook-reveal/);
  assert.equal(failure.raw, raw, "the text is also at hand for a download, whatever happens to the storage");
  assert.equal(failure.copyKept, true);
  assert.equal(e.store.takeStartupFailure(), null, "said once");
  // the person goes on working in the demo project: that is saved, and the copy survives it
  e.state.commit();
  e.store.useStore.setState((s) => ({ project: { ...s.project, name: "Something new" } }));
  e.close();
  assert.equal(JSON.parse(e.savedText()).name, "Something new");
  assert.equal(e.storage.getItem(UNOPENED_KEY), raw, "the only copy of the scene project was not overwritten by the fallback");
});

test("when the copy cannot be kept, the fallback project is never saved over the only saved copy", () => {
  const raw = savedWithMissingScene();
  const storage = memoryStorage({ [STORE_KEY]: raw });
  storage.refuse = (key) => key === UNOPENED_KEY; // no room for a second copy
  const e = openEditor({ storage });
  const failure = e.store.takeStartupFailure();
  assert.equal(failure.copyKept, false);
  assert.equal(failure.raw, raw);
  e.state.commit();
  e.store.useStore.setState((s) => ({ project: { ...s.project, name: "Something new" } }));
  e.close();
  assert.equal(e.savedText(), raw, "saving is held for this session: the saved scene project is still the one in the browser");
  assert.equal(e.store.savingHeld(), true);
  // once the person has the text (the download in the notice), saving can go on
  e.store.resumeSaving();
  e.close();
  assert.equal(JSON.parse(e.savedText()).name, "Something new");
});

test("a demo link does not get to replace a saved project that could not be opened unless its text is kept", () => {
  const raw = savedWithMissingScene();
  const kept = openEditor({ saved: raw, search: "?alds=power-puck" });
  assert.equal(kept.storage.getItem(UNOPENED_KEY), raw, "with the copy kept, the demo may open and be saved");
  const storage = memoryStorage({ [STORE_KEY]: raw });
  storage.refuse = (key) => key === UNOPENED_KEY;
  const held = openEditor({ storage, search: "?alds=power-puck" });
  assert.equal(held.savedText(), raw, "without it, the demo opens on screen and nothing is written over the saved project");
});

test("a saved project made with another version of a scene is kept and explained, never resolved against the new one", () => {
  const raw = JSON.stringify(host([zero({ sceneVersion: 7 })], { name: "Made with v7" }));
  const e = openEditor({ saved: raw });
  const failure = e.store.takeStartupFailure();
  assert.equal(failure.problem, "scenes");
  assert.match(failure.detail, /was made with version 7 of the scene "alds-can-spin"; the scene library holds version 1/);
  assert.equal(e.storage.getItem(UNOPENED_KEY), raw);
  assert.equal(e.state.project.scenes, undefined);
});

test("a saved project the editor never could draw is kept the same way (no frame size)", () => {
  const raw = JSON.stringify({ name: "No frame", tracks: [] });
  const e = openEditor({ saved: raw });
  assert.equal(e.storage.getItem(UNOPENED_KEY), raw, "as before this phase");
  assert.deepEqual([e.store.takeStartupFailure().problem, e.savedText()], ["no-frame", raw]);
});

test("saved text that is not JSON is kept too, instead of being overwritten by the first change", () => {
  const raw = '{"name": "cut off mid-wri';
  const e = openEditor({ saved: raw });
  assert.equal(e.storage.getItem(UNOPENED_KEY), raw);
  assert.equal(e.store.takeStartupFailure().problem, "not-a-project");
});

// —— opening a file: the files a scene needs, asked of the server the editor is served from ——

const PUBLIC_ALDS = path.join(repo, "alds/public");
const MIME = { ".svg": "image/svg+xml", ".png": "image/png", ".wav": "audio/wav", ".html": "text/html" };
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

test("the files of all six proof projects are found, each asked for once", async () => {
  for (const name of Object.keys(EXPECTED)) {
    const server = fileServer();
    assert.deepEqual(await scenes.missingSceneFiles(scenes.sceneView(proof(name)), server.fetchFile), [], name);
    assert.equal(new Set(server.asked).size, server.asked.length, `${name}: no file is fetched twice`);
  }
  const server = fileServer();
  await scenes.missingSceneFiles(scenes.sceneView(proof("proof-c-two-scenes")), server.fetchFile);
  assert.equal(server.asked.length, 9, "two labels and the seven stems both instances share");
  assert.ok(server.asked.every((u) => u.startsWith("/alds/")), "paths are asked of the Workbench's own server");
});

test("missing artwork is found whatever way the server says no, and named with its instance and setting", async () => {
  const view = scenes.sceneView(host([zero({ parameters: { labelArt: "uploads/summer label.png" } })]));
  const url = "/uploads/summer%20label.png";
  const ways = {
    "404": () => answer(404, "text/plain"),
    "the page itself in place of the file (a server that answers every path)": () => answer(200, "text/html; charset=utf-8", Buffer.from("<!doctype html>")),
    "no answer": () => Promise.reject(new TypeError("Failed to fetch")),
  };
  for (const [way, respond] of Object.entries(ways)) {
    const problems = await scenes.missingSceneFiles(view, fileServer({ [url]: respond }).fetchFile);
    assert.deepEqual(problems, [{ file: "uploads/summer label.png", kind: "image", parameter: "labelArt", instance: "zero", problem: "missing" }], way);
  }
});

test("a sound file that is not the one its cue was timed for is reported as changed", async () => {
  const view = scenes.sceneView(proof("proof-a-zero-scene"));
  const other = fs.readFileSync(path.join(PUBLIC_ALDS, "audio/alds-zero/sparkle.wav"));
  const problems = await scenes.missingSceneFiles(view, fileServer({ "/alds/audio/alds-zero/impact.wav": () => answer(200, "audio/wav", other) }).fetchFile);
  assert.deepEqual(problems, [{ file: "alds/audio/alds-zero/impact.wav", kind: "sound", cue: "impact", instance: "zero", problem: "changed" }]);
});

const openFile = (e, text, server = fileServer()) => e.load(path.join(wb, "src/alds/open-project.ts")).openProjectText(text, server.fetchFile);

test("Import opens each proof project as its source, with the previous project one Undo away", async () => {
  for (const name of Object.keys(EXPECTED)) {
    const e = openEditor({ saved: plainProject() });
    const result = await openFile(e, JSON.stringify(proof(name)));
    assert.deepEqual(result, { opened: true, messages: [] }, name);
    assert.deepEqual(e.state.project, proof(name), name);
    assert.equal(e.state.past.length, 1);
    e.state.undo();
    assert.deepEqual(e.state.project, plainProject());
  }
});

test("a failed import changes nothing: not the project, not the undo history, not what is saved", async () => {
  const cases = {
    "not JSON": ["{ this is not json", /not a valid project JSON/],
    "a scene the library lacks": [JSON.stringify(host([{ id: "a", scene: "no-such-scene" }])), /no scene "no-such-scene"/],
    "another version of the scene": [JSON.stringify(host([zero({ sceneVersion: 4 })])), /version 4 of the scene "alds-can-spin"/],
    "a setting out of range": [JSON.stringify(host([zero({ parameters: { zoomPeak: 5 } })])), /zoomPeak/],
    "missing artwork": [JSON.stringify(host([zero({ parameters: { labelArt: "uploads/not-there.png" } })])), /uploads\/not-there\.png: missing\. Used by scene "zero" as its labelArt/],
    "no frame": [JSON.stringify({ name: "x", tracks: [] }), /no usable width, height, fps/],
  };
  for (const [what, [text, says]] of Object.entries(cases)) {
    // the current project is itself a scene project with unsaved history
    const e = openEditor({ saved: proof("proof-c-two-scenes") });
    e.state.commit();
    e.state.undo();
    const before = snapshot(e);
    const writes = e.storage.writes.length;
    const result = await openFile(e, text);
    assert.equal(result.opened, false, what);
    assert.equal(result.messages.length, 1, what);
    assert.match(result.messages[0], says, what);
    assert.match(result.messages[0], /Import (stopped|failed)/, what);
    assertUntouched(e, before, what);
    e.close();
    assert.deepEqual(JSON.parse(e.savedText()), proof("proof-c-two-scenes"), `${what}: the saved project is the one that was open`);
    assert.ok(e.storage.writes.length - writes <= 1, what);
    assert.ok(clipsOf(e.view().project).length === 20, `${what}: the editor still shows the project it had`);
  }
});

test("Import says what it wrote into the project: a version for each reference that named none", async () => {
  const e = openEditor();
  const result = await openFile(e, JSON.stringify(host([{ id: "zero", scene: "alds-can-spin" }])));
  assert.equal(result.opened, true);
  assert.equal(e.state.project.scenes[0].sceneVersion, 1);
  assert.equal(result.messages.length, 1);
  assert.match(result.messages[0], /zero \(alds-can-spin, version 1\)/);
});

test("a project that waits for new sound opens: it is a valid project, shown as a picture until a render makes its sound", async () => {
  const e = openEditor();
  const result = await openFile(e, JSON.stringify(proof("proof-d-retimed-new-sound")));
  assert.equal(result.opened, true);
  assert.equal(e.state.project.scenes[0].sound, "regenerate", "the request is kept exactly as it was written");
  assert.deepEqual(e.view().pendingSound, ["zero"]);
});

// —— the timeline: one locked block per scene instance ——

test("the timeline gets one block per instance: scene name, instance, start, length and warning state", () => {
  const blocks = (name) => scenes.sceneBlocks(scenes.sceneView(proof(name)));
  assert.deepEqual(blocks("proof-c-two-scenes"), [
    { id: "zero", scene: "alds-can-spin", name: "Can spin with impact", label: "Can spin with impact", version: 1, start: 0, duration: 120, lane: 0, state: "ok" },
    { id: "yuzu", scene: "alds-can-spin", name: "Can spin with impact", label: "Can spin with impact", version: 1, start: 120, duration: 120, lane: 0, state: "ok" },
  ]);
  assert.deepEqual(blocks("proof-d-retimed").map((b) => [b.id, b.duration, b.state]), [["zero", 120, "approximate"]]);
  assert.deepEqual(blocks("proof-d-retimed-new-sound").map((b) => [b.id, b.duration, b.state]), [["zero", 120, "regenerate"]]);
  assert.deepEqual(blocks("proof-e-hook-reveal").map((b) => [b.id, b.name, b.duration, b.state]), [["puck", "Headline hook into product reveal", 240, "ok"]]);
  assert.deepEqual(scenes.sceneBlocks(scenes.sceneView(plainProject())), [], "an ordinary project has none");
});

test("instances that overlap in time get rows of their own; instances in sequence share one", () => {
  const view = scenes.sceneView(host([zero({ id: "a" }), zero({ id: "b", start: 60 }), zero({ id: "c", start: 120 }), zero({ id: "d", start: 100 })]));
  assert.equal(view.ok, true);
  assert.deepEqual(scenes.sceneBlocks(view).map((b) => [b.id, b.start, b.lane]), [["a", 0, 0], ["b", 60, 1], ["c", 120, 0], ["d", 100, 2]]);
});

test("a project whose scenes cannot be resolved still shows which instances it holds, marked as unusable", () => {
  const view = scenes.sceneView(host([{ id: "hero", scene: "retired-scene", start: 30 }, zero({ start: 90 })]));
  assert.equal(view.ok, false);
  assert.deepEqual(scenes.sceneBlocks(view), [
    { id: "hero", scene: "retired-scene", name: "retired-scene", label: "retired-scene", version: null, start: 30, duration: 0, lane: 0, state: "error" },
    { id: "zero", scene: "alds-can-spin", name: "Can spin with impact", label: "Can spin with impact", version: 1, start: 90, duration: 0, lane: 1, state: "error" },
  ]);
});

// —— the export server: it is given the source project and resolves it itself ——

const sceneExport = await import(pathToFileURL(path.join(wb, "scripts/scene-export.mjs")).href);
const sceneFiles = await import(pathToFileURL(path.join(repo, "alds/scenes/lib/scene-files.mjs")).href);
const renderSlots = await import(pathToFileURL(path.join(wb, "scripts/render-slots.mjs")).href);
const projectCheck = await import(pathToFileURL(path.join(wb, "scripts/project-check.mjs")).href);
const WB_PUBLIC = path.join(wb, "public");
const ALL_CARDS = { has: () => true };
/** prepareSceneExport as the dev server calls it, with the card registry answered at once */
const prepare = (project, format = "mp4", extra = {}) => sceneExport.prepareSceneExport(project, { publicDir: WB_PUBLIC, format, readCards: () => ALL_CARDS, ...extra });

test("export: each complete proof resolves on the server to exactly the project the command-line render draws", () => {
  for (const name of Object.keys(EXPECTED).filter((n) => n !== "proof-d-retimed-new-sound")) {
    const source = proof(name);
    const sent = JSON.parse(JSON.stringify(source)); // what arrives in the request
    const prepared = prepare(sent);
    assert.equal(prepared.ok, true, prepared.error);
    const cli = sceneFiles.resolveSceneProject(source, { publicDir: WB_PUBLIC });
    assert.deepEqual(prepared.project, cli.project, `${name}: the same tracks, clips, starts and settings`);
    assert.equal("scenes" in prepared.project, false);
    assert.equal(types.projectEndFrame(prepared.project), EXPECTED[name].frames, `${name}: and so the same length`);
    assert.deepEqual(sent, source, `${name}: the request's project is not altered`);
    assert.deepEqual(projectCheck.missingMediaFiles(prepared.project, WB_PUBLIC), [], `${name}: the existing file check can now read it`);
  }
});

test("export: a 3D scene is seen as WebGL once resolved, so it renders in one browser tab", () => {
  const gl = (name) => renderSlots.projectUsesWebgl(prepare(proof(name)).project);
  assert.deepEqual(["proof-a-zero-scene", "proof-b-yuzu", "proof-c-two-scenes", "proof-d-retimed"].map(gl), [true, true, true, true]);
  assert.equal(gl("proof-e-hook-reveal"), false, "a scene of DOM cards keeps the ordinary tab count");
  assert.throws(() => renderSlots.projectUsesWebgl(proof("proof-a-zero-scene")), /not been resolved/, "the unresolved project still cannot be asked");
});

test("export: an ordinary project passes through untouched and the card registry is not read", () => {
  const project = plainProject();
  const prepared = sceneExport.prepareSceneExport(project, { publicDir: WB_PUBLIC, format: "mp4", readCards: () => assert.fail("not needed") });
  assert.equal(prepared.ok, true);
  assert.equal(prepared.project, project);
  assert.equal(prepared.scenes, null);
  assert.equal(sceneExport.prepareSceneExport({ ...project, scenes: [] }, { publicDir: WB_PUBLIC, format: "mp4", readCards: () => assert.fail("not needed") }).scenes, null);
});

test("export, Problem C: a project waiting for new sound is refused as a film, with the command that renders it", () => {
  const source = proof("proof-d-retimed-new-sound");
  for (const format of ["mp4", "prores", undefined]) {
    const refused = prepare(source, format);
    assert.equal(refused.ok, false, String(format));
    assert.equal(refused.status, 400);
    assert.match(refused.error, /scene "zero"/i);
    assert.match(refused.error, /"sound": "regenerate"/);
    assert.match(refused.error, /node alds\/scripts\/render-project\.mjs/, "it names the tool that makes the sound and renders");
    assert.match(refused.error, /Export JSON/);
    assert.match(refused.error, /Nothing was rendered/);
    assert.doesNotMatch(refused.error, /shipped|substitut/i);
  }
  assert.deepEqual(source, proof("proof-d-retimed-new-sound"), "the request for new sound is still in the project");
});

test("export, Problem C: formats that never carry sound are still available, and say they are a picture", () => {
  for (const format of ["still", "png-seq"]) {
    const prepared = prepare(proof("proof-d-retimed-new-sound"), format);
    assert.equal(prepared.ok, true, prepared.error);
    assert.equal(soundsOf(prepared.project).length, 0, "no sound clip was put in: nothing is substituted");
    assert.equal(clipsOf(prepared.project).length, 3);
    assert.match(prepared.scenes.note, /Picture only/);
    assert.match(prepared.scenes.note, /"zero"/);
  }
});

test("export: the job carries the sound warning of a retimed scene, and none for a scene at its own timing", () => {
  const retimed = prepare(proof("proof-d-retimed"));
  assert.match(retimed.scenes.note, /^Scene "zero": 6 of its 7 sound effects use approximate timing\. Regenerate audio for the updated animation\./);
  assert.match(retimed.scenes.note, /mix may differ/);
  assert.doesNotMatch(retimed.scenes.note, /approved|listened/i);
  assert.equal(prepare(proof("proof-a-zero-scene")).scenes.note, "");
  assert.deepEqual(prepare(proof("proof-c-two-scenes")).scenes.instances, ["zero", "yuzu"]);
});

test("export: the server checks scenes itself: unknown scene, other version, bad setting, clashing ids", () => {
  const cases = {
    "a scene the library lacks": [host([{ id: "a", scene: "no-such-scene" }]), /no scene "no-such-scene"[\s\S]*Scenes in the library[^\n]*alds-can-spin/],
    "another version": [host([zero({ sceneVersion: 9 })]), /version 9 of the scene "alds-can-spin"/],
    "a setting out of range": [host([zero({ parameters: { zoomPeak: 99 } })]), /zoomPeak/],
    "clips sent along with the references they come from": [{ ...sceneFiles.resolveSceneProject(proof("proof-a-zero-scene")).project, scenes: proof("proof-a-zero-scene").scenes }, /zero/],
    "two instances with one id": [host([zero(), zero()]), /zero/],
  };
  for (const [what, [project, says]] of Object.entries(cases)) {
    const refused = prepare(project);
    assert.equal(refused.ok, false, what);
    assert.equal(refused.status, 400, what);
    assert.match(refused.error, says, what);
    assert.match(refused.error, /Nothing was rendered/, what);
  }
});

test("export: scene files are checked on disk before anything renders: missing artwork, missing sound, changed sound", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "alds-scene-public-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.cpSync(path.join(repo, "alds/public/audio/alds-zero"), path.join(dir, "alds/audio/alds-zero"), { recursive: true });
  const at = (extra) => prepare(proof("proof-a-zero-scene"), "mp4", { publicDir: dir, ...extra });
  const noArt = at();
  assert.equal(noArt.ok, false);
  assert.match(noArt.error, /alds\/demo\/label-wrap\/alds-zero-can\.svg: missing\. Used by scene "zero" as its labelArt/);
  fs.cpSync(path.join(repo, "alds/public/demo/label-wrap"), path.join(dir, "alds/demo/label-wrap"), { recursive: true });
  assert.equal(at().ok, true);
  fs.copyFileSync(path.join(dir, "alds/audio/alds-zero/sparkle.wav"), path.join(dir, "alds/audio/alds-zero/impact.wav"));
  assert.match(at().error, /impact\.wav: changed: it is not the sound this cue was timed for/);
  fs.rmSync(path.join(dir, "alds/audio/alds-zero/impact.wav"));
  assert.match(at().error, /impact\.wav: missing\. Used by scene "zero" for the sound "impact"/);
});

test("export: a card a scene uses that the library lacks stops the export; an unreadable registry is said, not hidden", () => {
  const used = scenes.sceneView(proof("proof-e-hook-reveal")).instances[0].cards;
  assert.ok(used.length > 0);
  const lacking = prepare(proof("proof-e-hook-reveal"), "mp4", { readCards: () => ({ has: (card) => card !== used[0] }) });
  assert.equal(lacking.ok, false);
  assert.equal(lacking.status, 400);
  assert.match(lacking.error, new RegExp(`"${used[0]}"`));
  assert.match(lacking.error, /puck/, "it names the instance");
  const unread = prepare(proof("proof-e-hook-reveal"), "mp4", { readCards: () => { throw new Error("typescript is not installed"); } });
  assert.equal(unread.ok, true, "like the command-line render: it goes on");
  assert.match(unread.scenes.warning, /could not be checked against the library \(typescript is not installed\)/);
});

// —— the render entry: the composition draws tracks, so it must never be handed references ——

test("the Main composition refuses a project whose scenes are still references, whatever started the render", () => {
  const guard = load(path.join(wb, "src/alds/scenes-guard.ts"));
  for (const name of Object.keys(EXPECTED)) {
    assert.throws(() => guard.assertPlainProject(proof(name)), /scene instances that have not been resolved/, `${name}: drawing its own tracks alone would pass for the commercial`);
    assert.doesNotThrow(() => guard.assertPlainProject(scenes.sceneView(proof(name)).project), name);
  }
  assert.doesNotThrow(() => guard.assertPlainProject(plainProject()));
  assert.doesNotThrow(() => guard.assertPlainProject({ ...plainProject(), scenes: [] }));
  const root = fs.readFileSync(path.join(wb, "src/remotion/Root.tsx"), "utf8");
  const main = root.slice(root.indexOf('id="Main"'), root.indexOf("{MANIFEST && ("));
  assert.match(main, /calculateMetadata=\{\(\{ props \}\) => \{\s*(\/\/[^\n]*\n\s*)*assertPlainProject\(props\.project\);/, "the check runs before the length of the film is worked out");
});

test("every refusal about a scene instance names that instance, in the editor and on the server", () => {
  const cases = [
    host([{ id: "hero", scene: "no-such-scene" }]),
    host([zero({ id: "wide" })], { width: 1920, height: 1080 }),
    host([zero({ id: "old", sceneVersion: 7 })]),
    host([zero({ id: "loud", parameters: { zoomPeak: 500 } })]),
    host([zero({ id: "late", start: -4 })]),
  ];
  for (const project of cases) {
    const id = project.scenes[0].id;
    const reading = read(project);
    assert.equal(reading.ok, false, id);
    assert.match(reading.detail, new RegExp(`"${id}"`), `the editor: ${reading.detail}`);
    const refused = prepare(project);
    assert.match(refused.error, new RegExp(`"${id}"`), `the export server: ${refused.error}`);
  }
});

// —— the mixed test project: a scene and the project's own editable clips ——

test("the mixed project opens with its scene as one locked block and its own two clips editable, and exports whole", () => {
  const file = JSON.parse(fs.readFileSync(path.join(repo, "alds/projects/scenes/mixed-scene-and-clips.json"), "utf8"));
  const reading = read(file);
  assert.equal(reading.ok, true, reading.detail);
  assert.deepEqual([reading.unknownCards, reading.repairedIds, reading.pinnedScenes], [[], [], []]);
  const e = openEditor({ saved: file });
  assert.deepEqual(e.state.project, file);
  const view = e.view();
  assert.deepEqual(scenes.sceneBlocks(view).map((b) => [b.id, b.start, b.duration, b.state]), [["puck", 0, 240, "ok"]]);
  assert.equal(types.projectEndFrame(view.project), 450, "the scene (240 frames), the offer (120) and the end card (90)");
  assert.deepEqual(view.project.tracks.map((t) => t.id).slice(0, 1), ["mix-shots"], "the project's own track draws on top of the scene's");
  assert.equal(clipsOf(view.project).length, 7);
  // its own clips are edited; the scene's are not
  e.state.commit();
  e.state.updateClip("mix-offer", { start: 250 });
  e.state.updateClip("puck.puck-s1", { start: 99 });
  assert.equal(e.state.project.tracks[0].clips[0].start, 250);
  assert.deepEqual(e.state.project.scenes, file.scenes);
  assert.deepEqual(clipsOf(e.view().project).find((c) => c.id === "puck.puck-s1").start, clipsOf(view.project).find((c) => c.id === "puck.puck-s1").start);
  // and the export server draws the same seven clips
  const prepared = prepare(file);
  assert.equal(prepared.ok, true, prepared.error);
  assert.deepEqual(prepared.project, view.project, "the editor's preview and the export server resolve it to the same project");
});

test("the preview and the export server resolve every proof to the same project", () => {
  for (const name of Object.keys(EXPECTED)) {
    const format = name === "proof-d-retimed-new-sound" ? "still" : "mp4";
    assert.deepEqual(prepare(proof(name), format).project, scenes.sceneView(proof(name)).project, name);
  }
});

test("an instance that carries scenes of its own, or a setting this version does not know, is refused: nothing is silently ignored", () => {
  const nested = read(host([zero({ scenes: [{ id: "inner", scene: "alds-hook-reveal" }] })]));
  assert.equal(nested.ok, false, "a scene inside a scene instance opened as if the inner scene were not there");
  assert.equal(nested.problem, "scenes");
  assert.match(nested.detail, /"zero"[^\n]*Scenes inside scenes are not supported/);
  const unknown = read(host([zero({ loop: true, colour: "#fff" })]));
  assert.equal(unknown.ok, false);
  assert.match(unknown.detail, /"zero"[^\n]*"loop", "colour"[^\n]*id, scene, sceneVersion, name, start, parameters, sound, cues/);
  const server = prepare(host([zero({ scenes: [{ id: "inner", scene: "alds-hook-reveal" }] })]));
  assert.equal(server.ok, false);
  assert.match(server.error, /Scenes inside scenes are not supported/);
  for (const name of [...Object.keys(EXPECTED), "mixed"]) {
    const file = name === "mixed" ? JSON.parse(fs.readFileSync(path.join(repo, "alds/projects/scenes/mixed-scene-and-clips.json"), "utf8")) : proof(name);
    assert.equal(read(file).ok, true, `${name}: the shipped projects use only settings an instance has`);
  }
});
