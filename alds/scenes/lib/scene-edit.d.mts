// Types of scene-edit.mjs for the Workbench's TypeScript. The rules are in the .mjs file.
import type { ResolvedInstance, SceneError, SceneInstance } from "./scene-engine.mjs";

/** A parameter of a scene definition, as far as an editor reads it. */
export interface SceneParameter {
  id: string;
  label?: string;
  type: "text" | "number" | "color" | "image";
  default: unknown;
  group?: string;
  help?: string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  multiline?: boolean;
}
type NumberParameter = Pick<SceneParameter, "min" | "max" | "step"> & { min: number; max: number };
type GetScene = (id: string) => unknown;
type WithScenes = { scenes?: SceneInstance[] };

export const MAX_SAMPLES: number;
export function stepOf(p: NumberParameter): number;
export function declaredCount(p: NumberParameter): number;
export function declaredValue(p: NumberParameter, index: number): number;
export function snapToStep(p: NumberParameter, value: number): number;

export function sceneInstance(project: WithScenes, id: string): SceneInstance | undefined;
export function withParameters<P extends WithScenes>(project: P, id: string, patch: Record<string, unknown>, getScene: GetScene): P;
export function withoutParameters<P extends WithScenes>(project: P, id: string): P;
export function withStart<P extends WithScenes>(project: P, id: string, start: number): P;
export function withSound<P extends WithScenes>(project: P, id: string, mode: "cues" | "regenerate"): P;
export function withoutInstance<P extends WithScenes>(project: P, id: string): P;

// Phase 3B.1C: adding, duplicating, naming
type Span = Pick<ResolvedInstance, "id" | "start" | "end">;
type Frame = { width?: number; height?: number; fps?: number };
type Clips = { tracks?: { id?: string; clips?: { id?: string; start: number; duration: number }[] }[] };
export const NAME_MAX: number;
export function newInstanceId(project: WithScenes & Clips, sceneId: string): string;
export function contentEnd(project: Clips, instances: Pick<ResolvedInstance, "end">[]): number;
export function sceneFit(project: Frame, def: unknown): { ok: boolean; reasons: string[] };
export function withNewInstance<P extends WithScenes & Clips>(project: P, def: { id: string; version: number }, start: number): { project: P; id: string };
export function instanceLabel(instance: Pick<SceneInstance, "name" | "scene"> | undefined, def: unknown): string;
export function withName<P extends WithScenes>(project: P, id: string, name: string): P;
export interface Duplicate<P> {
  project: P;
  id: string;
  name: string;
  start: number;
  /** "after": right after its original · "end": that room was taken, so at the end of the commercial's content */
  placed: "after" | "end";
}
export function withDuplicate<P extends WithScenes & Clips>(project: P, id: string, instances: Span[], getScene: GetScene): Duplicate<P> | null;
export interface SceneOverlap {
  /** the other instance */
  id: string;
  from: number;
  to: number;
  frames: number;
  /** the instance that is drawn on top where the two share frames */
  onTop: string;
}
export function overlapsOf(instances: Span[], id: string): SceneOverlap[];

/** ok · approximate (sound follows, inside of some files no longer fits) · picture-only (sound to be made again) · needs-sound (shipped sound cannot follow) · invalid */
export type EditKind = "ok" | "approximate" | "picture-only" | "needs-sound" | "invalid";
export interface EditJudgement {
  kind: EditKind;
  /** sentences for the person at the controls, the most important first */
  reasons: string[];
  /** the scene can have its sound made again by a render */
  canMakeSound: boolean;
  /** sound files whose inside no longer fits exactly */
  approximate: number;
  /** sound files of the instance */
  clips: number;
  errors: SceneError[];
}
export function judgeInstance(instance: SceneInstance | undefined, getScene: GetScene): EditJudgement;
export function judgeProjectInstance(project: WithScenes, id: string, getScene: GetScene): EditJudgement;
export function shippedSoundFits(project: WithScenes, id: string, getScene: GetScene): boolean;

export interface ParameterCompatibility {
  parameter: string;
  /** how many values the parameter declares */
  declared: number;
  /** true: `values` is a spread of the declared values, not all of them */
  sampled: boolean;
  values: number[];
  kinds: EditKind[];
}
export function parameterCompatibility(project: WithScenes, id: string, parameterId: string, getScene: GetScene, limit?: number): ParameterCompatibility;

export function assignLanes(spans: { start: number; end: number }[]): number[];
export function snapStart(start: number, duration: number, edges: number[], tolerance: number): { start: number; snappedTo: number | null };
export function snapEdges(project: { tracks?: { clips?: { start: number; duration: number }[] }[] }, instances: Pick<ResolvedInstance, "id" | "start" | "end">[], id: string, playhead: number): number[];
