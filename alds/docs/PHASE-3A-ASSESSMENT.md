# Phase 3A assessment

*29 December 2026 · branch `claude/zealous-davinci-ajhnrm` · based on `main` at `d1e42ea`*

Phase 3A consolidated the work that already existed (two open pull requests and three project branches) and fixed
the problems that consolidation exposed. This document records what was verified, what was found, and what the
evidence says about Phases 3B to 4B. It is the only planning document for this phase.

## How to read the evidence

| Mark | Meaning |
|---|---|
| **M** | Measured in this phase: the command was run here and its output was read. |
| **R** | Read in this repository (source, records, project branches). Not run. |
| **D** | Stated by the tool's own documentation or source, collected in December 2026. Not run here. |
| **O** | Reported by the owner in the Phase 3A brief. Not reproducible here. |
| **I** | Inference or estimate. |

Everything marked **M** ran in a Linux cloud container: 4 CPU cores, 15 GB RAM, software WebGL (SwiftShader),
Node 22.24, ffmpeg 6.1.1, Remotion 4.0.484. **Nothing in Phase 3A ran on Windows or macOS, no audio was listened
to, and Blender was not available.**

**D** items were gathered by research passes over official pages. Three were re-read by hand: Remotion's fix file
at two release tags, Remotion's licence at the pinned tag, and Blender's GPU rendering page. Re-read the others
before a purchase or a licence decision depends on them.

## Summary

| Question | Verdict | Basis |
|---|---|---|
| Is the foundation ready to build on? | **Go** | Both pull requests are integrated with nothing dropped. Six defects and two gaps were closed (§2.2). All checks pass. Six representative renders were measured. |
| What comes next? | **Phase 3B, narrowed** | Build scenes as a clip that contains other clips, and prove it on ALDS zero before any interface work (§9). |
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
| 2 | ALDS zero can spin at full size (`render-project.mjs alds/projects/alds-zero-can-spin.json`) | H.264 High, 1080×1920, 120 frames; AAC-LC 48 kHz stereo; 3.6 MB; in 190 s. All seven sound files were found in the decoded audio at their timeline position, to the sample. Loudness −15.2 LUFS, true peak −1.1 dBTP. The picture brightens at frame 59, where the hit clip starts. Six frames viewed. The same project exported with the Workbench's **Export video** button at draft size in 117 s. |
| 3 | Water Drip Background alone ([water-drip.json](evidence/phase3a/water-drip.json)) | H.264, 1080×1920, 120 frames, 2.3 MB, in 87 s. Eight frames viewed: drops, runs and glow in every frame. |
| 4 | Impact Splash FX alone ([impact-splash.json](evidence/phase3a/impact-splash.json)) | See row 6. |
| 5 | An MP4 with sound effects: Impact Splash over Water Drip, with the kit's `impact.wav` and `glint.wav` placed by the README rule ([splash-water-sfx.json](evidence/phase3a/splash-water-sfx.json)) | H.264, 1080×1920, 75 frames; AAC; 1.8 MB; in 62 s. Both files were found at their timeline position, to the sample. The loudest moment of `impact` plays at frame 8.5 and the splash is first drawn in frame 9. `glint` peaks at frame 40.75 and the first glint lights at frame 40.5. Clips start on whole frames, so half a frame is the limit of placement. Peak −7.2 dBFS. |
| 6 | A transparent overlay: Impact Splash FX as ProRes 4444 and as a PNG sequence | ProRes: `yuva444p12le`, 75 frames, 86 MB, in 14 s. PNG: 75 RGBA files, 18 MB, in 8 s. Alpha is 0 over the whole frame before the hit (frame 0) and after the effect ends (frame 74), and spans 0 to 255 during it (frame 13). Frames 0, 13 and 41 of the two formats agree within 1/255 in alpha and 2/255 in colour. |

`render-project.mjs` was also checked for a still (`--format=still --frame=13`), for an unknown format (exits 1 with
the list of formats) and for a project with a missing sound file (exits 1 and names the file, its kind and its
track).

### 1.4 Not verified in this phase

- Anything on Windows or macOS.
- How anything sounds. Every audio statement here is a measurement.
- Playback on a phone, in a browser player or in an editing program.
- 16:9 and 1:1 output.
- Presets not used by the renders above. Their status rests on the existing records.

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
| 1 | Sound cue helper | All three | Lands the loudest moment of a sound on the frame of the action it belongs to. | One helper that takes the action's frame and the file's loudest moment. The kit's manifest already holds that moment, and ALDS zero's script already works out action frames from clip settings. | 3B |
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
   untested); the kit's loudest-moment values; the cue idea from the three branches; the Phase 3A project-file
   reader for checking scene files.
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
| 0 | Run Phase 3A on the PC (commands below), play one export on a phone, and listen once | Everything since Phase 2 is unverified on Windows and unheard. | Results recorded. Any failure fixed before new work. |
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

**Step 0 on the PC.** None of these was run on Windows in this phase.

```powershell
git fetch origin
git checkout claude/zealous-davinci-ajhnrm
cd workbench
npm ci
cd ..
npm --prefix workbench run test:alds
npm --prefix workbench run test:platform
node alds/scripts/verify-audio-sync.mjs --no-write
node alds/scripts/verify-presets.mjs --only alds-bg-water-drip,alds-fx-impact-splash
node alds/scripts/render-project.mjs alds/projects/alds-zero-can-spin.json
```

`verify-presets.mjs` replaces the two Linux records with the PC's results; commit the changed file. The last
command writes `alds/out/projects/alds-zero-can-spin.mp4`. Play that file on the phone, and on headphones.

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
   `glint-1`. A cue places a sound so that its loudest moment lands on an event. Changing a parameter moves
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

---

## 10. Outstanding risks and decisions

### Risks

1. **Windows.** Nothing added since Phase 2 has run on the PC. The audio correction rewrites MP4 header fields with
   Node's file functions (**R**), so a Windows-specific fault is unlikely (**I**), but it is unmeasured. Step 0
   covers it.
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
