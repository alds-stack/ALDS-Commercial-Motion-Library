#!/usr/bin/env node
// Scenes (alds/scenes/, Phase 3B.0): look at what a project made of scenes resolves to, without rendering.
//
//   node alds/scripts/resolve-scenes.mjs --list                                   # the scenes of the library and their parameters
//   node alds/scripts/resolve-scenes.mjs alds/projects/scenes/proof-d-retimed.json            # events and sound cues of each instance
//   node alds/scripts/resolve-scenes.mjs <project.json> --out=<new file.json>     # write the ordinary project it resolves to
//
// --out writes a project without scenes: every instance as plain tracks and clips, which the Workbench can open
// (Import JSON) and export. That copy no longer follows the scene: it is a one-way step. It never writes over a
// file that exists. An instance with "sound": "regenerate" cannot be written this way, because its sounds are
// made for each render and are removed with it.
// The same checks as a render run first: scene files, parameters, timing, and the files the scenes need.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describeSceneSound, hasSceneInstances } from "../scenes/lib/scene-engine.mjs";
import { listScenes, resolveSceneProject, sceneLibrary } from "../scenes/lib/scene-files.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith("--"));
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const fail = (message) => {
  console.error(`resolve-scenes: ${message}`);
  process.exit(1);
};

if (args.includes("--list")) {
  const getScene = sceneLibrary();
  for (const id of listScenes()) {
    const def = getScene(id);
    console.log(`${def.id} (version ${def.version}): ${def.name}. ${def.width}×${def.height}, ${def.fps} fps, ${def.durationInFrames} frames`);
    for (const p of def.parameters) console.log(`    ${p.id.padEnd(16)} ${p.type.padEnd(6)} ${p.type === "number" ? `${p.min} to ${p.max}${p.unit ? ` ${p.unit}` : ""}, ` : ""}default ${JSON.stringify(p.default)}  (${p.label})`);
    console.log(`    events: ${Object.keys(def.events).join(", ")}`);
    console.log(`    sounds: ${(def.cues ?? []).map((c) => `${c.id} on ${c.event}`).join(", ") || "none"}`);
  }
  process.exit(0);
}
if (files.length !== 1) fail("pass one project file, or --list");
let project;
try {
  project = JSON.parse(readFileSync(resolve(files[0]), "utf8"));
} catch (e) {
  fail(`could not read ${files[0]}: ${e.message}`);
}
if (!hasSceneInstances(project)) fail(`${files[0]} holds no scene instances; it is an ordinary project already.`);
const resolved = resolveSceneProject(project, { publicDir: join(repo, "workbench", "public") });
if (!resolved.ok) fail(resolved.message.replace(/\nNothing was rendered\.$/, ""));
console.log(describeSceneSound(resolved.instances));
for (const w of resolved.warnings) console.warn(`resolve-scenes: ${w}`);
for (const p of resolved.pendingSound) console.log(`scene "${p.instance}": its sound is made again at render time (${p.generator}); it is not listed above.`);

const out = option("out");
if (out !== undefined) {
  if (!out) fail("--out needs a file name, e.g. --out=my-project.json");
  if (resolved.pendingSound.length) fail(`an instance with "sound": "regenerate" (${resolved.pendingSound.map((p) => p.instance).join(", ")}) cannot be written as an ordinary project: its sounds exist only during a render. Nothing was written.`);
  const target = resolve(out);
  if (existsSync(target)) fail(`${out} exists already and was not written over. Choose another name.`);
  writeFileSync(target, `${JSON.stringify(resolved.project, null, 2)}\n`);
  console.log(`wrote ${out}: an ordinary project (${resolved.project.tracks.length} tracks). It no longer follows the scene files.`);
}
