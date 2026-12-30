// ALDS: reading a project the editor did not build in this session: a file chosen with Import, or the project
// saved by an earlier session. A project the preview cannot draw must never become the current one. The editor
// saves every change, so such a project would come back blank on every reload.
//
// The check reads; it never rewrites a file. A project written by Export JSON passes through value for value.
// A hand-written file may leave out the neutral clip values (offset 0, speed 1, full opacity, no move); those
// are filled in the copy that opens.
//
// Ids: the editor finds a clip, and a track, by its id. Two clips that share one are selected, changed and
// deleted together, so in the copy that opens every clip has an id no other clip has, and every track an id no
// other track has. The first holder keeps the id; each later one gets `id-2`, `id-3`, … (the first that the
// file does not use anywhere). No clip or track is dropped, and the caller is told what was renamed.
//
// Scenes (Phase 3B.1A): a project may hold scene instances, references to the scenes in alds/scenes/. They are
// checked here (./scenes.ts, with the scene engine) before the project may open, and what opens is the source:
// the references and each instance's settings, never the clips they resolve to. A project whose scenes cannot
// be used is refused with the reason, like any other project the preview could not draw.
import type { ClipData, ProjectData } from "../types";
import { checkScenes, type PinnedScene } from "./scenes";

export type ProjectProblem = "not-a-project" | "no-frame" | "bad-track" | "bad-clip" | "scenes";
/** A clip or track that shared its id with an earlier one and was given a new id. */
export interface IdRepair {
  kind: "clip" | "track";
  from: string;
  to: string;
  /** Where it is, in words: `track “Shots”, clip 2` or `track 2 “Captions”`. */
  at: string;
}
export type ProjectReading =
  | { ok: false; problem: ProjectProblem; detail: string }
  | {
      ok: true;
      project: ProjectData;
      unknownCards: { cardId: string; clips: number }[];
      repairedIds: IdRepair[];
      /** Scene references that named no version and were given the one they were resolved against. */
      pinnedScenes: PinnedScene[];
    };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const stop = (problem: ProjectProblem, detail: string): ProjectReading => ({ ok: false, problem, detail });

/** Clip values a hand-written file may leave out. A value that is present must be a number. */
const NEUTRAL: [keyof ClipData, number][] = [["inOffset", 0], ["speed", 1], ["opacity", 1], ["scale", 1], ["x", 0], ["y", 0]];

/**
 * @param value the parsed JSON
 * @param isKnownCard whether the library has a card with this id (clips of other cards stay on the timeline but draw nothing;
 *   a card a scene uses must be known, or the project is refused)
 * @param getScene the scene library; the Workbench's own unless a test gives another
 */
export const readProjectFile = (value: unknown, isKnownCard: (cardId: string) => boolean, getScene?: (id: string) => unknown): ProjectReading => {
  if (!isObj(value) || !Array.isArray(value.tracks)) return stop("not-a-project", "");
  if (value.scenes !== undefined && !Array.isArray(value.scenes)) return stop("scenes", "• \"scenes\" must be a list of scene instances.");
  const frame = (["width", "height", "fps"] as const).filter((k) => !isNum(value[k]) || (value[k] as number) <= 0);
  if (frame.length) return stop("no-frame", frame.join(", "));

  const taken = new Set<string>();
  for (const t of value.tracks) {
    if (!isObj(t)) continue;
    if (typeof t.id === "string") taken.add(t.id);
    if (Array.isArray(t.clips)) for (const c of t.clips) if (isObj(c) && typeof c.id === "string") taken.add(c.id);
  }
  /** The first of `stem-from`, `stem-(from+1)`, … that nothing in the file holds and nothing here has given out. */
  const firstFree = (stem: string, from: number) => {
    for (let n = from; ; n++) {
      const id = `${stem}-${n}`;
      if (!taken.has(id)) {
        taken.add(id);
        return id;
      }
    }
  };
  const repairedIds: IdRepair[] = [];
  // Clips and tracks are looked up separately, so a clip may share an id with a track; that was always fine.
  const held = { clip: new Set<string>(), track: new Set<string>() };
  /** The id this clip or track opens with: its own if it has one that no earlier one holds. */
  const idFor = (kind: IdRepair["kind"], id: unknown, at: string): string => {
    if (typeof id !== "string" || !id) return firstFree(kind, 1);
    if (!held[kind].has(id)) {
      held[kind].add(id);
      return id;
    }
    const to = firstFree(id, 2);
    repairedIds.push({ kind, from: id, to, at });
    return to;
  };

  const unknown = new Map<string, number>();
  const tracks: ProjectData["tracks"] = [];
  for (const [ti, t] of value.tracks.entries()) {
    if (!isObj(t) || !Array.isArray(t.clips)) return stop("bad-track", `track ${ti + 1}`);
    const trackName = typeof t.name === "string" ? t.name : `Track ${ti + 1}`;
    const clips: ClipData[] = [];
    for (const [ci, c] of t.clips.entries()) {
      const at = `track “${trackName}”, clip ${ci + 1}`;
      if (!isObj(c)) return stop("bad-clip", at);
      const wrong: string[] = [];
      if (typeof c.cardId !== "string" || !c.cardId) wrong.push("cardId");
      if (!isNum(c.start) || c.start < 0) wrong.push("start");
      if (!isNum(c.duration) || c.duration <= 0) wrong.push("duration");
      for (const [k] of NEUTRAL) if (c[k] !== undefined && !isNum(c[k])) wrong.push(k);
      if (isNum(c.speed) && c.speed <= 0) wrong.push("speed");
      if (c.props !== undefined && !isObj(c.props)) wrong.push("props");
      if (wrong.length) return stop("bad-clip", `${at}: ${wrong.join(", ")}`);
      const clip = { ...c } as Obj;
      clip.id = idFor("clip", clip.id, at);
      for (const [k, neutral] of NEUTRAL) if (clip[k] === undefined) clip[k] = neutral;
      if (clip.props === undefined) clip.props = {};
      const cardId = c.cardId as string;
      if (!isKnownCard(cardId)) unknown.set(cardId, (unknown.get(cardId) ?? 0) + 1);
      clips.push(clip as unknown as ClipData);
    }
    tracks.push({ ...t, id: idFor("track", t.id, `track ${ti + 1} “${trackName}”`), name: trackName, clips } as ProjectData["tracks"][number]);
  }
  const project = { ...value, tracks } as unknown as ProjectData;
  let pinnedScenes: PinnedScene[] = [];
  if (project.scenes?.length) {
    // checked on the project as it would open: an id a scene gives must not be held by one of the project's own clips
    const scenes = checkScenes(project, isKnownCard, getScene);
    if (!scenes.ok) return stop("scenes", scenes.detail);
    if (scenes.pinned.length) project.scenes = scenes.scenes;
    pinnedScenes = scenes.pinned;
  }
  return {
    ok: true,
    project,
    unknownCards: [...unknown].map(([cardId, clips]) => ({ cardId, clips })),
    repairedIds,
    pinnedScenes,
  };
};

/** The list shown when scene references were given a version: `zero (alds-can-spin, version 1)`. */
export const listPinnedScenes = (pinned: PinnedScene[]): string => pinned.map((p) => `${p.instance} (${p.scene}, version ${p.version})`).join("; ");

/** The list shown when ids were corrected: `track “Shots”, clip 2 (“c1” → “c1-2”); track 2 “Captions” (“t1” → “t1-2”)`. */
export const listRepairedIds = (repairs: IdRepair[], max = 6): string => {
  const shown = repairs.slice(0, max).map((r) => `${r.at} (“${r.from}” → “${r.to}”)`);
  return repairs.length > max ? `${shown.join("; ")} … +${repairs.length - max}` : shown.join("; ");
};

/** The list shown after Import when some clips will draw nothing: `card-a (2 clips), card-b (1 clip)`. */
export const listUnknownCards = (unknown: { cardId: string; clips: number }[], max = 6): string => {
  const shown = unknown.slice(0, max).map((u) => `${u.cardId} (${u.clips} clip${u.clips === 1 ? "" : "s"})`);
  return unknown.length > max ? `${shown.join(", ")} … +${unknown.length - max}` : shown.join(", ");
};
