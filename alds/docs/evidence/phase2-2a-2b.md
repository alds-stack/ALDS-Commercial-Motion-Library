# Phase 2: external references (2A) and WebGL feasibility probe (2B), evidence

**Windows production PC only.** Everything below ran on the owner's Windows PC, which is the release's only
supported environment. Nothing here was run in the cloud or on macOS.

| | |
|---|---|
| OS | Windows 11 Pro 10.0.26300, x64 |
| CPU | AMD Ryzen 7 5700G with Radeon Graphics, 8 cores / 16 threads |
| Graphics | AMD Radeon(TM) Graphics (integrated), driver 31.0.21925.1001 |
| RAM | 15.4 GB |
| Node | v24.14.0 |
| Remotion | 4.0.484 (unchanged); `three` 0.185.1, `@react-three/fiber` 9.6.1, `@remotion/three` 4.0.484, all already in the Workbench lockfile |
| ffmpeg | 8.1.2 (gyan.dev full build) |
| Dependencies | installed from the existing lockfiles; no `package.json` or lockfile changed, nothing added or upgraded |

Branch `claude/phase2-motion-references`, cut from `main` at `ceec451` (the PR #1 merge), in a separate worktree
`C:\dev\ALDS-CML-phase2`. The production clone `C:\dev\ALDS-Commercial-Motion-Library` was not changed. The
worktree's Workbench ran on port 5297, so the production Workbench port (5198) was never used.

## Previous research

The earlier Phase 2 planning report and decision addendum could not be found: they are not in this
session's transcript, the artifacts, memory or the repository. The catalogue was rebuilt from the owner's
Phase 2 instruction (categories, pilot order, link-only rule) and from the source list's own metadata. The
research report was not rewritten.

## 2A: reference catalogue

| | |
|---|---|
| Entries | 58 of the list's 703 (one per distinct prompt), from 55 creators |
| Source | `yihui-dev/awesome-opus5-5-videos` `data/videos.json` pinned at `92aee2f` (MIT) |
| Stored per entry | creator handle and profile link, original post link, Skillry remake link (39 entries), source category and tech tags, date added, prompt availability (full 49, partial 9), ALDS-written title / note / techniques / uses, reconstruction status, pilot it informs, ALDS presets that already cover it, licence and stack flags |
| Not stored | prompt text, videos, posters, thumbnails, remake code, music, fonts, logos |
| UI | Workbench → ALDS → **References** (a fourth sub-tab next to Presets, Brand, Commercials) |
| Data / code | `alds/catalog/external-references.json`, `workbench/src/alds/references.ts`, `workbench/src/alds/ReferencesPanel.tsx` |

Reconstruction status: reference only 25, pilot candidate 12, covered 10, deferred 6, out of scope 5. Pilot
candidates by preset: Dual-Layer Reveal 1, Screenshot Feature Tour 7, Label-Wrap Pack Shot 1, Shape-Morph UI
Story (fallback) 3. Category counts and flag counts: `alds/docs/REFERENCES.md`.

Kept apart from presets:

- Each card carries a dashed **Reference** badge and a status badge, and has no thumbnail, preview, drag
  handle or timeline action. The banner says they are not presets. On the References tab the footer reads
  "References are links only…" instead of the presets' "Click to preview · drag onto the timeline".
- References are not cards: no `ref-` id is in `CARDS` or the preset catalogue. The Presets tab still shows
  "11 ALDS presets · 11 render-verified" (screenshot below). Both are checked by `test-alds.mjs`.

No external loading: with the browser's resource timing buffer cleared, opening the References tab and
scrolling through all 58 cards made **0 requests** to any host other than the Workbench itself. The panel
renders no `img`, `iframe` or `video` (checked in the source and in the rendered HTML by `test-alds.mjs`).
Every link has `target="_blank"`, `rel="noopener noreferrer nofollow"` and `referrerPolicy="no-referrer"`.

Screenshots (1440×1000, this PC):

| File | Shows |
|---|---|
| `phase2a-references-overview.png` | The References tab: banner, search, category chips, Status / Informs / Prompt filters, counts, first cards, footer hint |
| `phase2a-references-filtered.png` | Status = Pilot candidate, Informs = Screenshot Feature Tour: 7 shown |
| `phase2a-references-covered-search.png` | Search "logo", Status = Covered: 4 shown, each naming the ALDS presets that cover it |
| `phase2a-presets-unchanged.png` | Presets tab: 11 ALDS presets, 11 render-verified, no references |

### Licensing and attribution

| Check | Result |
|---|---|
| `node alds/scripts/verify-references.mjs --data <videos.json @ 92aee2f>`: handle, profile URL, post URL, remake flag, prompt flag, category, tags and date of every entry against the source data | `references: 58, problems: 0` |
| Same script: any ALDS-written field repeating 40+ characters of the creator's prompt | 0 (it caught 3 phrases during curation; they were rewritten) |
| `test-alds.mjs` "2A: every reference is attributed and link-only": key whitelist, `https` only, hosts limited to `x.com`, `skillry.dev/ai-videos/opus-5-5` and the GitHub list | pass |
| MIT notice in `alds/NOTICE.md` against the list's `LICENSE` at `92aee2f` (whitespace normalised) | identical |
| Third-party work | none copied; 21 entries flagged `third-party-brand`, 8 `gsap`, 7 `interactive`, 7 `real-footage` and others so a rebuild avoids them |

## Regression and build (worktree, this PC)

Same commands as `.github/workflows/pr-checks.yml`.

| Check | Result |
|---|---|
| Root `npm test` (vitest) | 23/23 |
| `workbench`: `npx tsc -b` | pass |
| `workbench`: `npx vite build` | pass (existing chunk-size warning only) |
| `template` type-check against the Workbench toolchain | pass |
| `test:themes` | 11/11 (with CI's `template/node_modules` → `workbench/node_modules` link; without the link the script cannot resolve `react/jsx-runtime`; neither the script nor `template/` was changed) |
| `test:platform` | 20/20 |
| `test:legacy` | 6/6 |
| `test:alds` | 27/27 (21 before this work + 4 "2A" + 2 "2B") |
| Gallery sync (`sync-from-cards.py`, `build-seo.py`) | no drift |

The 11 presets, video-shotcraft recipes and demos, Motion Workbench, brand profiles, project and export
formats, the PR #1 corrective fixes and CI were not changed. Upstream files touched: `LibraryPanel.tsx` in
four lines (the ALDS sub-tab is now kept by the library so its footer can follow it; it is also remembered
when you switch library tabs and come back); `registry.ts` in a marked import and a marked line (the hidden
probe card). The other changed Workbench files are ALDS files plus added keys in `i18n.ts` and added rules in
`styles.css`.

## 2B: WebGL feasibility probe

Design, files, checks and the Windows procedure: `alds/experiments/webgl-feasibility/README.md`. In short:
a hidden compatibility card (`x-alds-webgl-probe`, not a preset, not in the library or Studio) draws a can
with user-supplied label art wrapped round a cylinder, metal lids, lights and a contact shadow, using the
Three.js stack the Workbench already ships. Every value is a function of the frame. `run.mjs` renders it
through the same Remotion entry, config and private `public/` copy as the Export button.

Command: `node alds/experiments/webgl-feasibility/run.mjs --gl angle,swangle --workbench http://localhost:5297`,
final run `2026-12-03-13-38-40` (summary copied to `phase2b-webgl-summary-final.md`), made with the final
code, after both review rounds below. Run A uses the config concurrency (several browser tabs); runs B and C
use `--concurrency=1` (one tab) and are the same render twice. **`run.mjs` gate: PASS, exit code 0, no
reasons.** The run before it (`2026-12-03-13-21-30`, after the first review round) also passed.

Frames are checked on the top 85 % of the picture, so the DOM caption cannot hide a blank canvas. Peak MB is
the render's own process tree (CLI, browser tabs, compositor, ffmpeg), sampled about every 0.7 s.

| GL | WebGL renderer reported in the render | frames | A vs B | B vs C | black | empty alpha | can missing | ms/frame | wall s A / B / C | peak MB A / B / C | min free MB A / B / C |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `angle` | ANGLE (AMD Radeon(TM) Graphics, Direct3D11) | 90/90 | 32 frames differ, max 1/255 on ≤7 px | bit-identical | 0 | 0 | 0 | 44 | 12.3 / 14.3 / 13.6 | 1992 / 1018 / 1007 | 752 / 2281 / 2861 |
| `angle`, MSAA off | same | 90/90 | 32 frames differ, max 1/255 on ≤10 px | bit-identical | 0 | 0 | 0 | 40 | 9.4 / 15 / 14.6 | 1656 / 997 / 1011 | 3068 / 2870 / 3072 |
| `swangle` | ANGLE (SwiftShader, CPU) | 90/90 | 33 frames differ, max 1/255 on ≤14 px | bit-identical | 0 | 0 | 0 | 118 | 17.8 / 18.2 / 16.5 | 1797 / 986 / 962 | 1917 / 1656 / 1872 |

| Check | Result |
|---|---|
| H.264 (`angle`) | h264 High, 1080×1920, 30 fps, 90 frames, mid-frame luma 0–254; 11.4 s, peak 1974 MB |
| ProRes 4444 (`angle`) | prores 4444 `yuva444p12le`, 90 frames, mid-frame alpha 0–255 (real transparency); 11.5 s, peak 2521 MB |
| Alpha PNG sequence | every frame of runs A, B and C on both backends has transparent pixels; average alpha in the checked area 95–116 (the can and its shadow) |
| Workbench `/api/alds/upload` + `/api/export` | label uploaded; MP4 (h264 High, 90 frames) done in 12.2 s; alpha PNG in 9.2 s (90 frames, 0 black, 0 empty alpha, 0 can missing, 0 without transparency; against CLI run A: 34 frames differ by at most 1/255 on ≤7 px); ProRes 4444 (`yuva444p12le`, 90 frames) in 12.2 s |
| Workbench live preview (Library → Import project, uploaded label) | the can draws and plays in the editor on the same AMD Direct3D 11 renderer (`phase2b-workbench-preview-f0.png`, `-f46.png`); console: only the existing favicon 404 and a `THREE.Clock` deprecation warning from `@react-three/fiber` |
| Errors, WebGL warnings, context loss in the render logs | GPU renders: none. SwiftShader renders: one Chrome notice per tab, "Automatic fallback to software WebGL has been deprecated. Please use the --enable-unsafe-swiftshader … flag"; the renders completed and are correct (risk 4) |
| Processes of each render's tree still running after it ends | 0, every render |
| Private `public/` copy and props file removed after each render | yes, every render |
| Leftover `x-webgl-*` temp folders | 0 from this run; a folder planted beforehand to stand for an interrupted earlier run was listed and not counted, as intended |
| Lowest free system memory | 752 MB in this run (GPU run A, several tabs); 278 MB in the run before, at the same step. Open at the time: two other browsers, this Claude app and the Workbench dev server; 4.3 GB was free with nothing rendering |

Contact sheets (frames 0, 29, 59, 89 on grey, so transparency shows): `phase2b-webgl-contact-angle.jpg`,
`phase2b-webgl-contact-swangle.jpg`. Label legible, wrap seam closed (red and yellow seam markers meet),
metal lids, contact shadow, no black or torn frames.

**Reproducibility.** Five full runs were made. `phase2b-webgl-summary-run1.md` and `-run2.md` come from
earlier versions of `run.mjs` (whole-picture frame checks, and a memory figure that summed every `chrome.exe`
on the PC, desktop browsers included: their peak MB columns are not valid). The third run (before the code
review) and the fourth (after the first review round) are replaced by `-final.md`. Frame, hash and pixel
comparisons are valid in all of them:

- One-tab renders repeat bit for bit: run B vs run C on all three variants in the last three runs, and run B
  of run 1 vs run B of run 2 (0/90 frames differ, MSAA on and off).
- Renders split across tabs do not: run A of run 1 vs run A of run 2 differ in 29/90 frames (30/90 with MSAA
  off), and every A vs B comparison in every run differs in 31–34 frames, always by at most 1/255 in one
  channel on at most 15 opaque pixels inside the can. The same happens on SwiftShader and with MSAA off, so
  the cause is which frames each tab draws, not the GPU driver or multisampling. The exact cause inside
  Chrome was not found. The difference is invisible (one step out of 255 on a handful of pixels).

**Speed and memory.** Render time per frame in the final run: GPU 40–44 ms, SwiftShader 118 ms (2.7–3.0×);
over all runs GPU 40–61 ms and SwiftShader 114–149 ms (2.4–3.2×). Wall time for the 3-second clip, bundling
included: 9–19 s. In the final run one tab took 1.3–5.6 s longer than several on the GPU and about the same
on SwiftShader. Peak memory of the render's own processes in the last two runs: about 1 GB for one tab
(962–1072 MB), 1.6–2.3 GB when frames are split across tabs, H.264 2.0–2.1 GB, ProRes 2.3–2.5 GB. Free
system memory depends on what else is open: its low point during the multi-tab GPU render was 752 MB in the
final run and 278 MB in the run before.

**Verdict:** `run.mjs` applied the README's pass criteria to both backends and reported **Gate: PASS** (all
frames; 0 black, 0 empty-alpha, 0 can-missing and 0 fully opaque frames in runs A, B and C; B vs C
bit-identical; A vs B at most 1/255 on ≤14 px; `angle` on the GPU; H.264 and ProRes 4444 complete, ProRes
with alpha 0–255; nothing left behind; all three Workbench exports complete and the PNG sequence clean).
Differences between runs stay at 1/255 and cannot be seen; the contact sheets show label, lids and shadow
intact on every sampled frame. The memory margin is the one concern (risk 3).

## Found and fixed during this work

| Problem | Fix |
|---|---|
| On the References tab the library footer still said "Click to preview · drag onto the timeline" | The footer follows the ALDS sub-tab and shows a links-only hint there |
| The References filter dropdowns were declared inside the panel's render, so every filter change remounted them and keyboard focus was lost | Moved to module level; checked in the browser: the element and its focus survive a change |
| The probe's can showed its seam and barcode first | Front of the label faces the camera at the start |

A separate code review of the finished work found the following; all were fixed before the final run.

| Problem | Fix |
|---|---|
| The frame checks looked at the whole picture, so the DOM caption at the bottom would have hidden a blank WebGL canvas (a caption-only frame has alpha max 179) | Checks use the top 85 % of the picture and also flag frames whose average alpha is below 20 ("can missing"); a caption-only frame now gives alpha 0 there |
| A render that failed or stopped short could still show as "bit-identical" (an empty comparison) | Each run's exit code and frame count are recorded; a failed run shows as `FAILED (…)` and fails the gate |
| Peak memory summed every `chrome.exe` on the PC, desktop Chrome and this app included | Memory is now the working set of the render's own process tree (the CLI and everything it starts), sampled about every 0.7 s |
| The pass criteria were judged by hand | `run.mjs` applies them, writes **Gate: PASS / FAIL** with reasons at the top of `summary.md` and exits 1 on fail; an `angle` render that drew on SwiftShader fails it |
| Re-checking attribution with `> file` in Windows PowerShell 5.1 writes UTF-16 | Instructions use `curl.exe -L -o`; `verify-references.mjs` refuses a UTF-16 file with an explanation |
| The probe's lazy Three.js load released its hold before the scene had taken over | The hold is released only after the scene has mounted |
| A web address as label would have been fetched; a superseded label load could still apply; textures were not disposed | Labels must be uploaded files inside `public/` (render stops otherwise); late loads are ignored; label and shadow textures are disposed |
| One reference was marked "reference only" while naming a covering preset | Fixed; `test-alds.mjs` now requires "covered" exactly when covering presets are named |
| The probe's determinism and label rule were only documented | New test "2B: the probe scene is a pure function of the frame and only loads uploaded labels"; the 2A panel test also forbids drag, preview and CSS `url()` |

A second review of those fixes confirmed them and found four smaller gaps, also fixed before the final run:

| Problem | Fix |
|---|---|
| Windows keeps a dead parent's PID on its children, so a render process that reused such a PID could have pulled unrelated programs into the memory figure and the leftover check | Only processes started after the render began are followed down the tree |
| A temp folder left by an earlier, interrupted run would have failed every later run for up to 24 h | Only this run's folders count; earlier ones are listed in `summary.md` (tested with a planted folder) |
| An alpha PNG sequence that lost its transparency (opaque background) would still have passed | The gate fails on any frame without transparent pixels, CLI and Workbench; Workbench MP4 and ProRes frame counts and the ProRes alpha pixel format are checked too |
| The docs said memory was sampled every 500 ms | About every 0.7 s (the process query itself takes time); timing figures are labelled by run |

## Risks and decisions for the owner

1. **Pilot 3 gate (owner's decision).** The probe meets the README's pass criteria on this PC (results above).
   Recommendation: keep **Label-Wrap Pack Shot** as pilot 3 rather than the Shape-Morph UI Story fallback, limited
   to simple packaging shapes (can, bottle, jar, box) and user-supplied label art. No pilot has been built.
2. **Bit-exact output needs one tab.** Renders that split frames across browser tabs (the default) differ by
   1/255 on a few pixels from run to run, on the GPU and on SwiftShader, with and without MSAA. One-tab renders
   repeat exactly. A WebGL preset's render check should compare one-tab renders, or compare pixels with a
   1/255 tolerance, never hashes of default renders. The cause inside Chrome was not found.
3. **Memory.** A multi-tab GPU render's own processes peak at 1.6–2.5 GB; one tab at about 1 GB, for up to
   5.6 s more on a 3 s clip. With two other browsers, this app and the Workbench open, free system memory fell
   to 278 MB during a multi-tab GPU render (no failure, but little margin on 15.4 GB). Decision needed before
   pilot 3: cap WebGL compositions at one or two tabs, and/or close other heavy apps while exporting.
4. **Driver dependence.** The GPU path is ANGLE → Direct3D 11 on the Radeon driver above. A driver update
   could change pixels slightly; SwiftShader (`--gl swangle`) works as a slower fallback (2.4–3.2× the
   render time per frame), but Chrome already logs that this automatic software fallback is deprecated, so a
   later Remotion / Chrome upgrade may need `--enable-unsafe-swiftshader` or drop it. Remotion is not being
   upgraded now, so nothing changes for this release.
5. **Probe scope.** The probe shows that one simple textured mesh renders reliably. It does not test
   reflections, environment maps, shadows from real lights, several meshes with heavy materials or 16:9 / 1:1
   framing. A production preset needs its own render verification.
6. **References age.** Links point at posts on x.com and pages on skillry.dev that the owner does not control;
   they can disappear. The catalogue stores no copies, by design. Re-run `verify-references.mjs` against a
   newer list commit before adding entries.
7. **Removal.** The probe is removable as described in its README (one folder, two marked lines in
   `registry.ts`, two tests in `test-alds.mjs`). Keep it until the pilot 3 decision; remove it when pilot 3 ships
   or is dropped.
