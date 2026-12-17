# Phase 2C: three commercial motion presets, evidence

**Windows production PC only**, the same machine as Phase 2A/2B: Windows 11 Pro 10.0.26300 x64, AMD Ryzen 7 5700G
(8 cores / 16 threads), AMD Radeon integrated graphics (ANGLE / Direct3D 11), 15.4 GB RAM (about 2–4 GB free
during the runs, other applications open), Node v24.14.0, Remotion 4.0.484, ffmpeg 8.1.2. No dependency was added
or upgraded; no `package.json` or lockfile changed. Nothing ran in the cloud or on macOS.

Branch `claude/phase2-motion-references` in the worktree `C:\dev\ALDS-CML-phase2`, on top of the Phase 2A/2B
commit `1f2c1c7`. The production clone `C:\dev\ALDS-Commercial-Motion-Library` was not changed (its Workbench
port 5198 was not used; this worktree's dev server ran on 5297). Nothing was pushed, merged or deployed.

Approved scope: Dual-Layer Reveal, Screenshot Feature Tour, Label-Wrap Pack Shot. Not built (deferred): Shape-Morph
UI Story, Shader Brand Backdrop, 3D Logo Sting.

## 1. What was built

| Preset | Id | Default length | Formats listed | Renderer |
|---|---|---|---|---|
| Dual-Layer Reveal | `alds-reveal-dual-layer` | 5.0 s | 9:16 4:5 1:1 | DOM (Remotion) |
| Screenshot Feature Tour | `alds-callout-screenshot-tour` | 14.0 s | 9:16 4:5 16:9 1:1 | DOM (Remotion) |
| Label-Wrap Pack Shot | `alds-pack-label-wrap` | 5.0 s | 9:16 4:5 16:9 1:1 | WebGL (`@remotion/three`, already in the lockfile) |

All three are ordinary ALDS presets (`AldsCardDef` in `alds/src/presets/`, registered in `alds/src/index.ts`), so
the existing library, timeline, inspector, brand profiles, on-canvas editing, undo, project JSON and export
pipeline handle them with no new UI code. Every visual value is a pure function of the frame number and the
props. Colours default to brand tokens, fonts and radius come from the brand, and text stays inside the 9:16
social safe zone (top 12 %, bottom 22 %, right 13 %, left 6 %).

**Files**

- Presets: `alds/src/presets/dual-layer-reveal.tsx`, `screenshot-tour.tsx`, `label-wrap.tsx` (light wrapper, loads
  the scene lazily), `label-wrap-scene.tsx` (Three.js scene and DOM type), `label-wrap-guards.ts` (pure checks and
  messages). `alds/src/types.ts`: `webgl?: boolean` in the preset metadata.
- Original demo art (no third-party brands, art, fonts or prompts): `alds/public/demo/dual-layer/` (sneaker
  before/after, foam bottle), `alds/public/demo/screenshot-tour/` (fictional "Querra" dashboard, desktop and
  mobile), `alds/public/demo/label-wrap/` (fictional "Wavelet" can label, cold-brew tin label). Three example
  client profiles in `alds/config/clients/` (Foamwell, Querra, Wavelet) with marks in `alds/public/clients/`.
  The demo URL uses the reserved `.example` domain.
- Demos: three new entries at the end of `alds/src/commercials/index.ts`; the original three are byte-for-byte
  unchanged (a test pins their SHA-256).
- WebGL render policy: `workbench/scripts/render-slots.mjs` (new), used by `workbench/vite.config.ts` (Workbench
  export), `alds/scripts/verify-presets.mjs` and `alds/scripts/render-commercials.mjs`.
  `render-commercials.mjs` now reads the commercial list from `commercials/index.ts` instead of a hard-coded list.
- Verification: `alds/scripts/verify-pilot-exports.mjs` (new); tests added to `workbench/scripts/test-alds.mjs`
  and `test-platform.mjs`.
- Docs: `alds/README.md`, `alds/docs/FORMATS.md`, root `README.md` note, this file and `phase2c/`.

**Upstream preserved.** No upstream recipe, Remotion demo, gallery file or Motion Workbench feature was changed;
the gallery sync shows no drift. The Workbench export change is limited to ALDS-marked render-slot code in the export handler.

## 2. Editable controls

Every control is an inspector field (grouped as below), validated and clamped to its range; text fields accept
`*accent*` markup where noted. Defaults are the values the demo-free preset opens with.

### Dual-Layer Reveal

- **Content**: kicker, headline (`*accent*`, line breaks), supporting line (max 2 lines), label on layer A
  (`BEFORE`), label on layer B (`AFTER`).
- **Layer A (base)** and **Layer B (top)**, each: image (required), fit (fill frame / fit inside), focus X and Y
  (0–100 %), scale (0.3–3), tint colour, tint amount (0–0.9), depth motion (0–1; A recedes, B arrives).
- **Reveal**: style (wipe / iris / split / lift), direction (right-to-left, left-to-right, bottom-to-top,
  top-to-bottom, two diagonals), edge tilt (±30°), start (16 % of the clip) and length (36 %), easing, *wipe stops
  at* (50 % = before/after split; 100 = full reveal), sweep past then settle, edge softness (0–300 px), iris
  centre X/Y, camera push-in (0–0.3), lift background blur (0–30), lift shadow (0–1).
- **Divider & labels**: divider on/off, colour, width (1–16), handle on/off and position, labels on/off, layer B
  label colour.
- **Text**: depth (in front / between the layers), position (bottom / top / centre), alignment, size (0.6–1.5),
  vertical nudge (±20, kept inside the safe zone), scrim (0–1), text, accent and kicker colours.
- **Style**: backdrop colour. **Animation**: start delay, entrance length, easing, stagger, exit style and length.

### Screenshot Feature Tour

- **Content**: kicker, headline (`*accent*`), closing line (empty = headline).
- **Screenshot**: image (required; its pixel size is read so any shape works), shape (auto from the image, or
  16:10 / 16:9 / 3:2 / 4:3 / 1:1 / 4:5 / 9:16 / 9:19.5 crop), frame (browser / app / card / phone / none), frame
  colour (dark / light), address or window title, overview size (0.6–1.15).
- **Stop 1–4**, each: title (empty = stop skipped), description, focus box left / top / width / height (% of the
  screenshot), cursor click on/off, click point X/Y.
- **Camera**: zoom strength (0–1), max zoom (1–4), slow push while holding (0–0.1), pull back to the overview at
  the end.
- **Highlight**: dim outside focus (0–0.9), blur outside focus (0–16), outline glow, outline / cursor / accent
  colour.
- **Callout**: position (auto / start / end), step counter, text size (0.8–1.3), title colour.
- **Style**: draw background (off = transparent), background colour. **Animation**: overview time before the tour
  (0.2–5 s), camera move length (0.3–2.5 s), camera easing, screenshot entrance (tilt / rise / zoom), exit style and
  length. The clip length is shared between the stops.

### Label-Wrap Pack Shot

- **Media**: label artwork (required; wrap-around image, about 2.05 : 1 for the 330 ml can), label fit (auto /
  stretch / contain).
- **Packaging**: shape (standard can / slim can / tin / tub), diameter and height (0.8–1.25 × the shape's preset),
  label coverage of the body (50–100 %), body colour, lid / rim colour, finish (satin metal / gloss / matte).
- **Scene**: draw background (off = transparent export), background colour, background glow colour and strength,
  contact shadow, key light strength (0.3–2) and side, rim light colour and strength (0–2).
- **Motion**: spin turns before it lands (−1.5…1.5), resting angle (−180…180°, 0 = label front), spin length
  (0.5–6 s), spin easing, idle turn after landing, entrance (rise / fade / scale / none), float (0–1), tilt (±15°).
- **Camera**: product size in frame (0.6–1.25), vertical position, dolly-in (0–0.3), camera angle (eye / above /
  high / low). Added after Phase 2C: zoom move (none / zoom in, then out / zoom out, then in), zoom amount
  (1–2.5×), turning point (10–90 % of the clip) and hold (0–3 s).
- **Text**: show text, position (bottom / top in portrait and square; beside the pack in 16:9), kicker, product
  name, detail / price line (each clamped to two lines with per-font width fitting), name and kicker colours.
- **Animation**: start delay, entrance length, easing, exit style and length.

**Validation** (all three): every prop is coerced and clamped; empty optional items are skipped; a missing, empty
or remote required image stops the export with a message naming the field (the editor shows an edit slot instead).
Label-Wrap additionally stops with a plain message if WebGL cannot start, the label cannot be loaded or decoded,
the WebGL context is lost, or the package is missing from a rendered frame (a pixel check at the projected body
centre), so it cannot write blank frames.

## 3. Screenshots

Workbench at 1440×1000 with each pilot's clip selected in its demo (inspector on the right; the library shows
"14 ALDS presets · 14 render-verified"):

- [phase2c/inspector-dual-layer.png](phase2c/inspector-dual-layer.png): Foamwell demo, before/after wipe holding at the split
- [phase2c/inspector-screenshot-tour.png](phase2c/inspector-screenshot-tour.png): Querra demo, stop 2 of 3
- [phase2c/inspector-label-wrap.png](phase2c/inspector-label-wrap.png): Wavelet demo, pack shot after landing
- [phase2c/workbench-commercials-tab.png](phase2c/workbench-commercials-tab.png): ALDS → Commercials

Contact sheets (three frames each) for every pilot and frame size are in [phase2c/](phase2c/), see §5.

## 4. Demo commercials

Three new 9:16 demos, original fictional brands, no music. The original three (tote, power-puck, studio-service)
are unchanged and re-rendered (612 / 612 / 624 frames).

| Demo | Length | Frames | Shots | Full-size render on this PC |
|---|---|---|---|---|
| `sneaker-foam` (Foamwell) | 16.0 s | 480 | Dual-Layer before/after wipe 5.2 s → Dual-Layer lift 3.8 s → Offer + CTA 3.6 s → End card 3.4 s | 36 s wall |
| `querra-analytics` (Querra) | 17.6 s | 528 | Kinetic Headline 2.4 s → Screenshot Feature Tour 11.8 s → End card 3.4 s | 34 s wall |
| `wavelet-sparkling` (Wavelet) | 14.6 s | 438 | Kinetic Headline 2.2 s → Label-Wrap spin 5.4 s → Label-Wrap high angle 3.6 s → End card 3.4 s (mixed DOM + WebGL, one tab) | 48 s wall |

All three: H.264, 1080×1920, 30 fps, frame counts as listed (ffprobe). Contact sheets:
[sneaker-foam](phase2c/commercial-sneaker-foam.jpg), [querra-analytics](phase2c/commercial-querra-analytics.jpg),
[wavelet-sparkling](phase2c/commercial-wavelet-sparkling.jpg). The MP4s (5–8.5 MB each) are not committed; they are
in `alds/out/commercials/` (git-ignored) and are rebuilt with
`node alds/scripts/render-commercials.mjs sneaker-foam querra-analytics wavelet-sparkling`, or open
`http://localhost:5198/?alds=<id>` and **Export video**.

## 5. Format matrix

`node alds/scripts/verify-pilot-exports.mjs --workbench http://localhost:5297 --matrix --measure --concurrency-check`,
run 2026-12-03 16:06 UTC, **Result: PASS**. Every export went through the Workbench export API (`POST /api/export`,
the same path as the **Export video** button), default props, full size. Seconds = export time.

| Pilot | 9:16 MP4 | 4:5 MP4 | 1:1 MP4 | 16:9 MP4 | PNG still (each size) | PNG seq. alpha 9:16 | ProRes 4444 9:16 |
|---|---|---|---|---|---|---|---|
| Dual-Layer Reveal | PASS 18.7 s | PASS 15.1 s | PASS 15.1 s | **unsupported**: renders and passes the checks, but the demo art crops (19.6 s) | PASS 6–7.6 s | opaque by design (25.6 s) | opaque by design (30.2 s) |
| Screenshot Feature Tour | PASS 28.7 s | PASS 24.2 s | PASS 27.1 s | PASS 36.2 s | PASS 6–7.5 s | PASS 25.7 s, alpha 0–255 | PASS 33.3 s, alpha 0–255 |
| Label-Wrap Pack Shot | PASS 21.1 s | PASS 18.1 s | PASS 19.6 s | PASS 22.7 s | PASS 6.1–9 s | PASS 24.1 s, alpha 0–255 | PASS 24.1 s, alpha 0–255 |

Checks: MP4 is H.264 at the requested size, 30 fps, the expected frame count, three sampled frames not flat; the
still is a PNG at the size, not flat; alpha exports have the frame count (ProRes: profile 4444 with an alpha pixel
format), no black or empty frame mid-clip, and per pilot: Label-Wrap (background off) transparent corners with an
transparent corners in every drawn frame, with a fully opaque subject in 125 / 150 frames; Screenshot Tour (background
off) transparent overview frames in the first and last third (120 / 420); Dual-Layer full-frame layers, so 139 /
150 frames are fully opaque (the other 11 are the 0.4 s exit fade).

Sheets: `phase2c/<id>-9x16.jpg`, `-4x5`, `-1x1`, `-16x9`, and `-9x16-alpha-png.jpg` (alpha on grey). The full
run's own summary is [phase2c/pilot-exports-full-run.md](phase2c/pilot-exports-full-run.md); its paths point to
the git-ignored output folder.

**A fix found while collecting this evidence.** The full run listed two contact sheets that ffmpeg had not
written (`alds-reveal-dual-layer-9x16-alpha-png.jpg`, `measure-D-dual-layer-config.jpg`). Cause: Remotion writes a
fully opaque frame as an RGB PNG and the others as RGBA; ffmpeg rebuilt its filter graph at the switch, which
restarted the frame selection, so nothing was encoded, and the script did not check ffmpeg's exit status. The
render checks were not affected (they use a separate ffmpeg pass per frame). Fixed in the script (one filter graph
with per-frame conversion; a sheet that is not written is now a failure and is never listed), checked against
sequences that switch both ways, and re-run for those cases:
[phase2c/pilot-exports-recheck.md](phase2c/pilot-exports-recheck.md) (PASS, same frame-check counts). The
committed sheets come from the full run, plus those two from the re-run.

## 6. Regression

| Check | Result |
|---|---|
| `alds/scripts/verify-presets.mjs` (all 14, 1080×1920 H.264, CLI) | **14 / 14 render-verified** (Dual-Layer and Label-Wrap re-verified after the review fixes); `alds/catalog/verification.json` records this PC, ANGLE D3D11 |
| Original demos `tote`, `power-puck`, `studio-service` | Re-rendered: 612 / 612 / 624 frames, H.264 1080×1920; project definitions byte-identical (SHA-256 test) |
| New demos | 480 / 528 / 438 frames (§4) |
| Root `npm test` (vitest) | 23 / 23 |
| `workbench` `tsc -b`, `vite build` | pass, pass |
| `template` `tsc --noEmit` | pass |
| `test:themes` / `test:platform` / `test:legacy` / `test:alds` | 11 / 11, 34 / 34, 6 / 6, 42 / 42 |
| Gallery sync (`sync-from-cards.py`, `build-seo.py`) | no drift |
| `verify-references.mjs` | 58 references, 0 problems |

New tests cover: the 14-preset library and its ids; the pilots' metadata (formats, `webgl`), default text in a
server render; an empty required image stops the render and names the field; garbage props do not crash; the
Label-Wrap wrapper stays light and its guards behave (label problems, load errors, missing-body check); project
JSON round trip and store import with undo/redo; the new profiles' contrast; the text-nudge clamp; label text
layout; and for the render policy: slot acquire / release / stale pruning, the one-tab argument, the 409 answer,
the give-up paths and two checkouts sharing one registry.

Inspector editing, project JSON round trip, import and undo / redo of the pilots are covered by the store tests
above. In the Workbench the three demos were opened, their pilot clips selected and previewed (the screenshots);
editing by hand and uploading your own images are in the acceptance steps (§10). Uploads use the existing,
unchanged upload path.

## 7. Windows rendering performance

Full size (1080×1920, 30 fps) on this PC.

| Job | Frames | Tabs | Time |
|---|---|---|---|
| Dual-Layer Reveal, Workbench MP4 export | 150 | config (4) | 18.7 s |
| Screenshot Feature Tour, Workbench MP4 export | 420 | config (4) | 28.7 s |
| Label-Wrap Pack Shot, Workbench MP4 export | 150 | 1 | 21.1 s |
| Label-Wrap alpha PNG sequence, CLI (render only) | 150 | 1 | 13.8 s render, 92 ms / frame |
| Label-Wrap alpha PNG sequence, CLI (render only) | 150 | 2 | 8.2 s render, 55 ms / frame |
| `wavelet-sparkling` demo (mixed DOM + WebGL) | 438 | 1 | 48 s wall |
| `querra-analytics` demo | 528 | config (4) | 34 s wall |
| `sneaker-foam` demo | 480 | config (4) | 36 s wall |

A PNG still takes 6–9 s, almost all of it start-up (bundling, browser launch), so each export time above
includes about that much fixed overhead.

## 8. WebGL memory, repeatability and concurrency

Alpha PNG sequence, 9:16, 150 frames, CLI through the same entry as the Workbench export. Peak = summed working
set of the render's own process tree (CLI, browser, compositor).

| Run | Pilot | Tabs | Wall s | Render s | Peak MB | Min free system MB | Leftover processes |
|---|---|---|---|---|---|---|---|
| A | Label-Wrap | 1 | 20.8 | 13.8 | 1442 | 1754 | 0 |
| B | Label-Wrap | 1 | 21.0 | 14.3 | 1411 | 2115 | 0 |
| C | Label-Wrap | 2 | 14.9 | 8.2 | 1711 | 1808 | 0 |
| D | Dual-Layer (DOM, for comparison) | config (4) | 25.5 | 20.2 | 2096 | 1547 | 0 |

Two re-runs (16:30 and 16:38 UTC) peaked at 1382–1396 MB with one tab, 1690–1743 MB with two tabs and
2015–2093 MB for Dual-Layer, with timings within 4 s of the table. Other applications were open throughout; in the
last run free system memory dipped to 675 MB during D, a DOM render at its default four tabs.

- **Repeatability**: A vs B (one tab, twice) **bit-identical** (SHA-256 of every frame). C (two tabs) vs A also
  bit-identical in both runs. The Phase 2B probe had shown ≤ 1/255 differences on a few pixels between multi-tab
  runs; that is why the policy defaults to one tab, and why reproducibility is judged on one-tab renders only.
- **Default**: one tab for any project containing a WebGL preset; `ALDS_WEBGL_CONCURRENCY=2` allows two (measured
  above: about 270–310 MB more peak memory, render phase about 40 % shorter). Never more than two.
- **Concurrency, live test** (`--concurrency-check`):
  (a) a DOM `verify-presets` started during a Workbench WebGL export said it was waiting, waited 26.1 s and started
  3.6 s after the export finished: PASS. (b) A Workbench DOM export posted during a WebGL `verify-presets` render was
  refused with HTTP 409 in 5 ms and the plain message: PASS. (c) No slot file left: PASS.
- **Cleanup**: every render's private `public/` copy was removed; no leftover browser or compositor processes; the
  slot registry was empty after every run.
- **Unsupported environment**: if Chrome cannot create a WebGL context, the export stops with "Label-Wrap Pack Shot
  needs WebGL, and this browser could not start it…" (and the Workbench shows the same line instead of Chrome's raw
  error). No software-GL or browser security flag is set; Chrome's own software fallback is not relied on.

## 9. Remaining limitations

- **Dual-Layer Reveal**: 16:9 not supported with full-frame portrait art (crops). *Wipe stops at* applies to the
  wipe only. *Lift* is meant for a transparent cutout as layer B; with a full-frame image, B's moving frame edge shows
  during the lift. *Text depth: between* with text at the top can be covered by a tall layer B. Alpha
  exports are opaque (both layers fill the frame).
- **Screenshot Feature Tour**: focus boxes are set with % sliders, not drawn on the canvas. Raster screenshots
  soften above about 1.5× zoom. The phone frame's camera cutout covers the top centre. The demo screenshots are SVG
  and use system fonts for their small UI text.
- **Label-Wrap Pack Shot**: straight cylinders only (can, slim can, tin, tub); no bottles, tapers, imported models
  or image-to-3D. The wrap art fits the 330 ml can's proportions best; other shapes fit the label without stretching
  (*Auto*) or stretch it on request. Contact shadow, not a cast shadow. Small print on the demo labels uses system
  fonts.
- **Render policy**: coordinates Workbench exports and the ALDS scripts only; a raw Remotion CLI or Studio render is
  not tracked. Machine-wide per Windows user account (system temp folder). It takes effect in the production clone
  only once this branch is merged.
- Imports of the alpha exports into Premiere, Resolve, Final Cut and CapCut were not tested (as before).
- macOS not checked (the release is Windows-only).

## 10. Local manual acceptance (Windows, PowerShell)

In the worktree (the production clone is unchanged until a merge). Stop the production clone's dev server first if it
is running: both use port 5198.

```powershell
cd C:\dev\ALDS-CML-phase2\workbench
```

```powershell
npm run dev
```

1. Open `http://localhost:5198/?alds=sneaker-foam`, accept the replace prompt. Play: the wipe sweeps, holds at
   the half-way split with BEFORE / AFTER labels; then the bottle lifts. Select the first clip, change *Reveal* to
   *Iris*, then *Wipe stops at* to 100; the preview follows. Ctrl+Z undoes.
2. Open `?alds=querra-analytics`. Select the tour clip, **Upload…** a screenshot of your own (any size), set
   Stop 1's focus sliders onto a feature, clear Stop 3's title (the stop is skipped). Try *Frame: Phone* with a
   tall screenshot.
3. Open `?alds=wavelet-sparkling`. Select the first pack-shot clip, change *Packaging shape* to *Tin*, *Finish* to
   *Gloss*, upload a wrap-around label. For a transparent export, delete the other clips (headline, second pack
   shot, end card, transitions) so the pack shot is alone, untick *Draw background*, choose
   **PNG sequence · alpha**, **Export video**: the frames have a transparent background. Ctrl+Z brings the clips
   back.
4. While a WebGL export runs, start `node alds/scripts/verify-presets.mjs --no-write --only alds-bg-stage` from
   the repository root in a second PowerShell window: it prints that it is waiting for the Workbench export and
   starts only when that export has finished.
5. Switch the project to 4:5, 1:1 and 16:9 in the top bar and check each pilot's text stays inside the
   **Safe zones** guide (Dual-Layer at 16:9 is unsupported, see §5).
6. **Export JSON**, reload the page, **Import** it: all edits come back.

From the repository root, the full check (about 15 minutes, dev server running):

```powershell
node alds/scripts/verify-pilot-exports.mjs --workbench http://localhost:5198 --matrix --measure --concurrency-check
```

```powershell
node alds/scripts/verify-presets.mjs --no-write
```

```powershell
node alds/scripts/render-commercials.mjs sneaker-foam querra-analytics wavelet-sparkling
```

## 11. Branch and commit

Branch `claude/phase2-motion-references` (local only, no upstream), one new commit on top of `1f2c1c7`. Library
after this commit: **14 editable, render-verified presets** and **58 link-only references**.
