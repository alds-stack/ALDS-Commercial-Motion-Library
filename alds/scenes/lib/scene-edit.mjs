// ALDS Phase 3B.1B: changing a scene instance. Phase 3B.1C: adding one, duplicating one, naming one.
//
// An editor changes a setting of a scene instance, moves the instance on the timeline, removes it, and (3B.1C)
// adds a new one from the library, duplicates one and gives one a name. This module makes those changes to a
// source project (the references, never the resolved clips) and says what a change would do before it is made.
//
// Two rules hold it together:
//   1. Nothing here decides what a scene can do. A candidate is built and the scene engine is asked
//      (tryScene / resolveProjectScenes in scene-engine.mjs). A range written in a scene file is the range of a
//      control, not a promise: whether a value works depends on the instance's other values and on its sound.
//   2. A project is never changed in place. An edit returns a new project that shares every part it did not
//      touch; an edit that changes nothing returns the very object it was given. The editor's resolved view is
//      kept per project object, so a changed project can never be shown a stale view, and "nothing changed"
//      can be seen without comparing.
//
// Pure, like scene-engine.mjs: no file access, nothing executed, the same answer in Node and in a browser.
import { INSTANCE_NAME_MAX, tryScene, validateSceneDefinition } from "./scene-engine.mjs";

const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const plural = (n, one, many = `${one}s`) => (n === 1 ? one : many);

// ———————————————————————————————————————— a number parameter's declared values ————————————————————————————————————————

/** The most values of one parameter that are tried when its usable values are worked out. */
export const MAX_SAMPLES = 200;

/** The step between two declared values; a parameter without one is given a hundredth of its range. */
export const stepOf = (p) => (isNum(p.step) && p.step > 0 ? p.step : (p.max - p.min) / 100 || 1);
const decimals = (n) => {
  const text = String(n);
  if (text.includes("e-")) return Number(text.split("e-")[1]);
  return text.includes(".") ? text.split(".")[1].length : 0;
};
/** A value as the scene file would write it: no more decimal places than its minimum and step have. */
const tidy = (p, v) => {
  const places = Math.min(9, Math.max(decimals(stepOf(p)), decimals(p.min)));
  return Number(v.toFixed(places)) + 0;
};
/** How many values a number parameter declares: its minimum, then every step up to its maximum. */
export const declaredCount = (p) => Math.floor((p.max - p.min) / stepOf(p) + 1e-9) + 1;
/** The i-th declared value, counted from the minimum. */
export const declaredValue = (p, i) => tidy(p, Math.min(p.max, p.min + i * stepOf(p)));
/** The declared value nearest to `v`, inside the declared range. */
export const snapToStep = (p, v) => {
  if (!isNum(v)) return v;
  const i = Math.round((Math.min(p.max, Math.max(p.min, v)) - p.min) / stepOf(p) - 1e-9);
  return declaredValue(p, Math.max(0, Math.min(declaredCount(p) - 1, i)));
};

/** Up to `limit` declared values spread evenly over the range, with `include` among them; in ascending order. */
const sampleValues = (p, include, limit) => {
  const count = declaredCount(p);
  const picked = new Set();
  if (count <= limit) for (let i = 0; i < count; i++) picked.add(declaredValue(p, i));
  else {
    const room = Math.max(2, limit - include.length);
    for (let k = 0; k < room; k++) picked.add(declaredValue(p, Math.round((k * (count - 1)) / (room - 1))));
    for (const v of include) if (isNum(v) && v >= p.min && v <= p.max) picked.add(v);
  }
  return { values: [...picked].sort((a, b) => a - b), sampled: count > limit };
};

// ———————————————————————————————————————— changing the source project ————————————————————————————————————————

/** The instance with this id as the project wrote it, or undefined. */
export const sceneInstance = (project, id) => (Array.isArray(project?.scenes) ? project.scenes.find((i) => isObj(i) && i.id === id) : undefined);

/** The project with one instance replaced by what `change` returns; the same object when `change` returns the instance. */
const withInstance = (project, id, change) => {
  const instance = sceneInstance(project, id);
  if (!instance) return project;
  const next = change(instance);
  if (next === instance) return project;
  return { ...project, scenes: project.scenes.map((i) => (i === instance ? next : i)) };
};

/** A copy of `object` without `key`, keys in their order. */
const without = (object, key) => {
  const { [key]: _gone, ...rest } = object;
  return rest;
};

/**
 * The project with some settings of one instance changed. `patch` is setting id → value; `undefined` resets.
 * A value that is the scene's default is not stored: a saved instance holds what it changes and nothing else,
 * so a default that is later corrected in the scene reaches it, and a round trip cannot pile up copies.
 * A new setting is written after the ones already there; nothing else in the instance moves.
 */
export const withParameters = (project, id, patch, getScene) =>
  withInstance(project, id, (instance) => {
    const def = getScene(instance.scene);
    const defaults = new Map((isObj(def) && Array.isArray(def.parameters) ? def.parameters : []).map((p) => [p.id, p.default]));
    const next = { ...(isObj(instance.parameters) ? instance.parameters : {}) };
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined || (defaults.has(key) && defaults.get(key) !== undefined && same(defaults.get(key), value))) delete next[key];
      else next[key] = value;
    }
    if (same(next, instance.parameters ?? {})) return Object.keys(next).length || instance.parameters === undefined ? instance : without(instance, "parameters");
    return Object.keys(next).length ? { ...instance, parameters: next } : without(instance, "parameters");
  });

/** The project with every setting of one instance back at the scene's own. Its id, scene, version, start, sound choice and cue settings stay. */
export const withoutParameters = (project, id) => withInstance(project, id, (instance) => (instance.parameters === undefined ? instance : without(instance, "parameters")));

/** The project with one instance starting on another frame: a whole frame, 0 or later. Its layers and sounds follow when it is resolved. */
export const withStart = (project, id, start) =>
  withInstance(project, id, (instance) => {
    if (!isNum(start)) return instance;
    const frame = Math.max(0, Math.round(start));
    return frame === (instance.start ?? 0) ? instance : { ...instance, start: frame };
  });

/** The project with one instance on the scene's shipped sound ("cues", which is not written out) or asking for its sound to be made again ("regenerate"). */
export const withSound = (project, id, mode) =>
  withInstance(project, id, (instance) => {
    if (mode === "regenerate") return instance.sound === "regenerate" ? instance : { ...instance, sound: "regenerate" };
    return instance.sound === undefined ? instance : without(instance, "sound");
  });

/** The project without one instance. Without its last instance it is an ordinary project: no empty list is kept. */
export const withoutInstance = (project, id) => {
  const instance = sceneInstance(project, id);
  if (!instance) return project;
  const scenes = project.scenes.filter((i) => i !== instance);
  return scenes.length ? { ...project, scenes } : without(project, "scenes");
};

// ———————————————————————————————————————— adding, duplicating, naming (Phase 3B.1C) ————————————————————————————————————————

/** The longest name an instance can carry (the engine's limit). */
export const NAME_MAX = INSTANCE_NAME_MAX;

const ownIds = (project) => (Array.isArray(project?.tracks) ? project.tracks : []).flatMap((t) => [t?.id, ...(Array.isArray(t?.clips) ? t.clips : []).map((c) => c?.id)]).filter((id) => typeof id === "string");
/** `base`, then `base-2`, `base-3`…: the first that no instance has and that no clip or track of the project's own begins with. */
const freeId = (project, base) => {
  const taken = new Set((Array.isArray(project?.scenes) ? project.scenes : []).map((i) => i?.id));
  const own = ownIds(project);
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (!taken.has(id) && !own.some((x) => x === id || x.startsWith(`${id}.`))) return id;
  }
};
/**
 * An id for a new instance of a scene: the scene's id without its library prefix ("alds-can-spin" → "can-spin"),
 * numbered when that is taken. An id is given once and never changes: the name a person sees is `name`.
 */
export const newInstanceId = (project, sceneId) => {
  const base = String(sceneId ?? "")
    .replace(/^alds-/, "")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^[^A-Za-z0-9]+|[-_]+$/g, "");
  return freeId(project, base || "scene");
};

/**
 * The frame after the last frame of content: the latest end of the project's own clips and of its scene
 * instances. The second of room an editor adds after it for the preview is not content, and nothing is placed by it.
 * @param {object} project the source project
 * @param {{ end: number }[]} instances its instances as resolved (resolveProjectScenes(...).instances)
 */
export const contentEnd = (project, instances) => {
  let end = 0;
  for (const t of Array.isArray(project?.tracks) ? project.tracks : []) for (const c of Array.isArray(t?.clips) ? t.clips : []) if (isNum(c?.start) && isNum(c?.duration)) end = Math.max(end, c.start + c.duration);
  for (const i of instances) end = Math.max(end, i.end);
  return end;
};

const portrait = (w, h) => (w === 1080 && h === 1920 ? " (portrait 9:16)" : w === 1920 && h === 1080 ? " (landscape 16:9)" : w === h ? " (square)" : "");
/**
 * Whether a scene can be used in a project's frame, in words. A scene is used at the frame it was made for: it
 * is not stretched, cropped or re-timed. The engine refuses the same thing ("frame-mismatch"); this says it
 * before anything is tried.
 * @returns {{ ok: boolean, reasons: string[] }}
 */
export const sceneFit = (project, def) => {
  if (!isObj(def)) return { ok: false, reasons: ["This scene is not in this Workbench's scene library."] };
  const reasons = [];
  if (def.width !== project?.width || def.height !== project?.height)
    reasons.push(`This scene is made for ${def.width}×${def.height}${portrait(def.width, def.height)}. This project is ${project?.width}×${project?.height}${portrait(project?.width, project?.height)}. A scene is not stretched or cropped to another size.`);
  if (def.fps !== project?.fps) reasons.push(`This scene is made for ${def.fps} frames per second. This project runs at ${project?.fps} frames per second. A scene is not re-timed.`);
  return { ok: reasons.length === 0, reasons };
};

/**
 * The project with one more instance of a scene, at the scene's own settings: a reference (id, scene, the
 * version it is made with, start) and no copy of any setting. It is written last, so it is drawn under the
 * scenes already there where they share frames.
 * @returns {{ project: object, id: string }}
 */
export const withNewInstance = (project, def, start) => {
  const id = newInstanceId(project, def.id);
  const instance = { id, scene: def.id, sceneVersion: def.version, start: Math.max(0, Math.round(isNum(start) ? start : 0)) };
  return { project: { ...project, scenes: [...(Array.isArray(project.scenes) ? project.scenes : []), instance] }, id };
};

/** What an instance is called on screen: its own name, else its scene's name, else the id of a scene the library lacks. */
export const instanceLabel = (instance, def) => (typeof instance?.name === "string" && instance.name.trim() ? instance.name : isObj(def) && typeof def.name === "string" ? def.name : String(instance?.scene ?? ""));

/** A name as it is stored: one line, single spaces, no more than NAME_MAX characters. "" when nothing is left. */
const tidyName = (text) => text.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim();

/**
 * The project with one instance called `name`. An empty name removes it, and the scene's own name shows again.
 * Only the name changes: the id, the scene, its settings and its files are what they were.
 */
export const withName = (project, id, name) =>
  withInstance(project, id, (instance) => {
    if (typeof name !== "string") return instance;
    const next = tidyName(name);
    if (!next) return instance.name === undefined ? instance : without(instance, "name");
    if (next === instance.name) return instance;
    // written right after the scene and its version, where a person reading the file looks for it
    const { id: own, scene, sceneVersion, name: _old, ...rest } = instance;
    return { id: own, scene, ...(sceneVersion !== undefined ? { sceneVersion } : {}), name: next, ...rest };
  });

/** "X copy", then "X copy 2", "X copy 3"…: the first that no instance of the project is called. A copy of a copy is not "copy copy". */
const copyName = (project, label) => {
  const used = new Set((Array.isArray(project?.scenes) ? project.scenes : []).map((i) => i?.name));
  const base = label.replace(/ copy( \d+)?$/, "");
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? " copy" : ` copy ${n}`;
    const name = `${base.slice(0, NAME_MAX - suffix.length).trim()}${suffix}`;
    if (!used.has(name)) return name;
  }
};

/**
 * The project with a second instance that holds everything the instance `id` holds (scene, version, settings,
 * artwork, sound choice, cue settings) under an id and a name of its own. Nothing is shared: its settings are
 * its own objects. It starts right after its original when no other scene uses those frames, else at the end of
 * the commercial's content, so it never lies on another scene. It is listed right after its original.
 * @param {object[]} instances the project's instances as resolved (for their lengths)
 * @param {(id: string) => object | undefined} getScene the scene library (for the name an unnamed original shows)
 * @returns {{ project: object, id: string, name: string, start: number, placed: "after" | "end" } | null} null: no such instance
 */
export const withDuplicate = (project, id, instances, getScene) => {
  const original = sceneInstance(project, id);
  const span = instances.find((i) => i.id === id);
  if (!original || !span) return null;
  const length = span.end - span.start;
  const free = (from) => !instances.some((i) => i.start < from + length && i.end > from);
  const after = span.end;
  const placed = free(after) ? "after" : "end";
  const start = placed === "after" ? after : contentEnd(project, instances);
  let def;
  try {
    def = getScene?.(original.scene);
  } catch {
    def = undefined;
  }
  const name = copyName(project, instanceLabel(original, def));
  // every setting the original holds, as objects of its own; written in the order a new instance is written in
  const { id: _id, scene, sceneVersion, name: _name, start: _start, ...rest } = JSON.parse(JSON.stringify(original));
  const copy = { id: freeId(project, String(original.id).replace(/-\d+$/, "") || "scene"), scene, ...(sceneVersion !== undefined ? { sceneVersion } : {}), name, start, ...rest };
  const at = project.scenes.indexOf(original) + 1;
  return { project: { ...project, scenes: [...project.scenes.slice(0, at), copy, ...project.scenes.slice(at)] }, id: copy.id, name, start, placed };
};

/**
 * The other instances that share frames with the instance `id`, and which of the two is drawn on top there:
 * the one listed first in the project (the engine writes its tracks first, and tracks listed first are on top).
 * Both keep their sound. Instances that meet end to start share no frame.
 * @param {{ id: string, start: number, end: number }[]} instances in the project's order
 * @returns {{ id: string, from: number, to: number, frames: number, onTop: string }[]}
 */
export const overlapsOf = (instances, id) => {
  const at = instances.findIndex((i) => i.id === id);
  if (at < 0) return [];
  const mine = instances[at];
  const out = [];
  instances.forEach((other, n) => {
    if (n === at) return;
    const from = Math.max(mine.start, other.start);
    const to = Math.min(mine.end, other.end);
    if (to > from) out.push({ id: other.id, from, to, frames: to - from, onTop: n < at ? other.id : mine.id });
  });
  return out;
};

// ———————————————————————————————————————— what a change would do ————————————————————————————————————————

const checkedDefinitions = new WeakMap(); // definition → its problems
const definitionProblems = (def) => {
  if (!isObj(def)) return null;
  let problems = checkedDefinitions.get(def);
  if (!problems) checkedDefinitions.set(def, (problems = validateSceneDefinition(def)));
  return problems;
};

const fmt = (n) => String(Math.round(n * 1000) / 1000);
const eventWords = (def, name) => def.eventLabels?.[name] ?? `the moment "${name}"`;
const joined = (words) => (words.length <= 1 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

/** A refusal of the engine in a sentence for the person at the controls. The engine's own message is for a log. */
const explainErrors = (errors, def) => {
  const out = [];
  const outside = errors.filter((e) => e.code === "event-out-of-range").map((e) => eventWords(def, e.event));
  if (outside.length) out.push(`${capital(joined(outside))} would fall outside the scene.`);
  for (const e of errors) {
    const p = Array.isArray(def.parameters) ? def.parameters.find((x) => x.id === e.parameter) : undefined;
    const name = p?.label ?? e.parameter;
    if (e.code === "event-out-of-range") continue;
    if (e.code === "event-order") out.push(`${capital(eventWords(def, e.event))} would come after ${eventWords(def, e.before)}. The scene needs them the other way round.`);
    else if (e.code === "unknown-parameter") out.push(`This scene has no setting "${e.parameter}".`);
    else if (e.code === "missing-parameter") out.push(`${name} needs a value.`);
    else if (e.code === "invalid-parameter" && p) {
      if (p.type === "number") out.push(/must be a number/.test(e.message) ? `${name} must be a number.` : `${name} must be between ${fmt(p.min)} and ${fmt(p.max)}${p.unit ? ` ${p.unit}` : ""}.`);
      else if (p.type === "color") out.push(`${name} must be a color written as #RRGGBB.`);
      else if (p.type === "image") out.push(`${name} must be an image inside the Workbench (pick one from the list or upload one).`);
      else out.push(`${name} must be text.`);
    } else out.push(e.message);
  }
  return [...new Set(out)];
};

const invalid = (reasons, errors = []) => ({ kind: "invalid", reasons, canMakeSound: false, approximate: 0, clips: 0, errors });

/**
 * What one instance, as it is written, comes to. The instance is judged on its own: its place on the timeline
 * and the project around it do not change what its scene can do.
 * @param {object} instance a scene instance of a project
 * @param {(id: string) => object | undefined} getScene the scene library
 * @returns {{ kind: "ok" | "approximate" | "picture-only" | "needs-sound" | "invalid", reasons: string[],
 *   canMakeSound: boolean, approximate: number, clips: number, errors: object[] }}
 *   ok            the picture and the scene's shipped sound both follow
 *   approximate   they follow; the inside of `approximate` of the `clips` sound files no longer fits exactly
 *   picture-only  the instance asks for its sound to be made again: the picture is right, its sound is not in it
 *   needs-sound   the shipped sound cannot follow this timing; `canMakeSound` says whether it can be made again
 *   invalid       the scene cannot be drawn like this
 *   reasons: sentences for the person at the controls, the most important first (none for "ok")
 */
export const judgeInstance = (instance, getScene) => {
  if (!isObj(instance)) return invalid(["This scene is no longer in the project."]);
  let def;
  try {
    def = getScene(instance.scene);
  } catch {
    def = undefined;
  }
  const problems = definitionProblems(def);
  if (problems === null) return invalid([`The scene "${instance.scene}" is not in this Workbench's scene library.`]);
  if (problems.length) return invalid([`The scene "${instance.scene}" cannot be used: ${problems[0].message}`], problems);
  if (instance.parameters !== undefined && !isObj(instance.parameters)) return invalid(["The settings of this scene are not readable."]);

  const tried = tryScene(def, instance.parameters ?? {}, isObj(instance.cues) ? instance.cues : {});
  if (!tried.ok) return invalid(explainErrors(tried.errors, def), tried.errors);
  const canMakeSound = !!def.soundGenerator;
  if (instance.sound === "regenerate") {
    if (!canMakeSound) return invalid(["This scene has no way to make its sound again."]);
    return { kind: "picture-only", reasons: ["The sound of this scene has to be made again by a render. This is the picture only."], canMakeSound, approximate: 0, clips: 0, errors: [] };
  }
  const stale = tried.cues.filter((c) => c.sync === "stale");
  if (stale.length) {
    const reasons = ["This timing needs regenerated audio."];
    for (const cue of stale)
      for (const fact of (tried.broken[cue.id] ?? []).filter((b) => b.else === "regenerate"))
        reasons.push(`${cue.label}: ${fact.why ?? "it was made for another timing"}${fact.made !== undefined ? ` (made for ${fmt(fact.made)} s; here ${fmt(fact.now)} s)` : ""}.`);
    return { kind: "needs-sound", reasons: [...new Set(reasons)], canMakeSound, approximate: 0, clips: tried.cues.length, errors: [] };
  }
  const approximate = tried.cues.filter((c) => c.sync === "approximate").length;
  if (approximate)
    return {
      kind: "approximate",
      reasons: [`${approximate} sound ${plural(approximate, "effect")} ${plural(approximate, "uses", "use")} approximate timing.`, "Current audio was created for the original animation."],
      canMakeSound,
      approximate,
      clips: tried.cues.length,
      errors: [],
    };
  return { kind: "ok", reasons: [], canMakeSound, approximate: 0, clips: tried.cues.length, errors: [] };
};

/** judgeInstance for the instance with this id in a project. */
export const judgeProjectInstance = (project, id, getScene) => judgeInstance(sceneInstance(project, id), getScene);

/** Would the scene's shipped sound fit the instance as it is set now (whatever sound it asks for)? */
export const shippedSoundFits = (project, id, getScene) => {
  const instance = sceneInstance(project, id);
  if (!instance) return false;
  const kind = judgeInstance(without(instance, "sound"), getScene).kind;
  return kind === "ok" || kind === "approximate";
};

/**
 * What each declared value of one number setting would come to, with the instance's other settings as they are.
 * This is what a slider shows under its track. A setting with more than `limit` declared values is sampled:
 * the values are spread evenly and always hold the minimum, the maximum, the default and the current value.
 * @returns {{ parameter: string, declared: number, sampled: boolean, values: number[], kinds: string[] }}
 *   kinds[i] is judgeInstance(...).kind for values[i]
 */
export const parameterCompatibility = (project, id, parameterId, getScene, limit = MAX_SAMPLES) => {
  const instance = sceneInstance(project, id);
  const def = instance ? getScene(instance.scene) : undefined;
  const p = isObj(def) && Array.isArray(def.parameters) ? def.parameters.find((x) => x.id === parameterId) : undefined;
  if (!p || p.type !== "number") return { parameter: parameterId, declared: 0, sampled: false, values: [], kinds: [] };
  const current = isObj(instance.parameters) && Object.hasOwn(instance.parameters, parameterId) ? instance.parameters[parameterId] : p.default;
  const { values, sampled } = sampleValues(p, [p.min, p.max, p.default, current], limit);
  const others = isObj(instance.parameters) ? instance.parameters : {};
  const kinds = values.map((value) => judgeInstance({ ...instance, parameters: { ...others, [parameterId]: value } }, getScene).kind);
  return { parameter: parameterId, declared: declaredCount(p), sampled, values, kinds };
};

// ———————————————————————————————————————— the timeline ————————————————————————————————————————

/**
 * A row for each span so that two spans on one row never overlap. Rows are handed out in the order of time (the
 * earlier start first; for the same start, the earlier in the list), so the result does not depend on the order
 * the instances are written in. The order of the list is the order of drawing and is not touched.
 * @param {{ start: number, end: number }[]} spans
 * @returns {number[]} the row of each span, in the order given
 */
export const assignLanes = (spans) => {
  const lanes = new Array(spans.length).fill(0);
  const ends = [];
  const byTime = spans.map((s, i) => i).sort((a, b) => spans[a].start - spans[b].start || a - b);
  for (const i of byTime) {
    let lane = ends.findIndex((end) => end <= spans[i].start);
    if (lane < 0) lane = ends.length;
    ends[lane] = spans[i].end;
    lanes[i] = lane;
  }
  return lanes;
};

/**
 * Where a dragged block lands: on the nearest of `edges` that its start or its end is within `tolerance` frames
 * of, else where it was put. Always a whole frame, never before frame 0.
 * @returns {{ start: number, snappedTo: number | null }} snappedTo: the edge it was pulled to
 */
export const snapStart = (start, duration, edges, tolerance) => {
  const wanted = Math.round(start);
  let best = null;
  for (const edge of edges) {
    for (const candidate of [edge, edge - duration]) {
      const distance = Math.abs(wanted - candidate);
      if (candidate >= 0 && distance <= tolerance && (best === null || distance < best.distance)) best = { start: Math.round(candidate), snappedTo: edge, distance };
    }
  }
  if (best) return { start: best.start, snappedTo: best.snappedTo };
  return wanted < 0 ? { start: 0, snappedTo: 0 } : { start: wanted, snappedTo: null };
};

/** The frames a dragged instance can snap to: frame 0, the playhead, the start and end of every other instance and of the project's own clips. */
export const snapEdges = (project, instances, id, playhead) => {
  const edges = new Set([0, Math.max(0, Math.round(playhead))]);
  for (const i of instances) if (i.id !== id) edges.add(i.start).add(i.end);
  for (const t of Array.isArray(project?.tracks) ? project.tracks : []) for (const c of Array.isArray(t?.clips) ? t.clips : []) if (isNum(c?.start) && isNum(c?.duration)) edges.add(c.start).add(c.start + c.duration);
  return [...edges].sort((a, b) => a - b);
};
