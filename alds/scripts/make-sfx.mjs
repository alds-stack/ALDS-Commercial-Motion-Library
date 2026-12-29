#!/usr/bin/env node
// Make sound effects for the Workbench's Sound tab with earshot (https://github.com/Leonxlnx/earshot, MIT),
// run through uv at one reviewed commit. Nothing is installed on your machine's PATH: uv keeps the tool
// in its own cache and this script is the only way it is started. earshot computes each sound on the CPU
// from models of public-domain (CC0) recordings; no audio model, no network call, no account.
//
//   node alds/scripts/make-sfx.mjs                                       # the 17-sound "film" kit → alds/public/sfx/film/
//   node alds/scripts/make-sfx.mjs --set ui                              # 17 interface sounds     → alds/public/sfx/ui/
//   node alds/scripts/make-sfx.mjs "a paper slide" --name card-slide     # one sound → alds/public/sfx/custom/card-slide.wav
//   node alds/scripts/make-sfx.mjs "a whoosh" --name w2 --seed 2 --dur 0.6   # another take, another length (seconds)
//   node alds/scripts/make-sfx.mjs "a paper slide" --name card-slide --sound slide/paper   # one of the "also:" alternatives
//
// Name the sound itself ("a paper slide", "a soft whoosh", "a camera shutter"); words about the product or the
// scene choose nothing. Files are 48 kHz stereo WAV and show up under Sound → Project audio.
// Needs uv (https://docs.astral.sh/uv/). The first run downloads earshot's Python packages (about 400 MB) into uv's cache.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

/** The one earshot this library runs. Reviewed at this commit (release 1.0.0); see alds/docs/evidence/sfx-earshot.md. */
export const EARSHOT = {
  repo: "https://github.com/Leonxlnx/earshot",
  commit: "7a7f7c5c70d4a763a1eca4b3666af7c77e313f97",
  version: "1.0.0",
  python: "3.12",
};
/** earshot's ready-made sets offered here: motion-design sounds and interface sounds. */
export const SETS = ["film", "ui"];

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const sfxRoot = join(repo, "alds", "public", "sfx");

/**
 * Read the command line. Throws an Error whose message is meant for the person at the terminal.
 * @param {string[]} argv
 * @returns {{mode: "set", set: string} | {mode: "one", want: string, name: string, seed?: number, dur?: number, sound?: string}}
 */
export const parseArgs = (argv) => {
  const words = [];
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { words.push(a); continue; }
    const [key, inline] = a.slice(2).split(/=(.*)/s);
    if (!["set", "name", "seed", "dur", "sound"].includes(key)) throw new Error(`unknown option --${key} (this script takes --set, --name, --seed, --dur and --sound)`);
    const value = inline ?? argv[++i];
    if (value === undefined) throw new Error(`--${key} needs a value`);
    opt[key] = value;
  }
  if (words.length > 1) throw new Error(`one sound at a time: put the words in quotes, e.g. "a paper slide" (got ${words.length} separate arguments)`);
  if (!words.length) {
    if (["name", "seed", "dur", "sound"].some((k) => opt[k] !== undefined)) throw new Error("--name, --seed, --dur and --sound go with a sound in words; a set takes none of them");
    const set = opt.set ?? "film";
    if (!SETS.includes(set)) throw new Error(`--set must be one of: ${SETS.join(", ")}`);
    return { mode: "set", set };
  }
  if (opt.set !== undefined) throw new Error("give either a sound in words or --set, not both");
  const name = opt.name ?? "";
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(name))
    throw new Error('a sound in words needs --name: the file name without ".wav", lower-case letters, digits, - and _ (e.g. --name card-slide)');
  const plan = { mode: "one", want: words[0], name };
  if (opt.seed !== undefined) {
    if (!/^\d{1,6}$/.test(opt.seed)) throw new Error("--seed is a whole number (0, 1, 2 …): another take of the same sound");
    plan.seed = Number(opt.seed);
  }
  if (opt.dur !== undefined) {
    const dur = Number(opt.dur);
    if (!(dur > 0 && dur <= 120)) throw new Error("--dur is a length in seconds, above 0 and up to 120");
    plan.dur = dur;
  }
  if (opt.sound !== undefined) {
    if (!/^[a-z0-9_]+\/[a-z0-9_]+$/.test(opt.sound)) throw new Error('--sound is one of earshot\'s design ids, as its "also:" line prints them (e.g. --sound slide/paper)');
    plan.sound = opt.sound;
  }
  return plan;
};

/**
 * The arguments for `uv`: run earshot from the pinned commit in uv's own environment.
 * @param {ReturnType<typeof parseArgs>} plan
 * @param {string} out the folder (set) or the file (one sound) to write
 */
export const uvArgs = (plan, out) => {
  const head = ["tool", "run", "--python", EARSHOT.python, "--from", `earshot @ git+${EARSHOT.repo}@${EARSHOT.commit}`, "earshot"];
  if (plan.mode === "set") return [...head, "make", "--set", plan.set, "-o", out, "--format", "wav"];
  const tail = ["make", plan.want, "-o", out, "--json"];
  if (plan.seed !== undefined) tail.push("--seed", String(plan.seed));
  if (plan.dur !== undefined) tail.push("--dur", String(plan.dur));
  if (plan.sound !== undefined) tail.push("--sound", plan.sound);
  return [...head, ...tail];
};

const fail = (message, code = 1) => {
  console.error(`make-sfx: ${message}`);
  process.exit(code);
};

/** Run uv. stdout is captured when `capture` is set (earshot's JSON answer); uv's own progress always goes to the terminal. */
const uv = (argv, capture) => {
  // EARSHOT_OFFLINE: earshot's own switch against any model download. Making sounds needs none; this keeps it so.
  const r = spawnSync("uv", argv, {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, EARSHOT_OFFLINE: "1" },
    stdio: ["ignore", capture ? "pipe" : "inherit", "inherit"],
  });
  if (r.error?.code === "ENOENT")
    fail("this step needs uv, which was not found. Install it from https://docs.astral.sh/uv/ and run the command again. uv keeps earshot in its own cache; nothing else is added to your machine.", 2);
  if (r.error) fail(`could not start uv: ${r.error.message}`, 2);
  if (r.status !== 0) fail(`earshot stopped with an error (exit ${r.status}); the lines above say why. No sound was added.`);
  return r.stdout ?? "";
};

const makeSet = (plan) => {
  const dir = join(sfxRoot, plan.set);
  mkdirSync(dir, { recursive: true });
  uv(uvArgs(plan, dir), false);
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  const bad = manifest.sounds.filter((s) => s.ok !== true || !existsSync(join(dir, s.file)));
  // Where this kit came from, next to earshot's own manifest.json (design, length and loudness of each file).
  writeFileSync(
    join(dir, "source.json"),
    JSON.stringify({ tool: "earshot", repository: EARSHOT.repo, commit: EARSHOT.commit, version: EARSHOT.version, command: `earshot make --set ${plan.set} --format wav` }, null, 2) + "\n",
  );
  if (bad.length) fail(`${bad.length} sound(s) did not pass earshot's check and should not be used: ${bad.map((s) => s.file).join(", ")}`);
  return { dir, count: manifest.sounds.length };
};

const makeOne = (plan) => {
  const dir = join(sfxRoot, "custom");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${plan.name}.wav`);
  const part = join(dir, `${plan.name}.part.wav`); // an existing sound of this name is replaced only by a take that passed
  let answer;
  try {
    const stdout = uv(uvArgs(plan, part), true);
    try {
      answer = JSON.parse(stdout.slice(stdout.indexOf("{")));
    } catch {
      fail(`could not read earshot's answer:\n${stdout.trim().slice(0, 600)}`);
    }
    // earshot's lines, naming the file you get and this script's option instead of earshot's own
    console.log(String(answer.summary ?? "").split(`${plan.name}.part.wav`).join(`${plan.name}.wav`).split("Name one with sound=<id>").join("Take one with --sound <id>"));
    const take = answer.takes?.[0];
    if (!take?.checks?.ok || !existsSync(part))
      fail(`this take did not pass earshot's check (${(take?.checks?.warnings ?? []).join("; ") || "no file written"}). Nothing was added; try another take with --seed ${(plan.seed ?? 0) + 1}.`);
    renameSync(part, file);
    // What made this sound, so it can be made again: the words, the design earshot chose and its measurements.
    writeFileSync(
      join(dir, `${plan.name}.json`),
      JSON.stringify(
        {
          file: `${plan.name}.wav`, want: plan.want, sound: answer.sound, seed: take.seed, dur_s: take.dur_s, peak_dbfs: take.peak_dbfs, lufs_max: take.lufs_max,
          also: answer.also ?? [], tool: "earshot", commit: EARSHOT.commit,
        },
        null,
        2,
      ) + "\n",
    );
  } finally {
    rmSync(part, { force: true });
  }
  return { dir, count: 1 };
};

const main = () => {
  let plan;
  try {
    plan = parseArgs(process.argv.slice(2));
  } catch (e) {
    fail(e.message, 2);
  }
  const { dir, count } = plan.mode === "set" ? makeSet(plan) : makeOne(plan);
  // Refresh the Workbench's list of project files, so the Sound tab shows the new sounds (a running editor reloads itself).
  const gen = join(repo, "workbench", "scripts", "gen-index.mjs");
  const listed = existsSync(gen) && spawnSync(process.execPath, [gen], { cwd: join(repo, "workbench"), stdio: "ignore" }).status === 0;
  console.log(`make-sfx: ${count} sound${count === 1 ? "" : "s"} in ${relative(repo, dir).split("\\").join("/")}/`);
  console.log(listed ? "Open the Workbench → Sound → Project audio, and drag a sound onto the timeline." : "Restart the Workbench (npm run dev in workbench/) to see them under Sound → Project audio.");
};

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
