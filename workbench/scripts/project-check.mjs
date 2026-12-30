// ALDS: checks made on a project before a render starts, shared by the Workbench export (vite.config.ts)
// and alds/scripts/render-project.mjs.
//
// A sound, video or image clip whose file is not in workbench/public/ used to fail the export part-way
// with a download error naming a localhost address. It is now reported before anything renders, by file
// and track, so a project moved from another machine says which files it still needs.
// (ALDS presets check their own image fields at render time and name the field.)
import { statSync } from "node:fs";
import path from "node:path";

/** Upstream media cards: `props.file` is a path inside workbench/public/. */
export const MEDIA_CARDS = Object.freeze({ "audio-clip": "sound", "video-clip": "video", "image-clip": "image" });

const isFile = (p) => {
  try {
    return statSync(p).isFile(); // follows the links in workbench/public/
  } catch {
    return false;
  }
};

/**
 * Media clips whose file cannot be used. Tolerates any JSON: a project without tracks has none.
 * @param {unknown} project a Workbench project
 * @param {string} publicDir absolute path of workbench/public
 * @returns {{ file: string, kind: string, track: string, problem: "missing" | "outside" }[]} one entry per file
 */
export function missingMediaFiles(project, publicDir) {
  const out = new Map();
  const tracks = Array.isArray(project?.tracks) ? project.tracks : [];
  for (const track of tracks) {
    if (!track || track.hidden || !Array.isArray(track.clips)) continue; // a hidden track is not rendered
    for (const clip of track.clips) {
      const kind = MEDIA_CARDS[clip?.cardId];
      const file = clip?.props?.file;
      if (!kind || typeof file !== "string" || !file.trim() || out.has(file)) continue;
      const abs = path.resolve(publicDir, file);
      const inside = abs.startsWith(path.resolve(publicDir) + path.sep) && !path.isAbsolute(file) && !/^[a-z][a-z0-9+.-]*:/i.test(file);
      if (!inside) out.set(file, { file, kind, track: String(track.name ?? track.id ?? ""), problem: "outside" });
      else if (!isFile(abs)) out.set(file, { file, kind, track: String(track.name ?? track.id ?? ""), problem: "missing" });
    }
  }
  return [...out.values()];
}

/** One message for the export dialog or the terminal. */
export function describeMissingMedia(missing) {
  const shown = missing.slice(0, 6).map((m) => `• ${m.file} (${m.kind}${m.track ? `, track "${m.track}"` : ""})${m.problem === "outside" ? ": not a path inside workbench/public/" : ""}`);
  const more = missing.length > shown.length ? [`… and ${missing.length - shown.length} more`] : [];
  const head = missing.length === 1 ? "This project uses a file that is not in workbench/public/:" : `This project uses ${missing.length} files that are not in workbench/public/:`;
  return [head, ...shown, ...more, "Nothing was rendered. Put the files back at those paths (uploads live in workbench/public/uploads/), or pick them again in the clip, then export again."].join("\n");
}
