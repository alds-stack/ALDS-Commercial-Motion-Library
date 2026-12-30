#!/usr/bin/env node
// ALDS Phase 3B.1C: the still the Scenes library shows for each scene.
//
// One frame of the scene itself, at the scene's own settings, rendered by alds/scripts/render-project.mjs (the
// same path as every other render) and scaled down to a small JPEG: alds/public/scenes/<scene id>.jpg, which
// the Workbench serves as /alds/scenes/<scene id>.jpg. The frame is the scene file's "posterFrame" (the middle
// of the scene when it names none). The library shows these files and nothing live, so a list of scenes costs
// no WebGL; a scene without a still gets a plain tile with its name.
//
//   node alds/scripts/render-scene-stills.mjs                  every scene in alds/scenes/
//   node alds/scripts/render-scene-stills.mjs alds-can-spin    the ones named
//
// Needs workbench dependencies and ffmpeg. Offline: set REMOTION_BROWSER_EXECUTABLE (see render-project.mjs).
// Run it after a scene's look changes; the stills are committed (two small files), rendered videos never are.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { listScenes, sceneLibrary } from "../scenes/lib/scene-files.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const target = join(repo, "alds", "public", "scenes");
const getScene = sceneLibrary();
const wanted = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const ids = wanted.length ? wanted : listScenes();
const work = mkdtempSync(join(os.tmpdir(), "scene-stills-"));
mkdirSync(target, { recursive: true });
let failed = 0;
for (const id of ids) {
  const def = getScene(id);
  if (!def) {
    console.error(`${id}: no such scene in alds/scenes/`);
    failed++;
    continue;
  }
  const frame = Number.isInteger(def.posterFrame) ? def.posterFrame : Math.floor(def.durationInFrames / 2);
  const project = { name: `still ${id}`, fps: def.fps, width: def.width, height: def.height, background: "#0B0B0C", tracks: [], scenes: [{ id: "still", scene: id, sceneVersion: def.version, start: 0 }] };
  const file = join(work, `${id}.json`);
  const name = `scene-still-${id}`;
  writeFileSync(file, JSON.stringify(project));
  const render = spawnSync(process.execPath, [join(repo, "alds/scripts/render-project.mjs"), file, "--format=still", `--frame=${frame}`, `--name=${name}`], { stdio: ["ignore", "ignore", "inherit"] });
  const png = join(repo, "alds/out/projects", `${name}.png`);
  // 360 pixels wide: twice the width it is shown at in the library, for sharp displays
  const scale = render.status === 0 ? spawnSync("ffmpeg", ["-v", "error", "-y", "-i", png, "-vf", "scale=360:-2:flags=lanczos", "-q:v", "4", join(target, `${id}.jpg`)], { stdio: "inherit" }) : null;
  if (render.status !== 0 || scale?.status !== 0) {
    console.error(`${id}: the still could not be made`);
    failed++;
    continue;
  }
  rmSync(png, { force: true });
  console.log(`${id}: frame ${frame} → alds/public/scenes/${id}.jpg`);
}
rmSync(work, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
