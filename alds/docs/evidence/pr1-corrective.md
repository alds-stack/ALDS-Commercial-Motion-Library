# PR #1 corrective work: verification evidence

**Linux container only.** Everything below ran in one Linux cloud container. Nothing here shows Windows or macOS
behaviour; those need the acceptance runs described in the PR.

| | |
|---|---|
| OS | Linux 6.18.44-fc-v1098, x64 |
| CPU | Intel Xeon @ 2.10 GHz × 4 |
| Graphics | Headless Chromium 158 (`chrome-headless-shell`), WebGL through ANGLE on SwiftShader (software) |
| Node | v22.23.5 |
| Remotion | 4.0.484 (unchanged) |
| ffmpeg | installed (used for probes) |
| Dependencies | installed with `npm ci` from the existing lockfiles; none added or upgraded |

Starting point: `fe2adef` (the PR head before this work).

## Regression tests: before and after

Each test was written first and seen to fail on the code before the fix, then pass after it. "Mutation" means the
code already worked, so the test was shown to fail by temporarily breaking that code.

| Fix | Test (file) | Before | After |
|---|---|---|---|
| R7 per-render `public/` copy | `R7: prepared render folders are separate…`, `R7: a terminal render-commercials run does not delete the folder of a running Workbench export` (test-platform) | 13/15, both failed | 15/15 |
| R6 export endpoint | `R6a` status on success, `R6b` download stream error, `R6c` alpha probe failure and timeouts (test-platform) | 15/18, all three failed | 18/18 |
| R5 local path check | `R5: local image paths accept public/-relative files only…` (test-alds) | 4/5: 13 paths that must be refused were accepted (leading `/`, `//host`, backslashes, `C:`, `public/`, `@fs/`, `..`, control characters…) | 5/5 |
| R10 no editor placeholders in exports | `R10: an empty or non-local image stops a render with a message naming the field` | 6/7: `cancelRender` not called | 7/7 |
| R4 mask hold | `R4: a masked image requests a frame hold…`, `R4: the mask hold is released only after the image decodes…` | 7/9, both failed | 9/9 |
| R4 effect wiring (review finding) | `R4: AssetImg's effect releases the mask hold once the mask image decodes` | Mutation (effect disabled): failed, "requested: []" | pass |
| R1 upstream cards as before | `R1: an upstream card is drawn as before (no fit wrapper) unless a fit mode is picked` | 9/10 | 10/10 |
| R2 demo links ask first | `R2: ?alds= with an edited project changes and saves nothing…`, `…confirming… one Undo away`, `…cancelling keeps the project…` | 11/14, all three failed | 14/14 |
| R2 brand-only project (review finding) | `R2: a project with brand settings but no clips also asks…` | failed: the demo was saved at once | pass |
| R3 vertical safe zone | `R3: no preset text box uses the left margin on its right side`, `R3: text insets keep the right edge inside the safe margin…` | 14/16: 5 text boxes used `right: safe.left` | 16/16 |
| R3 name sizing (found in the format comparison below) | `R3: auto-sized names fit the centred safe box in portrait…` | failed: Spotlight name sized for 849 px in a 799 px box; End Card wordmark 907 px (mutation) | pass |
| R8/D8 render-verified record | `R8/D8: every render-verified entry records the machine it was checked on` | 16/17 | 17/17 |
| Export error line (found in a real export) | `R6a: a failed export promotes the error message, not a source line from Remotion's code frame` (test-platform) | failed: a code-frame line was promoted | pass |
| Stop message visible (found in a real export) | `R10/R4: a failed export's ALDS stop message is shown as text` | failed: no such function | pass |
| Locked render folder (review finding) | `R7: a render folder that cannot be removed yet does not fail the render` (test-platform) | failed: EBUSY thrown | pass |

## Real checks (not mocks)

| Check | Result |
|---|---|
| R1 parity: upstream `text-basic` + `bg-paper-glow` through `Main` at 1080×1920, 1080×1350, 1080×1080, frames 0/20/60, compared with `main` (`1266a3e`) | PR head before the fix: 9/9 frames differ. After: 9/9 pixel-identical |
| R10: still with `product: ""` through the CLI | Exit 1: `ALDS: image field "product" is empty (Add a product image)…`. Default props render normally |
| R10 through the Workbench export endpoint (empty product; remote URL product) | Job status `error`; the reported line names the field and says what to do |
| R4: Behind-Subject in mask mode, 60 frames at concurrency 1 and 4 | 0/60 frames differ, before and after the fix. **The race was not reproduced here**, so this shows the hold does no harm, not that a race was fixed |
| R4: missing mask file through the Workbench export endpoint | Before the follow-up fix the reported line was Remotion source code. After: `ALDS: mask image "uploads/does-not-exist.png" could not be loaded…` |
| R7: Workbench MP4 export plus `render-commercials.mjs power-puck --scale=0.5` started while the export was rendering | Both finished; both MP4s decode with ffmpeg without errors; `.render-tmp/` empty afterwards |
| UI (Playwright, dev server): `?alds=tote` in an empty browser | Opens directly, no prompt, parameter removed |
| UI: `?alds=power-puck` over the saved tote project, Cancel | Prompt shown; tote kept; parameter removed |
| UI: same link, OK, then Ctrl+Z | Demo replaced the project; Undo restored the tote project exactly |
| UI: project saved before PR #1 with an upstream 16:9 card in 9:16 | Inspector *Fit in frame* shows *Original (as before)* first, then Fit inside / Fill / Stretch |
| UI: export with an empty product image | Banner under the top bar: `image field "product" is empty (Add a product image). Choose or upload an image in the Inspector, then export again.` Top bar layout unchanged |
| UI export of the tote demo | H.264, 1080×1920, 30 fps, 612 frames, `yuvj420p` |
| `render-commercials.mjs` (final code) | tote, power-puck: 612 frames; studio-service: 624 frames; all H.264 1080×1920 30 fps, decode cleanly. Compared with the earlier sheet, the Crane headline "Small. Seriously strong." now wraps to two lines inside the safe zone (it used to run under the action rail), and the End Card wordmarks are slightly smaller |
| 11 presets, `verify-presets.mjs` (final code) | 11/11 render-verified, environment recorded in `alds/catalog/verification.json` |
| Upstream demo smoke (`smoke-render-demos.py`, branch head) | First frame of all 150 demos rendered |

## Frame formats

All 11 presets × 9:16, 4:5, 1:1, 16:9 × 3 frames (132 stills), default content. Results and the 4:5 sheet are in
[`../FORMATS.md`](../FORMATS.md). Compared with the same 132 stills rendered at `fe2adef`, only Spotlight Reveal's
portrait frames differed: R3's narrower centred box made its name wrap. That is fixed (row "R3 name sizing").

| Comparison | Identical | Different |
|---|---|---|
| `fe2adef` vs after R3 (before the sizing fix) | 126 | 6: Spotlight Reveal 9:16 and 4:5 (name wrapped to two lines) |
| `fe2adef` vs final | 120 | 12: Spotlight Reveal and End Card, 9:16 and 4:5 only (name and wordmark sized for the centred safe box) |

No 1:1 or 16:9 frame changed.

## Suites

Same commands as CI (`template/node_modules` linked to the Workbench's, as the `workbench-build` job does).

| Suite | Baseline `fe2adef` | Final |
|---|---|---|
| Freesound (`python3 -m unittest`) | 12 OK | 12 OK |
| Root unit tests (`npm test`) | 23/23 | 23/23 |
| Workbench `tsc -b` | pass | pass |
| Workbench `vite build` | pass | pass |
| Template `tsc` against the Workbench toolchain | pass | pass |
| `test:themes` | 11/11 | 11/11 |
| `test:platform` | 13/13 | 20/20 |
| `test:legacy` | 6/6 | 6/6 |
| `test:alds` | 4/4 | 21/21 |
| Upstream demo smoke (150 first frames) | not run locally (CI only) | 150/150 |

## Not verified

- Windows and macOS: not run. The Windows preflight and acceptance steps are in the PR description.
- Imports into Premiere Pro, DaVinci Resolve, Final Cut Pro and CapCut.
- Hardware GPU rendering: all renders here used software WebGL.
- The R4 mask race itself (not reproducible here, see above).
- The archive commands in the README's "Move a project to another machine" section.
