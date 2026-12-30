// Types of scene-engine.mjs for the Workbench's TypeScript. The rules are in the .mjs file; this file only
// names the shapes that cross into typed code.

/** One use of a scene in a project: a reference and the instance's own settings. Never a copy of the scene. */
export interface SceneInstance {
  id: string;
  scene: string;
  sceneVersion?: number;
  /** Phase 3B.1C: what a person calls this use of the scene; one line, 1 to INSTANCE_NAME_MAX characters. Nothing drawn, heard or timed reads it. */
  name?: string;
  /** timeline frame the scene starts on (default 0) */
  start?: number;
  parameters?: Record<string, unknown>;
  /** "cues": the scene's shipped sound files · "regenerate": made again for this instance's timing by a render */
  sound?: "cues" | "regenerate";
  cues?: Record<string, { volume?: number; offsetFrames?: number; omit?: boolean }>;
}

/** The longest name an instance can carry. */
export const INSTANCE_NAME_MAX: number;

export interface SceneError {
  code: string;
  message: string;
  instance?: string;
  scene?: string;
  cue?: string;
  parameter?: string;
  /** the event an "event-out-of-range" or "event-order" error is about */
  event?: string;
  /** "event-order": the event that `event` has to come before */
  before?: string;
}

export interface SceneEvent {
  seconds: number;
  frame: number;
  timelineFrame: number;
}

export interface SceneAnchor {
  seconds?: number;
  sample?: number;
  sampleRate?: number;
  method: string;
  status: "authored" | "measured" | "approved";
}

/** A sound of a resolved instance. `sync` says how well the file's inside fits this timing; it says nothing about listening. */
export interface ResolvedCue {
  id: string;
  label: string;
  file: string;
  event: string;
  eventFrame: number;
  offsetFrames: number;
  anchor: SceneAnchor;
  /** start frame inside the scene */
  start: number;
  /** start frame on the project's timeline */
  timelineStart: number;
  duration: number;
  inOffset: number;
  volume: number;
  residualMs: number;
  anchorFrame: number;
  sync: "exact" | "approximate" | "stale" | "regenerated";
  notes: string[];
}

export interface SceneAsset {
  file: string;
  kind: string;
  instance: string;
  parameter?: string;
  cue?: string;
  sha256?: string;
}

export interface ResolvedInstance {
  id: string;
  /** the instance's own name, when it has one */
  name?: string;
  scene: string;
  sceneVersion: number;
  start: number;
  durationInFrames: number;
  end: number;
  parameters: Record<string, unknown>;
  events: Record<string, SceneEvent>;
  cues: ResolvedCue[];
  cards: string[];
  sound: "cues" | "regenerate";
  assets: SceneAsset[];
}

export interface PendingSound {
  instance: string;
  scene: string;
  generator: string;
  project: unknown;
  events: unknown;
}

export interface PlainClip {
  id: string;
  cardId: string;
  start: number;
  duration: number;
  [key: string]: unknown;
}
export interface PlainTrack {
  id: string;
  name: string;
  hidden?: boolean;
  clips: PlainClip[];
}

export type SceneResolution<P> =
  | { ok: false; errors: SceneError[] }
  | { ok: true; project: Omit<P, "scenes" | "tracks"> & { tracks: PlainTrack[] }; instances: ResolvedInstance[]; warnings: string[]; pendingSound: PendingSound[] };

export const SCENE_FORMAT: string;
export const SCENE_FORMAT_VERSION: number;
export const SCENE_FPS: number;
export const UNRESOLVED_SCENES: string;
export function hasSceneInstances(project: unknown): boolean;
export function validateSceneDefinition(def: unknown): SceneError[];
export function resolveProjectScenes<P extends object>(
  project: P,
  getScene: (id: string) => unknown,
  options?: { generatedSound?: Record<string, { cue: string; file: string; start: number; duration: number }[]> },
): SceneResolution<P>;
/** Phase 3B.1B: one scene with one set of values, asked directly (what resolveProjectScenes works out for an instance). */
export function tryScene(
  def: unknown,
  parameters?: Record<string, unknown>,
  cueOverrides?: Record<string, unknown>,
):
  | { ok: false; errors: SceneError[] }
  | {
      ok: true;
      values: Record<string, unknown>;
      events: Record<string, { seconds: number; frame: number }>;
      cues: ResolvedCue[];
      broken: Record<string, { why: string | null; else: "regenerate" | "approximate"; interval?: string[]; made?: number; now?: number; parameter?: string }[]>;
    };
export function sceneErrorLine(error: SceneError): string;
export function describeSceneErrors(errors: SceneError[]): string;
export function describeSceneSound(instances: ResolvedInstance[]): string;
