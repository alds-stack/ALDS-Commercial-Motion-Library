#!/usr/bin/env node
// ALDS Phase 3B.1B: customizing a scene in the Workbench, driven in a real browser.
//
//   node scripts/verify-scene-editing-browser.mjs --url=http://127.0.0.1:5173 --out=<folder>            # development server
//   node scripts/verify-scene-editing-browser.mjs --url=http://127.0.0.1:4173 --out=<folder> --static   # production build (vite preview)
//   node scripts/verify-scene-editing-browser.mjs --url=... --out=<folder> --points=6,9                 # only these sections
//   node scripts/verify-scene-editing-browser.mjs --url=... --out=<folder> --demos=a,b,c,d,e,f          # the six demonstrations, start to finish
//   node scripts/verify-scene-editing-browser.mjs --url=... --out=<folder> --demos=a,c --export         # ...each ending with the Export button
//   node scripts/verify-scene-editing-browser.mjs --url=... --out=<folder> --demos=e --export --format=prores   # ...as MOV ProRes 4444 (or png-seq, still)
//   node scripts/verify-scene-editing-browser.mjs --url=... --out=<folder> --demos=a --record           # ...recorded as a video of the screen
//
// It opens the editor in a fresh browser profile and does what a person would: selects a scene, drags sliders,
// types, picks colors and artwork, drags blocks on the timeline, removes, undoes, reloads. Nothing is done by
// writing a project file: every change goes through a control. The checks are numbered after the sections of
// the phase brief ([4] inspector, [5] artwork, [6] sound, [7] live preview and undo steps, [8] reset, [9] timeline,
// [10] removal, [11] layout, [12] save and reopen). A check that cannot run in the given mode is reported as
// skipped, with the reason: uploading and exporting exist only in the development server.
//
// Needs Playwright with a Chromium it can start. It is not a dependency of this repository: install it where
// you run this (`npm i -D playwright && npx playwright install chromium`), or run it where it already is.
// Screenshots, downloaded project files, recordings and the result table go to --out. The upload checks write
// small pictures to workbench/public/uploads (ignored by git) and remove them again.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, "..", "..");
const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const flag = (name) => process.argv.includes(`--${name}`);
const URL_BASE = arg("url", "http://127.0.0.1:5173").replace(/\/$/, "");
const OUT = path.resolve(arg("out", path.join(process.cwd(), "scene-editing-browser-check")));
const STATIC = flag("static");
const POINTS = (arg("points", "") || "").split(",").filter(Boolean); // empty: every section
const DEMOS = (arg("demos", "") || "").split(",").filter(Boolean);
const EXPORT = flag("export");
const FORMAT = arg("format", "mp4"); // of the demonstrations' exports
const RECORD = flag("record");
const ONLY_DEMOS = DEMOS.length > 0 && !POINTS.length;
const STORE_KEY = "shotcraft-workbench-project-v1";
const SCENES = path.join(repo, "alds/projects/scenes");
const UPLOADS = path.join(repo, "workbench/public/uploads");
const proofPath = (name) => path.join(SCENES, `${name}.json`);
const proofJson = (name) => JSON.parse(fs.readFileSync(proofPath(name), "utf8"));
const sceneFile = (id) => JSON.parse(fs.readFileSync(path.join(repo, "alds/scenes", `${id}.scene.json`), "utf8"));
const CAN = sceneFile("alds-can-spin");
const HOOK = sceneFile("alds-hook-reveal");
const YUZU_ART = "alds/demo/label-wrap/sparkling-yuzu-can.svg";
const TIN_ART = "alds/demo/label-wrap/cold-brew-tin.svg";
const ZERO_ART = "alds/demo/label-wrap/alds-zero-can.svg";

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  console.error("verify-scene-editing-browser: Playwright is not installed here. Install it (npm i -D playwright && npx playwright install chromium) and run again.");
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
const wanted = (point) => (ONLY_DEMOS ? false : !POINTS.length || POINTS.includes(String(point)));
const run = async (point, name, fn) => {
  try {
    const detail = await fn();
    record(point, name, "pass", detail ?? "");
  } catch (e) {
    record(point, name, "fail", String(e?.message ?? e).split("\n").slice(0, 4).join(" | "));
  }
};
const check = async (point, name, fn) => wanted(point) && run(point, name, fn);
const skip = (point, name, why) => wanted(point) && record(point, name, "skip", why);
const expect = (condition, message) => {
  if (!condition) throw new Error(message);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// software WebGL: the editor's 3D preview needs a GL context, and a machine without a GPU has none otherwise
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

/** A fresh profile. `project` is what the browser has saved when the editor starts (as after an earlier visit). */
const session = async ({ project, viewport = { width: 1600, height: 1000 }, video } = {}) => {
  const context = await browser.newContext({ viewport, acceptDownloads: true, ...(video ? { recordVideo: { dir: video, size: viewport } } : {}) });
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
  const s = { context, page, dialogs: [], answer: true, exportRequests: 0 };
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const from = m.location()?.url ?? "";
    // answers this script asks for: the refusal of a film without its sound (400), an upload service that is not there (404)
    if (/\/api\/export$/.test(from) && /status of 400/.test(m.text())) return void expectedRefusals.push("export 400");
    if (/\/api\/alds\/upload/.test(from) && /status of (404|4\d\d)/.test(m.text())) return void expectedRefusals.push("upload refused");
    if (/uploads\/.*(not-a-picture|gone)/.test(from)) return void expectedRefusals.push("picture that cannot be read");
    consoleErrors.push(`${m.text()} @ ${from || page.url()}`);
  });
  page.on("pageerror", (e) => consoleErrors.push(`uncaught: ${e.message}`));
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/api\/export$/.test(r.url())) s.exportRequests++;
  });
  page.on("dialog", async (d) => {
    s.dialogs.push({ type: d.type(), message: d.message() });
    if (s.answer) await d.accept();
    else await d.dismiss();
  });
  await page.goto(`${URL_BASE}/`, { waitUntil: "networkidle" });
  await page.waitForSelector(".timeline");
  return s;
};
const importFile = async (s, file) => {
  const before = s.dialogs.length;
  await s.page.setInputFiles('header.topbar input[type="file"]', file);
  await s.page.waitForTimeout(900);
  await s.page.waitForLoadState("networkidle");
  return s.dialogs.slice(before);
};
const savedNow = (s) => s.page.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORE_KEY);
/** What is saved once the editor's delayed save (0.8 s after a change) has settled. */
const saved = async (s) => {
  const read = () => s.page.evaluate((k) => localStorage.getItem(k), STORE_KEY);
  let value = await read();
  for (let stable = 0, waited = 0; stable < 4 && waited < 10_000; waited += 300) {
    await s.page.waitForTimeout(300);
    const now = await read();
    stable = now === value ? stable + 1 : 0;
    value = now;
  }
  return JSON.parse(value);
};
const instanceOf = (project, id) => (project.scenes ?? []).find((i) => i.id === id);
const ppf = (s) => s.page.$eval('.tl-toolbar input[type="range"]', (e) => Number(e.value));
/** Blocks as [id, start frame, frames, row], read from the timeline. */
const blocks = (s) => s.page.$$eval("[data-scene-instance]", (els) => els.map((e) => [e.dataset.sceneInstance, Number(e.dataset.sceneStart), e.dataset.sceneState, Number(e.dataset.sceneLane)]));
// Phase 3B.1C: the time after the slash is now the commercial's own length (`film`). How long the player runs,
// which is the content and one second after it (`total`), is on the same element.
const timecode = async (s) => {
  const text = await s.page.$eval(".timecode", (e) => e.textContent);
  const [now, film] = text.split("/").map((part) => {
    const m = /(\d+):(\d+)\.(\d+)/.exec(part);
    return (Number(m[1]) * 60 + Number(m[2])) * 30 + Number(m[3]);
  });
  const total = await s.page.$eval(".timecode [data-player-length]", (e) => Number(e.dataset.playerLength)).catch(() => null);
  return { now, total, film };
};
/** Click the ruler at a frame, as a person does to move the playhead. */
const seek = async (s, frame) => {
  const box = await s.page.locator(".ruler").boundingBox();
  const k = await ppf(s);
  await s.page.mouse.click(box.x + frame * k + 0.2, box.y + box.height / 2);
  await s.page.waitForTimeout(350);
  return (await timecode(s)).now;
};
const selectScene = async (s, id) => {
  await s.page.locator(`[data-scene-instance="${id}"]`).click({ position: { x: 6, y: 6 } });
  await s.page.waitForSelector(`[data-scene-inspector="${id}"]`);
  await s.page.waitForTimeout(250); // the strips under the sliders are worked out right after the panel is drawn
};
const undoButton = (s) => s.page.locator(".topbar .btn", { hasText: "Undo" });
const redoButton = (s) => s.page.locator(".topbar .btn", { hasText: "Redo" });
/** How many undo steps there are: Undo is pressed until it greys out, then Redo as often. Works in both modes. */
const undoSteps = async (s) => {
  let n = 0;
  while (await undoButton(s).isEnabled()) {
    await undoButton(s).click();
    n++;
    expect(n < 60, "Undo never greys out");
  }
  for (let i = 0; i < n; i++) await redoButton(s).click();
  await s.page.waitForTimeout(150);
  return n;
};
const setting = (s, id) => s.page.locator(`[data-scene-setting="${id}"]`);
const shownNumber = async (s, id) => Number(await s.page.locator(`[data-scene-number="${id}"]`).inputValue());
const noteOf = async (s, id) => {
  const at = s.page.locator(`[data-scene-note="${id}"]`);
  return (await at.count()) ? { kind: await at.getAttribute("data-scene-note-kind"), text: (await at.innerText()).replace(/\s+/g, " ").trim() } : null;
};
const scrollTo = async (s, id) => setting(s, id).scrollIntoViewIfNeeded();
/** Where on a slider a value sits (Chromium's thumb is 16 px wide and stays inside the track). */
const sliderPoint = async (s, id, value) => {
  const slider = s.page.locator(`[data-scene-control="${id}"]`);
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  const [min, max] = await slider.evaluate((e) => [Number(e.min), Number(e.max)]);
  return { x: box.x + 8 + ((value - min) / (max - min)) * (box.width - 16), y: box.y + box.height / 2 };
};
/** Press on the slider's thumb and drag it through `values`; `during` runs at each stop. The button is released unless `hold`. */
const dragSlider = async (s, id, values, { during, hold = false } = {}) => {
  const from = await sliderPoint(s, id, await shownNumber(s, id));
  await s.page.mouse.move(from.x, from.y);
  await s.page.mouse.down();
  for (const v of values) {
    const to = await sliderPoint(s, id, v);
    await s.page.mouse.move(to.x, to.y, { steps: 3 });
    await s.page.waitForTimeout(90);
    if (during) await during(v);
  }
  if (!hold) {
    await s.page.mouse.up();
    await s.page.waitForTimeout(150);
  }
};
const typeNumber = async (s, id, text, key = "Enter") => {
  const field = s.page.locator(`[data-scene-number="${id}"]`);
  await field.scrollIntoViewIfNeeded();
  await field.fill(String(text));
  await field.press(key);
  await s.page.waitForTimeout(150);
};
/** Choose a color in the color field: the browser reports the choice and that the field was let go. */
const pickColor = async (s, id, hex) => {
  const field = s.page.locator(`[data-scene-control="${id}"]`);
  await field.scrollIntoViewIfNeeded();
  await field.fill(hex.toLowerCase());
  await s.page.waitForTimeout(150);
};
const typeHex = async (s, id, text) => {
  const field = s.page.locator(`[data-scene-hex="${id}"]`);
  await field.scrollIntoViewIfNeeded();
  await field.fill(text);
  await field.press("Enter");
  await s.page.waitForTimeout(150);
};
const hexOf = (s, id) => s.page.locator(`[data-scene-hex="${id}"]`).inputValue();
const textControl = (s, id) => s.page.locator(`[data-scene-control="${id}"]`);
const typeText = async (s, id, text, end = "Tab") => {
  const field = textControl(s, id);
  await field.scrollIntoViewIfNeeded();
  await field.fill(text);
  if (end) await field.press(end);
  await s.page.waitForTimeout(150);
};
const artworkOf = (s, id) => setting(s, id).locator("[data-image-list]").inputValue();
const pickArtwork = async (s, id, file) => {
  await scrollTo(s, id);
  await setting(s, id).locator("[data-image-list]").selectOption(file);
  await s.page.waitForFunction((sel) => !document.querySelector(sel)?.disabled, `[data-scene-setting="${id}"] .alds-img button.mini`);
  await s.page.waitForTimeout(250);
};
const uploadArtwork = async (s, id, file) => {
  await scrollTo(s, id);
  await setting(s, id).locator('input[type="file"]').setInputFiles(file);
};
const artworkSettled = async (s, id) => {
  await s.page.waitForFunction((sel) => !document.querySelector(sel)?.disabled, `[data-scene-setting="${id}"] .alds-img button.mini`, { timeout: 20_000 });
  await s.page.waitForTimeout(250);
};
const artworkProblem = async (s, id) => {
  const at = setting(s, id).locator("[data-image-problem]");
  return (await at.count()) ? (await at.innerText()).trim() : null;
};
const fixture = (name, content) => {
  const file = path.join(OUT, "fixtures", name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
};
/**
 * An original placeholder label, drawn here: flat colors and a made-up product name, 2050 × 1000 like the
 * library's wraps. With `body` null the label is see-through, so the can's own color shows around the artwork.
 */
const labelSvg = (name, body, ink, accent) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="2050" height="1000" viewBox="0 0 2050 1000">${body ? `<rect width="2050" height="1000" fill="${body}"/>` : ""}` +
  `<rect y="760" width="2050" height="60" fill="${accent}"/><rect y="840" width="2050" height="18" fill="${ink}"/>` +
  `<circle cx="1025" cy="330" r="150" fill="${accent}"/>${body ? `<circle cx="1085" cy="290" r="150" fill="${body}"/>` : `<circle cx="1025" cy="330" r="96" fill="${ink}"/>`}` +
  `<text x="1025" y="640" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="170" fill="${ink}">${name}</text>` +
  `<text x="1025" y="720" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="54" letter-spacing="14" fill="${ink}">PLACEHOLDER ARTWORK</text></svg>`;
const rememberUpload = (publicPath) => publicPath?.startsWith("uploads/") && madeUploads.add(path.join(repo, "workbench/public", publicPath));
const shot = async (s, name, clip) => {
  const file = path.join(OUT, `${name}.png`);
  await s.page.screenshot({ path: file, ...(clip ? { clip } : {}) });
  return file;
};
const inspectorShot = async (s, name, settingId) => {
  if (settingId) await scrollTo(s, settingId);
  await s.page.waitForTimeout(150);
  return shot(s, name);
};

// picture statistics, worked out by the browser itself (no image library needed)
const statsContext = await browser.newContext();
const statsPage = await statsContext.newPage();
const pictureOf = async (s) => {
  const png = await s.page.locator("[data-wb-root]").screenshot();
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
/** Mean difference per color value (0 to 255) between two pictures of the preview. */
const difference = (a, b) => a.small.reduce((t, v, i) => t + Math.abs(v - b.small[i]), 0) / a.small.length;
/** The preview once it has stopped changing (a texture that is still loading, a frame still being drawn). */
const settledPicture = async (s) => {
  let last = await pictureOf(s);
  for (let i = 0; i < 12; i++) {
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
const zero = (extra = {}) => ({ ...proofJson("proof-a-zero-scene"), scenes: [{ ...proofJson("proof-a-zero-scene").scenes[0], ...extra }] });
/** What the Sound status section of the selected scene says, on one line. */
const soundStatus = async (s) => (await s.page.locator("[data-scene-sound]").innerText()).replace(/\s+/g, " ");
const groupsShown = (s) => s.page.$$eval("[data-scene-group]", (els) => els.map((e) => e.dataset.sceneGroup));

// ———————————————————————————————— 4. the editable inspector ————————————————————————————————
await check(4, "the can scene's settings are in the groups Product, Colors, Background, Rotation, Camera, Impact and effects, Sound status", async () => {
  const s = await session({ project: proofJson("proof-a-zero-scene") });
  await selectScene(s, "zero");
  const groups = await groupsShown(s);
  expect(same(groups, ["Product", "Colors", "Background", "Rotation", "Camera", "Impact and effects", "Sound status"]), `groups: ${groups.join(" · ")}`);
  await shot(s, "04-can-inspector");
  await s.context.close();
  return groups.join(" · ");
});
await check(4, "the scene that is not a can has Product artwork, Headline and supporting text, Product positioning, Reveal text, Product statistics, Sound status", async () => {
  const s = await session({ project: proofJson("proof-e-hook-reveal") });
  await selectScene(s, "puck");
  const groups = await groupsShown(s);
  expect(same(groups, ["Product artwork", "Headline and supporting text", "Product positioning", "Reveal text", "Product statistics", "Sound status"]), `groups: ${groups.join(" · ")}`);
  await shot(s, "04-hook-inspector");
  await s.context.close();
  return groups.join(" · ");
});
for (const [proof, id, def] of [["proof-a-zero-scene", "zero", CAN], ["proof-e-hook-reveal", "puck", HOOK]])
  await check(4, `${def.id}: every setting has the control of its kind, with the scene file's label, range, step and unit`, async () => {
    const s = await session({ project: proofJson(proof) });
    await selectScene(s, id);
    const shown = await s.page.$$eval("[data-scene-setting]", (els) =>
      els.map((e) => ({
        id: e.dataset.sceneSetting,
        type: e.dataset.sceneSettingType,
        label: e.querySelector(".scene-setting-label").textContent.trim(),
        range: [...e.querySelectorAll('input[type="range"]')].map((r) => [Number(r.min), Number(r.max), Number(r.step), Number(r.value)])[0] ?? null,
        number: e.querySelector('input[type="number"]')?.value ?? null,
        unit: e.querySelector(".unit")?.textContent ?? null,
        color: e.querySelector('input[type="color"]')?.value ?? null,
        hex: e.querySelector("input.color-text")?.value ?? null,
        text: e.querySelector('textarea, input[type="text"]:not(.color-text)')?.value ?? null,
        multiline: !!e.querySelector("textarea"),
        image: e.querySelector("[data-image-list]")?.value ?? null,
        thumb: e.querySelector(".alds-img-thumb img")?.getAttribute("src") ?? null,
      })),
    );
    expect(same(shown.map((x) => x.id).sort(), def.parameters.map((p) => p.id).sort()), `settings shown: ${shown.map((x) => x.id).join(", ")}`);
    for (const p of def.parameters) {
      const c = shown.find((x) => x.id === p.id);
      expect(c.type === p.type, `${p.id}: shown as ${c.type}`);
      expect(c.label === p.label && c.label !== p.id, `${p.id}: label "${c.label}"`);
      if (p.type === "number") {
        expect(same(c.range, [p.min, p.max, p.step, p.default]), `${p.id}: slider ${JSON.stringify(c.range)}, the file says ${JSON.stringify([p.min, p.max, p.step, p.default])}`);
        expect(Number(c.number) === p.default, `${p.id}: number field ${c.number}`);
        expect((c.unit ?? null) === (p.unit ?? null), `${p.id}: unit "${c.unit}"`);
      } else if (p.type === "color") expect(c.color === p.default.toLowerCase() && c.hex === p.default, `${p.id}: color ${c.color} / ${c.hex}`);
      else if (p.type === "image") expect(c.image === p.default && c.thumb === `/${p.default}`, `${p.id}: picture ${c.image}, thumbnail ${c.thumb}`);
      else expect(c.text === p.default && c.multiline === (p.multiline === true), `${p.id}: text ${JSON.stringify(c.text)}, several lines: ${c.multiline}`);
    }
    // an internal name is never what a person reads as the name of a control
    const ids = new Set(def.parameters.map((p) => p.id));
    expect(!shown.some((x) => ids.has(x.label)), "a control is labelled with its internal name");
    await s.context.close();
    const count = (type) => def.parameters.filter((p) => p.type === type).length;
    return `${def.parameters.length} settings: ${count("number")} number, ${count("color")} color, ${count("text")} text, ${count("image")} image`;
  });

// ———————————————————————————————— 7. live preview and undo steps ————————————————————————————————
await check(7, "a slider drag is shown at once and step by step, saves nothing until it is let go, keeps the playhead, and is one undo step", async () => {
  const s = await session({ project: proofJson("proof-a-zero-scene") });
  await seek(s, 56);
  await selectScene(s, "zero");
  await scrollTo(s, "zoomPeak");
  const before = await settledPicture(s);
  const seen = [];
  let midPicture;
  await dragSlider(s, "zoomPeak", [54, 53, 52, 51, 50], {
    hold: true,
    during: async (v) => {
      seen.push([v, await shownNumber(s, "zoomPeak"), instanceOf(await savedNow(s), "zero").parameters?.zoomPeak ?? null]);
      if (v === 50) midPicture = await settledPicture(s);
    },
  });
  await s.page.waitForTimeout(1300); // longer than the editor's save delay
  expect(seen.every(([asked, shown, kept]) => asked === shown && kept === null), `asked/shown/saved while dragging: ${JSON.stringify(seen)}`);
  expect(instanceOf(await savedNow(s), "zero").parameters === undefined, "the drag was saved before the slider was let go");
  expect(!(await undoButton(s).isEnabled()), "an undo step exists before the slider was let go");
  const moved = difference(before, midPicture);
  expect(moved > 0.3, `the preview did not follow the drag (difference ${moved.toFixed(3)})`);
  expect((await timecode(s)).now === 56, `the playhead moved to frame ${(await timecode(s)).now}`);
  await s.page.mouse.up();
  await s.page.waitForTimeout(200);
  const after = await saved(s);
  expect(same(instanceOf(after, "zero").parameters, { zoomPeak: 50 }), `saved after the drag: ${JSON.stringify(instanceOf(after, "zero").parameters)}`);
  expect((await timecode(s)).now === 56, "the playhead moved when the slider was let go");
  expect(s.exportRequests === 0, "a render was started by a slider");
  const steps = await undoSteps(s);
  expect(steps === 1, `${steps} undo steps for one drag through five values`);
  await undoButton(s).click();
  expect((await shownNumber(s, "zoomPeak")) === 55, "Undo did not bring the slider back");
  expect((await s.page.locator('[data-scene-inspector="zero"]').count()) === 1, "Undo closed the scene's inspector");
  await s.context.close();
  return `5 positions shown, 0 saved in mid-drag, preview difference ${moved.toFixed(2)}, 1 undo step`;
});
await check(7, "each kind of change reaches the preview at once: colors, rotation, zoom amount, zoom timing, splash, glints", async () => {
  const s = await session({ project: proofJson("proof-a-zero-scene") });
  await selectScene(s, "zero");
  const out = [];
  const changes = [
    ["lidColor", 40, () => pickColor(s, "lidColor", "#C2185B")],
    ["accentColor", 40, () => pickColor(s, "accentColor", "#FF8A00")],
    ["backgroundColor", 40, () => pickColor(s, "backgroundColor", "#1B2A4A")],
    ["backgroundGlow", 40, () => pickColor(s, "backgroundGlow", "#8A2F6A")],
    ["spinTurns", 30, () => typeNumber(s, "spinTurns", -1)],
    ["zoomAmount", 59, () => typeNumber(s, "zoomAmount", 1.2)],
    ["zoomPeak", 50, () => typeNumber(s, "zoomPeak", 45)],
    ["splashIntensity", 64, () => typeNumber(s, "splashIntensity", 0)],
    ["glintDelay", 80, () => typeNumber(s, "glintDelay", 0.5)],
  ];
  for (const [id, frame, change] of changes) {
    await seek(s, frame);
    await selectScene(s, "zero");
    const before = await settledPicture(s);
    await change();
    const after = await settledPicture(s);
    const moved = difference(before, after);
    out.push(`${id} ${moved.toFixed(2)}`);
    expect(moved > 0.25, `${id}: the preview at frame ${frame} did not change (difference ${moved.toFixed(3)})`);
    expect((await timecode(s)).now === frame, `${id}: the playhead left frame ${frame}`);
  }
  expect(s.exportRequests === 0, "a render was started");
  measurements.previewDifference = out;
  await s.context.close();
  return `picture difference per change (0 to 255): ${out.join(", ")}`;
});
await check(7, "the can body color: hidden by a label that wraps the whole can (the control says so), shown at once under a see-through label", async () => {
  const s = await session({ project: proofJson("proof-a-zero-scene") });
  await seek(s, 40);
  await selectScene(s, "zero");
  expect(/label that covers the whole can hides it/.test(await setting(s, "bodyColor").innerText()), "the control does not say when the body color shows");
  const full = await settledPicture(s);
  await pickColor(s, "bodyColor", "#7A1F2B");
  const hidden = difference(full, await settledPicture(s));
  expect(hidden < 0.05, `under the full label the picture changed by ${hidden.toFixed(3)}`);
  if (STATIC) {
    await s.context.close();
    return "the hint is shown; the see-through half needs an uploaded label, which the production build cannot take";
  }
  await uploadArtwork(s, "labelArt", fixture("alds-see-through-label.svg", labelSvg("ALDS CLEAR", null, "#FFFFFF", "#2BAEB0")));
  await artworkSettled(s, "labelArt");
  rememberUpload(await artworkOf(s, "labelArt"));
  expect(/^uploads\/alds-see-through-label-/.test(await artworkOf(s, "labelArt")), `the see-through label was not taken: ${await artworkProblem(s, "labelArt")}`);
  const before = await settledPicture(s);
  await pickColor(s, "bodyColor", "#1E63C8");
  const shown = difference(before, await settledPicture(s));
  expect(shown > 0.5, `under the see-through label the picture changed by only ${shown.toFixed(3)}`);
  await shot(s, "07-body-color-under-see-through-label");
  await s.context.close();
  return `picture difference: ${hidden.toFixed(2)} under the full label, ${shown.toFixed(2)} under the see-through one`;
});
await check(7, "text, product position and the counted figure of the other scene reach the preview at once", async () => {
  const s = await session({ project: proofJson("proof-e-hook-reveal") });
  await selectScene(s, "puck");
  const out = [];
  const changes = [
    ["headline", 60, () => typeText(s, "headline", "Clip on.\n*Go further.*")],
    ["subline", 70, () => typeText(s, "subline", "A second line of supporting text, changed in the inspector")],
    ["focusX", 150, () => typeNumber(s, "focusX", 20)],
    ["statValue", 235, () => typeNumber(s, "statValue", 123456)],
  ];
  for (const [id, frame, change] of changes) {
    await seek(s, frame);
    await selectScene(s, "puck");
    const before = await settledPicture(s);
    await change();
    const after = await settledPicture(s);
    const moved = difference(before, after);
    out.push(`${id} ${moved.toFixed(2)}`);
    expect(moved > 0.1, `${id}: the preview at frame ${frame} did not change (difference ${moved.toFixed(3)})`);
  }
  await s.context.close();
  return `picture difference per change: ${out.join(", ")}`;
});
await check(7, "an edit during playback does not restart it or send the playhead back", async () => {
  const s = await session({ project: proofJson("proof-e-hook-reveal") });
  await selectScene(s, "puck");
  await s.page.locator(".btn-play").click();
  await s.page.waitForTimeout(1200);
  const t1 = (await timecode(s)).now;
  await typeNumber(s, "focusY", 60);
  const t2 = (await timecode(s)).now;
  await s.page.waitForTimeout(600);
  const t3 = (await timecode(s)).now;
  await s.page.locator(".btn-play").click();
  expect(t1 > 5 && t2 >= t1 && t3 > t2, `frames before the edit, right after it, 0.6 s later: ${t1}, ${t2}, ${t3}`);
  expect(instanceOf(await saved(s), "puck").parameters.focusY === 60, "the edit was not kept");
  await s.context.close();
  return `frame ${t1} → ${t2} → ${t3}: it went on playing`;
});
await check(7, "a typed number is one undo step; typing the value it already has is none", async () => {
  const s = await session({ project: proofJson("proof-a-zero-scene") });
  await selectScene(s, "zero");
  await typeNumber(s, "splashIntensity", 1);
  await typeNumber(s, "zoomAmount", "1.70");
  expect(!(await undoButton(s).isEnabled()), "an unchanged value made an undo step");
  await typeNumber(s, "splashIntensity", 1.4, "Tab");
  expect((await undoSteps(s)) === 1, "a typed number is not exactly one undo step");
  await typeNumber(s, "splashIntensity", 1.43);
  expect((await shownNumber(s, "splashIntensity")) === 1.45, `a number between two steps went to ${await shownNumber(s, "splashIntensity")}, not to the nearest step`);
  expect(same(instanceOf(await saved(s), "zero").parameters, { splashIntensity: 1.45 }), "saved settings");
  await s.context.close();
});
await check(7, "a color chosen in the picker is one undo step; a typed color is one; a text that is not a color changes nothing and says so", async () => {
  const s = await session({ project: proofJson("proof-a-zero-scene") });
  await selectScene(s, "zero");
  await pickColor(s, "bodyColor", "#7A1F2B");
  expect((await hexOf(s, "bodyColor")) === "#7A1F2B", `the color field shows ${await hexOf(s, "bodyColor")}`);
  expect((await undoSteps(s)) === 1, "one color choice is not one undo step");
  await typeHex(s, "lidColor", "c0c4c8");
  expect((await hexOf(s, "lidColor")) === "#C0C4C8", `typed without #: ${await hexOf(s, "lidColor")}`);
  expect((await undoSteps(s)) === 2, "a typed color is not one more undo step");
  await typeHex(s, "accentColor", "teal");
  const note = await noteOf(s, "accentColor");
  expect(note?.kind === "bad" && /is not a color/.test(note.text), `said about "teal": ${JSON.stringify(note)}`);
  expect((await hexOf(s, "accentColor")) === "#5AA672" && (await undoSteps(s)) === 2, "a refused color changed something");
  const kept = instanceOf(await saved(s), "zero").parameters;
  expect(same(kept, { bodyColor: "#7A1F2B", lidColor: "#C0C4C8" }), `saved: ${JSON.stringify(kept)}`);
  for (const v of Object.values(kept)) expect(/^#[0-9A-F]{6}$/.test(v), `a scene color that is not a plain hexadecimal color was saved: ${v}`);
  await shot(s, "07-color-controls");
  await s.context.close();
});
await check(7, "text is shown as it is typed, kept when the field is left (one undo step), and Escape puts it back", async () => {
  const s = await session({ project: proofJson("proof-e-hook-reveal") });
  await seek(s, 60);
  await selectScene(s, "puck");
  const before = await settledPicture(s);
  const field = textControl(s, "headline");
  await field.scrollIntoViewIfNeeded();
  await field.click();
  await field.fill("Clip on.\n*Charge twice.*");
  const during = await settledPicture(s);
  expect(difference(before, during) > 0.1, "the preview did not follow the typing");
  expect(instanceOf(await savedNow(s), "puck").parameters === undefined, "half-typed text was saved at once");
  await field.press("Escape");
  await s.page.waitForTimeout(200);
  expect((await field.inputValue()) === "Snap on.\n*Power up.*", `after Escape the field holds ${JSON.stringify(await field.inputValue())}`);
  expect(!(await undoButton(s).isEnabled()), "a cancelled text made an undo step");
  await field.fill("Clip on.\n*Charge twice.*");
  await field.press("Tab");
  expect((await undoSteps(s)) === 1, "one finished text edit is not one undo step");
  expect(instanceOf(await saved(s), "puck").parameters.headline === "Clip on.\n*Charge twice.*", "the headline with its line break was not kept");
  await s.context.close();
});
await check(7, "how long a change takes to reach the preview (measured, not judged)", async () => {
  const s = await session({ project: proofJson("proof-a-zero-scene") });
  await seek(s, 40);
  await selectScene(s, "zero");
  await scrollTo(s, "splashIntensity");
  // each step: the slider reports a new value, the scene is resolved again, React draws; then two frames of the browser
  const ms = await s.page.evaluate(async () => {
    const slider = document.querySelector('[data-scene-control="splashIntensity"]');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    const times = [];
    for (let i = 0; i < 24; i++) {
      const value = (0.2 + (i % 12) * 0.1).toFixed(2);
      const t0 = performance.now();
      set.call(slider, value);
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      const t1 = performance.now();
      await frame();
      await frame();
      times.push([t1 - t0, performance.now() - t0]);
    }
    slider.dispatchEvent(new Event("change", { bubbles: true }));
    return times;
  });
  const sorted = (i) => ms.map((m) => m[i]).sort((a, b) => a - b);
  const median = (i) => sorted(i)[Math.floor(ms.length / 2)];
  const worst = (i) => sorted(i)[ms.length - 1];
  measurements.sliderStep = { steps: ms.length, resolveAndDrawMs: { median: +median(0).toFixed(1), worst: +worst(0).toFixed(1) }, untilTwoFramesLaterMs: { median: +median(1).toFixed(1), worst: +worst(1).toFixed(1) } };
  expect((await undoSteps(s)) === 1, "24 positions of one slider gesture are not one undo step");
  await s.context.close();
  return `24 slider positions: resolving and drawing the panel ${median(0).toFixed(1)} ms (worst ${worst(0).toFixed(1)}); until two browser frames later ${median(1).toFixed(0)} ms (worst ${worst(1).toFixed(0)}), with software WebGL`;
});

// ———————————————————————————————— 6. sound compatibility ————————————————————————————————
await check(6, "the strips under the sliders are what the scene engine answers: spin duration fits at 2.6 s only; the glint gap has three values that fit", async () => {
  const s = await session({ project: proofJson("proof-a-zero-scene") });
  await selectScene(s, "zero");
  const strip = (id) => s.page.$$eval(`[data-scene-zones="${id}"] .zone`, (els) => els.map((e) => [e.dataset.zone, Number(e.dataset.zoneFrom), Number(e.dataset.zoneTo)]));
  const spin = await strip("spinDuration");
  expect(same(spin, [["needs-sound", 0.5, 2.5], ["ok", 2.6, 2.6], ["needs-sound", 2.7, 4]]), `spin duration: ${JSON.stringify(spin)}`);
  const gap = await strip("glintGap");
  expect(same(gap, [["needs-sound", 0.05, 0.25], ["ok", 0.26, 0.28], ["needs-sound", 0.29, 0.5], ["invalid", 0.51, 2]]), `glint gap: ${JSON.stringify(gap)}`);
  const peak = await strip("zoomPeak");
  expect(same(peak.map((z) => z[0]), ["approximate", "ok", "approximate", "invalid"]) && peak[3][1] === 67, `zoom peak: ${JSON.stringify(peak)}`);
  expect((await s.page.locator('[data-scene-zones="zoomAmount"]').count()) === 0, "a slider whose every value fits shows a strip");
  expect((await s.page.locator("[data-scene-legend]").count()) === 1, "the strips have no legend");
  await inspectorShot(s, "06-compatibility-strips", "glintGap");
  await s.context.close();
  return `spin duration ${JSON.stringify(spin)} · glint gap ${JSON.stringify(gap)}`;
});
await check(6, "A · a valid adjustment is applied with no warning", async () => {
  const s = await session({ project: proofJson("proof-a-zero-scene") });
  await selectScene(s, "zero");
  await typeNumber(s, "splashIntensity", 1.5);
  await typeNumber(s, "zoomAmount", 2);
  expect((await noteOf(s, "zoomAmount")) === null && (await s.page.locator("[data-scene-warning]").count()) === 0, "a warning appeared for a change the sound follows");
  expect((await blocks(s))[0][2] === "ok", `the block's state is ${(await blocks(s))[0][2]}`);
  await s.context.close();
});
await check(6, "B · zoom peak 55 → 50 %: applied; \"6 sound effects use approximate timing\" is said under the control, above the preview and on the block; the sound section lists them", async () => {
  const s = await session({ project: proofJson("proof-a-zero-scene") });
  await selectScene(s, "zero");
  await dragSlider(s, "zoomPeak", [53, 50]);
  const note = await noteOf(s, "zoomPeak");
  expect(note?.kind === "warn" && /6 sound effects use approximate timing\. Current audio was created for the original animation\./.test(note.text), `under the control: ${JSON.stringify(note)}`);
  const box = await s.page.locator('[data-scene-inspector] [data-scene-warning="approximate"]').innerText();
  expect(/6 sound effects use approximate timing/.test(box), `inspector warning: ${box}`);
  const strip = await s.page.locator(".preview-panel").innerText();
  expect(/6 sound effects use approximate timing/.test(strip), "the warning is not above the preview's transport");
  expect((await blocks(s))[0][2] === "approximate", "the block does not show the sound warning");
  const sound = (await s.page.locator("[data-scene-sound]").innerText()).replace(/\s+/g, " ");
  expect(/5 of 7 sound clips start on another frame/.test(sound) && /6 approximate/.test(sound) && /may differ from a regenerated mix/.test(sound), `sound section: ${sound.slice(0, 300)}`);
  const moved = [...sound.matchAll(/([A-Z][^:·.]*?): frame (\d+) → (\d+) \(([−+-]\d+)\)/g)].map((m) => [m[1].trim(), Number(m[2]), Number(m[3])]);
  expect(moved.length === 5 && moved.every(([, from, to]) => to - from === -6), `sound clips that moved: ${JSON.stringify(moved)}`);
  expect(moved.some(([name, from, to]) => /Hit/.test(name) && from === 59 && to === 53), `the hit is not listed as moving from frame 59 to 53: ${JSON.stringify(moved)}`);
  expect(/2 start where they always do/.test(sound), "the two sounds that stay at the start of the scene are not mentioned");
  await s.page.locator("[data-scene-details] summary").click();
  const moments = (await s.page.locator("[data-scene-details]").innerText()).replace(/\s+/g, " ");
  expect(/The impact frame 53 of the scene/.test(moments), `moments: ${moments.slice(0, 400)}`);
  await inspectorShot(s, "06-approximate-sound-warning", "zoomPeak");
  // a setting that is not the cause does not repeat the warning as if it were: the box at the top still says it
  await typeNumber(s, "splashIntensity", 1.2);
  expect((await noteOf(s, "splashIntensity")) === null && (await noteOf(s, "zoomPeak")) === null, `a note under a control that did not cause the warning: ${JSON.stringify(await noteOf(s, "splashIntensity"))}`);
  expect((await s.page.locator('[data-scene-inspector] [data-scene-warning="approximate"]').count()) === 1, "the warning at the top of the inspector went away");
  await s.context.close();
  return note.text;
});
await check(6, "C · spin duration 2.6 → 2.5 s is not applied; the reason is under the control; the picture can be previewed, and then no film with sound can leave the editor; putting the timing back gives the sound back", async () => {
  const s = await session({ project: proofJson("proof-a-zero-scene") });
  await selectScene(s, "zero");
  await typeNumber(s, "spinDuration", 2.5);
  const note = await noteOf(s, "spinDuration");
  expect(note?.kind === "sound" && /2\.5 s was not applied\. This timing needs regenerated audio\. Spin whoosh: the whoosh rises and falls with a spin of this length \(made for 2\.6 s; here 2\.5 s\)\./.test(note.text), `under the control: ${JSON.stringify(note)}`);
  expect((await shownNumber(s, "spinDuration")) === 2.6, "the value was applied anyway");
  expect(same(await saved(s), proofJson("proof-a-zero-scene")) && !(await undoButton(s).isEnabled()), "the refused value changed the project");
  expect((await s.page.locator("[data-wb-root] [data-clip-id]").count()) > 0, "the preview lost its layers");
  await inspectorShot(s, "06-needs-new-sound", "spinDuration");
  // dragging the slider there is refused the same way: the thumb does not leave 2.6
  await dragSlider(s, "spinDuration", [2.2, 1.5]);
  expect((await shownNumber(s, "spinDuration")) === 2.6 && !(await undoButton(s).isEnabled()), "the slider could be dragged to a timing the sound cannot follow");

  await typeNumber(s, "spinDuration", 2.5);
  await s.page.locator('[data-scene-picture-only="spinDuration"]').click();
  await s.page.waitForTimeout(300);
  expect((await shownNumber(s, "spinDuration")) === 2.5, "the picture-only preview did not apply the value");
  const picture = await saved(s);
  expect(same(instanceOf(picture, "zero").parameters, { spinDuration: 2.5 }) && instanceOf(picture, "zero").sound === "regenerate", `saved: ${JSON.stringify(instanceOf(picture, "zero"))}`);
  expect((await undoSteps(s)) === 1, "value and sound choice are not one undo step");
  expect(/Picture only/.test(await s.page.locator(".preview-panel").innerText()), "the preview is not labelled as a picture without its sound");
  expect((await blocks(s))[0][2] === "regenerate", "the block does not say that its sound is not made");
  expect(!/7 sound clips/.test(await soundStatus(s)), "the sound section still describes the scene's seven sound clips as in use");
  const choice = s.page.locator("[data-scene-sound-choice]");
  expect((await choice.getAttribute("data-scene-sound-choice")) === "does-not-fit" && !(await s.page.locator("[data-scene-use-shipped]").isEnabled()), "the scene's sound is offered although it does not fit");
  expect(/Spin whoosh: the whoosh rises and falls with a spin of this length/.test(await choice.innerText()) && /render-project\.mjs/.test(await choice.innerText()), "the sound section does not say why, or how the sound is made");
  await inspectorShot(s, "06-picture-only", "spinDuration");
  await s.page.locator("[data-scene-sound-choice]").scrollIntoViewIfNeeded();
  await shot(s, "06-picture-only-sound-section");

  // no film with sound leaves the editor
  if (STATIC) record(6, "C · a film export of the picture-only project is refused", "skip", "the export service exists only in the development server");
  else {
    const said = await refusedExport(s);
    expect(/sound/.test(said) && /render-project\.mjs/.test(said), `the export answered: ${said.slice(0, 300) || "nothing"}`);
    expect((await s.page.locator(".topbar .btn.primary").innerText()) === "Export video", "an export is running");
    record(6, "C · a film export of the picture-only project is refused, with the command that makes the sound", "pass", said.replace(/\s+/g, " ").slice(0, 200));
  }

  // back to the timing the sound was made for
  await s.page.locator('[data-scene-reset="spinDuration"]').click();
  await s.page.waitForTimeout(300);
  expect((await shownNumber(s, "spinDuration")) === 2.6, "the reset did not bring 2.6 s back");
  expect(instanceOf(await saved(s), "zero").sound === "regenerate", "the sound choice was dropped without being asked");
  expect((await choice.getAttribute("data-scene-sound-choice")) === "fits" && (await s.page.locator("[data-scene-use-shipped]").isEnabled()), "the scene's sound is not offered although it fits again");
  await s.page.locator("[data-scene-use-shipped]").click();
  await s.page.waitForTimeout(300);
  expect(same(await saved(s), proofJson("proof-a-zero-scene")), `after going back the project is not the original: ${JSON.stringify(instanceOf(await saved(s), "zero"))}`);
  expect((await blocks(s))[0][2] === "ok" && !/Picture only/.test(await s.page.locator(".preview-panel").innerText()), "the editor still treats the scene as a picture without sound");
  expect(/7 sound clips, each on the frame it has at the scene's default timing/.test(await soundStatus(s)), `the sound section after going back: ${(await soundStatus(s)).slice(0, 200)}`);
  await s.context.close();
  return note.text;
});
await check(6, "D · a value that puts a moment outside the scene is refused with the reason under the control; project and preview stay", async () => {
  const s = await session({ project: proofJson("proof-a-zero-scene") });
  await seek(s, 40);
  await selectScene(s, "zero");
  const before = await settledPicture(s);
  await typeNumber(s, "glintGap", 0.6);
  const note = await noteOf(s, "glintGap");
  expect(note?.kind === "bad" && /0\.6 s was not applied\. The last glint would fall outside the scene\./.test(note.text), `under the control: ${JSON.stringify(note)}`);
  expect((await shownNumber(s, "glintGap")) === 0.27, "the refused value is shown as the setting");
  await typeNumber(s, "spinTurns", 7);
  const range = await noteOf(s, "spinTurns");
  expect(/Spin amount must be between -1\.5 and 1\.5 turns\./.test(range?.text ?? ""), `out of range: ${JSON.stringify(range)}`);
  await typeNumber(s, "zoomPeak", "");
  expect(/is not a number/.test((await noteOf(s, "zoomPeak"))?.text ?? ""), "an empty number field is not explained");
  expect(same(await saved(s), proofJson("proof-a-zero-scene")) && !(await undoButton(s).isEnabled()), "a refused value changed the project");
  expect(difference(before, await settledPicture(s)) < 0.05, "the preview changed");
  expect((await s.page.locator("[data-wb-root] [data-clip-id]").count()) > 0 && (await s.page.locator(".alds-scene-stop").count()) === 0, "the editor shows nothing");
  expect(!/alds-can-spin|glint-3|event-out-of-range/.test(note.text), "the refusal uses engine words");
  await scrollTo(s, "glintGap");
  await typeNumber(s, "glintGap", 0.6);
  await inspectorShot(s, "06-invalid-value", "glintGap");
  await s.context.close();
  return note.text;
});

// ———————————————————————————————— 5. artwork ————————————————————————————————
await check(5, "artwork picked from the list: thumbnail, preview and saved reference follow; one undo step; \"Original artwork\" removes the override", async () => {
  const s = await session({ project: proofJson("proof-a-zero-scene") });
  await seek(s, 40);
  await selectScene(s, "zero");
  const before = await settledPicture(s);
  const thumb = () => setting(s, "labelArt").locator(".alds-img-thumb img").getAttribute("src");
  expect((await thumb()) === `/${ZERO_ART}`, `thumbnail before: ${await thumb()}`);
  await pickArtwork(s, "labelArt", YUZU_ART);
  expect((await artworkOf(s, "labelArt")) === YUZU_ART && (await thumb()) === `/${YUZU_ART}`, "the picker does not show the new artwork");
  const moved = difference(before, await settledPicture(s));
  expect(moved > 0.5, `the can in the preview did not change (difference ${moved.toFixed(3)})`);
  expect(same(instanceOf(await saved(s), "zero").parameters, { labelArt: YUZU_ART }), "the artwork reference was not saved");
  expect((await undoSteps(s)) === 1, "one artwork change is not one undo step");
  await shot(s, "05-artwork-replaced");
  await setting(s, "labelArt").locator("[data-image-original]").click();
  await artworkSettled(s, "labelArt");
  expect((await artworkOf(s, "labelArt")) === ZERO_ART, "Original artwork did not bring the scene's own label back");
  expect(instanceOf(await saved(s), "zero").parameters === undefined, "going back to the original left an override behind");
  expect((await setting(s, "labelArt").locator("[data-image-original]").count()) === 0, "Original artwork is offered while the original is in use");
  expect(difference(before, await settledPicture(s)) < 0.05, "the preview is not the original picture again");
  await s.context.close();
  return `preview difference ${moved.toFixed(2)}`;
});
await check(5, "artwork of one instance is its own: the other instance and the scene keep theirs", async () => {
  const s = await session({ project: proofJson("proof-c-two-scenes") });
  await selectScene(s, "zero");
  await pickArtwork(s, "labelArt", TIN_ART);
  await selectScene(s, "yuzu");
  expect((await artworkOf(s, "labelArt")) === YUZU_ART, `the second instance now shows ${await artworkOf(s, "labelArt")}`);
  const kept = await saved(s);
  expect(instanceOf(kept, "zero").parameters.labelArt === TIN_ART && same(instanceOf(kept, "yuzu"), proofJson("proof-c-two-scenes").scenes[1]), "the second instance was changed");
  expect(sceneFile("alds-can-spin").parameters[0].default === ZERO_ART, "the scene file was changed");
  await s.context.close();
});
if (STATIC) {
  skip(5, "a local picture is uploaded and becomes the artwork", "uploading needs the development server (the production build has no upload service)");
  skip(5, "a file that is not a picture is refused after upload; the artwork stays", "uploading needs the development server");
  skip(5, "stale upload: a slow upload does not land on the scene that is selected when it finishes", "uploading needs the development server");
  skip(5, "stale upload: a slow upload does not overwrite a later choice", "uploading needs the development server");
  await check(5, "without an upload service a chosen file changes nothing and the reason is shown", async () => {
    const s = await session({ project: proofJson("proof-a-zero-scene") });
    await selectScene(s, "zero");
    await uploadArtwork(s, "labelArt", fixture("alds-peach-label.svg", labelSvg("ALDS PEACH", "#F6D7C3", "#5B2A1E", "#F08A5D")));
    await artworkSettled(s, "labelArt");
    const problem = await artworkProblem(s, "labelArt");
    expect(/could not be uploaded/.test(problem ?? "") && /The artwork was not changed/.test(problem ?? ""), `said: ${problem}`);
    expect((await artworkOf(s, "labelArt")) === ZERO_ART && same(await saved(s), proofJson("proof-a-zero-scene")), "the artwork changed");
    await s.context.close();
    return problem;
  });
} else {
  await check(5, "a local picture is uploaded and becomes the artwork; the reference survives a reload", async () => {
    const s = await session({ project: proofJson("proof-a-zero-scene") });
    await seek(s, 40);
    await selectScene(s, "zero");
    const before = await settledPicture(s);
    await uploadArtwork(s, "labelArt", fixture("alds-peach-label.svg", labelSvg("ALDS PEACH", "#F6D7C3", "#5B2A1E", "#F08A5D")));
    await artworkSettled(s, "labelArt");
    const file = await artworkOf(s, "labelArt");
    rememberUpload(file);
    expect(/^uploads\/alds-peach-label-[0-9a-f]{8}\.svg$/.test(file), `the artwork is ${file}; said: ${await artworkProblem(s, "labelArt")}`);
    expect(difference(before, await settledPicture(s)) > 0.5, "the can in the preview did not change");
    expect(/needs that file when it is opened on another computer/.test(await setting(s, "labelArt").innerText()), "nothing says that the project now needs this file");
    expect(instanceOf(await saved(s), "zero").parameters.labelArt === file, "the reference was not saved");
    expect((await undoSteps(s)) === 1, "one upload is not one undo step");
    await shot(s, "05-artwork-uploaded");
    await s.page.reload({ waitUntil: "networkidle" });
    await s.page.waitForSelector(".timeline");
    await selectScene(s, "zero");
    // The list of uploaded pictures is fetched after the page is up. Until it is there the picker shows the
    // file's name as a placeholder entry: the name must be readable at once, and the entry itself soon after.
    const list = setting(s, "labelArt").locator("[data-image-list]");
    const named = await list.evaluate((el) => el.options[el.selectedIndex]?.textContent ?? "");
    expect(named.includes(file.replace(/^uploads\//, "")), `right after a reload the picker reads "${named}", not the uploaded file`);
    await s.page.waitForFunction(([sel, f]) => document.querySelector(sel)?.value === f, ['[data-scene-setting="labelArt"] [data-image-list]', file], { timeout: 10_000 }).catch(() => {});
    const shown = await artworkOf(s, "labelArt");
    const kept = instanceOf(await saved(s), "zero").parameters?.labelArt;
    expect(shown === file && kept === file && s.dialogs.length === 0, `after a reload the picker shows ${shown} and the saved project holds ${kept}; uploaded: ${file}; messages: ${JSON.stringify(s.dialogs)}`);
    await s.context.close();
    return file;
  });
  await check(5, "a file that is not a picture is refused after upload: the reason is shown, the previous artwork stays, nothing is saved", async () => {
    const s = await session({ project: proofJson("proof-c-two-scenes") });
    await selectScene(s, "yuzu");
    await uploadArtwork(s, "labelArt", fixture("not-a-picture.png", "this file has the name of a picture and none of its content\n"));
    await artworkSettled(s, "labelArt");
    const problem = await artworkProblem(s, "labelArt");
    for (const f of fs.existsSync(UPLOADS) ? fs.readdirSync(UPLOADS).filter((n) => n.startsWith("not-a-picture-")) : []) madeUploads.add(path.join(UPLOADS, f));
    expect(/is not a picture this browser can show\. The artwork was not changed\./.test(problem ?? ""), `said: ${problem}`);
    expect((await artworkOf(s, "labelArt")) === YUZU_ART, "the artwork changed");
    expect(same(await saved(s), proofJson("proof-c-two-scenes")) && !(await undoButton(s).isEnabled()), "the project changed");
    await inspectorShot(s, "05-artwork-refused", "labelArt");
    await s.context.close();
    return problem;
  });
  await check(5, "stale upload: an upload that finishes after another scene was selected lands on the scene it was started for, never on the selected one", async () => {
    const s = await session({ project: proofJson("proof-c-two-scenes") });
    let release;
    const held = new Promise((r) => (release = r));
    await s.page.route("**/api/alds/upload?**", async (route) => {
      await held;
      await route.continue();
    });
    await selectScene(s, "zero");
    await uploadArtwork(s, "labelArt", fixture("alds-lime-label.svg", labelSvg("ALDS LIME", "#E9F5C9", "#23401B", "#8BC34A")));
    await s.page.waitForTimeout(300);
    await selectScene(s, "yuzu"); // the person moves on while the upload is on its way
    release();
    await s.page.waitForTimeout(2500);
    const kept = await saved(s);
    const landed = instanceOf(kept, "zero").parameters?.labelArt;
    rememberUpload(landed);
    expect(/^uploads\/alds-lime-label-/.test(landed ?? ""), `the scene the upload was started for has ${landed}`);
    expect(same(instanceOf(kept, "yuzu"), proofJson("proof-c-two-scenes").scenes[1]), "the selected scene was changed by an upload that was not for it");
    expect((await artworkOf(s, "labelArt")) === YUZU_ART && (await artworkProblem(s, "labelArt")) === null, "the selected scene's picker shows the other scene's upload or its message");
    await s.context.close();
    return `landed on "zero": ${landed}; "yuzu" untouched`;
  });
  await check(5, "stale upload: a slow upload does not overwrite a choice made for the same scene after it was started", async () => {
    const s = await session({ project: proofJson("proof-c-two-scenes") });
    let release;
    const held = new Promise((r) => (release = r));
    await s.page.route("**/api/alds/upload?**", async (route) => {
      await held;
      await route.continue();
    });
    await selectScene(s, "zero");
    await uploadArtwork(s, "labelArt", fixture("alds-plum-label.svg", labelSvg("ALDS PLUM", "#E7D4F0", "#3B1E4D", "#9C4DCC")));
    await s.page.waitForTimeout(300);
    // the person looks at the other scene, comes back and picks from the list while the upload is still on its way
    await selectScene(s, "yuzu");
    await selectScene(s, "zero");
    await pickArtwork(s, "labelArt", TIN_ART);
    expect(instanceOf(await saved(s), "zero").parameters.labelArt === TIN_ART, "the later choice was not applied");
    release();
    await s.page.waitForTimeout(2500);
    for (const f of fs.existsSync(UPLOADS) ? fs.readdirSync(UPLOADS).filter((n) => n.startsWith("alds-plum-label-")) : []) madeUploads.add(path.join(UPLOADS, f));
    expect(instanceOf(await saved(s), "zero").parameters.labelArt === TIN_ART, `the late upload replaced the later choice: ${instanceOf(await saved(s), "zero").parameters.labelArt}`);
    expect((await artworkOf(s, "labelArt")) === TIN_ART && (await undoSteps(s)) === 1, "the dropped upload changed the picker or made an undo step");
    await s.context.close();
  });
}

// ———————————————————————————————— 8. reset and recovery ————————————————————————————————
await check(8, "Reset on one setting removes its override; Reset all removes the rest and keeps id, version, position, sound and cue settings; Undo and Redo reverse both", async () => {
  const start = zero({ start: 30, cues: { sparkle: { volume: 0.5 } }, parameters: { bodyColor: "#7A1F2B", splashIntensity: 1.5, zoomAmount: 2 } });
  const s = await session({ project: start });
  await selectScene(s, "zero");
  const changed = () => s.page.$$eval('[data-scene-setting-changed="yes"]', (els) => els.map((e) => e.dataset.sceneSetting));
  expect(same(await changed(), ["bodyColor", "zoomAmount", "splashIntensity"]), `marked as changed: ${await changed()}`);
  expect((await s.page.locator('[data-scene-reset="lidColor"]').count()) === 0, "a setting at its default offers Reset");
  await s.page.locator('[data-scene-reset="splashIntensity"]').click();
  await s.page.waitForTimeout(200);
  expect((await shownNumber(s, "splashIntensity")) === 1, "Reset did not show the scene's own value");
  let kept = instanceOf(await saved(s), "zero");
  expect(same(kept.parameters, { bodyColor: "#7A1F2B", zoomAmount: 2 }), `after one Reset: ${JSON.stringify(kept.parameters)}`);
  await s.page.locator("[data-scene-reset-all]").click();
  await s.page.waitForTimeout(200);
  kept = instanceOf(await saved(s), "zero");
  expect(same(kept, { id: "zero", scene: "alds-can-spin", sceneVersion: 1, start: 30, cues: { sparkle: { volume: 0.5 } } }), `after Reset all: ${JSON.stringify(kept)}`);
  expect((await changed()).length === 0 && !(await s.page.locator("[data-scene-reset-all]").isEnabled()), "Reset all is still offered");
  expect(/sparkle/.test(await s.page.locator("[data-scene-cue-settings]").innerText()), "the cue setting is no longer shown");
  expect((await undoSteps(s)) === 2, "a Reset and a Reset all are not two undo steps");
  await undoButton(s).click();
  expect(same(instanceOf(await saved(s), "zero").parameters, { bodyColor: "#7A1F2B", zoomAmount: 2 }), "Undo did not bring the settings back");
  await undoButton(s).click();
  expect(same(await saved(s), start), "two Undos did not bring the project back");
  await redoButton(s).click();
  await redoButton(s).click();
  expect(instanceOf(await saved(s), "zero").parameters === undefined, "Redo did not reset again");
  await s.context.close();
});
await check(8, "a Reset that would break the scene is refused like any other value; a Reset that changes the sound says so", async () => {
  // with the zoom peak at 40 % there is room for glints that start 1.9 s after the impact; at the scene's own 55 % there is not
  const s = await session({ project: zero({ parameters: { zoomPeak: 40, glintDelay: 1.9 } }) });
  await selectScene(s, "zero");
  await s.page.locator('[data-scene-reset="zoomPeak"]').click();
  await s.page.waitForTimeout(200);
  const note = await noteOf(s, "zoomPeak");
  expect(note?.kind === "bad" && /55 % was not applied\./.test(note.text) && /would fall outside the scene/.test(note.text), `said: ${JSON.stringify(note)}`);
  expect((await shownNumber(s, "zoomPeak")) === 40 && !(await undoButton(s).isEnabled()), "the refused reset changed the project");
  await s.page.locator("[data-scene-reset-all]").click();
  await s.page.waitForTimeout(200);
  expect((await s.page.locator("[data-scene-warning]").count()) === 0 && (await blocks(s))[0][2] === "ok", "after Reset all the sound warning is still shown");
  await undoButton(s).click();
  expect((await blocks(s))[0][2] === "approximate", "Undo of Reset all did not bring the sound warning back");
  await s.context.close();
  return note.text;
});

// ———————————————————————————————— 9. moving on the timeline ————————————————————————————————
/** Drag a block by its body through the given start frames; `during` runs at each stop. */
const dragBlock = async (s, id, starts, { during, hold = false, cancel = false } = {}) => {
  const block = s.page.locator(`[data-scene-instance="${id}"]`);
  const box = await block.boundingBox();
  const k = await ppf(s);
  const from = Number(await block.getAttribute("data-scene-start"));
  const grab = { x: box.x + 30, y: box.y + box.height / 2 };
  await s.page.mouse.move(grab.x, grab.y);
  await s.page.mouse.down();
  for (const start of starts) {
    await s.page.mouse.move(grab.x + (start - from) * k, grab.y, { steps: 4 });
    await s.page.waitForTimeout(90);
    if (during) await during(start);
  }
  if (cancel) await s.page.keyboard.press("Escape");
  if (!hold) {
    await s.page.mouse.up();
    await s.page.waitForTimeout(200);
  }
};
const momentsOf = async (s) => {
  const details = s.page.locator("[data-scene-details]");
  if (!(await details.evaluate((e) => e.open))) await details.locator("summary").click();
  return (await details.innerText()).replace(/\s+/g, " ");
};
await check(9, "acceptance: the second instance dragged from frame 120 to 150 moves as one unit; impacts at 59 and 209; the film is 270 frames; no new sound warning", async () => {
  const s = await session({ project: proofJson("proof-c-two-scenes") });
  expect(same((await blocks(s)).map((b) => b.slice(0, 2)), [["zero", 0], ["yuzu", 120]]), `blocks: ${JSON.stringify(await blocks(s))}`);
  expect((await timecode(s)).total === 270, `the timeline is ${(await timecode(s)).total} frames long before the move`);
  const warnings = await s.page.locator("[data-scene-warning], .alds-scene-warning").count();
  const seen = [];
  await dragBlock(s, "yuzu", [133, 144, 150], {
    hold: true,
    during: async (start) => seen.push([start, (await blocks(s))[1][1], instanceOf(await savedNow(s), "yuzu").start, await s.page.locator("[data-scene-drag-readout]").getAttribute("data-scene-drag-readout"), (await timecode(s)).total]),
  });
  expect(seen.every(([asked, shown, kept, readout]) => asked === shown && kept === 120 && Number(readout) === asked), `asked/shown/saved/readout while dragging: ${JSON.stringify(seen)}`);
  expect(seen[2][4] === 300, `while the block is at 150 the timeline is ${seen[2][4]} frames long`);
  await shot(s, "09-dragging-second-scene");
  await s.page.mouse.up();
  await s.page.waitForTimeout(250);
  const kept = await saved(s);
  expect(same(kept.scenes[0], proofJson("proof-c-two-scenes").scenes[0]), "the first instance changed");
  expect(same({ ...kept.scenes[1], start: 120 }, proofJson("proof-c-two-scenes").scenes[1]) && kept.scenes[1].start === 150, `the second instance: ${JSON.stringify(kept.scenes[1]).slice(0, 200)}`);
  expect(same(kept.tracks, []), "resolved clips were written into the project");
  expect((await undoSteps(s)) === 1, "one drag is not one undo step");
  expect((await timecode(s)).total === 300, `timeline length ${(await timecode(s)).total} frames (270 of film and one second after it)`);
  await selectScene(s, "yuzu");
  expect(/The impact frame 59 of the scene · frame 209 of the project/.test(await momentsOf(s)), `second impact: ${(await momentsOf(s)).match(/The impact[^T]*/)?.[0]}`);
  await selectScene(s, "zero");
  expect(/The impact frame 59 of the scene · frame 59 of the project/.test(await momentsOf(s)), "the first impact moved");
  const firstSound = await soundStatus(s);
  await selectScene(s, "yuzu");
  const secondSound = await soundStatus(s);
  expect(/7 sound clips, each on the frame it has at the scene's default timing/.test(firstSound) && /7 sound clips, each on the frame it has at the scene's default timing/.test(secondSound), `sound of the two scenes after the move: ${firstSound.slice(0, 120)} / ${secondSound.slice(0, 120)}`);
  expect((await s.page.locator("[data-scene-warning], .alds-scene-warning").count()) === warnings && (await blocks(s)).every((b) => b[2] === "ok"), "a sound warning appeared because a scene was moved");
  await shot(s, "09-two-scenes-after-move");
  fs.writeFileSync(path.join(OUT, "09-two-scenes-after-move.json"), JSON.stringify(kept, null, 2));
  await s.context.close();
  return `dragged through ${seen.map((x) => x[0]).join(", ")}; saved starts 0 and 150; impacts 59 and 209; timeline 300 frames; both scenes: 7 sound clips each on its default frame`;
});
await check(9, "a dragged block snaps to the end of the other scene, to the playhead and to the timeline's start; Alt holds snapping off; it never goes before frame 0", async () => {
  const s = await session({ project: proofJson("proof-c-two-scenes") });
  await seek(s, 200);
  await dragBlock(s, "yuzu", [198]);
  expect((await blocks(s))[1][1] === 200, `2 frames from the playhead it landed on ${(await blocks(s))[1][1]}`);
  await dragBlock(s, "yuzu", [122]);
  expect((await blocks(s))[1][1] === 120, `2 frames from the first scene's end it landed on ${(await blocks(s))[1][1]}`);
  await dragBlock(s, "yuzu", [160]);
  expect((await blocks(s))[1][1] === 160, "out of reach of a boundary it did not stay where it was put");
  await s.page.keyboard.down("Alt");
  await dragBlock(s, "yuzu", [122]);
  await s.page.keyboard.up("Alt");
  expect((await blocks(s))[1][1] === 122, `with Alt held it landed on ${(await blocks(s))[1][1]}`);
  await dragBlock(s, "zero", [-40]);
  expect((await blocks(s))[0][1] === 0 && instanceOf(await saved(s), "zero").start === 0, "a block went before the start of the timeline");
  await dragBlock(s, "yuzu", [2]);
  expect((await blocks(s))[1][1] === 0, "it did not snap to the start of the timeline");
  await s.context.close();
});
await check(9, "Escape during a drag puts the block back: no change, no undo step; a click without movement is not a move", async () => {
  const s = await session({ project: proofJson("proof-c-two-scenes") });
  await dragBlock(s, "yuzu", [150, 180], { cancel: true });
  expect((await blocks(s))[1][1] === 120, `after Escape the block is at ${(await blocks(s))[1][1]}`);
  expect(same(await saved(s), proofJson("proof-c-two-scenes")) && !(await undoButton(s).isEnabled()), "a cancelled drag changed the project");
  expect((await s.page.locator("[data-scene-drag-readout]").count()) === 0, "the position readout stayed on screen");
  await selectScene(s, "yuzu");
  expect(!(await undoButton(s).isEnabled()), "selecting a block made an undo step");
  await s.context.close();
});
await check(9, "the start can be typed as a frame or as a time; a negative start is held at 0 and says so", async () => {
  const s = await session({ project: proofJson("proof-c-two-scenes") });
  await selectScene(s, "yuzu");
  const frame = s.page.locator('[data-scene-start="frame"]');
  const time = s.page.locator('[data-scene-start="time"]');
  await frame.fill("150");
  await frame.press("Enter");
  await s.page.waitForTimeout(200);
  expect((await blocks(s))[1][1] === 150 && (await time.inputValue()) === "5.00", `typed frame 150: block ${(await blocks(s))[1][1]}, time ${await time.inputValue()}`);
  await time.fill("7.5");
  await time.press("Tab");
  await s.page.waitForTimeout(200);
  expect((await blocks(s))[1][1] === 225 && (await frame.inputValue()) === "225", `typed 7.5 s: block ${(await blocks(s))[1][1]}`);
  expect((await undoSteps(s)) === 2, "two typed starts are not two undo steps");
  await frame.fill("-30");
  await frame.press("Enter");
  await s.page.waitForTimeout(200);
  const note = await noteOf(s, "@start");
  expect((await blocks(s))[1][1] === 0 && /cannot start before the beginning/.test(note?.text ?? ""), `typed -30: block ${(await blocks(s))[1][1]}, said ${JSON.stringify(note)}`);
  expect(instanceOf(await saved(s), "yuzu").start === 0 && instanceOf(await saved(s), "zero").start === 0, "saved starts");
  await s.context.close();
});
await check(9, "rows: two scenes written in reverse order share one row; overlapping scenes take two; a gap is kept", async () => {
  const file = proofJson("proof-c-two-scenes");
  const reversed = { ...file, scenes: [file.scenes[1], file.scenes[0]] };
  const s = await session({ project: reversed });
  const rows = () => s.page.locator(".scene-row").count();
  expect(same(await blocks(s), [["yuzu", 120, "ok", 0], ["zero", 0, "ok", 0]]) && (await rows()) === 1, `reverse order: ${JSON.stringify(await blocks(s))} on ${await rows()} row(s)`);
  await seek(s, 150);
  const top = await s.page.$$eval("[data-wb-root] [data-clip-id]", (els) => els.map((e) => e.dataset.clipId.split(".")[0]));
  expect(top.length > 0 && top.every((id) => id === "yuzu"), `layers at frame 150: ${[...new Set(top)]}`);
  await shot(s, "09-reverse-order-one-row");
  await dragBlock(s, "yuzu", [60]);
  const placed = async () => Object.fromEntries((await blocks(s)).map((b) => [b[0], [b[1], b[3]]]));
  expect(same(await placed(), { zero: [0, 0], yuzu: [60, 1] }) && (await rows()) === 2, `overlap: ${JSON.stringify(await placed())} on ${await rows()} row(s)`);
  expect(same((await saved(s)).scenes.map((i) => i.id), ["yuzu", "zero"]), "the order of the instances in the project (the order of drawing) was changed");
  await shot(s, "09-overlap-two-rows");
  await dragBlock(s, "yuzu", [200]);
  expect(same(await placed(), { yuzu: [200, 0], zero: [0, 0] }) && (await rows()) === 1, `gap: ${JSON.stringify(await placed())} on ${await rows()} row(s)`);
  expect((await timecode(s)).total === 350, `with a gap of 80 frames the timeline is ${(await timecode(s)).total} frames`);
  await s.context.close();
});
await check(9, "moving a scene leaves the project's own clips where they are", async () => {
  const s = await session({ project: proofJson("mixed-scene-and-clips") });
  const own = (await savedNow(s)).tracks;
  await dragBlock(s, "puck", [45]);
  const kept = await saved(s);
  expect(kept.scenes[0].start === 45 && same(kept.tracks, own), "the project's own clips moved with the scene");
  // and a block snaps to a clip's edge like a clip does
  await dragBlock(s, "puck", [3]);
  expect((await blocks(s))[0][1] === 0, `it landed on ${(await blocks(s))[0][1]}`);
  await s.context.close();
});

// ———————————————————————————————— 10. removing a scene ————————————————————————————————
await check(10, "Remove scene takes out the selected instance only; Undo and Redo reverse it; the scene stays in the library", async () => {
  const s = await session({ project: proofJson("proof-c-two-scenes") });
  await selectScene(s, "yuzu");
  await s.page.locator("[data-scene-remove]").click();
  await s.page.waitForTimeout(250);
  expect(same((await blocks(s)).map((b) => b[0]), ["zero"]) && (await s.page.locator("[data-scene-inspector]").count()) === 0, "the instance or its inspector is still there");
  expect((await timecode(s)).total === 150, `the timeline is ${(await timecode(s)).total} frames after the removal`);
  expect(same((await saved(s)).scenes, [proofJson("proof-c-two-scenes").scenes[0]]), "the other instance changed");
  await undoButton(s).click();
  expect(same(await saved(s), proofJson("proof-c-two-scenes")), "Undo did not restore the instance exactly");
  expect((await timecode(s)).total === 270, "the length did not come back");
  await redoButton(s).click();
  expect((await blocks(s)).length === 1, "Redo did not remove it again");
  await undoButton(s).click();
  await selectScene(s, "yuzu"); // it can be used again: the scene itself was never touched
  expect((await groupsShown(s)).length === 7, "the restored instance has no controls");
  // the timeline's own Delete button removes the selected scene too
  const toolbarDelete = s.page.locator(".tl-toolbar .btn", { hasText: "Delete" });
  expect(await toolbarDelete.isEnabled(), "the timeline's Delete button is off with a scene selected");
  await toolbarDelete.click();
  await s.page.waitForTimeout(250);
  expect(same((await blocks(s)).map((b) => b[0]), ["zero"]), "the timeline's Delete button did not remove the selected scene");
  expect(!(await toolbarDelete.isEnabled()), "the timeline's Delete button stays on with nothing selected");
  await s.context.close();
});
await check(10, "the Delete key removes the selected scene; not while typing in a field, not with a slider focused, not from a button", async () => {
  const s = await session({ project: proofJson("proof-c-two-scenes") });
  await selectScene(s, "yuzu");
  // in a number field
  const field = s.page.locator('[data-scene-number="splashIntensity"]');
  await field.scrollIntoViewIfNeeded();
  await field.click();
  await field.press("Backspace");
  await field.press("Delete");
  await field.press("Escape");
  expect((await blocks(s)).length === 2, "Backspace in a number field removed the scene");
  // on a slider
  await s.page.locator('[data-scene-control="zoomAmount"]').focus();
  await s.page.keyboard.press("Delete");
  await s.page.keyboard.press("Backspace");
  expect((await blocks(s)).length === 2, "Delete on a slider removed the scene");
  // in the start field and on a button
  await s.page.locator('[data-scene-start="frame"]').focus();
  await s.page.keyboard.press("Backspace");
  await s.page.keyboard.press("Escape");
  await s.page.locator("[data-scene-reset-all]").focus();
  await s.page.keyboard.press("Delete");
  expect((await blocks(s)).length === 2 && !(await undoButton(s).isEnabled()), "a key press in a control removed the scene or made an undo step");
  // on the timeline
  await selectScene(s, "yuzu");
  await s.page.keyboard.press("Delete");
  await s.page.waitForTimeout(200);
  expect(same((await blocks(s)).map((b) => b[0]), ["zero"]), "Delete with the block selected did not remove it");
  expect((await undoSteps(s)) === 1, "the removal is not one undo step");
  await selectScene(s, "zero");
  await s.page.keyboard.press("Backspace");
  await s.page.waitForTimeout(200);
  expect((await blocks(s)).length === 0, "Backspace did not remove the last scene");
  await s.context.close();
});
await check(10, "removing the last scene leaves a working, empty project; text in the other scene is typed with Backspace as usual", async () => {
  const s = await session({ project: proofJson("proof-e-hook-reveal") });
  await selectScene(s, "puck");
  const field = textControl(s, "kicker");
  await field.scrollIntoViewIfNeeded();
  await field.click();
  await field.press("End");
  await field.press("Backspace");
  await field.press("Backspace");
  await field.press("Tab");
  const kicker = HOOK.parameters.find((p) => p.id === "kicker").default;
  expect(instanceOf(await saved(s), "puck").parameters.kicker === kicker.slice(0, -2), `Backspace in the text field gave ${JSON.stringify(instanceOf(await saved(s), "puck").parameters)}`);
  await s.page.locator("[data-scene-remove]").click();
  await s.page.waitForTimeout(300);
  const kept = await saved(s);
  expect(!("scenes" in kept) && same(kept.tracks, []), `after the last removal: ${JSON.stringify(kept).slice(0, 200)}`);
  expect((await s.page.locator("[data-scene-instance]").count()) === 0 && (await s.page.locator(".alds-scene-stop").count()) === 0, "the editor shows a scene block or an error");
  // Phase 3B.1C: a commercial with nothing in it keeps one empty Scenes row that says where scenes go
  expect((await s.page.locator(".scene-row:not([data-scene-row-empty])").count()) === 0, "a scene row with content is still shown");
  expect(same(kept.brand, proofJson("proof-e-hook-reveal").brand), "the project's brand changed");
  await undoButton(s).click();
  expect((await blocks(s)).length === 1, "Undo did not bring the scene back");
  await s.context.close();
});
await check(10, "an ordinary clip is deleted, split and duplicated as before, next to a scene; the scene's own layers stay locked", async () => {
  const s = await session({ project: proofJson("mixed-scene-and-clips") });
  const own = (await savedNow(s)).tracks[0].clips.map((c) => c.id);
  await s.page.locator(`.clip[data-clip-id="${own[1]}"], .clip >> nth=1`).first().click({ position: { x: 10, y: 10 } }).catch(() => {});
  const clipBlocks = s.page.locator(".tl-lane:not(.scene-lane) .clip");
  expect((await clipBlocks.count()) === 2, `${await clipBlocks.count()} clips on the project's own track`);
  await clipBlocks.nth(1).click({ position: { x: 10, y: 10 } });
  await s.page.keyboard.press("Delete");
  await s.page.waitForTimeout(250);
  let kept = await saved(s);
  expect(kept.tracks[0].clips.length === 1 && same(kept.scenes, proofJson("mixed-scene-and-clips").scenes), "Delete did not remove the clip, or touched the scene");
  await undoButton(s).click();
  await clipBlocks.nth(0).click({ position: { x: 10, y: 10 } });
  await s.page.keyboard.press("Control+d");
  await s.page.waitForTimeout(250);
  kept = await saved(s);
  expect(kept.tracks[0].clips.length === 3, "Duplicate did not copy the clip");
  // a layer of the scene picked on the canvas selects the scene; Delete then needs the timeline or the button, and removes the instance, not a layer
  await selectScene(s, "puck");
  expect(await s.page.locator('.tl-toolbar button:has-text("Split")').isDisabled(), "Split is offered for a scene");
  // Phase 3B.1C: Duplicate is offered for a scene and copies it as a whole (scripts/verify-scene-library-browser.mjs
  // checks the copy). Held on to here: it is one more reference to the scene, and no layer of it becomes a clip.
  expect(await s.page.locator('.tl-toolbar button:has-text("Duplicate")').isEnabled(), "Duplicate is not offered for a scene");
  await s.page.locator('.tl-toolbar button:has-text("Duplicate")').click();
  await s.page.waitForTimeout(300);
  const copied = await saved(s);
  const refs = (copied.scenes ?? []).map((i) => [i.id, i.scene]);
  expect(refs.length === 2 && refs[0][0] !== refs[1][0] && refs.every(([, scene]) => scene === "alds-hook-reveal"), `Duplicate did not add one more reference to the scene: ${JSON.stringify(refs)}`);
  expect(same(copied.tracks, kept.tracks), "duplicating the scene changed the project's own clips");
  await s.context.close();
});

// ———————————————————————————————— 11. layout ————————————————————————————————
const SIZES = [[1280, 720], [1366, 768], [1440, 900], [1600, 1000], [1920, 1080]];
const LONG_NAME = "Kilo Labs · Kilo Puck 10K · spring launch · vertical cut for paid social · version 14 (client review)";
const barState = (s) =>
  s.page.evaluate(() => {
    const bar = document.querySelector("header.topbar");
    const name = (el) => (el.tagName === "SELECT" ? el.getAttribute("aria-label") || el.options[el.selectedIndex]?.text : el.textContent || el.className).trim().slice(0, 28);
    const controls = [...bar.querySelectorAll("button, select, a.btn, input.project-name, label.loop-toggle")];
    const box = bar.getBoundingClientRect();
    // a note about an export hangs under the bar by design: its own button is held to the window, not to the bar
    const hangs = (el) => !!el.closest("[data-export-scenes], .alds-export-error");
    const outside = controls.filter((el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.left < -0.5 || r.right > window.innerWidth + 0.5) return true;
      return hangs(el) ? r.bottom > window.innerHeight + 0.5 : r.top < box.top - 0.5 || r.bottom > box.bottom + 0.5;
    });
    // is each control the thing a click on its middle would reach?
    const covered = controls.filter((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !(hit && (hit === el || el.contains(hit) || hit.contains(el)));
    });
    return { rows: Math.round(box.height), outside: outside.map(name), covered: covered.map(name), pageOverflow: document.documentElement.scrollWidth - window.innerWidth, names: controls.map(name) };
  });
for (const [w, h] of SIZES)
  await check(11, `${w}×${h}: every control of the top bar is inside the window and can be clicked, with an ordinary project, a scene project and a long project name`, async () => {
    const out = [];
    for (const [what, project] of [["ordinary", undefined], ["scene", proofJson("proof-a-zero-scene")], ["long name", { ...proofJson("proof-e-hook-reveal"), name: LONG_NAME }]]) {
      const s = await session({ project, viewport: { width: w, height: h } });
      const bar = await barState(s);
      expect(bar.outside.length === 0 && bar.covered.length === 0 && bar.pageOverflow <= 0, `${what}: outside the bar: ${bar.outside.join(" | ") || "-"}; covered: ${bar.covered.join(" | ") || "-"}; page wider than the window by ${bar.pageOverflow}px`);
      for (const needed of ["Undo", "Redo", "Export video", "Export JSON", "Import", "Reset demo", "Interface language"]) expect(bar.names.some((n) => n.includes(needed)), `${what}: no "${needed}" in the top bar (${bar.names.join(" | ")})`);
      // the language list is not only visible: it works
      await s.page.locator('header.topbar select[aria-label="Interface language"]').selectOption("ru");
      const ru = await barState(s);
      expect(ru.outside.length === 0 && ru.covered.length === 0 && ru.pageOverflow <= 0, `${what}, Russian labels: outside: ${ru.outside.join(" | ") || "-"}; covered: ${ru.covered.join(" | ") || "-"}`);
      await s.page.locator("header.topbar select").last().selectOption("en");
      out.push(`${what} ${bar.rows}px (ru ${ru.rows}px)`);
      if (what === "long name") {
        const nameBox = await s.page.locator("input.project-name").evaluate((e) => ({ w: e.getBoundingClientRect().width, cut: e.scrollWidth > e.clientWidth, title: e.title }));
        expect(nameBox.w <= 200 && nameBox.cut && nameBox.title === LONG_NAME, `the long name: ${JSON.stringify(nameBox).slice(0, 120)}`);
      }
      await s.context.close();
    }
    return `bar height: ${out.join(", ")}`;
  });
for (const [w, h] of SIZES)
  await check(11, `${w}×${h}: the scene inspector's controls are usable, sound warnings are readable, and blocks can be selected and moved`, async () => {
    const s = await session({ project: proofJson("proof-d-retimed"), viewport: { width: w, height: h } });
    await selectScene(s, "zero");
    const panel = await s.page.locator("[data-scene-inspector] .inspector-scroll").evaluate((e) => ({ overflow: e.scrollWidth - e.clientWidth, width: e.clientWidth }));
    expect(panel.overflow <= 1 && panel.width >= 200, `the inspector is ${panel.width}px wide and overflows sideways by ${panel.overflow}px`);
    const controls = await s.page.$$eval("[data-scene-inspector] input, [data-scene-inspector] select, [data-scene-inspector] textarea, [data-scene-inspector] button", (els) => {
      const panel = document.querySelector("[data-scene-inspector]").getBoundingClientRect();
      return els.filter((e) => e.type !== "file").map((e) => { const r = e.getBoundingClientRect(); return { w: r.width, inside: r.left >= panel.left - 0.5 && r.right <= panel.right + 0.5, what: e.dataset.sceneControl ?? e.dataset.sceneNumber ?? e.dataset.sceneHex ?? e.textContent.trim().slice(0, 20) }; });
    });
    const bad = controls.filter((c) => !c.inside || c.w < 20);
    expect(bad.length === 0, `controls outside the panel or too small: ${JSON.stringify(bad.slice(0, 4))}`);
    const slider = await s.page.locator('[data-scene-control="zoomPeak"]').evaluate((e) => e.getBoundingClientRect().width);
    expect(slider >= 60, `the sliders are ${Math.round(slider)}px wide`);
    for (const sel of ['[data-scene-inspector] [data-scene-warning]', ".alds-scene-warning"]) {
      const warning = await s.page.locator(sel).first().evaluate((e) => ({ w: e.getBoundingClientRect().width, cut: e.scrollWidth > e.clientWidth + 1, text: e.innerText.slice(0, 60) }));
      expect(warning.w >= 180 && /approximate timing/.test(warning.text), `the sound warning ${sel}: ${JSON.stringify(warning)}`);
    }
    await typeNumber(s, "splashIntensity", 1.2);
    expect(instanceOf(await savedNow(s), "zero") && (await shownNumber(s, "splashIntensity")) === 1.2, "a number could not be typed");
    await dragBlock(s, "zero", [40]);
    expect((await blocks(s))[0][1] === 40, `the block could not be moved (at ${(await blocks(s))[0][1]})`);
    if (w === 1440) await shot(s, "11-layout-1440x900-scene-inspector");
    if (w === 1280) await shot(s, "11-layout-1280x720-scene-inspector");
    await s.context.close();
    return `inspector ${panel.width}px, sliders ${Math.round(slider)}px`;
  });
if (STATIC) skip(11, "after an export every control of the top bar is still inside the window, at the five sizes", "the export service exists only in the development server");
else
  for (const [w, h] of SIZES)
    await check(11, `${w}×${h}: after an export the result does not push any control out of the window (ordinary and scene project)`, async () => {
      const out = [];
      for (const [what, project] of [["ordinary", undefined], ["scene", proofJson("proof-d-retimed")]]) {
        const s = await session({ project, viewport: { width: w, height: h } });
        // a still: the quickest real export, with the same result controls as a film
        await s.page.locator("header.topbar select").filter({ has: s.page.locator('option[value="still"]') }).selectOption("still");
        await s.page.locator("header.topbar .btn.primary").click();
        await s.page.waitForSelector("header.topbar >> text=Export again", { timeout: 180_000 });
        await s.page.waitForTimeout(300);
        const bar = await barState(s);
        expect(bar.outside.length === 0 && bar.covered.length === 0 && bar.pageOverflow <= 0, `${what}: outside: ${bar.outside.join(" | ") || "-"}; covered: ${bar.covered.join(" | ") || "-"}; page overflow ${bar.pageOverflow}px`);
        for (const needed of ["Download", "Export again", "Export JSON", "Import", "Reset demo"]) expect(bar.names.some((n) => n.includes(needed)), `${what}: no "${needed}" after the export (${bar.names.join(" | ")})`);
        if (what === "scene") {
          const note = await s.page.locator("[data-export-scenes]").evaluate((e) => { const r = e.getBoundingClientRect(); const bar = document.querySelector("header.topbar").getBoundingClientRect(); return { w: r.width, below: r.top - bar.bottom, right: r.right - window.innerWidth, cut: e.scrollHeight > e.clientHeight + 1 }; });
          expect(note.w >= 200 && note.below >= 0 && note.right <= 0 && !note.cut, `the note about the scene's sound: ${JSON.stringify(note)}`);
        }
        if (w === 1600 || w === 1280) await shot(s, `11-top-bar-after-export-${what}-${w}`, { x: 0, y: 0, width: w, height: 190 });
        out.push(`${what} ${bar.rows}px`);
        await s.context.close();
      }
      return `bar height after export: ${out.join(", ")}`;
    });

// ———————————————————————————————— 12. the source project is what is kept ————————————————————————————————
await check(12, "three rounds of edit, save and reload: every customization is still there, overrides do not pile up or repeat, no resolved layer is saved", async () => {
  const start = { ...proofJson("proof-c-two-scenes"), scenes: [{ ...proofJson("proof-c-two-scenes").scenes[0], cues: { sparkle: { volume: 0.5 } } }, proofJson("proof-c-two-scenes").scenes[1]] };
  const s = await session({ project: start });
  const reload = async () => {
    await saved(s);
    await s.page.reload({ waitUntil: "networkidle" });
    await s.page.waitForSelector(".timeline");
    expect(s.dialogs.length === 0, `the reload said: ${s.dialogs[0]?.message.slice(0, 200)}`);
    expect(!(await undoButton(s).isEnabled()), "a reloaded project starts with undo steps");
  };
  const expectSaved = async (round, check) => {
    const text = await s.page.evaluate((k) => localStorage.getItem(k), STORE_KEY);
    expect(!/"cardId":"audio-clip"|\.sfx-|"cardId":"alds-pack-label-wrap"/.test(text), `round ${round}: a resolved layer is in the saved project`);
    const kept = JSON.parse(text);
    expect(same(kept.tracks, []) && same(kept.scenes.map((i) => [i.id, i.scene, i.sceneVersion]), [["zero", "alds-can-spin", 1], ["yuzu", "alds-can-spin", 1]]), `round ${round}: ids, scenes or versions changed`);
    expect(same(kept.scenes[0].cues, { sparkle: { volume: 0.5 } }), `round ${round}: the cue setting is gone`);
    check(kept);
  };
  // round 1: color, a retiming, and a value set to the scene's own (whose override must go)
  await selectScene(s, "yuzu");
  await pickColor(s, "bodyColor", "#112233");
  await dragSlider(s, "zoomPeak", [52, 50]);
  await typeNumber(s, "splashIntensity", 1);
  await reload();
  const { splashIntensity: _dropped, ...unchanged } = proofJson("proof-c-two-scenes").scenes[1].parameters;
  await expectSaved(1, (kept) => {
    // the file's nine settings: one color changed, one new setting, and the one that now equals the scene's own value gone
    expect(same(kept.scenes[1].parameters, { ...unchanged, bodyColor: "#112233", zoomPeak: 50 }), `round 1: ${JSON.stringify(kept.scenes[1].parameters)}`);
  });
  // round 2: back to defaults for two settings, a move, artwork on the other instance
  await selectScene(s, "yuzu");
  await s.page.locator('[data-scene-reset="zoomPeak"]').click();
  await pickArtwork(s, "labelArt", ZERO_ART);
  await dragBlock(s, "yuzu", [150]);
  await selectScene(s, "zero");
  await pickArtwork(s, "labelArt", TIN_ART);
  await reload();
  await expectSaved(2, (kept) => {
    const p = kept.scenes[1].parameters;
    expect(!("zoomPeak" in p) && !("labelArt" in p) && kept.scenes[1].start === 150, `round 2: ${JSON.stringify(kept.scenes[1]).slice(0, 260)}`);
    expect(same(kept.scenes[0].parameters, { labelArt: TIN_ART }) && kept.scenes[0].start === 0, `round 2, first instance: ${JSON.stringify(kept.scenes[0])}`);
  });
  // round 3: the same value typed again, another color, a text that is not a color
  await selectScene(s, "yuzu");
  await typeHex(s, "bodyColor", "#112233");
  await typeHex(s, "accentColor", "#445566");
  await typeHex(s, "lidColor", "silver");
  await reload();
  let last;
  await expectSaved(3, (kept) => {
    last = kept;
    const { labelArt: _original, ...rest } = unchanged;
    expect(same(kept.scenes[1].parameters, { ...rest, bodyColor: "#112233", accentColor: "#445566" }), `round 3: ${JSON.stringify(kept.scenes[1].parameters)}`);
    expect(same(Object.keys(kept.scenes[1]), ["id", "scene", "sceneVersion", "start", "parameters"]), `round 3: keys of the instance: ${Object.keys(kept.scenes[1])}`);
  });
  await selectScene(s, "yuzu");
  expect((await hexOf(s, "accentColor")) === "#445566" && (await blocks(s))[1][1] === 150, "the reloaded editor does not show the customizations");
  // Export JSON writes the same source, and it opens again
  const [download] = await Promise.all([s.page.waitForEvent("download"), s.page.click(".topbar .btn:has-text('Export JSON')")]);
  const file = path.join(OUT, "12-exported-after-three-rounds.json");
  await download.saveAs(file);
  expect(same(JSON.parse(fs.readFileSync(file, "utf8")), last), "the exported file is not the saved source");
  const other = await session({ project: proofJson("proof-a-zero-scene") });
  const said = await importFile(other, file);
  expect(said.length === 0 && same(await saved(other), last), `the exported file did not open as the same project: ${said[0]?.message.slice(0, 200) ?? ""}`);
  await other.context.close();
  await s.context.close();
  return "3 rounds; 7 overrides on the second instance at the end, 1 on the first; exported file opens as the same project";
});
await check(12, "a project file with an unsupported instance setting, an unknown setting or a scene inside a scene is still refused", async () => {
  const s = await session({ project: proofJson("proof-a-zero-scene") });
  const base = proofJson("proof-a-zero-scene");
  const cases = [
    ["unsupported-setting.json", { ...base.scenes[0], trim: 10 }, /trim/],
    ["unknown-parameter.json", { ...base.scenes[0], parameters: { wobble: 3 } }, /wobble/],
    ["scene-in-scene.json", { ...base.scenes[0], scenes: [{ id: "inner", scene: "alds-can-spin" }] }, /scenes/],
  ];
  for (const [name, instance, says] of cases) {
    const said = await importFile(s, fixture(name, JSON.stringify({ ...base, scenes: [instance] }, null, 2)));
    expect(said.length === 1 && says.test(said[0].message), `${name}: ${said.map((d) => d.message).join(" ").slice(0, 200) || "no message"}`);
    expect(same(await saved(s), base) && !(await undoButton(s).isEnabled()), `${name}: the project changed`);
  }
  await s.context.close();
});

// ———————————————————————————————— 13. the demonstrations ————————————————————————————————
/** Press the Export button and wait for the file. Development server only. */
const exportNow = async (s, name, format = "mp4") => {
  if (format !== "mp4") await s.page.locator("header.topbar select").filter({ has: s.page.locator('option[value="still"]') }).selectOption(format);
  const started = Date.now();
  const asked = s.dialogs.length;
  await s.page.locator("header.topbar .btn.primary").click();
  const link = s.page.locator('.topbar a.btn[href^="/api/export/"]');
  const folder = s.page.locator(".topbar .alds-export-note").first();
  for (;;) {
    if (format === "png-seq" ? (await s.page.locator("header.topbar >> text=Export again").count()) > 0 : (await link.count()) > 0) break;
    if (s.dialogs.length > asked) throw new Error(`the export answered with a message: ${s.dialogs[asked].message.slice(0, 300)}`);
    const failed = s.page.locator(".topbar .btn.danger");
    if (await failed.count()) throw new Error(`the render failed: ${await failed.getAttribute("title").catch(() => "")}`);
    expect(Date.now() - started < 40 * 60_000, "no file after 40 minutes");
    await s.page.waitForTimeout(500);
  }
  const seconds = (Date.now() - started) / 1000;
  const title = format === "png-seq" ? await folder.getAttribute("title") : (await link.getAttribute("title")).replace(/^workbench\//, "");
  const file = path.join(repo, "workbench", title);
  expect(fs.existsSync(file), `the export is not at workbench/${title}`);
  const notes = await s.page.$$eval(".topbar .alds-export-note, [data-export-scenes] span", (els) => els.map((e) => e.getAttribute("title") || e.textContent.trim()));
  await shot(s, `13-${name}-exported${format === "mp4" ? "" : `-${format}`}`);
  const entry = { demo: name, format, file, seconds: Math.round(seconds), notes, started: new Date(started).toISOString() };
  exported.push(entry);
  return entry;
};
const exportJson = async (s, name) => {
  const [download] = await Promise.all([s.page.waitForEvent("download"), s.page.click(".topbar .btn:has-text('Export JSON')")]);
  const file = path.join(OUT, `13-${name}-project.json`);
  await download.saveAs(file);
  return file;
};
const demo = async (key, name, fn) => {
  if (!DEMOS.includes(key)) return;
  const video = RECORD ? path.join(OUT, `recording-${key}`) : undefined;
  let s;
  await run(13, `demonstration ${key.toUpperCase()} · ${name}`, async () => {
    s = await session({ video });
    return fn(s);
  });
  if (s) {
    const recorded = video ? await s.page.video()?.path().catch(() => null) : null;
    await s.context.close();
    if (recorded) fs.renameSync(recorded, path.join(OUT, `recording-${key}.webm`));
    if (video) fs.rmSync(video, { recursive: true, force: true });
  }
};
const finishDemo = async (s, key, { format = FORMAT, sayExport = true } = {}) => {
  const json = await exportJson(s, key);
  const project = JSON.parse(fs.readFileSync(json, "utf8"));
  expect(same(project.tracks.flatMap((t) => t.clips).filter((c) => /\./.test(c.id)), []), "the exported project holds resolved scene layers");
  if (!EXPORT || !sayExport) return { json, project, exportedFile: null };
  if (STATIC) throw new Error("--export needs the development server");
  const e = await exportNow(s, key, format);
  e.json = json;
  return { json, project, exportedFile: e };
};

await demo("a", "product customization of the ALDS zero scene", async (s) => {
  expect((await importFile(s, proofPath("proof-a-zero-scene"))).length === 0, "the scene project did not open");
  await seek(s, 45);
  await selectScene(s, "zero");
  await shot(s, "13-a-1-original");
  let art = TIN_ART;
  if (!STATIC) {
    // original placeholder artwork, drawn by this script and uploaded through the picker
    // (see-through around the lettering, so the can body color chosen below is the color of the can)
    await uploadArtwork(s, "labelArt", fixture("alds-peach-label.svg", labelSvg("ALDS PEACH", null, "#5B2A1E", "#F08A5D")));
    await artworkSettled(s, "labelArt");
    art = await artworkOf(s, "labelArt");
    rememberUpload(art);
    expect(/^uploads\/alds-peach-label-/.test(art), `the upload did not become the artwork: ${art} · ${await artworkProblem(s, "labelArt")}`);
  } else await pickArtwork(s, "labelArt", art);
  await shot(s, "13-a-2-artwork");
  await pickColor(s, "bodyColor", "#F3D9C6");
  await pickColor(s, "lidColor", "#D9A066");
  await pickColor(s, "accentColor", "#F08A5D");
  await pickColor(s, "backgroundColor", "#2A0F14");
  await pickColor(s, "backgroundGlow", "#B5483A");
  await typeHex(s, "highlightColor", "#FFE3CF");
  await inspectorShot(s, "13-a-3-colors", "accentColor");
  await typeNumber(s, "spinTurns", -1);
  await dragSlider(s, "zoomAmount", [1.8, 1.9]);
  await typeNumber(s, "splashIntensity", 1.4);
  await inspectorShot(s, "13-a-4-motion", "zoomAmount");
  await seek(s, 62);
  await selectScene(s, "zero");
  await shot(s, "13-a-5-customized-at-impact");
  const { project, exportedFile } = await finishDemo(s, "a");
  const p = project.scenes[0].parameters;
  expect(same(p, { labelArt: art, bodyColor: "#F3D9C6", lidColor: "#D9A066", accentColor: "#F08A5D", backgroundColor: "#2A0F14", backgroundGlow: "#B5483A", highlightColor: "#FFE3CF", spinTurns: -1, zoomAmount: 1.9, splashIntensity: 1.4 }), `settings in the exported project: ${JSON.stringify(p)}`);
  expect((await s.page.locator("[data-scene-warning]").count()) === 0, "a sound warning appeared for changes the sound follows");
  return `artwork ${art}; 6 colors, spin −1 turn, zoom 1.9×, splash 1.4×${exportedFile ? `; exported ${path.basename(exportedFile.file)} in ${exportedFile.seconds} s` : ""}`;
});
await demo("b", "two instances, only the second customized and moved to frame 150", async (s) => {
  expect((await importFile(s, proofPath("proof-c-two-scenes"))).length === 0, "the two-scene project did not open");
  const first = proofJson("proof-c-two-scenes").scenes[0];
  await seek(s, 165);
  await selectScene(s, "yuzu");
  await pickArtwork(s, "labelArt", TIN_ART);
  await pickColor(s, "bodyColor", "#2B2118");
  await pickColor(s, "lidColor", "#C8A27A");
  await pickColor(s, "accentColor", "#E0A458");
  await pickColor(s, "backgroundColor", "#1A120C");
  await typeNumber(s, "spinTurns", 0.5);
  await typeNumber(s, "splashIntensity", 0.6);
  await shot(s, "13-b-1-second-customized");
  await dragBlock(s, "yuzu", [135, 150]);
  await shot(s, "13-b-2-second-moved-to-150");
  await seek(s, 45);
  await selectScene(s, "zero");
  expect((await artworkOf(s, "labelArt")) === ZERO_ART && (await hexOf(s, "bodyColor")) === "#151613" && (await s.page.locator('[data-scene-setting-changed="yes"]').count()) === 0, "the first instance shows a change");
  await shot(s, "13-b-3-first-unchanged");
  // save, reopen
  await saved(s);
  await s.page.reload({ waitUntil: "networkidle" });
  await s.page.waitForSelector(".timeline");
  expect(same((await blocks(s)).map((b) => b.slice(0, 2)), [["zero", 0], ["yuzu", 150]]), `after reopening: ${JSON.stringify(await blocks(s))}`);
  await seek(s, 195);
  await selectScene(s, "yuzu");
  await shot(s, "13-b-4-reopened");
  const { project, exportedFile } = await finishDemo(s, "b");
  expect(same(project.scenes[0], first), "the first instance is not as it was");
  expect(project.scenes[1].start === 150 && project.scenes[1].parameters.labelArt === TIN_ART && project.scenes[1].parameters.bodyColor === "#2B2118", `second instance: ${JSON.stringify(project.scenes[1]).slice(0, 240)}`);
  return `first instance untouched; second: ${Object.keys(project.scenes[1].parameters).length} settings of its own, start 150${exportedFile ? `; exported ${path.basename(exportedFile.file)} in ${exportedFile.seconds} s` : ""}`;
});
await demo("c", "retiming: zoom peak 55 → 50 %", async (s) => {
  expect((await importFile(s, proofPath("proof-a-zero-scene"))).length === 0, "the scene project did not open");
  await seek(s, 53);
  await selectScene(s, "zero");
  await shot(s, "13-c-1-before");
  await dragSlider(s, "zoomPeak", [54, 53, 52, 51, 50]);
  const note = await noteOf(s, "zoomPeak");
  expect(/6 sound effects use approximate timing/.test(note?.text ?? ""), `under the control: ${JSON.stringify(note)}`);
  await inspectorShot(s, "13-c-2-retimed-warning", "zoomPeak");
  expect(/The impact frame 53 of the scene/.test(await momentsOf(s)), "the impact is not on frame 53");
  const sound = (await s.page.locator("[data-scene-sound]").innerText()).replace(/\s+/g, " ");
  const moved = [...sound.matchAll(/([A-Z][^:·.]*?): frame (\d+) → (\d+) \(([−+-]\d+)\)/g)].map((m) => [m[1].trim(), Number(m[2]), Number(m[3])]);
  expect(moved.length === 5 && moved.every(([, from, to]) => to - from === -6), `moved sound clips: ${JSON.stringify(moved)}`);
  expect(/6 approximate/.test(sound), "six cues are not reported as approximate");
  await s.page.locator("[data-scene-sound]").scrollIntoViewIfNeeded();
  await shot(s, "13-c-3-sound-status");
  const { project, exportedFile } = await finishDemo(s, "c");
  expect(same(project.scenes[0].parameters, { zoomPeak: 50 }) && project.scenes[0].sound === undefined, `exported project: ${JSON.stringify(project.scenes[0])}`);
  if (exportedFile) expect(exportedFile.notes.some((n) => /approximate/.test(n)), `the export did not carry the sound warning: ${JSON.stringify(exportedFile.notes)}`);
  return `impact 59 → 53; moved 6 frames earlier: ${moved.map((m) => m[0]).join(", ")}; 6 approximate${exportedFile ? `; exported ${path.basename(exportedFile.file)} in ${exportedFile.seconds} s with the warning` : ""}`;
});
await demo("d", "a retiming that needs new sound: spin duration 2.6 → 2.5 s", async (s) => {
  expect((await importFile(s, proofPath("proof-a-zero-scene"))).length === 0, "the scene project did not open");
  await seek(s, 40);
  await selectScene(s, "zero");
  await typeNumber(s, "spinDuration", 2.5);
  const note = await noteOf(s, "spinDuration");
  expect(/This timing needs regenerated audio/.test(note?.text ?? ""), `under the control: ${JSON.stringify(note)}`);
  await inspectorShot(s, "13-d-1-needs-new-sound", "spinDuration");
  await s.page.locator('[data-scene-picture-only="spinDuration"]').click();
  await s.page.waitForTimeout(300);
  await shot(s, "13-d-2-picture-only");
  let refusal = "not tried: the production build has no export service";
  if (!STATIC) {
    refusal = (await refusedExport(s)).replace(/\s+/g, " ");
    expect(/render-project\.mjs/.test(refusal) && (await s.page.locator(".topbar .btn.primary").innerText()) === "Export video", `the film export was not refused: ${refusal.slice(0, 200)}`);
  }
  const picture = JSON.parse(fs.readFileSync(await exportJson(s, "d-picture-only"), "utf8"));
  expect(picture.scenes[0].sound === "regenerate" && picture.scenes[0].parameters.spinDuration === 2.5, "the exported picture-only project does not say that its sound is to be made");
  await s.page.locator('[data-scene-reset="spinDuration"]').click();
  await s.page.waitForTimeout(250);
  await s.page.locator("[data-scene-use-shipped]").click();
  await s.page.waitForTimeout(300);
  await shot(s, "13-d-3-back-to-original");
  expect(same(await saved(s), proofJson("proof-a-zero-scene")) && (await blocks(s))[0][2] === "ok", "the project is not the original again");
  await selectScene(s, "zero");
  expect(/7 sound clips, each on the frame it has at the scene's default timing/.test(await soundStatus(s)), "the seven sounds are not back");
  return `refused: "${note.text.slice(0, 90)}…"; film export: ${refusal.slice(0, 120)}; back at 2.6 s with the scene's sound`;
});
await demo("e", "the scene that is not a can: headline, supporting text, product image, counted figure", async (s) => {
  expect((await importFile(s, proofPath("proof-e-hook-reveal"))).length === 0, "the scene project did not open");
  await seek(s, 60);
  await selectScene(s, "puck");
  await shot(s, "13-e-1-original");
  await typeText(s, "kicker", "NEW · CREATOR SERIES");
  await typeText(s, "headline", "Frame it.\n*Shoot it.*\nShare it.");
  await typeText(s, "subline", "A pocket camera that keeps up\nwith the way you work");
  await inspectorShot(s, "13-e-2-text", "headline");
  await pickArtwork(s, "product", "alds/products/creator-camera.svg");
  await typeNumber(s, "focusX", 50);
  await typeNumber(s, "focusY", 46);
  await typeText(s, "revealLine", "Small body. Big sensor.");
  await typeText(s, "detailLabel", "ONE-INCH SENSOR");
  await typeNumber(s, "statValue", 4800);
  await typeText(s, "statSuffix", " lines");
  await typeText(s, "statLabel", "of resolved detail");
  await seek(s, 225);
  await selectScene(s, "puck");
  await inspectorShot(s, "13-e-3-product-and-figure", "statValue");
  const { project, exportedFile } = await finishDemo(s, "e");
  const p = project.scenes[0].parameters;
  expect(p.headline === "Frame it.\n*Shoot it.*\nShare it." && p.subline.includes("\n") && p.product === "alds/products/creator-camera.svg" && p.statValue === 4800 && p.statSuffix === " lines", `exported settings: ${JSON.stringify(p)}`);
  expect(same(project.brand, proofJson("proof-e-hook-reveal").brand), "the project's brand changed");
  return `${Object.keys(p).length} settings of its own; headline on three lines${exportedFile ? `; exported ${path.basename(exportedFile.file)} in ${exportedFile.seconds} s` : ""}`;
});
await demo("f", "recovery: reset, reset all, undo and redo, removal and restoration, refused value, refused picture, save and reopen", async (s) => {
  expect((await importFile(s, proofPath("proof-c-two-scenes"))).length === 0, "the two-scene project did not open");
  const original = proofJson("proof-c-two-scenes");
  await selectScene(s, "yuzu");
  await typeNumber(s, "splashIntensity", 0.4);
  await pickColor(s, "bodyColor", "#3344AA");
  await s.page.locator('[data-scene-reset="splashIntensity"]').click();
  await s.page.waitForTimeout(200);
  expect((await shownNumber(s, "splashIntensity")) === 1, "a single Reset did not go back to the scene's own value");
  await typeNumber(s, "glintGap", 0.9);
  expect(/would fall outside the scene/.test((await noteOf(s, "glintGap"))?.text ?? ""), "the invalid value was not refused with its reason");
  await inspectorShot(s, "13-f-1-refused-value", "glintGap");
  if (!STATIC) {
    await uploadArtwork(s, "labelArt", fixture("not-a-picture.png", "this file has the name of a picture and none of its content\n"));
    await artworkSettled(s, "labelArt");
    for (const f of fs.existsSync(UPLOADS) ? fs.readdirSync(UPLOADS).filter((n) => n.startsWith("not-a-picture-")) : []) madeUploads.add(path.join(UPLOADS, f));
    expect(/is not a picture this browser can show/.test((await artworkProblem(s, "labelArt")) ?? ""), "the unusable file was not refused");
    expect((await artworkOf(s, "labelArt")) === YUZU_ART, "the previous artwork did not stay");
    await inspectorShot(s, "13-f-2-refused-picture", "labelArt");
  }
  await s.page.locator("[data-scene-reset-all]").click();
  await s.page.waitForTimeout(250);
  let kept = await saved(s);
  expect(same(kept.scenes[1], { id: "yuzu", scene: "alds-can-spin", sceneVersion: 1, start: 120 }), `after Reset all: ${JSON.stringify(kept.scenes[1])}`);
  await shot(s, "13-f-3-after-reset-all");
  await undoButton(s).click();
  await s.page.waitForTimeout(150);
  kept = await saved(s);
  expect(kept.scenes[1].parameters.bodyColor === "#3344AA" && kept.scenes[1].parameters.spinTurns === -1, "Undo did not bring the settings back");
  await redoButton(s).click();
  await undoButton(s).click();
  await selectScene(s, "yuzu");
  await s.page.locator("[data-scene-remove]").click();
  await s.page.waitForTimeout(250);
  expect((await blocks(s)).length === 1, "the scene was not removed");
  await shot(s, "13-f-4-scene-removed");
  await undoButton(s).click();
  await s.page.waitForTimeout(200);
  expect((await blocks(s)).length === 2, "Undo did not restore the scene");
  await saved(s);
  await s.page.reload({ waitUntil: "networkidle" });
  await s.page.waitForSelector(".timeline");
  kept = await saved(s);
  // the second instance as it was, with one color of its own, and without the splash setting that was reset to the scene's value
  const { splashIntensity: _reset, ...others } = original.scenes[1].parameters;
  expect(same(kept.scenes[0], original.scenes[0]) && same(kept.scenes[1], { ...original.scenes[1], parameters: { ...others, bodyColor: "#3344AA" } }), `after reopening: ${JSON.stringify(kept.scenes[1]).slice(0, 400)}`);
  await selectScene(s, "yuzu");
  await shot(s, "13-f-5-reopened");
  await exportJson(s, "f");
  return "reset one, refused value, refused picture, reset all, undo, redo, remove, restore, save, reopen: the first scene untouched; the second keeps its one new color and the reset splash";
});

// ———————————————————————————————— the console ————————————————————————————————
if (!ONLY_DEMOS || DEMOS.length)
  await run("console", "no error in the browser console and no uncaught exception during all of the above", async () => {
    expect(consoleErrors.length === 0, `${consoleErrors.length} error(s): ${[...new Set(consoleErrors)].slice(0, 5).join(" || ")}`);
    return expectedRefusals.length ? `not counted: ${expectedRefusals.length} answer(s) this script asked for (${[...new Set(expectedRefusals)].join(", ")})` : "";
  });

await browser.close();
// the pictures the upload checks put into workbench/public/uploads
for (const file of madeUploads) if (file.startsWith(UPLOADS + path.sep) && fs.existsSync(file) && !(EXPORT && /alds-peach-label-/.test(file))) fs.rmSync(file);
const summary = { url: URL_BASE, mode: STATIC ? "production build (vite preview)" : "development server", when: new Date().toISOString(), results, measurements, exported, consoleErrors: [...new Set(consoleErrors)] };
const name = ONLY_DEMOS ? `demonstrations-${DEMOS.join("")}${EXPORT ? `-exported${FORMAT === "mp4" ? "" : `-${FORMAT}`}` : ""}.json` : "browser-verification.json";
fs.writeFileSync(path.join(OUT, name), JSON.stringify(summary, null, 2));
const count = (status) => results.filter((r) => r.status === status).length;
console.log(`\n${count("pass")} passed, ${count("fail")} failed, ${count("skip")} skipped · ${path.join(OUT, name)}`);
process.exit(count("fail") ? 1 : 0);
