// ALDS Phase 3B.1A: what the Workbench's export does with a project that holds scene instances.
//
// The editor sends the source project: the references, as it saves them. This server resolves them itself,
// from the scene files on disk and with the functions alds/scripts/render-project.mjs uses, so an export from
// the editor and a render from a terminal draw the same tracks and clips and stop for the same reasons:
//
//   - a scene the library lacks, another version of a scene, a setting outside its range, ids that clash
//     (which is also what happens to a project sent with the clips of its scenes already in its tracks);
//   - artwork or a sound file that is not in public/, or a sound file that is not the one its cue was timed for;
//   - a card a scene uses that this library does not have (its clips would draw nothing).
//
// One thing a render from a terminal does and this server does not: make sound. An instance that asks for
// sound made again for its timing ("sound": "regenerate") resolves to its picture alone. Exported as a film
// from here it would be silent and look finished, so that is refused with the command that does render it.
// The formats that never carry sound (one frame, a PNG sequence) are still exported and say what they are.
// Nothing is put in the place of the sound that is waiting to be made.
//
// What comes back is an ordinary project. Every check and step of the export after this one (missing media,
// WebGL policy and tab count, the output's working folder, the audio-start correction) reads that.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describeUnknownCards, readCardIds, unknownSceneCards } from "../../alds/scenes/lib/card-library.mjs";
import { hasSceneInstances } from "../../alds/scenes/lib/scene-engine.mjs";
import { resolveSceneProject, sceneLibrary } from "../../alds/scenes/lib/scene-files.mjs";
import { RENDER_WITH_NEW_SOUND, describeProjectSound, soundHeadline } from "../../alds/scenes/lib/scene-report.mjs";

const wb = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Export formats whose file carries the project's sound. A request without a format is an MP4. */
const WITH_SOUND = new Set(["mp4", "prores"]);

const refuse = (error) => ({ ok: false, status: 400, error });

/**
 * @param {object} project the project as the editor sent it
 * @param {object} options
 * @param {string} options.publicDir absolute path of workbench/public
 * @param {unknown} [options.format] the export format of the request
 * @param {() => { has(id: string): boolean }} [options.readCards] the ids of the cards the library has (a few seconds: it reads the real registry)
 * @returns {{ ok: true, project: object, scenes: null | { instances: string[], note: string, warning: string } } | { ok: false, status: number, error: string }}
 *   `note` is for the person who exported (sound warnings; "Picture only" for a format without sound);
 *   `warning` is something this server could not check.
 */
export const prepareSceneExport = (project, { publicDir, format, readCards = () => readCardIds(wb) }) => {
  if (!hasSceneInstances(project)) return { ok: true, project, scenes: null };
  const resolved = resolveSceneProject(project, { publicDir });
  if (!resolved.ok) return refuse(/Nothing was rendered/.test(resolved.message) ? resolved.message : `${resolved.message}\nNothing was rendered.`);

  let warning = "";
  let known = null;
  try {
    known = readCards();
  } catch (e) {
    warning = `The cards of the scenes could not be checked against the library (${e?.message ?? e}). A clip of a card the library lacks draws nothing.`;
  }
  const unknown = known ? unknownSceneCards(resolved.instances, known) : [];
  if (unknown.length) return refuse(`${describeUnknownCards(unknown)}\nNothing was rendered.`);

  const waiting = resolved.pendingSound.map((p) => p.instance);
  const named = waiting.map((id) => `"${id}"`).join(", ");
  if (waiting.length && WITH_SOUND.has(typeof format === "string" ? format : "mp4"))
    return refuse(
      [
        `Scene ${named}: ${waiting.length === 1 ? "its sound has" : "their sound has"} to be made again for this timing ("sound": "regenerate"), and the editor does not make sound.`,
        "An export from here would be the picture with that sound missing, so it was stopped. Nothing was rendered.",
        `To render it with its sound: save the project with Export JSON, then run in the repository folder: ${RENDER_WITH_NEW_SOUND}`,
        "A single frame or a PNG sequence can be exported from here: neither carries sound.",
      ].join("\n"),
    );

  const lines = describeProjectSound(project, resolved, sceneLibrary()).map(soundHeadline).filter((line) => line && !/has to be made again/.test(line));
  if (waiting.length) lines.unshift(`Picture only: the sound of scene ${named} is not in this export. It is made by a render from a terminal (${RENDER_WITH_NEW_SOUND}).`);
  return { ok: true, project: resolved.project, scenes: { instances: resolved.instances.map((i) => i.id), note: lines.join(" "), warning } };
};
