// ALDS: reading a project the editor did not build in this session: a file chosen with Import, or the project
// saved by an earlier session. A project the preview cannot draw must never become the current one. The editor
// saves every change, so such a project would come back blank on every reload.
//
// The check reads; it never rewrites a file. A project written by Export JSON passes through value for value.
// A hand-written file may leave out the neutral clip values (offset 0, speed 1, full opacity, no move); those
// are filled in the copy that opens.
import type { ClipData, ProjectData } from "../types";

export type ProjectProblem = "not-a-project" | "no-frame" | "bad-track" | "bad-clip";
export type ProjectReading =
  | { ok: false; problem: ProjectProblem; detail: string }
  | { ok: true; project: ProjectData; unknownCards: { cardId: string; clips: number }[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const stop = (problem: ProjectProblem, detail: string): ProjectReading => ({ ok: false, problem, detail });

/** Clip values a hand-written file may leave out. A value that is present must be a number. */
const NEUTRAL: [keyof ClipData, number][] = [["inOffset", 0], ["speed", 1], ["opacity", 1], ["scale", 1], ["x", 0], ["y", 0]];

/**
 * @param value the parsed JSON
 * @param isKnownCard whether the library has a card with this id (clips of other cards stay on the timeline but draw nothing)
 */
export const readProjectFile = (value: unknown, isKnownCard: (cardId: string) => boolean): ProjectReading => {
  if (!isObj(value) || !Array.isArray(value.tracks)) return stop("not-a-project", "");
  const frame = (["width", "height", "fps"] as const).filter((k) => !isNum(value[k]) || (value[k] as number) <= 0);
  if (frame.length) return stop("no-frame", frame.join(", "));

  const taken = new Set<string>();
  for (const t of value.tracks) {
    if (!isObj(t)) continue;
    if (typeof t.id === "string") taken.add(t.id);
    if (Array.isArray(t.clips)) for (const c of t.clips) if (isObj(c) && typeof c.id === "string") taken.add(c.id);
  }
  const freshId = (prefix: string) => {
    for (let n = 1; ; n++) {
      const id = `${prefix}-${n}`;
      if (!taken.has(id)) {
        taken.add(id);
        return id;
      }
    }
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
      if (typeof clip.id !== "string" || !clip.id) clip.id = freshId("clip");
      for (const [k, neutral] of NEUTRAL) if (clip[k] === undefined) clip[k] = neutral;
      if (clip.props === undefined) clip.props = {};
      const cardId = c.cardId as string;
      if (!isKnownCard(cardId)) unknown.set(cardId, (unknown.get(cardId) ?? 0) + 1);
      clips.push(clip as unknown as ClipData);
    }
    tracks.push({ ...t, id: typeof t.id === "string" && t.id ? t.id : freshId("track"), name: trackName, clips } as ProjectData["tracks"][number]);
  }
  return {
    ok: true,
    project: { ...value, tracks } as unknown as ProjectData,
    unknownCards: [...unknown].map(([cardId, clips]) => ({ cardId, clips })),
  };
};

/** The list shown after Import when some clips will draw nothing: `card-a (2 clips), card-b (1 clip)`. */
export const listUnknownCards = (unknown: { cardId: string; clips: number }[], max = 6): string => {
  const shown = unknown.slice(0, max).map((u) => `${u.cardId} (${u.clips} clip${u.clips === 1 ? "" : "s"})`);
  return unknown.length > max ? `${shown.join(", ")} … +${unknown.length - max}` : shown.join(", ");
};
