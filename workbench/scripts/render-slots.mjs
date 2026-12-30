// ALDS: WebGL render policy — one browser tab, and no render jobs overlapping a WebGL render.
//
// WebGL (Three.js) cards render reliably but heavily. On the reference Windows PC a render split
// across several browser tabs peaked at 1.6–2.5 GB of render processes (about 1 GB with one tab), and
// multi-tab output differed run to run by 1/255 on a few pixels while one-tab renders repeated exactly.
// So:
//   - a project that contains a WebGL card renders in ONE browser tab; ALDS_WEBGL_CONCURRENCY=2 opts
//     into two, never more (webglConcurrency). DOM-only projects keep their normal concurrency.
//   - a WebGL render starts only when no other tracked render is running, and no tracked render starts
//     while a WebGL render is running. DOM-only renders may still run side by side, as before.
// Tracked renders: the Workbench export (vite.config.ts), alds/scripts/verify-presets.mjs,
// alds/scripts/render-commercials.mjs and alds/scripts/verify-pilot-exports.mjs. Each live job is one JSON
// file ({ pid, label, webgl, started, host }) in one registry folder for the whole machine (renderSlotsDir():
// <system temp folder>/alds-render-slots, or ALDS_RENDER_SLOTS_DIR), so renders started from different
// checkouts of this repository see each other. Files are checked and written inside a mkdir lock so two
// processes cannot both see a free slot. Entries whose process has ended (or that are older than 6 hours,
// in case a process id was reused) are removed by the next caller. A CLI render waits up to 30 minutes for
// its slot (ALDS_RENDER_SLOT_WAIT_SECONDS changes that). Browser security settings are never changed (no
// software-GL / SwiftShader flags).
import { randomBytes } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { UNRESOLVED_SCENES, hasUnresolvedScenes } from "./project-check.mjs";

/** Cards that draw with WebGL (`alds: { webgl: true }`); test-platform.mjs checks it against the presets. */
export const WEBGL_CARD_IDS = Object.freeze(["alds-pack-label-wrap", "x-alds-webgl-probe"]);
export const WEBGL_CONCURRENCY_ENV = "ALDS_WEBGL_CONCURRENCY";
export const RENDER_SLOTS_DIR_ENV = "ALDS_RENDER_SLOTS_DIR";
export const RENDER_SLOT_WAIT_ENV = "ALDS_RENDER_SLOT_WAIT_SECONDS";

const LOCK_STALE_MS = 5_000; // the lock covers a few small file operations; older means its holder died
const LOCK_WAIT_MS = 6_000;
const ENTRY_MAX_AGE_MS = 6 * 3600 * 1000;
const RM = { recursive: true, force: true, maxRetries: 5, retryDelay: 100 };
// Slot files this process holds, shared by every copy of this module (Vite re-bundles its config on
// restart). An entry with this process's id that is not in here was released but could not be deleted.
const held = (globalThis[Symbol.for("alds.renderSlots")] ??= new Set());
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const list = (v) => (Array.isArray(v) ? v : []);

/** The registry folder, shared by every checkout on this machine (per user account: the system temp folder).
 *  ALDS_RENDER_SLOTS_DIR moves it, e.g. for tests; every render process must then see the same value. */
export const renderSlotsDir = (env = process.env) => {
  const dir = String(env[RENDER_SLOTS_DIR_ENV] ?? "").trim();
  return dir ? path.resolve(dir) : path.join(os.tmpdir(), "alds-render-slots");
};

/** How long a CLI render waits for its slot: ALDS_RENDER_SLOT_WAIT_SECONDS (a positive number), else 30 min. */
export const slotWaitMs = (env = process.env) => {
  const s = Number(String(env[RENDER_SLOT_WAIT_ENV] ?? "").trim() || NaN);
  return Number.isFinite(s) && s > 0 ? s * 1000 : 30 * 60_000;
};

/** True when any clip of a Workbench project (or ALDS commercial) uses a WebGL card. */
export const projectUsesWebgl = (project) => {
  // ALDS scenes: the cards of a scene instance are in its scene file, not in project.tracks. Answering "no
  // WebGL" for a project that was not resolved would start a several-tab render of a 3D scene.
  if (hasUnresolvedScenes(project)) throw new Error(UNRESOLVED_SCENES);
  return list(project?.tracks).some((t) => list(t?.clips).some((c) => WEBGL_CARD_IDS.includes(c?.cardId)));
};

/** Browser tabs for a WebGL render: 1, or 2 with ALDS_WEBGL_CONCURRENCY=2. Pure: the caller prints `warning`. */
export const webglConcurrency = (env = {}) => {
  const raw = String(env[WEBGL_CONCURRENCY_ENV] ?? "").trim();
  const n = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!raw || n === 1) return { concurrency: 1 };
  if (n === 2) return { concurrency: 2 };
  if (n > 2) return { concurrency: 2, warning: `${WEBGL_CONCURRENCY_ENV}=${raw} is above the WebGL limit of 2 browser tabs; using 2` };
  return { concurrency: 1, warning: `ignoring ${WEBGL_CONCURRENCY_ENV}="${raw}" (expected 1 or 2); WebGL renders use 1 browser tab` };
};

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e?.code === "EPERM"; // exists, owned by someone else
  }
};

/** mkdir-based lock around `fn`; a lock older than LOCK_STALE_MS is moved aside (rename is atomic). */
const withLock = (dir, fn) => {
  const lock = path.join(dir, ".lock");
  const deadline = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch (e) {
      if (e?.code === "ENOENT") mkdirSync(dir, { recursive: true });
      else if (e?.code !== "EEXIST") throw e;
    }
    let age = 0;
    try {
      age = Date.now() - statSync(lock).mtimeMs;
    } catch {
      continue; // released meanwhile
    }
    if (age > LOCK_STALE_MS) {
      const aside = `${lock}-stale-${randomBytes(4).toString("hex")}`;
      try {
        renameSync(lock, aside);
        rmSync(aside, RM);
      } catch {
        // another process recovered it first
      }
      continue;
    }
    if (Date.now() > deadline) throw new Error(`the lock folder ${lock} stays taken; if no render is starting, delete it`);
    sleep(20);
  }
  try {
    return fn();
  } finally {
    try {
      rmSync(lock, RM);
    } catch {
      // left for the stale-lock recovery above
    }
  }
};

// ALDS Phase 3A.1: the same process check and folder lock guard each render's output (render-output.mjs)
export { alive as processAlive, withLock as withDirLock };

/** Live entries in `dir`; removes the ones whose process has ended. Call inside the lock. */
const liveEntries = (dir) => {
  const now = Date.now();
  const host = os.hostname();
  const live = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json")) continue;
    const file = path.join(dir, name);
    let e = null;
    try {
      e = JSON.parse(readFileSync(file, "utf8"));
    } catch (err) {
      if (err?.code === "ENOENT") continue; // released meanwhile
    }
    const stale =
      !e ||
      !Number.isInteger(e.pid) ||
      !(now - Date.parse(e.started) <= ENTRY_MAX_AGE_MS) ||
      (e.host === host && (e.pid === process.pid ? !held.has(name) : !alive(e.pid)));
    if (!stale) live.push({ ...e, file });
    else {
      try {
        rmSync(file, RM);
      } catch {
        // retried by the next caller
      }
    }
  }
  return live;
};

const describe = (h) => {
  const t = new Date(h.started);
  const at = Number.isNaN(t.getTime()) ? "" : `, started ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
  const where = h.host && h.host !== os.hostname() ? ` on ${h.host}` : "";
  return `${h.label} (${h.webgl ? "WebGL, " : ""}process ${h.pid}${where}${at})`;
};
const reasonFor = (webgl) =>
  webgl
    ? "this project contains a WebGL card, and WebGL renders run alone to keep memory use in check"
    : "nothing else renders while a WebGL render runs, to keep memory use in check";

/**
 * Take a render slot for one render job, or report who holds the slots it needs. The registry is
 * renderSlotsDir() (machine-wide), whichever checkout the caller runs from.
 * @param {{ webgl?: boolean, label?: string }} job webgl: the job renders a WebGL card; label: shown to others
 * @returns {{ ok: true, release: () => void } | { ok: false, holders: object[], reason: string, message: string }}
 *   release() is idempotent and never throws. Throws only if the registry cannot be read or written.
 */
export function acquireRenderSlot({ webgl = false, label = "render" } = {}) {
  const dir = renderSlotsDir();
  mkdirSync(dir, { recursive: true });
  return withLock(dir, () => {
    const holders = liveEntries(dir).filter((h) => webgl || h.webgl);
    if (holders.length) {
      const reason = reasonFor(webgl);
      const files = holders.map((h) => h.file).join(", ");
      const message =
        `Another render is running: ${holders.map(describe).join("; ")}. This render cannot start now: ${reason}. ` +
        `Start it again when that render has finished. If no render is actually running, delete ${files}.`;
      return { ok: false, holders, reason, message };
    }
    const name = `${process.pid}-${randomBytes(4).toString("hex")}.json`;
    const file = path.join(dir, name);
    writeFileSync(file, JSON.stringify({ pid: process.pid, label: String(label), webgl: !!webgl, started: new Date().toISOString(), host: os.hostname() }));
    held.add(name);
    let done = false;
    const release = () => {
      if (done) return;
      done = true;
      held.delete(name); // even if the file cannot be deleted now, the next caller prunes it
      try {
        rmSync(file, RM);
      } catch {
        // pruned by the next caller
      }
    };
    return { ok: true, release };
  });
}

const span = (ms) => (ms >= 60_000 ? `${Math.round(ms / 60_000)} min` : `${Math.ceil(ms / 1000)} s`);

/**
 * For the CLI render scripts (synchronous, like their spawnSync renders): poll until the slot is free,
 * printing one line whenever the set of renders being waited for changes. After `timeoutMs` (default:
 * slotWaitMs()) returns { ok: false, message } with the reason. That result has no release(): keep the slot
 * you hold in its own variable.
 */
export function waitForRenderSlot(job, { timeoutMs = slotWaitMs(), pollMs = 2_000, log = console.log } = {}) {
  const deadline = Date.now() + timeoutMs;
  let said = "";
  for (;;) {
    const slot = acquireRenderSlot(job);
    if (slot.ok) return slot;
    const who = slot.holders.map(describe).join("; ");
    if (who !== said) log(`waiting for ${who} to finish before ${job.label ?? "this render"} starts (${slot.reason}; gives up after ${span(timeoutMs)})`);
    said = who;
    if (Date.now() >= deadline) return { ...slot, message: `Gave up after waiting ${span(timeoutMs)}. ${slot.message}` };
    sleep(Math.min(pollMs, Math.max(1, deadline - Date.now())));
  }
}

// Context-creation failures only. Chrome prints "Automatic fallback to software WebGL has been deprecated.
// Please use the --enable-unsafe-swiftshader flag …" on machines that draw WebGL in software; that notice is
// not a failure, so a line that merely names SwiftShader does not count.
const GL_UNAVAILABLE =
  /error creating webgl context|could not create a webgl context|webgl context could not be created|webgl (?:is )?(?:not supported|not available|unavailable)|webglcontextcreationerror|requested gl implementation .*not found/i;
const GL_LOST = /context lost|context_lost|gpu process|page crashed|target closed/i;

/**
 * For a failed render of a WebGL project: an "ALDS: …" line (the Workbench shows it in its top bar)
 * when the log points at the graphics environment, otherwise null.
 * @param {string[]} lines render log lines
 */
export const explainWebglFailure = (lines) => {
  const hit = (re) => lines.find((l) => re.test(l))?.trim().slice(0, 160);
  const unavailable = hit(GL_UNAVAILABLE);
  if (unavailable)
    return `ALDS: WebGL is not available to the render browser on this machine, so the WebGL card in this project cannot render here (log: ${unavailable}). Update the graphics driver or remove the WebGL card, then render again.`;
  const lost = hit(GL_LOST);
  if (lost)
    return `ALDS: The render browser lost its WebGL context or crashed while rendering the WebGL card, usually because graphics or system memory ran out (log: ${lost}). Close other apps, leave ${WEBGL_CONCURRENCY_ENV} unset (one browser tab) and render again.`;
  return null;
};
