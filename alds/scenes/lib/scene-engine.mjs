// ALDS Phase 3B.0: reusable scenes.
//
// A scene is a short, complete sequence kept in a file of its own (alds/scenes/<id>.scene.json): the tracks
// and clips of an ordinary Workbench project, plus what makes it reusable:
//   parameters  a few named values (label art, colours, spin, zoom, timing), each mapped onto one or more
//               properties of the scene's clips;
//   events      named moments worked out from those values (push-peak, impact, glint-1 …);
//   bindings    clip properties that follow an event (the flash of the effect layer starts at "impact");
//   cues        sound files, each placed by an anchor on an event.
// A project uses a scene through an instance: { id, scene, start, parameters }. The project file keeps the
// reference and the instance's own values, never a copy of the scene's clips.
//
// Before a render, resolveProjectScenes() turns every instance into ordinary tracks and clips. Everything
// after that point (missing-file checks, the WebGL policy, the composition, the audio correction, output
// protection) works on a plain project and needs no knowledge of scenes. Sound stays on audio clips of the
// timeline, so it never passes through the Freeze that silences retimed clips.
//
// This module is pure: no file access, no clock, no randomness, nothing executed from a scene file. A scene
// file is data. Its events are one of four declared forms; there are no expressions. The same input gives
// the same output, and nothing that is passed in is changed. It runs in Node and in a browser.
// Reading files, checking assets and making sound again are in scene-files.mjs.

export const SCENE_FORMAT = "alds-scene";
/** The file format this code reads. A scene of another format version is refused, never guessed at. */
export const SCENE_FORMAT_VERSION = 1;
/** ALDS presets count time as frame / 30 (alds/src/motion.ts, ALDS_FPS), so a scene is 30 fps in this format. */
export const SCENE_FPS = 30;

/** Where the sound's moment is inside its file, and how that was found (assessment §11.4). They are not the same thing. */
export const ANCHOR_METHODS = Object.freeze({
  "clip-start": "the start of the file; nothing was measured",
  "sample-peak": "the single largest sample",
  "loudest-5ms": "the middle of the loudest 5 ms",
  "loudest-50ms-k": "the middle of the loudest 50 ms, K-weighted",
  "onset-30db": "where the sound first comes within 30 dB of its loudest millisecond",
  "by-ear": "placed by a person listening against the picture",
});
/** authored: written by the scene's author or its generator · measured: by a script · approved: by a named person. */
export const ANCHOR_STATUSES = Object.freeze(["authored", "measured", "approved"]);

const SCENE_ID = /^[a-z0-9][a-z0-9-]*$/;
const INSTANCE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const PARAMETER_ID = /^[A-Za-z][A-Za-z0-9]*$/;
const NAME = /^[a-z0-9][a-z0-9-]*$/; // events and cues
const COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const isInt = (v) => Number.isInteger(v);
const isStr = (v) => typeof v === "string";
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const list = (v) => (Array.isArray(v) ? v : []);
/** Times are held to a microsecond, so the same scene gives the same numbers in Node, a browser and Python. */
const micro = (seconds) => Math.round(seconds * 1e6) / 1e6;
const milli = (ms) => Math.round(ms * 1000) / 1000;
/** Two times this close are the same moment: reported seconds are rounded to a microsecond. */
const TIME_SLACK = 1e-6;
const fmt = (n) => String(Math.round(n * 1000) / 1000);
const err = (code, message, where = {}) => ({ code, message, ...where });
/** A value as a person wrote it; JSON has no NaN or Infinity, and "null" would mislead. */
const show = (v) => (typeof v === "number" && !Number.isFinite(v) ? String(v) : (JSON.stringify(v) ?? String(v)));

/**
 * The frame on which the picture first shows something that happens at `seconds`: the first frame at or after
 * it. This is the rule the hit of ALDS zero was built on (alds/scripts/build-sfx.py, hit_frame): the flash is
 * drawn from the first frame whose time has reached the hit, and the hit sound starts on that frame.
 */
export const eventFrame = (seconds, fps) => Math.ceil(seconds * fps - 1e-6) + 0; // + 0: frame 0, never -0

/**
 * When a clip's zoom move reaches its turning point and when it leaves it, in seconds from the clip's start.
 * The same arithmetic as zoomAt() in alds/src/camera.ts, with the ranges the presets hold their sliders to;
 * a test compares the two.
 */
export const zoomTurn = (props, clipSeconds) => {
  const held = (v, fallback, lo, hi) => Math.min(hi, Math.max(lo, isNum(v) ? v : fallback));
  const total = clipSeconds > 0 ? clipSeconds : 1;
  const peak = (held(props?.zoomPeak, 50, 10, 90) / 100) * total;
  const hold = Math.min(total, held(props?.zoomHold, 0.4, 0, 3));
  return { reach: Math.max(0, peak - hold / 2), leave: Math.min(total, peak + hold / 2) };
};

/** A local file path inside workbench/public: no address, no drive, no way up. */
const isPublicPath = (v) => isStr(v) && v.trim() !== "" && v === v.trim() && !/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^[\\/]/.test(v) && !v.split(/[\\/]/).includes("..");

// ———————————————————————————————————————— parameters ————————————————————————————————————————

const PARAMETER_TYPES = ["number", "color", "image", "text"];

/** Why `value` is not a value of this parameter, or null. */
const parameterProblem = (p, value) => {
  switch (p.type) {
    case "number":
      if (!isNum(value)) return "it must be a number";
      if (value < p.min || value > p.max) return `${fmt(value)} is outside ${fmt(p.min)} to ${fmt(p.max)}${p.unit ? ` ${p.unit}` : ""}`;
      return null;
    case "color":
      return isStr(value) && COLOR.test(value) ? null : "it must be a colour written as #rrggbb";
    case "image":
      return isPublicPath(value) ? null : "it must be the path of an image inside workbench/public, such as uploads/label.png";
    case "text":
      return isStr(value) ? null : "it must be text";
    default:
      return `the type "${p.type}" is not known`;
  }
};

/** A number parameter's value as one target receives it: through two fixed points, then held to a range, then rounded. */
const mapped = (target, value) => {
  const m = target.map;
  if (!m) return value;
  const [a, b] = m.from;
  const [c, d] = m.to;
  const k = (value - a) / (b - a);
  let out = k === 0 ? c : k === 1 ? d : c + (d - c) * k; // exact at the two points the map is written with
  if (m.clamp) out = Math.min(m.clamp[1], Math.max(m.clamp[0], out));
  return m.round ? Math.round(out) : out;
};

// ———————————————————————————————————————— events ————————————————————————————————————————

/** An event's `plus`: seconds as a number, or the value of a number parameter. */
const plusOf = (plus, values) => (plus === undefined ? 0 : isNum(plus) ? plus : values[plus.param]);

/** The event names an event depends on. */
const eventNeeds = (e) => (isStr(e?.after) ? [e.after] : []);

/** Event names in an order in which each comes after what it needs; throws the cycle as a list of names. */
const eventSequence = (events) => {
  const done = [];
  const state = new Map();
  const visit = (name, trail) => {
    if (state.get(name) === "done") return;
    if (state.get(name) === "open") throw [...trail.slice(trail.indexOf(name)), name];
    state.set(name, "open");
    for (const need of eventNeeds(events[name])) if (need in events) visit(need, [...trail, name]);
    state.set(name, "done");
    done.push(name);
  };
  for (const name of Object.keys(events)) visit(name, []);
  return done;
};

/**
 * The scene's named events for one set of parameter values, from the start of the scene.
 * @returns {Record<string, { seconds: number, frame: number, lateMs: number }>} in the order the scene lists them.
 *   seconds: the moment itself · frame: the first frame at or after it · lateMs: how much later that frame is.
 */
const computeEvents = (def, clipsById, values) => {
  const fps = def.fps;
  const at = {};
  for (const name of eventSequence(def.events)) {
    const e = def.events[name];
    let base;
    if (e.at) base = e.at === "end" ? def.durationInFrames / fps : 0;
    else if (e.after) base = at[e.after];
    else {
      const clip = clipsById.get(e.clip);
      const start = clip.start / fps;
      if (e.edge) base = e.edge === "end" ? start + clip.duration / fps : start;
      else {
        const turn = zoomTurn(clip.props, clip.duration / fps);
        base = start + (e.zoom === "leave" ? turn.leave : turn.reach);
      }
    }
    at[name] = base + plusOf(e.plus, values);
  }
  // The frame comes from the time as it was worked out: rounding 80 / 30 s to a microsecond first would put a
  // clip's own first frame one frame late. The seconds that are reported and handed on are rounded.
  const out = {};
  for (const name of Object.keys(def.events)) {
    const frame = eventFrame(at[name], fps);
    out[name] = { seconds: micro(at[name]), frame, lateMs: milli((frame / fps - at[name]) * 1000) + 0 };
  }
  return out;
};

// ———————————————————————————————————————— one scene, one set of values ————————————————————————————————————————

/** The value a parameter has for an instance: the instance's own, else the scene's default. */
const parameterValues = (def, given, where) => {
  const errors = [];
  const values = {};
  const known = new Map(def.parameters.map((p) => [p.id, p]));
  const who = where.instance ? `Scene instance "${where.instance}": ` : "";
  for (const key of Object.keys(given ?? {}))
    if (!known.has(key)) errors.push(err("unknown-parameter", `${who}the scene "${def.id}" has no parameter "${key}". It has: ${[...known.keys()].join(", ")}.`, { ...where, parameter: key }));
  for (const p of def.parameters) {
    const own = given && Object.hasOwn(given, p.id);
    if (!own && p.default === undefined) {
      errors.push(err("missing-parameter", `${who}the scene "${def.id}" needs a value for "${p.id}" (${p.label ?? p.type}); it has no default.`, { ...where, parameter: p.id }));
      continue;
    }
    const value = own ? given[p.id] : p.default;
    const problem = parameterProblem(p, value);
    if (problem) errors.push(err("invalid-parameter", `${who}"${p.id}" of the scene "${def.id}" cannot be ${show(value)}: ${problem}.`, { ...where, parameter: p.id }));
    else values[p.id] = value;
  }
  return { values, errors };
};

/** Does one thing a cue assumes still hold? Returns null, or what no longer fits. */
const brokenAssumption = (a, events, values, fps) => {
  if (a.interval) {
    const [from, to] = a.interval;
    const now = micro(events[to].seconds - events[from].seconds);
    const tolerance = isNum(a.toleranceSeconds) ? a.toleranceSeconds : 0.5 / fps; // half a frame
    return Math.abs(now - a.seconds) <= tolerance + 1e-9 ? null : `${a.why ?? "it was made for this timing"}: from ${from} to ${to} it was made for ${fmt(a.seconds)} s, and here that is ${fmt(now)} s`;
  }
  const now = values[a.parameter];
  const is = (v) => (isNum(now) && isNum(v) ? Math.abs(now - v) < 1e-9 : now === v);
  if (a.notEquals !== undefined) return is(a.notEquals) ? `${a.why ?? "it does not fit this value"}: "${a.parameter}" is ${JSON.stringify(now)} here` : null;
  return is(a.equals) ? null : `${a.why ?? "it was made for this value"}: "${a.parameter}" was ${JSON.stringify(a.equals)}, and here it is ${JSON.stringify(now)}`;
};

/** Where one cue's file goes on the scene's own timeline, and how well it still fits. */
const placeCue = (def, cue, own, events, values) => {
  const fps = def.fps;
  const event = events[cue.event];
  const anchorSeconds = cue.anchor.sample / cue.anchor.sampleRate;
  const offsetFrames = isInt(own?.offsetFrames) ? own.offsetFrames : (cue.offsetFrames ?? 0);
  // the anchor meets the frame on which the picture shows the event; a clip starts on a whole frame
  const exact = event.frame + offsetFrames - anchorSeconds * fps;
  let start = Math.round(exact);
  const residualMs = milli(((start - exact) / fps) * 1000);
  const notes = [];
  let sync = "exact";
  for (const a of list(cue.assumes)) {
    const broken = brokenAssumption(a, events, values, fps);
    if (!broken) continue;
    notes.push(broken);
    if (a.else === "regenerate") sync = "stale";
    else if (sync === "exact") sync = "approximate";
  }
  let inOffset = 0;
  if (start < 0) {
    inOffset = -start;
    start = 0;
    notes.push(`the first ${inOffset} frame${inOffset === 1 ? "" : "s"} of the file fall before the scene and are left out`);
    if (sync === "exact") sync = "approximate";
  }
  const available = cue.lengthFrames - inOffset;
  const duration = Math.min(available, def.durationInFrames - start);
  if (duration < available && duration > 0) {
    notes.push(`the last ${available - duration} frames of the file fall after the scene and are cut off there, without a fade`);
    if (sync === "exact") sync = "approximate";
  }
  return {
    id: cue.id,
    label: cue.label ?? cue.id,
    file: cue.file,
    event: cue.event,
    eventFrame: event.frame,
    offsetFrames,
    anchor: { seconds: micro(anchorSeconds), method: cue.anchor.method, status: cue.anchor.status },
    start,
    duration,
    inOffset,
    volume: isNum(own?.volume) ? own.volume : (cue.volume ?? 1),
    /** how far the whole-frame start is from the ideal one; positive = the sound is late */
    residualMs,
    /** where the anchor plays, in frames of the scene's timeline */
    anchorFrame: micro(start - inOffset + anchorSeconds * fps),
    sync,
    notes,
  };
};

const NEUTRAL_CLIP = { inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0 };
const soundClip = (id, label, file, start, duration, inOffset, volume) => ({ id, cardId: "audio-clip", start, duration, ...NEUTRAL_CLIP, inOffset, label, props: { file, volume } });

/**
 * One scene with one set of parameter values, on its own timeline (frame 0 = the start of the scene).
 * `def` must have passed the structural checks. Nothing in `def` is changed.
 * @returns {{ errors: object[], values?: object, tracks?: object[], events?: object, cues?: object[] }}
 */
const resolveScene = (def, given, where, cueOverrides = {}) => {
  const { values, errors } = parameterValues(def, given, where);
  if (errors.length) return { errors };
  const tracks = clone(def.tracks);
  const clipsById = new Map(tracks.flatMap((t) => t.clips).map((c) => [c.id, c]));
  for (const p of def.parameters) for (const target of p.targets) clipsById.get(target.clip).props[target.prop] = p.type === "number" ? mapped(target, values[p.id]) : values[p.id];

  const events = computeEvents(def, clipsById, values);
  const seconds = def.durationInFrames / def.fps;
  const told = `${where.instance ? `(instance "${where.instance}") ` : ""}with ${Object.keys(given ?? {}).length ? Object.entries(given).map(([k, v]) => `${k} = ${JSON.stringify(v)}`).join(", ") : "its default settings"}`;
  for (const [name, e] of Object.entries(events))
    if (e.seconds < -TIME_SLACK || e.seconds > seconds + TIME_SLACK)
      errors.push(err("event-out-of-range", `In the scene "${def.id}" ${told}, "${name}" would fall at ${fmt(e.seconds)} s, outside the scene (0 to ${fmt(seconds)} s). This timing is not supported.`, { ...where, event: name, at: e.seconds, sceneSeconds: seconds }));
  // an event outside the scene is the plainer fault; its place in the order is not reported on top of it
  for (const chain of errors.length ? [] : list(def.eventOrder))
    for (let i = 1; i < chain.length; i++) {
      const [a, b] = [chain[i - 1], chain[i]];
      if (events[a].seconds > events[b].seconds + TIME_SLACK)
        errors.push(err("event-order", `In the scene "${def.id}" ${told}, "${a}" (${fmt(events[a].seconds)} s) would come after "${b}" (${fmt(events[b].seconds)} s). The scene needs ${a} first, so this timing is not supported.`, { ...where, event: a, before: b }));
    }
  if (errors.length) return { errors };

  for (const b of list(def.bindings)) {
    const clip = clipsById.get(b.clip);
    clip.props[b.prop] = micro(events[b.event].seconds - clip.start / def.fps); // seconds from the clip's own start
  }
  const cues = [];
  for (const cue of list(def.cues)) {
    const own = cueOverrides[cue.id];
    if (own?.omit === true) continue;
    cues.push(placeCue(def, cue, own, events, values));
  }
  return { errors, values, tracks, events, cues };
};

/**
 * Phase 3B.1B: one scene with one set of values, asked directly — no project around it, nothing cloned but the
 * scene's own tracks. For an editor that asks "what would this value do?" for every step of a slider. It is the
 * same calculation resolveProjectScenes runs for an instance (resolveScene, above); a test holds the two together.
 * `def` must have passed validateSceneDefinition.
 * @returns {{ ok: false, errors: object[] } | { ok: true, values: object, events: object, cues: object[],
 *   broken: Record<string, { why: string | null, else: "regenerate" | "approximate", interval?: string[], made?: number, now?: number, parameter?: string }[]> }}
 *   broken: per cue, what it assumes that no longer holds, as facts (the cue's `notes` say the same in a sentence)
 */
export const tryScene = (def, parameters = {}, cueOverrides = {}) => {
  const r = resolveScene(def, parameters, { scene: def.id }, cueOverrides);
  if (r.errors.length) return { ok: false, errors: r.errors };
  const broken = {};
  for (const cue of list(def.cues))
    for (const a of list(cue.assumes)) {
      if (!brokenAssumption(a, r.events, r.values, def.fps)) continue;
      const fact = a.interval ? { interval: a.interval, made: a.seconds, now: micro(r.events[a.interval[1]].seconds - r.events[a.interval[0]].seconds) } : { parameter: a.parameter };
      (broken[cue.id] ??= []).push({ why: a.why ?? null, else: a.else, ...fact });
    }
  return { ok: true, values: r.values, events: r.events, cues: r.cues, broken };
};

// ———————————————————————————————————————— checking a definition ————————————————————————————————————————

const clipProblems = (c, duration) => {
  const wrong = [];
  if (!isStr(c.id) || !c.id) wrong.push("id");
  if (!isStr(c.cardId) || !c.cardId) wrong.push("cardId");
  if (!isInt(c.start) || c.start < 0) wrong.push("start");
  if (!isInt(c.duration) || c.duration <= 0) wrong.push("duration");
  for (const k of Object.keys(NEUTRAL_CLIP)) if (c[k] !== undefined && !isNum(c[k])) wrong.push(k);
  if (isNum(c.speed) && c.speed <= 0) wrong.push("speed");
  if (c.props !== undefined && !isObj(c.props)) wrong.push("props");
  if (!wrong.length && c.start + c.duration > duration) wrong.push(`it ends at frame ${c.start + c.duration}, after the scene's ${duration}`);
  return wrong;
};

const structuralProblems = (def) => {
  const out = [];
  const say = (message) => out.push(message);
  if (!isStr(def.id) || !SCENE_ID.test(def.id)) say(`"id" must be a name in lower-case letters, digits and hyphens`);
  if (!isInt(def.version) || def.version < 1) say(`"version" must be a whole number, 1 or more`);
  if (!isStr(def.name) || !def.name.trim()) say(`"name" must be text`);
  for (const k of ["width", "height"]) if (!isInt(def[k]) || def[k] <= 0) say(`"${k}" must be a whole number of pixels`);
  if (def.fps !== SCENE_FPS) say(`"fps" must be ${SCENE_FPS}: the presets a scene is made of count time at ${SCENE_FPS} frames per second`);
  if (!isInt(def.durationInFrames) || def.durationInFrames <= 0) say(`"durationInFrames" must be a whole number of frames`);
  if (!Array.isArray(def.tracks) || !def.tracks.length) say(`"tracks" must hold at least one track`);
  // Phase 3B.1C, both optional and for people, not for the picture: the frame a library shows as the scene's
  // still, and whether the scene paints the whole frame (it then hides whatever scene lies under it).
  if (def.posterFrame !== undefined && (!isInt(def.posterFrame) || def.posterFrame < 0 || (isInt(def.durationInFrames) && def.posterFrame >= def.durationInFrames))) say(`"posterFrame" must be a frame of the scene (0 to its last frame)`);
  if (def.fillsFrame !== undefined && typeof def.fillsFrame !== "boolean") say(`"fillsFrame" must be true or false`);
  if (out.length) return out;

  const trackIds = new Set();
  const clips = new Map();
  for (const [ti, t] of def.tracks.entries()) {
    if (!isObj(t) || !Array.isArray(t.clips) || !isStr(t.id) || !t.id || !isStr(t.name)) {
      say(`track ${ti + 1} needs an id, a name and a list of clips`);
      continue;
    }
    if (trackIds.has(t.id)) say(`two tracks have the id "${t.id}"`);
    trackIds.add(t.id);
    for (const [ci, c] of t.clips.entries()) {
      if (!isObj(c)) {
        say(`track "${t.name}", clip ${ci + 1} is not a clip`);
        continue;
      }
      const wrong = clipProblems(c, def.durationInFrames);
      if (wrong.length) say(`track "${t.name}", clip ${ci + 1}: ${wrong.join(", ")}`);
      else if (clips.has(c.id)) say(`two clips have the id "${c.id}"`);
      else clips.set(c.id, c);
    }
  }
  if (out.length) return out;
  const end = Math.max(...[...clips.values()].map((c) => c.start + c.duration));
  if (end !== def.durationInFrames) say(`"durationInFrames" says ${def.durationInFrames}, but the clips end at frame ${end}`);

  // parameters
  const parameters = new Map();
  const targeted = new Map(); // "clip.prop" → who sets it
  if (!Array.isArray(def.parameters)) say(`"parameters" must be a list (it may be empty)`);
  for (const p of list(def.parameters)) {
    if (!isObj(p) || !isStr(p.id) || !PARAMETER_ID.test(p.id)) {
      say(`a parameter needs an "id" of letters and digits: ${JSON.stringify(p?.id)}`);
      continue;
    }
    if (parameters.has(p.id)) say(`two parameters have the id "${p.id}"`);
    parameters.set(p.id, p);
    if (!PARAMETER_TYPES.includes(p.type)) say(`parameter "${p.id}": the type must be one of ${PARAMETER_TYPES.join(", ")}`);
    else if (p.type === "number" && !(isNum(p.min) && isNum(p.max) && p.min <= p.max)) say(`parameter "${p.id}": a number needs "min" and "max"`);
    else if (p.default !== undefined && parameterProblem(p, p.default)) say(`parameter "${p.id}": its default cannot be ${JSON.stringify(p.default)}: ${parameterProblem(p, p.default)}`);
    // Phase 3B.1B: how an editor presents the parameter. None of it changes what the scene resolves to.
    for (const k of ["label", "group", "unit", "help"]) if (p[k] !== undefined && !(isStr(p[k]) && p[k].trim())) say(`parameter "${p.id}": "${k}" must be words`);
    if (p.step !== undefined && !(p.type === "number" && isNum(p.step) && p.step > 0)) say(`parameter "${p.id}": "step" is a positive number, and only for a number`);
    if (p.multiline !== undefined && !(p.type === "text" && typeof p.multiline === "boolean")) say(`parameter "${p.id}": "multiline" is true or false, and only for text`);
    if (!Array.isArray(p.targets)) say(`parameter "${p.id}": "targets" must be a list (it may be empty)`);
    for (const target of list(p.targets)) {
      if (!isObj(target) || !isStr(target.clip) || !isStr(target.prop) || !target.prop) say(`parameter "${p.id}": a target names a "clip" and a "prop"`);
      else if (!clips.has(target.clip)) say(`parameter "${p.id}" targets the clip "${target.clip}", which the scene does not have`);
      else {
        const key = `${target.clip}.${target.prop}`;
        if (targeted.has(key)) say(`${key} is set by ${targeted.get(key)} and by parameter "${p.id}"`);
        targeted.set(key, `parameter "${p.id}"`);
        const m = target.map;
        const pair = (v) => Array.isArray(v) && v.length === 2 && v.every(isNum);
        if (m !== undefined && !(p.type === "number" && isObj(m) && pair(m.from) && pair(m.to) && m.from[0] !== m.from[1] && (m.clamp === undefined || (pair(m.clamp) && m.clamp[0] <= m.clamp[1])) && (m.round === undefined || typeof m.round === "boolean")))
          say(`parameter "${p.id}": the map of ${key} must be { "from": [a, b], "to": [c, d] } for a number, with an optional "clamp": [low, high] and "round": true`);
      }
    }
  }

  // Phase 3B.1B: the order an editor shows the groups in. With it, every group a parameter names is listed.
  if (def.groups !== undefined) {
    if (!Array.isArray(def.groups) || !def.groups.every((g) => isStr(g) && g.trim()) || new Set(def.groups).size !== def.groups.length) say(`"groups" must be a list of group names, each once`);
    else for (const p of list(def.parameters)) if (isObj(p) && isStr(p.group) && !def.groups.includes(p.group)) say(`parameter "${p.id}" is in the group "${p.group}", which "groups" does not list`);
  }

  // events: four declared forms and nothing else
  const events = isObj(def.events) ? def.events : {};
  if (!isObj(def.events)) say(`"events" must be an object of named events (it may be empty)`);
  for (const [name, e] of Object.entries(events)) {
    const bad = (why) => say(`event "${name}": ${why}`);
    if (!NAME.test(name)) bad("the name must be lower-case letters, digits and hyphens");
    if (!isObj(e)) {
      bad("it must be an object");
      continue;
    }
    const keys = Object.keys(e).filter((k) => k !== "plus").sort().join("+");
    if (keys === "at") {
      if (e.at !== "start" && e.at !== "end") bad(`"at" is "start" or "end"`);
    } else if (keys === "after") {
      if (!isStr(e.after) || !(e.after in events)) bad(`it comes after "${e.after}", which is not an event of this scene`);
    } else if (keys === "clip+edge" || keys === "clip+zoom") {
      const clip = clips.get(e.clip);
      if (!clip) bad(`the scene has no clip "${e.clip}"`);
      else if (keys === "clip+edge" && e.edge !== "start" && e.edge !== "end") bad(`"edge" is "start" or "end"`);
      else if (keys === "clip+zoom" && e.zoom !== "reach" && e.zoom !== "leave") bad(`"zoom" is "reach" or "leave"`);
      else if (keys === "clip+zoom" && ((clip.speed ?? 1) !== 1 || (clip.inOffset ?? 0) !== 0)) bad(`the clip "${e.clip}" is trimmed or retimed; a zoom event needs it at speed 1 from its first frame`);
    } else bad(`it must be one of { "at" }, { "clip", "edge" }, { "clip", "zoom" } or { "after" }, each with an optional "plus"`);
    if (e.plus !== undefined && !isNum(e.plus)) {
      const p = isObj(e.plus) && Object.keys(e.plus).join() === "param" ? parameters.get(e.plus.param) : null;
      if (!p || p.type !== "number") bad(`"plus" is a number of seconds or { "param": "<a number parameter>" }`);
    }
  }
  if (!out.length) {
    try {
      eventSequence(events);
    } catch (cycle) {
      say(`the events have a circular reference: ${cycle.join(" → ")}`);
    }
  }
  // Phase 3B.1B: words for an event ("the last glint"), used when a refusal has to name it
  if (def.eventLabels !== undefined) {
    if (!isObj(def.eventLabels)) say(`"eventLabels" must be an object: event name, then the words for it`);
    else
      for (const [name, label] of Object.entries(def.eventLabels)) {
        if (!(name in events)) say(`"eventLabels" names "${name}", which is not an event of this scene`);
        else if (!isStr(label) || !label.trim()) say(`"eventLabels" gives "${name}" no words`);
      }
  }
  for (const chain of list(def.eventOrder)) {
    if (!Array.isArray(chain) || chain.length < 2) say(`"eventOrder" holds lists of two or more event names`);
    else for (const name of chain) if (!(name in events)) say(`"eventOrder" names "${name}", which is not an event of this scene`);
  }
  if (def.eventOrder !== undefined && !Array.isArray(def.eventOrder)) say(`"eventOrder" must be a list of lists`);

  for (const b of list(def.bindings)) {
    if (!isObj(b) || !isStr(b.clip) || !isStr(b.prop) || !isStr(b.event)) say(`a binding names a "clip", a "prop" and an "event"`);
    else if (!clips.has(b.clip)) say(`a binding targets the clip "${b.clip}", which the scene does not have`);
    else if (!(b.event in events)) say(`${b.clip}.${b.prop} is bound to "${b.event}", which is not an event of this scene`);
    else {
      const key = `${b.clip}.${b.prop}`;
      if (targeted.has(key)) say(`${key} is set by ${targeted.get(key)} and by a binding to "${b.event}"`);
      targeted.set(key, `a binding to "${b.event}"`);
    }
  }
  if (def.bindings !== undefined && !Array.isArray(def.bindings)) say(`"bindings" must be a list`);

  // cues
  const cueIds = new Set();
  if (def.cues !== undefined && !Array.isArray(def.cues)) say(`"cues" must be a list`);
  for (const cue of list(def.cues)) {
    if (!isObj(cue) || !isStr(cue.id) || !NAME.test(cue.id)) {
      say(`a cue needs an "id" in lower-case letters, digits and hyphens: ${JSON.stringify(cue?.id)}`);
      continue;
    }
    const bad = (why) => say(`cue "${cue.id}": ${why}`);
    if (cueIds.has(cue.id)) bad("two cues have this id");
    cueIds.add(cue.id);
    if (!isPublicPath(cue.file)) bad(`"file" must be the path of a sound inside workbench/public`);
    if (cue.sha256 !== undefined && !(isStr(cue.sha256) && /^[0-9a-f]{64}$/.test(cue.sha256))) bad(`"sha256" must be the 64 hex digits of the file's SHA-256`);
    if (!(cue.event in events)) bad(`its event "${cue.event}" is not an event of this scene`);
    if (!isInt(cue.lengthFrames) || cue.lengthFrames <= 0) bad(`"lengthFrames" must be the length of the file in whole frames`);
    if (cue.offsetFrames !== undefined && !isInt(cue.offsetFrames)) bad(`"offsetFrames" must be a whole number of frames`);
    if (cue.volume !== undefined && !(isNum(cue.volume) && cue.volume >= 0 && cue.volume <= 1)) bad(`"volume" must be between 0 and 1`);
    const a = cue.anchor;
    if (!isObj(a) || !isInt(a.sample) || a.sample < 0 || !isInt(a.sampleRate) || a.sampleRate <= 0) bad(`"anchor" needs a "sample" (0 or more) and a "sampleRate"`);
    else if (!Object.hasOwn(ANCHOR_METHODS, a.method)) bad(`the anchor method "${a.method}" is not known (${Object.keys(ANCHOR_METHODS).join(", ")})`);
    else if (!ANCHOR_STATUSES.includes(a.status)) bad(`the anchor status must be one of ${ANCHOR_STATUSES.join(", ")}`);
    else if (a.status === "approved" && !(isStr(a.approvedBy) && a.approvedBy.trim() && isStr(a.approvedOn) && a.approvedOn.trim())) bad(`an approved anchor names who approved it and when ("approvedBy", "approvedOn")`);
    else if (isInt(cue.lengthFrames) && a.sample / a.sampleRate > cue.lengthFrames / SCENE_FPS) bad(`the anchor is after the end of the file`);
    for (const s of list(cue.assumes)) {
      if (!isObj(s) || (s.else !== "regenerate" && s.else !== "approximate")) bad(`each entry of "assumes" says what happens otherwise: "else": "regenerate" or "approximate"`);
      else if (s.interval !== undefined) {
        if (!(Array.isArray(s.interval) && s.interval.length === 2 && s.interval.every((n) => n in events) && isNum(s.seconds))) bad(`an assumed interval names two events of this scene and their distance in "seconds"`);
      } else if (!(isStr(s.parameter) && parameters.has(s.parameter) && (s.equals !== undefined) !== (s.notEquals !== undefined)))
        bad(`an entry of "assumes" is an "interval" between two events, or a "parameter" with either "equals" or "notEquals"`);
    }
    if (cue.assumes !== undefined && !Array.isArray(cue.assumes)) bad(`"assumes" must be a list`);
  }

  const g = def.soundGenerator;
  if (g !== undefined) {
    const named = (n) => isStr(n) && n in events;
    if (!isObj(g) || !isStr(g.id) || !isObj(g.events) || !["reach", "leave", "hit", "crack"].every((k) => named(g.events[k])) || !Array.isArray(g.events.glints) || !g.events.glints.every(named))
      say(`"soundGenerator" names a generator "id" and the events it works from (reach, leave, hit, crack, glints)`);
  }
  for (const a of list(def.assets)) if (!isObj(a) || !isPublicPath(a.file)) say(`an entry of "assets" names a "file" inside workbench/public`);
  return out;
};

/**
 * Everything that is wrong with a scene definition; an empty list means it can be used.
 * Beyond its shape, a definition must describe itself truthfully: its tracks are the scene at its default
 * settings, so every default must give the value the tracks already hold, every event must fall inside the
 * scene, and every cue must fit exactly.
 * @returns {{ code: string, message: string, scene?: string }[]}
 */
export const validateSceneDefinition = (def) => {
  const scene = isObj(def) && isStr(def.id) ? def.id : undefined;
  const one = (code, message) => [err(code, message, { scene })];
  if (!isObj(def)) return one("invalid-scene", "A scene definition must be a JSON object.");
  if (def.format !== SCENE_FORMAT) return one("invalid-scene", `This is not a scene file: "format" must be "${SCENE_FORMAT}".`);
  if (def.formatVersion !== SCENE_FORMAT_VERSION)
    return one("unsupported-format-version", `The scene "${scene ?? "?"}" is written in format version ${JSON.stringify(def.formatVersion)}; this version of the library reads format version ${SCENE_FORMAT_VERSION}.`);
  const structural = structuralProblems(def);
  if (structural.length) return structural.map((m) => err("invalid-scene", `Scene "${scene ?? "?"}": ${m}.`, { scene }));

  const out = [];
  const say = (message) => out.push(err("invalid-scene", `Scene "${scene}": ${message}.`, { scene }));
  // the scene at its defaults; a parameter without a default takes the value its first target holds
  const stand = {};
  const clips = new Map(def.tracks.flatMap((t) => t.clips).map((c) => [c.id, c]));
  for (const p of def.parameters) {
    if (p.default === undefined) {
      const t = p.targets[0];
      const held = t && !t.map ? clips.get(t.clip).props?.[t.prop] : undefined;
      if (held === undefined || parameterProblem(p, held)) return out; // cannot be played through without a value: the instance checks still run
      stand[p.id] = held;
      continue;
    }
    for (const target of p.targets) {
      const held = clips.get(target.clip).props?.[target.prop];
      const given = p.type === "number" ? mapped(target, p.default) : p.default;
      if (!same(held, given)) say(`the default of "${p.id}" gives ${target.clip}.${target.prop} = ${JSON.stringify(given)}, but the scene's own clip says ${JSON.stringify(held)}. The tracks are the scene at its default settings, so the two must agree`);
    }
  }
  const r = resolveScene(def, stand, { scene });
  for (const e of r.errors) say(`at its default settings: ${e.message.replace(/\.$/, "")}`);
  if (r.errors.length) return out;
  for (const b of list(def.bindings)) {
    const held = clips.get(b.clip).props?.[b.prop];
    const bound = r.tracks.flatMap((t) => t.clips).find((c) => c.id === b.clip).props[b.prop];
    if (!same(held, bound)) say(`${b.clip}.${b.prop} is bound to "${b.event}", which gives ${JSON.stringify(bound)} at the default settings, but the scene's own clip says ${JSON.stringify(held)}`);
  }
  // a cue may be cut by the scene's own edges, but what it assumes must hold for the settings it was made with
  for (const cue of list(def.cues))
    for (const a of list(cue.assumes)) {
      const broken = brokenAssumption(a, r.events, r.values, def.fps);
      if (broken) say(`the cue "${cue.id}" does not fit the scene's own default settings (${broken})`);
    }
  return out;
};

/** The scene's events at its default settings or with `parameters`; throws a readable error when they cannot be worked out. */
export const sceneEvents = (def, parameters = {}) => {
  const problems = validateSceneDefinition(def);
  const r = problems.length ? { errors: problems } : resolveScene(def, parameters, { scene: def.id });
  if (r.errors.length) throw new Error(r.errors.map((e) => e.message).join("\n"));
  return r.events;
};

// ———————————————————————————————————————— a project and its instances ————————————————————————————————————————

/** True when a project holds scene instances that have not been resolved into tracks. */
export const hasSceneInstances = (project) => Array.isArray(project?.scenes) && project.scenes.length > 0;

/** Everything a scene instance in a project can hold. */
const INSTANCE_KEYS = ["id", "scene", "sceneVersion", "name", "start", "parameters", "sound", "cues"];
/**
 * Phase 3B.1C: the longest name an instance can carry. A name is what a person calls this use of the scene
 * ("Opening Product Reveal"). It is shown in an editor and in reports and nowhere else: nothing that is drawn,
 * heard or timed reads it, and no id is made from it.
 */
export const INSTANCE_NAME_MAX = 60;
const isInstanceName = (v) => isStr(v) && v.trim().length > 0 && v.length <= INSTANCE_NAME_MAX && !/[\u0000-\u001f\u007f]/.test(v);

/** What a caller that only understands plain projects says when it is handed an unresolved one. */
export const UNRESOLVED_SCENES = "This project holds scene instances that have not been resolved into tracks and clips. Resolve it first (alds/scenes/lib/scene-files.mjs, resolveSceneProject).";

/** "a → b → a" when following scenes-inside-scenes from `def` comes back to a scene already on the way; else null. */
const circle = (def, getScene) => {
  const walk = (d, trail) => {
    for (const inner of list(d.scenes)) {
      const id = isStr(inner?.scene) ? inner.scene : null;
      if (!id) continue;
      if (trail.includes(id)) return [...trail, id].join(" → ");
      let next;
      try {
        next = getScene(id);
      } catch {
        next = undefined;
      }
      const found = isObj(next) ? walk(next, [...trail, id]) : null;
      if (found) return found;
    }
    return null;
  };
  return walk(def, [def.id]);
};

/**
 * Turn the scene instances of a project into ordinary tracks and clips.
 *
 * The host's own tracks come first (drawn on top), then each instance's tracks in the order of the
 * instances: the scene's picture tracks, then one track per sound cue. Ids are `<instance>.<id in the scene>`.
 * A clash of ids is an error; nothing is renamed.
 *
 * @param {object} project a Workbench project; `scenes` is its list of instances (absent or empty: returned as it is)
 * @param {(id: string) => object | undefined} getScene the scene definition of an id (may throw when its file cannot be read)
 * @param {{ generatedSound?: Record<string, { cue: string, file: string, start: number, duration: number }[]> }} [options]
 *   generatedSound: for an instance with "sound": "regenerate", the stems its generator made, on the instance's own timeline
 * @returns {{ ok: false, errors: { code: string, message: string, instance?: string, scene?: string }[] } |
 *   { ok: true, project: object, instances: object[], warnings: string[], pendingSound: object[] }}
 *   pendingSound: instances that asked for new sound and have none yet; their sound is not in `project`.
 */
export function resolveProjectScenes(project, getScene, options = {}) {
  if (!hasSceneInstances(project)) {
    const plain = clone(project);
    if (isObj(plain)) delete plain.scenes;
    return { ok: true, project: plain, instances: [], warnings: [], pendingSound: [] };
  }
  const errors = [];
  const warnings = [];
  const instances = [];
  const pendingSound = [];
  const sceneTracks = [];
  const checked = new Map(); // scene id → { def } | { errors }
  const frame = ["width", "height", "fps"].filter((k) => !isNum(project[k]) || project[k] <= 0);
  if (frame.length) return { ok: false, errors: [err("invalid-project", `The project needs a frame before a scene can be placed in it: ${frame.join(", ")} must be positive numbers.`)] };

  const definition = (id, where) => {
    if (checked.has(id)) return checked.get(id);
    let def;
    let result;
    try {
      def = getScene(id);
    } catch (e) {
      result = { errors: [err("unreadable-scene", `The scene "${id}" could not be read: ${e?.message ?? e}`, { scene: id })] };
    }
    if (!result) {
      if (def === undefined || def === null) result = { errors: [err("unknown-scene", `There is no scene "${id}" in the scene library.`, { scene: id })] };
      else if (isObj(def) && def.id !== id && def.format === SCENE_FORMAT) result = { errors: [err("invalid-scene", `The scene file for "${id}" describes the scene "${def.id}". A scene file is named after its scene's id.`, { scene: id })] };
      else if (isObj(def) && Array.isArray(def.scenes) && def.scenes.length) {
        const ring = circle(def, getScene);
        result = {
          errors: [
            ring
              ? err("circular-scenes", `The scenes refer to each other in a circle: ${ring}.`, { scene: id })
              : err("nested-scenes", `The scene "${id}" contains the scene "${def.scenes.map((s) => (isStr(s?.scene) ? s.scene : "?")).join('", "')}". Scenes inside scenes are not supported in this phase.`, { scene: id }),
          ],
        };
      } else {
        const problems = validateSceneDefinition(def);
        result = problems.length ? { errors: problems } : { def };
      }
    }
    checked.set(id, result);
    return result;
  };

  const seen = new Set();
  for (const [index, instance] of project.scenes.entries()) {
    const at = `Scene instance ${index + 1}`;
    if (!isObj(instance) || !isStr(instance.id) || !INSTANCE_ID.test(instance.id)) {
      const given = isObj(instance) && instance.id !== undefined ? `${show(instance.id)} is not one` : "it has none";
      errors.push(err("invalid-instance", `${at} needs an "id" of letters, digits, hyphens and underscores (no dots or spaces): ${given}.`));
      continue;
    }
    const where = { instance: instance.id };
    const name = `The scene instance "${instance.id}"`;
    if (seen.has(instance.id)) {
      errors.push(err("duplicate-instance-id", `Two scene instances have the id "${instance.id}". Each instance needs an id of its own.`, where));
      continue;
    }
    seen.add(instance.id);
    if (!isStr(instance.scene) || !instance.scene) {
      errors.push(err("invalid-instance", `${name} must name its scene by id ("scene": "<id>"). A scene definition cannot be written into the project.`, where));
      continue;
    }
    const start = instance.start ?? 0;
    const shape = [];
    if (!isInt(start) || start < 0) shape.push(`"start" must be a whole frame, 0 or later`);
    if (instance.parameters !== undefined && !isObj(instance.parameters)) shape.push(`"parameters" must be an object`);
    if (instance.sound !== undefined && instance.sound !== "cues" && instance.sound !== "regenerate") shape.push(`"sound" is "cues" or "regenerate"`);
    if (instance.cues !== undefined && !isObj(instance.cues)) shape.push(`"cues" must be an object`);
    if (instance.sceneVersion !== undefined && !isInt(instance.sceneVersion)) shape.push(`"sceneVersion" must be a whole number`);
    if (instance.name !== undefined && !isInstanceName(instance.name)) shape.push(`"name" must be one line of text, 1 to ${INSTANCE_NAME_MAX} characters`);
    // A setting that is not one of an instance's own would be ignored without a word: the file would open and
    // render as if it were not there. The commonest case has its own sentence: scenes written into an instance.
    if (instance.scenes !== undefined) shape.push("it holds scenes of its own. Scenes inside scenes are not supported in this version");
    const unknown = Object.keys(instance).filter((key) => !INSTANCE_KEYS.includes(key) && key !== "scenes");
    if (unknown.length) shape.push(`it has ${unknown.length === 1 ? "a setting" : "settings"} an instance does not have: ${unknown.map((key) => `"${key}"`).join(", ")}. An instance has: ${INSTANCE_KEYS.join(", ")}`);
    if (shape.length) {
      errors.push(err("invalid-instance", `${name}: ${shape.join("; ")}.`, where));
      continue;
    }
    const found = definition(instance.scene, where);
    if (found.errors) {
      errors.push(...found.errors.map((e) => ({ ...e, ...where })));
      continue;
    }
    const def = found.def;
    if (instance.sceneVersion !== undefined && instance.sceneVersion !== def.version) {
      errors.push(err("scene-version-mismatch", `${name} was made with version ${instance.sceneVersion} of the scene "${def.id}"; the scene library holds version ${def.version}. Check the instance against that version, then set "sceneVersion": ${def.version}.`, { ...where, scene: def.id }));
      continue;
    }
    if (def.width !== project.width || def.height !== project.height || def.fps !== project.fps) {
      errors.push(err("frame-mismatch", `The scene "${def.id}" is made for ${def.width}×${def.height} at ${def.fps} fps; the project is ${project.width}×${project.height} at ${project.fps} fps. A scene is used at the frame it was made for.`, { ...where, scene: def.id }));
      continue;
    }
    const overrides = instance.cues ?? {};
    const cueIds = new Set(list(def.cues).map((c) => c.id));
    const wrongCue = [];
    for (const [id, o] of Object.entries(overrides)) {
      if (!cueIds.has(id)) wrongCue.push(`the scene has no cue "${id}" (it has: ${[...cueIds].join(", ") || "none"})`);
      else if (!isObj(o) || (o.volume !== undefined && !(isNum(o.volume) && o.volume >= 0 && o.volume <= 1)) || (o.offsetFrames !== undefined && !isInt(o.offsetFrames)) || (o.omit !== undefined && typeof o.omit !== "boolean"))
        wrongCue.push(`cue "${id}" takes "volume" (0 to 1), "offsetFrames" (whole frames) and "omit" (true or false)`);
    }
    if (wrongCue.length) {
      errors.push(err("invalid-instance", `${name}: ${wrongCue.join("; ")}.`, where));
      continue;
    }
    const regenerate = instance.sound === "regenerate";
    if (regenerate && !def.soundGenerator) {
      errors.push(err("no-sound-generator", `${name} asks for its sound to be made again, but the scene "${def.id}" names no sound generator.`, { ...where, scene: def.id }));
      continue;
    }

    const r = resolveScene(def, instance.parameters ?? {}, { ...where, scene: def.id }, overrides);
    if (r.errors.length) {
      errors.push(...r.errors);
      continue;
    }
    // the picture: the scene's tracks under the instance's ids, moved to its start
    const pictureOnly = clone(r.tracks);
    const tracks = r.tracks.map((t) => ({ ...t, id: `${instance.id}.${t.id}`, name: `${instance.id} · ${t.name}`, clips: t.clips.map((c) => ({ ...c, id: `${instance.id}.${c.id}`, start: c.start + start })) }));
    // the sound
    let cues = r.cues;
    if (regenerate) {
      const made = options.generatedSound?.[instance.id];
      if (!made) {
        const g = def.soundGenerator;
        const sec = (n) => r.events[n].seconds;
        pendingSound.push({
          instance: instance.id,
          scene: def.id,
          generator: g.id,
          project: { name: `${def.id} · ${instance.id}`, fps: def.fps, width: def.width, height: def.height, tracks: pictureOnly },
          events: { reach: sec(g.events.reach), leave: sec(g.events.leave), hit_frame: r.events[g.events.hit].frame, crack: sec(g.events.crack), glints: g.events.glints.map(sec) },
        });
        cues = [];
      } else {
        const byId = new Map(list(def.cues).map((c) => [c.id, c]));
        cues = [];
        for (const m of list(made)) {
          const cue = byId.get(m?.cue);
          const own = overrides[m?.cue];
          if (!cue || !isPublicPath(m.file) || !isInt(m.start) || m.start < 0 || !isInt(m.duration) || m.duration <= 0) {
            errors.push(err("invalid-generated-sound", `${name}: the sound generator returned something that is not a stem of the scene "${def.id}": ${JSON.stringify(m)}.`, where));
            continue;
          }
          if (own?.omit === true) continue;
          const offset = isInt(own?.offsetFrames) ? own.offsetFrames : 0;
          const startFrame = Math.max(0, m.start + offset);
          const duration = Math.min(m.duration, def.durationInFrames - startFrame);
          if (duration <= 0) continue;
          cues.push({ id: cue.id, label: cue.label ?? cue.id, file: m.file, event: cue.event, eventFrame: r.events[cue.event].frame, offsetFrames: offset, anchor: { seconds: 0, method: "clip-start", status: "authored" }, start: startFrame, duration, inOffset: 0, volume: isNum(own?.volume) ? own.volume : (cue.volume ?? 1), residualMs: 0, anchorFrame: startFrame, sync: "regenerated", notes: ["made again for this instance's timing"] });
        }
      }
    } else {
      const stale = cues.filter((c) => c.sync === "stale");
      for (const c of stale)
        errors.push(
          err(
            "stale-cue",
            `${name}: the sound "${c.id}" (${c.file}) no longer matches the picture, and moving it cannot fix that (${c.notes.join("; ")}). ` +
              (def.soundGenerator ? `Set "sound": "regenerate" on the instance to have its sounds made again for this timing, or leave this one out with "cues": { "${c.id}": { "omit": true } }.` : `Leave it out with "cues": { "${c.id}": { "omit": true } }, or keep the original timing.`),
            { ...where, scene: def.id, cue: c.id },
          ),
        );
      if (stale.length) continue;
      for (const c of cues) if (c.sync === "approximate") warnings.push(`${instance.id}: the sound "${c.id}" starts on its event, but ${c.notes.join("; ")}.`);
    }
    cues = cues.filter((c) => {
      if (c.duration > 0) return true;
      warnings.push(`${instance.id}: the sound "${c.id}" would lie outside the scene and was left out.`);
      return false;
    });
    for (const c of cues)
      tracks.push({ id: `${instance.id}.trk-sfx-${c.id}`, name: `${instance.id} · SFX · ${c.label}`, clips: [soundClip(`${instance.id}.sfx-${c.id}`, c.label, c.file, c.start + start, c.duration, c.inOffset, c.volume)] });
    sceneTracks.push(...tracks);

    const sha = new Map(list(def.cues).map((c) => [c.id, c.sha256]));
    const assets = [];
    for (const p of def.parameters) if (p.type === "image") assets.push({ file: r.values[p.id], kind: "image", parameter: p.id, instance: instance.id });
    for (const c of cues) assets.push({ file: c.file, kind: "sound", cue: c.id, instance: instance.id, ...(c.sync !== "regenerated" && sha.get(c.id) ? { sha256: sha.get(c.id) } : {}) });
    for (const a of list(def.assets)) assets.push({ file: a.file, kind: a.kind ?? "file", instance: instance.id });
    instances.push({
      id: instance.id,
      ...(instance.name !== undefined ? { name: instance.name } : {}),
      scene: def.id,
      sceneVersion: def.version,
      start,
      durationInFrames: def.durationInFrames,
      end: start + def.durationInFrames,
      parameters: r.values,
      events: Object.fromEntries(Object.entries(r.events).map(([k, e]) => [k, { ...e, timelineFrame: e.frame + start }])),
      cues: cues.map((c) => ({ ...c, timelineStart: c.start + start })),
      cards: [...new Set(r.tracks.flatMap((t) => t.clips.map((c) => c.cardId)))],
      sound: regenerate ? "regenerate" : "cues",
      assets,
    });
  }
  if (errors.length) return { ok: false, errors };

  const out = clone(project);
  delete out.scenes;
  out.tracks = [...list(out.tracks), ...sceneTracks];
  for (const [kind, ids] of [["clip", out.tracks.flatMap((t) => list(t?.clips).map((c) => c?.id))], ["track", out.tracks.map((t) => t?.id)]]) {
    const held = new Set();
    for (const id of ids) {
      if (held.has(id)) errors.push(err("duplicate-id", `Two ${kind}s would have the id ${JSON.stringify(id)}. An id that a scene instance gives (<instance>.<id>) must not be used by the project's own ${kind}s.`));
      held.add(id);
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, project: out, instances, warnings, pendingSound };
}

/** One message for the terminal or a dialog. */
/** One problem as a line of a list. A problem of one instance names it, whether or not its message did. */
export const sceneErrorLine = (e) => `• ${e.instance && !e.message.includes(`"${e.instance}"`) ? `Scene instance "${e.instance}": ` : ""}${e.message}`;

export const describeSceneErrors = (errors) => {
  const head = errors.length === 1 ? "This project's scenes could not be resolved:" : `This project's scenes could not be resolved (${errors.length} problems):`;
  return [head, ...errors.map(sceneErrorLine), "Nothing was rendered."].join("\n");
};

/** The cue table printed before a render: what plays where, by which anchor, and how well it fits. */
export const describeSceneSound = (instances) => {
  const lines = [];
  for (const i of instances) {
    lines.push(`scene "${i.id}" (${i.scene} v${i.sceneVersion}), frames ${i.start}–${i.end}:`);
    const ev = Object.entries(i.events).map(([k, e]) => `${k} ${e.timelineFrame}`);
    lines.push(`    events (frame): ${ev.join(" · ")}`);
    for (const c of i.cues)
      lines.push(`    ${c.id.padEnd(12)} frame ${String(c.timelineStart).padStart(4)} +${String(c.duration).padEnd(4)} on ${c.event.padEnd(11)} anchor ${c.anchor.method}/${c.anchor.status}${c.residualMs ? `, ${c.residualMs > 0 ? "+" : ""}${c.residualMs} ms` : ""} · ${c.sync}`);
  }
  return lines.join("\n");
};
