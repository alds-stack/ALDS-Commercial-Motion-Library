# Phase 3A assessment

*29 December 2026 · branch `claude/zealous-davinci-ajhnrm` · based on `main` at `d1e42ea` · extended on
30 December 2026 by the Phase 3A.1 reliability pass (§11)*

Phase 3A consolidated the work that already existed (two open pull requests and three project branches) and fixed
the problems that consolidation exposed. This document records what was verified, what was found, and what the
evidence says about Phases 3B to 4B. It is the only planning document for this phase.

Phase 3A.1 added §11 and corrected the earlier sections where they were wrong: two statements about sound
(§1.3, §3.2), the Windows step (§8) and the first risk (§10). Each correction is marked where it stands.

## How to read the evidence

| Mark | Meaning |
|---|---|
| **M** | Measured in this phase: the command was run here and its output was read. |
| **R** | Read in this repository (source, records, project branches). Not run. |
| **D** | Stated by the tool's own documentation or source, collected in December 2026. Not run here. |
| **O** | Reported by the owner in the Phase 3A brief. Not reproducible here. |
| **I** | Inference or estimate. |

Everything marked **M** ran in a Linux cloud container: 4 CPU cores, 15 GB RAM, software WebGL (SwiftShader),
Node 22.24, ffmpeg 6.1.1, Remotion 4.0.484. **Nothing in Phase 3A or 3A.1 ran on Windows or macOS, no audio was
listened to, and Blender was not available.**

**D** items were gathered by research passes over official pages. Three were re-read by hand: Remotion's fix file
at two release tags, Remotion's licence at the pinned tag, and Blender's GPU rendering page. Re-read the others
before a purchase or a licence decision depends on them.

## Summary

| Question | Verdict | Basis |
|---|---|---|
| Is the foundation ready to build on? | **Go** | Both pull requests are integrated with nothing dropped. Six defects and two gaps were closed (§2.2). All checks pass. Six representative renders were measured. |
| Can a render or a correction damage existing work? (Phase 3A.1) | **No longer, on Linux. Unproven on Windows.** | The three defects named in the owner's review were reproduced and fixed, each from a failing test: clips sharing an id, renders that destroyed the output they were replacing, and an audio correction that could leave an MP4 half changed (§11). |
| What comes next? | **The Windows pass (§11.7), then Phase 3B, narrowed** | Build scenes as a clip that contains other clips, and prove it on ALDS zero before any interface work (§9). The owner's directions for that plan are recorded in §11.8. |
| Blender? | **Not yet** as an integration. **Go** for one measured test on the PC. | It is feasible only as an optional CPU renderer that hands over PNG frames. Its render time on the Ryzen 5700G is unknown and decides the question (§6). |
| Largest unknowns | | Whether Phase 3 additions behave the same on Windows; how any of it sounds; whether MP4 exports play on a phone (§10). |

---

## 1. Verified current capabilities

### 1.1 What the library contains

| Item | Count | Evidence |
|---|---|---|
| Editable ALDS presets | 16 | 14 on `main`, plus Water Drip Background and Impact Splash FX from PR #3. All 16 are listed in the Workbench, filter by category and status, and are found by search (**M**, headless Chromium, no page errors). |
| `render-verified` records | 16 | `alds/catalog/verification.json` (**R**). 14 were written on the owner's Windows PC, 2 on Linux. A record means the preset rendered without error at default settings at 1080×1920 and its sampled frames were not blank. It is not tied to the preset's current source. |
| Upstream shots | 150 styles in 124 gallery cards | `gallery/api/library.json` (**R**). Untouched. |
| Link-only references | 58 | `alds/catalog/external-references.json` (**R**). |
| Demo commercials | 6, silent | tote, power-puck, studio-service, sneaker-foam, querra-analytics, wavelet-sparkling (**R**). |
| Projects with sound | 1 | ALDS zero can spin: 3 picture clips and 7 sound clips over 4 seconds (**R**). |
| Sound effects | 7 stems and a 17-sound kit | Each set is reproduced byte for byte by re-running its script (**M**). |
| Export formats | MP4 H.264, MOV ProRes 4444 with alpha, PNG sequence with alpha, PNG still | All four were produced and probed in this phase (**M**). |

The baseline named in the brief (14 presets, 150 upstream shots, 58 references, six demo commercials at `d1e42ea`)
was confirmed.

### 1.2 Checks run

These are the steps of `.github/workflows/pr-checks.yml`, run locally (**M**).

| Check | `main` at `d1e42ea` | This branch |
|---|---|---|
| `npm ci`, `tsc -b`, `vite build` in `workbench` | pass | pass |
| `tsc --noEmit` in `template` | not recorded | pass |
| `test:themes` | 11 of 11 | 11 of 11 |
| `test:platform` | 34 of 34 | 36 of 36 |
| `test:legacy` | 6 of 6 | 6 of 6 |
| `test:alds` | 42 of 42 | 71 of 71 |
| Root `npm test` | not recorded | 23 of 23 |
| `test_sfx_source.py` | not recorded | 12 of 12 |
| Gallery drift (`sync-from-cards.py`, `build-seo.py`) | not recorded | none |

`test:alds` gained 29 tests: 12 from PR #3, 3 from PR #4 and 14 written in Phase 3A. `test:platform` gained 2.
Phase 3A.1 added 53 more and ran everything again: §11.2.

Three parts of that workflow were not run locally: the comparison of gallery previews with the upstream media
release (it reads another repository, outside this session's access), the demo-components compile, and the
`demo-smoke` job, which renders the first frame of every upstream demo. GitHub then ran the whole workflow on this
branch, and all five jobs (`verify`, `workbench-build`, `unit-tests`, `freesound-tests`, `demo-smoke`) passed at
commit `6739a18`. The commits after it change documentation only.

### 1.3 Representative renders

All at 30 fps on Linux (**M**). Times are for the whole command, including bundling. Frame sheet:
[evidence/phase3a/renders.jpg](evidence/phase3a/renders.jpg).

| # | Render | Result |
|---|---|---|
| 1 | A commercial that worked before: the tote demo at draft size (`render-commercials.mjs tote --scale=0.5`) | H.264, 540×960, 612 frames, 20.4 s, 2.6 MB, in 26 s. Eight frames viewed: product, headline, callouts, loupe and end card are drawn; no blank frame. |
| 2 | ALDS zero can spin at full size (`render-project.mjs alds/projects/alds-zero-can-spin.json`) | H.264 High, 1080×1920, 120 frames; AAC-LC 48 kHz stereo; 3.6 MB; in 190 s. All seven sound files were found in the decoded audio within 16 samples (0.33 ms) of their timeline position; Remotion starts each sound on a whole millisecond (corrected in Phase 3A.1, which first said "to the sample": §11.3). Loudness −15.2 LUFS, true peak −1.1 dBTP. The picture brightens at frame 59, where the hit clip starts. Six frames viewed. The same project exported with the Workbench's **Export video** button at draft size in 117 s. |
| 3 | Water Drip Background alone ([water-drip.json](evidence/phase3a/water-drip.json)) | H.264, 1080×1920, 120 frames, 2.3 MB, in 87 s. Eight frames viewed: drops, runs and glow in every frame. |
| 4 | Impact Splash FX alone ([impact-splash.json](evidence/phase3a/impact-splash.json)) | See row 6. |
| 5 | An MP4 with sound effects: Impact Splash over Water Drip, with the kit's `impact.wav` and `glint.wav` placed by the README rule ([splash-water-sfx.json](evidence/phase3a/splash-water-sfx.json)) | H.264, 1080×1920, 75 frames; AAC; 1.8 MB; in 62 s. Both files were found within 16 samples of their timeline position (corrected as in row 2). The largest sample of `impact` plays at frame 8.5 and its loudest 5 ms at frame 8.7; the splash is first drawn in frame 9. `glint` peaks at frame 40.75 by both measures and the first glint lights at frame 40.5. Clips start on whole frames, so half a frame is the limit of placement. Peak −7.2 dBFS. |
| 6 | A transparent overlay: Impact Splash FX as ProRes 4444 and as a PNG sequence | ProRes: `yuva444p12le`, 75 frames, 86 MB, in 14 s. PNG: 75 RGBA files, 18 MB, in 8 s. Alpha is 0 over the whole frame before the hit (frame 0) and after the effect ends (frame 74), and spans 0 to 255 during it (frame 13). Frames 0, 13 and 41 of the two formats agree within 1/255 in alpha and 2/255 in colour. |

`render-project.mjs` was also checked for a still (`--format=still --frame=13`), for an unknown format (exits 1 with
the list of formats) and for a project with a missing sound file (exits 1 and names the file, its kind and its
track).

### 1.4 Not verified in this phase

- Anything on Windows or macOS.
- How anything sounds. Every audio statement here is a measurement.
- Playback on a phone, in a browser player or in an editing program.
- 16:9 and 1:1 output.
- Presets not used by the renders above. Their status rests on the existing records. (Phase 3A.1 rendered all 16
  on Linux without changing the records: §11.3, row 8.)

---

## 2. Consolidation results

### 2.1 The two pull requests

| | PR #3 | PR #4 |
|---|---|---|
| Branch and head | `claude/lucid-archimedes-3vckgi` at `fd9b732` (draft) | `claude/affectionate-sagan-hu828a` at `aa3a2ec` |
| Brings | Water Drip Background; a shared zoom in / out move; Impact Splash FX; the ALDS zero project; 7 synthesised sound stems; `build-sfx.py` | A 17-sound kit; `make-sfx.mjs`, which runs earshot at a pinned commit; the kit in the Sound tab |
| Review | Source read, tests run, script re-run, three real renders | Source read, tests run, script re-run, licence chain read |
| New dependencies | None at run time. The script needs Python 3 and numpy. | None at run time. The script needs `uv` and a network connection; earshot is fetched, not stored. |
| Reproducible | Yes. The script wrote the same 7 files and the same project file, byte for byte (**M**). | Yes. The script wrote the same 17 WAV files and 2 JSON files, byte for byte (**M**). |
| Attribution | Original synthesis, Apache-2.0. | earshot is MIT at the pinned commit (**M**). All 943 entries in its four credits files say CC0 or public domain (**M**, counted). BigSoundBank's licence page was opened and says CC0. The Freesound and Kenney pages were not opened one by one. |
| Integrated as | Merge commit `ab952f1`, no conflicts | Merge commit `ab032dc` |
| Problems found | Empty library thumbnail; project reachable only through Import; a manual fix for the audio delay | A placement rule that assumed the audio delay would stay |

Both sides changed `alds/README.md`, `alds/NOTICE.md` and `workbench/scripts/test-alds.mjs`. The README had five
overlapping edits, resolved by hand. `NOTICE.md` merged cleanly. Both sets of tests were kept, 12 and 3. No change
from either branch was dropped, and no component had to be isolated.

The two pull requests gave different advice about the 43 ms audio delay. Both texts were kept in the merge, then
replaced once the delay had been measured (§2.2, row 1).

Both pull requests are still open and were not closed. Their head commits are ancestors of this branch, so GitHub
will show them as merged when this branch merges.

### 2.2 Problems found and fixed

| # | Problem | Evidence | Fix | Commit |
|---|---|---|---|---|
| 1 | MP4 exports played every sound 2048 samples late (42.7 ms, 1.28 frames at 30 fps). | A click-and-flash probe through the real export: +2048 samples in H.264 MP4, 0 in ProRes 4444, 0 in a separate WAV (**M**). Remotion 4.0.484 copies a raw AAC stream into the MP4 without the entry that tells players to skip the encoder's start-up samples (**R**). Remotion fixed it in 4.0.531: the fix file is absent at tag v4.0.530 and present at v4.0.531 (**M**). | After the render, four MP4 header fields are rewritten. No sound or picture data changes. The amount comes from a measured record (`alds/catalog/audio-sync.json`), never from a constant in code, and is applied only when that record matches the installed Remotion and the file has the measured layout. ProRes exports are not touched. | `deece2d` |
| 2 | An export whose sound, video or image file was missing failed part-way, with the reason only in a tooltip. | Reproduced (**M**). | The export is refused before rendering, naming each file, its kind and its track. | `deece2d` |
| 3 | Importing a JSON file without a width, height and frame rate blanked the editor, and it stayed blank after every reload. | Reproduced in Chromium (**M**). | Import refuses the file and says why. A saved project that cannot be drawn is no longer loaded at start; its text is kept. | `92f2b5e` |
| 4 | Clips whose card the library does not have drew nothing, without a word. | Reproduced (**M**). | Import lists them. Rendering still skips them, so older projects keep rendering. | `92f2b5e` |
| 5 | Impact Splash FX showed an empty thumbnail in the preset grid. | 24 bright pixels at rest against 1,667 on hover (**M**). | A preset can name the frame its thumbnail rests on. | `92f2b5e` |
| 6 | The ALDS zero project could only be opened by importing a file from inside the repository. | Seen in the interface (**M**). | A *Projects with sound* list under ALDS → Commercials. | `92f2b5e` |
| 7 | A saved project file could not be rendered from a terminal. | | `alds/scripts/render-project.mjs`, which uses the same arguments as the Export button. | `deece2d` |
| 8 | Documentation was out of date: 14 presets in the root README, and "not yet verified on Windows" in the ALDS README. | Compared with the registry and with `verification.json` (**R**). | Corrected. | `1de3d02` |

### 2.3 Checked and left alone

- **Preset registration.** 16 ids, none duplicated. Every category and status filter returns the expected presets
  (**M**).
- **WebGL render policy.** The list of cards it protects is already covered by a test.
- **Sound files.** No kit or stem file reaches full scale; the highest peak is −1.09 dBFS. All 17 kit files match
  their manifest in length and format (**M**).
- **Transparent exports.** Measured in §1.3, row 6.
- **MP4 encode settings.** Measured and not changed (§10, risk 3).

### 2.4 Changes outside `alds/`

All are marked `ALDS:` in the source: `workbench/vite.config.ts` (export pre-flight and the audio note),
`workbench/src/App.tsx` (import check and the audio note), `workbench/src/store.ts` (start-up check, opening a
bundled project), `workbench/src/i18n.ts` (eight strings in three languages),
`workbench/src/panels/LibraryPanel.tsx` and `workbench/src/cards/types.ts` (thumbnail resting frame), three helper
scripts in `workbench/scripts/`, and the two test files.

No upstream shot, demo, gallery file or export format was changed. Existing project files open and render as
before. No migration was written.

---

## 3. Reusable components discovered

### 3.1 The three project branches

| Branch and head | Project | What it is |
|---|---|---|
| `claude/busy-heisenberg-uldpns` at `ab7ddb5` | AIZERO trailer, `projects/aizero-trailer/` | A hand-written Remotion film with its own build and mastering script. |
| `claude/relaxed-bohr-p36sn0` at `2ac3032` | AIZERO promo, `projects/aizero-promo/` | Built on the upstream template: 25 of its 94 files are identical to `template/`. Its own work is in sound, delivery and the 9:16 re-framing. |
| `claude/serene-ptolemy-gf2pzv` at `1038380` | Portfolio commercial, `projects/aldreen-portfolio/` | A footage-led fast cut with effect helpers and a script that writes its sound cues. |

Each branch was read in full by a separate review pass (**R**). The lines cited in §3.4 were re-read by hand. No
branch was merged and no file was copied from them.

### 3.2 Prioritised inventory

Ranked by how many of the projects needed the technique and how directly it serves a commercial.

| # | Technique | Built in | What it does for a commercial | To make it reusable | Phase |
|---|---|---|---|---|---|
| 1 | Sound cue helper | All three | Lands the loudest moment of a sound on the frame of the action it belongs to. | One helper that takes the action's frame and the sound's anchor, the position in the file that should meet the picture. No file holds anchors yet. (Corrected in Phase 3A.1: this row said the kit's manifest holds that moment. It holds a loudness level and no position; §11.4.) ALDS zero's script already works out action frames from clip settings. | 3B |
| 2 | Shared timing: beat grid, named markers, shot table | All three | One place to retime a film, so picture and sound move together. | Named events per scene that clips and cues refer to. | 3B |
| 3 | Delivery mastering | Trailer, promo | Consistent loudness under a peak ceiling, in a file that plays on phones. | One two-pass script on system ffmpeg that fails when it misses the target. The promo's version has defects (§3.4). | 3E |
| 4 | Camera moves with blur that follows speed: push-through, pull-back, crash zoom that lands on a readable frame, whip between two pictures, shake | Trailer, portfolio. The promo adds tilt and a focus point per format. | Directs attention and joins shots for a reason. | Helpers written in seconds, added beside the zoom move in `alds/src/camera.ts`. | 3C |
| 5 | Footage clip with crop zoom, push, grade and scrim, and cut moves inside it | Portfolio | Makes filmed or generated footage usable under type. | A footage card (§3.4, point 2). | 3D |
| 6 | Counters: stat count-up, step counter, rolling digits | Promo, portfolio. Upstream has `DigitRoll`. | Shows a number as proof. | Two presets. | 3E |
| 7 | Caption pill that wraps safely in 9:16, and a font stack with the currency sign | Promo | Readable captions and a correct ₱. | One preset, and a font that has U+20B1. None of the six bundled families has it. | 3E |
| 8 | Variants as data: hooks and music as small files with a runner; an edit list turned into a project | Promo, portfolio | Several openings from one project, for testing. | A script over the project file. | 4A |
| 9 | Hook and title treatments: cold open, knockout title with a glint, freeze and annotate | Trailer, portfolio | The first two seconds. | Presets. | 3E |
| 10 | Screen capture work: screen insert by corner pinning, state swap, a capture script | Portfolio, promo | Demonstrations of software products. | Extend Screenshot Feature Tour. | 3D |
| 11 | RGB split that decays | Portfolio only | An accent on a hit. | A helper. It needs a commercial reason before it is built. | 3C |
| 12 | Music bed fitted to tempo with ducking built in | Promo | Music that leaves room for voice and hits. | Blocked until licensed music exists. | 3E |

Not found in any branch: depth of field, lens flares, particles beyond drawn droplets, and 3D beyond the existing
can.

### 3.3 What must stay out of the library

- Project branding, copy and screenshots.
- All music. Two projects use Mixkit tracks and the third's licence is unconfirmed. Mixkit's terms were not re-read
  in this phase; treat the tracks as not redistributable until someone does.
- Sound effects without a verifiable source: 5 of the promo's 11. The portfolio's 11 are CC0 but are Freesound
  preview files, which are lossy copies.
- The promo's fonts, which have no licence file.

### 3.4 Findings that change the design

1. **Three projects gave three answers to the 43 ms delay.** The trailer ignored it
   (`projects/aizero-trailer/src/audio.tsx:73`). The promo moved some cues one frame earlier in the timeline
   (`projects/aizero-promo/src/aifl/Main.tsx:56`). The portfolio shifted the audio by 0.043 s after rendering
   (`projects/aldreen-portfolio/scripts/media.cjs:38`). The library now has one rule: exports are exact, and a
   project must not compensate. A helper taken from these branches has to drop its own compensation, or its
   sounds land 43 ms early.
2. **Footage effects cannot be overlay clips.** The Workbench draws each clip as its own layer with an opacity and
   a transform. There are no blend modes and no effect that reads the layer below
   (`workbench/src/preview/Composition.tsx`). A grade, push or whip on footage has to live inside the card that
   draws the footage.
3. **The promo's mastering script should be rewritten, not copied.** It drops fast-start, stops after two passes
   short of its target, and exits 0 when over the peak ceiling.
4. **Motion blur is expensive.** The trailer branch records a 16 GB machine running out of memory with 12-sample
   camera blur in four browser tabs. Blur needs a concurrency rule like the one WebGL has.
5. **Loudness targets differ.** The trailer and promo master to −14 LUFS; ALDS zero mixes to −15. One default is
   needed (§10, decision 2).
6. **A phone refused a file made with the same Remotion defaults the Workbench uses** (§10, risk 3).

---

## 4. Architecture assessment

**How it is built (R).** A preset is a React component with a list of editable fields. A project is a JSON file:
tracks of clips, each naming a preset, a start, a length and field values. One Remotion composition draws any
project. The preview, the Export button and the scripts all use it. ALDS code lives in `alds/` and reaches the
Workbench through one linked folder and a small number of marked edits.

**Verdict: keep it and extend it.**

- One composition draws everything, so preview, export and terminal renders agree by construction.
- Projects are plain data. A script can write, check and compare them.
- Status claims come from records that scripts write (`verification.json`, `audio-sync.json`).
- The tests load the real source files, so they fail when behaviour changes.

**Limits that matter for the next phases**

| Limit | Evidence | Consequence |
|---|---|---|
| Clips are independent layers: no blend modes, no group transform, no effect across clips. | `Composition.tsx` (**R**) | A camera that moves several layers together needs matching fields on every clip, which is what ALDS zero does by hand, or a clip that contains other clips (§9). |
| Sound is not linked to picture. Moving a clip does not move its sound. ALDS zero's sound is rebuilt by a script written for that one project. | `build-sfx.py` (**R**) | Scene events and cues (3B). |
| A sound clip has one volume value between 0 and 1. No fades, no ducking. | `media-cards.tsx` (**R**) | Envelope fields on the sound clip (3E). |
| The video clip has fit, mute and volume. It draws on black and does not pass transparency through. | `media-cards.tsx` (**R**) | A footage card (3D). It is also what a Blender frame sequence or any alpha clip would need. |
| The project file has no version field. | `types.ts` (**R**) | Add an optional one before the format grows, and read files without it as version 1. Nothing needs migrating today. |
| A `render-verified` record is not tied to the preset's source or to a machine. | `verification.json` (**R**) | A record can outlive the code it described. Store a source hash with each record the next time the script runs on the PC. |
| Unknown cards are skipped at render time. | `Composition.tsx` (**R**) | Kept on purpose. Import now reports them; `render-project.mjs` does not. |
| Exporting runs inside the development server, and its progress lives in the page. | `vite.config.ts` (**R**), seen (**M**) | A page reload loses the progress display, though the file is still written. Fine for one person at the editor. Use the scripts for unattended work. |
| One 3D preset, cylinders only. WebGL is software here and Direct3D on the PC. | README, records (**R**) | 3D pictures must be verified on the PC. |
| Remotion is pinned at 4.0.484. | `package.json` (**R**) | See below. |

**Remotion version.** The audio defect is fixed upstream in 4.0.531. Upgrading also changes the bundled Chrome,
from build 149 to 157 or later (**D**), which can change rendered pixels, and the 14 Windows records cannot be
re-made from the cloud. Recommendation: stay on 4.0.484 through Phase 3B and upgrade as a separate change when the
PC is available, then run `verify-presets.mjs` and `verify-audio-sync.mjs` again. The audio correction turns
itself off when the versions disagree, and a test fails until the measurement is repeated.

**Remotion licence.** `LICENSE.md` at tag v4.0.484 (**R**): free for individuals, for-profit organisations with up
to three employees, and non-profits, commercial videos included. Remotion's FAQ says a client who receives only
finished videos does not count toward that number (**D**). A larger team, or a client who runs the project
themselves, needs the company licence.

**Licence policy file.** `CLAUDE.md` tells contributors to read `docs/SOURCE_AND_LICENSE_POLICY.md`. That file does
not exist. The rules applied in this phase came from `CLAUDE.md`, `alds/NOTICE.md` and the root `LICENSE`
(§10, decision 6).

**Windows and macOS.** Project files hold forward-slash paths relative to `workbench/public/`, which Windows
accepts (**R**). The repository depends on symbolic links, which need Developer Mode on Windows (README). The new
scripts use Node's path and file functions and no shell features (**R**); they have not been run on Windows.
Upstream is developed mainly on macOS; the ALDS additions have never been run there.

---

## 5. Hardware and performance considerations

**The production PC**, from the records it wrote into `verification.json` (**R**): Ryzen 7 5700G with 16 threads;
Radeon integrated graphics, which Chrome uses through ANGLE and Direct3D 11; Windows 11; Node 24.14. Memory is
about 16 GB (**O**), shared with the integrated graphics (**I**).

**Render times measured here (M).** Four cores and software WebGL. The PC will differ and was not measured in this
phase.

| Render | Size | Frames | Whole command |
|---|---|---|---|
| ALDS zero (3D can, one browser tab) | 1080×1920 | 120 | 190 s |
| Water Drip Background | 1080×1920 | 120 | 87 s |
| Impact Splash over Water Drip, with sound | 1080×1920 | 75 | 62 s |
| Impact Splash, ProRes 4444 | 1080×1920 | 75 | 14 s |
| Tote demo | 540×960 | 612 | 26 s |

- **3D is the slow path.** ALDS zero took about twice as long per frame as the drawn background, and the WebGL
  policy holds it to one browser tab.
- **Alpha masters are large.** 86 MB for 2.5 s of ProRes 4444, about 34 MB per second (**M**). A 30-second overlay
  would be about 1 GB (**I**). The PNG sequence of the same clip is 18 MB.
- **Run heavy jobs one at a time.** Blur-heavy renders, 3D renders and any future Blender render should not
  overlap on 16 GB (**I**, from the trailer branch's out-of-memory note).
- **Model-based tools have no published timings for a desktop CPU.** Matting, depth, tracking and transcription
  each need a timing on the 5700G before a phase is planned around them (**D**).
- **No GPU acceleration can be assumed for Blender on this PC** (§6).

---

## 6. Blender integration feasibility

**Verdict: Not yet as an integration. Go for one measured test on the PC.** If Blender is used, it should be an
optional, separately installed program that renders PNG frames with transparency. The Workbench would then treat
those frames as footage. Remotion stays the composition and export engine.

**What exists.** Nothing in this repository. The prototype in the brief (Blender 4.3.2, Cycles on the CPU,
1080×1920, 120 frames in about 7 minutes, ProRes 4444 with alpha) is the owner's report (**O**). Its files are not
here and the cloud container has no Blender, so nothing about it was reproduced.

| Topic from the brief | Finding (**D** unless marked) |
|---|---|
| Headless rendering | Supported: `blender -b scene.blend -P script.py -- arguments`. Exit codes do not signal every render failure, so success has to be judged by checking the frames that were written. |
| Python scene generation | Works. The Python API changed in 5.0 in places a 4.3-era script is likely to use: compositor access, file output, video settings, the EEVEE identifier and actions. Target one long-term-support line, either 4.5 LTS (supported to July 2027 and closest to 4.3) or 5.2 LTS (to July 2028), and check `bpy.app.version` at start. The version installed on the PC is not known. |
| Scene templates; material, lighting and camera controls; model replacement | A `.blend` template and a JSON file of values that a short script applies. No obstacle was found. All of it is unbuilt. |
| CPU and GPU | Plan for the CPU only. Cycles' AMD GPU path needs a graphics card of the RDNA generation or newer (Blender manual, re-read by hand). The 5700G's graphics are older (**I**, from Blender developers' statements about sibling chips). EEVEE needs a GPU and is not supported without a display on Windows; whether it runs on this PC is unknown. Offer a GPU option only after a probe succeeds. |
| Transparent passes | Render with a transparent film to RGBA PNG. Glass is opaque in the alpha channel unless *Transparent Glass* is on. Reflections over fully transparent pixels may be lost in PNG; EXR is the fallback (**I**). |
| Preview rendering | A lower `resolution_percentage`, a noise threshold with the built-in denoiser, and a time limit per frame. |
| Render caching | Multi-threaded Cycles output is not identical bit for bit between runs. Cache by a hash of the inputs, never by comparing images. A sequence can resume with overwriting off. |
| Render manifests | One JSON record per render: input hash, Blender version, device, samples, seconds per frame, frame count. The same pattern as `verification.json`. |
| Workbench video clips | Not possible today. The video clip draws on black and the image clip shows a single image. An image-sequence or alpha-video clip is needed, which is part of the footage card in 3D. Untested. |
| Finding the program on Windows | Look for an `ALDS_BLENDER` setting, then the default install folder, then `PATH`, and run `blender.exe --version`. Never use the launcher. Steam installs were not verified. |
| Memory | Blender's guidance is 8 GB minimum and 32 GB recommended (from a search summary; the page refused automated requests). No figure exists for a product shot. Cap label textures at 2K to 4K, run one render at a time, and log real use during the test. |
| Missing Blender | The feature is absent and everything else works. No install step and no download. |
| Cross-platform | Blender 5.0 and later run on Apple Silicon Macs only. An Intel Mac is limited to 4.5 LTS. |
| Licence | Frames rendered with Blender are unrestricted. Scripts that call Blender's Python API are expected to carry a GPL-compatible licence when published, and this repository is Apache-2.0. The Blender Foundation's pages refused automated requests, so this wording was read from search summaries only (§10, decision 3). |

**What it would cost to keep.** A second scene language (Python beside React), two long-term-support lines to
follow, a licence boundary, and a renderer whose results differ slightly per machine.

**The alternative.** Extend the existing three.js scene with image-based lighting, physical materials and imported
glTF models. That stays in one engine and one language and previews live in the editor. It will not match
path-traced refraction and soft shadow. It is also unmeasured on the PC.

**Smallest meaningful test**, on the PC, with nothing to install:

1. Run `blender --version`.
2. Render one frame, then 30 frames, of a can shot at 1080×1920: Cycles on the CPU, a noise threshold with the
   denoiser, transparent film, RGBA PNG. Record seconds per frame and peak memory.
3. Render the same shot with the existing Label-Wrap Pack Shot on the PC and record its time.
4. Put the two pictures side by side.

**Proposed decision rule.** Blender earns a place only if its picture is clearly better for a product the three.js
path cannot do well (glass, liquid, soft shadow) and a 4-second shot finishes in a time the owner accepts. The 7
minutes measured on a cloud CPU says nothing about the 5700G. Blender Open Data ranks that CPU at roughly half a
Ryzen 9 5950X (**D**), which places it but gives no time for this shot.

---

## 7. Future feature feasibility matrix

Classes used, as given in the brief: *Available now · Existing code can be extended · Requires a new component ·
Requires an external engine · Requires a feasibility experiment · Deferred · Not recommended.*

Nothing below is implemented unless its class is *Available now*, and that class always states its limits.

### 7.1 Assessment by phase

#### Phase 3B: Reusable Scene Library

1. **Exists:** projects as JSON; six demo commercials assembled by code; one bundled project file; a shared zoom
   move on three presets; clip duplicate and split in the editor; `build-sfx.py`, which works out sound timing
   from one project's clip settings; brand profiles.
2. **Reuse:** the composition, which draws any project and could therefore draw a scene inside a clip (**I**,
   untested); the measured positions of the kit's sounds, which no program can read yet (§11.4); the cue idea
   from the three branches; the Phase 3A project-file reader for checking scene files.
3. **Develop:** a scene file format (clips, parameters, events, cues); a scene clip that draws a nested project;
   mapping of parameters onto inner fields; insertion with fresh ids; pre-flight and the WebGL policy looking
   inside scenes.
4. **Approach:** data first. Prove the format on ALDS zero from the terminal, then add the interface.
5. **Engine:** Remotion.
6. **Dependencies:** none.
7. **Complexity:** medium. The risk is in editing scenes in the interface, not in rendering them.
8. **Hardware:** nothing new.
9. **Performance:** a scene that contains a WebGL clip still needs the one-tab rule. Nesting should add no extra
   rendering work (**I**).
10. **Licensing:** none.
11. **Maintenance:** one more file format to keep stable. Give it a version field from the first day.
12. **Priority:** 1.
13. **Smallest test:** write ALDS zero as one scene with four parameters (label art, body colour, zoom amount, hit
    frame). Insert it twice into the tote demo at different times. Render. Confirm the pictures match the original
    project and every sound lands on its event, with the method of §1.3.

#### Phase 3C: Camera and VFX Studio

1. **Exists:** zoom in, out and in-out with a hold, on three presets (`alds/src/camera.ts`); Crane Reveal and
   Spotlight Reveal; drawn droplets, streak and glints (Impact Splash FX); drawn water on glass (Water Drip);
   upstream helpers `camera.tsx`, `shake.ts` and `PageCam`; `@remotion/motion-blur`, installed and used only by
   upstream demos.
2. **Reuse:** the zoom pattern (a set of fields and one function shared by presets); the camera helpers of the
   trailer and portfolio branches, rewritten.
3. **Develop:** a set of 2D camera moves as shared fields; light sweep and lens flare as presets; depth of field
   and rack focus, which need blur per layer driven by a depth value; smoke and mist as noise-based layers;
   refraction and reflections inside the 3D scene.
4. **Approach:** 2D camera fields first, because they serve every preset. Effects that need depth follow the scene
   work, since depth is a property of layers in a scene. Simulated liquid belongs to 3F.
5. **Engine:** Remotion with CSS and SVG for 2D moves, sweeps, glows and drawn particles. Three.js for orbits and
   reflections on a 3D product. Blender only if the test in §6 supports it.
6. **Dependencies:** none for 2D. `@remotion/noise` at the pinned version for organic motion. Post-processing in
   three.js would add `postprocessing` and `@react-three/postprocessing` 3.0.4, the only version that fits the
   pinned React Three Fiber (**D**).
7. **Complexity:** low for 2D moves, medium for blur by depth, high for anything simulated.
8. **Hardware:** blur and 3D post-processing run on the GPU in the browser. On the PC that is the integrated GPU.
9. **Performance:** motion blur multiplies render cost by its sample count. Post-processing in headless Chrome has
   no documented behaviour (**D**).
10. **Licensing:** MIT and Zlib for the 3D packages (**D**). Nothing for 2D.
11. **Maintenance:** each effect is a preset to keep verified. Helpers that read the 3D clock (`Float`, `Sparkles`
    and `CameraShake` in drei) do not give the same frame twice and must be avoided (**D**).
12. **Priority:** 3. The 2D camera fields can start beside 3B.
13. **Smallest test:** add whip, shake and speed-driven blur as shared fields to two presets. Render one 9:16 spot
    on the PC with blur at 1, 4 and 8 samples. Record time and memory.

#### Phase 3D: Footage and Compositing

1. **Exists:** video, image and sound clips (fit, mute, volume, in-point, speed); upload through the development
   server; Behind-Subject Type, which needs a cutout from the user; alpha export; the pre-flight for missing
   files.
2. **Reuse:** Remotion's frame-accurate video component; the footage card design of the portfolio branch;
   Dual-Layer Reveal, which already does before-and-after with two stills; Screenshot Feature Tour for screen
   work.
3. **Develop:** a footage card (crop zoom, push, grade, scrim, transparency passed through, image sequences);
   probing and conforming on import (size, frame rate, length); a track file format and a card that follows it;
   offline tools for matting, depth and tracking that write files the cards read.
4. **Approach:** two halves. Inside Remotion: the footage card, overlays, before-and-after, and anchors read from
   a file. Outside it, as optional offline scripts: background removal, depth and tracking. The editor never runs
   a model.
5. **Engine:** Remotion for compositing. Python tools for analysis.
6. **Dependencies:** optional and offline. Candidates whose code and model weights both allow commercial use
   include MediaPipe, BiRefNet, MODNet, SAM 2.1, Depth Anything V2 Small, OpenCV and TAPIR (**D**). ffprobe for
   conforming.
7. **Complexity:** low for the footage card and overlays, medium for anchors from a file, high for tracking and
   rotoscoping as a dependable workflow.
8. **Hardware:** the models would run on the CPU of the PC.
9. **Performance:** matting and depth may take seconds per frame on a CPU (**I**, unmeasured). Google Flow clips
   arrive at 720p, or 1080p on paid plans, 3 to 15 seconds long, with no stated frame rate or codec (**D**).
10. **Licensing:** the common defaults are traps. rembg's default model and BRIA RMBG are non-commercial,
    RobustVideoMatting is GPL-3.0, and CoTracker and the larger Depth Anything models are non-commercial (**D**).
    For Google Flow: Google claims no ownership of what is generated; every output carries an invisible SynthID
    watermark that must not be removed; uploads may be reviewed and kept for up to 18 months, so client material
    should not be uploaded without checking (**D**).
11. **Maintenance:** model files and Python environments age quickly. Keep them outside the repository and record
    the model name, version and licence with each output.
12. **Priority:** 2 for the footage card, which also unblocks alpha clips and Blender frames. 6 for model-based
    tools.
13. **Smallest test:** build the footage card. Place one Flow clip and one phone clip in a 9:16 project with type
    over a scrim, and export. Separately, time one permissively licensed matting model on 90 frames on the PC.

#### Phase 3E: Typography and Sound Studio

1. **Exists:** Kinetic Headline, Behind-Subject Type, Offer + CTA and Premium End Card; six bundled font families;
   upstream `Caption`, `DigitRoll` and `VerticalTicker`; the 17-sound kit with measured loudest moments and a
   Sound tab; 7 action-specific stems and the script that makes them; exports whose audio starts exactly on time;
   a placement rule.
2. **Reuse:** the cue helper, counters, caption pill and mastering ideas from the branches, rewritten; earshot for
   more kit sounds; ALDS zero's synthesis functions for sounds made to fit an action.
3. **Develop:** fades and ducking on the sound clip; a mastering step for delivery; word-level and phrase-level
   captions from a transcript file; counters; a waveform display; beat detection that writes a marker file; a
   font with the peso sign.
4. **Approach:** sound first. Its foundations are measured, and three projects each rebuilt the same tools.
   Captions read a transcript file made offline. 3D text waits for 3F.
5. **Engine:** Remotion for type, captions and waveform. System ffmpeg for mastering: the ffmpeg bundled with
   Remotion has `loudnorm` but no loudness meter, limiter, fade or sidechain filter (**M**). whisper.cpp or Python
   offline for transcripts and beats.
6. **Dependencies:** `@remotion/captions`, `@remotion/media-utils` and `@remotion/layout-utils` at the pinned
   version; none is installed today. Optional and offline: whisper.cpp or faster-whisper (MIT), librosa (ISC),
   pyloudnorm (MIT) (**D**).
7. **Complexity:** low for fades, counters and caption presets; medium for mastering and for captions from
   transcripts.
8. **Hardware:** transcription on a CPU is workable for short ads (**I**).
9. **Performance:** nothing significant. One-pass loudness normalisation missed its target by 1.7 LU on a 12-second
   clip in a research test; two passes landed within 0.4 (**D**).
10. **Licensing:** no music is bundled and none can come from the project branches. aubio and Essentia are
    copyleft, and madmom's models are non-commercial (**D**). Only Spotify (−14 LUFS) and Apple Podcasts (−16)
    publish numeric loudness targets; TikTok, Instagram and YouTube publish none (**D**). A house default is
    therefore a choice.
11. **Maintenance:** the kit is regenerated by script. A mastering script needs a test file of known loudness.
12. **Priority:** 2 for fades, ducking, the cue helper and mastering. 5 for captions and counters.
13. **Smallest test:** master the ALDS zero export to the house target with a two-pass script and confirm the
    result with a second meter. Add a fade field to the sound clip and check the envelope in the decoded export.

#### Phase 3F: Advanced Product Studio

1. **Exists:** Label-Wrap Pack Shot in three.js: can, slim can, tin or jar with a lid, tall tub or tube with a
   lid. Label art wraps the cylinder. The product spins with set turns, duration and resting angle. A soft contact
   shadow. One browser tab per WebGL render.
2. **Reuse:** the Label-Wrap scene, its guards and the WebGL policy.
3. **Develop:** boxes and pouches; bottles from a turned profile; glTF and GLB import behind a validation step;
   image-based lighting; physical materials (glass, metal, plastic); cast shadows; turntable, exploded view and
   assembly as animations over named model parts.
4. **Approach:** simple solids first (box, turned bottle), in three.js. Imported models second. Liquid only
   through Blender, if at all.
5. **Engine:** three.js inside Remotion for everything that previews live. Blender for liquid, refraction through
   liquid and photoreal shadow, subject to §6.
6. **Dependencies:** `three` already ships the glTF, Draco and Basis loaders (**D**). `@gltf-transform` (MIT) and
   `gltf-validator` (Apache-2.0) as tools (**D**). `@react-three/drei` 10.7.9 fits the pinned versions (**D**).
7. **Complexity:** medium for solids and lighting, high for imported models with dependable materials, very high
   for liquid.
8. **Hardware:** the integrated GPU through Direct3D on the PC. Transmission and large environment maps are the
   costly parts (**D**, direction only; no figures are published).
9. **Performance:** physical material features add cost as they are switched on (**D**). Chrome's `angle` backend
   has a documented memory leak on long renders (**D**). Transparent export of transmissive materials is untested.
10. **Licensing:** the three.js stack is MIT. Poly Haven and ambientCG assets are CC0 (**D**). Sketchfab and the
    Khronos sample models vary per model and include non-commercial and trademarked items (**D**). Record the
    licence of every imported model.
11. **Maintenance:** each shape is a preset to verify on the PC. Imported models bring their own defects.
12. **Priority:** 4. Start with the product type the next real commercial needs.
13. **Smallest test:** add a box with six label faces and image-based lighting to the existing scene. Render 120
    frames at 1080×1920 on the PC. Compare its time and picture with the can.

#### Phase 4A: AI Director

1. **Exists:** projects as JSON; six commercials assembled by code from a table of shots
   (`alds/src/commercials/index.ts`); `render-project.mjs` and `render-commercials.mjs`; a field schema for every
   preset; a reader that rejects a bad project file with a reason; the pre-flight for missing media.
2. **Reuse:** all of it. An assistant that can write a project file and run two scripts can already produce a
   rendered spot.
3. **Develop:** a published JSON Schema for the project and for each preset's fields; a brief format; a
   `check-project` command that reports everything wrong with a file (unknown cards, values out of range, missing
   media, text that overflows); a runner for variants; optionally a local tool server.
4. **Approach:** make the library a set of predictable tools that an assistant calls. The library never calls a
   model, holds no key and sends nothing over the network. Whichever assistant the owner already uses does the
   language work.
5. **Engine:** Node scripts. Remotion renders.
6. **Dependencies:** none for the schemas, since zod 4 exports JSON Schema (**D**). Optional: the Model Context
   Protocol server package (Apache-2.0) (**D**).
7. **Complexity:** low for the schema and checker, medium for an assembler worth using.
8. **Hardware:** none.
9. **Performance:** none. The risk is quality: automatic checks catch broken output, not dull output.
10. **Licensing:** the library needs no paid API. The assistant is the owner's own subscription.
11. **Maintenance:** the schema is generated from the presets, so it cannot drift from them.
12. **Priority:** 3 for the schema and checker, which are cheap and make every other phase safer. 7 for a director.
13. **Smallest test:** export the schemas. Have an assistant write a new 15-second project from a written brief
    using only the schema and the README. Run the checker and `render-project.mjs`. Count the edits the result
    needs.

#### Phase 4B: Reference Analysis

1. **Exists:** 58 link-only references, each with techniques, the preset it informs, what covers it and its
   limitations; 13 curated upstream shots; the catalogue view with search and filters; the Phase 2 pilots, which
   were reconstruction plans made by hand.
2. **Reuse:** the catalogue format for results; ffmpeg and ffprobe.
3. **Develop:** import of a reference video the owner may analyse; shot boundaries; motion measures per shot; text
   regions; audio onsets and loudness; a report that maps shots to presets and lists gaps.
4. **Approach:** measurement and a report for a person to read. Cuts, motion direction and size, text boxes and
   audio onsets can be measured. Naming a technique or a font cannot be done dependably.
5. **Engine:** offline Python.
6. **Dependencies:** offline only. PySceneDetect (BSD), OpenCV (Apache-2.0), Tesseract or PaddleOCR (Apache-2.0),
   librosa (ISC) (**D**).
7. **Complexity:** medium for cuts, timing and audio. High for anything called classification.
8. **Hardware:** a CPU is enough for cut detection and optical flow on short clips (**I**).
9. **Performance:** minor.
10. **Licensing:** the tools are permissive (**D**). The references belong to others: analyse them, do not store or
    redistribute them, and rebuild independently. No permissively licensed, dependable font identifier or camera
    move classifier was found (**D**).
11. **Maintenance:** low if it stays a report generator.
12. **Priority:** 8.
13. **Smallest test:** run cut detection and audio onset detection on the library's own tote demo, where the true
    cut frames are known from the project file, and compare.

### 7.2 Every named feature

**Phase 3B**

| Feature | Class | Basis |
|---|---|---|
| Multi-layer reusable scenes | Requires a new component | A clip that draws a nested project. |
| Saved scene templates | Existing code can be extended | A list of bundled projects exists. Saving a selection as a scene does not. |
| Editable scene parameters | Requires a new component | A map from scene parameters to inner fields. |
| Scene duplication | Existing code can be extended | Clip duplicate exists and a scene clip would inherit it. |
| Scene insertion into existing projects | Requires a new component | A bundled project can only replace the current one today. |
| Product asset replacement | Existing code can be extended | Product image, logo and label art are fields of single clips today. |
| Linked effects | Requires a new component | ALDS zero repeats one zoom move on three clips by hand. |
| Shared timing controls | Requires a new component | Named events. |
| Scene-level sound synchronization | Requires a feasibility experiment | A script does it for one project. A general cue list is untested. |
| Scene-level camera controls | Requires a feasibility experiment | A transform around a nested scene is simple. Parallax between its layers needs a depth per layer. |

**Phase 3C**

| Feature | Class | Basis |
|---|---|---|
| Dolly movements | Existing code can be extended | The zoom move exists. Sideways travel does not. |
| Camera orbits | Existing code can be extended | 3D only. The can turns on its axis; the camera does not orbit. |
| Push-ins and pull-outs | Available now | On Label-Wrap Pack Shot, Water Drip Background and Impact Splash FX. Other presets do not have the fields. |
| Camera shake | Existing code can be extended | An upstream helper exists. No ALDS field uses it. |
| Whip pans | Requires a new component | Present only in the project branches. |
| Rack focus | Requires a feasibility experiment | Needs blur per layer by depth. Cost unknown. |
| Depth of field | Requires a feasibility experiment | As rack focus. Post-processing in headless Chrome is undocumented. |
| Speed ramps | Existing code can be extended | A clip has one constant speed. A ramp needs a time curve. |
| Parallax | Existing code can be extended | ALDS zero approximates it with different zoom amounts on its layers. |
| Light sweeps | Existing code can be extended | Glints and a spotlight exist. A sweep across a product image does not. |
| Bloom | Requires a feasibility experiment | A blurred glow is easy in 2D. True bloom needs post-processing. |
| Glows | Available now | In Brand Stage and Water Drip Background, as part of those presets. |
| Lens flares | Requires a new component | None exists. |
| Particles | Existing code can be extended | Drawn droplets with seeded paths exist. |
| Smoke | Requires a feasibility experiment | A noise-based layer may be enough. Simulation needs an external engine. |
| Mist | Requires a feasibility experiment | As smoke. |
| Condensation | Requires a feasibility experiment | Drops are drawn on a backdrop today. Nothing puts them on the product. |
| Liquid splashes | Available now as a drawn effect; a simulated splash requires an external engine | Impact Splash FX is drawn, with no simulation. |
| Glass refraction | Requires a feasibility experiment | Three.js transmission is untested here, including with alpha export. |
| Realistic reflections | Requires a feasibility experiment | Image-based lighting in three.js, unmeasured on the PC. |

**Phase 3D**

| Feature | Class | Basis |
|---|---|---|
| Direct video importing | Available now | Upload and a video clip with fit, in-point, speed, mute and volume. Clips are not conformed. |
| Google Flow footage workflows | Existing code can be extended | A Flow MP4 is an ordinary video clip. Nothing probes or conforms it. Not tested with a real Flow file. |
| Video overlays | Existing code can be extended | A video on a higher track covers the frame on black. Transparency does not pass through. |
| Motion tracking | Requires a feasibility experiment | An offline tool and a track file. |
| Object tracking | Requires a feasibility experiment | As above. |
| Anchor-point animation | Requires a new component | Leader-Line Callouts places its anchors with sliders. They do not follow a moving subject. |
| Masking | Existing code can be extended | Behind-Subject Type takes a mask image. Clips have no general mask. |
| Rotoscoping | Deferred | Hand rotoscoping needs an editor this tool should not become. Model-made masks are the route, after an experiment. |
| Background removal | Requires a feasibility experiment | An offline model. Mind the licence traps. |
| Depth-based compositing | Requires a feasibility experiment | Depth maps from an offline model. |
| Behind-subject animation | Available now | With a cutout the user supplies. Automatic cutouts need the experiment above. |
| Transparent foreground effects | Available now | Impact Splash FX. Alpha export measured in §1.3. |
| Before-and-after demonstrations | Available now for two still images; video needs the footage card | Dual-Layer Reveal wipes between two images, labelled BEFORE and AFTER by default. |

**Phase 3E**

| Feature | Class | Basis |
|---|---|---|
| Advanced kinetic typography | Existing code can be extended | Kinetic Headline. |
| Word-level captions | Requires a new component | Needs a transcript file with word times. |
| Phrase-level captions | Existing code can be extended | An upstream caption component exists. There is no ALDS preset. |
| 3D text | Deferred | Needs the 3D stage. The usual text helper can be captured before it is ready (**D**). |
| Depth-based typography | Available now | Behind-Subject Type, with a cutout. Depth maps need an experiment. |
| Animated subtitles | Requires a new component | The same transcript route as captions. |
| Voiceover synchronization | Requires a feasibility experiment | Offline transcription, then captions. Untested. |
| Audio waveform visualization | Requires a new component | Needs `@remotion/media-utils`, which is not installed. |
| Beat detection | Requires a feasibility experiment | Offline, writing a marker file. |
| Action-specific sound design | Available now for one spot; existing code can be extended | Seven stems made for ALDS zero by a script written for that spot. |
| Audio ducking | Requires a new component | A sound clip has a single volume value. |
| Loudness normalization | Requires a new component | ALDS zero's script mixes its own stems to a target. Nothing masters an export. |
| Audio synchronization | Available now | Export audio starts exactly on time (measured), and there is a placement rule. Cues per scene belong to 3B. |
| Reusable sound-effect collections | Available now | The 17-sound kit, rebuilt by script, in the Sound tab. |

**Phase 3F**

| Feature | Class | Basis |
|---|---|---|
| Beverage packaging | Available now | Can and slim can. |
| Perfume bottles | Requires a feasibility experiment | Glass and liquid. A candidate for the Blender test. |
| Cosmetic bottles | Requires a new component | A turned profile. Opaque plastic suits three.js. |
| Cosmetic tubes | Existing code can be extended | A straight tube with a lid exists. A squeezed tube does not. |
| Boxes | Requires a new component | |
| Pouches | Requires a new component | A soft form, probably an imported model. |
| Jars | Available now | Tin or jar with a lid, straight sides only. |
| Product model imports | Requires a feasibility experiment | Nothing loads a model today. |
| GLB and GLTF support | Requires a feasibility experiment | The loaders ship with three (**D**). Whether the bundler finds the decoder files is unverified. |
| Material customization | Existing code can be extended | Body, lid and rim colours today. |
| Realistic lighting | Requires a feasibility experiment | Image-based lighting on the PC's GPU. |
| Photorealistic shadows | Requires a feasibility experiment; path-traced quality requires an external engine | A soft contact shadow today. |
| Product turntables | Available now | Label-Wrap Pack Shot's spin. |
| Product assembly | Requires a new component | Needs models with named parts. |
| Exploded-view animations | Requires a new component | As assembly. |
| Product disassembly | Requires a new component | Assembly reversed. |
| Controlled product transformations | Deferred | Undefined until a real brief needs one. |
| Liquid simulations | Requires an external engine | Blender. Not recommended before the test in §6. |

**Phase 4A**

| Feature | Class | Basis |
|---|---|---|
| Natural-language editing | Requires a new component | Tools an assistant calls. The library should not embed a model. |
| Structured commercial briefs | Existing code can be extended | The demo commercials are built from a table in code. |
| Programmatic project creation | Available now | Projects are JSON. Code builds six, and a script renders any file. |
| AI-assisted scene selection | Requires a new component | Depends on 3B scenes and catalogue data. |
| Commercial storyboarding | Existing code can be extended | `render-project.mjs` writes an eight-frame sheet of a finished render. |
| Automated timeline assembly | Existing code can be extended | The demo builder places shots and transitions. |
| Creative variations | Requires a new component | A variant runner. |
| Alternative hooks | Requires a new component | Variants as data, as in two of the branches. |
| Automatic quality checks | Existing code can be extended | Blank-frame, missing-media, project-file and audio-start checks exist. Layout checks do not. |
| Agent-accessible rendering interfaces | Available now from the command line | `render-project.mjs`. A tool server would be a new component. |
| Structured project manifests | Existing code can be extended | The project file exists. It has no published schema and no version field. |
| Editable AI-generated outputs | Available now | Any valid project file opens in the editor, whoever wrote it. |

**Phase 4B**

| Feature | Class | Basis |
|---|---|---|
| Reference video importing | Existing code can be extended | Video upload exists. Analysis does not. The owner needs the right to analyse the file. |
| Shot boundary detection | Requires a feasibility experiment | PySceneDetect or system ffmpeg. |
| Camera movement analysis | Requires a feasibility experiment | Geometry from optical flow. No classifier. |
| Motion analysis | Requires a feasibility experiment | As above. |
| Typography analysis | Requires a feasibility experiment | Text boxes and their timing by OCR. Font identification is not recommended. |
| Transition identification | Requires a feasibility experiment | |
| Timing analysis | Requires a feasibility experiment | Follows from cuts and onsets. |
| Sound-design analysis | Requires a feasibility experiment | Onsets and loudness can be measured. Naming sounds cannot. |
| Technique classification | Not recommended as automation | Keep it a person's judgement, recorded in the catalogue. |
| Matching references to existing presets | Available now by hand; automatic matching deferred | Each reference records the preset it informs and what covers it. |
| Identifying missing motion techniques | Available now by hand; automatic deferred | The catalogue marks coverage. |
| Independent reconstruction planning | Existing code can be extended | The Phase 2 pilots did this by hand. |

---

## 8. Prioritised development roadmap

| Order | Work | Why at this point | Gate |
|---|---|---|---|
| 0 | Run Phase 3A and 3A.1 on the PC (§11.7), play one export on a phone, and listen once | Everything since Phase 2 is unverified on Windows and unheard. | Results recorded. Any failure fixed before new work. |
| 1 | Phase 3B core (§9) | Turns the one hand-built spot into a reusable unit. Camera, sound and assistant work all build on it. | Scene pictures match the original; sounds land on their events. |
| 2 | Sound basics from 3E: fades and ducking, the cue helper, a mastering script, one loudness default | Three projects each rebuilt these. The measured foundation exists. | A mastered file meets its target on a second meter. |
| 2 | Footage card from 3D | Unblocks Flow footage, alpha clips and Blender frames. | One 9:16 spot with real footage exports correctly. |
| 3 | Schema and `check-project` from 4A | Cheap, and they make every later phase safer. | An assistant-written project passes and renders. |
| 3 | 2D camera fields from 3C | They serve every preset. | Time and memory measured on the PC. |
| 4 | The Blender test and a three.js lighting test, side by side (§6) | Decides the engine for 3F. | The owner chooses from measured pictures and times. |
| 5 | 3F shapes for the next real product | Driven by a real brief. | |
| 6 | Captions and counters (3E); model-based footage tools (3D) | Each needs an offline tool timed on the PC first. | |
| 7 | A director (4A), then reference analysis (4B) | They depend on scenes, the schema and the checks. | |

The Remotion upgrade is a separate change, to be made when the PC is available (§4).

**Step 0 on the PC.** None of this has run on Windows. The procedure is in §11.7. It was rewritten in
Phase 3A.1 as two passes: the first in a separate clone with `--no-write`, which changes no record and nothing
in the everyday checkout; the second, after the results have been reviewed, records the PC's results. The
commands first printed here had the first run replace the two Linux records.

---

## 9. Recommended Phase 3B scope

**Goal.** ALDS zero becomes one scene that can be dropped into any project, pointed at another product and
retimed, with sound that follows the picture.

**In scope**

1. **A scene file.** It reuses the project's tracks and clips unchanged and adds four things: a version, a list of
   parameters, a list of named events, and a list of sound cues.
2. **A scene clip.** One timeline clip that draws a scene through the existing composition. It gives the scene a
   position, scale, opacity, start, trim and one camera move over all its layers.
3. **Parameters.** A scene names a few fields, such as *Label art*, *Body colour* and *Zoom amount*, and maps each
   to fields of its inner clips. They appear in the inspector like the fields of any preset.
4. **Events and cues.** Named frames worked out from the parameters, such as `spin-end`, `push-peak`, `hit` and
   `glint-1`. A cue places a sound so that its anchor (§11.4) lands on an event. Changing a parameter moves
   picture and sound together.
5. **Insert and detach.** *Insert scene at playhead*, and *Detach*, which turns a scene clip back into ordinary
   tracks for free editing.
6. **Checks.** The pre-flight, the WebGL policy and Import look inside scenes.
7. **Proof.** ALDS zero as a scene; a second product from the same scene with a different label and colours; both
   inserted into one project; rendered and measured as in §1.3.

**Out of scope for 3B.** A scene browser beyond a simple list; scenes inside scenes; depth and parallax controls
per layer; new sound synthesis; any 3D or Blender work; an interface for writing events and cues (edit the file
first).

**Order of work.** The format and the scene clip from the terminal first, with no interface, measured against the
current project. Then insert and detach in the editor.

**Why a nested clip and not copied clips.** A scene copied into the timeline stops being a scene the moment it is
inserted. Parameters, shared timing and a scene camera then have nothing to attach to. The price of nesting is
that inner clips are edited through parameters until the scene is detached.

**Strongest counterargument.** There is one real scene to learn from, so the format may fit ALDS zero and little
else. To reduce that risk, build a second scene from a different kind of shot (one from the six demos) before the
format is fixed, and keep the version field so the format can change.

**What would change this recommendation.** If a nested scene does not reproduce the original frames within
encoding noise, loses its sound, or costs much more render time, fall back to copying clips into the timeline with
a shared group tag. Two details are known in advance and must be handled (**R**): the composition wraps retimed
clips in a freeze that silences sound, so a scene clip with sound cannot use that path; and the WebGL policy
identifies 3D renders by card id, so it has to look inside scenes.

**Confidence.** Medium. The rendering side follows from how the composition works (**I**); none of it has been
run.

**Added in Phase 3A.1.** The owner's directions for this plan are recorded as proposals in §11.8, each with the
evidence that bears on it. Two findings of that pass change details above: a comparison with the original
frames is exact only for one-tab renders (§11.3), and inserted clips must be given fresh ids at insertion
(§11.1).

---

## 10. Outstanding risks and decisions

### Risks

1. **Windows.** Nothing added since Phase 2 has run on the PC. Since Phase 3A.1 every output is put in place by
   renaming a finished file or folder, and the audio correction is a copy followed by a rename (**R**). Windows
   refuses to replace a file that another program holds open. The code waits and then falls back (§11.6,
   item 1); that path is tested by simulation and has never met a real lock. §11.7 covers it.
2. **Nobody has listened.** Timing and level can be right while a sound is wrong for its picture. Listen on a
   phone speaker and on headphones before any client delivery.
3. **Phone playback of MP4 exports.** The Workbench exports with Remotion's defaults. Four exports measured here
   (**M**): H.264 High, level 4.0 at full size, full-range `yuvj420p`, AAC at about 317 kb/s, few keyframes (one in
   a 4-second file; four in a 20-second file, up to 4.7 s apart), video peaks between 1.3 and 7.7 Mb/s in any
   one-second window, and the index at the start of the file. The trailer branch records that a film made with
   the same defaults "would not play once downloaded" on the owner's phone, and attributes it to bitrate peaks of
   26 Mb/s (above the limit of level 4.0), keyframes up to 8 s apart and AAC at about 330 kb/s (**R**, commit
   `357b942` on `claude/busy-heisenberg-uldpns`). The exports measured here stay far below that bitrate but share
   the sparse keyframes and the audio bitrate. Whether they play on the phone is untested. The test is to download
   one export to the phone and play it. If it fails, Remotion's command line has options for keyframe interval,
   bitrate cap and audio bitrate (**D**), so the fix would be export arguments with no second encode. Nothing was
   changed in Phase 3A because no failure was shown with this library's exports and a change would alter every
   export.
4. **Players that ignore MP4 edit lists** would still play sound 43 ms late. None was tested.
5. **Stale `render-verified` records.** A record is not tied to the source it described (§4).
6. **The sound kit's licence chain** rests on earshot's credits for the Freesound and Kenney recordings.
7. **Remotion licence.** Fine for an individual or a team of up to three. It changes if the business grows or a
   client runs the project.
8. **Software WebGL here, a GPU on the PC.** 3D pictures can differ slightly. The two newest presets' records were
   made on Linux.
9. **Development dependencies.** `npm ci` in `workbench` reports 14 advisories (5 moderate, 7 high, 2 critical) on
   `main` as well as on this branch (**M**). They were not analysed one by one and nothing was upgraded, because
   broad upgrades are outside this phase. The tool runs locally and is not deployed.

### Decisions for the owner

| # | Decision | Recommendation |
|---|---|---|
| 1 | Scenes as a nested clip, or as clips copied into the timeline | Nested, with detach (§9). |
| 2 | One house loudness target. The projects used −14 LUFS; ALDS zero uses −15. | −14 LUFS with a −1 dBTP ceiling as the default, adjustable per export. Confirm by listening. |
| 3 | The licence of any future Blender scripts | Decide only if the test in §6 supports Blender. If it does, keep those scripts in their own folder under a GPL-compatible licence, apart from the Apache-2.0 code. |
| 4 | Upgrading Remotion to 4.0.531 or later | After Step 0, on the PC, as its own change. |
| 5 | Phone-safe export arguments | Test one export on the phone first (risk 3). |
| 6 | `docs/SOURCE_AND_LICENSE_POLICY.md`, which `CLAUDE.md` cites and which does not exist | Write a short one from the rules in `alds/NOTICE.md`, or remove the reference. Until then `NOTICE.md` serves as the policy. |
| 7 | The three project branches | Leave them unmerged. They hold project branding and audio that cannot be redistributed. |
| 8 | The first product type for 3F | Choose it from the next real brief. |
| 9 | Two project files with the same name (§11.1) | Keep the refusal and `--name`. Switch to automatic unique output names only if same-named projects are often rendered side by side, because that changes every output path. |
| 10 | The first cue anchors (§11.4) | Enter all 17 sounds as measured, by the loudest 5 ms. Approve or move each by ear on the PC before a cue relies on it. |
| 11 | When the PC's results replace the Linux records (§11.7) | Only in the second pass, after the first has been reviewed. |

---

## 11. Phase 3A.1: reliability pass

*29 and 30 December 2026 · commits `e26c41f`, `6a6bc8c`, `ae1b8d9`, `87f9efb`, `30e529e` and the one that added
this section, on the same branch · no change to presets, defaults, loudness, the Remotion version or any
dependency. A correction made after the owner's review of this section is in §11.9; it changed item 1 of §11.6
and checks 2, 4 and 6 of §11.7.*

The owner's review of Phase 3A named three defects and doubted one statement. Each defect was reproduced here on
commit `8b246b2` before anything was changed, and each fix began with a test that failed. The doubted statement
was checked against the files and was wrong. Two more problems surfaced on the way (rows 6 and 7 below).
Everything ran in the Linux container described at the top (**M** unless marked). **Nothing in this section ran
on Windows or macOS, and nothing was listened to.**

| Status | What it covers |
|---|---|
| Implemented and verified here | Rows 1 to 5 of §11.1: by tests, and by repeating each failure with the real renderer. |
| Implemented, partly verified | How Windows behaves when another program holds a file open (§11.6, item 1). Simulated in tests; never run on Windows. |
| Documented only | The cue metadata of §11.4: a recommended structure, with no file and no reader. Remotion's dot rule (row 6) is explained to the user, not removed. |
| Deferred | The Windows pass (§11.7) and every item of §11.8. |

### 11.1 Defects confirmed and fixed

| # | What was wrong, as reproduced | What changed |
|---|---|---|
| 1 | **Clips or tracks that share an id.** A project with two clips of one id was accepted by Import and when the browser's saved project was reopened. Clicking the second clip selected the first, an edit went to the first, and deleting one removed every clip with that id, in one track or across tracks. Deleting one of two tracks that shared an id removed both. | The project reader gives each clip and track an id of its own. The first holder keeps the id. Later ones become `<id>-2`, `<id>-3` and so on, never an id used anywhere else in the file. A missing id becomes `clip-N` or `track-N`. No clip or track is dropped. Ids that were already unique are not touched, so a valid project saves and loads unchanged. The editor lists what was renamed. On reopening, the saved project as it was is first kept under a second browser key (`shotcraft-workbench-project-v1-before-id-repair`). |
| 2 | **A render destroyed the output it was about to replace.** A PNG-sequence render deleted the existing folder before it had a render slot, so a refused render left nothing: 60 frames before, none after. The same render killed at frame 20 left 21 new frames and none of the 60. An MP4 render killed as it began writing left the previous MP4 (418 849 bytes) as 48 bytes that no player opens. | Every render works in a folder of its own beside the output, `<output>-rendering/`. The finished file or folder moves to the final name only after the render and, for an MP4, the audio correction have succeeded. A render that is refused, fails, is interrupted or is killed leaves the previous output as it was. |
| 3 | **Two jobs shared temporary files.** Settings and outputs were named after the project file's name alone, so `clientA/promo.json` and `clientB/promo.json` shared them. Started together, the first job rendered with the second project's settings. | The working folder is also the claim on the output. A second job for the same output is refused at once; the message names the job that holds it and its project file, and offers `--name=<output name>`. Settings, contact sheet and staged output are inside the job's folder. A job removes only a folder it still owns. What a dead job left is removed by the next render in that directory. A folder with no record of a job is never touched. |
| 4 | **Preparation steps were not checked.** If building the card index (`gen-index`) or copying `workbench/public` failed, `render-project.mjs`, `render-commercials.mjs`, `verify-presets.mjs` and `verify-audio-sync.mjs` carried on. | Each step is checked in those four scripts. The job stops before rendering and prints the reason. |
| 5 | **A failed audio correction left the MP4 half corrected.** The four header numbers were written into the export one by one. With the second write failing, the first stayed in the file while the message said it was not corrected. A second attempt then found "nothing to correct", so the file kept a shifted sound start with unchanged lengths. A write that stored only part of a number went unnoticed. | The export is never opened for writing. A copy beside it receives the four numbers and is flushed and closed. The copy is compared with the export byte for byte (it may differ in those numbers and nowhere else) and read back as a corrected file. One rename then replaces the export. Any failure removes the copy; the export stays exactly as rendered and the message says so. The measured 2048-sample correction, the version and sample-rate guards, `ALDS_AUDIO_SYNC=off` and the files that are never touched (ProRes, MP3, already corrected AAC) are as before. Nothing is re-encoded. |
| 6 | **Found here: a dot in a PNG-sequence path.** Remotion's command line refuses a PNG-sequence output whose path contains a dot anywhere ("cannot have an extension"; `@remotion/cli` 4.0.484, **R**). A checkout under a folder such as `C:\Users\first.last\` could never render a PNG sequence from the terminal. | It is Remotion's rule, so it is not fixed. `render-project.mjs` now stops before rendering and explains it. The Workbench export is not affected: it passes a relative path that it builds without dots (**R**; not run in such a folder). |
| 7 | **Found here: two Phase 3A statements were too strong.** "To the sample" in §1.3, and "the kit's manifest already holds that moment" in §3.2. | Both corrected in place. Details in §11.3 and §11.4. |

Design choices the owner may want to change:

- **Output names are unchanged.** Two projects with the same file name still share an output name. The second is
  refused while the first runs, and replaces it if run afterwards. `--name=<name>` separates them. Automatic unique
  names (a hash in the name) would have protected them without a flag but would have changed every existing output
  path, so they were not introduced.
- **Ids are repaired, not rejected.** Repair is safe here because nothing in a project refers to a clip by its id
  (**R**), and it keeps a client's project usable. A project that cannot be read at all is still rejected before
  the editor changes, as before.
- **No new dependency and no new service.** The protection is two small modules,
  `workbench/scripts/render-output.mjs` and `replace-file.mjs`, built on folders and renames.

### 11.2 Regression tests and checks

| Check | Phase 3A | Phase 3A.1 |
|---|---|---|
| `test:alds` | 71 of 71 | 88 of 88 |
| `test:platform` | 36 of 36 | 72 of 72 |
| `test:themes`; `test:legacy` | 11 of 11; 6 of 6 | same |
| Root `npm test`; `test_sfx_source.py` | 23 of 23; 12 of 12 | same |
| `tsc -b` and `vite build` in `workbench`; `tsc --noEmit` in `template` | pass | pass |
| Gallery drift | none | none |
| GitHub's five jobs | pass | Recorded in the pull request for its head commit. It is not written here, because writing it would make a new commit. |

53 tests were added: 11 for ids, 36 for render outputs (25 in the new `workbench/scripts/test-render-output.mjs`,
which `test:platform` now also runs, and 11 in `test-platform.mjs`) and 6 for the audio correction. Each test
written for a fix failed on the code before that fix.

To check that the tests notice mistakes, the new code was then broken on purpose, one change at a time:
16 changes to the audio correction and 25 to the output protection, such as "the numbers are written into the
export itself", "a failed render is published" or "a running job's folder counts as abandoned". The first round
left four unnoticed, all on rare failure paths: a working copy that ends up longer than the export; a
PNG-sequence swap whose second step fails, in two variants; and a render that reports success without an output.
Each now has a test, and all 41 changes make at least one test fail.

- **Render outputs.** The real `render-project.mjs` and `verify-audio-sync.mjs` run as child processes against a
  stand-in renderer that enforces Remotion's dot rule. Jobs are really refused, failed, killed and interrupted.
- **Audio.** Node's own file functions are made to fail: at each of the four writes, with a partial write, an empty
  write, a failed copy, a copy cut short, a failed flush, a failed close, a write that stores other bytes or lands
  elsewhere, a copy that cannot be read back, and a rename that fails briefly, lastingly or for another reason.

The eight output cases named in the review, and the tests that cover them (names shortened):

| Case | Test |
|---|---|
| 1. Same file name in different folders | "same file name in two folders: each render uses its own settings, and the second is refused while the first is under way"; "--name gives a render its own output" |
| 2. Simultaneous requests | "simultaneous requests for one output: one renders, the others are refused by name" |
| 3. Slot refusal | "a render that is refused its slot leaves the existing PNG sequence, MP4 and sheet exactly as they were" |
| 4. Failed render | "a failed render leaves the previous MP4, its sheet and the previous PNG sequence untouched"; "a render that ends without an output is reported as a failure, and the previous output stays" |
| 5. Interrupted render | "a killed render leaves the previous outputs untouched, and the next render removes what it left"; "Ctrl-C during a render leaves the previous output untouched and nothing behind" |
| 6. Existing PNG sequences | Cases 3 to 5; "a finished PNG sequence replaces the previous one completely, including frames the new render does not have"; "a new sequence that cannot be moved into place never costs the previous one" |
| 7. Temporary resources | "what a dead job left is removed by the next claim in that folder; what a live job holds, or what is not a job's, is not"; "a job whose folder was taken over neither publishes nor cleans up there"; "a dead job's folder that is still in use is reported as that, and removed once it can be" |
| 8. Successful replacement | "a successful render replaces the previous MP4 and sheet, and the published file is the one with the corrected audio start" |

In a browser, against the built editor: a project with shared ids was imported, then each clip was selected,
edited, deleted and restored with undo, and the page was reloaded. Every action reached one clip.

### 11.3 Renders and measurements repeated

All at 30 fps. Times are for the whole command and are single runs.

| # | Render | Result | Phase 3A |
|---|---|---|---|
| 1 | The six demo commercials at draft size (`render-commercials.mjs --scale=0.5`) | All six finished and were published from their own working folders, each with *Audio start aligned*. 251 s. | `tote` only, 26 s |
| 2 | ALDS zero at full size, seven sound stems (`render-project.mjs`) | H.264 High, 1080×1920, 120 frames; AAC-LC 48 kHz stereo; 3 568 619 bytes; 152 s. **Byte-identical to the Phase 3A file.** Each of the seven stems is found exactly where Remotion places it, which is within 16 samples (0.33 ms) of its clip's frame. Read without the edit list, every stem is 2048 samples late. −15.2 LUFS, true peak −1.1 dBTP. The picture brightens at frame 59. | 190 s |
| 3 | Water Drip Background alone | H.264, 1080×1920, 120 frames, 2.3 MB, 69 s. Not byte-identical: see the note below. | 87 s |
| 4 | Impact Splash over Water Drip with the kit's `impact.wav` and `glint.wav` | 75 frames, 1.8 MB, 46 s. Both sounds found exactly where Remotion places them, 16 samples from their frame. The decoded sound is identical to Phase 3A's. Peak −7.2 dBFS. | 62 s |
| 5 | Impact Splash FX as ProRes 4444 | `yuva444p12le`, 75 frames, 86 MB, 12 s. **Byte-identical.** | 14 s |
| 6 | Impact Splash FX as a PNG sequence | 75 RGBA files, 18.6 MB, 6 s. **All 75 byte-identical.** Alpha is 0 on frames 0 and 74 and spans 0 to 255 on frame 13. On frames 0, 13, 41 and 74 the two formats agree within 1/255 in alpha and 2/255 in colour. | 8 s |
| 7 | A still (`--format=still --frame=13`) | PNG, 1080×1920, same size in bytes as before. 4 s. | |
| 8 | All 16 presets (`verify-presets.mjs --no-write`) | 16 of 16 pass. 514 s. The record was not changed. | Existing records were relied on. |
| 9 | Audio start (`verify-audio-sync.mjs`) | MP4: 2048 samples late before the correction, on its frames after it. ProRes with PCM: on its frames. 16 s. Run with `--no-write` and once writing: only the date in the record changed, and that was not committed. | Same values |
| 10 | The Workbench's own export, ALDS zero at draft size, through the export API | Done in 108 s; *Audio start aligned*; while it rendered only `<name>.mp4-rendering` existed. **Byte-identical to the Phase 3A exports.** | 117 s |

Rows 2 to 6 each replaced an output left by Phase 3A. The earlier file or folder stayed in place until the new one
was complete.

**"To the sample" was too strong.** Remotion writes each sound's start into its mix as whole milliseconds
(**R**, `@remotion/renderer`, `stringify-ffmpeg-filter.js`). At 30 fps a clip that starts on a frame not divisible
by 3 therefore plays 16 samples (0.33 ms) early or late. That is 1 % of a frame and predates this work. §1.3 now
says so.

**Water Drip is not bit-identical from run to run when it renders in several browser tabs (found here).** Two
renders with the same code, minutes apart, in four tabs: 118 of 120 frames differ. The differences are small:
about 12 % of colour values differ, the largest by 36 of 255, median PSNR 51 dB. The Phase 3A render differs from
this pass's by the same amount, and so does a one-tab render from a four-tab one. Two renders in one tab
(`--concurrency=1`) are byte-identical. ALDS zero contains the same preset and renders in one tab under the WebGL
policy, which is why row 2 could match exactly. The preset computes every value from the frame number and draws
with SVG blur filters (**R**), so the differences arise inside Chrome when frames are spread over tabs (**I**);
that was not investigated further. Consequence for Phase 3B: "the scene reproduces the original frames" can be
tested exactly only in one tab; a several-tab comparison needs a tolerance.

### 11.4 Sound cue metadata

**Correction.** §3.2 said the kit's manifest holds each sound's loudest moment. It does not.
`alds/public/sfx/film/manifest.json`, which earshot writes, has these fields per sound: `name`, `file`, `files`,
`sound`, `dur_s`, `lufs_max`, `loop`, `ok`, `member`. `lufs_max` is a loudness level; recomputed from the files it
matches within 0.1 LU. It is not a time. The notes beside custom sounds hold no position either. The only timing
figures were a README column copied from earshot's output and a table in the evidence document. Neither can be read
by a program, and for `riser` the README figure (44 frames) lay beyond every measurement of the shipped file (41.0
to 43.3).

**What was measured.** `alds/docs/evidence/phase3a1/measure-sfx-timing.py` (numpy only, writes nothing) reads the
17 shipped files and reports four positions for each. The table is in
[evidence/sfx-earshot.md](evidence/sfx-earshot.md), section 6. The README column now follows one stated
definition, the loudest 5 ms; four entries moved by one frame. `manifest.json` was not changed.

**Sample peak and perceived timing are different things.**

- A **waveform sample peak** is the one largest sample. It is exact and repeatable. It says little about hearing:
  it lasts 1/48000 s and can sit on a spike away from the body of the sound. In `success` it comes 2.7 frames after
  the click. In `riser` it comes 1.6 frames before the loudest stretch.
- **Perceived loudness timing** is where a listener places the event. The loudest short window of energy or
  loudness comes closer to it than a sample peak does, but the answer depends on the window and the weighting: the
  5 ms figure and the K-weighted 50 ms figure differ by up to 0.8 frame here. For a sound that builds, a listener
  can place the event nearer its onset than its maximum (**I**); in `hit`, `impact`, `sting` and `logo` the onset
  comes 3.5 to 13 frames before the maximum. No measurement settles this. It takes a person listening against the
  picture.

The three peak measures agree within one frame for 14 of the 17 sounds and spread 1.1 frames for `logo`, 2.3 for
`riser` and 2.7 for `success`.

**Recommended structure (not built).** One small file per sound folder, written by ALDS tooling and kept beside
earshot's manifest, never inside it: `make-sfx.mjs` replaces `manifest.json` on every run, and that file is the
record of where the kit came from. Suggested name: `cues.json`. The values below are the real measurement of the
shipped `impact.wav`.

```json
{
  "version": 1,
  "sounds": {
    "impact": {
      "file": "impact.wav",
      "sha256": "3ea5e91a14fe90772436fec562b95aaa8b034fb98ce59b6b3c782f39acf5fb6c",
      "sampleRate": 48000,
      "anchorSample": 12264,
      "anchorSeconds": 0.2555,
      "method": "loudest-5ms",
      "status": "measured"
    }
  }
}
```

| Field | Holds | Rule for a reader |
|---|---|---|
| `version` | Metadata version: a whole number, starting at 1. | Refuse a version it does not know. A change in what a method means is a new version. |
| The key under `sounds` | Sound identifier: the name the Sound tab shows and a cue refers to. | |
| `file`, `sha256` | The file the anchor was measured in, and its SHA-256. | Recompute the hash. If it differs the anchor is stale: do not place by it, and say that the file changed. The kit is byte-identical between runs on one machine only (evidence, section 3), so a kit remade elsewhere is expected to need new anchors. |
| `sampleRate` | The file's sample rate in Hz. | Must equal the rate in the file. |
| `anchorSample` | Cue anchor: samples from the start of the file to the moment that should meet the picture. This is the value of record. | A whole number inside the file. |
| `anchorSeconds` | The same position in seconds, for people. | Must equal `anchorSample / sampleRate`. Refuse a file in which they disagree. |
| `method` | How the anchor was found: `sample-peak`, `loudest-5ms`, `loudest-50ms-k`, `onset-30db` (the four the evidence script computes) or `by-ear`. | Refuse an unknown method; do not guess. |
| `status` | `measured` or `approved`. | `approved` requires `approvedBy` and `approvedOn`. An approval belongs to one `sha256`: when the file changes, the entry is `measured` again. No script ever sets `approved`. |

How a cue helper would use it (**I**): clip start = event frame − `anchorSample / sampleRate × fps`, rounded to a
frame, with the remainder reported. Three errors add up and should be shown, not hidden: the definition of the
anchor (above); whole-frame clip starts, up to 16.7 ms at 30 fps; and Remotion's whole-millisecond starts, up to
0.5 ms.

Why samples: the anchor then does not depend on the project's frame rate, it is exact, and it is the unit of
`alds/catalog/audio-sync.json`.

Open for Phase 3B planning:

- Which method the first anchors use. Suggested: enter every sound as `measured` with `loudest-5ms`, and let the
  owner move and approve them by ear on the PC.
- Whether placement finer than a frame is wanted. A sound clip trims in whole frames today.
- ALDS zero's seven stems need no anchors: `build-sfx.py` works out each action's time from the clip settings and
  synthesises the sound at that time inside its stem (**R**). Those times exist only inside the script. Turning
  them into data is what "named motion events" in §11.8 means.

### 11.5 Cost of the protections

**Time.**

- The same small project (360×640, 300 frames) rendered three times with the old and the new `render-project.mjs`:
  MP4 in 7.96, 7.76 and 7.92 s before, 7.66, 7.82 and 7.88 s after. PNG sequence in 8.51 and 8.63 s before, 8.34
  and 8.63 s after. No measurable difference.
- The full-size renders of §11.3 were all shorter than in Phase 3A. ALDS zero took 152 s, and 178 s in one more
  run with the final code (byte-identical again), against 190 s. These are single runs on a shared machine, hours
  apart, so the difference says only that nothing became slower.
- The audio correction (copy, write, flush, compare, rename) took 10 ms for the 3.6 MB ALDS zero export, 0.15 s
  for 100 MB and 1.4 s for 1 GB, on Linux (ext4).
- Claiming an output is one folder and one small file. Publishing is one rename for a file and two for a folder.

**Storage.**

- While a render runs, the previous output stays in place and the new one is written beside it, so the folder
  briefly holds both. Measured peaks: +3.6 MB for ALDS zero, +86 MB for the 2.5 s ProRes overlay, +18.6 MB for
  its PNG sequence. Before this pass an MP4 or ProRes file was overwritten in place and a PNG folder was deleted
  first.
- An MP4 also needs its own size once more for a moment, for the copy that receives the correction.
- At 34 MB per second of ProRes 4444 (§5), replacing a 30-second overlay needs about 2 GB free (**I**).
- Working folders are removed on success, failure, refusal and Ctrl-C. After a kill or a crash the folder stays,
  with whatever had been rendered, until the next render in that directory removes it.
- The repository grew by text only: 22 files changed. Tests gained about 1 550 lines, other code about 790 (110
  removed), documentation and the evidence script about 650. In `workbench/package.json` one line changed: the
  `test:platform` script also runs the new test file. No dependency and no lockfile changed.

### 11.6 Remaining limitations

1. **Windows and macOS were not run.** On Windows a file that another program holds open cannot be replaced. The
   code waits out a short lock (nine attempts over two seconds). If the lock lasts, the old output stays and the
   finished render is saved beside it as `<name>.new.<ext>` (a folder as `<name>.new`), or under the next free
   name `<name>.new-2.<ext>`, `<name>.new-3.<ext>` … when that one is taken (§11.9), with a message; an MP4
   whose corrected copy cannot be put in place stays as rendered, 42.7 ms late, and says so. All of this is
   simulated in tests and has never met a real lock. Unknown as well: moving a folder into place while Explorer,
   an antivirus scanner or a sync client holds a file in it.
2. **Five process-level tests are skipped on Windows**, because they need POSIX process groups or the POSIX
   stand-ins for ffmpeg: a killed render, Ctrl-C, replacement with corrected audio, contact sheets, and a second
   `verify-audio-sync` run. §11.7 covers them by hand.
3. **A killed job leaves its working folder** until the next render in that directory. Ctrl-C cleans up at once
   in `render-project.mjs` only; the three batch scripts leave the folder for their next run. A job counts as
   running while its first process lives. If only that process is ended and the renderer it started keeps going
   (*End task* in the Windows Task Manager does this), the next render of that output is refused on Windows until
   the renderer has finished, with a message that says so (**I**; tested by simulation). On Linux and macOS it
   starts beside the leftover renderer, whose frames are discarded.
4. **Claims are per machine.** A working folder made by another computer, on a shared or network drive, is never
   removed automatically, because that computer's process cannot be checked. The message says how to clear it.
5. **Replacing a folder takes two renames.** The old PNG sequence is moved aside and the new one moved in. A crash
   exactly between the two leaves the old sequence inside the working folder, and the next render of that output
   puts it back first (tested). None of the three systems can replace a folder in one step.
6. **Disk room** for the old and the new output is needed until the swap (§11.5).
7. **PNG sequences from the terminal need a path without dots** (§11.1, row 6).
8. **`verify-audio-sync.mjs` writes its three probe files in place**, under one claim for the whole run. They are
   scratch measurements. `verify-pilot-exports.mjs` was not changed: it exports through the Workbench, which is
   protected, and its own call of `gen-index` is still unchecked.
9. **Id repair goes by position.** The first clip in the file keeps a shared id. Nothing refers to a clip by id
   today (**R**), so no reference can end up pointing at the wrong one. A scene format that adds such references
   (§9) must settle this itself. The repaired ids are in the editor at once; a project file on disk changes only
   when it is exported again.
10. **Water Drip varies slightly between several-tab renders** (§11.3). Harmless to the eye; it limits exact
    comparisons.
11. **Unchanged from Phase 3A:** nobody has listened; no export has been played on a phone; no player that
    ignores edit lists was tested (§10).

### 11.7 First verification on Windows

This replaces Step 0 of §8 with two passes. **The first pass changes nothing the PC already has**: not the
existing checkout, not its records, not the project saved in the browser. The second pass records results, and
happens only after the first has been reviewed.

Why a separate clone and `--no-write`:

- The existing checkout keeps its branch, its `node_modules`, its outputs and its records.
- `verify-presets.mjs` and `verify-audio-sync.mjs` are the two commands that write records. With `--no-write`
  they measure and print, and `alds/catalog/verification.json` and `audio-sync.json` stay as committed. The other
  commands below write only into ignored folders. `git status` therefore stays empty.
- The editor's saved project belongs to the address the Workbench is opened at. Opened on its usual port from the
  new clone, it would load the project saved by the everyday Workbench, and since §11.1 it would rename shared
  ids in it. Use another port, as shown.

One-time setup is in the README (Windows): Developer Mode, Git, Node.js 22, ffmpeg. Clone into a folder with no
dot in its path and outside OneDrive. The clone needs about 1 GB with its packages, and the first render
downloads Remotion's browser. Do not render in the everyday checkout at the same time: the render queue is shared
by every checkout on the machine.

**First pass.** PowerShell:

```powershell
git clone -c core.symlinks=true --branch claude/zealous-davinci-ajhnrm --single-branch https://github.com/alds-stack/ALDS-Commercial-Motion-Library.git C:\dev\alds-verify-3a1
cd C:\dev\alds-verify-3a1
git rev-parse --short HEAD
cd workbench
npm ci
cd ..
npm --prefix workbench run test:themes
npm --prefix workbench run test:platform
npm --prefix workbench run test:legacy
npm --prefix workbench run test:alds
node alds/scripts/verify-audio-sync.mjs --no-write
node alds/scripts/verify-presets.mjs --no-write --only alds-bg-water-drip,alds-fx-impact-splash
node alds/scripts/render-project.mjs alds/projects/alds-zero-can-spin.json
node alds/scripts/render-project.mjs alds/docs/evidence/phase3a/impact-splash.json --format=prores
node alds/scripts/render-project.mjs alds/docs/evidence/phase3a/impact-splash.json --format=png-seq
git status --short
```

What Linux gave, for comparison (**I** as an expectation for Windows): `test:themes` 11, `test:legacy` 6 and
`test:alds` 88 pass; `test:platform` runs 72, of which 5 are skipped on Windows; the audio check prints MP4 clicks
"2048 samples … late", the other two lines "on their frames", and "--no-write: the record was not updated."; both
presets pass; `git status --short` prints nothing. If a command fails, send its output back as it is. Nothing
needs fixing on the PC.

Then six checks by hand, in `C:\dev\alds-verify-3a1`. They are what no test covers on Windows. In every case
`alds\out\projects\alds-zero-can-spin.mp4` must remain a file that plays.

| # | Do | Expected |
|---|---|---|
| 1 | Run the ALDS zero render a second time. | The MP4 and its sheet are replaced. No `…-rendering` folder remains. |
| 2 | Open the MP4 in the Windows media player, leave it open, and render again. | Either the file is replaced, or the run ends with "… could not be replaced … so it is unchanged. The finished render was kept as …`alds-zero-can-spin.new.mp4`", and the open file keeps playing. Repeat it with the player still open: the second render is kept as `alds-zero-can-spin.new-2.mp4` and the first kept file is unchanged (§11.9). |
| 3 | Start the render and press Ctrl-C after a few frames. | The earlier MP4 is unchanged. The working folder is gone. |
| 4 | Paste the block below the table. It starts the render, waits, and ends that one render. | It prints `SUCCESS: The process with PID … has been terminated` for the render and for each process it had started. The earlier MP4 is unchanged. `alds-zero-can-spin.mp4-rendering` remains. The next render removes it and finishes. |
| 5 | Start the same render in two terminals. | The second stops at once with "Another render is writing …" and names the first. |
| 6 | Open one frame of the PNG sequence in the Photos app, leave it open, and run the PNG-sequence render again. | The folder is replaced, or it is kept as it was and the new one is saved beside it as `impact-splash-alpha-png.new` (a second time: `impact-splash-alpha-png.new-2`). |

For check 4. The block starts the render itself and keeps its process id, then ends that process and the
processes it started (the renderer, its browser and ffmpeg), and nothing else. Run it in
`C:\dev\alds-verify-3a1`:

```powershell
$render = Start-Process node -ArgumentList 'alds/scripts/render-project.mjs','alds/projects/alds-zero-can-spin.json' -PassThru -NoNewWindow
while (-not $render.HasExited -and -not (Test-Path 'alds\out\projects\alds-zero-can-spin.mp4-rendering')) { Start-Sleep -Milliseconds 200 }
Start-Sleep -Seconds 20
if ($render.HasExited) { 'The render had already ended, so nothing was stopped. Paste the block again.' } else { taskkill /F /T /PID $render.Id }
```

The render's own lines appear in the same window while the block waits. `taskkill /T /PID` ends the process
with that id and the processes it started (**D**); no other program is selected, whatever its name or command
line. The earlier version of this step selected every Node process whose command line contained
`render-project.mjs`, so it would also have ended a render in the everyday checkout or in a second terminal
(§11.9). **This block has not been run:** there is no Windows and no PowerShell in the cloud container.

Optional, for the editor: `cd workbench`, then `npx vite --port 5199`, open `http://localhost:5199`, open ALDS
zero from **ALDS → Commercials → Projects with sound**, and press **Export video**. The top bar should end with
*Audio start aligned*. Import a project in which two clips share an id; the editor should list the renamed ids
and each clip should select, edit and delete on its own.

Send back: the terminal output of every command, the listing of `alds\out\projects` after the hand checks, and
the MP4.

**Second pass, after review.** In the everyday checkout (use `main` in place of the branch name once this pull
request has been merged):

```powershell
git fetch origin
git checkout claude/zealous-davinci-ajhnrm
cd workbench
npm ci
cd ..
node alds/scripts/verify-audio-sync.mjs
node alds/scripts/verify-presets.mjs --only alds-bg-water-drip,alds-fx-impact-splash
```

These two commands replace the Linux records with the PC's results; commit the changed files. Then play the MP4
on the phone and on headphones.

Remove the verification clone in File Explorer, not with `Remove-Item -Recurse` in Windows PowerShell 5.1 (README,
Windows).

### 11.8 Proposed decisions for Phase 3B planning

These are the owner's stated directions, recorded as proposals. **None is built, and none is decided by this
document.** The right-hand column is what Phase 3A and 3A.1 found that bears on each.

| # | Proposed decision | What the evidence so far says |
|---|---|---|
| 1 | Nested reusable scene clips. | Agrees with §9. The composition can draw a project, so a scene inside a clip follows from the design (**I**); it has not been run. Retimed clips are wrapped in a freeze that silences sound (**R**), so a scene clip with sound cannot use that path. |
| 2 | A Detach operation for independent editing. | Detached clips need ids that are unique in the host project. The id repair of §11.1 already produces them for an imported file. Insertion should assign fresh ids itself, so that it never depends on that repair. |
| 3 | Parameterized product replacement. | ALDS zero's label is one image field and its colours are fields (**R**), so a parameter can map onto existing fields. Which fields a second product needs is unknown until one is tried. |
| 4 | Named motion events. | The event times of ALDS zero exist only inside `build-sfx.py` (**R**). They have to become data that the picture and the sound both read. |
| 5 | Event-linked sound cues. | Needs the anchor file of §11.4. Anchors start as measurements and become cues when the owner approves them by ear. Placement is to a whole frame. |
| 6 | A terminal-based proof before editor integration. | `render-project.mjs` is the place. Since this pass it can be run repeatedly and side by side without one run damaging another's output (`--name`). |
| 7 | ALDS Zero as the first reference implementation. | The acceptance test exists: the scene must reproduce the current render. ALDS zero renders in one tab and came out byte-identical in Phase 3A and in Phase 3A.1 (§11.3), so the comparison can be exact. |
| 8 | A second, visually different scene to validate generality. | Agrees with the counterargument in §9. A scene without a 3D card renders in several tabs, where frames vary slightly (§11.3): compare it in one tab or with a tolerance. |
| 9 | Blender as an optional external renderer in a later phase. | Agrees with §6: not yet as an integration; one measured test on the PC first; frames handed over as PNG, which needs the footage card planned for Phase 3D. |

Order implied by these (**I**): 6 and 7 first, then 4 and 5, then 3, then 2 and 8, with 1 as the form they all take.
Nothing here starts before the owner's review.

### 11.9 Correction after review: kept renders and the Windows kill step

*30 December 2026 · one commit on the Phase 3B branch, kept apart from the scene work so that it can be moved
to this pull request on its own · no change to a successful render.*

**The defect (reproduced before the change, M).** When an output could not be replaced, the finished render
was kept beside it as `<name>.new.<ext>`, and whatever already had that name was deleted first. Four tests
written against the old code failed:

| Reproduced | Before | Now |
|---|---|---|
| A second render kept beside the same locked output | It replaced the first kept render. | `commercial.new.mp4`, then `commercial.new-2.mp4`, `commercial.new-3.mp4` … Each keeps its own name. |
| A file that already has the name (an export of a project called `commercial.new`, or an earlier kept render), and the move then fails | The file was deleted, and nothing took its place. | Nothing is deleted. The result says the render could not be kept. |
| The same for a PNG-sequence folder | The folder `seq.new`, with anything the owner had put in it, was deleted. | `seq.new`, then `seq.new-2` … |
| The name is the output of a render that is running (`commercial.new.mp4-rendering` exists) | The kept render was put where that job publishes. | A name that a render job holds a working folder for is passed over. |

**The fix.** `keepBeside` in `workbench/scripts/render-output.mjs` no longer deletes anything. It takes the
first name that nothing has (a file, a folder or a link, also one that points nowhere) and that no render job
is working on, inside the same folder lock that claims use, so two jobs cannot pick one name. The message and
the `kept` field name the file or folder that was really written. A freed name is used again. After 999 names
the render is reported as not kept. Publishing an output that can be replaced is unchanged.

**Tests (M).** `test-render-output.mjs` has 30 tests, 25 before. Four are the ones above; each failed on the
old code. Five deliberate breakages of the new code (no existence check, no check for a running job, following
links, deleting first, reporting the wrong name) each make at least one of them fail. `test:platform`: 77 of 77.

**What remains.** A render whose own output name is `commercial.new` still replaces `commercial.new.mp4`
when it finishes: that is the output it was asked to write. A program outside this library that creates the
chosen name in the instant between the check and the rename is not excluded; no rename on the three systems
refuses an existing file through Node (**I**).

**The Windows kill step (§11.7, check 4).** The command selected every Node process whose command line
contained `render-project.mjs`. It now starts the verification render itself, keeps that process id and ends
only that process tree. Not run on Windows (see the note under the block). The fifth new test shows the property it relies on
with the POSIX equivalent: one job ended by its own process id together with its renderer, while a second
`render-project.mjs` job and its renderer keep running and finish.

---

## Appendix: sources for the documented (**D**) claims

These are the pages the research passes read in December 2026. Pages marked † refused automated requests and were
read through search summaries only.

**Remotion**

- Audio fix: `packages/renderer/src/aac-priming.ts` at tags v4.0.530 (absent) and v4.0.531 (present);
  https://github.com/remotion-dev/remotion/releases/tag/v4.0.531 ; https://github.com/remotion-dev/remotion/issues/11688
- Licence: `LICENSE.md` at tag v4.0.484; https://www.remotion.dev/docs/license/faq ;
  https://www.remotion.dev/docs/license/5-0-changes
- Render options and Chrome: https://www.remotion.dev/docs/cli/render ; https://www.remotion.dev/docs/gl-options ;
  https://www.remotion.dev/docs/miscellaneous/chrome-headless-shell
- 3D and blur: https://www.remotion.dev/docs/three-canvas ; https://www.remotion.dev/docs/motion-blur ; drei 10.7.9
  and react-postprocessing 3.0.4 sources on GitHub (`pmndrs/drei`, `pmndrs/react-postprocessing`)

**Blender**

- GPU rendering: https://docs.blender.org/manual/en/latest/render/cycles/gpu_rendering.html
- Command line: https://docs.blender.org/manual/en/latest/advanced/command_line/arguments.html
- EEVEE limits: https://docs.blender.org/manual/en/latest/render/eevee/limitations/limitations.html
- Transparent film: https://docs.blender.org/manual/en/latest/render/cycles/render_settings/film.html
- Python API changes: the `python_api.md`, `compositor.md` and `pipeline_io.md` release notes for 5.0 under
  https://projects.blender.org/blender/blender-developer-docs (folder `docs/release_notes/5.0/`)
- Run-to-run differences: https://projects.blender.org/blender/blender/issues/101726
- CPU ranking: https://opendata.blender.org/
- Licence and requirements: https://www.blender.org/about/license/ † ; https://www.blender.org/support/faq/ † ;
  https://www.blender.org/download/requirements/ †

**Google Flow**

- Models, clip length and size: https://support.google.com/flow/answer/16352836
- Commercial use and watermarks: https://support.google.com/flow/answer/16353333 ; https://policies.google.com/terms
- Credits and upscaling: https://support.google.com/flow/answer/16526234
- Downloads and silent output: https://support.google.com/flow/answer/16935308
- Review and retention of uploads: https://support.google.com/flow/answer/17025472

**Footage, depth and tracking tools** (licence pages of each project)

- Usable commercially: https://github.com/google-ai-edge/mediapipe ; https://github.com/ZhengPeng7/BiRefNet ;
  https://github.com/ZHKKKe/MODNet ; https://github.com/facebookresearch/sam2 ;
  https://github.com/DepthAnything/Depth-Anything-V2 (Small model only) ; https://github.com/google-deepmind/tapnet ;
  https://github.com/opencv/opencv-python
- Not usable commercially, or copyleft: https://github.com/danielgatis/rembg (default model) ;
  https://huggingface.co/briaai/RMBG-2.0 ; https://github.com/PeterL1n/RobustVideoMatting ;
  https://github.com/facebookresearch/co-tracker

**Sound and captions**

- https://github.com/ggml-org/whisper.cpp ; https://github.com/SYSTRAN/faster-whisper ;
  https://github.com/librosa/librosa ; https://github.com/csteinmetz1/pyloudnorm ; https://github.com/CPJKU/beat_this
- Copyleft or non-commercial: https://github.com/aubio/aubio ; https://essentia.upf.edu/licensing_information.html ;
  https://github.com/CPJKU/madmom
- Published loudness targets: https://support.spotify.com/us/artists/article/loudness-normalization/ ;
  https://podcasters.apple.com/support/893-audio-requirements

**3D assets, reference analysis and assistant tools**

- https://github.com/donmccurdy/glTF-Transform ; https://github.com/KhronosGroup/glTF-Validator ;
  https://polyhaven.com/license ; https://docs.ambientcg.com/license/
- https://github.com/Breakthrough/PySceneDetect ; https://github.com/tesseract-ocr/tesseract ;
  https://github.com/PaddlePaddle/PaddleOCR
- https://zod.dev/json-schema ; https://github.com/modelcontextprotocol/typescript-sdk
