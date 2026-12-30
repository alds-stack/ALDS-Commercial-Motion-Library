// ALDS Phase 3B.1C: putting a commercial together from scenes, inside the editor.
//
//   sceneEntries        what the Scenes library shows: one entry per scene file, every word of it read from the file
//   blankCommercial     an empty portrait project to start from
//   addScene            a new instance of a scene: at the end of the content, at the playhead, or at a frame
//   duplicateScene      a second, independent instance with everything the first one holds
//   renameScene         the name a person gives an instance
//
// The project these work on is the source project: references to scenes, never the clips a scene resolves to.
// The changes themselves are made by alds/scenes/lib/scene-edit.mjs. What is here is the editor's side: every
// change passes the checks a project file passes when it is opened (scenes.ts: the resolver, the cards, the
// files a scene needs) before it becomes the project, and then it is one undo step. A change that fails a
// check changes nothing: not the project, not the undo history, not what is saved.
import { validateSceneDefinition, resolveProjectScenes } from "@alds/scenes/lib/scene-engine.mjs";
import { contentEnd, instanceLabel, overlapsOf, sceneFit, withDuplicate, withName, withNewInstance } from "@alds/scenes/lib/scene-edit.mjs";
import type { SceneOverlap } from "@alds/scenes/lib/scene-edit.mjs";
import { sceneAssetLines } from "@alds/scenes/lib/scene-report.mjs";
import { ALDS_SCENES } from "@alds/src/scenes";
import { CARDS } from "../cards/registry";
import { t } from "../i18n";
import { useStore } from "../store";
import { projectDuration, uid, type ProjectData } from "../types";
import { checkScenes, missingSceneFiles, sceneDefinition, sceneView, type FetchFile, type SceneView } from "./scenes";

type GetScene = (id: string) => unknown;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === "string" ? v : "");
const count = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

// ———————————————————————————————————————— the library ————————————————————————————————————————

/** What the library shows for one scene. All of it comes from the scene's file. */
export interface SceneEntry {
  id: string;
  name: string;
  summary: string;
  version: number;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  seconds: number;
  /** the groups of settings a person can change, in the file's order */
  groups: string[];
  /** how many settings there are, and how many of them are artwork */
  settings: number;
  artwork: number;
  /** how many sounds the scene brings */
  sounds: number;
  /** a render can make the scene's sound again for another timing */
  retimable: boolean;
  /** the scene paints the whole frame: where it lies over another scene, it hides it */
  fillsFrame: boolean;
  /** a still of the scene, by convention next to the library's other files: public/alds/scenes/<id>.jpg */
  thumbnail: string;
  /** why the scene cannot be used (a file that is not a valid scene); empty when it can */
  problems: string[];
}

/** The entry for a scene definition. A definition that is broken still gets an entry, with what is wrong. */
export const sceneEntry = (def: unknown): SceneEntry => {
  const d = isObj(def) ? def : {};
  const id = text(d.id);
  const parameters = list(d.parameters).filter(isObj);
  const fps = count(d.fps);
  const durationInFrames = count(d.durationInFrames);
  return {
    id,
    name: text(d.name) || id,
    summary: text(d.summary),
    version: count(d.version),
    width: count(d.width),
    height: count(d.height),
    fps,
    durationInFrames,
    seconds: fps > 0 ? durationInFrames / fps : 0,
    groups: list(d.groups).filter((g): g is string => typeof g === "string"),
    settings: parameters.length,
    artwork: parameters.filter((p) => p.type === "image").length,
    sounds: list(d.cues).length,
    retimable: d.soundGenerator !== undefined,
    fillsFrame: d.fillsFrame === true,
    thumbnail: `alds/scenes/${id}.jpg`,
    problems: validateSceneDefinition(def).map((e) => e.message),
  };
};

/** Every scene the Workbench carries (alds/src/scenes.ts, written from the files in alds/scenes/). */
export const sceneEntries = (): SceneEntry[] => ALDS_SCENES.map(sceneEntry);

/** Whether a scene can be used in a project's frame, with the reasons in words when it cannot. */
export const sceneFits = (project: ProjectData, sceneId: string, getScene: GetScene = sceneDefinition): { ok: boolean; reasons: string[] } => sceneFit(project, getScene(sceneId));

// ———————————————————————————————————————— a new commercial ————————————————————————————————————————

/** The frame and rate every scene of the library is made for. */
export const COMMERCIAL_FRAME = { width: 1080, height: 1920, fps: 30 } as const;

/**
 * An empty portrait commercial: no clip, no scene, no brand settings. The two tracks are empty; they are there
 * so that a title or a caption can be dropped over the scenes (a project's own tracks are drawn on top of them).
 */
export const blankCommercial = (name?: string): ProjectData => ({
  name: name?.trim() || t("alds.new.defaultName"),
  ...COMMERCIAL_FRAME,
  background: "#0B0B0C",
  tracks: [
    { id: uid("track"), name: t("track.overlays"), clips: [] },
    { id: uid("track"), name: t("track.shots"), clips: [] },
  ],
});

/**
 * Replaces the project with a blank commercial, in one undo step: the previous project is one Undo away.
 * Whether to ask first is the caller's business (the dialog in NewCommercial.tsx asks when there is work to lose).
 */
export const startNewCommercial = (name?: string): void => {
  const s = useStore.getState();
  s.setProject(blankCommercial(name));
  s.setPreview(null);
  s.setPlaying(false);
  s.setPlayhead(0);
};

/**
 * How long the commercial is. `frames` is the content: what is exported. `previewFrames` is what the editor
 * plays, which is longer (it leaves room after the last frame); nothing is ever placed by it.
 */
export const commercialLength = (project: ProjectData): { frames: number; seconds: number; previewFrames: number } => {
  const view = sceneView(project);
  const frames = contentEnd(project, view.instances);
  return { frames, seconds: project.fps > 0 ? frames / project.fps : 0, previewFrames: projectDuration(view.project) };
};

/** The scenes that share frames with an instance, and which of the two is drawn on top. */
export const sceneOverlaps = (view: SceneView, id: string): SceneOverlap[] => (view.ok ? overlapsOf(view.instances, id) : []);

// ———————————————————————————————————————— adding and duplicating ————————————————————————————————————————

export type AddWhere = "end" | "playhead" | { frame: number };
export interface SceneActionOptions {
  /** how a file under public/ is asked for (the browser's fetch unless a test gives another) */
  fetchFile?: FetchFile;
  /** the scene library (the Workbench's own unless a test gives another) */
  getScene?: GetScene;
}
export type SceneOutcome =
  | { ok: true; id: string; start: number; overlaps: SceneOverlap[]; reasons: string[]; name?: string; placed?: "after" | "end" }
  | { ok: false; reasons: string[]; overlaps: SceneOverlap[] };

const refused = (reasons: string[]): SceneOutcome => ({ ok: false, reasons, overlaps: [] });
const isKnownCard = (cardId: string) => cardId in CARDS;

/**
 * The checks between "this is the project it would be" and "this is the project": the ones a project file
 * passes when it is opened. The resolver (scene, version, settings, moments, frame, sound, ids, nesting), the
 * cards the scene uses, and the files the new instance needs on the server this page comes from.
 */
const admit = async (before: ProjectData, next: ProjectData, id: string, options: SceneActionOptions): Promise<string[] | null> => {
  const getScene = options.getScene ?? sceneDefinition;
  const check = checkScenes(next, isKnownCard, getScene);
  if (!check.ok) return [t("alds.library.refused.scenes"), ...check.detail.split("\n")];
  const resolved = resolveProjectScenes(next, getScene);
  const mine = resolved.ok ? resolved.instances.filter((i) => i.id === id) : [];
  const missing = await missingSceneFiles({ instances: mine } as unknown as SceneView, options.fetchFile);
  if (missing.length) return [t("alds.library.refused.files"), ...sceneAssetLines(missing)];
  // the check of the files takes a moment: whatever is open by now is not the project this was worked out for
  if (useStore.getState().project !== before) return [t("alds.library.refused.changed")];
  return null;
};

const done = (next: ProjectData, id: string): SceneOverlap[] | null => {
  const s = useStore.getState();
  if (!s.commitScene(next)) return null;
  useStore.getState().selectScene(id);
  if (useStore.getState().previewItem) useStore.getState().setPreview(null);
  return sceneOverlaps(sceneView(next), id);
};

/**
 * Adds an instance of a scene. "end": right after the last frame of content, which is the end of the last clip
 * or scene and never the end of the padded preview. Nothing that is there is moved or changed; where the new
 * scene shares frames with another one, the answer says so.
 */
export const addScene = async (sceneId: string, where: AddWhere, options: SceneActionOptions = {}): Promise<SceneOutcome> => {
  const getScene = options.getScene ?? sceneDefinition;
  const { project, playhead } = useStore.getState();
  const def = getScene(sceneId);
  const fit = sceneFit(project, def);
  if (!fit.ok) return refused(fit.reasons);
  const start = where === "end" ? contentEnd(project, sceneView(project).instances) : where === "playhead" ? playhead : where.frame;
  const made = withNewInstance(project, def as { id: string; version: number }, start);
  const why = await admit(project, made.project, made.id, options);
  if (why) return refused(why);
  const overlaps = done(made.project, made.id);
  if (!overlaps) return refused([t("alds.library.refused.scenes")]);
  return { ok: true, id: made.id, start: made.project.scenes!.find((i) => i.id === made.id)!.start ?? 0, overlaps, reasons: [] };
};

/**
 * Duplicates an instance: the copy holds what the original holds and shares nothing with it. It goes right
 * after the original when no scene uses those frames, else to the end of the content (`placed` says which).
 */
export const duplicateScene = async (id: string, options: SceneActionOptions = {}): Promise<SceneOutcome> => {
  const getScene = options.getScene ?? sceneDefinition;
  const { project } = useStore.getState();
  const view = sceneView(project);
  if (!view.ok) return refused([t("alds.library.refused.scenes")]);
  const made = withDuplicate(project, id, view.instances, getScene);
  if (!made) return refused([t("alds.library.refused.noInstance")]);
  const why = await admit(project, made.project, made.id, options);
  if (why) return refused(why);
  const overlaps = done(made.project, made.id);
  if (!overlaps) return refused([t("alds.library.refused.scenes")]);
  return { ok: true, id: made.id, start: made.start, overlaps, reasons: [], name: made.name, placed: made.placed };
};

/** Gives an instance a name (an empty one removes it). One undo step; false when nothing changed. */
export const renameScene = (id: string, name: string): boolean => {
  const s = useStore.getState();
  return s.commitScene(withName(s.project, id, name));
};

// ———————————————————————————————————————— what to say about it ————————————————————————————————————————

const secs = (frames: number, fps: number) => (frames / (fps > 0 ? fps : 30)).toFixed(2);
const fillsFrame = (project: ProjectData, id: string): boolean => {
  const instance = project.scenes?.find((i) => i.id === id);
  return !!instance && (sceneDefinition(instance.scene) as { fillsFrame?: unknown } | undefined)?.fillsFrame === true;
};

/**
 * What an instance is called in a sentence: the name a person gave it, in quotes; without one, its scene's name
 * and its id, because two instances of one scene share the scene's name.
 */
export const calledName = (project: ProjectData, id: string): string => {
  const instance = project.scenes?.find((i) => i.id === id);
  if (!instance) return `"${id}"`;
  return typeof instance.name === "string" && instance.name.trim() ? `"${instance.name}"` : `"${instanceLabel(instance, sceneDefinition(instance.scene))}" (${id})`;
};

/**
 * In sentences: the scenes an instance shares frames with, which of the two is drawn on top, and whether the one
 * on top hides the other (a scene that fills the frame does). Empty when it shares no frame.
 */
export const overlapLines = (project: ProjectData, id: string, overlaps: SceneOverlap[] = sceneOverlaps(sceneView(project), id)): string[] => {
  if (!overlaps.length) return [];
  const lines = overlaps.map((o) => {
    const words = { other: calledName(project, o.id), from: o.from, to: o.to, seconds: secs(o.frames, project.fps) };
    const mineOnTop = o.onTop === id;
    return [t(mineOnTop ? "alds.library.overlap.over" : "alds.library.overlap.under", words), fillsFrame(project, o.onTop) ? t(mineOnTop ? "alds.library.overlap.hides" : "alds.library.overlap.hidden", words) : ""].filter(Boolean).join(" ");
  });
  return [...lines, t("alds.library.overlap.keep")];
};

/** What to tell the person after adding or duplicating: where the scene went, then anything it shares frames with; or why nothing happened. */
export const outcomeLines = (kind: "added" | "duplicated", outcome: SceneOutcome, project: ProjectData): string[] => {
  if (!outcome.ok) return outcome.reasons;
  const words = { name: calledName(project, outcome.id), seconds: secs(outcome.start, project.fps), frame: outcome.start };
  const head = kind === "added" ? t("alds.library.added", words) : t(outcome.placed === "end" ? "alds.library.duplicated.end" : "alds.library.duplicated.after", words);
  return [head, ...overlapLines(project, outcome.id, outcome.overlaps)];
};
