// ALDS Phase 3B.1C: what the parts of the editor tell each other about scenes.
//
// The Scenes library, the timeline, the preview and the top bar are separate panels. This holds the few things
// one of them asks of another: "show the Scenes library", "bring this block into view", "say this under the
// preview", "a scene is being dragged from the library". None of it is the project, and none of it is saved.
//
// The two functions at the end are how every control adds or duplicates a scene (the library's buttons, the
// preview's buttons, a drop on the timeline, the inspector, the timeline's Duplicate button, Ctrl/Command+D):
// one path, so the checks and what is said afterwards are the same from everywhere.
import { create } from "zustand";
import { seekTo } from "../playerRef";
import { useStore } from "../store";
import type { ProjectData } from "../types";
import { addScene, duplicateScene, outcomeLines, type AddWhere, type SceneOutcome } from "./scene-library";

/** What a scene dragged from the library carries (dnd.ts has the clips' own). */
export const SCENE_MIME = "application/x-wb-scene";

export interface SceneNotice {
  tone: "ok" | "warn" | "bad";
  lines: string[];
  /** the project the notice is about: once the project is another one (an edit, Undo), the notice is no longer shown */
  project: ProjectData;
}

interface SceneUi {
  /** counts the requests to show the Scenes library (LibraryPanel follows it) */
  libraryAsked: number;
  askLibrary: () => void;
  /** the block the timeline should bring into view; `n` makes two requests for the same block two requests */
  reveal: { id: string; n: number } | null;
  notice: SceneNotice | null;
  say: (notice: SceneNotice | null) => void;
  /** the scene being dragged from the library: a drag-over cannot read what is dragged, only that something is */
  dragging: { sceneId: string; duration: number } | null;
  setDragging: (dragging: SceneUi["dragging"]) => void;
  /** the "start a new commercial?" question is open */
  newOpen: boolean;
  setNewOpen: (open: boolean) => void;
  /** a scene is being checked before it is added */
  busy: boolean;
}

export const useSceneUi = create<SceneUi>((set) => ({
  libraryAsked: 0,
  askLibrary: () => set((s) => ({ libraryAsked: s.libraryAsked + 1 })),
  reveal: null,
  notice: null,
  say: (notice) => set({ notice }),
  dragging: null,
  setDragging: (dragging) => set({ dragging }),
  newOpen: false,
  setNewOpen: (newOpen) => set({ newOpen }),
  busy: false,
}));

const report = (kind: "added" | "duplicated", outcome: SceneOutcome): SceneOutcome => {
  const s = useStore.getState();
  const tone: SceneNotice["tone"] = !outcome.ok ? "bad" : outcome.overlaps.length || outcome.placed === "end" ? "warn" : "ok";
  useSceneUi.setState((u) => ({
    busy: false,
    notice: { tone, lines: outcomeLines(kind, outcome, s.project), project: s.project },
    reveal: outcome.ok ? { id: outcome.id, n: (u.reveal?.n ?? 0) + 1 } : u.reveal,
  }));
  if (outcome.ok) {
    // the preview shows the new scene's first frame; the player is told once it knows the film's new length
    s.setPlayhead(outcome.start);
    setTimeout(() => seekTo(outcome.start), 60);
  }
  return outcome;
};

/** Adds a scene from any control and says what happened. */
export const addSceneHere = async (sceneId: string, where: AddWhere): Promise<SceneOutcome> => {
  if (useSceneUi.getState().busy) return { ok: false, reasons: [], overlaps: [] };
  useSceneUi.setState({ busy: true });
  return report("added", await addScene(sceneId, where));
};

/** Duplicates a scene from any control and says what happened. */
export const duplicateSceneHere = async (id: string): Promise<SceneOutcome> => {
  if (useSceneUi.getState().busy) return { ok: false, reasons: [], overlaps: [] };
  useSceneUi.setState({ busy: true });
  return report("duplicated", await duplicateScene(id));
};
