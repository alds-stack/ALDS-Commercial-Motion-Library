// ALDS Phase 3B.0: the file side of scenes (Node only). The rules are in scene-engine.mjs, which touches no file.
//
//   sceneLibrary(dir)            scene definitions by id: alds/scenes/<id>.scene.json
//   resolveSceneProject(...)     a project with scene instances → an ordinary project, with its files checked
//   makeSceneSound(...)          for instances that ask for it, run the scene's sound generator into a folder
//                                that belongs to one render, and resolve again with those stems
//   missingSceneAssets(...)      files a resolved scene needs that are missing, or are not the files its cues describe
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describeSceneErrors, hasSceneInstances, resolveProjectScenes } from "./scene-engine.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, "..", "..", "..");
/** Where the shipped scenes are. */
export const SCENES_DIR = path.join(here, "..");
const SCENE_ID = /^[a-z0-9][a-z0-9-]*$/;

/**
 * Scene definitions by id, read from `<dir>/<id>.scene.json` each time they are asked for.
 * @returns {(id: string) => object | undefined} undefined when there is no such scene; throws when its file cannot be read
 */
export const sceneLibrary = (dir = SCENES_DIR) => (id) => {
  if (typeof id !== "string" || !SCENE_ID.test(id)) return undefined; // an id is a name, never a path
  const file = path.join(dir, `${id}.scene.json`);
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (e) {
    if (e?.code === "ENOENT") return undefined;
    throw new Error(`${file}: ${e?.message ?? e}`);
  }
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${file} is not valid JSON (${e.message})`);
  }
};

/** The ids of the scenes in a folder. */
export const listScenes = (dir = SCENES_DIR) =>
  fs
    .readdirSync(dir)
    .filter((n) => n.endsWith(".scene.json"))
    .map((n) => n.slice(0, -".scene.json".length))
    .sort();

export const fileSha256 = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");

/**
 * The files the resolved scenes need (artwork given as a parameter, sound cues, anything the scene lists)
 * that are not usable: missing, not a file, or a sound whose content is not the one its cue was written for.
 * A cue's anchor and its "assumes" describe one particular file; with other content they describe nothing.
 * @param {{ instances: { assets: object[] }[] }} resolved what resolveProjectScenes returned
 * @param {string} publicDir the folder the files are served from (workbench/public, or a render's own copy)
 * @returns {{ file: string, kind: string, instance: string, parameter?: string, cue?: string, problem: "missing" | "not-a-file" | "changed" }[]}
 */
export const missingSceneAssets = (resolved, publicDir) => {
  const problems = [];
  for (const instance of resolved.instances ?? [])
    for (const asset of instance.assets ?? []) {
      const { sha256, ...named } = asset;
      const full = path.join(publicDir, asset.file);
      let stat;
      try {
        stat = fs.statSync(full);
      } catch {
        problems.push({ ...named, problem: "missing" });
        continue;
      }
      if (!stat.isFile()) problems.push({ ...named, problem: "not-a-file" });
      else if (sha256 && fileSha256(full) !== sha256) problems.push({ ...named, problem: "changed" });
    }
  return problems;
};

const SAID = {
  missing: "missing",
  "not-a-file": "is a folder, not a file",
  changed: "changed: it is not the sound this cue was timed for, so its anchor and what it assumes may no longer be true",
};

/** One message for the terminal: every file, what is wrong with it, and what uses it. */
export const describeSceneAssets = (problems) => {
  const lines = problems.map((p) => `• ${p.file}: ${SAID[p.problem] ?? p.problem}. Used by scene "${p.instance}"${p.parameter ? ` as its ${p.parameter}` : p.cue ? ` for the sound "${p.cue}"` : ""}.`);
  const changed = problems.some((p) => p.problem === "changed");
  const missing = problems.some((p) => p.problem !== "changed");
  return [
    `${problems.length === 1 ? "A file a scene needs is" : `${problems.length} files the scenes need are`} not usable:`,
    ...lines,
    ...(missing ? ["Paths are inside workbench/public/ (alds/… is alds/public/…). Put the file there, or change the parameter in the project."] : []),
    ...(changed ? ['For a changed sound: restore the file, or measure the new one and update the cue\'s "sha256" and anchor in the scene file.'] : []),
    "Nothing was rendered.",
  ].join("\n");
};

/**
 * A project that holds scene instances, as an ordinary project (step 1 of 2: the sound that must be made again
 * is listed in `pendingSound` and is not in the project yet; see makeSceneSound).
 * @returns {{ ok: false, message: string, errors?: object[] } | { ok: true, project, instances, warnings, pendingSound }}
 */
export const resolveSceneProject = (project, { scenesDir = SCENES_DIR, publicDir, generatedSound } = {}) => {
  const resolved = resolveProjectScenes(project, sceneLibrary(scenesDir), { generatedSound });
  if (!resolved.ok) {
    // a scene that is not there: say which ones are
    const lines = describeSceneErrors(resolved.errors).split("\n");
    if (resolved.errors.some((e) => e.code === "unknown-scene")) lines.splice(-1, 0, `Scenes in the library (${path.relative(repo, scenesDir) || scenesDir}): ${listScenes(scenesDir).join(", ") || "none"}.`);
    return { ok: false, errors: resolved.errors, message: lines.join("\n") };
  }
  if (publicDir) {
    const problems = missingSceneAssets(resolved, publicDir);
    if (problems.length) return { ok: false, assets: problems, message: describeSceneAssets(problems) };
  }
  return resolved;
};

/** The sound generators a scene can name: an id, and the script that makes the stems. */
const SOUND_GENERATORS = {
  "alds-zero-sfx": path.join(repo, "alds", "scripts", "build-sfx.py"),
};

const pythons = () => [process.env.ALDS_PYTHON, "python3", "python"].filter(Boolean);

/**
 * Where a folder that is about to be made under `root` would really be, when a link on the way leads out of
 * `root`; null when it stays inside. A public/ "copy" that still links to alds/public looks like a private
 * folder and writes into the repository.
 */
const leadsOutside = (root, target) => {
  let existing = target;
  while (!fs.existsSync(existing) && path.dirname(existing) !== existing) existing = path.dirname(existing);
  const real = fs.realpathSync(existing);
  const realRoot = fs.realpathSync(root);
  return real === realRoot || real.startsWith(realRoot + path.sep) ? null : real;
};
const tail = (text, n = 8) => String(text ?? "").trim().split("\n").slice(-n).join("\n");

/**
 * Step 2 of 2: make the sound of the instances that asked for it, then resolve the project again with it.
 * Every file is written under `renderPublic` (the public/ copy of one render) and `workDir`; the committed
 * sound files and project files are not touched, and the stems disappear with the render's copy. A
 * `renderPublic` whose folders are links to the original is refused before anything is written.
 * @param {object} project the source project (with its scene instances)
 * @param {{ pendingSound: object[] }} first what resolveSceneProject returned
 * @param {{ renderPublic: string, workDir: string, scenesDir?: string }} where
 * @returns {{ ok: false, message: string } | { ok: true, project, instances, warnings, generated: object[] }}
 */
export const makeSceneSound = (project, first, { renderPublic, workDir, scenesDir = SCENES_DIR } = {}) => {
  const generatedSound = {};
  const generated = [];
  for (const ask of first.pendingSound) {
    const script = SOUND_GENERATORS[ask.generator];
    if (!script) return { ok: false, message: `The scene "${ask.scene}" names the sound generator "${ask.generator}", which this library does not have (it has: ${Object.keys(SOUND_GENERATORS).join(", ")}). Nothing was rendered.` };
    const prefix = `alds/generated/${ask.instance}`;
    const outDir = path.join(renderPublic, ...prefix.split("/"));
    const projectFile = path.join(workDir, `sound-${ask.instance}.project.json`);
    const eventsFile = path.join(workDir, `sound-${ask.instance}.events.json`);
    const elsewhere = leadsOutside(renderPublic, outDir);
    if (elsewhere)
      return {
        ok: false,
        message:
          `The sound of the scene instance "${ask.instance}" was not made: in ${renderPublic}, the folder for it is behind a link that leads to ${elsewhere}, ` +
          `so the new files would have been written there and not into this render's own copy of public/. Nothing was written. ` +
          `Use a real copy of public/ (workbench/scripts/render-public.mjs makes one; alds/scripts/render-project.mjs does this itself).`,
      };
    fs.mkdirSync(outDir, { recursive: true });
    fs.mkdirSync(workDir, { recursive: true });
    fs.writeFileSync(projectFile, JSON.stringify(ask.project));
    fs.writeFileSync(eventsFile, JSON.stringify(ask.events));
    const argv = [script, "--project", projectFile, "--events", eventsFile, "--out", outDir, "--public-prefix", prefix, "--mix", path.join(workDir, `sound-${ask.instance}.mix.wav`)];
    let run;
    for (const python of pythons()) {
      run = spawnSync(python, argv, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
      if (!run.error) break;
    }
    if (!run || run.error || run.status !== 0)
      return {
        ok: false,
        message:
          `The sound of the scene instance "${ask.instance}" could not be made again (${path.relative(repo, script)}): ${run?.error ? `Python 3 was not found (${run.error.code ?? run.error.message}); set ALDS_PYTHON to its path` : tail(run?.stderr || run?.stdout) || `exit ${run?.status}`}.\n` +
          `It needs Python 3 with numpy. Without it, remove "sound": "regenerate" from the instance and keep the timing its sounds were made for. Nothing was rendered.`,
      };
    let tracks;
    try {
      tracks = JSON.parse(fs.readFileSync(projectFile, "utf8")).tracks.filter((t) => t.id.startsWith("trk-sfx-"));
    } catch (e) {
      return { ok: false, message: `The sound generator ran, but its result could not be read (${e.message}). Nothing was rendered.` };
    }
    generatedSound[ask.instance] = tracks.map((t) => ({ cue: t.id.slice("trk-sfx-".length), file: t.clips[0].props.file, start: t.clips[0].start, duration: t.clips[0].duration }));
    for (const stem of generatedSound[ask.instance]) generated.push({ instance: ask.instance, ...stem, sha256: fileSha256(path.join(renderPublic, stem.file)) });
  }
  const second = resolveSceneProject(project, { scenesDir, publicDir: renderPublic, generatedSound });
  return second.ok ? { ...second, generated } : second;
};

export { hasSceneInstances };
