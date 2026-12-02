// ALDS: one public/ copy per render.
//
// Remotion's static server refuses to serve symbolic links, and everything under workbench/public/
// is a link, so each render needs public/ copied with its links resolved. The Workbench export,
// alds/scripts/verify-presets.mjs and alds/scripts/render-commercials.mjs used to share one folder
// (workbench/.render-public) and each deleted it on start, so a terminal render could delete the
// files of a Workbench export that was still running. Each render now gets its own folder under
// workbench/.render-tmp/ and removes only that folder. (Upstream scripts/parity.mjs keeps
// .render-public, which nothing else uses any more.)
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";

const STALE_MS = 24 * 3600 * 1000;
// Windows can hold a file open for a moment after the renderer exits (antivirus, indexer);
// rmSync retries EBUSY / EPERM / ENOTEMPTY with these settings.
const RM = { recursive: true, force: true, maxRetries: 5, retryDelay: 200 };

/** Remove folders left behind by renders that were killed more than 24 hours ago. */
const sweep = (tmp) => {
  let names = [];
  try {
    names = readdirSync(tmp);
  } catch {
    return;
  }
  const now = Date.now();
  for (const name of names) {
    const p = path.join(tmp, name);
    try {
      if (now - statSync(p).mtimeMs > STALE_MS) rmSync(p, RM);
    } catch {
      // another process may be removing it at the same time
    }
  }
};

/**
 * Copy `<workbench>/public` (links resolved, UI-only card previews skipped) into a new folder that
 * belongs to this render alone.
 * @param {string} workbenchRoot absolute path of the workbench folder
 * @param {string} label short name for the folder, e.g. "export"
 * @returns {{ dir: string, cleanup: () => void }} throws if the copy fails (the folder is removed first);
 *   cleanup() never throws
 */
export function prepareRenderPublic(workbenchRoot, label) {
  const tmp = path.join(workbenchRoot, ".render-tmp");
  mkdirSync(tmp, { recursive: true });
  sweep(tmp);
  const safe = String(label).replace(/[^\w-]+/g, "-").slice(0, 32) || "render";
  const dir = mkdtempSync(path.join(tmp, `${safe}-`));
  // Never throws: a folder that is still locked after the retries is left for the 24 h sweep, so it
  // can neither fail a finished render nor replace the error of a failed copy.
  const cleanup = () => {
    try {
      rmSync(dir, RM);
    } catch (e) {
      console.warn(`Could not remove ${dir} (${e?.code ?? e?.message ?? e}). It is removed automatically after 24 hours.`);
    }
  };
  try {
    cpSync(path.join(workbenchRoot, "public"), dir, {
      recursive: true,
      dereference: true,
      filter: (src) => path.basename(src) !== "cardpreviews",
    });
  } catch (e) {
    cleanup();
    throw e;
  }
  return { dir, cleanup };
}
