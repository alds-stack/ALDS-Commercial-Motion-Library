#!/usr/bin/env node
// ALDS Phase 3B.1A: the scene workflow of the Workbench, driven in a real browser.
//
//   node scripts/verify-scenes-browser.mjs --url=http://127.0.0.1:5173 --out=<folder>            # development server
//   node scripts/verify-scenes-browser.mjs --url=http://127.0.0.1:4173 --out=<folder> --static   # production build (vite preview)
//   node scripts/verify-scenes-browser.mjs --url=... --out=<folder> --exports=a,b,c,d,e          # also export through the Export button
//   node scripts/verify-scenes-browser.mjs --url=... --out=<folder> --exports=a,d2:still --points=16,18   # only these points
//
// It opens the editor in a fresh browser profile (nothing saved), and does what a person would: Import, play,
// scrub, save, reload, replace, undo, export. Each of the 18 points of the phase brief's browser list is one or
// more checks below ([1] … [18]); two more cover what stays locked inside a scene ([lock]) and the sound status
// ([sound]). A check that cannot run in the given mode is reported as skipped, with the reason.
//
// Needs Playwright with a Chromium it can start. It is not a dependency of this repository: install it where
// you run this (`npm i -D playwright && npx playwright install chromium`), or run it where it already is.
// Screenshots, downloaded project files and the result table go to --out; nothing is written to the repository.
// The export API exists only in the development server, so --static skips the checks that need it.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, "..", "..");
const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const flag = (name) => process.argv.includes(`--${name}`);
const URL_BASE = arg("url", "http://127.0.0.1:5173").replace(/\/$/, "");
const OUT = path.resolve(arg("out", path.join(process.cwd(), "scene-browser-check")));
const STATIC = flag("static");
const EXPORTS = (arg("exports", "") || "").split(",").filter(Boolean);
const POINTS = (arg("points", "") || "").split(",").filter(Boolean); // empty: every point
const STORE_KEY = "shotcraft-workbench-project-v1";
const SCENES = path.join(repo, "alds/projects/scenes");
const PROOFS = {
  a: { file: "proof-a-zero-scene.json", frames: 120, blocks: [["zero", 0, 120, "ok"]], impact: [59] },
  b: { file: "proof-b-yuzu.json", frames: 120, blocks: [["yuzu", 0, 120, "ok"]], impact: [59] },
  c: { file: "proof-c-two-scenes.json", frames: 240, blocks: [["zero", 0, 120, "ok"], ["yuzu", 120, 120, "ok"]], impact: [59, 179] },
  d: { file: "proof-d-retimed.json", frames: 120, blocks: [["zero", 0, 120, "approximate"]], impact: [53] },
  d2: { file: "proof-d-retimed-new-sound.json", frames: 120, blocks: [["zero", 0, 120, "regenerate"]], impact: [53] },
  e: { file: "proof-e-hook-reveal.json", frames: 240, blocks: [["puck", 0, 240, "ok"]], impact: [] },
  mixed: { file: "mixed-scene-and-clips.json", frames: 450, blocks: [["puck", 0, 240, "ok"]], impact: [] },
};
const proofPath = (key) => path.join(SCENES, PROOFS[key].file);
const proofJson = (key) => JSON.parse(fs.readFileSync(proofPath(key), "utf8"));
const LEGACY = path.join(repo, "alds/projects/alds-zero-can-spin.json");

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  console.error("verify-scenes-browser: Playwright is not installed here. Install it (npm i -D playwright && npx playwright install chromium) and run again.");
  process.exit(2);
}
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const consoleErrors = [];
const expectedRefusals = [];
const record = (point, name, status, detail = "") => {
  results.push({ point, name, status, detail });
  console.log(`${status === "pass" ? "PASS" : status === "skip" ? "SKIP" : "FAIL"}  [${point}] ${name}${detail ? `  — ${detail}` : ""}`);
};
const wanted = (point) => !POINTS.length || POINTS.includes(String(point));
const check = async (point, name, fn) => {
  if (!wanted(point)) return;
  try {
    const detail = await fn();
    record(point, name, "pass", detail ?? "");
  } catch (e) {
    record(point, name, "fail", String(e?.message ?? e).split("\n").slice(0, 4).join(" | "));
  }
};
const skip = (point, name, why) => wanted(point) && record(point, name, "skip", why);
const expect = (condition, message) => {
  if (!condition) throw new Error(message);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// software WebGL: the editor's 3D preview needs a GL context, and a machine without a GPU has none otherwise
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

/** A fresh profile: nothing saved, its own downloads. `storage` seeds localStorage before the editor starts. */
const session = async ({ storage, search = "" } = {}) => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
  if (storage) await context.addInitScript((entries) => { if (!sessionStorage.getItem("seeded")) { for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); sessionStorage.setItem("seeded", "1"); } }, storage);
  const page = await context.newPage();
  const s = { context, page, dialogs: [], answer: true };
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const from = m.location()?.url ?? "";
    // the export server's refusal of a film without its sound is a 400 by design (check 15); the browser logs every 4xx
    if (/\/api\/export$/.test(from) && /status of 400/.test(m.text())) return void expectedRefusals.push(from);
    consoleErrors.push(`${m.text()} @ ${from || page.url()}`);
  });
  page.on("pageerror", (e) => consoleErrors.push(`uncaught: ${e.message}`));
  page.on("dialog", async (d) => {
    s.dialogs.push({ type: d.type(), message: d.message() });
    if (s.answer) await d.accept();
    else await d.dismiss();
  });
  await page.goto(`${URL_BASE}/${search}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".timeline");
  return s;
};
const importFile = async (s, file) => {
  const before = s.dialogs.length;
  await s.page.setInputFiles('input[type="file"]', file);
  await s.page.waitForTimeout(900); // the file is read, checked (its files are asked of the server) and opened
  await s.page.waitForLoadState("networkidle");
  return s.dialogs.slice(before);
};
const importJson = async (s, name, value) => {
  const file = path.join(OUT, "fixtures", name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value, null, 2));
  return importFile(s, file);
};
/**
 * What is saved in the browser, once the editor's delayed save has settled: the editor saves 0.8 s after a
 * change, and an Import first asks the server for the project's files. Read until it has stayed the same for 1.5 s.
 */
const saved = async (s) => {
  const read = () => s.page.evaluate((k) => localStorage.getItem(k), STORE_KEY);
  let value = await read();
  for (let same = 0, waited = 0; same < 5 && waited < 12_000; waited += 300) {
    await s.page.waitForTimeout(300);
    const now = await read();
    same = now === value ? same + 1 : 0;
    value = now;
  }
  return value;
};
const blocks = (s) => s.page.$$eval("[data-scene-instance]", (els) => els.map((e) => [e.dataset.sceneInstance, e.dataset.sceneState, e.style.left, e.style.width]));
const ppf = (s) => s.page.$eval('.tl-toolbar input[type="range"]', (e) => Number(e.value));
/** Blocks as [id, start frame, frames, state], from their position on the timeline. */
const blockFrames = async (s) => {
  const k = await ppf(s);
  return (await blocks(s)).map(([id, state, left, width]) => [id, Math.round(parseFloat(left) / k), Math.round(parseFloat(width) / k), state]);
};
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
const layers = (s) => s.page.$$eval("[data-wb-root] [data-clip-id]", (els) => els.map((e) => e.dataset.clipId));
const undoEnabled = (s) => s.page.$eval(".topbar .btn:has-text('Undo')", (b) => !b.disabled);
/** Development server only: the length of the undo history, read from the editor's own store module. */
const pastLength = (s) => (STATIC ? null : s.page.evaluate(async () => (await import("/src/store.ts")).useStore.getState().past.length));
const shot = async (s, name) => {
  const file = path.join(OUT, `${name}.png`);
  await s.page.screenshot({ path: file });
  return file;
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
    let sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) {
      small.push(d[i], d[i + 1], d[i + 2]);
      sum = [sum[0] + d[i], sum[1] + d[i + 1], sum[2] + d[i + 2]];
    }
    const n = d.length / 4;
    return { small, mean: sum.map((v) => v / n), luma: (0.2126 * sum[0] + 0.7152 * sum[1] + 0.0722 * sum[2]) / n };
  }, png.toString("base64"));
};
const difference = (a, b) => a.small.reduce((t, v, i) => t + Math.abs(v - b.small[i]), 0) / a.small.length;

// ———————————————————————————————— 1. open each scene project ————————————————————————————————
for (const [key, p] of Object.entries(PROOFS)) {
  await check(1, `open ${p.file}`, async () => {
    const s = await session();
    const said = await importFile(s, proofPath(key));
    expect(said.length === 0, `a dialog appeared: ${said[0]?.message.slice(0, 160)}`);
    expect(same(await blockFrames(s), p.blocks), `timeline blocks ${JSON.stringify(await blockFrames(s))}, expected ${JSON.stringify(p.blocks)}`);
    const { total, film } = await timecode(s);
    expect(total === p.frames + 30, `the player is ${total} frames long; the content is ${p.frames} and the preview adds one second`);
    expect(film === p.frames, `the transport shows ${film} frames as the length of the film; the content is ${p.frames}`);
    const at = p.impact[0] ? p.impact[0] + 12 : 150;
    expect((await seek(s, at)) === at, `the playhead did not go to frame ${at}`);
    const drawn = await layers(s);
    expect(drawn.length > 0 && drawn.every((id) => p.blocks.some(([b]) => id.startsWith(`${b}.`)) || key === "mixed"), `layers drawn at frame ${at}: ${drawn.join(", ") || "none"}`);
    const picture = await pictureOf(s);
    expect(picture.luma > 4, "the preview is black");
    await shot(s, `01-open-${key}`);
    const text = await saved(s);
    expect(same(JSON.parse(text), proofJson(key)), "what the editor saved is not the project file (the source)");
    await s.context.close();
    return `${p.blocks.length} block(s), ${p.frames} frames, ${drawn.length} layers at frame ${at}`;
  });
}

// ———————————————————————————————— 2–4. play, pause, scrub, seek around the impact ————————————————————————————————
await check(2, "play, pause and restart (proof A)", async () => {
  const s = await session();
  await importFile(s, proofPath("a"));
  await seek(s, 0);
  await s.page.click(".transport button:has-text('▶')");
  await s.page.waitForTimeout(1500);
  const playing = (await timecode(s)).now;
  expect(playing >= 10, `after 1.5 s of playing the playhead is on frame ${playing}`);
  await s.page.click(".transport button:has-text('⏸')");
  await s.page.waitForTimeout(300);
  const paused = (await timecode(s)).now;
  await s.page.waitForTimeout(700);
  expect((await timecode(s)).now === paused, "the playhead kept moving after Pause");
  await s.page.click(".transport button:first-child");
  await s.page.waitForTimeout(300);
  expect((await timecode(s)).now === 0, "the restart button did not go to frame 0");
  // the space bar, as in the shortcuts
  await s.page.keyboard.press("Space");
  await s.page.waitForTimeout(900);
  await s.page.keyboard.press("Space");
  await s.page.waitForTimeout(200);
  expect((await timecode(s)).now > 3, "Space did not play");
  await s.context.close();
  return `played to frame ${playing}, paused on ${paused}, restarted to 0`;
});

await check(3, "scrub along the ruler (proof C)", async () => {
  const s = await session();
  await importFile(s, proofPath("c"));
  const box = await s.page.locator(".ruler").boundingBox();
  const k = await ppf(s);
  await s.page.mouse.move(box.x + 20 * k, box.y + box.height / 2);
  await s.page.mouse.down();
  const seen = [];
  for (const f of [40, 80, 119, 120, 160, 230]) {
    await s.page.mouse.move(box.x + f * k + 0.2, box.y + box.height / 2, { steps: 4 });
    await s.page.waitForTimeout(250);
    seen.push([f, (await timecode(s)).now, (await layers(s)).map((id) => id.split(".")[0]).filter((v, i, a) => a.indexOf(v) === i).join("+")]);
  }
  await s.page.mouse.up();
  expect(seen.every(([f, now]) => f === now), `the playhead did not follow the pointer: ${JSON.stringify(seen)}`);
  expect(seen.every(([f, , inst]) => inst === (f < 120 ? "zero" : "yuzu")), `the wrong instance was drawn while scrubbing: ${JSON.stringify(seen)}`);
  await s.context.close();
  return seen.map(([f, , inst]) => `${f}:${inst}`).join(" ");
});

for (const key of ["a", "d", "c"]) {
  await check(4, `seek around the impact (${PROOFS[key].file})`, async () => {
    const s = await session();
    await importFile(s, proofPath(key));
    const said = [];
    for (const impact of PROOFS[key].impact) {
      const luma = {};
      for (const f of [impact - 2, impact - 1, impact, impact + 1, impact + 2]) {
        expect((await seek(s, f)) === f, `the playhead did not go to frame ${f}`);
        luma[f] = (await pictureOf(s)).luma;
        if (f === impact) await shot(s, `04-impact-${key}-${impact}`);
      }
      const jump = luma[impact] - luma[impact - 1];
      expect(jump > 3, `no flash on frame ${impact}: brightness ${Object.entries(luma).map(([f, v]) => `${f}:${v.toFixed(1)}`).join(" ")}`);
      expect(Math.abs(luma[impact - 1] - luma[impact - 2]) < jump, `the brightest step is not on frame ${impact}`);
      said.push(`frame ${impact}: brightness ${luma[impact - 1].toFixed(1)} → ${luma[impact].toFixed(1)}`);
    }
    await s.context.close();
    return said.join("; ");
  });
}

// ———————————————————————————————— 5. across the boundary of two instances ————————————————————————————————
await check(5, "seek across the boundary of two instances: no artwork, layer or sound state carried over (proof C)", async () => {
  const s = await session();
  await importFile(s, proofPath("c"));
  const at = async (f) => {
    expect((await seek(s, f)) === f, `the playhead did not go to frame ${f}`);
    await s.page.waitForTimeout(250);
    return { ids: await layers(s), picture: await pictureOf(s) };
  };
  const zero100 = await at(100);
  const before = await at(119);
  const after = await at(120);
  await shot(s, "05-boundary-frame-120");
  await at(191);
  await shot(s, "05-two-instances-second-on-screen");
  const yuzu220 = await at(220);
  const zeroAgain = await at(100);
  expect(before.ids.every((id) => id.startsWith("zero.")), `frame 119 draws ${before.ids.join(", ")}`);
  expect(after.ids.every((id) => id.startsWith("yuzu.")), `frame 120 draws ${after.ids.join(", ")}`);
  const art = difference(zero100.picture, yuzu220.picture);
  expect(art > 6, `the two instances look the same at the same moment of the scene (difference ${art.toFixed(2)}): the second did not get its own artwork and colours`);
  const back = difference(zero100.picture, zeroAgain.picture);
  expect(back < 1.5, `frame 100 looks different after visiting the second instance (difference ${back.toFixed(2)}): something was carried over`);
  // sound: play inside the second instance and look at the players the preview uses
  await seek(s, 150);
  await s.page.click(".transport button:has-text('▶')");
  await s.page.waitForTimeout(900);
  const sounding = await s.page.$$eval("audio", (els) => els.filter((a) => !a.paused && a.src).map((a) => [decodeURIComponent(a.src.split("/").pop()), Number(a.currentTime.toFixed(2))]));
  const frame = (await timecode(s)).now;
  await s.page.click(".transport button:has-text('⏸')");
  expect(sounding.length > 0, "no sound is playing inside the second instance");
  const local = (frame - 120) / 30;
  expect(sounding.every(([, t]) => t <= local + 0.6), `a sound is further along than the second instance has run (${local.toFixed(2)} s): ${JSON.stringify(sounding)}`);
  await s.context.close();
  return `artwork difference ${art.toFixed(1)}, return difference ${back.toFixed(2)}, ${sounding.length} sound(s) playing at frame ${frame}: ${sounding.map(([f, t]) => `${f}@${t}s`).join(", ")}`;
});

// ———————————————————————————————— 6–9. save, reload, reopen: three cycles ————————————————————————————————
const exportJson = async (s) => {
  const [download] = await Promise.all([s.page.waitForEvent("download"), s.page.click(".topbar .btn:has-text('Export JSON')")]);
  const file = path.join(OUT, "downloads", `${Date.now()}-${download.suggestedFilename()}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await download.saveAs(file);
  return file;
};
for (const key of ["b", "c", "d", "d2", "e", "mixed"]) {
  await check("6-9", `Export JSON, reload and reopen keep the source exactly, three times over (${PROOFS[key].file})`, async () => {
    const source = proofJson(key);
    let file = proofPath(key);
    for (let cycle = 1; cycle <= 3; cycle++) {
      const s = await session();
      await importFile(s, file);
      expect(same(await blockFrames(s), PROOFS[key].blocks), `cycle ${cycle}: blocks ${JSON.stringify(await blockFrames(s))}`);
      // the preview has resolved and drawn it; now reload, as closing and reopening the tab does
      await seek(s, 60);
      expect(same(JSON.parse(await saved(s)), source), `cycle ${cycle}: the saved project differs from the file`);
      await s.page.reload({ waitUntil: "networkidle" });
      await s.page.waitForSelector("[data-scene-instance]");
      expect(same(await blockFrames(s), PROOFS[key].blocks), `cycle ${cycle}: after the reload the blocks are ${JSON.stringify(await blockFrames(s))}`);
      const text = await saved(s);
      expect(same(JSON.parse(text), source), `cycle ${cycle}: after the reload the saved project differs from the file`);
      expect(!/\.sfx-|trk-sfx|zero\.zero-|yuzu\.zero-|puck\.puck-/.test(text), `cycle ${cycle}: a resolved clip is in the saved project`);
      file = await exportJson(s);
      expect(same(JSON.parse(fs.readFileSync(file, "utf8")), source), `cycle ${cycle}: the exported JSON differs from the file`);
      await s.context.close();
    }
    return `references, versions, settings, sound settings and own tracks identical after 3 cycles (${fs.statSync(file).size} bytes each time)`;
  });
}

// ———————————————————————————————— 10–11. replacing a scene project ————————————————————————————————
await check("10-11", "another project replaces a scene project only after a confirmation; Cancel keeps everything (proof A)", async () => {
  const s = await session();
  await importFile(s, proofPath("a"));
  const source = proofJson("a");
  const history = await pastLength(s);
  await s.page.click(".library-tabs >> text=ALDS").catch(() => {});
  await s.page.click("text=Commercials");
  const open = s.page.locator(".alds-commercial .btn.primary").first();
  // Cancel
  s.answer = false;
  let n = s.dialogs.length;
  await open.click();
  await s.page.waitForTimeout(400);
  expect(s.dialogs.length === n + 1 && s.dialogs[n].type === "confirm", "opening a bundled commercial over a scene project did not ask");
  expect(same(await blockFrames(s), PROOFS.a.blocks), "Cancel did not keep the scene project on the timeline");
  expect(same(JSON.parse(await saved(s)), source), "Cancel changed the saved project");
  if (history !== null) expect((await pastLength(s)) === history, "Cancel changed the undo history");
  // Reset demo, cancelled
  n = s.dialogs.length;
  await s.page.click(".topbar .btn:has-text('Reset demo')");
  await s.page.waitForTimeout(300);
  expect(s.dialogs.length === n + 1, "Reset demo did not ask");
  expect(same(await blockFrames(s), PROOFS.a.blocks), "a cancelled reset replaced the project");
  // a demo link over the saved scene project, cancelled
  n = s.dialogs.length;
  await s.page.goto(`${URL_BASE}/?alds=power-puck`, { waitUntil: "networkidle" });
  await s.page.waitForTimeout(500);
  expect(s.dialogs.length === n + 1, "a demo link over a saved scene project did not ask");
  expect(same(await blockFrames(s), PROOFS.a.blocks), "a cancelled demo link replaced the project");
  expect(same(JSON.parse(await saved(s)), source), "a cancelled demo link changed the saved project");
  // OK, then Undo
  s.answer = true;
  await s.page.click("text=Commercials");
  await s.page.locator(".alds-commercial .btn.primary").first().click();
  await s.page.waitForTimeout(500);
  expect((await blocks(s)).length === 0, "after OK the scene project is still on the timeline");
  await s.page.click(".topbar .btn:has-text('Undo')");
  await s.page.waitForTimeout(400);
  expect(same(await blockFrames(s), PROOFS.a.blocks), "Undo did not bring the scene project back");
  expect(same(JSON.parse(await saved(s)), source), "after Undo the saved project is not the scene project");
  await s.context.close();
  return "bundled commercial, Reset demo and demo link each asked; Cancel kept project, saved copy and history; OK then Undo restored it";
});

// ———————————————————————————————— 12. undo and redo ————————————————————————————————
await check(12, "undo and redo across a scene project, by button and by keyboard (proof C)", async () => {
  const s = await session();
  const demo = await saved(s);
  await importFile(s, proofPath("c"));
  expect((await blocks(s)).length === 2, "the import did not open");
  await s.page.click(".topbar .btn:has-text('Undo')");
  await s.page.waitForTimeout(300);
  expect((await blocks(s)).length === 0, "Undo did not go back to the project before the import");
  await s.page.click(".topbar .btn:has-text('Redo')");
  await s.page.waitForTimeout(300);
  expect(same(await blockFrames(s), PROOFS.c.blocks), "Redo did not bring both instances back");
  await s.page.locator(".preview-panel").click({ position: { x: 5, y: 5 } });
  await s.page.keyboard.press("Control+z");
  await s.page.waitForTimeout(300);
  expect((await blocks(s)).length === 0, "Ctrl+Z did not undo");
  await s.page.keyboard.press("Control+Shift+z");
  await s.page.waitForTimeout(300);
  expect(same(await blockFrames(s), PROOFS.c.blocks), "Ctrl+Shift+Z did not redo");
  expect(same(JSON.parse(await saved(s)), proofJson("c")), "after undo and redo the saved project is not the source");
  expect((await timecode(s)).total === 270, "after redo the player is not 240 frames plus the preview second");
  await s.context.close();
  return `demo ↔ two-instance project; ${demo ? "the demo was saved before" : "nothing was saved before"}`;
});

// ———————————————————————————————— 13–14. files that must not open ————————————————————————————————
const host = (scenes, extra = {}) => ({ name: "Not openable", fps: 30, width: 1080, height: 1920, background: "#050608", tracks: [], scenes, ...extra });
const REFUSED = {
  "a scene the library lacks": [13, host([{ id: "hero", scene: "retired-scene", sceneVersion: 1 }]), /no scene "retired-scene"[\s\S]*Scenes in this Workbench: alds-can-spin, alds-hook-reveal/],
  "another version of a scene": [13, host([{ id: "zero", scene: "alds-can-spin", sceneVersion: 7 }]), /"zero" was made with version 7 of the scene "alds-can-spin"; the scene library holds version 1/],
  "a setting outside its range": [13, host([{ id: "zero", scene: "alds-can-spin", parameters: { zoomPeak: 500 } }]), /"zero"[\s\S]*zoomPeak[\s\S]*outside 10 to 90/],
  "two instances with one id": [13, host([{ id: "zero", scene: "alds-can-spin" }, { id: "zero", scene: "alds-can-spin" }]), /Two scene instances have the id "zero"/],
  "a scene used at another frame": [13, host([{ id: "zero", scene: "alds-can-spin" }], { width: 1920, height: 1080 }), /"zero"[\s\S]*made for 1080×1920/],
  "a scene inside a scene": [13, host([{ id: "zero", scene: "alds-can-spin", scenes: [{ id: "inner", scene: "alds-hook-reveal" }] }]), /"zero"[\s\S]*Scenes inside scenes are not supported/],
  "a setting an instance does not have": [13, host([{ id: "zero", scene: "alds-can-spin", loop: true }]), /"zero"[\s\S]*"loop"/],
  "artwork that is not there": [14, host([{ id: "zero", scene: "alds-can-spin", parameters: { labelArt: "uploads/not-there.png" } }]), /uploads\/not-there\.png: missing\. Used by scene "zero" as its labelArt/],
  "artwork outside the public folder": [14, host([{ id: "zero", scene: "alds-can-spin", parameters: { labelArt: "../../secrets.png" } }]), /labelArt/],
  "text that is not JSON": [13, "{ not json", /not a valid project JSON/i],
};
for (const [what, [point, value, says]] of Object.entries(REFUSED)) {
  await check(point, `Import refuses ${what} and changes nothing`, async () => {
    const s = await session();
    await importFile(s, proofPath("c")); // the project that must survive
    const history = await pastLength(s);
    const before = await saved(s);
    const said = await importJson(s, `${what.replace(/\W+/g, "-")}.json`, value);
    expect(said.length === 1 && said[0].type === "alert", `expected one message, got ${said.length}`);
    expect(says.test(said[0].message), `the message does not explain it: ${said[0].message.slice(0, 300)}`);
    expect(/Nothing was changed|not a valid project/i.test(said[0].message), "the message does not say that nothing was changed");
    expect(same(await blockFrames(s), PROOFS.c.blocks), "the project on the timeline changed");
    expect((await saved(s)) === before, "the saved project changed");
    if (history !== null) expect((await pastLength(s)) === history, "the undo history changed");
    expect((await layers(s)).length > 0 || (await timecode(s)).total === 270, "the editor went blank");
    await s.context.close();
    return said[0].message.split("\n").slice(1, 2).join(" ").slice(0, 150) || said[0].message.slice(0, 150);
  });
}

await check(13, "a saved project whose scene is gone: the editor starts, says why, and keeps the saved text", async () => {
  const raw = JSON.stringify(host([{ id: "hero", scene: "retired-scene", sceneVersion: 3, parameters: { tone: "#FF0000" } }], { name: "Spring launch" }));
  const s = await session({ storage: { [STORE_KEY]: raw } });
  const notice = s.page.locator("[data-start-notice]");
  await notice.waitFor({ timeout: 5000 });
  const text = await notice.innerText();
  expect(/could not be opened/.test(text) && /no scene "retired-scene"/.test(text), `the notice does not explain it: ${text.slice(0, 200)}`);
  expect((await s.page.$$(".tl-row")).length > 0 && (await layers(s)).length >= 0, "the editor is blank");
  const kept = await s.page.evaluate((k) => [localStorage.getItem(k), localStorage.getItem(`${k}-unreadable`)], STORE_KEY);
  expect(kept[0] === raw, "the saved project was overwritten at start");
  expect(kept[1] === raw, "no second copy of the saved text was kept");
  await shot(s, "13-start-notice");
  const [download] = await Promise.all([s.page.waitForEvent("download"), s.page.click("[data-start-notice] .btn.primary")]);
  const file = path.join(OUT, "downloads", "saved-project-not-opened.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await download.saveAs(file);
  expect(fs.readFileSync(file, "utf8") === raw, "the downloaded text is not the saved text");
  // working on in the demo project saves the demo; the copy stays
  await s.page.fill(".project-name", "Something new");
  const after = await s.page.evaluate(async (k) => { await new Promise((r) => setTimeout(r, 1100)); return [JSON.parse(localStorage.getItem(k)).name, localStorage.getItem(`${k}-unreadable`)]; }, STORE_KEY);
  expect(after[0] === "Something new" && after[1] === raw, "the kept copy did not survive the next save");
  await s.context.close();
  return "notice shown with the reason; saved text intact, kept as a second copy and downloadable";
});

// ———————————————————————————————— 15. sound that has to be made again ————————————————————————————————
await check(15, "a project waiting for new sound is shown as a picture, says how to render it, and cannot be exported as a film", async () => {
  const s = await session();
  const said = await importFile(s, proofPath("d2"));
  expect(said.length === 0, `Import said: ${said[0]?.message.slice(0, 120)}`);
  const tag = await s.page.locator("[data-scene-picture-only]").innerText();
  expect(/Picture only/.test(tag) && /"zero"/.test(tag), `the preview is not labelled: ${tag}`);
  const warning = await s.page.locator('[data-scene-warning="regenerate"]').first().innerText();
  expect(/sound has to be made again/.test(warning), `no warning line: ${warning}`);
  await s.page.click("[data-scene-instance='zero']");
  const panel = await s.page.locator("[data-scene-inspector]").innerText();
  expect(/node alds\/scripts\/render-project\.mjs/.test(panel), "the inspector does not give the command that renders it");
  expect(/Not made yet/.test(panel), "the inspector does not say the sound is not made");
  expect(!/approved by a listener\.$/m.test(panel) || /None of these sounds is marked as approved/.test(panel), "the panel suggests the sound was approved");
  await seek(s, 53);
  await s.page.locator("[data-scene-warning='regenerate']").last().scrollIntoViewIfNeeded();
  await shot(s, "15-sound-to-be-made");
  expect(same(JSON.parse(await saved(s)), proofJson("d2")), "the request for new sound is not in the saved project as written");
  if (STATIC) {
    await s.context.close();
    return "labelled picture, warning and command shown; export refusal not checked (the export API is part of the development server)";
  }
  const n = s.dialogs.length;
  await s.page.click(".topbar .btn.primary:has-text('Export video')");
  await s.page.waitForTimeout(6000); // the server reads the card registry before it answers
  expect(s.dialogs.length === n + 1, "the export of a film did not answer with a message");
  const refusal = s.dialogs[n].message;
  expect(/"sound": "regenerate"/.test(refusal) && /node alds\/scripts\/render-project\.mjs/.test(refusal) && /Nothing was rendered/.test(refusal), `the refusal does not explain it: ${refusal.slice(0, 240)}`);
  expect((await s.page.locator(".topbar .btn.primary").innerText()) === "Export video", "an export is running");
  await s.context.close();
  return "labelled picture, warning, command in the inspector; MP4 export refused with the command, nothing started";
});

await check("sound", "sound status of a retimed scene: warning line, block badge and the five statements (proof D)", async () => {
  const s = await session();
  await importFile(s, proofPath("d"));
  const line = await s.page.locator('[data-scene-warning="approximate"]').first().innerText();
  expect(/6 sound effects use approximate timing\. Regenerate audio for the updated animation\./.test(line), `warning line: ${line}`);
  await s.page.click("[data-scene-warning='approximate'] .mini");
  await s.page.locator("[data-scene-details] summary").click(); // Phase 3B.1B: the scene's moments are folded away until asked for
  const panel = await s.page.locator("[data-scene-inspector]").innerText();
  for (const [what, says] of Object.entries({
    "audio source": /The sound files that come with the scene/,
    "clip placement": /5 of 7 sound clips start on another frame[\s\S]*2 start where they always do/,
    "the impact's move": /frame 59 → 53 \(−6\)/,
    "internal timing": /1 of 7 match the timing their file was made for[\s\S]*6 approximate/,
    "mix processing": /one gain and one limiter set for the original timing[\s\S]*including one whose timing matches/,
    "listening approval": /None of these sounds is marked as approved by a listener/,
    "the impact event": /frame 53 of the scene/,
  }))
    expect(says.test(panel), `the panel does not state ${what}`);
  await seek(s, 53);
  await shot(s, "09-timing-and-warning-retimed");
  await s.page.locator("[data-scene-sound]").scrollIntoViewIfNeeded();
  await shot(s, "09-sound-status-retimed");
  // the same scene at its own timing says nothing
  const plain = await session();
  await importFile(plain, proofPath("a"));
  expect((await plain.page.$$("[data-scene-warning]")).length === 0, "a scene at its own timing shows a sound warning");
  await plain.page.click("[data-scene-instance='zero']");
  await shot(plain, "09-sound-status-default");
  const calm = await plain.page.locator("[data-scene-inspector]").innerText();
  expect(/7 sound clips, each on the frame it has at the scene's default timing/.test(calm) && /7 of 7 match/.test(calm) && /None of these sounds is marked as approved/.test(calm), "the default instance's panel is wrong");
  await plain.context.close();
  await s.context.close();
  return "5 clips moved (impact 59 → 53), 2 on frame 0, 6 approximate, 1 matching, mix may differ, none approved";
});

// ———————————————————————————————— locked scene content ————————————————————————————————
// Phase 3B.1B: a scene block can now be moved and removed as a whole (scripts/verify-scene-editing-browser.mjs
// checks that). What stays locked is what this check is about: the layers inside a scene are not clips, so a
// block is not trimmed or split, and the picture of a scene is not moved or edited on the canvas.
// Phase 3B.1C: Duplicate and Ctrl+D now copy a scene as a whole (scripts/verify-scene-library-browser.mjs checks
// the copy). What this check holds on to: the copy is one more reference to the scene, and no layer of the scene
// becomes a clip of the project.
await check("lock", "the inside of a scene is locked: no trim or Split, Duplicate copies the scene as a whole, and the canvas changes nothing (mixed project)", async () => {
  const s = await session();
  await importFile(s, proofPath("mixed"));
  const source = proofJson("mixed");
  const history = await pastLength(s);
  const undo = await undoEnabled(s);
  const block = s.page.locator("[data-scene-instance='puck']");
  await block.click();
  expect((await s.page.locator("[data-scene-inspector]").count()) === 1, "a click on the block did not show the scene in the inspector");
  expect(await s.page.$eval(".tl-toolbar .btn:has-text('Split')", (b) => b.disabled), "Split is enabled with a scene selected");
  expect(await s.page.$eval(".tl-toolbar .btn:has-text('Duplicate')", (b) => !b.disabled), "Duplicate is not offered with a scene selected");
  /** After a Duplicate: one more reference to the same scene with its own id, the project's own clips as they were; Undo takes it away. */
  const copiedAsAWhole = async (how) => {
    await s.page.waitForTimeout(300);
    const now = JSON.parse(await saved(s));
    const ids = (now.scenes ?? []).map((i) => i.id);
    expect(ids.length === source.scenes.length + 1 && new Set(ids).size === ids.length && now.scenes.every((i) => i.scene === source.scenes[0].scene), `${how}: not one more reference to the scene with its own id: ${JSON.stringify(now.scenes)}`);
    expect(same(now.tracks, source.tracks), `${how}: the project's own tracks changed, so a layer of the scene became a clip`);
    await s.page.keyboard.press("Control+z");
    await s.page.waitForTimeout(300);
    expect(same(JSON.parse(await saved(s)), source), `${how}: Undo did not take the copy away`);
  };
  await s.page.keyboard.press("s");
  await s.page.waitForTimeout(200);
  expect(same(JSON.parse(await saved(s)), source), "S split a scene");
  await s.page.keyboard.press("Control+d");
  await copiedAsAWhole("Ctrl+D with the block selected");
  await block.scrollIntoViewIfNeeded();
  const box = await block.boundingBox();
  // its right edge, where a clip has a trim handle: the block keeps its length (the drag moves it, and Undo puts it back)
  await s.page.mouse.move(box.x + box.width - 3, box.y + box.height / 2);
  await s.page.mouse.down();
  await s.page.mouse.move(box.x + box.width - 90, box.y + box.height / 2, { steps: 5 });
  await s.page.mouse.up();
  await s.page.waitForTimeout(200);
  expect((await blockFrames(s))[0][2] === 240, `dragging the block's right edge changed its length: ${JSON.stringify(await blockFrames(s))}`);
  // only a move is undone here: Undo is already lit after an Import, and pressing it then would take the project away
  if (!same(await blockFrames(s), PROOFS.mixed.blocks)) await s.page.keyboard.press("Control+z");
  await s.page.waitForTimeout(200);
  // the canvas: point at the scene's picture, click it, drag it
  await seek(s, 150);
  const stage = await s.page.locator("[data-wb-root]").boundingBox();
  const cx = stage.x + stage.width / 2;
  const cy = stage.y + stage.height / 2;
  await s.page.mouse.click(cx, cy);
  await s.page.waitForTimeout(200);
  expect((await s.page.locator("[data-scene-inspector]").count()) === 1, "a click on the scene's picture did not select the scene");
  await s.page.mouse.move(cx, cy);
  await s.page.mouse.down();
  await s.page.mouse.move(cx + 80, cy + 120, { steps: 6 });
  await s.page.mouse.up();
  await s.page.mouse.dblclick(cx, cy);
  await s.page.keyboard.press("s");
  await s.page.waitForTimeout(200);
  expect(same(JSON.parse(await saved(s)), source), "after a double click on the scene's picture, S changed the project");
  await s.page.keyboard.press("Control+d");
  await copiedAsAWhole("Ctrl+D after a double click on the scene's picture");
  expect(same(await blockFrames(s), PROOFS.mixed.blocks), `the block moved or changed: ${JSON.stringify(await blockFrames(s))}`);
  expect(same(JSON.parse(await saved(s)), source), "the saved project changed");
  expect((await undoEnabled(s)) === undo, "an undo step appeared for an action that did nothing");
  if (history !== null) expect((await pastLength(s)) === history, `the undo history grew from ${history} to ${await pastLength(s)}`);
  expect(await s.page.$eval(".topbar select.btn", (e) => e.disabled), "the frame can be changed in a project with scenes");
  await shot(s, "08-locked-scene-mixed");
  // the project's own clip, in the same project, is edited as always
  const own = s.page.locator(".clip:not(.scene-block)").first();
  const ob = await own.boundingBox();
  await s.page.mouse.move(ob.x + ob.width / 2, ob.y + ob.height / 2);
  await s.page.mouse.down();
  await s.page.mouse.move(ob.x + ob.width / 2 + 60, ob.y + ob.height / 2, { steps: 6 });
  await s.page.mouse.up();
  const moved = JSON.parse(await saved(s));
  expect(moved.tracks[0].clips[0].start > source.tracks[0].clips[0].start, "the project's own clip could not be moved");
  expect(same(moved.scenes, source.scenes), "moving the project's own clip changed the scene reference");
  await s.page.keyboard.press("Control+z");
  expect(same(JSON.parse(await saved(s)), source), "Undo did not restore the project's own clip");
  await s.context.close();
  return "the block keeps its length, its picture cannot be moved or edited on the canvas, no Split or Duplicate; the project's own clip moved and was restored by Undo";
});

// ———————————————————————————————— 17. ordinary projects, as before ————————————————————————————————
await check(17, "an ordinary project opens and is edited as before (alds-zero-can-spin.json)", async () => {
  const s = await session();
  const said = await importFile(s, LEGACY);
  expect(said.length === 0, `Import said: ${said[0]?.message.slice(0, 120)}`);
  const source = JSON.parse(fs.readFileSync(LEGACY, "utf8"));
  expect((await blocks(s)).length === 0, "an ordinary project shows a scene block");
  expect((await s.page.$$(".scene-row")).length === 0, "an ordinary project has a scene row");
  const clips = await s.page.$$(".clip");
  expect(clips.length === source.tracks.reduce((n, t) => n + t.clips.length, 0), `${clips.length} clips on the timeline`);
  expect(same(JSON.parse(await saved(s)), source), "the saved project is not the file");
  expect(!(await s.page.$eval(".topbar select.btn", (e) => e.disabled)), "the frame selector is disabled for an ordinary project");
  // select, move, split, duplicate, delete, undo
  const first = s.page.locator(".clip").first();
  const b = await first.boundingBox();
  await first.click({ position: { x: b.width / 2, y: b.height / 2 } });
  expect((await s.page.locator(".inspector .panel-title").innerText()).length > 0 && (await s.page.locator("[data-scene-inspector]").count()) === 0, "the clip's inspector did not open");
  await seek(s, 40);
  await s.page.keyboard.press("s");
  await s.page.waitForTimeout(200);
  const afterSplit = await s.page.$$(".clip");
  expect(afterSplit.length === clips.length + 1, "Split did not split the selected clip");
  await s.page.keyboard.press("Control+z");
  await s.page.waitForTimeout(200);
  expect((await s.page.$$(".clip")).length === clips.length, "Undo did not undo the split");
  await first.click({ position: { x: b.width / 2, y: b.height / 2 } });
  await s.page.keyboard.press("Control+d");
  await s.page.waitForTimeout(200);
  expect((await s.page.$$(".clip")).length === clips.length + 1, "Duplicate did not work");
  await s.page.keyboard.press("Delete");
  await s.page.waitForTimeout(200);
  expect((await s.page.$$(".clip")).length === clips.length, "Delete did not remove the duplicate");
  await seek(s, 70);
  expect((await layers(s)).length > 0 && (await pictureOf(s)).luma > 4, "the preview of the ordinary project is empty");
  await shot(s, "17-ordinary-project");
  await s.context.close();
  return `${clips.length} clips; select, split, undo, duplicate and delete work; no scene row; frame selector enabled`;
});

await check(17, "the demo project the editor starts with has no scene row and plays", async () => {
  const s = await session();
  expect((await s.page.$$(".scene-row")).length === 0, "the demo project has a scene row");
  expect((await s.page.$$(".clip")).length > 0, "the demo project has no clips");
  await s.page.click(".transport button:has-text('▶')");
  await s.page.waitForTimeout(1000);
  expect((await timecode(s)).now > 5, "the demo project does not play");
  await s.context.close();
});

// ———————————————————————————————— 16. exports through the Export button ————————————————————————————————
const exported = [];
if (STATIC) skip(16, "export through the Export button", "the export API is part of the development server; a production build has none");
else if (!EXPORTS.length) skip(16, "export through the Export button", "not requested (--exports=a,b,c,d,e)");
else
  for (const entry of EXPORTS) {
    const [key, format = "mp4"] = entry.split(":"); // e.g. a · c · d2:still
    await check(16, `Export (${format}) of ${PROOFS[key].file} through the Export button`, async () => {
      const s = await session();
      await importFile(s, proofPath(key));
      if (format !== "mp4") await s.page.selectOption('.topbar select:has(option[value="still"])', format);
      await seek(s, PROOFS[key].impact[0] ?? 150); // a still is of this frame; a film is the same wherever the playhead stands
      const started = Date.now();
      await s.page.click(".topbar .btn.primary:has-text('Export video')");
      // "Exporting n%": a picture of it when it can be caught (a single frame may be done before it shows)
      const running = await s.page.locator(".topbar .btn.primary[disabled]").waitFor({ timeout: 30_000 }).then(() => true, () => false);
      if (running) await shot(s, `16-export-running-${key}${format === "mp4" ? "" : `-${format}`}`);
      const link = s.page.locator('.topbar a.btn[href^="/api/export/"]');
      // wait for the finished file; a message from the editor or a failed render ends the wait at once
      const asked = s.dialogs.length;
      for (;;) {
        if (await link.count()) break;
        if (s.dialogs.length > asked) throw new Error(`the export answered with a message: ${s.dialogs[asked].message.slice(0, 300)}`);
        const failed = s.page.locator(".topbar .btn.danger");
        if (await failed.count()) throw new Error(`the render failed: ${await failed.getAttribute("title").catch(() => "")}`);
        expect(Date.now() - started < 30 * 60_000, "no file after 30 minutes");
        await s.page.waitForTimeout(250);
      }
      const seconds = (Date.now() - started) / 1000;
      const title = await link.getAttribute("title");
      const file = path.join(repo, title);
      expect(fs.existsSync(file), `the export is not at ${title}`);
      const noteAt = s.page.locator("[data-export-scenes]");
      const note = (await noteAt.count()) ? await noteAt.innerText() : "";
      if (note) {
        // what the server said about the scenes' sound must be readable where it is shown, not squeezed away
        const shown = await noteAt.evaluate((e) => ({ w: e.getBoundingClientRect().width, cut: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 }));
        expect(shown.w >= 200 && !shown.cut, `the note about the scenes' sound is not readable in the editor (${Math.round(shown.w)} px wide${shown.cut ? ", cut off" : ""}): "${note.slice(0, 60)}…"`);
      }
      await shot(s, `16-export-done-${key}${format === "mp4" ? "" : `-${format}`}`);
      exported.push({ key, format, file, started: new Date(started).toISOString(), seconds, note, bytes: fs.statSync(file).size });
      if (key === "d2") expect(/Picture only/.test(note), `an export of a project without its sound is not labelled: "${note}"`);
      await s.context.close();
      return `${title} · ${(fs.statSync(file).size / 1e6).toFixed(2)} MB · ${seconds.toFixed(0)} s${note ? ` · note: ${note.slice(0, 90)}…` : ""}`;
    });
  }

// ———————————————————————————————— 18. the console ————————————————————————————————
await check(18, "no error in the browser console and no uncaught exception during all of the above", async () => {
  expect(consoleErrors.length === 0, `${consoleErrors.length} error(s): ${[...new Set(consoleErrors)].slice(0, 5).join(" || ")}`);
  return expectedRefusals.length ? `not counted: ${expectedRefusals.length} logged answer(s) "400" from /api/export, which is the refusal check 15 asks for` : "";
});

await browser.close();
const summary = { url: URL_BASE, mode: STATIC ? "production build (vite preview)" : "development server", when: new Date().toISOString(), results, exported, consoleErrors: [...new Set(consoleErrors)] };
fs.writeFileSync(path.join(OUT, "browser-verification.json"), JSON.stringify(summary, null, 2));
const count = (status) => results.filter((r) => r.status === status).length;
console.log(`\n${count("pass")} passed, ${count("fail")} failed, ${count("skip")} skipped · ${path.join(OUT, "browser-verification.json")}`);
process.exit(count("fail") ? 1 : 0);
