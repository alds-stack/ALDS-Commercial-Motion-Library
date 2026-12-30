# Phase 3B.1A: scenes in the Workbench (open, preview, play, save, reopen, export)

Branch `feature/phase-3b1a-workbench-scenes`, based on `feature/phase-3b-scene-proof` at `21939d4`.
Everything below was measured on one Linux machine (4 cores, headless Chromium with software WebGL).
**Windows and macOS were not tested. Nothing here was listened to by a person.**

Status words used in this report:

| Word | Meaning |
|---|---|
| **Implemented** | the code exists and its automated tests pass |
| **Verified** | also exercised for real: in a browser, or in a rendered file that was measured |
| **Partially verified** | verified for part of what the sentence claims; the report says which part |
| **Proposed** | written down as a plan; no code |
| **Deferred** | left for a later phase on purpose |
| **Blocked** | could not be done here; the report says why |

## 1. Executive summary

The Workbench now opens a project that uses reusable scenes, shows and plays it, saves and reopens it without
changing it, and exports it. Scenes are **locked**: they can be looked at, not edited. That is the scope that
was asked for, and nothing from the out-of-scope list was built.

| Capability | Status | Evidence |
|---|---|---|
| Open ordinary, scene and mixed projects through Import | **Verified** | 7 projects opened in a real browser, development server and production build (§8) |
| Checks before the current project is replaced; a failed import changes nothing | **Verified** | 10 kinds of bad file refused in the browser; project, saved copy and undo history compared before and after |
| Preview and playback of the resolved scenes: length, artwork, colours, layers, sound placement, seeking | **Verified** for picture and for which sound files play when; **not verified** by ear | §8 points 1–5 |
| Source project kept apart from the resolved project (store, autosave, Export JSON, undo) | **Verified** | 3 save, reload and reopen cycles per project, 6 projects, byte-for-byte equal JSON |
| Scene-only project counts as work; replacement asks first (Problem B) | **Verified** | bundled commercial, Reset demo and demo link each asked; Cancel kept everything |
| Scene-aware length in timeline, player, still frame and export (Problem A) | **Verified** | player lengths 150/150/270/150/150/270/480 frames = content + the existing 1 s of preview padding; exports have exactly the content length |
| Project waiting for regenerated sound is never exported as a finished film (Problem C) | **Verified** | labelled picture-only preview; MP4 refused in the browser with the command line to use; still frame exported and labelled |
| One locked block per scene instance on the timeline; read-only scene inspector | **Verified** | drag, trim, Delete, Backspace, S, Ctrl+D, canvas drag and double-click changed nothing and added no undo step |
| Sound status in five separate statements; no sound marked approved | **Verified** (shown text); the sound itself was **not listened to** | §7 |
| Export server resolves the scenes itself and refuses what it cannot resolve | **Verified** | 7 exports through the Export button; all 6 films and the still are byte-identical to the command-line renders (§9) |
| Saved project that no longer opens is kept and offered as a download | **Verified** | browser check: saved text intact, second copy, download identical |
| Explicit scene versions preserved; missing version written in at opening and reported | **Partially verified** | writing the version in: unit tests only; the refusal of another version: also in the browser (§8, point 13) |
| Strategy for keeping older scene versions | **Proposed** | §5.5 |
| Scene browser, parameter editing, insertion, duplication, Detach, sound regeneration in the editor | **Deferred** | §15 |
| Windows verification | **Blocked** here (Linux container) | required before anything is merged into `main` |
| GitHub CI on the new pull request | **Blocked** by the workflow's own trigger | the workflow runs only for pull requests into `main`; its test, type-check and build steps were run locally (§11) |

Numbers: 326 automated tests pass (256 before this phase), 0 fail. The browser check has 42
passing checks on the development server and 38 on the production build. Six films and one still exported through the Export button are byte-identical to the command-line renders of the same commit.

Three things a reviewer should know before reading further:

1. **Two real defects were found by the browser work and fixed.** (a) A scene instance that carried scenes of
   its own, or any setting an instance does not have, was opened and the extra setting silently ignored. The
   engine now refuses both and names the instance. This changes the command-line renderer too (same engine).
   (b) After an export, the line that says what the export's sound is ("Picture only: …", "6 of its 7 sound
   effects use approximate timing …") was squeezed to a width of 0 between the top bar's buttons. It is now
   shown under the top bar, and the browser check fails if it is not readable.
2. **The sound was measured, never heard.** Placement, loudness and sample values were compared by program.
   Whether a retimed scene sounds right is a listening decision nobody has made.
3. **Software WebGL is slow here.** A 4 s can scene takes about 180 to 195 s to export on this machine,
   from the editor and from the command line alike. That says little about a machine with a GPU.

## 2. Architecture implemented

One engine, three callers. No scene logic was copied.

```
                      alds/scenes/*.scene.json  (the scene library, files)
                                  |
          +-----------------------+------------------------+
          |                                                |
  alds/src/scenes.ts                           alds/scenes/lib/scene-files.mjs
  (static imports, for the browser)            (reads the files; Node only)
          |                                                |
          +---------------> alds/scenes/lib/scene-engine.mjs <------+
                            (pure: no files, no browser, no clock)
                                  |
       +--------------------------+---------------------------+
       |                          |                           |
  Workbench editor          Workbench export server      command line
  workbench/src/alds/       workbench/scripts/           alds/scripts/
  scenes.ts: sceneView()    scene-export.mjs             render-project.mjs
  (preview, timeline)       (resolves again, itself)     resolve-scenes.mjs
```

| Piece | What it does | Status |
|---|---|---|
| `alds/src/scenes.ts` | The scene files as static JSON imports, so Vite bundles them in development and in the production build. A test fails if this list and the files on disk differ. | Verified (both builds) |
| `workbench/src/alds/scenes.ts` | `sceneView(project)`: the resolved project, the instances with their events, warnings, pending sound and sound status, or the list of errors. Worked out from the source project and remembered per project object; never written back. Also the timeline blocks, the asset check and the reader's scene check. | Verified |
| `alds/scenes/lib/scene-report.mjs` | Browser-safe helpers shared by all three callers: unknown cards, asset lines, the five-part sound status. Moved out of the Node-only files so the editor and the command line say the same things. | Implemented |
| `workbench/src/alds/open-project.ts` | Import: parse, read, check the scenes, ask the server whether every needed file exists, and only then replace the project. | Verified |
| `workbench/scripts/scene-export.mjs` | The export server's step for scene projects (§2.1). | Verified |
| `workbench/src/alds/scenes-guard.ts` | The render entry refuses a project that still holds scene references, so no caller can render the own tracks and drop the scenes. | Implemented (unit test) |
| `SceneTimeline.tsx`, `SceneInspector.tsx`, `SceneNotices.tsx` | Locked blocks, the read-only inspector, the preview label, warning lines, the start-up notice, the note after an export. | Verified |

Node-only code (`fs`, `process`, child processes) stays in `alds/scenes/lib/scene-files.mjs`,
`card-library.mjs` and the scripts. The browser bundle imports only the pure engine, the report helpers and
JSON. No database, backend or external service was added, and no dependency.

### 2.1 Export

The Export button sends the **source** project. The server:

1. resolves the scenes from the files on disk with `resolveSceneProject`, the function the command line uses
   (scene, version, settings, ids, frame size, artwork and sound files present, sound file hashes);
2. checks every card the scenes use against the real card registry;
3. refuses MP4 and ProRes for a project that is waiting for regenerated sound;
4. hands the resolved, ordinary project to the export that already existed. WebGL detection and the one-tab
   rule, the working folder, the collision guard, the publish-when-complete step, transparent formats and the
   one existing MP4 sound-start correction all read that project and were not changed.

A request that carries resolved clips together with the references is refused (the ids clash), so a client
cannot get its own clips rendered in place of the scenes. A project with scenes is never rendered from its own
tracks alone: the server refuses when it cannot resolve, and the render entry refuses a project that still has
references.

## 3. Source versus resolved project handling

| | Source project | Resolved project |
|---|---|---|
| What it is | The project as written: own tracks plus `scenes` (references, versions, ids, settings, starts, sound settings, cue overrides) | Ordinary tracks and clips worked out from the source |
| Where it lives | The editor's store, `localStorage`, Export JSON, the undo history, the export request | A derived value for the preview and timeline; on the server, the render's input |
| Lifetime | Until the person changes it | Recomputed when the source object changes; never stored |
| Who may change it | The person (own clips today; scenes in a later phase) | Nobody |

How the separation is enforced, with the test that fails if it breaks:

| Guarantee | How | Test |
|---|---|---|
| Resolved clips never reach the store | Store actions only take source data; the view is computed outside the store | "what the editor keeps and saves is the source", "undo history holds source projects only" |
| Nothing accumulates over reopen cycles | The saved text is the source; resolving it again starts from the same references | 3 cycles in unit tests and 3 cycles per project in the browser, JSON compared exactly |
| A resolved project sent back in is not mistaken for a source | The reader and the server refuse clips whose ids clash with what the scenes resolve to | "a file that already holds the clips of its scenes is refused" |
| A scene's clips cannot be edited through any store action | They are not in `project.tracks`, so no action can reach them; actions given an unknown id do nothing and add no undo step | "locked content" tests; browser point 8 |

## 4. Editor functionality

| Function | Behaviour | Status |
|---|---|---|
| Import | Ordinary, scene and mixed projects. Messages for repaired ids, unknown cards of own clips, and scene versions written in. | Verified |
| Preview | Draws the resolved project. Same composition as before; the scene's audio clips are ordinary audio layers in a plain sequence (no Freeze around sound). | Verified (picture; which files play) |
| Play, pause, restart, Space | As for any project. | Verified |
| Scrub and seek | The playhead follows the pointer frame for frame; the right instance is drawn on both sides of a boundary. | Verified |
| Length | Timeline, player and timecode use the resolved length; the existing 1 s of preview padding is kept; exports use the exact content length. | Verified |
| Frame-size selector | Disabled for a project with scenes, with the reason as its tooltip (a scene is used at the frame it was made for). | Verified |
| Timeline | One locked block per instance in a *Scenes* row under the own tracks (§6). | Verified |
| Inspector | Read-only: scene, version, description, instance, start, length, events with frames, the settings this instance changes, sound status. | Verified |
| Own clips in a mixed project | Edited, moved, split and undone as always; they snap to scene starts and ends. | Verified |
| Export | MP4, ProRes, PNG sequence, still, through the existing button. What the server says about the scenes' sound in the exported file is shown under the top bar until closed. | Verified for MP4 and still; ProRes and PNG sequence **Implemented** (same code path, unit-tested, not rendered for a scene project in this phase) |
| Languages | English, Chinese and Russian strings for everything new. | Implemented. The Chinese and Russian texts were written by the author of this change and not reviewed by a native speaker |

Not in the editor, on purpose (Deferred): choosing or inserting a scene, changing a scene's settings or
artwork, moving, duplicating or detaching an instance, making sound.

## 5. Import and persistence protections

### 5.1 The three risks named in the brief

| Risk | Before | Now | Status |
|---|---|---|---|
| **A.** A scene-only project has length 0 | Timeline, player and export would have had nothing to show | Length comes from the resolved project everywhere it is read: 120, 120, 240, 120, 120, 240 frames for proofs A, B, C, D, D-regenerated, E | Verified |
| **B.** A scene-only project is not "work" | It could be replaced without a question | `hasWork` counts scene instances. Bundled commercials and projects, demo links, Import, Reset demo and start-up were reviewed; each asks before replacing | Verified |
| **C.** A project waiting for regenerated sound resolves with no sound clips | It would have exported as a silent film that looks finished | Opens as a labelled picture-only preview; the inspector and a warning line give the command; MP4 and ProRes export is refused by the server; the request for new sound stays in the project exactly as written; no other sound is put in its place | Verified |

### 5.2 What Import checks before it replaces anything

JSON syntax; project shape; scene id exists; scene version; instance ids (shape and duplicates); settings
known, of the right type and inside their range; named events and cue overrides; frame size and frame rate
against the scene's; no scenes inside an instance; no setting an instance does not have; cards the scenes use
exist in this Workbench; artwork and sound paths stay inside the public folder; and, by asking the server, that
every artwork and sound file exists (with the sound file's hash where the browser offers one).

A refusal names the instance and the reason in plain words, for example:

```
Import stopped: this project's scenes cannot be used with this library, so it was not opened. Nothing was changed.
• Scene instance "zero": "zoomPeak" of the scene "alds-can-spin" cannot be 500: 500 is outside 10 to 90 %.
```

Scene files stay declarative. A project file can name a scene and give values; it cannot carry code, and a path
that leaves the public folder is refused before any file is asked for.

### 5.3 Start-up

A saved project that cannot be opened (scene removed, other version, damaged text) no longer disappears. The
editor starts with the demo project, shows why, keeps the saved text under a second key and offers it as a
download. If that second copy cannot be written, automatic saving is held until the person has downloaded the
text or chosen to discard it, so the demo cannot overwrite the only copy.

### 5.4 Scene versions

- A reference that names a version keeps it. It is never moved to a newer one.
- A reference without a version gets the library's current version written in when the project is opened, and
  the editor says which instances were changed. From then on the saved project names a version.
- A reference to a version the library does not hold is refused with both numbers and what to do. The project
  on screen and the saved copy are untouched.

### 5.5 Keeping older scene versions (Proposed, not built)

Today the library holds one version per scene. The simplest strategy that keeps old projects opening:

1. A change that alters what an existing project renders gets a new version number.
2. Before the change, the old file is copied to `alds/scenes/<id>.v<N>.scene.json`; the plain file name stays
   the current version.
3. The library is looked up by id **and** version. A project keeps rendering with the version it names.
4. Nothing upgrades a reference on its own. Moving an instance to a newer version is a deliberate action with
   a preview (a later phase).

This is a few lines in the two library loaders plus a test. It was left out because no second version exists
yet and the brief asked for no migration framework.

## 6. Timeline representation

Each instance is one block in a *Scenes* row below the project's own tracks. Instances that overlap in time get
a second row. A block shows the scene's name, the instance id, the start frame (`▸120`), the length (`120f`)
and, when there is one, a warning badge:

| Badge | Meaning |
|---|---|
| none | The scene is at the timing its sound was made for |
| `approximate sound` | The picture was retimed; some sounds no longer fit inside (§7) |
| `sound not made yet` | The instance asks for regenerated sound, which the editor cannot make |
| `mix may differ` | Clips moved but every sound still fits inside; only the shared levelling was made for the old timing |
| `cannot be used` | The project could not be resolved (shown only if that happens after opening) |

The lock is structural. A scene's clips never enter the project's tracks, so there is nothing for a drag, a
trim handle, Delete, Split, Duplicate, a keyboard shortcut, an inspector field or track removal to act on. A
click on a block, or on the scene's picture in the canvas, selects the instance and shows it in the inspector.
The actions that receive an id they do not own return without creating an undo step.

## 7. Sound handling

The editor reports five separate things per instance and never merges them into one verdict:

| # | Statement | Example for the retimed can (proof D) |
|---|---|---|
| 1 | **Clip placement**: the frame each sound clip starts on | 5 of 7 clips start 6 frames earlier (impact 59 → 53); water ambience and spin whoosh stay on frame 0 |
| 2 | **Internal timing**: whether the inside of each file still fits the picture | 1 of 7 matches (spin whoosh); 6 are approximate |
| 3 | **Mix processing**: how the files were levelled | Made with one gain and one limiter set for the original timing; regenerated files would be processed again and may differ, including the one whose timing matches |
| 4 | **Audio source** | The files that ship with the scene |
| 5 | **Listening approval** | None of these sounds is marked as approved by a listener |

The headline for proof D is the sentence the brief gave: *6 sound effects use approximate timing. Regenerate
audio for the updated animation.* A sound is called approximate only on the engine's own per-cue timing
classification. The shared gain and limiter are reported under statement 3 and do not turn a matching sound
into an approximate one.

What this phase did not do, as instructed: no sound was regenerated automatically, no original WAV file was
changed, no second MP4 start-delay compensation was added, loudness and delivery settings are untouched, and
no sound is marked as approved.

## 8. Browser verification

Tool: `workbench/scripts/verify-scenes-browser.mjs`, which drives the editor in Chromium through Playwright:
a fresh profile per check (nothing saved, own downloads), real file Import, real clicks, keys and drags.
Playwright was already on this machine and is **not** added to the repository's dependencies.

| # | Point of the brief | Development server | Production build |
|---|---|---|---|
| 1 | Open each scene project: 7 projects: A, B, C, D, D with new sound, E, mixed | 7 passed | 7 passed |
| 2 | Play and pause: button and Space | 1 passed | 1 passed |
| 3 | Scrub: drag along the ruler across both instances | 1 passed | 1 passed |
| 4 | Seek around impact frames: frames 59, 53 (retimed) and 59 + 179; the flash is on the impact frame | 3 passed | 3 passed |
| 5 | Seek across the two-instance boundary: frames 119 and 120; artwork, layers and sound of the right instance | 1 passed | 1 passed |
| 6–9 | Save JSON, reload, reopen exported JSON, references and settings preserved: 6 projects × 3 cycles, JSON equal to the file each time | 6 passed | 6 passed |
| 10–11 | Open a different project with confirmation; cancel without data loss: bundled commercial, Reset demo, demo link | 1 passed | 1 passed |
| 12 | Undo and redo: buttons and keyboard | 1 passed | 1 passed |
| 13 | Invalid scene references: 8 kinds of bad file at Import, plus a saved project whose scene is gone at start-up | 9 passed | 9 passed |
| 14 | Missing artwork: a file that is not on the server; a path outside the public folder | 2 passed | 2 passed |
| 15 | Sound regeneration the editor cannot do: labelled picture, command shown, MP4 export refused | 1 passed | 1 passed (label, warning and command; the server's refusal can only be checked on the development server) |
| 16 | Export through the Workbench interface: A, B, C, D, E, mixed as MP4; D with new sound as a still | 7 passed in the comparison run; 4 repeated in the final run (A, D, E, still) | skipped: the export API is part of the development server; a production build has none |
| 17 | Open and edit ordinary projects: bundled can-spin project: select, split, undo, duplicate, delete; the start-up demo | 2 passed | 2 passed |
| 18 | Browser console errors: collected over the whole run | 1 passed | 1 passed |
| — | Locked scene block (brief §8): drag, trim, Delete, Backspace, S, Ctrl+D, canvas drag and double-click | 1 passed | 1 passed |
| — | Sound status shown (brief §9): the five statements for proof D and for the default timing | 1 passed | 1 passed |

Limits of this verification, stated plainly:

- **One browser, one platform**: headless Chromium on Linux with software WebGL (SwiftShader). Firefox, Safari,
  a GPU, Windows and macOS were not tried.
- **No ears**: the check reads which audio elements are playing and how far along they are. It cannot tell
  whether the result sounds right.
- **Production build**: `vite preview` serves the built editor but has no export API (that API is part of the
  development server, as before this phase). Points 15 (refusal by the server) and 16 are development-only.
- **Console**: one logged line was excluded by rule and counted separately, the browser's own "400" line for
  the refusal that point 15 asks for.
- The 3D preview logs two warnings from its libraries (a deprecation notice and a software-GL read-back note).
  They exist without scenes too.
- **Two faults were in my check script, not in the editor**, and both are fixed in the committed version: it
  read the saved project before the editor's delayed save had settled (10 false failures on the production
  build in the first run), and it waited 30 s per poll during an export (inflated export times, §10).
- The first run of this check is what found the nested-scenes defect described in §1. Looking at its
  screenshots is what found the unreadable export note; the check now measures that note (it failed with
  "0 px wide, cut off" before the fix).
- The table shows the final run, made on commit `22d1421` after both fixes.

## 9. Render comparison

Each project was exported through the Workbench's Export button and rendered from the command line, both from
commit `dbfa85f`, one after the other on an otherwise idle machine. The commits after it change the check
script, this report and where the editor shows the export note; none touches rendering, and the exports
repeated on the final commit are the same files (see "Repeatability" below). 3D projects use one browser tab in
both paths.

| Project | Frames | Container (s) | Picture: decoded frames identical | Sound stream | Decoded sound | Loudness (LUFS) | True peak (dBTP) | Whole file |
|---|---|---|---|---|---|---|---|---|
| A · ALDS zero, default | 120 / 120 | 4.011 / 4.011 | 120 of 120 | AAC 48 kHz stereo in both | identical, 192,512 samples | −15.2 / −15.2 | −1.1 / −1.1 | byte-identical |
| B · Sparkling yuzu | 120 / 120 | 4.011 / 4.011 | 120 of 120 | AAC 48 kHz stereo in both | identical, 192,512 samples | −15.2 / −15.2 | −1.1 / −1.1 | byte-identical |
| C · two instances | 240 / 240 | 8.021 / 8.021 | 240 of 240 | AAC 48 kHz stereo in both | identical, 385,024 samples | −15.3 / −15.3 | −0.9 / −0.9 | byte-identical |
| D · retimed zero | 120 / 120 | 4.011 / 4.011 | 120 of 120 | AAC 48 kHz stereo in both | identical, 192,512 samples | −15.1 / −15.1 | −0.9 / −0.9 | byte-identical |
| E · hook into reveal (no can) | 240 / 240 | 8.021 / 8.021 | 240 of 240 | AAC 48 kHz stereo in both | identical, 385,024 samples | −21.9 / −21.9 | −6.9 / −6.9 | byte-identical |
| Mixed · scene + own clips | 450 / 450 | 15.019 / 15.019 | 450 of 450 | AAC 48 kHz stereo in both | identical, 720,896 samples | −21.9 / −21.9 | −6.9 / −6.9 | byte-identical |
| D with new sound · still, frame 53 | 1 / 1 | n/a | 0 of 2,073,600 pixels differ | none (a PNG) | n/a | n/a | n/a | byte-identical |

Values are *Workbench / command line*. All six films are H.264 High, 1080×1920, 30 fps.

**Result: every Workbench export is the same file, byte for byte, as the command-line render of the same
project.** No difference was left to investigate.

Clip placement in the Workbench exports, found by locating each sound file in the decoded sound of the film
(cross-correlation, the Phase 3B.0 tool) and comparing with the frame the resolver placed it on:

| Export | Start frame of each sound clip | Offset from the placed frame |
|---|---|---|
| A | water-bed 0, spin-whoosh 0, zoom-riser 16, impact 59, can-open 75, pull-back 74, sparkle 91 | 0 samples, all 7 |
| C, first instance | water-bed 0, spin-whoosh 0, zoom-riser 16, impact 59, can-open 75, pull-back 74, sparkle 91 | 0 samples, all 7 |
| C, second instance | water-bed 120, spin-whoosh 120, zoom-riser 136, impact 179, can-open 195, pull-back 194, sparkle 211 | 0 samples, all 7 |
| D (retimed) | water-bed 0, spin-whoosh 0, zoom-riser 10, impact 53, can-open 69, pull-back 68, sparkle 85 | 0 samples, all 7 |
| E and Mixed | riser 47, hit 83 | 0 samples, both |

D against A: the five clips placed on moved events start 6 frames earlier (impact 59 → 53); water ambience and
spin whoosh stay on frame 0. The picture's flash is on frame 59 in A and B, on frames 59 and 179 in C and on frame
53 in D, in both paths. The two quietest sounds (water ambience, pull-back) are located with low
confidence (clarity 0.20 to 0.22); since the decoded sound is identical sample for sample to the command-line
render, their placement is the same in any case.

The export of D carries this note in the editor: *Scene "zero": 6 of its 7 sound effects use approximate timing. Regenerate audio for the updated animation.*
The MP4 export of D with new sound was refused (§8, point 15); its still frame was exported with the note
*Picture only: the sound of scene "zero" is not in this export.*

Kept separate, as asked: Phase 3B.0 noted that the crane reveal preset rendered one frame of the proof E
content in one of two variants from run to run. Proof E was rendered 5 times in this phase (4 times through the
Workbench, once from the command line) and all 5 files are byte-identical, so the variation did
not occur here. It was not investigated further and is not an editor matter.

Repeatability: proof A was exported through the Workbench 3 times; proof D was exported through the Workbench 3 times; proof E was exported through the Workbench 4 times; the still of D with new sound was exported through the Workbench 5 times. All 15 of these files are byte-identical to the command-line render of their project; 4 of them were made on the final commit `22d1421`.

The Phase 3B.0 baseline files and evidence were not touched; these renders have their own names
(`p3b1a-cli-*`) in the ignored output folder.

## 10. Performance and memory

| Project | Workbench: click to finished (s) | Workbench: peak memory (MB) | Command line: wall time (s) | Command line: peak memory (MB) |
|---|---|---|---|---|
| A · ALDS zero, default | 189.1 | 2,328 | 184.8 | 2,130 |
| B · Sparkling yuzu | 183.9 | 2,281 | 177.6 | 2,094 |
| C · two instances | 388.9 | 2,309 | 355.8 | 2,170 |
| D · retimed zero | 184.0 | 2,303 | 196.5 | 2,123 |
| E · hook into reveal (no can) | 35.3 | 2,879 | 38.9 | 2,745 |
| Mixed · scene + own clips | 64.7 | 2,824 | 66 | 2,692 |
| D with new sound · still | 12.4 | 1,924 | 17.8 | 1,771 |

How these were measured: summed resident memory of the process tree, sampled two to four times a second. The
Workbench figure is the development server plus everything it started and includes the idle server itself
(about 210 to 225 MB); the command-line figure is the script plus everything it started. "Finished" for the
Workbench is the moment the server's render processes are gone. Three exports were also timed in the browser,
from the click on Export to the download link: 188 s for proof A, 180 s for proof D, 31 s for proof E and 12 s for the still. The editor asks the server once a second.

A mistake of mine, for the record: in the first export run my check script waited 30 s on every poll for an
error button that was not there, so its own click-to-file times were inflated (192 s for A, 66 s for E). The
exports themselves were unaffected. The script is fixed, and the table above uses the server's process
activity instead.

| Other measurements | Value |
|---|---|
| Resolving a project's scenes (pure engine, Node) | 0.15 to 0.61 ms per project |
| Card registry read before a scene export starts | about 3.4 s (child process, once per export) |
| Import to blocks on the timeline, in the browser (includes asking for the files and hashing sound) | A 427 ms, C 413 ms, E 156 ms, mixed 122 ms |
| Editor JavaScript heap, demo project | 27 MB |
| Editor JavaScript heap with a scene project open | A 40 MB, C 41 MB, E 36 MB, mixed 36 MB (the 3D can loads its 3D library) |
| Production bundle, main chunk | 2,339.92 kB (711.35 kB gzipped); it was 2,262.50 kB (687.34 kB) before this phase: +77 kB, +24 kB gzipped |

Reading: the Workbench and the command line take the same time and memory within the run-to-run spread seen
here (A, B and D are the same workload and took 178 to 197 s). 3D scenes render in one tab at about 1.5 s per
frame on software WebGL; the two projects without 3D take 35 to 66 s. None of this was measured on a GPU.

## 11. Regression results

Run locally with the steps of `.github/workflows/pr-checks.yml`. **No GitHub workflow ran for this branch**
(§14).

| Suite | Command | Before this phase | Now | Result |
|---|---|---|---|---|
| Themes and palettes | `npm --prefix workbench run test:themes` | 11 | 11 | pass |
| Export server, platform, render output | `npm --prefix workbench run test:platform` | 80 | 84 | pass |
| Retired demos stay compatible | `npm --prefix workbench run test:legacy` | 6 | 6 | pass |
| ALDS presets, scene engine, Workbench scenes | `npm --prefix workbench run test:alds` | 124 | 190 | pass |
| Helper unit tests | `npm test` | 23 | 23 | pass |
| Freesound sourcing (offline) | `python3 -m unittest discover -s assets/scripts -p 'test_sfx_source.py'` | 12 | 12 | pass |
| **Total** | | **256** | **326** | **0 failing** |
| Type check | `npx tsc -b` (in `workbench/`) | | | pass |
| Production build | `npx vite build` (in `workbench/`) | | | pass |
| Template type check | `tsc --noEmit -p tsconfig.json` (in `template/`, Workbench toolchain) | | | pass |

Of the 70 new tests, 66 are in `workbench/scripts/test-workbench-scenes.mjs` and 4 are the net change in
`test-platform.mjs` (5 added, 1 replaced). They cover every item of the brief's list: scene-aware import,
scene-only detection, scene-aware length, source and resolved kept apart, JSON round trips, restoring a saved
project, missing scenes, incompatible versions, duplicate ids, locked scene content, mixed projects, pending
sound, the sound status text, WebGL detection (one tab for a 3D scene), export parity with the command line,
ordinary projects, and recovery from a failed import.

Workflow steps **not** run locally: the gallery drift check, the gallery-media release check, the strict
compile of the demo components and the first-frame render of every demo. Nothing under `gallery/`, `demos/`,
`references/` or `template/` changed in this phase.

Tests that enforced the old temporary refusal were rewritten to enforce the new behaviour and its safeguards:

| Old test | Now |
|---|---|
| "the editor does not open a project that holds scene instances" (`test-alds.mjs`) | The editor opens it as its source; an unresolvable one is refused with the instance named |
| "the export server refuses scene projects" (`test-platform.mjs`) | Five tests: resolves and renders with one tab for 3D and the same input as the command line; note for a retimed scene; Problem C refusal with still allowed; unusable scenes and resolved-clips-plus-references refused; unreadable card registry gives a warning |

One existing test file needed a harness change and no change to what it asserts: `test-themes.mjs` loads the
store with Node, which could not resolve the bundler's `@alds` alias that the store's new scene import uses.
The test now gives Node the same mapping, so it runs the real scene lookup.

Fault injection (the tests must fail when the protection is removed) was done in a separate copy of the
repository after all renders had finished:

| Fault put into the copy | Caught by |
|---|---|
| Problem B: a project made only of scenes is not counted as work | 3 failing test(s), e.g. “Problem B: a project that is only scenes counts as work, so nothing replaces it without asking” |
| Import puts the resolved project into the editor in place of the source | 3 failing test(s), e.g. “Import opens each proof project as its source, with the previous project one Undo away” |
| Import does not ask whether the artwork and sound files exist | 1 failing test(s), e.g. “a failed import changes nothing: not the project, not the undo history, not what is saved” |
| Export server renders the project as sent, without resolving its scenes | 17 failing test(s), e.g. “scenes: the Workbench export resolves the references itself and renders the resolved project, in one tab for a” |
| Problem C: a project waiting for new sound may be exported as MP4 | 2 failing test(s), e.g. “scenes, Problem C: a film of a project whose sound is not made is refused before anything starts; a still is n” |
| Export server does not check the scenes' cards | 2 failing test(s), e.g. “scenes: a project whose scenes cannot be used is refused with the reason, and starts no renderer” |
| Render entry accepts a project whose scenes were not resolved | 1 failing test(s), e.g. “the Main composition refuses a project whose scenes are still references, whatever started the render” |
| A reference without a version is saved without one | 3 failing test(s), e.g. “Scenes: the editor opens a project that holds scene instances as its source, and refuses one it cannot resolve” |
| A click on a scene's layer makes it the selected clip | 1 failing test(s), e.g. “picking a scene's layer selects the scene, not a clip: Delete, Split and Duplicate then have nothing to act on” |
| A saved project that did not open is not kept | 7 failing test(s), e.g. “Project files: a saved project the preview cannot draw does not load at start, and its text is kept aside” |
| Saving goes on when the copy of an unopened project could not be kept | 2 failing test(s), e.g. “when the copy cannot be kept, the fallback project is never saved over the only saved copy” |
| Delete with the id of a scene's clip adds an undo step | 1 failing test(s), e.g. “scene content is locked: no editing action of the store reaches a clip or track a scene resolves to” |
| The frame size of a project with scenes can be changed | 1 failing test(s), e.g. “the frame of a project that holds scenes cannot be changed: a scene is used at the frame it was made for” |
| The shared gain and limiter make every sound 'approximate' | 9 failing test(s), e.g. “scenes: the Workbench export resolves the references itself and renders the resolved project, in one tab for a” |
| Sounds that were only measured or authored count as approved | 3 failing test(s), e.g. “Proof D: five sound clips start six frames earlier, two stay at frame 0, and six are approximate inside” |

15 of 15 faults were caught. Before and after the run the copy's tests were green (212 tests in the three files used). The UI wiring lines (which length the timeline and player read) are covered by the browser check only; one such fault was put into the copy and the browser check failed for the two 8-second projects (C and E). It did not fail for the 4-second projects: the editor shows an empty project 5 seconds long, which is also what a 4-second scene plus the preview second comes to.

## 12. Known limitations

1. **Linux only.** Windows verification is still required before merging into `main`.
2. **Nobody listened.** All sound statements are measurements or declarations.
3. **Scenes cannot be edited in the editor.** To change a scene's settings today, edit the project JSON and
   import it again.
4. **Sound that has to be made again needs the command line** (Python 3 with NumPy). The editor shows the
   picture and refuses the film export.
5. **Files are checked at Import, not at start-up.** A saved project whose artwork was deleted afterwards
   opens; the export server then refuses it with the file's name.
6. **One recovery slot.** A second saved project that fails to open replaces the first kept copy. The notice
   offers the download each time.
7. **Each scene export re-reads the card registry** in a child process (about 3.4 s here) before rendering
   starts. Simple and always current; it could be cached.
8. **The frame size of a project with scenes is fixed** to the scene's (1080×1920 for both shipped scenes).
9. **One scene version per scene** in the library (§5.5).
10. **Chinese and Russian texts are unreviewed.**
11. **ProRes and PNG-sequence exports of scene projects were not rendered in this phase.** They use the same
    resolved project and the unchanged export code.
12. **Software WebGL timing.** Render times here do not predict a machine with a GPU.
13. **The browser check needs Playwright**, which the repository does not install.
14. **The browser check cannot tell a 4-second scene's length from the editor's minimum** (both are 5 s in the player). The two 8-second projects do tell them apart.

## 13. Files and commits changed

Commits on `feature/phase-3b1a-workbench-scenes` (on top of `21939d4`):

| Commit | What |
|---|---|
| `dbfa85f` | feat(workbench): open, preview, save and export projects that use scenes (Phase 3B.1A). The implementation, its tests, the README section. The comparison renders of §9 came from this commit |
| `2b1dd75` | test(workbench): browser check waits correctly and can run single points. Check script only |
| `af5e175` | docs: first version of this report |
| `22d1421` | fix(workbench): the export note about scene sound is readable. Where the editor shows the note (`App.tsx`, `SceneNotices.tsx`, `styles.css`) and the browser assertion for it. The final browser run of §8 and the regression totals of §11 are from this commit |
| the commit that updates this file | this report with the final numbers |

| Area | Files |
|---|---|
| New: editor scene support | `workbench/src/alds/scenes.ts`, `open-project.ts`, `scenes-guard.ts`, `SceneTimeline.tsx`, `SceneInspector.tsx`, `SceneNotices.tsx`; `alds/src/scenes.ts` |
| New: shared helpers and types | `alds/scenes/lib/scene-report.mjs`, `scene-report.d.mts`, `scene-engine.d.mts` |
| New: export server step | `workbench/scripts/scene-export.mjs` |
| New: tests and tools | `workbench/scripts/test-workbench-scenes.mjs`, `ts-loader.mjs`, `verify-scenes-browser.mjs` |
| New: fixture | `alds/projects/scenes/mixed-scene-and-clips.json` |
| Changed: editor integration points (marked `ALDS`) | `workbench/src/store.ts`, `App.tsx`, `types.ts`, `i18n.ts`, `styles.css`, `preview/PreviewPanel.tsx`, `timeline/Timeline.tsx`, `timeline/ClipView.tsx`, `panels/Inspector.tsx`, `alds/CanvasEditor.tsx`, `alds/project-file.ts`, `remotion/Root.tsx` |
| Changed: export server | `workbench/vite.config.ts` (the refusal replaced by the resolve step), `workbench/scripts/project-check.mjs` |
| Changed: engine | `alds/scenes/lib/scene-engine.mjs` (refuses nested scenes and unknown instance settings; every refusal names its instance), `scene-files.mjs`, `card-library.mjs` (helpers moved to `scene-report.mjs`, re-exported) |
| Changed: tests | `workbench/scripts/test-alds.mjs`, `test-platform.mjs`, `test-themes.mjs`; `workbench/package.json` (`test:alds` runs the new file) |
| Docs | `alds/README.md`, this report |

Upstream video-shotcraft files touched: the editor integration points and `vite.config.ts` listed above, each
change marked with an `ALDS` comment. Shot recipes, Remotion demos, the gallery and the existing export
formats were not changed. No rendered media is committed.

## 14. Draft pull request and CI status

Draft pull request: [alds-stack/ALDS-Commercial-Motion-Library#7](https://github.com/alds-stack/ALDS-Commercial-Motion-Library/pull/7),
`feature/phase-3b1a-workbench-scenes` into `feature/phase-3b-scene-proof`. It holds only the Phase 3B.1A
commits. It is not subscribed to. Nothing was merged, force-pushed, rebased or deployed.

| Pull request | Branch | Head when this was written | State |
|---|---|---|---|
| [#5](https://github.com/alds-stack/ALDS-Commercial-Motion-Library/pull/5) | `claude/zealous-davinci-ajhnrm` into `main` | `43b3c25` | draft, unchanged |
| [#6](https://github.com/alds-stack/ALDS-Commercial-Motion-Library/pull/6) | `feature/phase-3b-scene-proof` into the branch of #5 | `21939d4` | draft, unchanged |
| [#7](https://github.com/alds-stack/ALDS-Commercial-Motion-Library/pull/7) | `feature/phase-3b1a-workbench-scenes` into the branch of #6 | `22d1421`, then the report commit | draft |

`main` is at `d1e42ea`, unchanged.

**CI: none ran, and none is claimed.** `.github/workflows/pr-checks.yml` triggers for pull requests into
`main` only. GitHub reported 0 check runs and 0 workflow runs for the pushed head. The workflow's test,
type-check and build steps were run locally (§11).

## 15. Recommended Phase 3B.1B scope

In order of value for a creator, smallest useful step first:

1. **Edit a scene instance's settings in the inspector** (text, colours, artwork from the existing upload
   picker, the timing settings with their ranges), with live preview and undo. The inspector already lists
   them; the scene file already declares types and ranges. This is the step that makes scenes usable without
   editing JSON.
2. **Move an instance on the timeline** (change `start`), with snapping, and delete an instance.
3. **Insert a scene** from a short list (two scenes today; a plain list, no thumbnail browser yet).
4. **Duplicate an instance** with a new id.
5. **Sound regeneration from the editor**: one server endpoint that runs the existing generator into the
   export's working copy, so the film export of a retimed scene stops needing the command line.
6. **Detach**: turn an instance into ordinary editable clips, one way, with a clear warning.
7. Windows verification of 3B.0 and 3B.1A together, before any merge into `main`.

Suggested split: 1 and 2 as 3B.1B; 3 and 4 as 3B.1C; 5 and 6 after a listening review of the regenerated
sound, since 5 makes that sound reachable by one click.

## 16. Decisions requiring my approval

| # | Decision | Recommendation |
|---|---|---|
| 1 | Review and merge order: this pull request targets `feature/phase-3b-scene-proof`, which targets the Phase 3A branch, which targets `main` | Keep all three as drafts until Windows verification; merge bottom-up afterwards |
| 2 | The engine now refuses unknown instance settings and nested scenes (it ignored them before). Stricter for hand-written project files | Keep. Silent ignoring hides typing mistakes such as `parametrs` |
| 3 | Version retention strategy of §5.5 | Approve as the plan; build it when the first scene needs a version 2 |
| 4 | Scope and split of Phase 3B.1B (§15) | Settings editing and moving first |
| 5 | Whether a retimed scene on its shipped sound may be exported from the editor with a warning (today: yes, with the "approximate" note in the export result) or should be held until someone has listened | Keep allowing it; the note travels with the export. A listening review of proof D would settle it |
| 6 | Whether to add Playwright as a development dependency so the browser check runs in CI | Not yet; decide together with Windows verification |
