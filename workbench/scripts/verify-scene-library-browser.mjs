#!/usr/bin/env node
// ALDS Phase 3B.1C: building a commercial from the Scenes library, driven in a real browser.
//
//   node scripts/verify-scene-library-browser.mjs --url=http://127.0.0.1:5173 --out=<folder>             # development server
//   node scripts/verify-scene-library-browser.mjs --url=http://127.0.0.1:4173 --out=<folder> --static    # production build (vite preview)
//   node scripts/verify-scene-library-browser.mjs --url=... --out=<folder> --points=6,7                  # only these sections
//   node scripts/verify-scene-library-browser.mjs --url=... --out=<folder> --assemble --art=<folder>     # the three-scene commercial, start to finish
//   node scripts/verify-scene-library-browser.mjs --url=... --out=<folder> --assemble --art=<folder> --export --record
//
// It opens the editor in a fresh browser profile and does what a person would: starts a new commercial, opens
// the Scenes library, adds, drags, duplicates, names and removes scenes, undoes, reloads. Nothing is done by
// writing a project file. The checks are numbered after the sections of the phase brief ([3] new commercial,
// [4] library, [5] preview, [6] adding, [7] duplicating, [8] names, [9] compatibility, [10] timeline,
// [11] inspector, [12] sound, [15] recovery, [16] window sizes). A check that cannot run in the given mode is
// reported as skipped, with the reason: uploading and exporting exist only in the development server.
//
// --assemble builds the 16-second demonstration (hook, can, duplicated can) from an empty commercial. Its
// artwork is not in the repository: --art names a folder holding alds-zero-duo.svg (the picture of the hook
// scene) and alds-zero-peach-can.svg (the label of the second can). With --export it ends with the Export
// button; with --record the screen is recorded.
//
// Needs Playwright with a Chromium it can start (not a dependency of this repository). Screenshots, downloaded
// project files, recordings and the result table go to --out. Uploads go to workbench/public/uploads (ignored
// by git); the ones the checks make are removed again, the demonstration's stay (the exported project names them).
import { createHash } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parameterCompatibility } from "../../alds/scenes/lib/scene-edit.mjs";
import { listScenes, resolveSceneProject, sceneLibrary } from "../../alds/scenes/lib/scene-files.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, "..", "..");
const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const flag = (name) => process.argv.includes(`--${name}`);
const URL_BASE = arg("url", "http://127.0.0.1:5173").replace(/\/$/, "");
const OUT = path.resolve(arg("out", path.join(process.cwd(), "scene-library-browser-check")));
const STATIC = flag("static");
const POINTS = (arg("points", "") || "").split(",").filter(Boolean);
const ASSEMBLE = flag("assemble");
const EXPORT = flag("export");
const RECORD = flag("record");
const ART = arg("art", "");
const ONLY_ASSEMBLE = ASSEMBLE && !POINTS.length;
const STORE_KEY = "shotcraft-workbench-project-v1";
const SCENES = path.join(repo, "alds/projects/scenes");
const UPLOADS = path.join(repo, "workbench/public/uploads");
const proofPath = (name) => path.join(SCENES, `${name}.json`);
const proofJson = (name) => JSON.parse(fs.readFileSync(proofPath(name), "utf8"));
const getScene = sceneLibrary();
const CAN = getScene("alds-can-spin");
const HOOK = getScene("alds-hook-reveal");
const VIEWPORTS = [
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1600, 1000],
  [1920, 1080],
];

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  console.error("verify-scene-library-browser: Playwright is not installed here. Install it (npm i -D playwright && npx playwright install chromium) and run again.");
  process.exit(2);
}
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const consoleErrors = [];
const expectedRefusals = [];
const measurements = {};
const exported = [];
const madeUploads = new Set();
const record = (point, name, status, detail = "") => {
  results.push({ point, name, status, detail });
  console.log(`${status === "pass" ? "PASS" : status === "skip" ? "SKIP" : "FAIL"}  [${point}] ${name}${detail ? `  — ${detail}` : ""}`);
};
const wanted = (point) => (ONLY_ASSEMBLE ? false : !POINTS.length || POINTS.includes(String(point)));
const open = new Set();
const run = async (point, name, fn) => {
  try {
    const detail = await fn();
    record(point, name, "pass", detail ?? "");
  } catch (e) {
    record(point, name, "fail", String(e?.message ?? e).split("\n").slice(0, 4).join(" | "));
  }
  // a check that failed half-way leaves its window open: close what is left
  for (const context of [...open]) await context.close().catch(() => {});
  open.clear();
};
const check = async (point, name, fn) => wanted(point) && run(point, name, fn);
const skip = (point, name, why) => wanted(point) && record(point, name, "skip", why);
const expect = (condition, message) => {
  if (!condition) throw new Error(message);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sha = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
/** The scene files and the pictures they ship with, as they are before anything is done in the browser. */
const sharedFiles = () =>
  [...fs.readdirSync(path.join(repo, "alds/scenes")).filter((f) => f.endsWith(".json")).map((f) => path.join(repo, "alds/scenes", f)), path.join(repo, "alds/public/demo/label-wrap/alds-zero-can.svg"), path.join(repo, "alds/public/products/power-puck.svg")].map((f) => `${path.relative(repo, f)} ${sha(f)}`);
const sharedBefore = sharedFiles();

// software WebGL: the editor's 3D preview needs a GL context, and a machine without a GPU has none otherwise
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

/** A fresh profile. `project` is what the browser has saved when the editor starts (as after an earlier visit). */
const session = async ({ project, viewport = { width: 1600, height: 1000 }, video } = {}) => {
  const context = await browser.newContext({ viewport, acceptDownloads: true, ...(video ? { recordVideo: { dir: video, size: viewport } } : {}) });
  open.add(context);
  if (project)
    await context.addInitScript(
      ([key, text]) => {
        if (!sessionStorage.getItem("seeded")) {
          localStorage.setItem(key, text);
          sessionStorage.setItem("seeded", "1");
        }
      },
      [STORE_KEY, JSON.stringify(project)],
    );
  const page = await context.newPage();
  const s = { context, page, dialogs: [], answer: true };
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const from = m.location()?.url ?? "";
    // answers this script asks for: the refusal of a film without its sound (400), a file it keeps away on purpose (404)
    if (/\/api\/export$/.test(from) && /status of 400/.test(m.text())) return void expectedRefusals.push("export 400");
    if (/alds-zero-can\.svg/.test(from) && /status of 404/.test(m.text())) return void expectedRefusals.push("scene file kept away");
    consoleErrors.push(`${m.text()} @ ${from || page.url()}`);
  });
  page.on("pageerror", (e) => consoleErrors.push(`uncaught: ${e.message}`));
  page.on("dialog", async (d) => {
    s.dialogs.push({ type: d.type(), message: d.message() });
    if (s.answer) await d.accept();
    else await d.dismiss();
  });
  await page.goto(`${URL_BASE}/`, { waitUntil: "networkidle" });
  await page.waitForSelector(".timeline");
  return s;
};
const close = async (s) => {
  open.delete(s.context);
  await s.context.close();
};
const importFile = async (s, file) => {
  const before = s.dialogs.length;
  await s.page.setInputFiles('header.topbar input[type="file"]', file);
  await s.page.waitForTimeout(900);
  await s.page.waitForLoadState("networkidle");
  return s.dialogs.slice(before);
};
const savedNow = (s) => s.page.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORE_KEY);
let downloads = 0;
/** The project as Export JSON writes it. */
const exportedNow = async (s) => {
  const [download] = await Promise.all([s.page.waitForEvent("download"), s.page.click(".topbar .btn:has-text('Export JSON')")]);
  const file = path.join(OUT, "fixtures", `read-${++downloads}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await download.saveAs(file);
  return JSON.parse(fs.readFileSync(file, "utf8"));
};
/**
 * What is saved once the editor's delayed save (0.8 s after a change) has settled. A project that was never
 * changed (the demo, as a first visit shows it) is not in the browser's storage yet: it is read with Export JSON.
 */
const saved = async (s) => {
  const read = () => s.page.evaluate((k) => localStorage.getItem(k), STORE_KEY);
  let value = await read();
  for (let stable = 0, waited = 0; stable < 4 && waited < 10_000; waited += 300) {
    await s.page.waitForTimeout(300);
    const now = await read();
    stable = now === value ? stable + 1 : 0;
    value = now;
  }
  return value === null ? exportedNow(s) : JSON.parse(value);
};
const instanceOf = (project, id) => (project.scenes ?? []).find((i) => i.id === id);
const clipCount = (project) => project.tracks.reduce((n, t) => n + t.clips.length, 0);
const ppf = (s) => s.page.$eval('.tl-toolbar input[type="range"]', (e) => Number(e.value));
/** Blocks as { id, start, frames, state, lane, label, overlaps, selected }, read from the timeline. */
const blocks = (s) =>
  s.page.$$eval("[data-scene-instance]", (els) =>
    els.map((e) => ({
      id: e.dataset.sceneInstance,
      start: Number(e.dataset.sceneStart),
      state: e.dataset.sceneState,
      lane: Number(e.dataset.sceneLane),
      label: e.dataset.sceneLabel,
      overlaps: e.dataset.sceneOverlaps === "yes",
      selected: e.classList.contains("selected"),
    })),
  );
const byKey = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
/** Where each block starts, by id. Compare with startsAre: the order of the list is not part of the answer. */
const starts = async (s) => byKey(Object.fromEntries((await blocks(s)).map((b) => [b.id, b.start])));
const startsAre = async (s, expected) => same(await starts(s), byKey(expected));
const timecode = async (s) => {
  const text = await s.page.$eval(".timecode", (e) => e.textContent);
  const [now, total] = text.split("/").map((part) => {
    const m = /(\d+):(\d+)\.(\d+)/.exec(part);
    return (Number(m[1]) * 60 + Number(m[2])) * 30 + Number(m[3]);
  });
  return { now, total };
};
/** Click the ruler at a frame, as a person does to move the playhead. */
const seek = async (s, frame) => {
  const box = await s.page.locator(".ruler").boundingBox();
  const k = await ppf(s);
  const left = await s.page.$eval(".tl-scroller", (e) => e.scrollLeft);
  await s.page.mouse.click(box.x + frame * k + 0.2, box.y + box.height / 2);
  await s.page.waitForTimeout(350);
  void left;
  return (await timecode(s)).now;
};
const undoButton = (s) => s.page.locator(".topbar .btn", { hasText: "Undo" });
const redoButton = (s) => s.page.locator(".topbar .btn", { hasText: "Redo" });
const undo = async (s) => {
  await undoButton(s).click();
  await s.page.waitForTimeout(250);
};
const redo = async (s) => {
  await redoButton(s).click();
  await s.page.waitForTimeout(250);
};
/** How many undo steps there are: Undo is pressed until it greys out, then Redo as often. */
const undoSteps = async (s) => {
  let n = 0;
  while (await undoButton(s).isEnabled()) {
    await undoButton(s).click();
    n++;
    expect(n < 80, "Undo never greys out");
  }
  for (let i = 0; i < n; i++) await redoButton(s).click();
  await s.page.waitForTimeout(200);
  return n;
};
const shot = async (s, name, clip) => {
  const file = path.join(OUT, `${name}.png`);
  await s.page.screenshot({ path: file, ...(clip ? { clip } : {}) });
  return file;
};
const fixture = (name, content) => {
  const file = path.join(OUT, "fixtures", name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
};
const rememberUpload = (publicPath) => publicPath?.startsWith("uploads/") && madeUploads.add(path.join(repo, "workbench/public", publicPath));

// —— the new parts of the interface
const dialog = (s) => s.page.locator("[data-new-commercial-dialog][open]");
/** New commercial; answers the question if there is one. Returns whether the question was asked. */
const newCommercial = async (s, answer = "confirm") => {
  await s.page.click("[data-new-commercial]");
  await s.page.waitForTimeout(250);
  const asked = (await dialog(s).count()) > 0;
  if (asked && answer) {
    await s.page.click(`[data-new-commercial-${answer}]`);
    await s.page.waitForTimeout(300);
  }
  return asked;
};
const openScenes = async (s) => {
  if (!(await s.page.locator('[data-alds-sub="scenes"]').count())) await s.page.locator(".lib-tabs button", { hasText: "ALDS" }).first().click();
  await s.page.click('[data-alds-sub="scenes"]');
  await s.page.waitForSelector("[data-scene-library]");
};
/** A fresh window with an empty commercial and the Scenes library open. */
const blank = async (options) => {
  const s = await session(options);
  await newCommercial(s);
  await s.page.waitForSelector("[data-empty-commercial]");
  await openScenes(s);
  return s;
};
const notice = async (s) => {
  const at = s.page.locator("[data-scene-action]");
  return (await at.count()) ? { tone: await at.getAttribute("data-scene-action"), text: (await at.innerText()).replace(/\s+/g, " ").replace(/ ?Dismiss$/, "").trim() } : null;
};
/** Presses an add or duplicate control and waits until the editor has answered (a new block, or a refusal). */
const settle = async (s, press) => {
  const before = (await blocks(s)).length;
  const said = (await notice(s))?.text ?? "";
  await press();
  for (let waited = 0; waited < 15_000; waited += 100) {
    await s.page.waitForTimeout(100);
    const now = await notice(s);
    if ((await blocks(s)).length !== before || (now && now.text !== said) || now?.tone === "bad") break;
  }
  await s.page.waitForTimeout(350);
  return notice(s);
};
const add = (s, sceneId, where = "end") => settle(s, () => s.page.click(`[data-scene-entry="${sceneId}"] [data-scene-add="${where}"]`));
const duplicateFromInspector = (s) => settle(s, () => s.page.click("[data-scene-duplicate]"));
const selectScene = async (s, id) => {
  await s.page.locator(`[data-scene-instance="${id}"]`).click({ position: { x: 6, y: 6 } });
  await s.page.waitForSelector(`[data-scene-inspector="${id}"]`);
  await s.page.waitForTimeout(250);
};
const inspected = (s) => s.page.locator("[data-scene-inspector]").getAttribute("data-scene-inspector").catch(() => null);
const setName = async (s, text, end = "Enter") => {
  const field = s.page.locator("[data-scene-name]");
  await field.scrollIntoViewIfNeeded();
  await field.fill(text);
  await field.press(end);
  await s.page.waitForTimeout(200);
};
const setting = (s, id) => s.page.locator(`[data-scene-setting="${id}"]`);
const typeNumber = async (s, id, text) => {
  const field = s.page.locator(`[data-scene-number="${id}"]`);
  await field.scrollIntoViewIfNeeded();
  await field.fill(String(text));
  await field.press("Enter");
  await s.page.waitForTimeout(200);
};
const typeHex = async (s, id, text) => {
  const field = s.page.locator(`[data-scene-hex="${id}"]`);
  await field.scrollIntoViewIfNeeded();
  await field.fill(text);
  await field.press("Enter");
  await s.page.waitForTimeout(200);
};
const typeText = async (s, id, text) => {
  const field = s.page.locator(`[data-scene-control="${id}"]`);
  await field.scrollIntoViewIfNeeded();
  await field.fill(text);
  await field.press("Tab");
  await s.page.waitForTimeout(200);
};
const uploadArtwork = async (s, id, file) => {
  await setting(s, id).scrollIntoViewIfNeeded();
  await setting(s, id).locator('input[type="file"]').setInputFiles(file);
  await s.page.waitForFunction((sel) => !document.querySelector(sel)?.disabled, `[data-scene-setting="${id}"] .alds-img button.mini`, { timeout: 20_000 });
  await s.page.waitForTimeout(400);
};
const artworkOf = (s, id) => setting(s, id).locator("[data-image-list]").inputValue();
/** Drag a library row onto the timeline and let go at a frame of the Scenes row (or the first row, when empty). */
const dragToTimeline = async (s, sceneId, frame, { hold } = {}) => {
  const name = s.page.locator(`[data-scene-entry="${sceneId}"] .scene-entry-name`);
  await name.scrollIntoViewIfNeeded();
  const from = await name.boundingBox();
  const lane = await s.page.locator(".scene-lane").first().boundingBox();
  const k = await ppf(s);
  const scrolled = await s.page.$eval(".tl-scroller", (e) => e.scrollLeft);
  const x = lane.x + frame * k - scrolled;
  const y = lane.y + lane.height / 2;
  await s.page.mouse.move(from.x + 20, from.y + 8);
  await s.page.mouse.down();
  await s.page.mouse.move(from.x + 40, from.y + 40, { steps: 4 });
  await s.page.mouse.move(x - 30, y, { steps: 10 });
  await s.page.mouse.move(x - 8, y, { steps: 4 });
  await s.page.mouse.move(x, y, { steps: 4 });
  await s.page.waitForTimeout(200);
  if (hold) await hold();
  return settle(s, () => s.page.mouse.up());
};
/** The frame the editor's own length line gives for the commercial, and what it says. */
const lengthLine = async (s) => ({ frames: Number(await s.page.getAttribute("[data-commercial-length]", "data-commercial-length")), text: (await s.page.locator("[data-commercial-length]").innerText()).replace(/\s+/g, " ") });
/** A saved project as the renderer would see it: the scenes turned into tracks (the engine, run here). */
const resolved = (project) => resolveSceneProject(project, { publicDir: path.join(repo, "workbench/public") });
const soundClips = (project) => project.tracks.flatMap((t) => t.clips).filter((c) => c.cardId === "audio-clip");
const impactsOf = (r) => r.instances.flatMap((i) => (i.events.impact ? [i.events.impact.timelineFrame] : []));

// picture statistics, worked out by the browser itself
const statsContext = await browser.newContext();
const statsPage = await statsContext.newPage();
const pictureOf = async (s) => {
  const png = await s.page.locator("[data-wb-root]").first().screenshot();
  return statsPage.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 36;
    c.height = 64;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const small = [];
    for (let i = 0; i < d.length; i += 4) small.push(d[i], d[i + 1], d[i + 2]);
    return { small };
  }, png.toString("base64"));
};
const difference = (a, b) => a.small.reduce((t, v, i) => t + Math.abs(v - b.small[i]), 0) / a.small.length;
const settledPicture = async (s) => {
  let last = await pictureOf(s);
  for (let i = 0; i < 14; i++) {
    await s.page.waitForTimeout(250);
    const now = await pictureOf(s);
    if (difference(last, now) < 0.02) return now;
    last = now;
  }
  return last;
};
/** Press Export video and return what the editor answers within 20 s (a refusal is a message; a started export is none). */
const refusedExport = async (s) => {
  const before = s.dialogs.length;
  await s.page.click(".topbar .btn.primary:has-text('Export video')");
  for (let waited = 0; waited < 20_000 && s.dialogs.length === before; waited += 200) await s.page.waitForTimeout(200);
  await s.page.waitForTimeout(300);
  return s.dialogs.slice(before).map((d) => d.message).join(" ");
};

// ———————————————————————————————— 3. a new commercial ————————————————————————————————
await check(3, "New commercial asks before it replaces a project with work in it; Cancel and Escape keep every part of it", async () => {
  const s = await session();
  const before = await saved(s);
  expect(clipCount(before) > 0, "the demo project has no clips");
  expect(await newCommercial(s, null), "no question was asked although the project holds clips");
  const holds = (await s.page.locator("[data-new-commercial-holds]").innerText()).replace(/\s+/g, " ");
  expect(new RegExp(`Clips in it: ${clipCount(before)}`).test(holds) && /Scenes in it: 0/.test(holds), `the question does not say what the project holds: ${holds}`);
  const words = (await dialog(s).innerText()).replace(/\s+/g, " ");
  expect(/not deleted/.test(words) && /Undo/.test(words), "the question does not say that artwork, sounds and exports stay, or that Undo brings the project back");
  await shot(s, "03-new-commercial-question");
  await s.page.click("[data-new-commercial-cancel]");
  await s.page.waitForTimeout(200);
  expect((await dialog(s).count()) === 0 && same(await saved(s), before), "Cancel changed the project");
  await newCommercial(s, null);
  await s.page.keyboard.press("Escape");
  await s.page.waitForTimeout(200);
  expect((await dialog(s).count()) === 0 && same(await saved(s), before) && !(await undoButton(s).isEnabled()), "Escape changed the project or left an undo step");
  await close(s);
});

await check(3, "the question offers Export project JSON, and the file is the project as it is", async () => {
  const s = await session();
  const before = await saved(s);
  expect(await newCommercial(s, null), "no question was asked");
  const [download] = await Promise.all([s.page.waitForEvent("download", { timeout: 8000 }), s.page.click("[data-new-commercial-export]", { timeout: 6000 })]);
  const file = path.join(OUT, "03-exported-before-new.json");
  await download.saveAs(file);
  expect(same(JSON.parse(fs.readFileSync(file, "utf8")), before), "the exported file is not the current project");
  expect((await s.page.locator("[data-new-commercial-exported]").count()) === 1, "the question does not confirm that the file was saved");
  expect((await dialog(s).count()) === 1, "exporting closed the question");
  // the question keeps the rest of the editor out of reach while it is open
  expect(await s.page.locator(".topbar").evaluate((e) => e.matches(":modal ~ *, dialog:modal ~ *") || document.querySelector("dialog:modal") !== null), "the question is not modal");
  await s.page.click("[data-new-commercial-cancel]");
  await s.page.waitForTimeout(200);
  expect(same(await saved(s), before) && !(await undoButton(s).isEnabled()), "exporting changed the project");
  await close(s);
});

await check(3, "a new commercial is empty: 1080 × 1920, 30 fps, no clips, no scenes, a name that can be changed; Undo brings the old project back", async () => {
  const s = await session();
  const before = await saved(s);
  const uploadsBefore = fs.existsSync(UPLOADS) ? fs.readdirSync(UPLOADS).sort() : [];
  await newCommercial(s);
  const now = await saved(s);
  expect(now.width === 1080 && now.height === 1920 && now.fps === 30, `the new project is ${now.width}×${now.height} at ${now.fps} fps`);
  expect(clipCount(now) === 0 && !(now.scenes ?? []).length && now.tracks.length > 0, "the new project is not empty, or has no track to put a clip on");
  expect(/^#[0-9a-f]{6}$/i.test(now.background), `background: ${now.background}`);
  const empty = (await s.page.locator("[data-empty-commercial]").innerText()).replace(/\s+/g, " ");
  expect(/empty/i.test(empty) && /scene/i.test(empty) && (await s.page.locator("[data-empty-browse]").count()) === 1, `the empty state does not say how to begin: ${empty}`);
  expect((await lengthLine(s)).frames === 0, "an empty commercial has a length");
  await shot(s, "03-blank-commercial");
  const name = s.page.locator(".project-name");
  await name.fill("Spring launch");
  await s.page.waitForTimeout(200);
  expect((await saved(s)).name === "Spring launch", "the name of the project cannot be changed");
  expect(same(fs.existsSync(UPLOADS) ? fs.readdirSync(UPLOADS).sort() : [], uploadsBefore), "uploaded files were removed");
  while (await undoButton(s).isEnabled()) await undo(s);
  expect(same(await saved(s), before), "Undo does not bring the earlier project back");
  await close(s);
});

await check(3, "an empty commercial is replaced without a question; Browse scenes opens the Scenes library; Reset demo still gives the demo", async () => {
  const s = await session();
  const demo = await saved(s);
  await newCommercial(s);
  expect(!(await newCommercial(s, null)), "a question was asked although there is nothing to lose");
  await s.page.click("[data-empty-browse]");
  await s.page.waitForSelector("[data-scene-library]");
  expect((await s.page.getAttribute('[data-alds-sub="scenes"]', "aria-selected")) === "true", "Browse scenes did not open the Scenes tab");
  await s.page.click(".topbar .btn:has-text('Reset demo')");
  await s.page.waitForTimeout(400);
  const back = await saved(s);
  expect(clipCount(back) === clipCount(demo) && back.width === demo.width && !(back.scenes ?? []).length, "Reset demo no longer gives the demo project");
  await close(s);
});

// ———————————————————————————————— 4. the Scenes library ————————————————————————————————
await check(4, "the Scenes tab lists every scene file, with a still, what it is, its length and size, what can be changed and its sounds", async () => {
  const s = await blank();
  const onDisk = listScenes().sort();
  const rows = await s.page.$$eval("[data-scene-entry]", (els) =>
    els.map((e) => ({
      id: e.dataset.sceneEntry,
      usable: e.dataset.sceneEntryUsable,
      name: e.querySelector(".scene-entry-name")?.textContent ?? "",
      summary: e.querySelector(".scene-entry-summary")?.textContent ?? "",
      facts: Object.fromEntries([...e.querySelectorAll("[data-scene-fact]")].map((f) => [f.dataset.sceneFact, f.textContent])),
      still: (() => {
        const img = e.querySelector("img.scene-still");
        return img ? { complete: img.complete, w: img.naturalWidth, h: img.naturalHeight, src: img.getAttribute("src") } : null;
      })(),
    })),
  );
  expect(same(rows.map((r) => r.id).sort(), onDisk), `rows ${rows.map((r) => r.id)} · scene files ${onDisk}`);
  for (const row of rows) {
    const def = getScene(row.id);
    await s.page.locator(`[data-scene-entry="${row.id}"]`).scrollIntoViewIfNeeded();
    await s.page.waitForFunction((id) => document.querySelector(`[data-scene-entry="${id}"] img.scene-still`)?.complete, row.id);
    const still = await s.page.$eval(`[data-scene-entry="${row.id}"] img.scene-still`, (img) => ({ w: img.naturalWidth, h: img.naturalHeight }));
    expect(still.w > 0 && Math.abs(still.w / still.h - def.width / def.height) < 0.01, `${row.id}: the still is ${still.w}×${still.h}`);
    expect(row.name === def.name && row.summary.length > 20 && row.usable === "yes", `${row.id}: name "${row.name}", usable ${row.usable}`);
    expect(new RegExp(`${(def.durationInFrames / def.fps).toFixed(1)} s · ${def.durationInFrames} frames · ${def.width}×${def.height} · ${def.fps} fps`).test(row.facts.length), `${row.id}: ${row.facts.length}`);
    const groups = [...new Set(def.parameters.map((p) => p.group))];
    expect(groups.every((g) => row.facts.change.includes(g)), `${row.id}: what can be changed is "${row.facts.change}"`);
    expect(new RegExp(`Sounds: ${def.cues.length}`).test(row.facts.sound), `${row.id}: sound is "${row.facts.sound}" for ${def.cues.length} cues`);
    expect(/covers/.test(row.facts.fills ?? ""), `${row.id}: nothing says that the scene fills the frame`);
  }
  await shot(s, "04-scene-library");
  await close(s);
  return `${rows.length} scenes, from alds/scenes/`;
});

await check(4, "the library shows stills only: it starts no 3D preview, and it is apart from presets, commercials and references", async () => {
  const s = await blank();
  const counts = await s.page.evaluate(() => ({ inLibrary: document.querySelectorAll("[data-scene-library] canvas, [data-scene-library] video, [data-scene-library] iframe").length, all: document.querySelectorAll("canvas").length }));
  expect(counts.inLibrary === 0, `${counts.inLibrary} live previews in the library`);
  expect(counts.all === 0, `an empty commercial with the library open runs ${counts.all} canvases`);
  const tabs = await s.page.$$eval("[data-alds-sub]", (els) => els.map((e) => e.dataset.aldsSub));
  expect(same(tabs, ["presets", "scenes", "brand", "commercials", "references"]), `tabs: ${tabs}`);
  await s.page.click('[data-alds-sub="presets"]');
  expect((await s.page.locator("[data-scene-entry]").count()) === 0 && (await s.page.locator(".lib-cell").count()) > 0, "the Presets tab shows scenes, or no presets");
  await s.page.click('[data-alds-sub="commercials"]');
  expect((await s.page.locator(".alds-commercial").count()) > 0 && (await s.page.locator("[data-scene-entry]").count()) === 0, "the Commercials tab changed");
  await close(s);
});

// ———————————————————————————————— 5. looking at a scene before it is added ————————————————————————————————
await check(5, "a scene is watched on its own: the project, its undo steps and the playhead are as before when the preview is closed", async () => {
  const s = await blank();
  await add(s, "alds-hook-reveal");
  await seek(s, 50);
  const before = await saved(s);
  const steps = await undoSteps(s);
  await s.page.click('[data-scene-preview="alds-can-spin"]');
  await s.page.waitForSelector('[data-scene-previewing="alds-can-spin"]');
  await s.page.waitForTimeout(1500);
  const bar = (await s.page.locator(".scene-preview-bar").innerText()).replace(/\s+/g, " ");
  expect(/Scene preview/.test(bar) && bar.includes(CAN.name) && /Not in your project/.test(bar), `the preview is not labelled: ${bar}`);
  expect((await s.page.locator("[data-scene-previewing]").count()) === 1, "more than one scene is previewed");
  // nothing plays until it is asked to
  const clock = () => s.page.$eval("[data-scene-previewing]", (e) => e.innerText.match(/\d+:\d+ \/ \d+:\d+/)?.[0] ?? "");
  const t0 = await clock();
  await s.page.waitForTimeout(1300);
  expect(t0 !== "" && (await clock()) === t0, `the preview plays by itself: ${t0} → ${await clock()}`);
  expect(await s.page.evaluate(() => [...document.querySelectorAll("audio, video")].every((m) => m.paused)), "a sound plays although nothing was pressed");
  await shot(s, "05-scene-preview");
  expect(same(await savedNow(s), before), "looking at a scene changed the saved project");
  await s.page.click("[data-scene-preview-close]");
  await s.page.waitForTimeout(400);
  expect((await s.page.locator("[data-scene-previewing]").count()) === 0, "the preview did not close");
  expect((await timecode(s)).now === 50, `the playhead is at ${(await timecode(s)).now}, it was at 50`);
  expect(same(await saved(s), before) && (await undoSteps(s)) === steps, "the project or its undo steps changed");
  await close(s);
});

await check(5, "the preview plays when asked, and its Add to end adds the scene and returns to the project", async () => {
  const s = await blank();
  await s.page.click('[data-scene-preview="alds-hook-reveal"]');
  await s.page.waitForSelector("[data-scene-previewing]");
  await s.page.waitForTimeout(800);
  const clock = () => s.page.$eval("[data-scene-previewing]", (e) => e.innerText.match(/\d+:\d+ \/ \d+:\d+/)?.[0] ?? "");
  const t0 = await clock();
  await s.page.locator('[data-scene-previewing] button[aria-label*="Play"]').first().click();
  await s.page.waitForTimeout(2600);
  const t1 = await clock();
  expect(t1 !== t0, `Play does not play: ${t0} → ${t1}`);
  const said = await settle(s, () => s.page.click('[data-scene-preview-add="end"]'));
  expect((await s.page.locator("[data-scene-previewing]").count()) === 0, "the preview stayed open after adding");
  expect((await startsAre(s, { "hook-reveal": 0 })) && said?.tone === "ok", `blocks ${JSON.stringify(await starts(s))} · ${said?.text}`);
  await close(s);
});

// ———————————————————————————————— 6. adding a scene ————————————————————————————————
await check(6, "Add to end on an empty commercial: starts at 0, is selected, its inspector opens, one undo step, saved as a reference", async () => {
  const s = await blank();
  const said = await add(s, "alds-hook-reveal");
  const list = await blocks(s);
  expect(list.length === 1 && list[0].start === 0 && list[0].selected && list[0].state === "ok", `blocks: ${JSON.stringify(list)}`);
  expect((await inspected(s)) === "hook-reveal", "the inspector of the new scene did not open");
  expect(said?.tone === "ok" && /0\.00 s \(frame 0\)/.test(said.text), `said: ${said?.text}`);
  const project = await saved(s);
  expect(same(project.scenes, [{ id: "hook-reveal", scene: "alds-hook-reveal", sceneVersion: HOOK.version, start: 0 }]), `saved: ${JSON.stringify(project.scenes)}`);
  expect(clipCount(project) === 0, "the scene was written into the tracks");
  expect((await s.page.locator("[data-empty-commercial]").count()) === 0, "the empty state is still shown");
  expect((await lengthLine(s)).frames === 240 && (await timecode(s)).total === 240, `length: ${JSON.stringify(await lengthLine(s))} · transport ${(await timecode(s)).total}`);
  // one step: the commercial before it was empty and named, so Undo once gives exactly that
  await undo(s);
  expect((await blocks(s)).length === 0 && (await s.page.locator("[data-empty-commercial]").count()) === 1, "one Undo does not take the scene away");
  await redo(s);
  expect(same(await saved(s), project), "Redo does not bring the same scene back");
  await shot(s, "06-scene-added");
  await close(s);
});

await check(6, "Add to end starts at the last frame of the commercial, not at the end of the editor's extra second", async () => {
  const s = await blank();
  await add(s, "alds-can-spin");
  const line = await lengthLine(s);
  expect(line.frames === 120 && /4\.00 s · 120 frames/.test(line.text) && /editor shows 5\.00 s/.test(line.text), `length line: ${line.text}`);
  const said = await add(s, "alds-can-spin");
  expect((await startsAre(s, { "can-spin": 0, "can-spin-2": 120 })), `blocks: ${JSON.stringify(await starts(s))}`);
  expect(/4\.00 s \(frame 120\)/.test(said.text) && said.tone === "ok", `said: ${said.text}`);
  await add(s, "alds-hook-reveal");
  await add(s, "alds-can-spin");
  expect((await startsAre(s, { "can-spin": 0, "can-spin-2": 120, "hook-reveal": 240, "can-spin-3": 480 })), `blocks: ${JSON.stringify(await starts(s))}`);
  expect((await lengthLine(s)).frames === 600 && (await blocks(s)).every((b) => !b.overlaps && b.lane === 0), "the scenes overlap, or are not in one row");
  const ids = (await saved(s)).scenes.map((i) => i.id);
  expect(new Set(ids).size === ids.length, `ids: ${ids}`);
  await close(s);
});

await check(6, "in a project that also has ordinary clips, Add to end starts after the last clip, and the clips stay", async () => {
  const s = await session({ project: proofJson("mixed-scene-and-clips") });
  const before = await saved(s);
  const end = (await lengthLine(s)).frames;
  await openScenes(s);
  await add(s, "alds-can-spin");
  const now = await saved(s);
  expect(instanceOf(now, "can-spin")?.start === end, `the scene starts at ${instanceOf(now, "can-spin")?.start}; the commercial ended at ${end}`);
  expect(same(now.tracks, before.tracks) && same(now.scenes.slice(0, before.scenes.length), before.scenes), "the clips or the earlier scene changed");
  await close(s);
  return `after frame ${end}`;
});

await check(6, "Insert at playhead puts the scene at the playhead; an overlap is said, with which scene is hidden, and nothing is moved", async () => {
  const s = await blank();
  await add(s, "alds-can-spin");
  await seek(s, 60);
  const said = await add(s, "alds-hook-reveal", "playhead");
  const list = await blocks(s);
  expect((await startsAre(s, { "can-spin": 0, "hook-reveal": 60 })), `blocks: ${JSON.stringify(await starts(s))}`);
  expect(list.every((b) => b.overlaps) && list[0].lane !== list[1].lane, `overlap marks: ${JSON.stringify(list)}`);
  expect(said.tone === "warn" && /drawn on top of it from frame 60 to frame 120/.test(said.text) && /cannot be seen there/.test(said.text) && /Nothing was moved/.test(said.text), `said: ${said.text}`);
  const box = (await s.page.locator("[data-scene-inspector] [data-scene-overlap]").innerText()).replace(/\s+/g, " ");
  expect(/Shares frames with another scene/.test(box) && /frame 60 to frame 120/.test(box), `the inspector says: ${box}`);
  await shot(s, "06-overlap-said");
  // the other one says it from its side
  await selectScene(s, "can-spin");
  const other = (await s.page.locator("[data-scene-inspector] [data-scene-overlap]").innerText()).replace(/\s+/g, " ");
  expect(/It is drawn on top of/.test(other) && /fills the frame, so .* cannot be seen there/.test(other), `the covering scene says: ${other}`);
  await close(s);
});

await check(6, "a scene dragged from the library starts where it is dropped, snaps to the end of a scene, and is one undo step", async () => {
  const s = await blank();
  await add(s, "alds-can-spin");
  let ghost = null;
  const said = await dragToTimeline(s, "alds-hook-reveal", 200, { hold: async () => (ghost = await s.page.getAttribute("[data-scene-drop]", "data-scene-drop").catch(() => null)) });
  expect((await startsAre(s, { "can-spin": 0, "hook-reveal": 200 })), `blocks: ${JSON.stringify(await starts(s))} · marker ${ghost}`);
  expect(ghost === "200", `the marker under the pointer showed frame ${ghost}`);
  expect((await inspected(s)) === "hook-reveal" && said.tone === "ok", "the dropped scene is not selected");
  await undo(s);
  expect((await startsAre(s, { "can-spin": 0 })), "one Undo does not take the dropped scene away");
  // let go two frames short of the end of the can scene: it lands on the end
  await dragToTimeline(s, "alds-hook-reveal", 118);
  expect((await starts(s))["hook-reveal"] === 120, `dropped near frame 120, landed at ${(await starts(s))["hook-reveal"]}`);
  expect((await s.page.locator("[data-scene-drop]").count()) === 0, "the marker stayed after the drop");
  await close(s);
});

// ———————————————————————————————— 7. duplicating a scene ————————————————————————————————
await check(7, "Duplicate scene in the inspector: a copy right after the original, selected, named, one undo step", async () => {
  const s = await blank();
  await add(s, "alds-can-spin");
  const said = await duplicateFromInspector(s);
  const list = await blocks(s);
  expect((await startsAre(s, { "can-spin": 0, "can-spin-2": 120 })), `blocks: ${JSON.stringify(await starts(s))}`);
  expect(list[1].selected && (await inspected(s)) === "can-spin-2" && list[1].label === `${CAN.name} copy`, `the copy: ${JSON.stringify(list[1])}`);
  expect(said.tone === "ok" && /right after the original/.test(said.text) && /4\.00 s \(frame 120\)/.test(said.text), `said: ${said.text}`);
  const project = await saved(s);
  expect(same(project.scenes[1], { id: "can-spin-2", scene: "alds-can-spin", sceneVersion: CAN.version, name: `${CAN.name} copy`, start: 120 }), `saved copy: ${JSON.stringify(project.scenes[1])}`);
  await shot(s, "07-scene-duplicated");
  await undo(s);
  expect((await startsAre(s, { "can-spin": 0 })), "one Undo does not take the copy away");
  await redo(s);
  expect(same(await saved(s), project), "Redo does not bring the same copy back");
  await close(s);
});

await check(7, "Ctrl+D and the timeline's Duplicate button copy the selected scene; with a clip selected they copy the clip, as before", async () => {
  const s = await session({ project: proofJson("mixed-scene-and-clips") });
  const before = await saved(s);
  await selectScene(s, "puck");
  await settle(s, () => s.page.keyboard.press("Control+d"));
  let now = await saved(s);
  expect(now.scenes.length === 2 && clipCount(now) === clipCount(before), `Ctrl+D with a scene selected: ${now.scenes.length} scenes, ${clipCount(now)} clips`);
  await selectScene(s, "puck");
  await settle(s, () => s.page.keyboard.press("Meta+d"));
  now = await saved(s);
  expect(now.scenes.length === 3, `Cmd+D with a scene selected: ${now.scenes.length} scenes`);
  await selectScene(s, "puck");
  expect(await s.page.locator("[data-tl-duplicate]").isEnabled(), "the timeline's Duplicate is greyed out for a scene");
  await settle(s, () => s.page.click("[data-tl-duplicate]"));
  now = await saved(s);
  expect(now.scenes.length === 4 && new Set(now.scenes.map((i) => i.id)).size === 4, `the timeline button: ${now.scenes.map((i) => i.id)}`);
  // an ordinary clip
  await s.page.locator(".clip:not(.scene-block)").first().click({ position: { x: 8, y: 8 } });
  await s.page.waitForTimeout(200);
  await s.page.keyboard.press("Control+d");
  await s.page.waitForTimeout(300);
  now = await saved(s);
  expect(clipCount(now) === clipCount(before) + 1 && now.scenes.length === 4, `Ctrl+D with a clip selected: ${clipCount(now)} clips, ${now.scenes.length} scenes`);
  await s.page.locator(".clip:not(.scene-block)").first().click({ position: { x: 8, y: 8 } });
  await s.page.click("[data-tl-duplicate]");
  await s.page.waitForTimeout(300);
  now = await saved(s);
  expect(clipCount(now) === clipCount(before) + 2 && now.scenes.length === 4, "the timeline button no longer copies a clip");
  await close(s);
});

await check(7, "when the place after the original is taken, the copy goes to the end of the commercial and the editor says so", async () => {
  const s = await blank();
  await add(s, "alds-can-spin");
  await add(s, "alds-hook-reveal");
  await selectScene(s, "can-spin");
  const said = await duplicateFromInspector(s);
  expect((await startsAre(s, { "can-spin": 0, "hook-reveal": 120, "can-spin-2": 360 })), `blocks: ${JSON.stringify(await starts(s))}`);
  expect(said.tone === "warn" && /right after the original are taken by another scene/.test(said.text) && /placed at the end of the commercial/.test(said.text) && /12\.00 s \(frame 360\)/.test(said.text), `said: ${said.text}`);
  expect((await blocks(s)).every((b) => !b.overlaps), "the copy covers another scene");
  await close(s);
});

await check(7, "a copy of a changed scene has the same settings, and from then on neither changes the other (edit, reset, move, remove)", async () => {
  const s = await blank();
  await add(s, "alds-can-spin");
  await setName(s, "Lime can");
  await typeHex(s, "accentColor", "#22CC88");
  await typeNumber(s, "splashIntensity", 1.4);
  await typeNumber(s, "spinTurns", -1);
  const original = instanceOf(await saved(s), "can-spin");
  await duplicateFromInspector(s);
  let project = await saved(s);
  const copy = instanceOf(project, "can-spin-2");
  expect(same(copy.parameters, original.parameters) && copy.name === "Lime can copy" && copy.scene === original.scene && copy.sceneVersion === original.sceneVersion, `the copy: ${JSON.stringify(copy)}`);
  // change the copy
  await typeHex(s, "accentColor", "#FF8855");
  await typeNumber(s, "splashIntensity", 0.6);
  project = await saved(s);
  expect(same(instanceOf(project, "can-spin"), original), "changing the copy changed the original");
  expect(instanceOf(project, "can-spin-2").parameters.accentColor === "#FF8855" && instanceOf(project, "can-spin-2").parameters.splashIntensity === 0.6, "the copy did not take the change");
  // change the original
  await selectScene(s, "can-spin");
  await typeNumber(s, "splashIntensity", 1.8);
  project = await saved(s);
  expect(instanceOf(project, "can-spin-2").parameters.splashIntensity === 0.6, "changing the original changed the copy");
  // reset the copy
  await selectScene(s, "can-spin-2");
  await s.page.locator("[data-scene-reset-all]").click();
  await s.page.waitForTimeout(250);
  project = await saved(s);
  expect(instanceOf(project, "can-spin-2").parameters === undefined && instanceOf(project, "can-spin").parameters.splashIntensity === 1.8, "resetting the copy touched the original, or did not reset");
  // move the copy
  await s.page.locator("[data-scene-start=\"frame\"]").fill("300");
  await s.page.locator("[data-scene-start=\"frame\"]").press("Enter");
  await s.page.waitForTimeout(250);
  expect((await startsAre(s, { "can-spin": 0, "can-spin-2": 300 })), `after moving the copy: ${JSON.stringify(await starts(s))}`);
  // remove the original: the copy stays as it is
  const kept = instanceOf(await saved(s), "can-spin-2");
  await selectScene(s, "can-spin");
  await s.page.click("[data-scene-remove]");
  await s.page.waitForTimeout(300);
  project = await saved(s);
  expect(same(project.scenes, [kept]), `after removing the original: ${JSON.stringify(project.scenes)}`);
  expect((await blocks(s))[0].state === "ok", "the remaining copy does not play");
  await close(s);
});

await check(7, "a copy of a scene whose sound is approximate keeps the warning", async () => {
  const s = await session({ project: proofJson("proof-d-retimed") });
  await selectScene(s, "zero");
  await duplicateFromInspector(s);
  const list = await blocks(s);
  expect(list.length === 2 && list.every((b) => b.state === "approximate"), `blocks: ${JSON.stringify(list)}`);
  expect((await s.page.locator(".alds-scene-warning").count()) === 2, "there is not one warning line per scene");
  const project = await saved(s);
  expect(same(project.scenes[1].parameters, project.scenes[0].parameters), "the copy lost the changed timing");
  const words = (await s.page.locator('[data-scene-inspector] [data-scene-warning="approximate"]').innerText()).replace(/\s+/g, " ");
  expect(/6 sound effects use approximate timing/.test(words), `the copy's inspector says: ${words}`);
  await close(s);
});

await check(7, "a copy of a picture-only scene stays picture-only, and the film is still not exported without its sound", async () => {
  const s = await session({ project: proofJson("proof-d-retimed-new-sound") });
  await selectScene(s, "zero");
  await duplicateFromInspector(s);
  const project = await saved(s);
  expect(project.scenes.length === 2 && project.scenes.every((i) => i.sound === "regenerate"), `saved: ${JSON.stringify(project.scenes.map((i) => [i.id, i.sound]))}`);
  expect((await blocks(s)).every((b) => b.state === "regenerate"), `blocks: ${JSON.stringify(await blocks(s))}`);
  expect((await s.page.locator('.alds-scene-warning[data-scene-warning="regenerate"]').count()) === 2, "there is not one warning line per scene");
  if (STATIC) {
    await close(s);
    return "export refusal is checked with the development server";
  }
  const said = await refusedExport(s);
  expect(/sound/i.test(said) && /zero/.test(said), `Export video said: ${said.slice(0, 200) || "nothing"}`);
  await close(s);
});

await check(7, "copying a scene three times gives three names and three ids, and changes no scene file", async () => {
  const s = await blank();
  await add(s, "alds-can-spin");
  for (let i = 0; i < 3; i++) {
    await selectScene(s, "can-spin");
    await duplicateFromInspector(s);
  }
  const project = await saved(s);
  expect(same(project.scenes.map((i) => i.id).sort(), ["can-spin", "can-spin-2", "can-spin-3", "can-spin-4"]), `ids: ${project.scenes.map((i) => i.id)}`);
  const names = project.scenes.map((i) => i.name).filter(Boolean).sort();
  expect(same(names, [`${CAN.name} copy`, `${CAN.name} copy 2`, `${CAN.name} copy 3`]), `names: ${names}`);
  expect((await blocks(s)).every((b) => !b.overlaps), "a copy covers another scene");
  expect(same(sharedFiles(), sharedBefore), "a scene file or a shipped picture changed");
  await close(s);
});

// ———————————————————————————————— 8. names ————————————————————————————————
await check(8, "a scene is given a name in the inspector: the block shows it, the id stays, it is saved, reopened, undone and redone", async () => {
  const s = await blank();
  await add(s, "alds-can-spin");
  await setName(s, "First name");
  await s.page.waitForLoadState("networkidle");
  const before = await settledPicture(s);
  const unnamed = { ...(await saved(s)), scenes: [{ id: "can-spin", scene: "alds-can-spin", sceneVersion: CAN.version, start: 0 }] };
  await setName(s, "Opening Product Reveal");
  let block = (await blocks(s))[0];
  expect(block.label === "Opening Product Reveal" && block.id === "can-spin", `block: ${JSON.stringify(block)}`);
  expect((await s.page.locator(`[data-scene-instance="can-spin"]`).innerText()).includes("Opening Product Reveal"), "the name is not written on the block");
  expect((await s.page.locator("[data-scene-inspector] .panel-title").innerText()).includes("Opening Product Reveal"), "the inspector's heading does not show the name");
  let project = await saved(s);
  expect(same(project.scenes[0], { id: "can-spin", scene: "alds-can-spin", sceneVersion: CAN.version, name: "Opening Product Reveal", start: 0 }), `saved: ${JSON.stringify(project.scenes[0])}`);
  expect(difference(before, await settledPicture(s)) < 0.5, "another name changed the picture");
  // what is rendered and heard is the same with and without a name: the scenes turned into tracks are identical
  expect(same(resolved(project).project.tracks, resolved(unnamed).project.tracks), "a name changes the layers or sounds the scene is turned into");
  await undo(s);
  expect((await blocks(s))[0].label === "First name", `after Undo the block is called "${(await blocks(s))[0].label}"`);
  await redo(s);
  expect((await blocks(s))[0].label === "Opening Product Reveal", "Redo does not bring the name back");
  await saved(s);
  await s.page.reload({ waitUntil: "networkidle" });
  await s.page.waitForSelector("[data-scene-instance]");
  expect((await blocks(s))[0].label === "Opening Product Reveal", "the name is gone after a reload");
  // empty: back to the scene's own name, and the field leaves the file
  await selectScene(s, "can-spin");
  await setName(s, "   ");
  project = await saved(s);
  expect(!("name" in project.scenes[0]) && (await blocks(s))[0].label === CAN.name, `an emptied name: ${JSON.stringify(project.scenes[0])}`);
  // too long a name is cut by the field, not refused later
  await setName(s, "x".repeat(90));
  expect((await saved(s)).scenes[0].name.length === 60, `a long name was saved with ${(await saved(s)).scenes[0].name.length} characters`);
  await close(s);
});

await check(8, "project files without names open as before, and a file with a field this version does not know is still refused", async () => {
  const s = await session();
  expect((await importFile(s, proofPath("proof-c-two-scenes"))).length === 0, "the two-scene project did not open");
  const list = await blocks(s);
  expect(list.length === 2 && list.every((b) => b.label === CAN.name && b.state === "ok"), `blocks: ${JSON.stringify(list)}`);
  const before = await saved(s);
  expect(same(before, proofJson("proof-c-two-scenes")), "opening the file changed it");
  const base = proofJson("proof-a-zero-scene");
  const cases = [
    ["title-field.json", { ...base.scenes[0], title: "Opening" }, /title|does not know|name/i],
    ["name-number.json", { ...base.scenes[0], name: 7 }, /name/i],
    ["name-two-lines.json", { ...base.scenes[0], name: "Opening\nReveal" }, /name/i],
    ["name-empty.json", { ...base.scenes[0], name: "" }, /name/i],
  ];
  for (const [file, instance, says] of cases) {
    const said = await importFile(s, fixture(file, JSON.stringify({ ...base, scenes: [instance] }, null, 2)));
    expect(said.length === 1 && says.test(said[0].message), `${file}: ${said.map((d) => d.message).join(" ").slice(0, 200) || "no message"}`);
    expect(same(await saved(s), before), `${file}: the project changed`);
  }
  await close(s);
});

// ———————————————————————————————— 9. scenes that do not fit ————————————————————————————————
await check(9, "in a project of another size a scene is not added: the reason is said, nothing is stretched, a new 9:16 commercial is offered", async () => {
  const s = await session();
  const before = await saved(s);
  expect(before.width === 1920 && before.height === 1080, "the demo is not 16:9 any more: this check needs a project of another size");
  await openScenes(s);
  const rows = await s.page.$$eval("[data-scene-entry]", (els) => els.map((e) => ({ usable: e.dataset.sceneEntryUsable, says: e.querySelector('[data-scene-entry-problem="unfit"]')?.innerText ?? "", disabled: [...e.querySelectorAll("[data-scene-add]")].every((b) => b.disabled), draggable: e.draggable })));
  expect(rows.length > 0 && rows.every((r) => r.usable === "no" && r.disabled && !r.draggable), `rows: ${JSON.stringify(rows)}`);
  expect(rows.every((r) => /1080×1920/.test(r.says) && /1920×1080/.test(r.says) && /not stretched or cropped/.test(r.says)), `the reason: ${rows[0].says}`);
  await shot(s, "09-scene-does-not-fit");
  // a preview of it can still be looked at, but not added from there
  await s.page.click('[data-scene-preview="alds-can-spin"]');
  await s.page.waitForSelector("[data-scene-previewing]");
  expect(await s.page.locator('[data-scene-preview-add="end"]').isDisabled(), "the preview offers to add a scene that does not fit");
  await s.page.click("[data-scene-preview-close]");
  expect(same(await saved(s), before) && !(await undoButton(s).isEnabled()), "the project changed");
  // the route to a project it does fit
  await s.page.locator("[data-scene-new-compatible]").first().click();
  await s.page.waitForTimeout(250);
  expect((await dialog(s).count()) === 1, "the offer of a new 9:16 commercial does not ask first");
  await s.page.click("[data-new-commercial-cancel]");
  expect(same(await saved(s), before), "the project changed after Cancel");
  await close(s);
});

await check(9, "a scene whose own picture cannot be found is not added, the file is named, and the project stays as it was", async () => {
  const s = await blank();
  await add(s, "alds-hook-reveal");
  const before = await saved(s);
  const steps = await undoSteps(s);
  await s.page.route("**/alds/demo/label-wrap/alds-zero-can.svg*", (route) => route.fulfill({ status: 404, contentType: "text/plain", body: "kept away by the check" }));
  const said = await add(s, "alds-can-spin");
  expect(said?.tone === "bad" && /alds-zero-can\.svg/.test(said.text), `said: ${said?.text}`);
  expect(same(await saved(s), before) && (await undoSteps(s)) === steps && (await blocks(s)).length === 1, "the project changed");
  await shot(s, "09-scene-file-missing");
  await s.page.unroute("**/alds/demo/label-wrap/alds-zero-can.svg*");
  const again = await add(s, "alds-can-spin");
  expect(again.tone === "ok" && (await blocks(s)).length === 2, "the scene cannot be added once its picture is back");
  await close(s);
});

await check(9, "a project that is changed while a scene is being checked does not get the scene: the answer is discarded and said", async () => {
  const s = await blank();
  await add(s, "alds-hook-reveal");
  let release;
  const held = new Promise((r) => (release = r));
  await s.page.route("**/alds/demo/label-wrap/alds-zero-can.svg*", async (route) => {
    await held;
    await route.continue();
  });
  await s.page.click('[data-scene-entry="alds-can-spin"] [data-scene-add="end"]');
  await s.page.waitForTimeout(300);
  expect(await s.page.locator('[data-scene-entry="alds-hook-reveal"] [data-scene-add="end"]').isDisabled(), "a second scene can be added while the first is still being checked");
  await undo(s); // the hook scene goes: the project is another one now
  release();
  let said = null;
  for (let waited = 0; waited < 10_000 && !said; waited += 200) {
    await s.page.waitForTimeout(200);
    said = await notice(s);
  }
  expect(said?.tone === "bad" && /project changed/i.test(said.text), `said: ${said?.text}`);
  expect((await blocks(s)).length === 0 && !(await saved(s)).scenes?.length, `the scene was added to the changed project: ${JSON.stringify(await starts(s))}`);
  await s.page.unroute("**/alds/demo/label-wrap/alds-zero-can.svg*");
  await redo(s);
  expect((await startsAre(s, { "hook-reveal": 0 })), "Redo no longer works after the discarded answer");
  await close(s);
});

// ———————————————————————————————— 10. the timeline ————————————————————————————————
await check(10, "the length that is exported is shown apart from the length the editor shows, in seconds and frames, with a mark where the film ends", async () => {
  const s = await blank();
  await add(s, "alds-hook-reveal");
  await add(s, "alds-can-spin");
  const line = await lengthLine(s);
  expect(line.frames === 360 && /Commercial 12\.00 s · 360 frames/.test(line.text) && /editor shows 13\.00 s/.test(line.text), `length line: ${line.text}`);
  const t = await timecode(s);
  expect(t.total === 360, `the transport shows ${t.total} frames`);
  const title = await s.page.getAttribute("[data-transport-length]", "title");
  expect(/export/i.test(title ?? ""), `the transport does not explain its length: ${title}`);
  const k = await ppf(s);
  const mark = await s.page.$eval("[data-content-end]", (e) => ({ frames: Number(e.dataset.contentEnd), left: parseFloat(e.style.left) }));
  const header = await s.page.$eval(".tl-corner", (e) => e.getBoundingClientRect().width);
  expect(mark.frames === 360 && Math.abs(mark.left - (header + 360 * k)) < 0.6, `end mark: ${JSON.stringify(mark)}`);
  expect(/End 12\.00 s/.test(await s.page.locator("[data-content-end-label]").innerText()), "the end mark is not named in the ruler");
  await shot(s, "10-length-and-end");
  await close(s);
});

await check(10, "a scene that is added or duplicated out of view is scrolled into view", async () => {
  const s = await blank({ viewport: { width: 1366, height: 768 } });
  await add(s, "alds-hook-reveal");
  // zoom in until 8 s of film no longer fit
  await s.page.$eval('.tl-toolbar input[type="range"]', (e) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(e, e.max);
    e.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await s.page.waitForTimeout(300);
  const inView = (id) =>
    s.page.evaluate((which) => {
      const sc = document.querySelector(".tl-scroller").getBoundingClientRect();
      const b = document.querySelector(`[data-scene-instance="${which}"]`).getBoundingClientRect();
      return { left: Math.round(b.left - sc.left), room: Math.round(sc.width), scroll: Math.round(document.querySelector(".tl-scroller").scrollLeft) };
    }, id);
  await add(s, "alds-can-spin");
  let at = await inView("can-spin");
  expect(at.scroll > 0 && at.left >= 140 && at.left < at.room - 40, `the added scene is at ${JSON.stringify(at)}`);
  await s.page.$eval(".tl-scroller", (e) => (e.scrollLeft = 0));
  await duplicateFromInspector(s);
  at = await inView("can-spin-2");
  expect(at.scroll > 0 && at.left >= 140 && at.left < at.room - 40, `the copy is at ${JSON.stringify(at)}`);
  await close(s);
});

await check(10, "dragging a block to the edge of the timeline scrolls it, and the block goes on moving", async () => {
  const s = await blank({ viewport: { width: 1366, height: 768 } });
  await add(s, "alds-can-spin");
  await add(s, "alds-hook-reveal");
  await add(s, "alds-can-spin");
  await s.page.$eval('.tl-toolbar input[type="range"]', (e) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(e, e.max);
    e.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await s.page.waitForTimeout(300);
  await s.page.$eval(".tl-scroller", (e) => (e.scrollLeft = 0));
  const block = await s.page.locator('[data-scene-instance="can-spin"]').boundingBox();
  const sc = await s.page.locator(".tl-scroller").boundingBox();
  await s.page.mouse.move(block.x + 30, block.y + block.height / 2);
  await s.page.mouse.down();
  await s.page.mouse.move(sc.x + sc.width - 12, block.y + block.height / 2, { steps: 12 });
  const first = { scroll: await s.page.$eval(".tl-scroller", (e) => e.scrollLeft), start: (await starts(s))["can-spin"] };
  await s.page.waitForTimeout(1200); // the pointer is held still at the edge
  const later = { scroll: await s.page.$eval(".tl-scroller", (e) => e.scrollLeft), start: (await starts(s))["can-spin"] };
  await s.page.mouse.up();
  await s.page.waitForTimeout(300);
  expect(later.scroll > first.scroll + 100, `the timeline did not scroll: ${first.scroll} → ${later.scroll}`);
  expect(later.start > first.start, `the block stopped moving: frame ${first.start} → ${later.start}`);
  const landed = (await starts(s))["can-spin"];
  expect(landed >= later.start && instanceOf(await saved(s), "can-spin").start === landed, `landed at ${landed}`);
  await undo(s);
  expect((await starts(s))["can-spin"] === 0, "the whole drag is not one undo step");
  await close(s);
  return `scrolled ${Math.round(later.scroll - first.scroll)} px while held; frame ${first.start} → ${later.start}`;
});

// ———————————————————————————————— 11. the inspector ————————————————————————————————
await check(11, "the groups fold and unfold, one by one and all at once, and stay as they were left after a reload", async () => {
  const s = await blank();
  await add(s, "alds-can-spin");
  const groups = () => s.page.$$eval("[data-scene-group]", (els) => els.map((e) => [e.dataset.sceneGroup, e.dataset.sceneGroupOpen]));
  const names = (await groups()).map((g) => g[0]);
  expect(same(names, ["Product", "Colors", "Background", "Rotation", "Camera", "Impact and effects", "Sound status"]), `groups: ${names}`);
  expect((await groups()).every((g) => g[1] === "yes"), "a group starts folded");
  const head = s.page.locator('[data-scene-group-toggle="Colors"]');
  expect((await head.getAttribute("aria-expanded")) === "true" && /3 settings/.test(await head.innerText()), `the Colors heading: ${await head.innerText()}`);
  await head.click();
  expect((await head.getAttribute("aria-expanded")) === "false" && (await s.page.locator('[data-scene-setting="accentColor"]').count()) === 0, "Colors did not fold");
  expect((await s.page.locator('[data-scene-setting="spinTurns"]').count()) === 1, "folding one group folded another");
  // by keyboard
  await s.page.locator('[data-scene-group-toggle="Camera"]').focus();
  await s.page.keyboard.press("Enter");
  expect((await s.page.locator('[data-scene-setting="zoomAmount"]').count()) === 0, "a group does not fold with the keyboard");
  await s.page.reload({ waitUntil: "networkidle" });
  await selectScene(s, "can-spin");
  expect(same((await groups()).filter((g) => g[1] === "no").map((g) => g[0]), ["Colors", "Camera"]), `after a reload: ${JSON.stringify(await groups())}`);
  await s.page.click('[data-scene-groups-all="collapse"]');
  expect((await groups()).every((g) => g[1] === "no") && (await s.page.locator("[data-scene-setting]:not([data-scene-setting^='@'])").count()) === 0, "Collapse all left a group open");
  await shot(s, "11-groups-folded");
  await s.page.click('[data-scene-groups-all="expand"]');
  expect((await groups()).every((g) => g[1] === "yes"), "Expand all left a group folded");
  // a changed setting is counted in the heading of its group
  await typeHex(s, "accentColor", "#FF8855");
  expect(/1 changed/.test(await head.innerText()), `the heading does not count the change: ${await head.innerText()}`);
  await close(s);
});

await check(11, "sliders that the current sound leaves one value, or a few, say so before they are touched, with the engine's own values", async () => {
  const s = await blank();
  await add(s, "alds-can-spin");
  const project = await saved(s);
  const usable = (id) => {
    const c = parameterCompatibility(project, "can-spin", id, getScene);
    return { declared: c.declared, values: c.values.filter((_, i) => c.kinds[i] === "ok" || c.kinds[i] === "approximate") };
  };
  const spin = usable("spinDuration");
  const gap = usable("glintGap");
  expect(spin.values.length === 1 && gap.values.length > 1 && gap.values.length <= 8, `the engine now says ${spin.values.length} and ${gap.values.length} usable values: this check needs one and a few`);
  await setting(s, "spinDuration").scrollIntoViewIfNeeded();
  const fixed = (await s.page.locator('[data-scene-fixed="spinDuration"]').innerText()).replace(/\s+/g, " ");
  expect(new RegExp(`Fixed at ${String(spin.values[0]).replace(".", "\\.")} s with the current sound`).test(fixed) && /preview of the picture without sound/.test(fixed), `spin duration says: ${fixed}`);
  expect(!(await s.page.locator('[data-scene-control="spinDuration"]').isDisabled()), "the slider is switched off: the picture-only preview cannot be reached");
  const chips = await s.page.$$eval('[data-scene-values="glintGap"] [data-scene-value]', (els) => els.map((e) => ({ value: Number(e.dataset.sceneValue), on: e.getAttribute("aria-pressed") === "true" })));
  expect(same(chips.map((c) => c.value), gap.values), `the offered values ${chips.map((c) => c.value)} are not the engine's ${gap.values}`);
  const says = (await s.page.locator('[data-scene-values="glintGap"]').innerText()).replace(/\s+/g, " ");
  expect(new RegExp(`${gap.values.length} of ${gap.declared} values work with the current sound`).test(says), `glint gap says: ${says}`);
  expect(chips.filter((c) => c.on).length === 1 && chips.find((c) => c.on).value === 0.27, `the current value is not marked: ${JSON.stringify(chips)}`);
  await shot(s, "11-fixed-and-few-values");
  // a settings every value of which fits says nothing
  expect((await s.page.locator('[data-scene-fixed="zoomAmount"], [data-scene-values="zoomAmount"]').count()) === 0, "a slider with no limit carries a statement");
  // choosing one of the offered values keeps the sound
  const other = gap.values.find((v) => v !== 0.27);
  await s.page.locator(`[data-scene-values="glintGap"] [data-scene-value="${other}"]`).click();
  await s.page.waitForTimeout(300);
  const now = await saved(s);
  expect(instanceOf(now, "can-spin").parameters.glintGap === other && (await blocks(s))[0].state !== "regenerate" && !("sound" in instanceOf(now, "can-spin")), `after choosing ${other}: ${JSON.stringify(instanceOf(now, "can-spin"))} · ${(await blocks(s))[0].state}`);
  // the slider still leads to the picture-only preview
  await typeNumber(s, "spinDuration", 2);
  const offer = s.page.locator('[data-scene-picture-only="spinDuration"]');
  expect((await offer.count()) === 1, "the picture-only preview is no longer offered for a value the sound does not fit");
  expect(instanceOf(await saved(s), "can-spin").parameters.spinDuration === undefined, "a value the sound does not fit was kept without asking");
  await close(s);
  return `spin duration: 1 of ${spin.declared}; time between glints: ${gap.values.length} of ${gap.declared}`;
});

await check(11, "the sound warning is one sentence with the full explanation one click away; the body-color explanation is still there", async () => {
  const s = await session({ project: proofJson("proof-d-retimed") });
  await selectScene(s, "zero");
  const box = s.page.locator('[data-scene-inspector] [data-scene-warning="approximate"]');
  const summary = (await box.locator("summary").innerText()).replace(/\s+/g, " ");
  expect(/^6 sound effects use approximate timing\.$/.test(summary), `the sentence: ${summary}`);
  expect(!(await box.evaluate((e) => e.open)), "the long explanation is open from the start");
  await box.locator("summary").click();
  const whole = (await box.innerText()).replace(/\s+/g, " ");
  expect(/Regenerate audio for the updated animation/.test(whole), `opened: ${whole}`);
  const body = (await setting(s, "bodyColor").innerText()).replace(/\s+/g, " ");
  expect(/a label that covers the whole can hides it/.test(body), `under the body color: ${body}`);
  // the line above the transport and the block still warn, and the export still says so (not weakened)
  expect((await s.page.locator('.alds-scene-warning[data-scene-warning="approximate"]').count()) === 1 && (await blocks(s))[0].state === "approximate", "the warning outside the inspector is gone");
  await close(s);
});

// ———————————————————————————————— 12. sound ————————————————————————————————
await check(12, "three scenes bring sixteen sounds; each scene's sounds are its own and move with it", async () => {
  const s = await blank();
  await add(s, "alds-hook-reveal");
  await add(s, "alds-can-spin");
  await duplicateFromInspector(s);
  let project = await saved(s);
  let r = resolved(project);
  expect(r.ok, `the saved project does not resolve: ${JSON.stringify(r.errors ?? []).slice(0, 200)}`);
  const sounds = soundClips(r.project);
  expect(sounds.length === 16, `${sounds.length} sound clips`);
  const impacts = impactsOf(r);
  expect(same(impacts, [299, 419]), `impacts at ${impacts}`);
  const cuesOf = (res, id) => res.instances.find((i) => i.id === id).cues.map((c) => c.timelineStart);
  const before = cuesOf(r, "can-spin-2");
  await s.page.locator("[data-scene-start=\"frame\"]").fill("390");
  await s.page.locator("[data-scene-start=\"frame\"]").press("Enter");
  await s.page.waitForTimeout(300);
  project = await saved(s);
  r = resolved(project);
  expect(same(cuesOf(r, "can-spin-2"), before.map((f) => f + 30)), `the copy's sounds: ${cuesOf(r, "can-spin-2")} · before ${before}`);
  expect(soundClips(r.project).length === 16, "a sound was lost or doubled when the scene moved");
  await close(s);
  return "16 sound clips; impacts at frames 299 and 419";
});

await check(12, "one scene that needs new sound keeps the whole film from being exported, although the other scenes have theirs", async () => {
  const s = await blank();
  await add(s, "alds-hook-reveal");
  await add(s, "alds-can-spin");
  await duplicateFromInspector(s);
  await typeNumber(s, "spinDuration", 2);
  await s.page.locator('[data-scene-picture-only="spinDuration"]').click();
  await s.page.waitForTimeout(400);
  const project = await saved(s);
  expect(instanceOf(project, "can-spin-2").sound === "regenerate" && !("sound" in instanceOf(project, "can-spin")), `saved: ${JSON.stringify(project.scenes.map((i) => [i.id, i.sound]))}`);
  const list = await blocks(s);
  expect(same(list.map((b) => b.state), ["ok", "ok", "regenerate"]), `blocks: ${list.map((b) => b.state)}`);
  const tag = (await s.page.locator("[data-scene-picture-only]").first().innerText()).replace(/\s+/g, " ");
  expect(/Picture only/.test(tag), `the preview is not labelled: ${tag}`);
  const line = (await s.page.locator('.alds-scene-warning[data-scene-warning="regenerate"]').innerText()).replace(/\s+/g, " ");
  expect(new RegExp(CAN.name + " copy").test(line), `the warning does not call the scene by its name: ${line}`);
  await shot(s, "12-one-scene-needs-sound");
  if (STATIC) {
    await close(s);
    return "export refusal is checked with the development server";
  }
  const said = await refusedExport(s);
  expect(/sound/i.test(said) && /can-spin-2/.test(said), `Export video said: ${said.slice(0, 240) || "nothing"}`);
  expect(!(await s.page.locator('.topbar a.btn[href^="/api/export/"]').count()), "a film was exported");
  await close(s);
});

// ———————————————————————————————— 15. recovery ————————————————————————————————
await check(15, "removing every scene gives the empty state again, and each removal can be undone", async () => {
  const s = await blank();
  await add(s, "alds-hook-reveal");
  await add(s, "alds-can-spin");
  const full = await saved(s);
  for (const id of ["can-spin", "hook-reveal"]) {
    await selectScene(s, id);
    await s.page.keyboard.press("Delete");
    await s.page.waitForTimeout(250);
  }
  const project = await saved(s);
  expect(!(project.scenes ?? []).length && (await s.page.locator("[data-empty-commercial]").count()) === 1 && (await lengthLine(s)).frames === 0, `after removing all: ${JSON.stringify(project.scenes)}`);
  expect((await s.page.locator("[data-scene-row-empty]").count()) === 1, "an empty commercial has no row that says where scenes go");
  await undo(s);
  await undo(s);
  expect(same(await saved(s), full), "two Undos do not bring both scenes back");
  await close(s);
});

await check(15, "a commercial built from the library is exported as JSON, opened in another window, and is the same project", async () => {
  const s = await blank();
  await add(s, "alds-hook-reveal");
  await setName(s, "Opening Product Reveal");
  await typeText(s, "revealLine", "Two cans.");
  await add(s, "alds-can-spin");
  await typeNumber(s, "spinTurns", -1);
  await duplicateFromInspector(s);
  await setName(s, "Second can");
  await typeHex(s, "accentColor", "#F08A5D");
  await undo(s);
  await redo(s);
  const project = await saved(s);
  const [download] = await Promise.all([s.page.waitForEvent("download"), s.page.click(".topbar .btn:has-text('Export JSON')")]);
  const file = path.join(OUT, "15-built-from-library.json");
  await download.saveAs(file);
  expect(same(JSON.parse(fs.readFileSync(file, "utf8")), project), "Export JSON does not write the project as it is");
  expect(clipCount(project) === 0 && project.scenes.length === 3, "the exported project holds resolved layers");
  await close(s);
  const again = await session();
  expect((await importFile(again, file)).length === 0, "the exported project does not open");
  expect(same(await saved(again), project), "the reopened project differs");
  const list = await blocks(again);
  expect(same(list.map((b) => [b.label, b.start, b.state]), [["Opening Product Reveal", 0, "ok"], [CAN.name, 240, "ok"], ["Second can", 360, "ok"]]), `blocks: ${JSON.stringify(list)}`);
  await close(again);
});

await check(15, "the scene files and the pictures they ship with are as they were before these checks", async () => {
  expect(same(sharedFiles(), sharedBefore), "a shared file changed");
  return `${sharedBefore.length} files, same SHA-256`;
});

// ———————————————————————————————— 16. window sizes ————————————————————————————————
for (const [width, height] of VIEWPORTS) {
  await check(16, `${width} × ${height}: new commercial, the library, adding and duplicating are all within the window`, async () => {
    const s = await session({ viewport: { width, height } });
    const inside = (sel) =>
      s.page.$$eval(
        sel,
        (els, [w, h]) =>
          els
            .map((e) => {
              const r = e.getBoundingClientRect();
              return { text: (e.innerText || e.getAttribute("aria-label") || e.className).toString().slice(0, 24), l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width) };
            })
            .filter((r) => r.w === 0 || r.l < 0 || r.r > w + 0.5 || r.t < 0 || r.b > h + 0.5),
        [width, height],
      );
    expect((await inside(".topbar .btn, .topbar select")).length === 0, `top bar controls outside the window: ${JSON.stringify(await inside(".topbar .btn, .topbar select"))}`);
    await newCommercial(s, null);
    expect((await inside("[data-new-commercial-dialog], [data-new-commercial-dialog] .btn")).length === 0, "the question does not fit the window");
    await s.page.click("[data-new-commercial-confirm]");
    await s.page.waitForSelector("[data-empty-commercial]");
    expect((await inside("[data-empty-commercial], [data-empty-browse]")).length === 0, "the empty state does not fit the preview");
    const stage = await s.page.locator(".preview-stage").boundingBox();
    const card = await s.page.locator("[data-empty-commercial]").boundingBox();
    expect(card.y >= stage.y - 1 && card.y + card.height <= stage.y + stage.height + 1, `the empty state (${Math.round(card.height)} px) is taller than the preview (${Math.round(stage.height)} px)`);
    await s.page.click("[data-empty-browse]");
    await s.page.waitForSelector("[data-scene-library]");
    // the first row's buttons can be reached without scrolling; every row's after scrolling to it
    const panel = await s.page.locator(".lib-scroll, .library").first().boundingBox();
    const firstAdd = await s.page.locator("[data-scene-add]").first().boundingBox();
    expect(firstAdd.y + firstAdd.height <= height && firstAdd.x >= panel.x && firstAdd.x + firstAdd.width <= panel.x + panel.width + 1, `the first Add to end is at ${JSON.stringify(firstAdd)}`);
    for (const id of listScenes()) {
      await s.page.locator(`[data-scene-entry="${id}"] [data-scene-add="playhead"]`).scrollIntoViewIfNeeded();
      const cut = await s.page.$eval(`[data-scene-entry="${id}"]`, (e) => e.scrollWidth > e.clientWidth + 1);
      expect(!cut, `${id}: the row is wider than the library`);
    }
    await add(s, "alds-hook-reveal");
    await add(s, "alds-can-spin");
    await duplicateFromInspector(s);
    expect((await startsAre(s, { "hook-reveal": 0, "can-spin": 240, "can-spin-2": 360 })), `blocks: ${JSON.stringify(await starts(s))}`);
    expect((await inside(".topbar .btn, .topbar select")).length === 0, "top bar controls outside the window after adding scenes");
    const bad = await s.page.$$eval("[data-scene-inspector] input, [data-scene-inspector] button, [data-scene-inspector] select", (els) => {
      const panelBox = document.querySelector(".inspector").getBoundingClientRect();
      return els.map((e) => ({ r: e.getBoundingClientRect(), name: e.dataset.sceneControl || e.dataset.sceneNumber || e.className })).filter((x) => x.r.width > 0 && (x.r.left < panelBox.left - 1 || x.r.right > panelBox.right + 1)).map((x) => x.name);
    });
    expect(bad.length === 0, `inspector controls wider than the panel: ${bad.slice(0, 5)}`);
    const length = await s.page.locator("[data-commercial-length]").boundingBox();
    expect(length.x + length.width <= width && length.width > 100, `the length line: ${JSON.stringify(length)}`);
    const noticeBox = await s.page.locator("[data-scene-action]").boundingBox();
    expect(noticeBox && noticeBox.x + noticeBox.width <= width, "the notice of what was done is outside the window");
    await shot(s, `16-${width}x${height}`);
    await close(s);
  });
}

// ———————————————————————————————— 13. the three-scene commercial ————————————————————————————————
const exportNow = async (s, name) => {
  const started = Date.now();
  const asked = s.dialogs.length;
  await s.page.locator("header.topbar .btn.primary").click();
  const link = s.page.locator('.topbar a.btn[href^="/api/export/"]');
  for (;;) {
    if ((await link.count()) > 0) break;
    if (s.dialogs.length > asked) throw new Error(`the export answered with a message: ${s.dialogs[asked].message.slice(0, 300)}`);
    const failed = s.page.locator(".topbar .btn.danger");
    if (await failed.count()) throw new Error(`the render failed: ${await failed.getAttribute("title").catch(() => "")}`);
    expect(Date.now() - started < 60 * 60_000, "no file after 60 minutes");
    await s.page.waitForTimeout(500);
  }
  const seconds = (Date.now() - started) / 1000;
  const title = (await link.getAttribute("title")).replace(/^workbench\//, "");
  const file = path.join(repo, "workbench", title);
  expect(fs.existsSync(file), `the export is not at workbench/${title}`);
  const notes = await s.page.$$eval(".topbar .alds-export-note, [data-export-scenes] span", (els) => els.map((e) => e.getAttribute("title") || e.textContent.trim()));
  await shot(s, `13-${name}-exported`);
  const entry = { demo: name, file, seconds: Math.round(seconds), notes, started: new Date(started).toISOString() };
  exported.push(entry);
  return entry;
};

if (ASSEMBLE) {
  const duo = path.join(ART, "alds-zero-duo.svg");
  const peach = path.join(ART, "alds-zero-peach-can.svg");
  if (STATIC) record(13, "the three-scene commercial, from an empty project", "skip", "its artwork is uploaded, and uploading exists only in the development server");
  else if (!ART || !fs.existsSync(duo) || !fs.existsSync(peach)) record(13, "the three-scene commercial, from an empty project", "skip", "--art=<folder> with alds-zero-duo.svg and alds-zero-peach-can.svg is needed");
  else {
    const video = RECORD ? path.join(OUT, "recording") : undefined;
    const marks = [];
    let s;
    await (async () => {
      try {
        const viewport = { width: 1600, height: 1000 };
        s = await session({ viewport, video });
        const t0 = Date.now();
        const mark = (what) => marks.push({ what, at: (Date.now() - t0) / 1000 });
        const pause = (ms = 900) => s.page.waitForTimeout(RECORD ? ms : 150);
        mark("the editor as it opens: the demo project");
        await pause(1500);
        // 1 · a new, empty commercial
        await newCommercial(s, null);
        await pause(1800);
        await s.page.click("[data-new-commercial-confirm]");
        await s.page.waitForSelector("[data-empty-commercial]");
        await s.page.locator(".project-name").fill("ALDS zero · now in Peach");
        mark("empty commercial");
        await pause(1500);
        await shot(s, "13-1-blank-commercial");
        // 2 · the campaign's colors, in the Brand tab (the hook scene takes its colors from the brand)
        await s.page.locator(".lib-tabs button", { hasText: "ALDS" }).first().click();
        await s.page.click('[data-alds-sub="brand"]');
        await s.page.waitForSelector(".alds-brand");
        const brandText = async (label, value) => {
          const field = s.page.locator(".alds-brand label.prop-row", { hasText: label }).locator('input[type="text"]').first();
          await field.fill(value);
          await field.press("Tab");
        };
        await brandText("Brand name", "ALDS zero");
        await brandText("Tagline", "Original and Peach");
        const brandColor = async (label, hex) => {
          const field = s.page.locator(".alds-brand label.prop-row", { hasText: label }).locator('input[type="text"]').first();
          await field.scrollIntoViewIfNeeded();
          await field.fill(hex);
          await field.press("Tab");
          await s.page.waitForTimeout(120);
        };
        const colorRows = await s.page.$$eval(".alds-brand label.prop-row", (els) => els.filter((e) => e.querySelector('input[type="color"]')).map((e) => e.querySelector(".prop-label").textContent));
        measurements.brandColorRows = colorRows;
        mark("brand colors");
        await brandColor("Accent", "#F08A5D");
        await pause();
        // 3 · the Scenes library
        await s.page.click('[data-alds-sub="scenes"]');
        await s.page.waitForSelector("[data-scene-library]");
        mark("the Scenes library");
        await pause(1800);
        await shot(s, "13-2-scene-library");
        // 4 · look at the hook scene, then add it
        await s.page.click('[data-scene-preview="alds-hook-reveal"]');
        await s.page.waitForSelector("[data-scene-previewing]");
        await pause(1800);
        await shot(s, "13-3-scene-preview");
        await settle(s, () => s.page.click('[data-scene-preview-add="end"]'));
        mark("hook scene added");
        await pause(1500);
        await shot(s, "13-4-scene-inserted");
        expect((await startsAre(s, { "hook-reveal": 0 })), `after the first scene: ${JSON.stringify(await starts(s))}`);
        await setName(s, "Opening Product Reveal");
        await uploadArtwork(s, "product", duo);
        rememberUpload(await artworkOf(s, "product"));
        await typeText(s, "kicker", "NEW · ALDS ZERO PEACH");
        await typeText(s, "headline", "ALDS zero.\n*Now in Peach.*");
        await typeText(s, "subline", "A second flavour joins the Original.");
        await typeNumber(s, "focusX", 71);
        await typeNumber(s, "focusY", 71);
        await typeText(s, "revealLine", "Original and Peach.");
        await typeText(s, "detailLabel", "NEW FLAVOUR");
        await typeNumber(s, "statValue", 2);
        await typeText(s, "statSuffix", " flavours");
        await typeText(s, "statLabel", "in the range");
        mark("hook scene customized");
        await seek(s, 70);
        await pause(1500);
        await shot(s, "13-5-hook-customized");
        // 5 · the first can
        await add(s, "alds-can-spin");
        expect((await starts(s))["can-spin"] === 240, `the can scene starts at ${(await starts(s))["can-spin"]}`);
        await setName(s, "Original Can Spin");
        // a little further from the lens at the closest point, so the whole name stays inside the social safe zone
        await typeNumber(s, "zoomAmount", 1.5);
        mark("can scene added at 8 s");
        await pause(1500);
        // 6 · its copy, changed on its own
        const said = await settle(s, () => s.page.keyboard.press("Control+d"));
        expect((await starts(s))["can-spin-2"] === 360 && /right after the original/.test(said.text), `the copy: ${JSON.stringify(await starts(s))} · ${said.text}`);
        mark("can scene duplicated with Ctrl+D");
        await pause(1500);
        await shot(s, "13-6-scene-duplicated");
        await setName(s, "Peach Edition");
        await uploadArtwork(s, "labelArt", peach);
        rememberUpload(await artworkOf(s, "labelArt"));
        await typeHex(s, "accentColor", "#F08A5D");
        await typeHex(s, "backgroundColor", "#100B09");
        await typeHex(s, "backgroundGlow", "#8A3F22");
        await typeHex(s, "highlightColor", "#FFD9C2");
        await typeNumber(s, "spinTurns", -1);
        mark("the copy customized: label, colors, spin direction");
        await seek(s, 440);
        await pause(1800);
        await s.page.locator('[data-scene-instance="can-spin-2"]').scrollIntoViewIfNeeded();
        await shot(s, "13-7-three-scene-timeline");
        // 7 · what was built
        const project = await saved(s);
        const r = resolved(project);
        expect(r.ok, `the project does not resolve: ${JSON.stringify(r.errors ?? []).slice(0, 300)}`);
        const impacts = impactsOf(r);
        const facts = {
          size: `${project.width}×${project.height}`,
          fps: project.fps,
          contentFrames: (await lengthLine(s)).frames,
          instances: project.scenes.map((i) => ({ id: i.id, name: i.name, scene: i.scene, start: i.start })),
          soundClips: soundClips(r.project).length,
          impacts,
          ownClips: clipCount(project),
          warnings: await s.page.locator(".alds-scene-warning").count(),
          states: (await blocks(s)).map((b) => b.state),
        };
        measurements.assembly = facts;
        expect(facts.size === "1080×1920" && facts.fps === 30 && facts.contentFrames === 480, `size and length: ${JSON.stringify(facts)}`);
        expect(same(facts.instances.map((i) => [i.scene, i.start]), [["alds-hook-reveal", 0], ["alds-can-spin", 240], ["alds-can-spin", 360]]), `instances: ${JSON.stringify(facts.instances)}`);
        expect(facts.soundClips === 16 && same(facts.impacts, [299, 419]) && facts.ownClips === 0 && facts.warnings === 0 && facts.states.every((x) => x === "ok"), `sound: ${JSON.stringify(facts)}`);
        // 8 · play a little, then save and export
        await seek(s, 0);
        await s.page.locator(".transport .btn-play").click();
        mark("playing from the start");
        await s.page.waitForTimeout(RECORD ? 9000 : 1500);
        await s.page.locator(".transport .btn-play").click();
        const [download] = await Promise.all([s.page.waitForEvent("download"), s.page.click(".topbar .btn:has-text('Export JSON')")]);
        const json = path.join(OUT, "alds-zero-now-in-peach.json");
        await download.saveAs(json);
        expect(same(JSON.parse(fs.readFileSync(json, "utf8")), project), "Export JSON does not write the project as it is");
        mark("project JSON exported");
        await pause(1200);
        let entry = null;
        if (EXPORT) {
          mark("Export video pressed");
          entry = await exportNow(s, "three-scene-commercial");
          entry.json = json;
          mark("export finished");
          await pause(2500);
        }
        measurements.assemblyMarks = marks;
        record(13, "the three-scene commercial, from an empty project", "pass", `480 frames, 3 scenes, 16 sound clips, impacts at 299 and 419${entry ? `; exported in ${entry.seconds} s to ${path.relative(repo, entry.file)}` : ""}`);
      } catch (e) {
        if (s) await shot(s, "13-failed").catch(() => {});
        record(13, "the three-scene commercial, from an empty project", "fail", String(e?.message ?? e).split("\n").slice(0, 4).join(" | "));
      }
    })();
    if (s) {
      const recorded = video ? await s.page.video()?.path().catch(() => null) : null;
      await close(s);
      if (recorded) fs.renameSync(recorded, path.join(OUT, "recording.webm"));
      if (video) fs.rmSync(video, { recursive: true, force: true });
    }
  }
}

await statsContext.close();
await browser.close();
// the pictures the checks uploaded are removed; the demonstration's stay, the exported project names them
if (!ASSEMBLE) for (const file of madeUploads) if (file.startsWith(UPLOADS + path.sep) && fs.existsSync(file)) fs.rmSync(file);

const name = ONLY_ASSEMBLE ? `assembly${EXPORT ? "-exported" : ""}.json` : "browser-verification.json";
const summary = {
  url: URL_BASE,
  mode: STATIC ? "production build (vite preview)" : "development server",
  when: new Date().toISOString(),
  passed: results.filter((r) => r.status === "pass").length,
  failed: results.filter((r) => r.status === "fail").length,
  skipped: results.filter((r) => r.status === "skip").length,
  consoleErrors,
  expectedRefusals: [...new Set(expectedRefusals)],
  measurements,
  exported,
  uploadsKept: ASSEMBLE ? [...madeUploads].map((f) => path.relative(repo, f)) : [],
  results,
};
fs.writeFileSync(path.join(OUT, name), JSON.stringify(summary, null, 2));
console.log(`\n${summary.passed} passed, ${summary.failed} failed, ${summary.skipped} skipped · console errors: ${consoleErrors.length} · ${path.join(OUT, name)}`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 8).join("\n"));
process.exit(summary.failed || consoleErrors.length ? 1 : 0);
