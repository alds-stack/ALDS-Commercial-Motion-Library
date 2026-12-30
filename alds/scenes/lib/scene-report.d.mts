// Types of scene-report.mjs for the Workbench's TypeScript.
import type { PendingSound, ResolvedInstance, SceneError } from "./scene-engine.mjs";

export interface UnknownSceneCard {
  instance: string;
  scene: string;
  cardId: string;
}
export function unknownSceneCards(instances: Pick<ResolvedInstance, "id" | "scene" | "cards">[], known: { has(id: string): boolean }): UnknownSceneCard[];
export function describeUnknownCards(unknown: UnknownSceneCard[]): string;
export function unknownCardErrors(unknown: UnknownSceneCard[]): SceneError[];

/** A file a resolved scene needs that cannot be used. */
export interface SceneAssetProblem {
  file: string;
  kind: string;
  instance: string;
  parameter?: string;
  cue?: string;
  problem: "missing" | "not-a-file" | "changed";
}
export function sceneAssetLines(problems: SceneAssetProblem[]): string[];
export function describeSceneAssets(problems: SceneAssetProblem[]): string;

/** What can be said about the sound of one scene instance, as five statements that are not the same thing. */
export interface SoundStatus {
  instance: string;
  scene: string;
  /** audio source: the scene's shipped files · files a render made again · files a render still has to make */
  source: "shipped" | "made-again" | "to-be-made";
  /** sound clips of this instance on the timeline */
  clips: number;
  /** clip placement, counted inside the scene against its default settings */
  placement: { moved: { cue: string; label: string; from: number; to: number; delta: number }[]; unchanged: string[] };
  /** internal timing: what each cue declares, compared with the events. No audio is read. */
  timing: { matching: string[]; approximate: { cue: string; label: string; notes: string[] }[]; regenerated: string[] };
  /** mix processing: "may-differ" = shipped stems on a timing they were not mixed for */
  mix: "as-made" | "may-differ" | "made-again" | "separate-files";
  /** listening approval: anchors by status. Only "approved" means a person listened. */
  approval: { approved: number; measured: number; authored: number };
  /** which one-line warning applies */
  headline: "none" | "approximate" | "mix" | "regenerate";
}
export function describeProjectSound(
  project: object,
  resolved: { instances: ResolvedInstance[]; pendingSound: Pick<PendingSound, "instance">[] },
  getScene: (id: string) => unknown,
): SoundStatus[];
export function soundHeadline(status: SoundStatus): string | null;
export const RENDER_WITH_NEW_SOUND: string;
