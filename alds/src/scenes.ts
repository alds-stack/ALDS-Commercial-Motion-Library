// ALDS Phase 3B.1A: the scene definitions the Workbench carries.
//
// The files are the ones in alds/scenes/ that alds/scripts/render-project.mjs reads from disk
// (alds/scenes/lib/scene-files.mjs). A browser cannot list a folder, so each file is imported here by name,
// the way alds/src/projects.ts imports a project file: it is then part of the development Workbench and of
// the production build alike, with no service to start. A test compares this list with the folder, so a scene
// file that is added without a line here fails the build's tests instead of opening from a terminal only.
//
// A definition is data. Nothing in it is executed; alds/scenes/lib/scene-engine.mjs reads it.
import canSpin from "../scenes/alds-can-spin.scene.json";
import hookReveal from "../scenes/alds-hook-reveal.scene.json";

/** A scene definition as its file holds it (the format is checked by the scene engine, not by this type). */
export type AldsSceneFile = { id: string; version: number; name: string } & Record<string, unknown>;

export const ALDS_SCENES: readonly AldsSceneFile[] = [canSpin, hookReveal];
