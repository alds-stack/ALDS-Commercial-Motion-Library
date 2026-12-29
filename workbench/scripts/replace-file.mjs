// ALDS: replacing a file so that its previous content stays whole.
//
// Shared by the render outputs (render-output.mjs), the audio-start correction (audio-sync.mjs) and the
// records the verify scripts write:
//   - renameWithRetry: a rename that waits out the short locks Windows puts on a file that was just written
//     or is being read (antivirus, the search indexer, a player). On every system a rename onto an existing
//     file replaces it in one step: a reader sees the old file or the new one, never a part of either.
//   - writeFileAtomic: the new content goes to a temporary file beside the target and takes the target's
//     place with one rename, so a write that fails part-way (disk full, process ended) leaves the target as
//     it was.
// No dependency: node:fs only.
import { renameSync, rmSync, writeFileSync } from "node:fs";

/** What a rename or delete fails with while another program has the file open, or a folder is still busy. */
export const LOCKED = new Set(["EPERM", "EBUSY", "EACCES", "ENOTEMPTY"]);
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * Rename, trying again while the file is locked (about 2 s in all by default).
 * @param {string} from
 * @param {string} to
 * @param {{ rename?: typeof renameSync, tries?: number, delayMs?: number }} [options] rename is for tests
 * @returns {Error | null} the error that stayed, or null when the rename succeeded. Never throws.
 */
export function renameWithRetry(from, to, { rename = renameSync, tries = 9, delayMs = 250 } = {}) {
  for (let n = 1; ; n++) {
    try {
      rename(from, to);
      return null;
    } catch (e) {
      if (!LOCKED.has(e?.code) || n >= tries) return e instanceof Error ? e : new Error(String(e));
      sleep(delayMs);
    }
  }
}

/**
 * Write a file so that it changes in one step, or not at all.
 * Throws the error of the step that failed; the target is then unchanged and no temporary file is left.
 * @param {string} file
 * @param {string | Uint8Array} data
 * @param {{ writeFile?: typeof writeFileSync, rename?: typeof renameSync, delayMs?: number }} [options] for tests
 */
export function writeFileAtomic(file, data, { writeFile = writeFileSync, rename = renameSync, delayMs } = {}) {
  const temp = `${file}.${process.pid}.tmp`;
  try {
    writeFile(temp, data);
    const failed = renameWithRetry(temp, file, { rename, delayMs });
    if (failed) throw failed;
  } catch (e) {
    try {
      rmSync(temp, { force: true });
    } catch {
      // still locked: a stray <file>.<pid>.tmp is harmless and is overwritten by the next write from this process id
    }
    throw e;
  }
}
