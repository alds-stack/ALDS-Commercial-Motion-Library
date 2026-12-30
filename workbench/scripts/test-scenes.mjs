// ALDS Phase 3B.0: reusable scenes, resolved into ordinary tracks and clips before a render.
//
// The engine (alds/scenes/lib/scene-engine.mjs) is pure: it reads a project that holds scene instances
// and the scene definitions they name, and returns a plain Workbench project. These tests use the real
// scene and project files of the repository wherever a file exists, and small scenes written here for the
// cases no shipped scene has (a required parameter, a broken definition).
// Run: npm --prefix workbench run test:alds
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const wb = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.join(wb, "..");
const load = (rel) => import(pathToFileURL(path.join(repo, rel)).href);
const engine = await load("alds/scenes/lib/scene-engine.mjs");
const files = await load("alds/scenes/lib/scene-files.mjs");
const { projectUsesWebgl } = await load("workbench/scripts/render-slots.mjs");
const { missingMediaFiles } = await load("workbench/scripts/project-check.mjs");
const { resolveProjectScenes, validateSceneDefinition, sceneEvents, hasSceneInstances } = engine;

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(repo, rel), "utf8"));
const ORIGINAL_FILE = "alds/projects/alds-zero-can-spin.json";
const original = () => readJson(ORIGINAL_FILE);
const canSpin = () => readJson("alds/scenes/alds-can-spin.scene.json");
const clone = (v) => JSON.parse(JSON.stringify(v));
const deepFreeze = (v) => {
  if (v && typeof v === "object" && !Object.isFrozen(v)) {
    Object.freeze(v);
    Object.values(v).forEach(deepFreeze);
  }
  return v;
};
/** A project of the frame the can scene needs, holding the given instances. */
const host = (scenes, extra = {}) => ({ name: "Host", fps: 30, width: 1080, height: 1920, background: "#0B0B0C", tracks: [], scenes, ...extra });
const library = (...defs) => {
  const byId = new Map(defs.map((d) => [d.id, d]));
  return (id) => byId.get(id);
};
const resolve = (project, ...defs) => resolveProjectScenes(project, library(...(defs.length ? defs : [canSpin()])));
const ok = (result) => {
  assert.equal(result.ok, true, result.ok ? "" : result.errors.map((e) => `${e.code}: ${e.message}`).join("\n"));
  return result;
};
const codes = (result) => {
  assert.equal(result.ok, false, "expected the project to be refused");
  return result.errors.map((e) => e.code);
};
const allClips = (project) => project.tracks.flatMap((t) => t.clips);
const clipOf = (project, id) => allClips(project).find((c) => c.id === id);
/** The tracks of one instance with its prefix taken off ids and names, to compare with a hand-made project. */
const unprefixed = (project, instance) =>
  project.tracks
    .filter((t) => t.id.startsWith(`${instance}.`))
    .map((t) => ({ ...t, id: t.id.slice(instance.length + 1), name: t.name.slice(instance.length + 3), clips: t.clips.map((c) => ({ ...c, id: c.id.slice(instance.length + 1) })) }));

/** A small scene with one picture clip and one sound, for the cases the shipped scenes do not have. */
const tiny = (over = {}) => ({
  format: "alds-scene",
  formatVersion: 1,
  id: "tiny",
  version: 1,
  name: "Tiny",
  width: 1080,
  height: 1920,
  fps: 30,
  durationInFrames: 60,
  parameters: [
    { id: "title", label: "Title", type: "text", default: "Hello", targets: [{ clip: "card", prop: "text" }] },
    { id: "tone", label: "Tone", type: "color", default: "#112233", targets: [{ clip: "card", prop: "color" }] },
  ],
  events: { "scene-start": { at: "start" }, beat: { after: "scene-start", plus: 1 }, "scene-end": { at: "end" } },
  tracks: [{ id: "t", name: "Card", clips: [{ id: "card", cardId: "text-basic", start: 0, duration: 60, inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0, props: { text: "Hello", color: "#112233" } }] }],
  cues: [{ id: "tick", label: "Tick", file: "alds/sfx/film/tick.wav", event: "beat", anchor: { sample: 0, sampleRate: 48000, method: "clip-start", status: "authored" }, offsetFrames: 0, volume: 0.5, lengthFrames: 3 }],
  ...over,
});

// —— the first scene: ALDS zero ——

test("scenes: the shipped scene definitions are valid", () => {
  for (const f of fs.readdirSync(path.join(repo, "alds/scenes")).filter((n) => n.endsWith(".scene.json"))) {
    const def = readJson(`alds/scenes/${f}`);
    assert.deepEqual(validateSceneDefinition(def), [], f);
    assert.equal(`${def.id}.scene.json`, f, "a scene file is named after the scene's id");
  }
});

test("scenes: the can scene at its default settings resolves to the original ALDS zero project, clip for clip", () => {
  const before = fs.readFileSync(path.join(repo, ORIGINAL_FILE));
  const r = ok(resolve(host([{ id: "zero", scene: "alds-can-spin", start: 0 }])));
  const o = original();
  assert.deepEqual(unprefixed(r.project, "zero"), o.tracks, "every track, clip, property, start and length");
  assert.deepEqual({ ...r.project, name: 0, tracks: 0 }, { ...o, name: 0, tracks: 0 }, "and the frame and stage colour of the host are kept");
  assert.equal("scenes" in r.project, false, "the resolved project is an ordinary one");
  assert.equal(r.project.tracks.filter((t) => t.clips[0].cardId === "audio-clip").length, 7, "seven sound stems");
  assert.equal(Math.max(...allClips(r.project).map((c) => c.start + c.duration)), 120);
  assert.deepEqual(fs.readFileSync(path.join(repo, ORIGINAL_FILE)), before, "resolving reads the original project file and never writes it");
});

test("scenes: named events of the can scene at its default settings", () => {
  const { events } = ok(resolve(host([{ id: "zero", scene: "alds-can-spin" }]))).instances[0];
  const at = Object.fromEntries(Object.entries(events).map(([k, e]) => [k, [e.seconds, e.frame]]));
  assert.deepEqual(at, {
    "scene-start": [0, 0],
    "spin-start": [0, 0],
    "spin-end": [2.6, 78],
    "push-start": [0, 0],
    "push-peak": [1.95, 59],
    impact: [1.95, 59], // 58.5: the first frame at or after it, where the flash first shows and the hit sound starts
    "pull-back": [2.45, 74],
    "can-open": [2.5, 75],
    "glint-1": [3, 90],
    "glint-2": [3.27, 99],
    "glint-3": [3.54, 107],
    "scene-end": [4, 120],
  });
  assert.equal(events.impact.lateMs, 16.667, "the frame grid shows the hit half a frame after 1.95 s");
  assert.equal(events["can-open"].lateMs, 0);
});

test("scenes: changing artwork and colours changes those properties and nothing else", () => {
  const base = ok(resolve(host([{ id: "p", scene: "alds-can-spin" }]))).project;
  const parameters = { labelArt: "alds/demo/label-wrap/sparkling-yuzu-can.svg", bodyColor: "#F5F1E4", lidColor: "#C9CED3", accentColor: "#FFC233", backgroundColor: "#06292E", backgroundGlow: "#1F8A8C", highlightColor: "#FBF6E9" };
  const varied = ok(resolve(host([{ id: "p", scene: "alds-can-spin", parameters }]))).project;
  const changed = [];
  for (const c of allClips(base)) {
    const v = clipOf(varied, c.id);
    assert.deepEqual({ ...v, props: 0 }, { ...c, props: 0 }, `${c.id}: start, length, position, scale and opacity are unchanged`);
    for (const k of new Set([...Object.keys(c.props), ...Object.keys(v.props)])) if (c.props[k] !== v.props[k]) changed.push(`${c.id}.${k}=${v.props[k]}`);
  }
  assert.deepEqual(changed.sort(), [
    "p.zero-can.bodyColor=#F5F1E4",
    "p.zero-can.label=alds/demo/label-wrap/sparkling-yuzu-can.svg",
    "p.zero-can.lidColor=#C9CED3",
    "p.zero-can.rimColor=#FFC233",
    "p.zero-fx.tint=#FFC233",
    "p.zero-water.base=#06292E",
    "p.zero-water.glow=#1F8A8C",
    "p.zero-water.light=#FBF6E9",
  ]);
});

test("scenes: one parameter moves every layer that must move with it", () => {
  const p = (parameters) => ok(resolve(host([{ id: "p", scene: "alds-can-spin", parameters }]))).project;
  // the camera: the same turning point on the can, the effect layer and the background
  const turn = p({ zoomPeak: 50, zoomHold: 0.4 });
  for (const id of ["p.zero-can", "p.zero-fx", "p.zero-water"]) assert.deepEqual([clipOf(turn, id).props.zoomPeak, clipOf(turn, id).props.zoomHold], [50, 0.4], id);
  // the zoom amount: the background follows at its smaller, parallax share
  const zoom = p({ zoomAmount: 2.4 });
  assert.equal(clipOf(zoom, "p.zero-can").props.zoomAmount, 2.4);
  assert.equal(clipOf(zoom, "p.zero-fx").props.zoomAmount, 2.4);
  assert.ok(Math.abs(clipOf(zoom, "p.zero-water").props.zoomAmount - 1.44) < 1e-9, "1 + (2.4 − 1) × 0.22 / 0.7");
  assert.equal(clipOf(p({ zoomAmount: 1 }), "p.zero-water").props.zoomAmount, 1);
  // splash intensity: flash, streak and droplets together, each kept inside the range of its control
  const none = clipOf(p({ splashIntensity: 0 }), "p.zero-fx").props;
  assert.deepEqual([none.flash, none.streak, none.droplets], [0, 0, 0]);
  const strong = clipOf(p({ splashIntensity: 1.8 }), "p.zero-fx").props;
  assert.ok(Math.abs(strong.flash - 0.99) < 1e-9);
  assert.equal(strong.streak, 1, "1.26 is held at the control's maximum of 1");
  assert.equal(strong.droplets, 72);
  assert.equal(Number.isInteger(clipOf(p({ splashIntensity: 0.33 }), "p.zero-fx").props.droplets), true, "droplets are a whole number");
  // spin (its whoosh was made for a spin of 2.6 s, so this instance leaves that sound out; see the stale-cue test)
  const respun = ok(resolve(host([{ id: "p", scene: "alds-can-spin", parameters: { spinTurns: -0.5, spinDuration: 2 }, cues: { "spin-whoosh": { omit: true } } }]))).project;
  const spin = clipOf(respun, "p.zero-can").props;
  assert.deepEqual([spin.turns, spin.spinDur], [-0.5, 2]);
});

test("scenes: retiming the zoom moves the picture's hit and every sound that belongs to it", () => {
  const r = ok(resolve(host([{ id: "r", scene: "alds-can-spin", parameters: { zoomPeak: 50 } }])));
  const { events, cues } = r.instances[0];
  assert.deepEqual([events["push-peak"].seconds, events.impact.frame, events["pull-back"].seconds, events["can-open"].frame], [1.75, 53, 2.25, 69]);
  assert.deepEqual([events["glint-1"].seconds, events["glint-2"].seconds, events["glint-3"].seconds], [2.8, 3.07, 3.34]);
  // the picture: the flash is bound to the same event
  assert.equal(clipOf(r.project, "r.zero-fx").props.hitAt, 1.75);
  // the sound: each stem starts where its event went (59 → 53: six frames earlier)
  const start = Object.fromEntries(cues.map((c) => [c.id, [c.start, c.duration]]));
  assert.deepEqual(start, {
    "water-bed": [0, 120],
    "spin-whoosh": [0, 75],
    "zoom-riser": [10, 42],
    impact: [53, 61],
    "can-open": [69, 45],
    "pull-back": [68, 45],
    sparkle: [85, 29],
  });
  for (const c of cues) assert.deepEqual(clipOf(r.project, `r.sfx-${c.id}`).start, c.start);
  // and it says which stems only start in the right place while something inside them no longer fits
  const sync = Object.fromEntries(cues.map((c) => [c.id, c.sync]));
  assert.deepEqual(sync, { "water-bed": "approximate", "spin-whoosh": "exact", "zoom-riser": "approximate", impact: "approximate", "can-open": "approximate", "pull-back": "approximate", sparkle: "approximate" });
  assert.match(cues.find((c) => c.id === "water-bed").notes.join(" "), /dips under the hit/);
  assert.ok(r.warnings.some((w) => /water-bed/.test(w)), "the approximations are reported, not hidden");
  // at the default settings nothing is approximate
  const d = ok(resolve(host([{ id: "d", scene: "alds-can-spin" }])));
  assert.deepEqual([...new Set(d.instances[0].cues.map((c) => c.sync))], ["exact"]);
  assert.deepEqual(d.warnings, []);
});

test("scenes: a stem whose inner events no longer match is refused, not moved", () => {
  // three tings are inside sparkle.wav, 0.27 s apart: moving the clip cannot change that spacing
  const gap = resolve(host([{ id: "g", scene: "alds-can-spin", parameters: { glintGap: 0.2 } }]));
  assert.deepEqual(codes(gap), ["stale-cue"]);
  assert.match(gap.errors[0].message, /sparkle/);
  assert.match(gap.errors[0].message, /0\.27 s/);
  assert.match(gap.errors[0].message, /"sound": "regenerate"/, "it says what can be done");
  // the whoosh follows a spin of 2.6 s
  assert.deepEqual(codes(resolve(host([{ id: "s", scene: "alds-can-spin", parameters: { spinDuration: 2 } }]))), ["stale-cue"]);
  // leaving that one sound out is an explicit choice of the instance
  const without = ok(resolve(host([{ id: "g", scene: "alds-can-spin", parameters: { glintGap: 0.2 }, cues: { sparkle: { omit: true } } }])));
  assert.equal(clipOf(without.project, "g.sfx-sparkle"), undefined);
  assert.equal(without.project.tracks.filter((t) => t.clips[0]?.cardId === "audio-clip").length, 6);
  // moving the glints without changing their spacing is fine
  const later = ok(resolve(host([{ id: "g", scene: "alds-can-spin", parameters: { glintDelay: 0.8 } }])));
  assert.equal(later.instances[0].cues.find((c) => c.id === "sparkle").start, 84);
});

test("scenes: timing that the scene cannot show is refused with the values that caused it", () => {
  // the second and third glint would fall after the end of the scene: each is named with its time
  const late = resolve(host([{ id: "l", scene: "alds-can-spin", parameters: { glintDelay: 1.8 } }]));
  assert.deepEqual(codes(late), ["event-out-of-range", "event-out-of-range"]);
  assert.deepEqual(late.errors.map((e) => e.event), ["glint-2", "glint-3"]);
  assert.match(late.errors[1].message, /glint-3.*4\.29 s.*4 s/);
  // the impact after the can has already opened
  const order = resolve(host([{ id: "o", scene: "alds-can-spin", parameters: { zoomHold: 0.1, impactOffset: 0.25 } }]));
  assert.ok(codes(order).includes("event-order"));
  assert.match(order.errors.find((e) => e.code === "event-order").message, /impact.*can-open/);
});

test("scenes: a cue is placed by its anchor, and what the frame grid costs is reported", () => {
  // tiny's tick starts on the event (anchor 0). A measured anchor inside the file moves the start earlier.
  const at = (cue, extra = {}) => {
    const def = tiny();
    Object.assign(def.cues[0], cue);
    return ok(resolve(host([{ id: "a", scene: "tiny", ...extra }]), def)).instances[0].cues[0];
  };
  assert.deepEqual([at({}).start, at({}).residualMs], [30, 0]);
  // hit.wav: loudest 5 ms at sample 11592 (7.245 frames). 30 − 7.245 = 22.755 → frame 23, 8.2 ms after the ideal
  const hit = at({ file: "alds/sfx/film/hit.wav", lengthFrames: 14, anchor: { sample: 11592, sampleRate: 48000, method: "loudest-5ms", status: "measured" } });
  assert.deepEqual([hit.start, hit.duration, hit.residualMs], [23, 14, 8.167]);
  assert.deepEqual([hit.anchor.method, hit.anchor.status], ["loudest-5ms", "measured"]);
  assert.equal(hit.anchorFrame, 30.245, "where the anchor plays on the timeline, in frames");
  // an offset in frames, from the scene or from the instance
  assert.equal(at({ offsetFrames: -4 }).start, 26);
  assert.equal(at({}, { cues: { tick: { offsetFrames: 3, volume: 0.2 } } }).start, 33);
  assert.equal(at({}, { cues: { tick: { offsetFrames: 3, volume: 0.2 } } }).volume, 0.2);
  // a sound that would start before the scene is trimmed at its head, and one that runs past the end is cut there
  const early = at({ offsetFrames: -32, lengthFrames: 10 });
  assert.deepEqual([early.start, early.inOffset, early.duration, early.sync], [0, 2, 8, "approximate"]);
  const long = at({ lengthFrames: 45 });
  assert.deepEqual([long.start, long.duration, long.sync], [30, 30, "approximate"]);
  assert.match(long.notes.join(" "), /15 frames.*cut/);
});

test("scenes: an event on the edge of a clip is that clip's frame, for every frame", () => {
  // 80 / 30 s is not a round number of microseconds; the frame of the event must still be 80, not 81
  for (let start = 1; start <= 300; start++) {
    const def = tiny({ durationInFrames: start + 30 });
    def.tracks[0].clips[0].duration = start + 30;
    def.tracks.push({ id: "t2", name: "Second", clips: [{ ...def.tracks[0].clips[0], id: "second", start, duration: 30 }] });
    def.events = { "scene-start": { at: "start" }, beat: { clip: "second", edge: "start" }, after: { after: "beat", plus: 0.5 }, "scene-end": { at: "end" } };
    const { events } = ok(resolve(host([{ id: "a", scene: "tiny" }]), def)).instances[0];
    assert.deepEqual([events.beat.frame, events.beat.lateMs, events.after.frame, events["scene-end"].frame], [start, 0, start + 15, start + 30], `a clip that starts on frame ${start}`);
  }
});

test("scenes: a sound can depend on a setting being anything but one value", () => {
  // The whoosh of the can scene is the same file for any spin but none (made again with half a turn backwards,
  // every stem came out byte for byte the same), so only a spin of 0 turns leaves it with nothing to follow.
  const whoosh = (parameters) => resolve(host([{ id: "w", scene: "alds-can-spin", parameters }]));
  for (const spinTurns of [-1.5, -1, 0.5, 1.5]) assert.equal(ok(whoosh({ spinTurns })).instances[0].cues.find((c) => c.id === "spin-whoosh").sync, "exact", `${spinTurns} turns`);
  const still = whoosh({ spinTurns: 0 });
  assert.deepEqual(codes(still), ["stale-cue"]);
  assert.match(still.errors[0].message, /spin-whoosh.*"spinTurns"/);
  // a definition must say exactly one of the two
  const both = canSpin();
  both.cues[1].assumes.push({ parameter: "spinTurns", equals: 1, notEquals: 0, else: "approximate" });
  assert.match(validateSceneDefinition(both).map((e) => e.message).join("\n"), /spin-whoosh.*"equals" or "notEquals"/);
});

test("scenes: an approved anchor needs a name and a date, and an unknown method is refused", () => {
  const withAnchor = (anchor) => validateSceneDefinition(tiny({ cues: [{ ...tiny().cues[0], anchor }] })).map((e) => e.code);
  assert.deepEqual(withAnchor({ sample: 10, sampleRate: 48000, method: "by-ear", status: "approved", approvedBy: "A. Owner", approvedOn: "2026-12-30" }), []);
  assert.deepEqual(withAnchor({ sample: 10, sampleRate: 48000, method: "by-ear", status: "approved" }), ["invalid-scene"]);
  assert.deepEqual(withAnchor({ sample: 10, sampleRate: 48000, method: "the-loud-bit", status: "measured" }), ["invalid-scene"]);
  assert.deepEqual(withAnchor({ sample: -1, sampleRate: 48000, method: "sample-peak", status: "measured" }), ["invalid-scene"]);
});

// —— instances ——

test("scenes: two instances of one scene are independent, follow each other on the timeline and share nothing", () => {
  const def = deepFreeze(canSpin());
  const project = deepFreeze(
    host([
      { id: "zero", scene: "alds-can-spin", start: 0 },
      { id: "yuzu", scene: "alds-can-spin", start: 120, parameters: { labelArt: "alds/demo/label-wrap/sparkling-yuzu-can.svg", bodyColor: "#F5F1E4", zoomPeak: 50 } },
    ]),
  );
  const r = ok(resolveProjectScenes(project, () => def));
  const clips = allClips(r.project);
  assert.equal(clips.length, 20, "3 picture clips and 7 sounds, twice");
  assert.equal(new Set(clips.map((c) => c.id)).size, 20, "every clip id is unique");
  assert.equal(new Set(r.project.tracks.map((t) => t.id)).size, 20, "every track id is unique");
  assert.equal(Math.max(...clips.map((c) => c.start + c.duration)), 240, "the project is two scenes long");
  // each instance has its own values
  assert.equal(clipOf(r.project, "zero.zero-can").props.label, "alds/demo/label-wrap/alds-zero-can.svg");
  assert.equal(clipOf(r.project, "yuzu.zero-can").props.label, "alds/demo/label-wrap/sparkling-yuzu-can.svg");
  assert.deepEqual([clipOf(r.project, "zero.zero-can").props.zoomPeak, clipOf(r.project, "yuzu.zero-can").props.zoomPeak], [55, 50]);
  // the second instance is the first, 120 frames later, with its own timing
  assert.deepEqual([clipOf(r.project, "yuzu.zero-can").start, clipOf(r.project, "yuzu.sfx-impact").start], [120, 173]);
  assert.equal(clipOf(r.project, "yuzu.zero-fx").props.hitAt, 1.75, "times inside a clip stay relative to the clip");
  assert.deepEqual([r.instances[1].events.impact.frame, r.instances[1].events.impact.timelineFrame], [53, 173]);
  // no sound of the first scene plays into the second
  for (const c of clips.filter((x) => x.id.startsWith("zero."))) assert.ok(c.start + c.duration <= 120, c.id);
  for (const c of clips.filter((x) => x.id.startsWith("yuzu."))) assert.ok(c.start >= 120, c.id);
  // nothing is shared: changing one resolved clip reaches neither the other instance nor the scene
  clipOf(r.project, "zero.zero-can").props.bodyColor = "#FF0000";
  r.project.tracks[0].clips[0].props.cx = 1;
  assert.equal(clipOf(r.project, "yuzu.zero-can").props.bodyColor, "#F5F1E4");
  assert.equal(clipOf(r.project, "yuzu.zero-fx").props.cx, 50);
  assert.deepEqual(def, canSpin(), "the scene definition is as it was read");
  assert.deepEqual(project.scenes.length, 2, "and so is the source project, which still holds two references and no copied clips");
  assert.deepEqual(project.tracks, []);
});

test("scenes: an instance's start moves all of it; the host's own tracks stay above the scenes", () => {
  const overlay = { id: "caption", name: "Caption", clips: [{ id: "cap", cardId: "text-basic", start: 30, duration: 60, inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0, props: { text: "New" } }] };
  const at0 = ok(resolve(host([{ id: "s", scene: "alds-can-spin", start: 0 }]))).project;
  const at45 = ok(resolve(host([{ id: "s", scene: "alds-can-spin", start: 45 }], { tracks: [overlay] }))).project;
  assert.deepEqual(at45.tracks[0], overlay, "the host's track is first, so it is drawn on top");
  for (const c of allClips(at0)) {
    const moved = clipOf(at45, c.id);
    assert.deepEqual({ ...moved, start: moved.start - 45 }, c, c.id);
  }
});

test("scenes: resolving is deterministic and leaves what it read untouched", () => {
  const def = deepFreeze(canSpin());
  const project = deepFreeze(host([{ id: "a", scene: "alds-can-spin", parameters: { zoomPeak: 48, accentColor: "#FFC233" } }, { id: "b", scene: "alds-can-spin", start: 120 }]));
  const first = ok(resolveProjectScenes(project, () => def));
  const second = ok(resolveProjectScenes(clone(project), () => clone(def)));
  assert.equal(JSON.stringify(first), JSON.stringify(second), "the same input gives the same output, byte for byte");
  assert.deepEqual(def, canSpin());
});

test("scenes: a project without scene instances is not touched", () => {
  const o = original();
  assert.equal(hasSceneInstances(o), false);
  assert.equal(hasSceneInstances({ ...o, scenes: [] }), false);
  const r = ok(resolveProjectScenes(deepFreeze(original()), () => assert.fail("no scene is looked up")));
  assert.deepEqual(r.project, o);
  assert.deepEqual(r.instances, []);
});

// —— what is refused ——

test("scenes: a parameter that the scene needs and the instance does not give", () => {
  const def = tiny();
  delete def.parameters[0].default; // the title must come from the instance
  assert.deepEqual(validateSceneDefinition(def), []);
  const missing = resolve(host([{ id: "a", scene: "tiny" }]), def);
  assert.deepEqual(codes(missing), ["missing-parameter"]);
  assert.match(missing.errors[0].message, /"title"/);
  assert.equal(clipOf(ok(resolve(host([{ id: "a", scene: "tiny", parameters: { title: "Launch day" } }]), def)).project, "a.card").props.text, "Launch day");
});

test("scenes: parameter values outside what the scene allows", () => {
  const bad = (parameters, ...defs) => resolve(host([{ id: "a", scene: defs[0]?.id ?? "alds-can-spin", parameters }]), ...defs);
  const cases = [
    [{ zoomPeak: 95 }, "invalid-parameter", /zoomPeak.*95.*10.*90/], // above the range; never silently clamped
    [{ zoomHold: 0 }, "invalid-parameter", /zoomHold/],
    [{ spinTurns: "1" }, "invalid-parameter", /spinTurns.*number/],
    [{ zoomAmount: Number.NaN }, "invalid-parameter", /zoomAmount/],
    [{ bodyColor: "red" }, "invalid-parameter", /bodyColor.*#rrggbb/],
    [{ labelArt: "https://example.com/label.svg" }, "invalid-parameter", /labelArt.*workbench\/public/],
    [{ labelArt: "../../secrets/label.svg" }, "invalid-parameter", /labelArt/],
    [{ labelArt: "" }, "invalid-parameter", /labelArt/],
    [{ zoomPeek: 50 }, "unknown-parameter", /zoomPeek.*zoomPeak/], // a typing mistake names the parameters there are
  ];
  for (const [parameters, code, message] of cases) {
    const r = bad(parameters);
    assert.deepEqual(codes(r), [code], JSON.stringify(parameters));
    assert.match(r.errors[0].message, message);
  }
  assert.deepEqual(codes(bad({ title: 12 }, tiny())), ["invalid-parameter"]);
});

test("scenes: a scene that is not there, or of a version this code or this project does not know", () => {
  const unknown = resolve(host([{ id: "a", scene: "alds-bottle-pour" }]));
  assert.deepEqual(codes(unknown), ["unknown-scene"]);
  assert.match(unknown.errors[0].message, /alds-bottle-pour/);
  // a format this code cannot read
  const newer = { ...canSpin(), formatVersion: 2 };
  const r = resolve(host([{ id: "a", scene: "alds-can-spin" }]), newer);
  assert.deepEqual(codes(r), ["unsupported-format-version"]);
  assert.match(r.errors[0].message, /format version 2.*version 1/);
  assert.deepEqual(validateSceneDefinition({ ...canSpin(), format: "something-else" }).map((e) => e.code), ["invalid-scene"]);
  // the project was made with another version of the scene than the one that is installed
  const pinned = resolve(host([{ id: "a", scene: "alds-can-spin", sceneVersion: 2 }]));
  assert.deepEqual(codes(pinned), ["scene-version-mismatch"]);
  assert.match(pinned.errors[0].message, /version 2.*version 1/);
  ok(resolve(host([{ id: "a", scene: "alds-can-spin", sceneVersion: 1 }])));
});

test("scenes: scenes inside scenes and circular references are refused by name", () => {
  const outer = tiny({ id: "outer", scenes: [{ id: "x", scene: "tiny" }] });
  const nested = resolve(host([{ id: "a", scene: "outer" }]), outer, tiny());
  assert.deepEqual(codes(nested), ["nested-scenes"]);
  assert.match(nested.errors[0].message, /"outer".*"tiny"/);
  const self = resolve(host([{ id: "a", scene: "loop" }]), tiny({ id: "loop", scenes: [{ id: "x", scene: "loop" }] }));
  assert.deepEqual(codes(self), ["circular-scenes"]);
  assert.match(self.errors[0].message, /loop → loop/);
  const a = tiny({ id: "ring-a", scenes: [{ id: "x", scene: "ring-b" }] });
  const b = tiny({ id: "ring-b", scenes: [{ id: "y", scene: "ring-a" }] });
  const ring = resolve(host([{ id: "a", scene: "ring-a" }]), a, b);
  assert.deepEqual(codes(ring), ["circular-scenes"]);
  assert.match(ring.errors[0].message, /ring-a → ring-b → ring-a/);
  // a definition written into the project in place of a reference is not a way around it
  assert.deepEqual(codes(resolve(host([{ id: "a", scene: tiny() }]), tiny())), ["invalid-instance"]);
});

test("scenes: identifiers that would collide are refused, never renamed", () => {
  const twice = resolve(host([{ id: "can", scene: "alds-can-spin" }, { id: "can", scene: "alds-can-spin", start: 120 }]));
  assert.deepEqual(codes(twice), ["duplicate-instance-id"]);
  assert.deepEqual(codes(resolve(host([{ scene: "alds-can-spin" }]))), ["invalid-instance"]);
  assert.deepEqual(codes(resolve(host([{ id: "has.dot", scene: "alds-can-spin" }]))), ["invalid-instance"]);
  // a clip of the host that has the id a resolved clip would get
  const clash = { id: "t", name: "Own", clips: [{ id: "s.zero-can", cardId: "text-basic", start: 0, duration: 10, inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0, props: {} }] };
  const r = resolve(host([{ id: "s", scene: "alds-can-spin" }], { tracks: [clash] }));
  assert.deepEqual(codes(r), ["duplicate-id"]);
  assert.match(r.errors[0].message, /s\.zero-can/);
  // inside a definition
  const def = tiny();
  def.tracks.push({ id: "t", name: "Again", clips: [{ ...def.tracks[0].clips[0] }] });
  assert.deepEqual([...new Set(validateSceneDefinition(def).map((e) => e.code))], ["invalid-scene"]);
});

test("scenes: a scene made for another frame or frame rate is refused", () => {
  const square = resolve({ ...host([{ id: "a", scene: "alds-can-spin" }]), width: 1080, height: 1080 });
  assert.deepEqual(codes(square), ["frame-mismatch"]);
  assert.match(square.errors[0].message, /1080×1920.*1080×1080/);
  assert.deepEqual(codes(resolve({ ...host([{ id: "a", scene: "alds-can-spin" }]), fps: 25 })), ["frame-mismatch"]);
  assert.deepEqual(validateSceneDefinition(tiny({ fps: 60 })).map((e) => e.code), ["invalid-scene"]);
});

test("scenes: a definition must describe itself truthfully", () => {
  const broken = (change) => {
    const def = canSpin();
    change(def);
    return validateSceneDefinition(def).map((e) => e.message).join("\n");
  };
  // the tracks are the scene at its default settings: a default that disagrees with them is a mistake
  assert.match(broken((d) => (d.parameters.find((p) => p.id === "zoomPeak").default = 50)), /zoomPeak.*zero-can.*55/);
  // a cue that would not be exact at the default settings
  assert.match(broken((d) => (d.cues.find((c) => c.id === "sparkle").assumes[0].seconds = 0.3)), /sparkle/);
  // the hit time of the effect layer follows the event it is bound to
  assert.match(broken((d) => (d.tracks[0].clips[0].props.hitAt = 2)), /hitAt/);
  // a duration that the clips do not fill
  assert.match(broken((d) => (d.durationInFrames = 150)), /150.*120/);
  // references to things that are not there
  assert.match(broken((d) => (d.cues[0].event = "lift-off")), /lift-off/);
  assert.match(broken((d) => (d.parameters[0].targets[0].clip = "zero-bottle")), /zero-bottle/);
  assert.match(broken((d) => (d.events["glint-1"] = { after: "glint-3", plus: 0.1 })), /glint-1.*glint-2.*glint-3|circular/);
  // no expressions: an event is one of the four declared forms
  assert.match(broken((d) => (d.events.impact = { expr: "pushPeak + 0.1" })), /impact/);
  assert.match(broken((d) => (d.events.impact = { after: "push-peak", plus: "impactOffset * 2" })), /impact/);
});

// —— the systems around a render ——

test("scenes: the WebGL policy sees the 3D can inside a scene, and refuses a project it was not shown resolved", () => {
  const source = host([{ id: "zero", scene: "alds-can-spin" }]);
  const resolved = ok(resolve(source)).project;
  assert.equal(projectUsesWebgl(resolved), true, "one browser tab, and no other render beside it");
  assert.equal(projectUsesWebgl(ok(resolve(host([{ id: "t", scene: "tiny" }]), tiny())).project), false);
  // an unresolved project has no tracks to look at: answering "no WebGL" would start a several-tab render
  assert.throws(() => projectUsesWebgl(source), /scene instances.*resolved/);
  assert.throws(() => missingMediaFiles(source, path.join(wb, "public")), /scene instances.*resolved/);
  assert.equal(projectUsesWebgl(original()), true, "an ordinary project is read as before");
});

test("scenes: files a scene needs are listed, and a missing one is reported before anything renders", (t) => {
  const publicDir = fs.mkdtempSync(path.join(os.tmpdir(), "alds-scene-public-"));
  t.after(() => fs.rmSync(publicDir, { recursive: true, force: true }));
  const put = (rel, content = "x") => {
    fs.mkdirSync(path.dirname(path.join(publicDir, rel)), { recursive: true });
    fs.writeFileSync(path.join(publicDir, rel), content);
  };
  const r = ok(resolve(host([{ id: "yuzu", scene: "alds-can-spin", parameters: { labelArt: "uploads/yuzu.svg" } }])));
  const assets = r.instances[0].assets;
  assert.deepEqual(assets.find((a) => a.kind === "image"), { file: "uploads/yuzu.svg", kind: "image", parameter: "labelArt", instance: "yuzu" });
  assert.equal(assets.filter((a) => a.kind === "sound").length, 7);
  // nothing is there yet: the replacement artwork and the seven stems are named, with what uses them
  let problems = files.missingSceneAssets(r, publicDir);
  assert.equal(problems.length, 8);
  assert.match(files.describeSceneAssets(problems), /uploads\/yuzu\.svg.*scene "yuzu".*labelArt/);
  // the stems are there with other content than the cues were made for; the artwork is there
  put("uploads/yuzu.svg");
  for (const a of assets.filter((x) => x.kind === "sound")) put(a.file, "not the sound the cue was made for");
  problems = files.missingSceneAssets(r, publicDir);
  assert.deepEqual([...new Set(problems.map((p) => p.problem))], ["changed"], "a stem that is not the one its cue describes is not placed by that cue");
  assert.match(files.describeSceneAssets(problems), /water-bed\.wav.*changed/);
  // with the real files nothing is reported
  const real = path.join(repo, "alds/public");
  for (const a of assets.filter((x) => x.kind === "sound")) put(a.file, fs.readFileSync(path.join(real, a.file.replace(/^alds\//, ""))));
  assert.deepEqual(files.missingSceneAssets(r, publicDir), []);
});

test("scenes: scene files are found by id in alds/scenes, and a broken or misnamed one is refused", (t) => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "alds-scenes-"));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  const dir = path.join(outside, "library");
  fs.mkdirSync(path.join(dir, "sub"), { recursive: true });
  const getScene = files.sceneLibrary(dir);
  assert.equal(getScene("alds-can-spin"), undefined);
  fs.writeFileSync(path.join(dir, "alds-can-spin.scene.json"), JSON.stringify(canSpin()));
  assert.equal(getScene("alds-can-spin").name, "Can spin with impact");
  // an id is a name, never a path: a scene file outside the library, or in a folder of it, is not reachable
  fs.writeFileSync(path.join(outside, "elsewhere.scene.json"), JSON.stringify({ ...canSpin(), id: "elsewhere" }));
  fs.writeFileSync(path.join(dir, "sub", "inner.scene.json"), JSON.stringify({ ...canSpin(), id: "inner" }));
  assert.equal(getScene("../elsewhere"), undefined);
  assert.equal(getScene("sub/inner"), undefined);
  assert.equal(getScene(path.join(outside, "elsewhere")), undefined);
  fs.writeFileSync(path.join(dir, "half.scene.json"), "{ not json");
  const r = resolveProjectScenes(host([{ id: "a", scene: "half" }]), getScene);
  assert.deepEqual(codes(r), ["unreadable-scene"]);
  fs.writeFileSync(path.join(dir, "renamed.scene.json"), JSON.stringify(canSpin()));
  assert.deepEqual(codes(resolveProjectScenes(host([{ id: "a", scene: "renamed" }]), getScene)), ["invalid-scene"]);
  // the shipped library
  assert.equal(files.sceneLibrary(path.join(repo, "alds/scenes"))("alds-can-spin").id, "alds-can-spin");
});

// —— sound made again for a retimed instance ——

test("scenes: an instance that asks for new sound is resolved in two steps, and its stems come from the generator", () => {
  const source = host([{ id: "r", scene: "alds-can-spin", sound: "regenerate", parameters: { zoomPeak: 50, glintGap: 0.2, spinDuration: 2 } }]);
  const first = ok(resolve(source));
  assert.deepEqual(first.pendingSound.map((p) => [p.instance, p.generator]), [["r", "alds-zero-sfx"]]);
  assert.equal(first.project.tracks.filter((t) => t.clips[0].cardId === "audio-clip").length, 0, "no stale stem is placed meanwhile");
  // what the generator is given: the picture of this instance alone, from frame 0, and the events as numbers
  const ask = first.pendingSound[0];
  assert.deepEqual(ask.project.tracks.map((t) => t.id), ["trk-fx", "trk-can", "trk-bg"]);
  assert.deepEqual(ask.events, { reach: 1.75, leave: 2.25, hit_frame: 53, crack: 2.3, glints: [2.8, 3, 3.2] });
  // what it gives back: one clip per stem, on the instance's own timeline
  const generatedSound = { r: [{ cue: "impact", file: "alds/generated/r/impact.wav", start: 53, duration: 67 }, { cue: "sparkle", file: "alds/generated/r/sparkle.wav", start: 85, duration: 35 }] };
  const second = ok(resolveProjectScenes({ ...source, scenes: [{ ...source.scenes[0], start: 30 }] }, library(canSpin()), { generatedSound }));
  assert.deepEqual(second.pendingSound, []);
  const impact = clipOf(second.project, "r.sfx-impact");
  assert.deepEqual([impact.start, impact.duration, impact.props.file, impact.props.volume], [83, 67, "alds/generated/r/impact.wav", 1]);
  assert.deepEqual(second.instances[0].cues.map((c) => [c.id, c.sync]), [["impact", "regenerated"], ["sparkle", "regenerated"]]);
  // a scene without a generator cannot be asked for new sound
  assert.deepEqual(codes(resolve(host([{ id: "t", scene: "tiny", sound: "regenerate" }]), tiny())), ["no-sound-generator"]);
});

test("scenes: the sound script works from the events it is handed, and agrees with the engine when it works alone", { skip: spawnSync("python3", ["-c", "import numpy"]).status !== 0 && "needs python3 with numpy" }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "alds-sfx-events-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const script = path.join(repo, "alds/scripts/build-sfx.py");
  const printed = (project, events) => {
    const file = path.join(dir, "project.json");
    fs.writeFileSync(file, JSON.stringify(project));
    const args = [script, "--project", file, "--print-events"];
    if (events) {
      fs.writeFileSync(path.join(dir, "events.json"), JSON.stringify(events));
      args.push("--events", path.join(dir, "events.json"));
    }
    const r = spawnSync("python3", args, { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} vs ${b}`);
  // The script's own reading of a project (how the committed stems were timed) and the scene's events are the
  // same relationships. Checked across the settings both can express (no impact offset: the script has none).
  for (const parameters of [{}, { zoomPeak: 50 }, { zoomPeak: 62, zoomHold: 0.3 }, { zoomPeak: 40, zoomHold: 1, glintDelay: 0.6 }, { zoomAmount: 2.2, glintGap: 0.31 }, { spinDuration: 3.4, spinTurns: -1 }]) {
    const ask = ok(resolve(host([{ id: "p", scene: "alds-can-spin", sound: "regenerate", parameters }]))).pendingSound[0];
    const own = printed(ask.project);
    near(own.reach, ask.events.reach, `reach ${JSON.stringify(parameters)}`);
    near(own.leave, ask.events.leave, "leave");
    assert.equal(own.hit_frame, ask.events.hit_frame, `hit frame ${JSON.stringify(parameters)}`);
    near(own.crack, ask.events.crack, "crack");
    assert.equal(own.glints.length, ask.events.glints.length);
    own.glints.forEach((g, i) => near(g, ask.events.glints[i], `glint ${i + 1}`));
    // handed the engine's events, it uses exactly those
    assert.deepEqual(printed(ask.project, ask.events), { ...ask.events, source: "events file" });
  }
  // an impact offset exists only in the scene: the script takes it from the events file
  const offset = ok(resolve(host([{ id: "p", scene: "alds-can-spin", sound: "regenerate", parameters: { impactOffset: 0.1 } }]))).pendingSound[0];
  assert.equal(offset.events.hit_frame, 62);
  assert.equal(printed(offset.project, offset.events).hit_frame, 62);
  assert.equal(printed(offset.project).hit_frame, 59, "alone, the script places the hit where the zoom lands");
});

test("scenes: the card check reads the library in a process of its own, so the compiler does not stay in the render's process", async () => {
  // Reading the registry means compiling its TypeScript. Loaded into the render script, the compiler stayed
  // resident (about 250 MB) for the whole render; measured in Phase 3B.0.
  const cards = await load("alds/scenes/lib/card-library.mjs");
  const script = `
    import { createRequire } from "node:module";
    import { readCardIds } from ${JSON.stringify(pathToFileURL(path.join(repo, "alds/scenes/lib/card-library.mjs")).href)};
    const ids = readCardIds(${JSON.stringify(wb)});
    const compilerLoaded = Object.keys(createRequire(import.meta.url).cache).some((f) => /node_modules[\\\\/]typescript[\\\\/]/.test(f));
    console.log(JSON.stringify({ ids: [...ids].sort(), compilerLoaded, isSet: ids instanceof Set }));`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", maxBuffer: 1 << 24 });
  assert.equal(r.status, 0, r.stderr);
  const seen = JSON.parse(r.stdout);
  assert.equal(seen.isSet, true);
  assert.equal(seen.compilerLoaded, false, "the TypeScript compiler was loaded into the calling process");
  assert.deepEqual(seen.ids, [...cards.loadCardIds(wb)].sort(), "the same cards as reading the registry directly");
  assert.ok(seen.ids.includes("audio-clip") && seen.ids.includes("alds-pack-label-wrap"));
  // a library that cannot be read is still an error with its reason (the render script turns it into a warning)
  const nowhere = fs.mkdtempSync(path.join(os.tmpdir(), "alds-no-workbench-"));
  try {
    assert.throws(() => cards.readCardIds(nowhere), (e) => e instanceof Error && e.message.length > 10 && !/^\s*$/.test(e.message));
  } finally {
    fs.rmSync(nowhere, { recursive: true, force: true });
  }
  // and the render script uses it
  const renderScript = fs.readFileSync(path.join(repo, "alds/scripts/render-project.mjs"), "utf8");
  assert.match(renderScript, /known = readCardIds\(wb\)/);
  assert.doesNotMatch(renderScript, /loadCardIds/);
});

test("scenes: new sound is written only inside the render's own copy of public/, never through a link to the original", { skip: spawnSync("python3", ["-c", "import numpy"]).status !== 0 && "needs python3 with numpy" }, (t) => {
  // Seen in Phase 3B.0: a copy of public/ made without following its links still pointed at alds/public,
  // and the stems of a scene instance landed in the repository. The render's own copy is a real one; this
  // holds for any caller.
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "alds-scene-sound-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const original = path.join(dir, "original-public");
  fs.cpSync(path.join(repo, "alds/public/demo"), path.join(original, "alds/demo"), { recursive: true });
  const source = host([{ id: "r", scene: "alds-can-spin", sound: "regenerate", parameters: { zoomPeak: 50 } }]);
  const first = ok(resolve(source));
  const everything = (root) => fs.readdirSync(root, { recursive: true }).map(String).sort();
  const before = everything(original);

  // a "copy" whose alds folder is a link to the original
  const linked = path.join(dir, "linked-public");
  fs.mkdirSync(linked);
  fs.symlinkSync(path.join(original, "alds"), path.join(linked, "alds"), "junction");
  const refused = files.makeSceneSound(source, first, { renderPublic: linked, workDir: path.join(dir, "work-1") });
  assert.equal(refused.ok, false);
  assert.match(refused.message, /instance "r"/);
  assert.match(refused.message, /link/);
  assert.match(refused.message, /Nothing was written/);
  assert.deepEqual(everything(original), before, "nothing was written through the link");

  // a real copy: the seven stems are made inside it, and the original still has none
  const copied = path.join(dir, "copied-public");
  fs.cpSync(original, copied, { recursive: true });
  const made = files.makeSceneSound(source, first, { renderPublic: copied, workDir: path.join(dir, "work-2") });
  assert.equal(made.ok, true, made.message);
  assert.equal(made.generated.length, 7);
  assert.equal(fs.readdirSync(path.join(copied, "alds/generated/r")).length, 7);
  assert.deepEqual(everything(original), before);
});
