// ALDS Phase 3B.1B: changing a scene instance in the editor — its settings, its artwork, its place on the
// timeline — without ever writing resolved clips into the project, and without leaving the project in a state
// that cannot be drawn.
//
// What an edit does is never decided by a table in the editor. A candidate project is built and the scene
// engine is asked (alds/scenes/lib/scene-edit.mjs). Four answers:
//   ok            the picture and the shipped sound both follow
//   approximate   they follow, and the inside of some sound files no longer fits exactly (a warning, not a stop)
//   needs-sound   the shipped sound cannot follow; the picture can be previewed if the sound is made again
//   invalid       the scene cannot be drawn like this; nothing changes
// Run: npm --prefix workbench run test:alds
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { resolveProjectScenes, validateSceneDefinition } from "../../alds/scenes/lib/scene-engine.mjs";
import * as edit from "../../alds/scenes/lib/scene-edit.mjs";
import { sceneLibrary } from "../../alds/scenes/lib/scene-files.mjs";
import { makeLoader, memoryStorage, repo, wb } from "./ts-loader.mjs";

const getScene = sceneLibrary();
const PROOFS = path.join(repo, "alds/projects/scenes");
const proof = (name) => JSON.parse(fs.readFileSync(path.join(PROOFS, `${name}.json`), "utf8"));
const frozen = (v) => {
  if (v && typeof v === "object") {
    Object.freeze(v);
    for (const x of Object.values(v)) frozen(x);
  }
  return v;
};
const zero = (extra = {}) => ({ name: "t", fps: 30, width: 1080, height: 1920, background: "#0B0B0C", tracks: [], scenes: [{ id: "zero", scene: "alds-can-spin", sceneVersion: 1, start: 0, ...extra }] });
const param = (scene, id) => getScene(scene).parameters.find((p) => p.id === id);
const resolved = (project) => {
  const r = resolveProjectScenes(project, getScene);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  return r;
};
const soundClips = (r) => r.project.tracks.flatMap((t) => t.clips).filter((c) => c.cardId === "audio-clip");

// —— the scene files describe their own controls ——

test("each scene file names, groups and bounds its settings in words a person reads; nothing is keyed by an internal id", () => {
  const wanted = {
    "alds-can-spin": ["Product", "Colors", "Background", "Rotation", "Camera", "Impact and effects"],
    "alds-hook-reveal": ["Product artwork", "Headline and supporting text", "Product positioning", "Reveal text", "Product statistics"],
  };
  for (const [id, groups] of Object.entries(wanted)) {
    const def = getScene(id);
    assert.deepEqual(validateSceneDefinition(def), [], id);
    assert.deepEqual(def.groups, groups, `${id}: the groups, in the order they are shown`);
    assert.deepEqual([...new Set(def.parameters.map((p) => p.group))].sort(), [...groups].sort(), `${id}: every group has a setting and every setting a group`);
    for (const p of def.parameters) {
      assert.ok(typeof p.label === "string" && p.label.trim() && p.label !== p.id, `${id}.${p.id} has a label of its own`);
      assert.doesNotMatch(p.label, /[a-z][A-Z]/, `${id}.${p.id}: the label is words, not an identifier`);
      if (p.type === "number") assert.ok(p.step > 0 && p.min < p.max, `${id}.${p.id}: a number says its range and step`);
    }
    for (const name of Object.keys(def.events)) assert.ok(def.eventLabels?.[name], `${id}: the moment "${name}" has a name to explain a refusal with`);
  }
  assert.equal(param("alds-hook-reveal", "headline").multiline, true, "the headline is written on several lines");
  assert.equal(param("alds-can-spin", "spinDuration").unit, "s");
  // found in the browser: a label that wraps the whole can hides the can's own color, so the control says when it shows
  assert.match(param("alds-can-spin", "bodyColor").help ?? "", /label/i, "the can body color says that a full label covers it");
});

test("a scene file that labels a moment it does not have, or marks a number as multi-line, is refused", () => {
  const def = JSON.parse(JSON.stringify(getScene("alds-can-spin")));
  def.eventLabels = { ...def.eventLabels, "no-such-moment": "nothing" };
  assert.match(validateSceneDefinition(def).map((e) => e.message).join(" "), /eventLabels.*no-such-moment/);
  const other = JSON.parse(JSON.stringify(getScene("alds-can-spin")));
  other.parameters.find((p) => p.id === "spinTurns").multiline = true;
  assert.match(validateSceneDefinition(other).map((e) => e.message).join(" "), /spinTurns.*multiline/);
  const third = JSON.parse(JSON.stringify(getScene("alds-can-spin")));
  third.groups = third.groups.filter((g) => g !== "Camera");
  assert.match(validateSceneDefinition(third).map((e) => e.message).join(" "), /zoomAmount.*"Camera".*does not list/, "a setting in a group that would never be shown");
});

// —— the independent finding: a declared range is not a promise ——

test("reproduced: with the shipped sound, most declared values of several settings are not usable, and the engine says which", () => {
  // Reported by an independent run of the resolver (Phase 3B.1B brief §6). Counted here with the function the
  // editor's sliders use; nothing in the editor holds these numbers.
  const reported = { spinDuration: [36, 1], glintGap: [196, 3], zoomPeak: [81, 57], zoomHold: [59, 59], spinTurns: [61, 60], impactOffset: [11, 11], glintDelay: [41, 31] };
  for (const [id, [declared, accepted]] of Object.entries(reported)) {
    const c = edit.parameterCompatibility(zero(), "zero", id, getScene);
    assert.equal(c.declared, declared, `${id}: declared values`);
    assert.equal(c.sampled, false, `${id}: every declared value was tried`);
    assert.equal(c.values.length, declared);
    assert.equal(c.kinds.filter((k) => k === "ok" || k === "approximate").length, accepted, `${id}: accepted with the shipped sound`);
  }
});

test("the quick answer the sliders use agrees with the full resolver for every declared value", () => {
  for (const id of ["spinDuration", "glintGap", "zoomPeak", "zoomHold", "spinTurns", "impactOffset", "glintDelay", "splashIntensity", "zoomAmount"]) {
    const c = edit.parameterCompatibility(zero(), "zero", id, getScene);
    c.values.forEach((value, i) => {
      const full = resolveProjectScenes(zero({ parameters: { [id]: value } }), getScene);
      const accepted = c.kinds[i] === "ok" || c.kinds[i] === "approximate";
      assert.equal(accepted, full.ok, `${id} = ${value}: ${c.kinds[i]} here, ${full.ok ? "accepted" : full.errors[0].code} by the resolver`);
      if (full.ok) assert.equal(c.kinds[i] === "approximate", full.instances[0].cues.some((cue) => cue.sync === "approximate"), `${id} = ${value}: approximate`);
      else assert.equal(c.kinds[i], full.errors.every((e) => e.code === "stale-cue") ? "needs-sound" : "invalid", `${id} = ${value}`);
    });
  }
});

test("compatibility depends on the instance's other settings, not on the setting alone", () => {
  const alone = edit.parameterCompatibility(zero(), "zero", "glintDelay", getScene);
  const early = edit.parameterCompatibility(zero({ parameters: { zoomPeak: 40 } }), "zero", "glintDelay", getScene);
  const usable = (c) => c.kinds.filter((k) => k !== "invalid").length;
  assert.ok(usable(early) > usable(alone), `an earlier impact leaves more room for the glints: ${usable(alone)} → ${usable(early)}`);
});

test("a setting with a million declared values is sampled, never walked", () => {
  const p = param("alds-hook-reveal", "statValue");
  assert.equal(edit.declaredCount(p), 1000001);
  const project = { name: "t", fps: 30, width: 1080, height: 1920, tracks: [], scenes: [{ id: "puck", scene: "alds-hook-reveal", sceneVersion: 1, parameters: { statValue: 4321 } }] };
  const started = Date.now();
  const c = edit.parameterCompatibility(project, "puck", "statValue", getScene);
  assert.ok(Date.now() - started < 1500, "answered at once");
  assert.equal(c.sampled, true);
  assert.ok(c.values.length <= edit.MAX_SAMPLES);
  for (const must of [p.min, p.max, p.default, 4321]) assert.ok(c.values.includes(must), `${must} is among the sampled values`);
  assert.deepEqual([...c.values].sort((a, b) => a - b), c.values, "in order");
});

test("declared values are the steps from the minimum, without floating-point dust", () => {
  const gap = param("alds-can-spin", "glintGap");
  assert.equal(edit.declaredValue(gap, 22), 0.27);
  assert.equal(edit.snapToStep(gap, 0.2749), 0.27);
  assert.equal(edit.snapToStep(gap, 99), 2, "held to the declared range");
  assert.equal(edit.snapToStep(param("alds-can-spin", "spinTurns"), -0.3 + 1e-12), -0.3);
});

// —— the four answers ——

test("A · a change the picture and the shipped sound both follow is ok", () => {
  for (const patch of [{ bodyColor: "#224466" }, { splashIntensity: 1.4 }, { zoomAmount: 2 }, { spinTurns: -1 }, { labelArt: "alds/demo/label-wrap/sparkling-yuzu-can.svg" }]) {
    const j = edit.judgeProjectInstance(edit.withParameters(zero(), "zero", patch, getScene), "zero", getScene);
    assert.equal(j.kind, "ok", JSON.stringify(patch));
    assert.deepEqual(j.reasons, []);
  }
});

test("B · zoom peak 50 %: the impact is on frame 53, five clips start six frames earlier, six sounds are approximate", () => {
  const next = edit.withParameters(zero(), "zero", { zoomPeak: 50 }, getScene);
  const j = edit.judgeProjectInstance(next, "zero", getScene);
  assert.equal(j.kind, "approximate");
  assert.equal(j.approximate, 6);
  assert.equal(j.clips, 7);
  assert.match(j.reasons.join(" "), /6 sound effects use approximate timing\./);
  assert.match(j.reasons.join(" "), /Current audio was created for the original animation\./);
  const [before, after] = [resolved(zero()), resolved(next)];
  assert.equal(before.instances[0].events.impact.frame, 59);
  assert.equal(after.instances[0].events.impact.frame, 53);
  const starts = (r) => Object.fromEntries(r.instances[0].cues.map((c) => [c.id, c.start]));
  const [a, b] = [starts(before), starts(after)];
  assert.deepEqual(Object.keys(a).filter((id) => b[id] - a[id] === -6).sort(), ["can-open", "impact", "pull-back", "sparkle", "zoom-riser"]);
  assert.deepEqual([b["water-bed"], b["spin-whoosh"]], [0, 0], "the water bed and the spin whoosh still start at 0");
  assert.equal(after.instances[0].cues.find((c) => c.id === "spin-whoosh").sync, "exact");
});

test("C · spin duration 2.5 s: the shipped sound cannot follow; the answer says so in plain words and offers the picture", () => {
  const next = edit.withParameters(zero(), "zero", { spinDuration: 2.5 }, getScene);
  const j = edit.judgeProjectInstance(next, "zero", getScene);
  assert.equal(j.kind, "needs-sound");
  assert.equal(j.canMakeSound, true, "the can scene names a sound generator");
  assert.equal(j.reasons[0], "This timing needs regenerated audio.");
  assert.match(j.reasons.join(" "), /Spin whoosh: the whoosh rises and falls with a spin of this length \(made for 2\.6 s; here 2\.5 s\)\./);
  assert.doesNotMatch(j.reasons.join(" "), /spin-start|spin-end|stale|"sound"|omit/, "no engine vocabulary");
  assert.equal(resolveProjectScenes(next, getScene).ok, false, "and the project would not resolve as it is");

  const picture = edit.withSound(next, "zero", "regenerate");
  assert.equal(edit.judgeProjectInstance(picture, "zero", getScene).kind, "picture-only");
  const r = resolved(picture);
  assert.deepEqual(r.pendingSound.map((p) => p.instance), ["zero"]);
  assert.equal(soundClips(r).length, 0, "a picture: its sound is not in it, so it is never a finished film");
  assert.equal(edit.shippedSoundFits(picture, "zero", getScene), false);

  const back = edit.withParameters(picture, "zero", { spinDuration: 2.6 }, getScene);
  assert.equal(back.scenes[0].sound, "regenerate", "going back to the original timing does not drop the choice that was made");
  assert.equal(edit.shippedSoundFits(back, "zero", getScene), true, "but the shipped sound would fit again, and the editor can say so");
  const shipped = edit.withSound(back, "zero", "cues");
  assert.equal(Object.hasOwn(shipped.scenes[0], "sound"), false, "the default is not written out");
  assert.equal(edit.judgeProjectInstance(shipped, "zero", getScene).kind, "ok");
  assert.equal(soundClips(resolved(shipped)).length, 7, "all seven sounds are back");
});

test("C · no spin at all also needs new sound, for its own reason", () => {
  const j = edit.judgeProjectInstance(edit.withParameters(zero(), "zero", { spinTurns: 0 }, getScene), "zero", getScene);
  assert.equal(j.kind, "needs-sound");
  assert.match(j.reasons.join(" "), /Spin whoosh: without a spin there is nothing for the whoosh to follow/);
});

test("D · a timing that puts a moment outside the scene is invalid, and the reason names the moment", () => {
  const j = edit.judgeProjectInstance(edit.withParameters(zero(), "zero", { glintGap: 0.6 }, getScene), "zero", getScene);
  assert.equal(j.kind, "invalid");
  assert.deepEqual(j.reasons, ["The last glint would fall outside the scene."]);
  const both = edit.judgeProjectInstance(edit.withParameters(zero(), "zero", { glintGap: 1.5 }, getScene), "zero", getScene);
  assert.deepEqual(both.reasons, ["The second glint and the last glint would fall outside the scene."], "two moments, one sentence");
  assert.doesNotMatch(j.reasons.join(" "), /glint-3|alds-can-spin|not supported/);
  // making the sound again does not help: the picture itself has no room for it
  assert.equal(edit.judgeProjectInstance(edit.withSound(edit.withParameters(zero(), "zero", { glintGap: 1.5 }, getScene), "zero", "regenerate"), "zero", getScene).kind, "invalid");
});

test("D · values of the wrong kind or outside the declared range are invalid, each with its own sentence", () => {
  const cases = [
    [{ spinTurns: 9 }, /Spin amount must be between -1\.5 and 1\.5 turns\./],
    [{ spinTurns: "fast" }, /Spin amount must be a number\./],
    [{ spinTurns: Number.NaN }, /Spin amount must be a number\./],
    [{ bodyColor: "accent" }, /Can body color must be a color written as #RRGGBB\./],
    [{ bodyColor: "#12345" }, /#RRGGBB/],
    [{ labelArt: "https://example.com/a.png" }, /Label artwork must be an image inside the Workbench/],
    [{ labelArt: "../../secret.png" }, /Label artwork must be an image inside the Workbench/],
    [{ labelArt: "" }, /Label artwork must be an image inside the Workbench/],
    [{ noSuchSetting: 1 }, /This scene has no setting "noSuchSetting"\./],
  ];
  for (const [patch, sentence] of cases) {
    const base = zero();
    const candidate = { ...base, scenes: [{ ...base.scenes[0], parameters: patch }] }; // written as given: withParameters never stores a default, these are not defaults
    const j = edit.judgeProjectInstance(candidate, "zero", getScene);
    assert.equal(j.kind, "invalid", JSON.stringify(patch));
    assert.match(j.reasons.join(" "), sentence, JSON.stringify(patch));
  }
  const hook = { name: "t", fps: 30, width: 1080, height: 1920, tracks: [], scenes: [{ id: "puck", scene: "alds-hook-reveal", parameters: { headline: 12 } }] };
  assert.match(edit.judgeProjectInstance(hook, "puck", getScene).reasons.join(" "), /must be text\./);
});

test("an instance that is not there, or whose scene is not in the library, is invalid and says so", () => {
  assert.equal(edit.judgeProjectInstance(zero(), "nobody", getScene).kind, "invalid");
  const gone = { ...zero(), scenes: [{ id: "x", scene: "no-such-scene" }] };
  assert.match(edit.judgeProjectInstance(gone, "x", getScene).reasons.join(" "), /no-such-scene/);
});

test("picture-only is refused for a scene that has no way to make its sound again", () => {
  const p = proof("proof-e-hook-reveal");
  assert.equal(getScene(p.scenes[0].scene).soundGenerator, undefined, "this scene's sounds are ready-made files");
  const asked = { ...p, scenes: p.scenes.map((i) => ({ ...i, sound: "regenerate" })) };
  const j = edit.judgeProjectInstance(asked, asked.scenes[0].id, getScene);
  assert.equal(j.kind, "invalid");
  assert.equal(j.canMakeSound, false);
  assert.match(j.reasons.join(" "), /no way to make its sound again/);
});

// —— changing the source project ——

test("an edit makes a new project and leaves the old one, the other instances and the scene file exactly as they were", () => {
  const before = frozen(proof("proof-c-two-scenes"));
  const def = JSON.stringify(getScene("alds-can-spin"));
  const next = edit.withParameters(before, "yuzu", { bodyColor: "#101010", spinTurns: 0.5 }, getScene);
  assert.notEqual(next, before);
  assert.notEqual(next.scenes, before.scenes);
  assert.equal(next.scenes[0], before.scenes[0], "the first instance is the same object: nothing about it was touched");
  assert.equal(next.tracks, before.tracks, "so are the project's own tracks");
  assert.equal(next.scenes[1].parameters.bodyColor, "#101010");
  assert.equal(before.scenes[1].parameters.bodyColor, "#F5F1E4");
  assert.equal(JSON.stringify(getScene("alds-can-spin")), def, "the scene definition is read, never written");
  assert.deepEqual(Object.keys(next), Object.keys(before), "no key of the project is added, dropped or moved");
  assert.equal(next.note, before.note);
  // two instances of one scene keep separate values
  const r = resolved(next);
  assert.equal(r.instances[0].parameters.bodyColor, "#151613");
  assert.equal(r.instances[1].parameters.bodyColor, "#101010");
});

test("a value equal to the scene's default is not stored; resetting a setting removes it; an empty list of settings is not kept", () => {
  let p = edit.withParameters(zero(), "zero", { zoomPeak: 50, bodyColor: "#224466" }, getScene);
  assert.deepEqual(p.scenes[0].parameters, { zoomPeak: 50, bodyColor: "#224466" });
  p = edit.withParameters(p, "zero", { zoomPeak: 55 }, getScene);
  assert.deepEqual(p.scenes[0].parameters, { bodyColor: "#224466" }, "55 % is the default: no override is left behind");
  p = edit.withParameters(p, "zero", { bodyColor: "#151613" }, getScene);
  assert.equal(Object.hasOwn(p.scenes[0], "parameters"), false, "nothing overridden: no empty object in the saved file");
  p = edit.withParameters(p, "zero", { bodyColor: "#ABCDEF" }, getScene);
  p = edit.withParameters(p, "zero", { bodyColor: undefined }, getScene);
  assert.equal(Object.hasOwn(p.scenes[0], "parameters"), false, "undefined resets");
});

test("an edit that changes nothing gives back the very same project object", () => {
  const p = frozen(zero({ parameters: { zoomPeak: 50 } }));
  assert.equal(edit.withParameters(p, "zero", { zoomPeak: 50 }, getScene), p);
  assert.equal(edit.withParameters(p, "zero", {}, getScene), p);
  assert.equal(edit.withStart(p, "zero", 0), p);
  assert.equal(edit.withSound(p, "zero", "cues"), p);
  assert.equal(edit.withoutInstance(p, "nobody"), p);
  assert.equal(edit.withParameters(p, "nobody", { zoomPeak: 40 }, getScene), p);
  const plain = frozen(zero());
  assert.equal(edit.withoutParameters(plain, "zero"), plain);
  assert.equal(edit.withParameters(plain, "zero", { zoomPeak: 55 }, getScene), plain, "setting a default over a default");
});

test("reset all returns every setting to the scene's own, and keeps what is not a setting", () => {
  const before = frozen({
    ...proof("proof-e-hook-reveal"),
    tracks: [{ id: "own", name: "Mine", clips: [] }],
    scenes: [
      { id: "first", scene: "alds-can-spin", sceneVersion: 1, start: 30, parameters: { zoomPeak: 50, bodyColor: "#101010" }, sound: "regenerate", cues: { sparkle: { volume: 0.4 }, "water-bed": { omit: true } } },
      { id: "second", scene: "alds-can-spin", sceneVersion: 1, start: 400, parameters: { spinTurns: -1 } },
    ],
  });
  const next = edit.withoutParameters(before, "first");
  const { parameters: _dropped, ...kept } = before.scenes[0];
  assert.deepEqual(next.scenes[0], kept, "id, scene, version, start, the sound choice and the cue settings are untouched");
  assert.equal(next.scenes[1], before.scenes[1]);
  assert.equal(next.tracks, before.tracks);
  assert.equal(next.brand, before.brand);
  assert.equal(next.brandProfile, before.brandProfile);
});

// —— moving and removing ——

test("acceptance: in proof C the second instance moves from frame 120 to 150 as one unit", () => {
  const before = frozen(proof("proof-c-two-scenes"));
  const next = edit.withStart(before, "yuzu", 150);
  assert.equal(next.scenes[0], before.scenes[0], "the first instance is not touched");
  assert.deepEqual({ ...next.scenes[1], start: 120 }, before.scenes[1], "only the start of the second changed");
  const [a, b] = [resolved(before), resolved(next)];
  const impacts = (r) => r.instances.map((i) => i.events.impact.timelineFrame);
  assert.deepEqual(impacts(a), [59, 179]);
  assert.deepEqual(impacts(b), [59, 209]);
  const end = (r) => Math.max(...r.project.tracks.flatMap((t) => t.clips.map((c) => c.start + c.duration)));
  assert.equal(end(a), 240);
  assert.equal(end(b), 270);
  const sounds = (r) => soundClips(r).map((c) => ({ id: c.id, start: c.start, duration: c.duration, inOffset: c.inOffset, file: c.props.file }));
  assert.equal(sounds(b).length, 14);
  assert.deepEqual(sounds(b), sounds(a).map((c) => (c.id.startsWith("yuzu.") ? { ...c, start: c.start + 30 } : c)), "all fourteen sound clips keep their place inside their scene");
  assert.deepEqual(b.warnings, a.warnings, "a new place on the timeline is no reason for a sound warning");
  assert.deepEqual(b.instances.map((i) => i.cues.map((c) => c.sync)), a.instances.map((i) => i.cues.map((c) => c.sync)));
  assert.equal(edit.judgeProjectInstance(next, "yuzu", getScene).kind, edit.judgeProjectInstance(before, "yuzu", getScene).kind);
});

test("a start is a whole frame, 0 or later; a deliberate gap is kept and nothing else moves", () => {
  const p = frozen(proof("proof-c-two-scenes"));
  assert.equal(edit.withStart(p, "yuzu", -40).scenes[1].start, 0, "held at the start of the timeline");
  assert.equal(edit.withStart(p, "yuzu", 150.6).scenes[1].start, 151);
  assert.equal(edit.withStart(p, "yuzu", Number.NaN), p, "not a number: nothing changes");
  const gap = edit.withStart(p, "yuzu", 300);
  assert.equal(gap.scenes[0].start, 0);
  assert.equal(resolved(gap).instances[1].start, 300);
  const overlap = edit.withStart(p, "yuzu", 60);
  assert.equal(resolved(overlap).instances[1].start, 60, "an overlap is still something the engine resolves");
});

test("removing an instance removes that instance only; the last one leaves an ordinary project", () => {
  const p = frozen({ ...proof("proof-c-two-scenes"), tracks: [{ id: "own", name: "Mine", clips: [] }] });
  const one = edit.withoutInstance(p, "zero");
  assert.deepEqual(one.scenes, [p.scenes[1]]);
  assert.equal(one.scenes[0], p.scenes[1]);
  assert.equal(one.tracks, p.tracks);
  const none = edit.withoutInstance(one, "yuzu");
  assert.equal(Object.hasOwn(none, "scenes"), false, "no empty list is left in the file");
  assert.equal(none.tracks, p.tracks);
  assert.equal(resolveProjectScenes(none, getScene).ok, true);
  assert.ok(getScene("alds-can-spin"), "the scene itself is still in the library");
});

// —— timeline rows and snapping ——

test("rows are given by time, not by the order of the file: two instances that do not overlap share a row either way round", () => {
  const span = (start, end) => ({ start, end });
  assert.deepEqual(edit.assignLanes([span(0, 120), span(120, 240)]), [0, 0], "consecutive");
  assert.deepEqual(edit.assignLanes([span(120, 240), span(0, 120)]), [0, 0], "the same two, written in reverse (the reported fault put them on two rows)");
  assert.deepEqual(edit.assignLanes([span(300, 420), span(0, 120)]), [0, 0], "with a gap");
  assert.deepEqual(edit.assignLanes([span(0, 120), span(60, 180)]), [0, 1], "an overlap takes a second row");
  assert.deepEqual(edit.assignLanes([span(60, 180), span(0, 120)]), [1, 0], "the earlier one keeps the first row");
  assert.deepEqual(edit.assignLanes([span(0, 120), span(60, 180), span(120, 240), span(170, 200)]), [0, 1, 0, 2]);
  assert.deepEqual(edit.assignLanes([span(0, 120), span(0, 120)]), [0, 1], "two at the same frame: file order decides, so it is stable");
  assert.deepEqual(edit.assignLanes([]), []);
});

test("a dragged block snaps by its start or its end to the nearest boundary within reach, and never before frame 0", () => {
  const edges = [0, 120, 240, 400];
  assert.deepEqual(edit.snapStart(123, 120, edges, 5), { start: 120, snappedTo: 120 });
  assert.deepEqual(edit.snapStart(277, 120, edges, 5), { start: 280, snappedTo: 400 }, "by its end");
  assert.deepEqual(edit.snapStart(150, 120, edges, 5), { start: 150, snappedTo: null }, "out of reach: exactly where it was put");
  assert.deepEqual(edit.snapStart(-30, 120, edges, 5), { start: 0, snappedTo: 0 });
  assert.deepEqual(edit.snapStart(3, 120, [], 5), { start: 3, snappedTo: null });
  assert.deepEqual(edit.snapStart(118, 120, [120, 117], 5), { start: 117, snappedTo: 117 }, "the nearest one wins, not the first in the list");
  assert.deepEqual(edit.snapStart(150.4, 120, edges, 0), { start: 150, snappedTo: null }, "always a whole frame");
});

test("a boundary that could only be reached by starting before frame 0 does not pull the block there", () => {
  // the block's end is 2 frames from the boundary at 100, but ending there would mean starting on frame -20
  assert.deepEqual(edit.snapStart(-18, 120, [100], 5), { start: 0, snappedTo: 0 });
  assert.deepEqual(edit.snapStart(2, 120, [124], 5), { start: 4, snappedTo: 124 }, "the same pull is taken when it lands on frame 0 or later");
});

test("the boundaries a block snaps to: frame 0, the playhead, other instances and the project's own clips, never itself", () => {
  const project = { ...proof("proof-c-two-scenes"), tracks: [{ id: "own", name: "Mine", clips: [{ id: "c", cardId: "x", start: 300, duration: 45 }] }] };
  const r = resolved(project);
  assert.deepEqual(edit.snapEdges(project, r.instances, "yuzu", 77), [0, 77, 120, 300, 345]);
  assert.deepEqual(edit.snapEdges(project, r.instances, "zero", 0), [0, 120, 240, 300, 345]);
});

// ———————————————————————————————————————— the editor ————————————————————————————————————————
//
// From here the tests load the editor's own TypeScript (the store, alds/scenes.ts) the way a browser tab does:
// with what is saved in the browser and nothing else.

const STORE_KEY = "shotcraft-workbench-project-v1";
const openEditor = ({ saved, storage } = {}) => {
  storage ??= memoryStorage(saved === undefined ? {} : { [STORE_KEY]: JSON.stringify(saved) });
  const listeners = {};
  const window = { location: { search: "", pathname: "/" }, addEventListener: (name, fn) => (listeners[name] = fn), history: { replaceState() {} }, confirm: () => true };
  const load = makeLoader({ globals: { window, document: { addEventListener() {}, visibilityState: "visible" }, localStorage: storage } });
  const store = load(path.join(wb, "src/store.ts"));
  const scenes = load(path.join(wb, "src/alds/scenes.ts"));
  return {
    load,
    store,
    scenes,
    storage,
    get state() {
      return store.useStore.getState();
    },
    /** what the preview, the timeline and the inspector show */
    shown: () => store.shownProject(store.useStore.getState()),
    view: () => scenes.sceneView(store.shownProject(store.useStore.getState())),
    /** what closing the tab does: the pending save is written at once */
    close: () => listeners.beforeunload(),
    saved: () => JSON.parse(storage.getItem(STORE_KEY)),
    /** a new tab over the same browser storage */
    reopen: () => openEditor({ storage }),
  };
};
const history = (e) => ({ project: e.state.project, past: e.state.past, future: e.state.future });
const assertNoStep = (e, before, what) => {
  assert.equal(e.state.project, before.project, `${what}: the project is the same object`);
  assert.equal(e.state.past, before.past, `${what}: no undo step`);
  assert.equal(e.state.future, before.future, `${what}: redo untouched`);
};
const mixed = () => ({
  ...proof("mixed-scene-and-clips"),
});
const clipsOf = (project) => project.tracks.flatMap((t) => t.clips);

test("a slider drag is shown step by step, is not the project and is not saved until it ends; then it is one undo step", () => {
  const e = openEditor({ saved: proof("proof-a-zero-scene") });
  const before = history(e);
  for (const zoomPeak of [54, 53, 52, 51, 50]) {
    assert.equal(e.state.previewScene(edit.withParameters(e.state.project, "zero", { zoomPeak }, getScene)), true);
    assert.equal(e.shown().scenes[0].parameters.zoomPeak, zoomPeak, "the preview follows");
    assert.equal(e.view().instances[0].parameters.zoomPeak, zoomPeak);
    assertNoStep(e, before, `at ${zoomPeak} %`);
  }
  e.close();
  assert.deepEqual(e.saved(), proof("proof-a-zero-scene"), "closing the tab in mid-drag saves the project, not the drag");

  assert.equal(e.state.commitScene(), true);
  assert.equal(e.state.sceneDraft, null);
  assert.deepEqual(e.state.project.scenes[0].parameters, { zoomPeak: 50 });
  assert.equal(e.state.past.length, before.past.length + 1, "five positions of one drag: one step");
  assert.equal(e.view().instances[0].events.impact.frame, 53);
  e.close();
  assert.deepEqual(e.saved().scenes[0].parameters, { zoomPeak: 50 });
  e.state.undo();
  assert.deepEqual(e.state.project, proof("proof-a-zero-scene"));
  e.state.redo();
  assert.deepEqual(e.state.project.scenes[0].parameters, { zoomPeak: 50 });
});

test("a control that ends where it began makes no undo step, however it got there", () => {
  const e = openEditor({ saved: zero({ parameters: { zoomPeak: 50 } }) });
  const before = history(e);
  e.state.previewScene(edit.withParameters(e.state.project, "zero", { zoomPeak: 44 }, getScene));
  e.state.previewScene(edit.withParameters(e.state.project, "zero", { zoomPeak: 50 }, getScene));
  assert.equal(e.state.sceneDraft, null, "back at the value it has: nothing is being tried");
  assert.equal(e.state.commitScene(), false);
  assertNoStep(e, before, "drag out and back");
  // a different object that says the same thing is still no change
  const roundabout = edit.withParameters(edit.withParameters(e.state.project, "zero", { bodyColor: "#101010" }, getScene), "zero", { bodyColor: undefined }, getScene);
  assert.notEqual(roundabout, e.state.project);
  assert.equal(e.state.commitScene(roundabout), false);
  assertNoStep(e, before, "set and reset");
  assert.equal(e.state.commitScene(), false, "nothing tried, nothing to commit");
  assertNoStep(e, before, "an empty commit");
});

test("the store refuses a scene edit that would leave a project the preview cannot draw", () => {
  const e = openEditor({ saved: proof("proof-c-two-scenes") });
  const before = history(e);
  const tooLate = edit.withParameters(e.state.project, "yuzu", { glintGap: 1.5 }, getScene);
  const needsSound = edit.withParameters(e.state.project, "yuzu", { spinDuration: 2.5 }, getScene);
  for (const [what, candidate] of Object.entries({ "a moment outside the scene": tooLate, "a timing the shipped sound cannot follow": needsSound })) {
    assert.equal(e.state.previewScene(candidate), false, what);
    assert.equal(e.state.sceneDraft, null, what);
    assert.equal(e.state.commitScene(candidate), false, what);
    assertNoStep(e, before, what);
    assert.equal(e.view().ok, true, `${what}: the preview still has its project`);
  }
  // in mid-drag, a refused position leaves the last good one on screen
  const good = edit.withParameters(e.state.project, "yuzu", { glintGap: 0.28 }, getScene);
  e.state.previewScene(good);
  assert.equal(e.state.previewScene(tooLate), false);
  assert.equal(e.state.sceneDraft, good);
  e.state.cancelScenePreview();
  assert.equal(e.state.sceneDraft, null);
  assertNoStep(e, before, "cancelled");
  e.close();
  assert.deepEqual(e.saved(), proof("proof-c-two-scenes"));
});

test("a retiming with its picture-only choice is one step, and one Undo takes both back", () => {
  const e = openEditor({ saved: proof("proof-a-zero-scene") });
  const candidate = edit.withSound(edit.withParameters(e.state.project, "zero", { spinDuration: 2.5 }, getScene), "zero", "regenerate");
  assert.equal(e.state.commitScene(candidate), true);
  assert.equal(e.state.past.length, 1);
  assert.equal(e.scenes.needsSoundRender(e.view()), true, "the editor knows this project is a picture without its sound");
  assert.equal(e.view().sound.find((s) => s.instance === "zero").source, "to-be-made");
  e.state.undo();
  assert.deepEqual(e.state.project, proof("proof-a-zero-scene"));
  assert.equal(e.scenes.needsSoundRender(e.view()), false);
});

test("an edit somewhere else while a scene edit is being tried drops what was tried; it can never be committed over the other edit", () => {
  const e = openEditor({ saved: mixed() });
  const clip = clipsOf(e.state.project)[0];
  e.state.previewScene(edit.withParameters(e.state.project, "puck", { headline: "Half typed" }, getScene));
  e.state.commit();
  e.state.updateClipProps(clip.id, { headline: "An ordinary edit" });
  assert.equal(e.state.sceneDraft, null);
  assert.equal(e.state.commitScene(), false);
  assert.equal(clipsOf(e.state.project)[0].props.headline, "An ordinary edit");
  assert.equal(e.state.project.scenes[0].parameters, undefined);
});

test("undo and redo keep the scene selected while it exists, and drop whatever was being tried", () => {
  const e = openEditor({ saved: proof("proof-c-two-scenes") });
  e.state.selectScene("yuzu");
  e.state.commitScene(edit.withParameters(e.state.project, "yuzu", { splashIntensity: 0.5 }, getScene));
  e.state.previewScene(edit.withStart(e.state.project, "yuzu", 200));
  e.state.undo();
  assert.equal(e.state.sceneDraft, null);
  assert.equal(e.state.selectedSceneId, "yuzu", "still looking at the scene whose setting went back");
  assert.deepEqual(e.state.project, proof("proof-c-two-scenes"));
  e.state.redo();
  assert.equal(e.state.selectedSceneId, "yuzu");
  assert.equal(e.state.project.scenes[1].parameters.splashIntensity, 0.5);
});

test("Remove scene takes out the selected instance only, in one step that Undo and Redo reverse", () => {
  const start = { ...proof("proof-c-two-scenes"), tracks: mixed().tracks };
  const e = openEditor({ saved: start });
  e.state.selectScene("yuzu");
  const tracks = e.state.project.tracks;
  e.state.removeScene("yuzu");
  assert.deepEqual(e.state.project.scenes, [start.scenes[0]]);
  assert.equal(e.state.project.tracks, tracks, "the project's own tracks are the same objects");
  assert.equal(e.state.selectedSceneId, null, "nothing is left selected that is not there");
  assert.equal(e.state.past.length, 1);
  assert.equal(e.view().ok, true);
  assert.deepEqual(e.view().instances.map((i) => i.id), ["zero"]);
  assert.ok(e.scenes.sceneDefinition("alds-can-spin"), "the scene is still in the library");

  e.state.undo();
  assert.deepEqual(e.state.project, start);
  e.state.redo();
  assert.deepEqual(e.state.project.scenes.map((i) => i.id), ["zero"]);

  // the last one
  e.state.removeScene("zero");
  assert.equal(Object.hasOwn(e.state.project, "scenes"), false);
  assert.equal(e.view().ok, true);
  assert.equal(e.view().hasScenes, false);
  assert.deepEqual(e.state.project.tracks, start.tracks);
  e.close();
  assert.equal(Object.hasOwn(e.saved(), "scenes"), false);
  e.state.undo();
  assert.deepEqual(e.state.project.scenes.map((i) => i.id), ["zero"]);

  const before = history(e);
  e.state.removeScene("nobody");
  assertNoStep(e, before, "an id that is not an instance");
});

test("acceptance, in the editor: the second instance dragged from 120 to 150 is one step; the film is 270 frames", () => {
  const e = openEditor({ saved: proof("proof-c-two-scenes") });
  const types = e.load(path.join(wb, "src/types.ts"));
  assert.equal(types.projectEndFrame(e.view().project), 240);
  const warnings = e.view().warnings;
  for (const start of [128, 137, 149, 150]) e.state.previewScene(edit.withStart(e.state.project, "yuzu", start));
  assert.equal(types.projectEndFrame(e.view().project), 270, "the length follows while the block is still being dragged");
  assert.equal(e.state.project.scenes[1].start, 120, "and the project is still as it was");
  assert.equal(e.state.commitScene(), true);
  assert.equal(e.state.past.length, 1);
  assert.deepEqual(e.state.project.scenes.map((i) => i.start), [0, 150]);
  assert.deepEqual(e.view().instances.map((i) => i.events.impact.timelineFrame), [59, 209]);
  assert.equal(types.projectEndFrame(e.view().project), 270);
  assert.equal(types.projectDuration(e.view().project), 300, "the editor's timeline: the content and one second after it");
  assert.equal(clipsOf(e.view().project).filter((c) => c.cardId === "audio-clip").length, 14);
  assert.deepEqual(e.view().warnings, warnings, "no new warning");
  assert.deepEqual(e.state.project.tracks, [], "none of the resolved clips was written into the project");
});

test("timeline blocks: two instances that do not overlap share a row whichever way round the file lists them; drawing order is the file's", () => {
  const file = proof("proof-c-two-scenes");
  const reversed = { ...file, scenes: [file.scenes[1], file.scenes[0]] };
  const e = openEditor({ saved: reversed });
  const blocks = e.scenes.sceneBlocks(e.view());
  assert.deepEqual(blocks.map((b) => [b.id, b.start, b.lane]), [["yuzu", 120, 0], ["zero", 0, 0]], "one row (the reported fault gave two)");
  assert.deepEqual(e.view().instances.map((i) => i.id), ["yuzu", "zero"], "the order of drawing is still the order of the file");
  const order = (project) => e.scenes.sceneView(project).project.tracks.flatMap((t) => t.clips.map((c) => c.id.split(".")[0])).filter((id, i, all) => all.indexOf(id) === i);
  assert.deepEqual(order(reversed), ["yuzu", "zero"]);
  const over = e.scenes.sceneBlocks(e.scenes.sceneView(edit.withStart(reversed, "yuzu", 60)));
  assert.deepEqual(over.map((b) => [b.id, b.lane]), [["yuzu", 1], ["zero", 0]], "an overlap: the later one takes the second row");
  const gap = e.scenes.sceneBlocks(e.scenes.sceneView(edit.withStart(file, "yuzu", 400)));
  assert.deepEqual(gap.map((b) => b.lane), [0, 0]);
});

test("three rounds of edit, save and reopen: what is saved is the source, overrides do not pile up, repeat or go missing", () => {
  const start = { ...proof("proof-c-two-scenes"), tracks: mixed().tracks, scenes: [{ ...proof("proof-c-two-scenes").scenes[0], cues: { sparkle: { volume: 0.5 } } }, proof("proof-c-two-scenes").scenes[1]] };
  let e = openEditor({ saved: start });
  const rounds = [
    (p) => edit.withParameters(p, "yuzu", { bodyColor: "#112233", zoomPeak: 50, splashIntensity: 1 }, getScene), // splash 1 is the default: its override goes
    (p) => edit.withStart(edit.withParameters(p, "yuzu", { zoomPeak: 55, labelArt: "alds/demo/label-wrap/alds-zero-can.svg" }, getScene), "yuzu", 150), // both back to defaults
    (p) => edit.withParameters(edit.withParameters(p, "yuzu", { bodyColor: "#445566" }, getScene), "zero", { accentColor: "#FF8800" }, getScene),
  ];
  let expected = start;
  for (const [n, change] of rounds.entries()) {
    expected = change(expected);
    assert.equal(e.state.commitScene(change(e.state.project)), true, `round ${n + 1}`);
    e.close();
    const text = e.storage.getItem(STORE_KEY);
    assert.deepEqual(JSON.parse(text), expected, `round ${n + 1}: saved`);
    assert.doesNotMatch(text, /"cardId":"audio-clip"|"sceneInstance"|zero\.sfx|yuzu\.sfx/, "no resolved layer in what is saved");
    e = e.reopen();
    assert.deepEqual(e.state.project, expected, `round ${n + 1}: reopened`);
    assert.equal(e.state.past.length, 0, "a reopened project starts without history");
    assert.equal(e.view().ok, true);
  }
  const [first, second] = e.state.project.scenes;
  assert.deepEqual(first, { id: "zero", scene: "alds-can-spin", sceneVersion: 1, start: 0, cues: { sparkle: { volume: 0.5 } }, parameters: { accentColor: "#FF8800" } });
  assert.deepEqual(Object.keys(second), ["id", "scene", "sceneVersion", "start", "parameters"]);
  assert.equal(second.start, 150);
  assert.deepEqual(second.parameters, { bodyColor: "#445566", lidColor: "#C9CED3", accentColor: "#FFC233", backgroundColor: "#06292E", backgroundGlow: "#1F8A8C", highlightColor: "#FBF6E9", spinTurns: -1 });
  assert.deepEqual(e.state.project.tracks, start.tracks, "the project's own clips went through three saves untouched");
  assert.equal(e.view().instances[0].cues.find((c) => c.id === "sparkle").volume, 0.5, "the cue setting still applies");
});

test("an exported project file opens again as the same source, with every customization", async () => {
  const e = openEditor({ saved: proof("proof-c-two-scenes") });
  e.state.commitScene(edit.withStart(edit.withParameters(e.state.project, "yuzu", { bodyColor: "#112233", zoomPeak: 50 }, getScene), "yuzu", 150));
  const exported = JSON.stringify(e.state.project, null, 2); // what Export JSON writes (App.tsx)
  const other = openEditor({ saved: proof("proof-a-zero-scene") });
  const files = async (url) => {
    const file = path.join(repo, "alds/public", decodeURIComponent(url.slice("/alds/".length)));
    const found = url.startsWith("/alds/") && fs.existsSync(file);
    const bytes = found ? fs.readFileSync(file) : Buffer.alloc(0);
    return { ok: found, headers: { get: () => (found ? "application/octet-stream" : "text/plain") }, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  };
  const result = await other.load(path.join(wb, "src/alds/open-project.ts")).openProjectText(exported, files);
  assert.deepEqual(result, { opened: true, messages: [] });
  assert.deepEqual(other.state.project, e.state.project);
});

test("unsupported instance settings, unknown parameters and scenes inside scenes are still refused when a file is opened", async () => {
  const cases = {
    "an instance key the engine does not know": [{ ...zero().scenes[0], trim: 10 }, /trim/],
    "a parameter the scene does not have": [{ ...zero().scenes[0], parameters: { wobble: 3 } }, /wobble/],
    "a scene inside a scene": [{ ...zero().scenes[0], scenes: [{ id: "inner", scene: "alds-can-spin" }] }, /scenes/],
  };
  for (const [what, [instance, says]] of Object.entries(cases)) {
    const e = openEditor({ saved: proof("proof-a-zero-scene") });
    const before = history(e);
    const result = await e.load(path.join(wb, "src/alds/open-project.ts")).openProjectText(JSON.stringify({ ...zero(), scenes: [instance] }), async () => ({ ok: true, headers: { get: () => "image/svg+xml" }, arrayBuffer: async () => new ArrayBuffer(0) }));
    assert.equal(result.opened, false, what);
    assert.match(result.messages.join(" "), says, what);
    assertNoStep(e, before, what);
  }
});

test("ordinary clips are edited, removed and undone exactly as before, next to a scene", () => {
  const e = openEditor({ saved: mixed() });
  const [first, second] = clipsOf(e.state.project);
  e.state.select(first.id);
  assert.equal(e.state.selectedClipId, first.id);
  assert.equal(e.state.selectedSceneId, null);
  e.state.commit();
  e.state.updateClip(first.id, { start: first.start + 15 });
  assert.equal(clipsOf(e.state.project)[0].start, first.start + 15);
  e.state.removeClip(second.id);
  assert.deepEqual(clipsOf(e.state.project).map((c) => c.id), [first.id]);
  assert.deepEqual(e.state.project.scenes, mixed().scenes, "the scene reference is untouched by clip edits");
  e.state.undo();
  e.state.undo();
  assert.deepEqual(e.state.project, mixed());
  // a layer of the scene is still not a clip: selecting it selects the scene, and clip actions do nothing to it
  const layer = clipsOf(e.view().project).find((c) => c.id.startsWith("puck."));
  e.state.select(layer.id);
  assert.equal(e.state.selectedSceneId, "puck");
  const before = history(e);
  e.state.removeClip(layer.id);
  e.state.splitClip(layer.id, 30);
  e.state.duplicateClip(layer.id);
  assertNoStep(e, before, "clip actions on a scene's layer");
});

// —— what the inspector asks ——

test("the inspector's controls come from the scene file: every setting once, in the file's groups, nothing written by hand", () => {
  const e = openEditor({ saved: proof("proof-a-zero-scene") });
  for (const id of e.scenes.sceneIds()) {
    const def = getScene(id);
    const groups = e.scenes.sceneControls(id);
    assert.deepEqual(groups.map((g) => g.name), def.groups, id);
    assert.deepEqual(groups.flatMap((g) => g.parameters.map((p) => p.id)).sort(), def.parameters.map((p) => p.id).sort(), `${id}: every setting, once`);
    for (const g of groups)
      for (const p of g.parameters) {
        assert.equal(p, e.scenes.sceneDefinition(id).parameters.find((x) => x.id === p.id), "the very entry of the scene the Workbench carries");
        assert.deepEqual(p, def.parameters.find((x) => x.id === p.id), "which is the entry of the file on disk");
      }
  }
  assert.deepEqual(e.scenes.sceneControls("no-such-scene"), []);
  const source = fs.readFileSync(path.join(wb, "src/alds/SceneInspector.tsx"), "utf8");
  for (const def of e.scenes.sceneIds().map(getScene)) for (const p of def.parameters) assert.doesNotMatch(source, new RegExp(`["'\`]${p.id}["'\`]`), `SceneInspector.tsx does not name the setting "${p.id}"`);
});

test("trying a value answers with the project it would make and whether it can be used; the project is not touched", () => {
  const e = openEditor({ saved: proof("proof-c-two-scenes") });
  const project = e.state.project;
  const fine = e.scenes.tryParameters(project, "yuzu", { zoomPeak: 50 });
  assert.equal(fine.usable, true);
  assert.equal(fine.judgement.kind, "approximate");
  assert.equal(fine.next.scenes[1].parameters.zoomPeak, 50);
  const sound = e.scenes.tryParameters(project, "yuzu", { spinDuration: 2.5 });
  assert.deepEqual([sound.usable, sound.judgement.kind, sound.judgement.canMakeSound], [false, "needs-sound", true]);
  const never = e.scenes.tryParameters(project, "yuzu", { glintGap: 1.5 });
  assert.deepEqual([never.usable, never.judgement.kind], [false, "invalid"]);
  assert.equal(e.state.project, project);
  assert.deepEqual(project, proof("proof-c-two-scenes"));
  // with the sound to be made again, a retiming of the picture is usable
  const picture = e.scenes.tryParameters(edit.withSound(project, "yuzu", "regenerate"), "yuzu", { spinDuration: 2.5 });
  assert.deepEqual([picture.usable, picture.judgement.kind], [true, "picture-only"]);
});

test("a tried value says whether it changes what there is to say about the scene; a setting that is not the cause stays quiet", () => {
  const e = openEditor({ saved: proof("proof-c-two-scenes") });
  const project = e.state.project;
  assert.equal(e.scenes.tryParameters(project, "yuzu", { zoomPeak: 50 }).news, true, "the sound becomes approximate with this change");
  assert.equal(e.scenes.tryParameters(project, "yuzu", { splashIntensity: 1.2 }).news, false, "nothing to say before, nothing after");
  const retimed = e.scenes.tryParameters(project, "yuzu", { zoomPeak: 50 }).next;
  // found in the browser: the warning appeared under whichever control was touched next, as if that control were the cause
  assert.equal(e.scenes.tryParameters(retimed, "yuzu", { splashIntensity: 1.2 }).news, false, "already approximate, for the same reasons");
  assert.equal(e.scenes.tryParameters(retimed, "yuzu", { zoomPeak: 55 }).news, true, "back to the timing the sound was made for");
  assert.equal(e.scenes.tryParameters(retimed, "yuzu", { glintGap: 1.5 }).news, true, "a refusal is always said");
  assert.equal(e.scenes.tryParameters(retimed, "yuzu", { spinDuration: 2.5 }).news, true);
});

test("the usable values of a slider are worked out once per set of settings: not again for a move, not again for the other instance", () => {
  const e = openEditor({ saved: proof("proof-c-two-scenes") });
  const p = e.state.project;
  const first = e.scenes.compatibility(p, "yuzu", "zoomPeak");
  assert.equal(first.values.length, 81);
  assert.equal(e.scenes.compatibility(edit.withStart(p, "yuzu", 300), "yuzu", "zoomPeak"), first, "moved on the timeline: the same answer object");
  assert.equal(e.scenes.compatibility(edit.withParameters(p, "zero", { glintDelay: 0.5 }, getScene), "yuzu", "zoomPeak"), first, "the other instance changed");
  assert.equal(e.scenes.compatibility(edit.withParameters(p, "yuzu", { zoomPeak: 40 }, getScene), "yuzu", "zoomPeak"), first, "its own value does not change which values are usable");
  const other = e.scenes.compatibility(edit.withParameters(p, "yuzu", { glintDelay: 0.5 }, getScene), "yuzu", "zoomPeak");
  assert.notEqual(other, first, "another setting of the same instance changed");
  assert.ok(other.kinds.filter((k) => k !== "invalid").length > first.kinds.filter((k) => k !== "invalid").length);
});

// —— artwork ——

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => ((resolve = yes), (reject = no)));
  return { promise, resolve, reject };
};
const YUZU_ART = "alds/demo/label-wrap/sparkling-yuzu-can.svg";
const ZERO_ART = "alds/demo/label-wrap/alds-zero-can.svg";
const artworkOf = (e, id) => e.view().instances.find((i) => i.id === id).parameters.labelArt;
const openArtwork = (saved = proof("proof-c-two-scenes")) => {
  const e = openEditor({ saved });
  const art = e.load(path.join(wb, "src/alds/scene-artwork.ts"));
  const fine = { upload: async (file) => `uploads/${file.name}`, check: async () => null };
  return { e, art, fine };
};

test("artwork picked from the list is checked first, then becomes that instance's artwork in one undo step", async () => {
  const { e, art, fine } = openArtwork();
  const checked = [];
  const result = await art.replaceArtwork("zero", "labelArt", YUZU_ART, { ...fine, check: async (file) => (checked.push([file, artworkOf(e, "zero")]), null) });
  assert.deepEqual(result, { applied: true, path: YUZU_ART });
  assert.deepEqual(checked, [[YUZU_ART, ZERO_ART]], "the file was looked at while the project still had the old artwork");
  assert.equal(e.state.past.length, 1);
  assert.deepEqual(e.state.project.scenes[0].parameters, { labelArt: YUZU_ART });
  assert.equal(e.state.project.scenes[1], proof("proof-c-two-scenes").scenes[1] && e.state.past[0].scenes[1], "the other instance is the same object as before");
  assert.equal(getScene("alds-can-spin").parameters.find((p) => p.id === "labelArt").default, ZERO_ART, "the scene's own artwork is what it was");
  // the artwork it already has: nothing to do
  assert.deepEqual(await art.replaceArtwork("zero", "labelArt", YUZU_ART, fine), { applied: true, path: YUZU_ART });
  assert.equal(e.state.past.length, 1, "no second step for the same picture");
  // back to the original: the override is gone, not a copy of the default
  await art.replaceArtwork("zero", "labelArt", ZERO_ART, fine);
  assert.equal(Object.hasOwn(e.state.project.scenes[0], "parameters"), false);
  e.close();
  assert.equal(e.reopen().state.project.scenes[0].parameters, undefined);
});

test("artwork that is missing or cannot be shown changes nothing; the previous artwork stays and the reason is given", async () => {
  const { e, art, fine } = openArtwork();
  const before = history(e);
  const result = await art.replaceArtwork("yuzu", "labelArt", "uploads/gone.png", { ...fine, check: async () => "This picture could not be found." });
  assert.deepEqual(result, { applied: false, superseded: false, reason: "This picture could not be found." });
  assertNoStep(e, before, "missing artwork");
  assert.equal(artworkOf(e, "yuzu"), YUZU_ART);
  // a path the scene engine would refuse never reaches the project either
  const outside = await art.replaceArtwork("yuzu", "labelArt", "https://example.com/label.png", fine);
  assert.equal(outside.applied, false);
  assert.match(outside.reason, /must be an image inside the Workbench/);
  assertNoStep(e, before, "a picture from another site");
});

test("an upload that fails changes nothing and says why in words", async () => {
  const { e, art, fine } = openArtwork();
  const before = history(e);
  const result = await art.replaceArtwork("yuzu", "labelArt", { name: "huge.png" }, { ...fine, upload: async () => Promise.reject(new Error("file larger than 25 MB")) });
  assert.deepEqual(result, { applied: false, superseded: false, reason: "“huge.png” could not be uploaded: file larger than 25 MB. The artwork was not changed." });
  assertNoStep(e, before, "failed upload");
});

test("stale upload: a slow upload that finishes after a newer choice for the same artwork is dropped", async () => {
  const { e, art, fine } = openArtwork();
  const slow = deferred();
  const first = art.replaceArtwork("zero", "labelArt", { name: "slow.png" }, { ...fine, upload: () => slow.promise });
  const second = await art.replaceArtwork("zero", "labelArt", YUZU_ART, fine);
  assert.equal(second.applied, true);
  slow.resolve("uploads/slow.png");
  assert.deepEqual(await first, { applied: false, superseded: true, reason: "A newer choice replaced this one." });
  assert.equal(artworkOf(e, "zero"), YUZU_ART, "the later choice is the one that holds");
  assert.equal(e.state.past.length, 1);
});

test("stale upload: an upload finishing after another scene was selected changes the scene it was started for, never the selected one", async () => {
  const { e, art, fine } = openArtwork();
  e.state.selectScene("zero");
  const slow = deferred();
  const pending = art.replaceArtwork("zero", "labelArt", { name: "mine.png" }, { ...fine, upload: () => slow.promise });
  e.state.selectScene("yuzu");
  slow.resolve("uploads/mine.png");
  assert.deepEqual(await pending, { applied: true, path: "uploads/mine.png" });
  assert.equal(e.state.project.scenes[0].parameters.labelArt, "uploads/mine.png");
  assert.equal(e.state.project.scenes[1].parameters.labelArt, YUZU_ART, "the instance that happens to be selected now is untouched");
  assert.equal(e.state.selectedSceneId, "yuzu");
});

test("stale upload: an upload finishing after its scene was removed changes nothing", async () => {
  const { e, art, fine } = openArtwork();
  const slow = deferred();
  const pending = art.replaceArtwork("yuzu", "labelArt", { name: "late.png" }, { ...fine, upload: () => slow.promise });
  e.state.removeScene("yuzu");
  const before = history(e);
  slow.resolve("uploads/late.png");
  assert.deepEqual(await pending, { applied: false, superseded: true, reason: "The scene is no longer in the project." });
  assertNoStep(e, before, "after the removal");
});

test("stale upload: a scene removed while its new picture is still being looked at is not reported as changed", async () => {
  const { e, art, fine } = openArtwork();
  const looking = deferred();
  const pending = art.replaceArtwork("yuzu", "labelArt", "alds/demo/label-wrap/cold-brew-tin.svg", { ...fine, check: () => looking.promise });
  e.state.removeScene("yuzu");
  const before = history(e);
  looking.resolve(null);
  assert.deepEqual(await pending, { applied: false, superseded: true, reason: "The scene is no longer in the project." });
  assertNoStep(e, before, "after the removal");
});

test("the check of a picture: there, not a web page in its place, and readable as an image", async () => {
  const { art } = openArtwork();
  const served = (ok, type) => async () => ({ ok, headers: { get: () => type }, arrayBuffer: async () => new ArrayBuffer(8) });
  const asked = [];
  const good = { fetchFile: async (url) => (asked.push(url), served(true, "image/png")()), decode: async () => true };
  assert.equal(await art.checkPicture("uploads/summer label.png", good), null);
  assert.deepEqual(asked, ["/uploads/summer%20label.png"]);
  assert.match(await art.checkPicture("uploads/a.png", { ...good, fetchFile: served(false, "text/plain") }), /could not be found/);
  assert.match(await art.checkPicture("uploads/a.png", { ...good, fetchFile: served(true, "text/html; charset=utf-8") }), /could not be found/, "a server that answers every address with the page");
  assert.match(await art.checkPicture("uploads/a.png", { ...good, fetchFile: async () => Promise.reject(new TypeError("Failed to fetch")) }), /could not be found/);
  assert.match(await art.checkPicture("uploads/a.png", { ...good, decode: async () => false }), /is not a picture this browser can show/);
});

// —— keys ——

test("Delete and Backspace remove the selected scene only when no field, list or button has the keyboard", () => {
  const keys = openEditor({ saved: proof("proof-a-zero-scene") }).load(path.join(wb, "src/alds/scene-keys.ts"));
  const el = (tagName, extra = {}) => ({ tagName, isContentEditable: false, ...extra });
  const state = { selectedSceneId: "zero" };
  for (const key of ["Delete", "Backspace"]) {
    assert.equal(keys.sceneKeyAction({ key, target: el("BODY") }, state), "remove-scene", `${key} on the page`);
    assert.equal(keys.sceneKeyAction({ key, target: el("DIV") }, state), "remove-scene", `${key} on the timeline`);
    for (const tag of ["INPUT", "TEXTAREA", "SELECT", "BUTTON"]) assert.equal(keys.sceneKeyAction({ key, target: el(tag) }, state), null, `${key} in a ${tag}`);
    assert.equal(keys.sceneKeyAction({ key, target: el("DIV", { isContentEditable: true }) }, state), null, `${key} in editable text`);
    assert.equal(keys.sceneKeyAction({ key, target: el("INPUT", { type: "range" }) }, state), null, `${key} on a slider`);
    assert.equal(keys.sceneKeyAction({ key, target: el("BODY") }, { selectedSceneId: null }), null, `${key} with no scene selected`);
    assert.equal(keys.sceneKeyAction({ key, target: null }, state), "remove-scene");
  }
  assert.equal(keys.sceneKeyAction({ key: "x", target: el("BODY") }, state), null);
});

test("Undo and Redo keys work from a slider or a color field, and are left to the field where text is being typed", () => {
  const keys = openEditor({ saved: proof("proof-a-zero-scene") }).load(path.join(wb, "src/alds/scene-keys.ts"));
  const el = (tagName, type) => ({ tagName, type, isContentEditable: false });
  assert.equal(keys.holdsText(el("INPUT", "range")), false);
  assert.equal(keys.holdsText(el("INPUT", "color")), false);
  assert.equal(keys.holdsText(el("INPUT", "checkbox")), false);
  assert.equal(keys.holdsText(el("BUTTON")), false);
  assert.equal(keys.holdsText(el("SELECT")), false);
  assert.equal(keys.holdsText(null), false);
  for (const type of ["text", "number", "search", "", undefined]) assert.equal(keys.holdsText(el("INPUT", type)), true, `input type ${type}`);
  assert.equal(keys.holdsText(el("TEXTAREA")), true);
  assert.equal(keys.holdsText({ tagName: "DIV", isContentEditable: true }), true);
});
