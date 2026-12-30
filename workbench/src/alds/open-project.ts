// ALDS Phase 3B.1A: opening a project file (Import). Every check is made before the current project is
// replaced; a file that fails one changes nothing: not the project, not the undo history, not what is saved.
//
//   1. the text is JSON and a project the preview can draw (project-file.ts);
//   2. its scenes, if it has any, resolve with this library: scene, version, settings, events, cards (scenes.ts);
//   3. the files those scenes need are on the server this page comes from (artwork, sound).
// What opens is the source project. The previous project stays one Undo away, as with every Import.
import { sceneAssetLines } from "@alds/scenes/lib/scene-report.mjs";
import { CARDS } from "../cards/registry";
import { t } from "../i18n";
import { useStore } from "../store";
import { listPinnedScenes, listRepairedIds, listUnknownCards, readProjectFile } from "./project-file";
import { missingSceneFiles, sceneView, type FetchFile } from "./scenes";

export interface OpenResult {
  opened: boolean;
  /** What to tell the person, in order: why nothing opened, or what was adjusted in the project that did. */
  messages: string[];
}

/**
 * @param text the content of the chosen file
 * @param fetchFile how a file under public/ is asked for (the browser's fetch unless a test gives another)
 */
export const openProjectText = async (text: string, fetchFile?: FetchFile): Promise<OpenResult> => {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { opened: false, messages: [t("import.invalid")] };
  }
  // ALDS: a file the preview cannot draw is refused with the reason and changes nothing (it used to
  // replace the project and leave the editor blank on every reload)
  const read = readProjectFile(value, (id) => id in CARDS);
  if (!read.ok) return { opened: false, messages: [read.problem === "not-a-project" ? t("import.invalid") : t(`alds.import.${read.problem}` as "alds.import.no-frame", { detail: read.detail })] };
  const view = sceneView(read.project);
  if (view.hasScenes) {
    const missing = await missingSceneFiles(view, fetchFile);
    if (missing.length) return { opened: false, messages: [t("alds.import.sceneFiles", { detail: sceneAssetLines(missing).join("\n") })] };
  }
  useStore.getState().setProject(read.project);
  const messages: string[] = [];
  // ALDS: clips or tracks that shared an id all open, each later one under a new id; say which
  if (read.repairedIds.length) messages.push(t("alds.import.repairedIds", { list: listRepairedIds(read.repairedIds) }));
  if (read.unknownCards.length) messages.push(t("alds.import.unknownCards", { list: listUnknownCards(read.unknownCards) }));
  if (read.pinnedScenes.length) messages.push(t("alds.import.pinnedScenes", { list: listPinnedScenes(read.pinnedScenes) }));
  return { opened: true, messages };
};
