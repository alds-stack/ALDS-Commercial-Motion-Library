// ALDS Phase 3B.1A: reusable scenes in the editor.
//
// The editor holds the source project: its own tracks, and scene instances as references with each instance's
// settings. That is what the store keeps, saves, exports as JSON and puts in the undo history. This module
// works out the other thing the editor needs, the resolved project: ordinary tracks and clips for the preview,
// and the length of the timeline. It is derived every time from the source and is never stored, so a resolved
// clip cannot find its way into a saved project.
//
// The rules are not here. alds/scenes/lib/scene-engine.mjs resolves, the same code that
// alds/scripts/render-project.mjs and the export server run. This module gives it the scene definitions the
// Workbench carries (alds/src/scenes.ts) and keeps the answer per source project.
import { hasSceneInstances, resolveProjectScenes, sceneErrorLine } from "@alds/scenes/lib/scene-engine.mjs";
import type { ResolvedInstance, SceneError, SceneInstance } from "@alds/scenes/lib/scene-engine.mjs";
import { describeProjectSound, unknownCardErrors, unknownSceneCards } from "@alds/scenes/lib/scene-report.mjs";
import type { SceneAssetProblem, SoundStatus } from "@alds/scenes/lib/scene-report.mjs";
import { ALDS_SCENES, type AldsSceneFile } from "@alds/src/scenes";
import type { ProjectData } from "../types";

const LIBRARY = new Map<string, AldsSceneFile>(ALDS_SCENES.map((def) => [def.id, def]));

/** The ids of the scenes this Workbench has. */
export const sceneIds = (): string[] => [...LIBRARY.keys()].sort();
/** The definition of a scene, or undefined. An id is looked up as a name and nothing else. */
export const sceneDefinition = (id: string): AldsSceneFile | undefined => (typeof id === "string" ? LIBRARY.get(id) : undefined);

/** What the editor shows for a source project. */
export interface SceneView {
  /** false: the scenes could not be resolved (`errors` says why); `project` then draws nothing */
  ok: boolean;
  hasScenes: boolean;
  /** The resolved project: what the preview draws and what lengths are measured on. Without scenes, the source itself. */
  project: ProjectData;
  instances: ResolvedInstance[];
  warnings: string[];
  /** Instances whose sound has to be made again by a render; that sound is not in `project`. */
  pendingSound: string[];
  /** What can be said about each instance's sound, in the order of `instances` (scene-report.mjs). */
  sound: SoundStatus[];
  errors: SceneError[];
}

/** True when a view is a picture whose sound is not all there: it must not be exported as a finished film from here. */
export const needsSoundRender = (view: SceneView): boolean => view.pendingSound.length > 0;

const views = new WeakMap<ProjectData, SceneView>();
/** For a view that could not be resolved: the instances as the project wrote them (what there is to show). */
const sceneSources = new WeakMap<SceneView, unknown[]>();

const withoutScenes = (source: ProjectData): ProjectData => {
  const { scenes: _scenes, ...rest } = source;
  return { ...rest, tracks: [] };
};

/**
 * The resolved view of a source project. Worked out once per project object: the store makes a new object
 * for every change, so the same object always has the same view.
 */
export const sceneView = (source: ProjectData): SceneView => {
  const known = views.get(source);
  if (known) return known;
  let view: SceneView;
  if (!hasSceneInstances(source)) view = { ok: true, hasScenes: false, project: source, instances: [], warnings: [], pendingSound: [], sound: [], errors: [] };
  else {
    const resolved = resolveProjectScenes(source, sceneDefinition);
    view = resolved.ok
      ? {
          ok: true,
          hasScenes: true,
          project: resolved.project as unknown as ProjectData,
          instances: resolved.instances,
          warnings: resolved.warnings,
          pendingSound: resolved.pendingSound.map((p) => p.instance),
          sound: describeProjectSound(source, resolved, sceneDefinition),
          errors: [],
        }
      : // Nothing of a project whose scenes cannot be resolved is drawn: its own tracks alone would look like the commercial.
        { ok: false, hasScenes: true, project: withoutScenes(source), instances: [], warnings: [], pendingSound: [], sound: [], errors: resolved.errors };
  }
  if (!view.ok) sceneSources.set(view, Array.isArray(source.scenes) ? source.scenes : []);
  views.set(source, view);
  return view;
};

/** What the timeline draws for a scene instance: one locked block. */
export interface SceneBlock {
  /** the instance's id in the project */
  id: string;
  scene: string;
  /** the scene's name in the library; the scene id when the library has no such scene */
  name: string;
  version: number | null;
  /** timeline frames */
  start: number;
  duration: number;
  /** row among the scene rows: instances that overlap in time are on different rows */
  lane: number;
  /** "ok" · a sound warning ("approximate", "mix", "regenerate") · "error": the project's scenes cannot be resolved */
  state: "ok" | Exclude<SoundStatus["headline"], "none"> | "error";
}

/** One block per scene instance, in the project's order. */
export const sceneBlocks = (view: SceneView): SceneBlock[] => {
  if (!view.hasScenes) return [];
  const nameOf = (scene: string) => (sceneDefinition(scene) as { name?: string } | undefined)?.name ?? scene;
  if (!view.ok) {
    // nothing is known about lengths: every instance on a row of its own, so none hides another
    const written = (sceneSources.get(view) ?? []) as SceneInstance[];
    return written.map((i, lane) => ({
      id: String(i?.id ?? ""),
      scene: String(i?.scene ?? ""),
      name: nameOf(String(i?.scene ?? "")),
      version: typeof i?.sceneVersion === "number" ? i.sceneVersion : ((sceneDefinition(String(i?.scene ?? "")) as { version?: number } | undefined)?.version ?? null),
      start: typeof i?.start === "number" ? i.start : 0,
      duration: 0,
      lane,
      state: "error",
    }));
  }
  const laneEnds: number[] = [];
  return view.instances.map((i, n) => {
    let lane = laneEnds.findIndex((end) => end <= i.start);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = i.end;
    const headline = view.sound[n]?.headline ?? "none";
    return { id: i.id, scene: i.scene, name: nameOf(i.scene), version: i.sceneVersion, start: i.start, duration: i.durationInFrames, lane, state: headline === "none" ? "ok" : headline };
  });
};

/**
 * The scene instance a resolved clip belongs to, or null. A scene gives its clips the ids `<instance>.<id in the
 * scene>`; the project's own clips can never hold such an id (the engine refuses the clash).
 */
export const sceneOfClip = (source: ProjectData, clipId: string): string | null => {
  const view = sceneView(source);
  if (!view.hasScenes || !view.project.tracks.some((t) => t.clips.some((c) => c.id === clipId))) return null;
  return view.instances.find((i) => clipId.startsWith(`${i.id}.`))?.id ?? null;
};

// ———————————————————————————————————————— opening a project ————————————————————————————————————————

/** A scene reference that did not name its version and was given the one it was resolved against. */
export interface PinnedScene {
  instance: string;
  scene: string;
  version: number;
}
export type SceneCheck =
  | { ok: false; errors: SceneError[]; /** one line per problem, for a dialog */ detail: string }
  | { ok: true; /** the project's instances, each naming its scene's version */ scenes: SceneInstance[]; pinned: PinnedScene[] };

/** The problems of a project's scenes as lines for a dialog. An unknown scene also says which scenes there are. */
export const listSceneErrors = (errors: SceneError[]): string => {
  const lines = errors.map(sceneErrorLine);
  if (errors.some((e) => e.code === "unknown-scene")) lines.push(`Scenes in this Workbench: ${sceneIds().join(", ") || "none"}.`);
  return lines.join("\n");
};

/**
 * The check a project's scenes pass before the project may open: every instance resolves (scene, version,
 * settings, events, frame, sound) and every card its scene uses is in the library. On success the instances
 * come back for the project that opens, each with the version of its scene written into it: a saved reference
 * always says what it was made with, so a later change to the scene cannot reach it unnoticed. A reference
 * that names a version is never moved to another one; a version the library does not hold is an error.
 * @param project the project as it would open (its own clips and tracks already read)
 * @param getScene the scene library (the Workbench's own unless a test gives another)
 */
export const checkScenes = (project: ProjectData, isKnownCard: (cardId: string) => boolean, getScene: (id: string) => unknown = sceneDefinition): SceneCheck => {
  const resolved = resolveProjectScenes(project, getScene);
  const errors = resolved.ok ? unknownCardErrors(unknownSceneCards(resolved.instances, { has: isKnownCard })) : resolved.errors;
  if (!resolved.ok || errors.length) return { ok: false, errors, detail: listSceneErrors(errors) };
  const pinned: PinnedScene[] = [];
  const scenes = (project.scenes ?? []).map((instance, i) => {
    if (instance.sceneVersion !== undefined) return instance;
    const version = resolved.instances[i].sceneVersion;
    pinned.push({ instance: instance.id, scene: instance.scene, version });
    return { ...instance, sceneVersion: version };
  });
  return { ok: true, scenes, pinned };
};

// ———————————————————————————————————————— the files a scene needs ————————————————————————————————————————

/** What `fetch` gives back, as far as this module reads it. */
export interface FileAnswer {
  ok: boolean;
  headers: { get(name: string): string | null };
  arrayBuffer(): Promise<ArrayBuffer>;
}
export type FetchFile = (url: string) => Promise<FileAnswer>;

const sha256 = async (bytes: ArrayBuffer): Promise<string | null> => {
  const subtle = globalThis.crypto?.subtle; // absent on a page that is not served from localhost or over https
  if (!subtle) return null;
  return [...new Uint8Array(await subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
};

/**
 * The files the scenes of a view need (artwork given as a setting, sound files of the cues) that the server
 * this page comes from does not have, or that are not the file a cue was timed for. The list of files is the
 * engine's (`instances[].assets`), the one a render checks on disk (alds/scenes/lib/scene-files.mjs,
 * missingSceneAssets); here each is asked for at its address under public/. A server that answers every
 * address with the page itself (as a development server does for a path it does not know) counts as "missing".
 */
export const missingSceneFiles = async (view: SceneView, fetchFile: FetchFile = (url) => fetch(url, { cache: "no-store" })): Promise<SceneAssetProblem[]> => {
  const assets = view.instances.flatMap((i) => i.assets);
  const files = new Map<string, Promise<{ found: boolean; sha256: string | null }>>();
  const look = (file: string, hash: boolean) => {
    let known = files.get(file);
    if (!known) {
      known = (async () => {
        try {
          const answer = await fetchFile(`/${file.split("/").map(encodeURIComponent).join("/")}`);
          if (!answer.ok || /^text\/html\b/i.test(answer.headers.get("content-type") ?? "")) return { found: false, sha256: null };
          return { found: true, sha256: hash ? await sha256(await answer.arrayBuffer()) : null };
        } catch {
          return { found: false, sha256: null };
        }
      })();
      files.set(file, known);
    }
    return known;
  };
  const problems: SceneAssetProblem[] = [];
  for (const asset of assets) {
    const { sha256: expected, ...named } = asset;
    const got = await look(asset.file, expected !== undefined);
    if (!got.found) problems.push({ ...named, problem: "missing" });
    else if (expected && got.sha256 && got.sha256 !== expected) problems.push({ ...named, problem: "changed" });
  }
  return problems;
};
