// ALDS Phase 3B.1A: what a resolved scene project says to a person. Pure, like scene-engine.mjs: no file
// access, nothing executed, the same answer in Node and in a browser. The render script, the Workbench's
// export server and the editor all read these, so the three say the same thing about the same project.
//
//   unknownSceneCards(...)     cards a scene uses that the library does not have
//   describeSceneAssets(...)   files a scene needs that are missing or are not the files its cues describe
//   describeProjectSound(...)  what can be said about each instance's sound, as five separate statements
//   soundHeadline(...)         the one line worth showing without being asked
import { resolveProjectScenes } from "./scene-engine.mjs";

/**
 * Cards used by resolved scene instances that the library does not have.
 * @param {{ id: string, scene: string, cards: string[] }[]} instances from resolveProjectScenes
 * @param {{ has(id: string): boolean }} known the library's card ids (a Set, or anything that answers has())
 * @returns {{ instance: string, scene: string, cardId: string }[]}
 */
export const unknownSceneCards = (instances, known) =>
  instances.flatMap((i) => i.cards.filter((id) => !known.has(id)).map((cardId) => ({ instance: i.id, scene: i.scene, cardId })));

/** One message for the terminal or the export dialog. */
export const describeUnknownCards = (unknown) =>
  [
    `${unknown.length === 1 ? "A scene uses a card" : "The scenes use cards"} this library does not have:`,
    ...unknown.map((u) => `• "${u.cardId}" in the scene "${u.scene}" (instance "${u.instance}")`),
    "A clip of a card the library lacks draws nothing, so the render would be missing that layer. Correct the cardId in the scene file. Nothing was rendered.",
  ].join("\n");

/** The same finding as errors of the kind resolveProjectScenes returns, one per card. */
export const unknownCardErrors = (unknown) =>
  unknown.map((u) => ({
    code: "unknown-card",
    message: `The card "${u.cardId}" in the scene "${u.scene}" (instance "${u.instance}") is not in this library. A clip of a card the library lacks draws nothing, so that layer would be missing.`,
    instance: u.instance,
    scene: u.scene,
  }));

// ———————————————————————————————————————— files ————————————————————————————————————————

const SAID = {
  missing: "missing",
  "not-a-file": "is a folder, not a file",
  changed: "changed: it is not the sound this cue was timed for, so its anchor and what it assumes may no longer be true",
};

/**
 * Every unusable file, what is wrong with it and what uses it, then what to do about it. No heading and no
 * closing sentence: the caller knows whether an import or a render was stopped.
 * @param {{ file: string, instance: string, parameter?: string, cue?: string, problem: string }[]} problems
 * @returns {string[]}
 */
export const sceneAssetLines = (problems) => {
  const lines = problems.map((p) => `• ${p.file}: ${SAID[p.problem] ?? p.problem}. Used by scene "${p.instance}"${p.parameter ? ` as its ${p.parameter}` : p.cue ? ` for the sound "${p.cue}"` : ""}.`);
  const changed = problems.some((p) => p.problem === "changed");
  const missing = problems.some((p) => p.problem !== "changed");
  return [
    ...lines,
    ...(missing ? ["Paths are inside workbench/public/ (alds/… is alds/public/…). Put the file there, or change the parameter in the project."] : []),
    ...(changed ? ['For a changed sound: restore the file, or measure the new one and update the cue\'s "sha256" and anchor in the scene file.'] : []),
  ];
};

/** One message for the terminal or the export dialog. */
export const describeSceneAssets = (problems) =>
  [`${problems.length === 1 ? "A file a scene needs is" : `${problems.length} files the scenes need are`} not usable:`, ...sceneAssetLines(problems), "Nothing was rendered."].join("\n");

// ———————————————————————————————————————— sound ————————————————————————————————————————
//
// Five statements about the sound of a scene instance. They are easy to run together and they are not the
// same thing (Phase 3B.0 report §5.5; one of them was misreported there):
//
//   clip placement     the frame each sound clip starts on. A retiming moves the clips whose event moved.
//   internal timing    whether what happens inside a file still fits the picture: `sync` of the engine, which
//                      compares what each cue declares (`assumes`) with the events. Arithmetic; no audio is read.
//                      "matching" means the declared assumptions hold. It does not mean the samples are the
//                      ones a generator would make now, and it does not mean anyone listened.
//   mix processing     a scene with a sound generator ships stems that carry one gain and one linked limiter,
//                      set across the mix at the timing they were made for. On another timing every shipped
//                      stem, a "matching" one included, may differ from the stem a regenerated mix would hold.
//                      That is reported here and is deliberately not a reason to call a sound approximate.
//   audio source       the scene's shipped files, files a render made again, or files still to be made.
//   listening approval how many anchors a named person approved. Measured or authored is not approved.

const countBy = (list, key) => list.reduce((n, x) => n + (x === key ? 1 : 0), 0);

/** Where each cue of an instance starts when the scene runs at its default settings; null when that cannot be worked out. */
const defaultStarts = (project, instance, getScene) => {
  const { id, scene, sceneVersion, cues } = instance;
  const alone = { fps: project.fps, width: project.width, height: project.height, tracks: [], scenes: [{ id, scene, sceneVersion, ...(cues ? { cues } : {}) }] };
  const r = resolveProjectScenes(alone, getScene);
  return r.ok ? new Map(r.instances[0].cues.map((c) => [c.id, c.start])) : null;
};

/**
 * What can be said about the sound of each scene instance of a resolved project.
 * @param {object} project the source project (its `scenes` are the instances as written)
 * @param {{ instances: object[], pendingSound: { instance: string }[] }} resolved what resolveProjectScenes returned for it
 * @param {(id: string) => object | undefined} getScene the scene library
 * @returns {object[]} one entry per instance, in the project's order (see scene-report.d.mts, SoundStatus)
 */
export const describeProjectSound = (project, resolved, getScene) => {
  const written = new Map((project.scenes ?? []).map((i) => [i.id, i]));
  const waiting = new Set(resolved.pendingSound.map((p) => p.instance));
  return resolved.instances.map((instance) => {
    const def = getScene(instance.scene);
    const cues = instance.cues;
    const madeAgain = cues.filter((c) => c.sync === "regenerated");
    const source = waiting.has(instance.id) ? "to-be-made" : madeAgain.length ? "made-again" : "shipped";
    const anchors = (source === "shipped" ? cues : []).map((c) => c.anchor.status);
    const declared = (def?.cues ?? []).map((c) => c.anchor?.status);
    const statuses = source === "shipped" ? anchors : declared; // sound made again is still placed by the scene's anchors
    const moved = [];
    const unchanged = [];
    if (source === "shipped") {
      const before = defaultStarts(project, written.get(instance.id) ?? instance, getScene);
      for (const c of cues) {
        const from = before?.get(c.id);
        if (from === undefined || from === c.start) unchanged.push(c.id);
        else moved.push({ cue: c.id, label: c.label, from, to: c.start, delta: c.start - from });
      }
    }
    const approximate = cues.filter((c) => c.sync === "approximate").map((c) => ({ cue: c.id, label: c.label, notes: c.notes }));
    const matching = cues.filter((c) => c.sync === "exact").map((c) => c.id);
    const mix = source !== "shipped" ? "made-again" : !def?.soundGenerator ? "separate-files" : moved.length || approximate.length ? "may-differ" : "as-made";
    return {
      instance: instance.id,
      scene: instance.scene,
      source,
      clips: cues.length,
      placement: { moved, unchanged },
      timing: { matching, approximate, regenerated: madeAgain.map((c) => c.id) },
      mix,
      approval: { approved: countBy(statuses, "approved"), measured: countBy(statuses, "measured"), authored: countBy(statuses, "authored") },
      headline: source === "to-be-made" ? "regenerate" : approximate.length ? "approximate" : mix === "may-differ" ? "mix" : "none",
    };
  });
};

/** How a project whose sound has to be made again is rendered (the editor does not make sound). */
export const RENDER_WITH_NEW_SOUND = "node alds/scripts/render-project.mjs <the exported file>.json";

const MIX_MAY_DIFFER = "The shipped files carry a gain and limiter set for the original timing, so their mix may differ from a regenerated one.";

/** The one line worth showing about an instance's sound without being asked, or null when there is none. */
export const soundHeadline = (status) => {
  const n = status.timing.approximate.length;
  switch (status.headline) {
    case "regenerate":
      return `Scene "${status.instance}": its sound has to be made again for this timing ("sound": "regenerate"), which a render from a terminal does. It is not in this picture.`;
    case "approximate":
      return `Scene "${status.instance}": ${n} of its ${status.clips} sound effect${status.clips === 1 ? "" : "s"} use${n === 1 ? "s" : ""} approximate timing. Regenerate audio for the updated animation. ${MIX_MAY_DIFFER}`;
    case "mix":
      return `Scene "${status.instance}": its sound clips moved with the animation. ${MIX_MAY_DIFFER}`;
    default:
      return null;
  }
};
