// ALDS: where a render keeps its files until they are finished.
//
// A render used to write straight to its final path, with its settings file beside it under a name taken
// from the project. Reproduced with real renders before this was written:
//   - a render killed while its final file was being written left the previous good MP4 as 48 invalid bytes;
//   - a PNG sequence render deleted the previous sequence first, so a refused render slot, a failed render
//     or an interrupted one left no sequence at all, or a part of one;
//   - two project files with the same name shared one settings file (the first render then drew the second
//     project) and one output path, and each removed the other's settings file when it ended.
//
// Now every job works in a folder of its own beside its output, `<output>-rendering/`:
//   - making that folder is the claim on the output: a second job for the same output is refused, by name,
//     while the first one's process is alive (the rule of render-slots.mjs: process id on this machine);
//   - the renderer writes there (`staged`); the job's settings file and anything else it makes go there too;
//   - publish() moves a finished file or folder to its final place. Until then the previous output is
//     untouched, so a refused, failed or interrupted render changes nothing;
//   - release() removes the folder. Only its owner does: a job that lost its folder touches nothing.
// What a killed job left is removed by the next job that claims an output in the same folder, and a
// previous output that such a job had already moved aside is put back first. A folder held from another
// machine, or one without a record of a render, is never removed here.
//
// When the output cannot be replaced (Windows: it is open in another program), the finished render is kept
// beside it as <name>.new.<ext>, or <name>.new-2.<ext>, <name>.new-3.<ext> … (a folder: <name>.new,
// <name>.new-2 …): the first of those names that nothing has and that no render job is writing to. Nothing
// that already has one of those names is deleted or written over; it used to be (keepBeside below).
//
// The folder's name has no dot of its own on purpose: Remotion's CLI (4.0.484) refuses to write a PNG
// sequence into a folder whose path contains a dot anywhere ("cannot have an extension").
//
// Used by alds/scripts/render-project.mjs, render-commercials.mjs, verify-presets.mjs and the Workbench
// export (vite.config.ts). No new dependency: files, folders and rename.
import { randomBytes } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { LOCKED, renameWithRetry } from "./replace-file.mjs";
import { processAlive, withDirLock } from "./render-slots.mjs";

/** Added to an output's path to name the working folder of the job that is rendering it. */
export const WORKING_SUFFIX = "-rendering";
const OWNER = "owner.json";
const PREVIOUS = "previous"; // inside the working folder: the output being replaced, while a folder is swapped
const RM = { recursive: true, force: true, maxRetries: 5, retryDelay: 100 };
// Tokens of the claims this process holds, shared by every copy of this module (Vite re-bundles its config on
// restart). A folder with this process's id whose token is not in here was released but could not be deleted.
const held = (globalThis[Symbol.for("alds.renderOutputs")] ??= new Set());
const reason = (e) => e?.code ?? e?.message ?? String(e);
/** How many names are tried for a render that is kept beside its output: <name>.new, <name>.new-2 … */
const KEPT_NAMES = 999;
/** The n-th name for a render kept beside `to`: `promo.new.mp4`, `promo.new-2.mp4` … (a folder: `seq.new`, `seq.new-2` …). */
const keptName = (to, isFolder, n) => {
  const tag = n === 1 ? ".new" : `.new-${n}`;
  const ext = isFolder ? "" : path.extname(to);
  return path.join(path.dirname(to), `${path.basename(to, ext)}${tag}${ext}`);
};
/** Something has this name: a file, a folder or a link (also a link that points nowhere). In doubt: yes. */
const nameTaken = (p) => {
  try {
    lstatSync(p);
    return true;
  } catch (e) {
    return e?.code !== "ENOENT";
  }
};

const readOwner = (folder) => {
  try {
    const owner = JSON.parse(readFileSync(path.join(folder, OWNER), "utf8"));
    return owner && typeof owner.token === "string" && Number.isInteger(owner.pid) ? owner : null;
  } catch {
    return null;
  }
};

/** "live": a running job's · "abandoned": its job has ended · "unrecorded": no record of a job, not ours to judge. */
const stateOf = (folder) => {
  const owner = readOwner(folder);
  if (!owner) return { kind: "unrecorded" };
  const ended = owner.host === os.hostname() && (owner.pid === process.pid ? !held.has(owner.token) : !processAlive(owner.pid));
  return { kind: ended ? "abandoned" : "live", owner };
};

/**
 * Inside the folder lock: put back what abandoned jobs had moved aside and take their folders out of the
 * way (a rename each). Returns the folders to delete once the lock is released, which can take long.
 */
const clearAbandoned = (dir) => {
  const doomed = [];
  for (const name of readdirSync(dir)) {
    const folder = path.join(dir, name);
    if (/-rendering-abandoned-[0-9a-f]{8}$/.test(name)) {
      doomed.push(folder); // a removal that was itself interrupted
      continue;
    }
    if (!name.endsWith(WORKING_SUFFIX)) continue;
    if (stateOf(folder).kind !== "abandoned") continue; // a live job's, or a folder with no record of a job: not touched
    const final = folder.slice(0, -WORKING_SUFFIX.length);
    const previous = path.join(folder, PREVIOUS);
    try {
      // the job ended between moving the previous output aside and putting the new one in its place
      if (existsSync(previous) && !existsSync(final)) renameSync(previous, final);
      const aside = `${folder}-abandoned-${randomBytes(4).toString("hex")}`;
      renameSync(folder, aside);
      doomed.push(aside);
    } catch {
      // something in it is still open: the next claim in this folder tries again
    }
  }
  return doomed;
};

const describeHolder = (final, folder) => {
  const state = stateOf(folder);
  // its job has ended, yet clearAbandoned() could not move it away: on Windows that means a file in it is open
  if (state.kind === "abandoned")
    return `${folder} was left by a render that has ended, and it could not be removed yet: something in it is still in use (a renderer that is still running, or a program that has one of its files open). Wait until that has finished or close it, then start this render again.`;
  if (state.kind !== "live")
    return `${folder} is in the way: it holds no record of a running render, so it was not touched. Move or delete it, then start this render again.`;
  const o = state.owner;
  const t = new Date(o.started);
  const at = Number.isNaN(t.getTime()) ? "" : `, started ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
  const where = o.host !== os.hostname() ? ` on ${o.host}` : "";
  const from = o.source ? `, from ${o.source}` : "";
  return `Another render is writing ${final}: ${o.label}${from} (process ${o.pid}${where}${at}). Wait until it has finished, then start this render again. If no render is running, delete ${folder}.`;
};

/**
 * Claim one output for one render job and give the job a folder of its own to work in.
 * @param {string} finalPath where the finished file or folder belongs
 * @param {{ label?: string, source?: string, rename?: typeof renameSync, retryDelayMs?: number }} [job]
 *   label and source (e.g. the project file) are shown to a job that is refused this output;
 *   rename and retryDelayMs are for tests (a file that cannot be replaced cannot be staged on every system)
 * @returns {{ ok: false, busy: boolean, message: string } | { ok: true, folder: string, staged: string,
 *   file: (name: string) => string,
 *   publish: (from?: string, to?: string) => { ok: true, path: string } | { ok: false, message: string, kept?: string },
 *   release: () => void }}
 *   Never throws. busy: a live job holds the output. staged: where the renderer must write (same extension as
 *   the output). publish() moves `staged` to the output; publish(from, to) moves another finished file of the
 *   job, such as a contact sheet. When the output could not be replaced, `kept` is where the finished render
 *   was saved instead (absent when it could not be saved either). release() is idempotent.
 */
export function claimOutput(finalPath, { label = "render", source, rename = renameSync, retryDelayMs = 250 } = {}) {
  const final = path.resolve(finalPath);
  const dir = path.dirname(final);
  const folder = `${final}${WORKING_SUFFIX}`;
  const token = randomBytes(8).toString("hex");
  let doomed = [];
  let refusal = null;
  try {
    mkdirSync(dir, { recursive: true });
    refusal = withDirLock(dir, () => {
      doomed = clearAbandoned(dir);
      try {
        mkdirSync(folder);
      } catch (e) {
        if (e?.code !== "EEXIST") throw e;
        return { busy: stateOf(folder).kind === "live", message: describeHolder(final, folder) };
      }
      const record = { pid: process.pid, host: os.hostname(), started: new Date().toISOString(), label: String(label), ...(source ? { source: String(source) } : {}), token };
      try {
        writeFileSync(path.join(folder, OWNER), JSON.stringify(record));
      } catch (e) {
        rmSync(folder, RM); // made a moment ago by this call: without its record it would only be in the way
        throw e;
      }
      held.add(token);
      return null;
    });
  } catch (e) {
    refusal = { busy: false, message: `Could not prepare a working folder for ${final}: ${e?.message ?? e}` };
  }
  for (const gone of doomed) {
    try {
      rmSync(gone, RM);
    } catch {
      // still locked: the next claim in this folder deletes it
    }
  }
  if (refusal) return { ok: false, ...refusal };

  const staged = path.join(folder, `out${path.extname(final)}`);
  const owned = () => readOwner(folder)?.token === token;
  let released = false;
  let keepFolder = false; // it holds the only copy of the previous output
  // Windows keeps a file open for a moment after its writer exits (antivirus, indexer), and a player keeps it
  // open for as long as it shows it: the rename waits out a short lock (replace-file.mjs)
  /** returns the error that stayed, or null */
  const move = (from, to) => renameWithRetry(from, to, { rename, delayMs: retryDelayMs });
  /**
   * The output stays as it was; the finished render is kept under a name of its own beside it.
   * Reproduced before this was rewritten: the name was always <name>.new.<ext> and whatever had it was deleted
   * first, so a second kept render replaced the first, an unrelated export of that name was lost, and when
   * the move then failed nothing was left there at all. Now the name is chosen and taken inside the folder
   * lock that claims use, so two jobs cannot pick the same one, and nothing is ever deleted here.
   */
  const keepBeside = (from, to, isFolder, error) => {
    const why = `${to} could not be replaced (${reason(error)}${LOCKED.has(error?.code) ? ": is it open in another program?" : ""}), so it is unchanged.`;
    let beside = null;
    let failed;
    try {
      failed = withDirLock(path.dirname(to), () => {
        for (let n = 1; n <= KEPT_NAMES; n++) {
          const name = keptName(to, isFolder, n);
          // taken by a file, a folder or a link, or about to be: the output of a render job that holds a claim on it
          if (nameTaken(name) || nameTaken(`${name}${WORKING_SUFFIX}`)) continue;
          beside = name;
          return move(from, name);
        }
        return new Error(`every name up to ${path.basename(keptName(to, isFolder, KEPT_NAMES))} is taken`);
      });
    } catch (e) {
      failed = e instanceof Error ? e : new Error(String(e)); // the folder lock could not be taken
    }
    return failed
      ? { ok: false, message: `${why} The finished render could not be kept either (${reason(failed)}).` }
      : { ok: false, kept: beside, message: `${why} The finished render was kept as ${beside}.` };
  };
  const publish = (from = staged, to = final) => {
    const target = path.resolve(to);
    if (released || !owned()) return { ok: false, message: `This render no longer holds ${folder}, so nothing was published to ${target}.` };
    let isFolder;
    try {
      isFolder = statSync(from).isDirectory();
    } catch {
      return { ok: false, message: `${target} was not written: the render left no output.` };
    }
    let replacesFolder = false;
    try {
      replacesFolder = statSync(target).isDirectory();
    } catch {
      // nothing there yet
    }
    if (!isFolder && !replacesFolder) {
      // a file over a file: one rename, which replaces the previous output in a single step
      const failed = move(from, target);
      return failed ? keepBeside(from, target, false, failed) : { ok: true, path: target };
    }
    if (target !== final) return { ok: false, message: `${target} is a folder: only the job's own output can be one.` };
    // A folder cannot be replaced in one step. The previous one waits inside the working folder until the
    // new one is in place; if this job ends in between, clearAbandoned() puts it back.
    const aside = path.join(folder, PREVIOUS);
    let moved = false;
    if (existsSync(target)) {
      const failed = move(target, aside);
      if (failed) return keepBeside(from, target, isFolder, failed);
      moved = true;
    }
    const failed = move(from, target);
    if (!failed) return { ok: true, path: target };
    if (moved && move(aside, target)) {
      keepFolder = true;
      return { ok: false, message: `${target} could not be replaced (${reason(failed)}), and the previous one could not be put back: it is in ${aside}. Move it back by hand, or start another render here, which does it.` };
    }
    return keepBeside(from, target, isFolder, failed);
  };
  const release = () => {
    if (released) return;
    released = true;
    const mine = owned();
    held.delete(token); // from here on the folder counts as abandoned, should it not be deletable now
    if (!mine || keepFolder) return;
    try {
      rmSync(folder, RM);
    } catch {
      // removed by the next claim in this folder
    }
  };
  return { ok: true, folder, staged, file: (name) => path.join(folder, name), publish, release };
}
