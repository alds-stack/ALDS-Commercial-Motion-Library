# Phase 3B.1C: a commercial put together from scenes, inside the Workbench (library, add, duplicate, name)

Branch `feature/phase-3b1c-scene-library`, based on `feature/phase-3b1b-scene-customization` at `b47fa3d`.
Everything below was measured on one Linux machine (4 cores, headless Chromium, 3D drawn in software).
**Windows and macOS were not tested. No sound was listened to and no picture was judged by a person. Not production-ready on this evidence.**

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

A commercial can now be made from nothing inside the Workbench. **New commercial** gives an empty 9:16
project; the **Scenes** tab of the ALDS library lists the reusable scenes with a still, a description and
what can be changed; a scene is added at the end, at the playhead, or by dragging it onto the timeline; a
scene on the timeline can be duplicated and given a name. No project file has to be prepared by hand.

The 16-second demonstration (§12) was built this way, through the interface, from an empty project, and
exported with the Export button. Its picture and sound are the same as a command-line render of the project
file the interface saved (§15).

| Capability | Status | Evidence |
|---|---|---|
| New commercial: empty 1080×1920, 30 fps project; asks before replacing work; offers to export the project first; Cancel keeps everything | **Verified** | browser check [3], 4 cases (§2, §14) |
| Empty state that says how to begin, with a button to the Scenes library | **Verified** | browser check [3] |
| Scenes library, built from the scene files in `alds/scenes/`; a new scene file appears without code | **Verified** for the two scenes that exist; **Implemented** for a future file (unit test with a scene the Workbench has never seen) | browser check [4]; unit tests (§3) |
| Stills in the library, no live 3D in the list | **Verified** | browser check [4]: no `canvas` while the library is open; §16 |
| Preview of one scene before adding it; project, undo history and playhead untouched | **Verified** | browser check [5] |
| Add to end (after the last frame of content, never after the editor's extra second) | **Verified** | browser check [6], 3 cases, one with ordinary clips in the project |
| Insert at playhead; overlap is said, nothing is moved | **Verified** | browser check [6] |
| Drag from the library onto the timeline, with a frame marker and snapping | **Verified** | browser check [6] |
| Duplicate scene: inspector button, timeline button, Ctrl+D / Command+D; clip duplication unchanged | **Verified** (Command+D as a key event on Linux; no Mac was used) | browser check [7], 7 cases |
| Duplicate is independent of its original (edit, reset, move, remove) | **Verified** | browser check [7]; unit tests |
| Names for scenes on the timeline; ids never change; older project files open as before | **Verified** | browser check [8]; unit tests |
| A scene that does not fit the project's frame, or whose files are missing, is not added and the reason is said | **Verified** | browser check [9], 3 cases |
| Commercial length shown apart from the editor's length; end mark; scroll into view; scrolling while dragging | **Verified** | browser check [10] |
| Inspector: folding groups; "Fixed at 2.6 s with the current sound" before the slider is touched; one-sentence warning with details on request | **Verified** | browser check [11]; the counts come from the engine (1 of 36, 3 of 196) |
| One scene that needs new sound blocks the export of the whole film, whatever the other scenes have | **Verified** | browser check [12]; unit tests from 3B.1A/3B.1B unchanged |
| Three-scene commercial from an empty project, exported with the Export button | **Verified** | §12, §15 |
| Workbench export equals command-line render of the saved project file | **Verified** | the two files are the same, byte for byte: 480 of 480 frames, every sound sample, all 16 sound positions (§15) |
| A failed export says why (found and fixed in this phase) | **Verified** | unit test and a real failed export (§14.4) |
| Automatic sound regeneration, ripple editing, scene resizing, detaching a scene into layers | **Deferred** | out of scope for this phase |
| Windows and macOS; a person listening and watching | **Blocked** here | no such machine or person in this environment |

Tests: **416 pass, 0 fail** (379 before this phase, 37 new). Browser checks of the new
workflow: **41 passed, 0 failed** against the development server and **41 passed, 0 failed** against the production
build. The browser checks of 3B.1A and 3B.1B were run again: they pass on both builds, after one defect of this phase that they found was fixed and three of their expectations were brought in line with what this phase changes on purpose (§14.2).

## 2. Blank commercial creation

**New commercial** is a button in the top bar, between Export video and Export JSON.

- With nothing to lose in the current project (no clip, no scene, no brand settings) it starts the new one at once.
- Otherwise it asks, in a dialog that keeps the rest of the editor out of reach until it is answered. The
  dialog says what would be replaced ("Scenes in it: 3. Clips in it: 0.", "It also has brand settings."),
  offers **Export project JSON** right there (the same file the top bar's Export JSON writes; the dialog then
  shows "Saved as …" and stays open), and says that uploaded artwork, sounds and earlier exports are not
  deleted. **Cancel** and Escape leave the project, the undo history and what is saved exactly as they were.
- Starting is one undo step: Undo brings the previous project back while the page stays open.

The new project is 1080×1920 at 30 fps with the Workbench's near-black background `#0B0B0C`, two empty
tracks (Overlays, Shots) so that a title or caption can be dropped over the scenes, no clip, no scene and no
brand settings. It is called "Untitled commercial"; the name is edited in the top bar like any project name.

An empty commercial shows, in place of a black frame: "This commercial is empty. Add a scene to begin. A
scene is a ready-made shot with its own motion and sound; you change its artwork, text and colors
afterwards.", a **Browse scenes** button that opens the Scenes library, and a line that presets can still be
dragged onto a track. The timeline shows an empty Scenes row that says a scene can be dropped there.

Nothing on disk is touched by any of this. Import, Reset demo, the demo links and ordinary projects behave
as before (browser check [3], last case; the 3B.1A and 3B.1B browser checks, §14.2).

The dialog is the one place in this phase that interrupts: it stands between a person and the loss of their
work. Everything else (added, duplicated, refused, overlapping) is said in a line above the timeline that
can be dismissed and never blocks.

## 3. Scene library implementation

The ALDS tab of the library has a **Scenes** section beside Presets, Brand, Commercials and References.

**Where the list comes from.** `alds/scripts/gen-scene-index.mjs` writes `alds/src/scenes.ts`: one import
per `alds/scenes/*.scene.json`, in file-name order. It is called by `workbench/scripts/gen-index.mjs`, which
already runs before the development server, a build and the tests. So a scene file put into the folder is in
the library the next time one of those starts. No scene is named anywhere else: the panel, the inspector and
every check read the file. The generated module is committed (a fresh checkout builds without the step), and
a unit test fails when it differs from the folder.

**What an entry shows**, all of it read from the scene file:

| Shown | From |
|---|---|
| Name and description | `name`, `summary` |
| Still | `alds/public/scenes/<scene id>.jpg` (below); a plain tile with the name when there is none |
| Length, frame size, rate ("4.0 s · 120 frames · 1080×1920 · 30 fps") | `durationInFrames`, `width`, `height`, `fps` |
| "You can change: Product, Colors, Background, Rotation, Camera, Impact and effects" | the groups of its `parameters` |
| "Sounds: 7, timed to the scene. Changing its timing can need new sound from a render." | its `cues` and whether it has a sound recipe |
| "Fills the frame: it covers any scene under it." | `fillsFrame` (new, optional) |
| What is wrong, with no Add buttons | the engine's own check of the definition (`validateSceneDefinition`) |
| "This scene is made for 1080×1920 (portrait 9:16). This project is 1920×1080 (landscape 16:9). A scene is not stretched or cropped." | the scene's frame against the project's (§9) |

**Stills.** `alds/scripts/render-scene-stills.mjs` renders one frame of the scene itself, at the scene's own
settings, through `alds/scripts/render-project.mjs` (the path every other render takes), and scales it to a
small JPEG. The frame is the scene file's `posterFrame` (new, optional; the middle of the scene when it names
none). The two stills are committed (29.5 kB and 20.3 kB). The library shows these files and nothing live.

**Two optional fields were added to scene files**, both checked by the engine: `posterFrame` (a frame inside
the scene) and `fillsFrame` (true or false). Scene files without them are valid as before.

**Search** appears once there are seven scenes or more. With two it would be a control with nothing to do.

| | Status |
|---|---|
| The two existing scenes are discovered from the folder | **Verified** (browser check [4]: the entries equal what the Node-side engine reads from `alds/scenes/`) |
| A scene file the Workbench has never seen gets an entry from its own contents | **Implemented** (unit test with an invented "Bottle pour" scene); no third scene exists to try in a browser |
| A broken scene file is listed with what is wrong and cannot be added | **Implemented** (unit tests) |

## 4. Scene preview

Clicking a scene's still shows that scene on its own in the preview area, in place of the project: its still
frame first, paused. **Play** plays it with its sound. A bar under it offers **Add to end**, **Insert at
playhead** and **Close**.

How it is built: a second player over a project that exists only in that component, holding one instance of
the scene at the scene's own settings, resolved by the same engine as everything else. The editor's project,
its undo history and its playhead are not involved. The project's own player stays mounted, hidden and
paused, so closing the preview shows the project exactly as it was.

- No sound plays until Play is pressed. Opening a preview pauses the project's player.
- Only one scene is previewed at a time, so at most one 3D scene is drawn (§16).
- No server was added; the preview is the editor's own player.

Verified (browser check [5]): with a project open, playhead moved and two undo steps on the stack, a preview
was opened, played and closed. The saved project, the number of undo steps and the playhead were identical
before and after.

**Limitation.** The preview shows the scene at its own settings and with the default brand colors. Scenes
that take their colors from the project's brand (the hook-and-reveal scene) take the project's colors once
they are added. A preview in the project's brand is **Deferred**.

## 5. Insertion behavior

| Way | Where the scene starts |
|---|---|
| **Add to end** (the primary button) | right after the last frame of content: the end of the last scene or clip. The second of room the editor adds after it is not content and is never used to place anything. |
| **Insert at playhead** | at the playhead |
| **Drag onto the timeline** | at the frame under the pointer; a marker shows the frame while dragging; it snaps to frame 0, the playhead and the start and end of other scenes and clips (hold Alt for no snapping); the timeline scrolls when the pointer nears its edge |

What is written into the project is a reference and nothing else:

```json
{ "id": "can-spin", "scene": "alds-can-spin", "sceneVersion": 1, "start": 240 }
```

No setting is copied (the scene's own values apply until one is changed) and no track or clip is written.
The id is made from the scene's id ("can-spin", then "can-spin-2", …), is unique among the scenes and
against the ids of the project's own tracks and clips, and never changes afterwards.

**Before the scene becomes part of the project** it passes the checks a project file passes when it is
opened: the resolver (scene exists, version, settings, frame, sound, ids, nesting), the cards the scene
uses, and the files the new instance needs on the server the page comes from. If one fails, the reason is
said and nothing changes: not the project, not the undo history, not what is saved. The file check takes a
moment; if the project is replaced in that moment the answer is discarded and the editor says so.

**After a scene is added** it is selected, its settings open on the right, the timeline scrolls to it, the
preview and the length update, and the whole thing is one undo step. Existing tracks and scenes are not
touched.

**Overlap.** Nothing is moved and nothing is overwritten; there is no ripple editing. When the new scene
shares frames with another, the line above the timeline says so at once, for example:

> Added "Can spin with impact" (can-spin-2) at 2.00 s (frame 60). "Can spin with impact" (can-spin) is drawn on top of it from frame 60 to frame 120 (2.00 s). "Can spin with impact" (can-spin) fills the frame, so this scene cannot be seen there. The sounds of both still play. Nothing was moved: drag a scene on the timeline to separate them.

Both blocks get a "shares frames" mark, they are drawn in separate rows, and the inspector of either scene
repeats which one is on top. A new scene is written last in the project, so where it overlaps it lies under
the scenes that were already there. Both scenes keep their sound.

## 6. Duplication behavior

A selected scene is duplicated by **Duplicate scene** in its inspector, by the timeline's **Duplicate**
button, or with **Ctrl+D** (Windows, Linux) / **Command+D** (macOS). With a clip selected, the button and the
keys duplicate the clip as they always did.

The copy holds everything the original holds: scene, version, artwork, colors, motion and effect settings,
text, the sound choice and cue settings. It is a deep copy: no object is shared, so later changes to either
never reach the other. It gets:

- **an id of its own** ("can-spin" → "can-spin-2");
- **a suggested name**: "X copy", then "X copy 2" (a copy of a copy is not "copy copy");
- **a place**: right after its original when no scene uses those frames. When they are taken, it goes to the
  end of the commercial and the editor says so: *The frames right after the original are taken by another
  scene, so the copy "…" was placed at the end of the commercial, at 12.00 s (frame 360).* It is never laid
  over another scene.

It is listed right after its original in the project file, is selected, scrolled into view, and is one undo
step. A copy passes the same checks as a newly added scene (§5).

Verified in the browser (check [7]): a copy of a changed scene has the same settings; editing, resetting,
moving and removing the copy left the original as it was, and removing the original left the copy; a copy of
a scene with approximate sound keeps the warning; a copy of a picture-only scene stays picture-only and the
film is still not exported without its sound; three copies in a row gave three ids and three names; the
scene files and their pictures had the same SHA-256 before and after.

Two faults were found and fixed while building the demonstration through the interface (§14.4): Ctrl+D did
nothing right after a value had been typed into a number field, and Enter in the name field kept the
keyboard in the field.

## 7. Display names and identifiers

A scene on the timeline can carry a **name** ("Opening Product Reveal", "Peach Edition"). It is typed in the
**Name** field at the top of the scene's inspector, kept with Enter or by leaving the field, cancelled with
Escape; emptying it brings the scene's own name back. The timeline block shows the name in large type and
the id beneath it. Warnings and notices call a scene by its name.

| | |
|---|---|
| In the project file | `"name"` on the instance, optional, one line, 1 to 60 characters |
| Checked by | the scene engine (`INSTANCE_KEYS` now includes `name`); any other unknown field is still refused, with the same message as before |
| The id | never changes when a name changes, so references, cue ids and track ids stay what they were |
| The picture and sound | identical with and without a name: a unit test compares the tracks a project resolves to, and the browser check compares the resolved tracks of the project it built under two names |
| Older files | open and resolve as before (unit test and browser check [8] with the 3B.0 proof files) |
| Undo and redo | a name change is one step; typing the name it already has adds none |
| Scene definitions and file paths | not renamed, not touched |

## 8. Timeline behavior

- **Length.** The toolbar says, for example, "Commercial 16.00 s · 480 frames · editor shows 17.00 s". The
  first two are what is exported. The last is the editor's own length, which keeps a second of room after the
  last frame. A dashed line with "End 16.00 s" on the ruler marks where the film ends. An empty commercial
  says "Commercial: empty".
- **Transport.** The time after the slash under the preview is the commercial's length too
  ("00:12.00 / 00:16.00"). Before this phase it was the editor's padded length.
- **Order.** Rows stay chronological and the layer order of rendering is unchanged from 3B.1B.
- **After adding or duplicating**, the timeline scrolls so that the new block is in view.
- **While dragging** a block, or a scene from the library, near the left or right edge, the timeline scrolls
  and the block goes on moving (browser check [10]: 154 px scrolled while held; the block went from frame 160
  to frame 180).
- Moving, typing a frame or a time, snapping, selecting, removing, undo, redo and Fit work on added and
  duplicated scenes as on opened ones (they are the same instances).

## 9. Inspector improvements

**A. Groups fold.** Each group of settings (Product, Colors, Background, Rotation, Camera, Impact and
effects, Sound status) has a heading that folds it, with a count ("3 settings", "1 changed"). **Collapse
all** and **Expand all** are at the top. All groups are open at first; what a person folds is remembered in
the browser for that kind of scene.

**B. Sliders with one or few usable values say so first.** The counts come from the engine
(`parameterCompatibility`, the function behind the colored strips since 3B.1B); nothing is hardcoded.

| Setting | What the engine finds | What the inspector says before the slider is touched |
|---|---|---|
| Spin duration | 1 of 36 values fits the shipped sound | "Fixed at 2.6 s with the current sound. Any other value needs new sound. Moving the slider offers a preview of the picture without sound." |
| Time between glints | 3 of 196 | "3 of 196 values work with the current sound:" and three buttons, 0.26 s, 0.27 s, 0.28 s, that set the value |
| Settings where every value fits, or where the values were sampled | | nothing extra |

The strips under the sliders, the four outcomes of a timing change and the picture-only preview are as in
3B.1B.

**C. Body color.** The explanation that the artwork can cover the can's body color is still under that
control. It says what the setting does, not that a change will be visible.

**D. Warnings.** A scene with approximate or missing sound shows one sentence; the full explanation opens
under it on request. The protections themselves were not changed (§10).

## 10. Sound compatibility

Nothing in the sound engine was changed in this phase, and no sound file was written.

- A scene's cues belong to it and move with it. In the demonstration, moving the copy moved its seven
  sounds and left the other nine where they were (browser check [12]).
- Each scene on the timeline has its own sound choice. A copy starts with its original's choice and is
  independent from then on.
- A scene with **approximate** sound stays exportable with its warning; a copy keeps the warning.
- A scene that **needs new sound** is not exported silently. One such scene keeps the whole film from being
  exported even when every other scene has its sound (browser check [12]: three scenes, the middle one set to
  a timing its sound cannot follow; Export was refused with the scene named).
- There is no automatic regeneration, no new audio engine and no external service.
- The AAC start correction of the export is the one that existed; nothing was added to it.
- **No sound was listened to.** Positions, loudness and peaks in §15 are measurements; none of them is a
  listening approval, and no sound is marked as approved.

## 11. Project preservation

The saved project of the demonstration, exactly as Export JSON wrote it, is 1.7 kB: a name, the frame, two
empty tracks, the brand settings and three scene references with the settings that differ from each scene's
own. There is no clip of a scene in it. Tracks and clips are worked out from it for the preview and for a
render, and are never written back.

| Checked | Result |
|---|---|
| Adding and duplicating write references, never tracks | **Verified** (browser checks [6], [7]: the saved project holds `scenes` entries and no clip) |
| A refused or failed operation leaves the project, the undo history and what is saved as they were | **Verified** (browser check [9]; unit tests "is refused and changes nothing") |
| Previewing a scene changes nothing that is saved | **Verified** (browser check [5]) |
| Duplicating changes no shared file | **Verified** (SHA-256 of both scene files and both stills before and after the checks, [15]) |
| A commercial built from the library, exported as JSON and opened in another window is the same project | **Verified** (browser check [15]) |
| Removing every scene gives the empty state again; each removal can be undone | **Verified** (browser check [15]) |
| Project files from 3B.0, 3B.1A and 3B.1B open as before | **Verified** (their own browser checks, §14.2) |

## 12. Commercial assembly demonstration

**"ALDS zero · now in Peach"**, 16 seconds, 1080×1920, 30 fps. A fictional drink brand with two flavours,
Original and Peach. It was built by `workbench/scripts/verify-scene-library-browser.mjs --assemble`, which
drives the real editor in a browser: every step below is a click, a key or typed text in the interface. No
project file was imported and none was written by hand; the two pictures were uploaded through the
inspector's Upload control.

| Step in the interface | What it did |
|---|---|
| New commercial | empty 1080×1920, 30 fps project |
| Project name typed in the top bar | "ALDS zero · now in Peach" |
| Brand tab: name, tagline, accent `#F08A5D` | the project's brand colors, which the hook scene uses |
| ALDS → Scenes; still of "Headline hook into product reveal" clicked | the scene previewed on its own |
| Add to end (from the preview bar) | scene 1 at frame 0, 240 frames |
| Name field | "Opening Product Reveal" |
| Upload → product picture; kicker, headline, subline, close-up point, reveal line, close-up label, figure | the hook scene now belongs to the campaign |
| Add to end on "Can spin with impact" | scene 2 at frame 240 (the end of the content, not of the editor's 9.00 s), 120 frames |
| Name field; zoom amount 1.5 | "Original Can Spin"; the whole brand name stays inside the social safe zone at the closest point |
| Ctrl+D | scene 3 at frame 360, a copy, named "Original Can Spin copy" |
| Name field; Upload → label artwork; accent, background, glow, highlight colors; spin amount −1 | "Peach Edition": its own label, its own colors, turning the other way |
| Play, Export JSON, Export video | the files of §15 and §18 |

| | Expected | In the project the interface built | In the exported video |
|---|---|---|---|
| Frame | 1080×1920, 30 fps | 1080×1920, 30 fps | 1080×1920, 30 fps |
| Content | 480 frames, 16 s | "Commercial 16.00 s · 480 frames" | 480 frames, 16.000 s of picture (the file is 16.021 s long, §15) |
| Scenes | 3, at 0 / 240 / 360 | hook-reveal 0, can-spin 240, can-spin-2 360 | cuts measured at frames 240 and 360 |
| Sound clips | 16 | 16 (2 + 7 + 7) | 16 of 16 found, each on the sample it was placed on (§15) |
| First can impact | frame 299 | 299 | flash starts on frame 299 |
| Second can impact | frame 419 | 419 | flash starts on frame 419 |
| Own clips, warnings | none | 0 clips; all three scenes "sound fits" | |

The copy's settings in the saved file are its own: changing its label, four colors and spin direction left
"Original Can Spin" with only its `zoomAmount`.

**The campaign.** Copy on screen: "NEW · ALDS ZERO PEACH" / "ALDS zero. Now in Peach." / "A second flavour
joins the Original." / "Original and Peach." / "NEW FLAVOUR" / "2 flavours in the range". The only figure is
a count of what is shown. No taste, health, ingredient or performance claim is made.

**The artwork** is original and was made for this demonstration:

| File | What it is |
|---|---|
| `alds-zero-duo.svg` | a drawn picture of the two cans side by side (1000×1100), used by the hook scene as its product picture. The Original can carries the repository's own `alds-zero-can.svg` label; the Peach can carries the new label. |
| `alds-zero-peach-can.svg` | a 2050×1000 wrap label for the 3D can, in the layout of the repository's own label: off-black, tan lettering, peach "zero", a "PEACH" mark. Lettering is outlined from the OFL fonts the repository ships (Anton, Montserrat, Space Grotesk). |

Neither file is in the repository (they are a client's kind of upload); both are in the private archive of
§18 together with the project file, and `workbench/public/uploads/` is git-ignored. Section 18 says how to
reopen the project with them.

## 13. Creative limitations

Five frames of the exported video are in the comparison sheet (§18): the opening headline (frame 60), the
product introduction (frame 125), the first hero frame (frame 320), the second hero frame (frame 440) and
the final frame (frame 479). What was checked in them, by looking at the frames with the editor's safe-zone
guide on, and what remains:

| | |
|---|---|
| Brand name readable at both hero frames; whole "ALDS zero" inside the 9:16 social safe zone | yes, at zoom 1.5. At the scene's own 1.7 the "S" of "ALDS" left the safe zone at the closest point, which is why the demonstration sets 1.5. The previous Peach demonstration's cropping came from a higher zoom still. |
| Label faces the camera at the hero frames | yes: the can settles front-on from frame 318 (Original) and 438 (Peach) |
| Close-up of the hook scene | frames the "PEACH" mark and "NEW FLAVOUR" label; "ALDS" is cut by the top of the frame for about a second during the push-in. That is how this scene opens its reveal (a detail first, then the whole product), not a setting. |
| One color direction | near-black, tan and peach in all three scenes; the Original can keeps its green "zero", which is the product's own color |
| No placeholder wording | none on the artwork or in the copy |
| Claims | none (§12) |

Limitations that are real and stay:

- **The product is drawn, not photographed.** The hook scene shows a flat illustration of two cans; the can
  scenes show a 3D can. The cut from the illustration to the 3D can at 8 s is visible as a change of
  rendering style.
- **The two can scenes are the same shot twice** (one turns the other way, in other colors). For a real
  spot a second camera move would be better; the library has one can scene.
- **Two hits two seconds apart, with the same seven sounds each.** Nobody listened to how that repetition
  sounds.
- **The figure "2 flavours in the range" is small** next to the product at the end of the hook scene; the
  scene's layout decides its size.
- **In the last second of the hook scene the two cans sit in the middle third**, with empty space above the
  figure. The scene's layout was made for a taller product picture.
- **No person watched the film or listened to it.** The frames were inspected one by one as images; motion,
  pacing and sound were not judged by anyone.

## 14. Browser verification

A real browser (headless Chromium, a fresh profile for every case) was driven through the interface by
`workbench/scripts/verify-scene-library-browser.mjs`: clicks, drags, keys and typed text, with the result
read back from the page, from the browser's storage and from files the interface exported.

```bash
node workbench/scripts/verify-scene-library-browser.mjs --url=http://127.0.0.1:5173
```

### 14.1 Results for the new workflow

| | Passed | Failed | Skipped | Console errors |
|---|---|---|---|---|
| Development server (`npm run dev`) | 41 | 0 | 0 | 0 |
| Production build (`vite build` + `vite preview`) | 41 | 0 | 0 | 0 |

All runs in this section are on the final code of this phase (`93013fe`). The demonstration of §12 was built
and exported two commits earlier (`878fbb0`); the two later commits each change one marker attribute in the
page and nothing that is drawn. Built once more on the final code, without exporting, the project file the
interface saved is the same as the exported one except for the generated ids of its two empty tracks.

| Brief | Checks | What they cover |
|---|---|---|
| §3 New commercial | 4 | asks before replacing work; Cancel and Escape keep everything; Export project JSON from the question writes the project as it is; the new project is empty 1080×1920 at 30 fps and Undo brings the old one back; an empty project is replaced without a question; Browse scenes opens the library; Reset demo still works |
| §4 Library | 2 | entries equal the scene files as the Node-side engine reads them; stills only (no `canvas`); apart from presets, commercials and references |
| §5 Preview | 2 | project, undo steps and playhead identical after closing; plays on request; Add to end from the preview bar |
| §6 Adding | 5 | Add to end on empty, at the content end (not the editor's padded end), after ordinary clips; Insert at playhead with the overlap said and nothing moved; drag with marker, snap and one undo step |
| §7 Duplicating | 7 | inspector button; Ctrl+D, Meta+D and the timeline button, with clip duplication intact; safe placement when the next frames are taken; independence after edit, reset, move, remove; approximate and picture-only copies keep their state and protection; three copies, no scene file changed |
| §8 Names | 2 | name shown, saved, reopened, undone, redone, id unchanged, resolved tracks identical under two names; older files and the refusal of unknown fields |
| §9 Compatibility | 3 | a 16:9 project: reason said, nothing stretched, new 9:16 commercial offered; a missing scene file: named, nothing added; project replaced during the check: answer discarded |
| §10 Timeline | 3 | exported length apart from editor length, with end mark; scroll into view; scrolling while dragging |
| §11 Inspector | 3 | folding, all at once, remembered after reload; fixed and few-value statements equal the engine's values; one-sentence warning with details, body-color explanation kept |
| §12 Sound | 2 | sixteen clips, impacts at 299 and 419, a scene's sounds move with it; one scene needing new sound blocks the export |
| §15 Recovery | 3 | removing every scene and undoing each; export as JSON, reopen in another window, same project; scene files and stills unchanged (SHA-256) |
| §16 Window sizes | 5 | 1280×720, 1366×768, 1440×900, 1600×1000, 1920×1080: every control of the new workflow inside the window, nothing covered |

That is 41. Run separately with `--assemble`, one more check builds the demonstration of §12 from an empty
project (and, with `--export`, exports it): passed on the development server.

The other negative cases of the brief are unit tests, because they need a broken input that the interface
never produces: an invalid scene definition, a scene that is not in the library, a duplicate id, an id that
collides with a clip of the project, a name of the wrong shape (`workbench/scripts/test-scene-library.mjs`, §17).

### 14.2 The checks of the earlier phases, run again

| Check | Development server | Production build |
|---|---|---|
| 3B.1A `verify-scenes-browser.mjs` (open, preview, play, save, reopen, export) | 38 passed, 0 failed, 1 skipped (its export case was not asked for in this run; exports are §15) | 38 passed, 0 failed, 1 skipped (no export in a production build) |
| 3B.1B `verify-scene-editing-browser.mjs` (settings, artwork, timeline, undo) | 55 passed, 0 failed, 0 skipped | 46 passed, 0 failed, 6 skipped (four upload cases, two export cases) |

**Run as they were, these two checks did not pass**, which is what a regression run is for. The 3B.1A
check failed in nine places; the 3B.1B check, run after that, in three more. One cause was a defect of this
phase. The other three are expectations about things this phase changes on purpose.

| What the older checks expected | What they found | What was done |
|---|---|---|
| The settings shown for a scene are exactly the settings of its scene file | **A defect of this phase.** The new Name field was marked in the page as one of the scene's settings, so the list had one entry too many (3B.1B, 2 failures). A name belongs to one use of a scene, not to the scene. | Fixed in the editor: the marker is gone. The check is unchanged. |
| The time after the slash in the transport is how long the player runs (the content and one second) | It is now the film's own length (§8). (3B.1A, 8 failures; the same expectation is in 3B.1B in five places.) | How long the player runs is now on the same element. The checks read it there against the same numbers as before, and the 3B.1A check also expects the transport to show the content's length. |
| With a scene selected, Duplicate is unavailable and Ctrl+D does nothing | Both now copy the scene (§6). (3B.1A, 1 failure; once in 3B.1B.) | The checks now expect what that lock protects: the copy is one more reference to the scene with its own id, no layer of the scene becomes a clip of the project, and Undo takes the copy away. Split is still expected to be unavailable. |
| After the last scene is removed, the timeline has no Scenes row | A commercial with nothing in it now keeps one empty Scenes row that says where scenes go (§2). (3B.1B, 1 failure.) | The check expects no scene block, no error message, and no Scenes row other than that empty one. |

Nothing else in the two scripts was touched, and no expectation was dropped. The numbers in the table above
are with these changes, on the final code.
The counts are the ones the 3B.1B report gives for the same two checks (38 / 0 / 1; 55 / 0 / 0 and 46 / 0 / 6).

### 14.3 What differs in the production build

The production build is static files. It has no upload and no export, because both are part of the
development server (as in 3B.1A and 3B.1B).

- The new workflow needs neither until a picture is uploaded or a film is exported, so
  all 41 checks of the new workflow run there, and all 41 pass.
- The demonstration of §12 uploads two pictures and exports a film. It was built in the development server
  only.
- In the older checks the production build skips the cases that upload or export, as before:
  1 case in the 3B.1A check (export through the Export button) and 6 in the 3B.1B check (four that upload a picture, two that export).

### 14.4 Defects found by these checks and fixed

| Found | How | Fix |
|---|---|---|
| The Name field counted as one of the scene's settings in the page | the 3B.1B browser check, run again (§14.2) | the marker was removed |
| Ctrl+D did nothing right after a value was typed into a number field (the keyboard was still in the field) | building the demonstration through the interface | a number field holds no text for Ctrl+D to act on; the key now reaches the scene. In a field where words are typed it stays with the field. Unit test written first. |
| Enter in the Name field kept the keyboard in the field, so the next key went to the name | the same run | Enter keeps the name and leaves the field |
| **A failed export showed a line of a stack trace instead of the reason** ("at performWorkUntilDeadline (…scheduler.production.js:150)") | the first export of the demonstration failed: the editor's server had been started without the render browser this machine needs for 3D (`REMOTION_BROWSER_EXECUTABLE`, as in the earlier phases), so the scene could not start WebGL at frame 240 | the scene already words that failure in plain language; the export kept only the last 40 lines of the log and React prints about 170 stack lines after the message. The export now keeps the most recent error message of the whole log. Unit test written first (it failed with exactly that stack line), then confirmed with a real failing export: the editor now shows "ALDS: WebGL is not available in this render browser, so Label-Wrap Pack Shot cannot draw its 3D package … Update the graphics driver or render with one of those, then export again." |

The third one matters beyond this machine: a graphics failure is the most likely way an export fails on a
Windows computer, and before this fix the person would have been shown a stack line. It existed before this
phase; a project that opens with a scene without 3D made it visible.

Nine failures in the first run of the new script were mistakes in the script, not in the editor (a fresh
browser profile has nothing saved until the first change; a comparison that depended on key order; a wrong
expected sentence; a picture taken while the preview was still loading; the shape of a resolved sound clip).
They were corrected in the script; no check was loosened to pass.

### 14.5 What the browser checks do not show

- Linux and headless Chromium only. No Windows, no macOS, no Safari, no Firefox.
- Command+D was sent as a key event with the Meta key; no Mac keyboard was involved.
- Drag and drop was driven with synthetic mouse events. A real trackpad or mouse was not used.
- The checks read positions, texts, states and files. No person looked at the screen while they ran. The
  screenshots of §18 were looked at one by one by the model that wrote this report, not by a person.

## 15. Render comparison

The same project, rendered twice: once by the **Export video** button in the Workbench, once from a
terminal out of the project file the Workbench saved with **Export JSON**.

```bash
node alds/scripts/render-project.mjs alds-zero-now-in-peach.json --name=p3b1c-cli
```

**The two files are the same file, byte for byte** (SHA-256 `118ce0437634ac0d73c491bced3004ee752b8397eba4452611b057ba1d623dda`,
10,127,065 bytes). Everything below therefore holds for both.

| | Workbench export | Command-line render |
|---|---|---|
| Picture | H.264 High, 1080×1920, 30 fps | the same |
| Frames | 480 (decoded: 480) | 480 (decoded: 480) |
| Picture, frame by frame | 480 of 480 frames identical | |
| Sound stream | AAC 48 kHz stereo, starts at 0.0 s | the same |
| Decoded sound | 769,024 samples, identical sample for sample | |
| Loudness, true peak | −15.7 LUFS, −0.9 dBTP | −15.7 LUFS, −0.9 dBTP |
| Scene cuts (largest change of picture) | into frame 240 and into frame 360 | the same |
| Hit flash (largest rise in brightness) | frame 299 and frame 419 | frame 299 and frame 419 |
| Sound clips found in the decoded sound | 16 of 16, each on the sample it was placed on (offset 0) | 16 of 16, offset 0 |
| Render time | 642 s | 556 s |
| Peak memory (all processes of the render) | 2,382 MB | 2,212 MB |

The container is 16.021 s long: the picture is exactly 480 frames (16.000 s), and the sound stream ends
21 ms later because AAC is stored in whole blocks of 1,024 samples, as in the earlier phases. The export
applied its one existing sound-start correction ("Audio start aligned: the 42.7 ms AAC start-up (2048
samples) is now skipped on playback."); nothing was added to it.

The Workbench export took 86 s longer. The likely reason, not investigated: the browser that drove the
interface was recording its own screen on the same four cores at the time. Its memory figure includes the
editor's server.

**Where each sound is** (the sound file is searched for in the decoded sound of the video by
cross-correlation; "placed" is the frame the project puts it on):

| Scene | Sound | Placed on frame | Found at frame | Offset |
|---|---|---|---|---|
| Opening Product Reveal | riser | 47 | 47.01 | 0 samples |
| | hit | 83 | 83.01 | 0 |
| Original Can Spin | water-bed | 240 | 240.00 | 0 |
| | spin-whoosh | 240 | 240.00 | 0 |
| | zoom-riser | 256 | 255.99 | 0 |
| | **impact** | **299** | 299.01 | 0 |
| | pull-back | 314 | 314.01 | 0 |
| | can-open | 315 | 315.00 | 0 |
| | sparkle | 331 | 330.99 | 0 |
| Peach Edition | water-bed | 360 | 360.00 | 0 |
| | spin-whoosh | 360 | 360.00 | 0 |
| | zoom-riser | 376 | 375.99 | 0 |
| | **impact** | **419** | 419.01 | 0 |
| | pull-back | 434 | 434.01 | 0 |
| | can-open | 435 | 435.00 | 0 |
| | sparkle | 451 | 450.99 | 0 |

The hundredths in "found at frame" are the difference between a frame boundary and the nearest sample the
scene's sound sheet places the file on; the offset against that placed sample is zero for all sixteen.

**Artwork.** Both renders read the two uploaded pictures from `workbench/public/uploads/`. That the frames
are identical means both used the same pictures; the comparison sheet (§18) shows the Peach label and the
two-can picture in both rows.

**What the comparison does not show.** Both renders ran on the same machine, with the same headless browser
and the same software 3D. Identical files say that the Workbench and the command line take the same path,
not that another machine draws the same pixels. −15.7 LUFS is a measurement of the whole film. The first
eight seconds hold two sounds and the last eight hold fourteen, so the loudness is unlikely to be even across
the film; how uneven was not measured. Whether it is right for the film is a listening question, and nobody
listened.

## 16. Performance

Measured on this machine (4 cores, no graphics card: 3D is drawn in software), with nothing else running.

**How many 3D previews exist at once**

| Situation | 3D canvases on the page |
|---|---|
| The demo project, an empty commercial | 0 |
| Scenes library open (two stills) | 0 |
| One scene previewed from the library | 1 |
| Preview closed | 0 |
| A project of ten scenes (one hook, nine can scenes), playhead in five different can scenes | 1 each time |

There is never more than one. A scene's 3D canvas exists only while the playhead is inside that scene, and
the library draws none.

**Adding, duplicating, selecting** (development server, ten scenes built up one by one)

| Action | Until the new block is on the timeline | Then |
|---|---|---|
| Add to end, playhead on a scene without 3D | 88 to 154 ms | nothing more |
| Duplicate a 3D can scene (eight times, 3 to 10 scenes) | 319 to 500 ms; no trend with the number of scenes | one stall of 1.7 to 2.0 s while the copy's 3D canvas is created (the playhead moves to the copy so that the preview shows it) |
| Move the playhead into another 3D scene | | one stall of 1.0 to 1.2 s for that scene's 3D canvas |
| Select another scene (30 selections across ten scenes) | settings shown after 22 ms (worst 45 ms); two screen frames after 96 ms (worst 157 ms) | no stall |

**The same actions in the production build**

| Action | Until the new block is on the timeline | Then |
|---|---|---|
| Add to end, playhead on a scene without 3D | 39 to 56 ms | nothing more |
| Duplicate a 3D can scene (eight times) | 108 to 162 ms | one stall of 1.5 to 1.6 s for the copy's 3D canvas |
| Move the playhead into another 3D scene | | one stall of about 0.9 s |
| Select another scene (30 selections) | settings shown after 5 ms (worst 15 ms); two screen frames after 74 ms (worst 86 ms) | no stall |

The development server adds its own overhead to every action, as in 3B.1B. The stall for a 3D canvas is in
both builds.

**The scene engine's share** (Node, the pure functions the editor calls):

| Scenes in the project | Working out tracks and clips | Add to end | Duplicate |
|---|---|---|---|
| 3 | 0.9 ms | 0.6 ms | 0.6 ms |
| 10 | 0.9 ms | 1.1 ms | 1.2 ms |
| 30 | 2.2 ms | 2.1 ms | 1.9 ms |
| 100 | 5.2 ms | 6.9 ms | 6.1 ms |

What these numbers say:

- **More scenes do not make the editor slower in any way that was measurable up to ten scenes**, and the
  engine stays under 10 ms at a hundred.
- **The cost that is felt here is creating a 3D canvas**: one to two seconds each time the preview enters a
  3D scene, including right after adding or duplicating one. This machine draws 3D in software, which is the
  likely reason (the stall is the same in both builds and absent for the scene without 3D); it was not
  profiled. **How long it takes with a graphics card was not measured**; a Windows check on real hardware is
  still pending, and the renderer was not changed on the strength of these figures.
- Adding and duplicating render no film and start no export; the preview is the editor's own player.
- A 16-second film of three scenes took about ten minutes to export here (1.2 to 1.3 s per frame on
  average), with a peak of 2.2 to 2.4 GB.

## 17. Test results

All suites were run on the committed code of this phase (`93013fe`, in a separate copy of the repository so that the editor under browser test was not disturbed).

| Suite | Command | Result |
|---|---|---|
| ALDS presets, scenes, scenes in the Workbench, scene editing, scene library | `npm --prefix workbench run test:alds` | 279 passed, 0 failed (243 before this phase, 36 new) |
| Export errors and render output | `npm --prefix workbench run test:platform` | 85 passed, 0 failed (84 before, 1 new) |
| Themes and palettes | `npm --prefix workbench run test:themes` | 11 passed, 0 failed |
| Retired demos | `npm --prefix workbench run test:legacy` | 6 passed, 0 failed |
| Helper functions | `npm test` | 23 passed, 0 failed |
| Sound source script | `python3 -m unittest discover -s assets/scripts -p 'test_sfx_source.py'` | 12 passed, 0 failed |
| **Total** | | **416 passed, 0 failed** (baseline: 379) |
| Type check | `npx tsc -b` in `workbench` | no errors |
| Production build | `npx vite build` in `workbench` | built |
| Template type check | `tsc --noEmit` in `template` with the Workbench's packages, as CI does | no errors |
| Generated gallery files | `python3 gallery/sync-from-cards.py`, `python3 gallery/build-seo.py` | no file changed |

These are the commands the repository's workflow runs, run on this machine. No workflow ran (§19).

The themes suite needs the folder `template/node_modules` (the workflow links it to the Workbench's packages
before it runs the suite). Without that link it runs 8 of its 11 tests and ends with an error about a missing
package. It was run with the link, as the workflow does. This is older than this phase and worth knowing for
the Windows check.

**Existing tests that were changed**, all three because of something the brief asks for:

| Test | Change | Why |
|---|---|---|
| Two exact comparisons of timeline blocks in `test-workbench-scenes.mjs` | each expected block now also has `label` | a block carries the name it shows (§7) |
| One expected message in the same file | the list of allowed fields now reads "id, scene, sceneVersion, name, start, parameters, sound, cues" | `name` is a field of an instance; any other unknown field is refused as before |
| The 3B.1A and 3B.1B browser checks | see §14.2 | the transport shows the film's length; Duplicate copies a scene |

No test was removed or skipped, and none was changed to expect less.

**The 37 new unit tests.** `workbench/scripts/test-scene-library.mjs` (36), by subject: where a commercial
ends, ids and adding (4) · duplicating: independence, placement, repeated copies, sound standing (4) · names
(3) · overlap (1) · the library and its generated list (3) · a new commercial (2) · the required assembly
through the editor's own functions: 480 frames, sixteen sounds, impacts at 299 and 419 (1) · adding in the
editor: selection, undo, overlap, refusals, a project replaced during the check (5) · duplicating in the
editor (4) · renaming (1) · removing everything, save and reopen, scene files never written (3) · the
Ctrl+D and Command+D rules (2) · the two new scene-file fields and the stills (2) · what the editor says
afterwards (1). `workbench/scripts/test-platform.mjs` (1): a failed export reports its message when more
stack lines follow it than the log keeps.

**Fault injection** (in a separate git worktree at the phase's code, never in the checkout that renders):
33 faults were put into the new code one at a time, each followed by the unit tests of the five
files that cover scenes and exports (302 tests). **All 33 were caught by at least one failing
test.** After the last one the code was put back and the 302 tests passed again.

| Fault put in | Result |
|---|---|
| A new scene can get the id another scene already has | caught (11 failing) |
| A new scene's id can be one a track or clip of the project already begins with | caught (1 failing) |
| Add to end forgets the ordinary clips of the project | caught (3 failing) |
| Add to end forgets the scenes that are already there | caught (8 failing) |
| A scene made for another frame size is let in | caught (2 failing) |
| A scene made for another frame rate is let in | caught (1 failing) |
| A new scene is written without the version it was made with | caught (3 failing) |
| A new scene can start before frame 0 | caught (1 failing) |
| A duplicate shares its settings with the original | caught (2 failing) |
| A duplicate is put right after its original although another scene is there | caught (4 failing) |
| A duplicate takes the id of its original | caught (9 failing) |
| A duplicate is called exactly like its original | caught (4 failing) |
| A duplicate is listed at the end of the file, so it is drawn under everything | caught (1 failing) |
| A name longer than the limit is stored | caught (1 failing) |
| Giving a scene the name it has makes a new project | caught (1 failing) |
| An empty name is stored instead of removing the name | caught (2 failing) |
| Which of two overlapping scenes is on top is said the wrong way round | caught (3 failing) |
| Scenes that meet end to start are said to overlap | caught (4 failing) |
| The engine accepts anything as a scene's name | caught (1 failing) |
| A scene whose files are missing is added | caught (1 failing) |
| A scene is added to a project that was replaced while its files were checked | caught (1 failing) |
| A scene that does not fit the frame is added from the library | caught (1 failing) |
| A scene the resolver refuses is added | caught (1 failing) |
| Add to end starts after the editor's extra second, not after the last frame | caught (7 failing) |
| A scene that was added is not selected | caught (3 failing) |
| A new commercial is not 1080 × 1920 at 30 fps | caught (12 failing) |
| Starting a new commercial leaves the playhead where it was | caught (1 failing) |
| Ctrl+D in a text field duplicates the scene | caught (2 failing) |
| Ctrl+D right after a number was typed does nothing | caught (1 failing) |
| Ctrl+D with a clip selected duplicates nothing | caught (1 failing) |
| A scene file in the folder is left out of the library | caught (1 failing) |
| A failed export reports the last line of the stack | caught (1 failing) |
| A stack frame is taken for the error message | caught (1 failing) |

What this does and does not say: each of these rules is held in place by a test, so a later change that
breaks one of them will be noticed. It says nothing about rules nobody thought of. The faults were chosen by
the author of the code, and the four defects of §14.4 were found by running the editor, not by this table.

## 18. Files and commits changed

**Commits** on `feature/phase-3b1c-scene-library`, on top of `b47fa3d` (the head of 3B.1B):

| Commit | |
|---|---|
| `8cbb709` | Phase 3B.1C: scene library logic — add, duplicate, name, discover |
| `abc248a` | Phase 3B.1C: Scenes library, new commercial, add/duplicate/name in the interface |
| `68d1380` | Phase 3B.1C: browser check for the scene library workflow; Ctrl+D after typing |
| `878fbb0` | Export: a failed render reports its message, not the last line of a long stack |
| `8a17e72` | Browser checks of 3B.1A and 3B.1B follow two changes of this phase |
| `93013fe` | The Name field is not a scene setting; the 3B.1B check knows the empty Scenes row |
| the commit after these | this report and the README section |

**New files**

| File | What it is |
|---|---|
| `alds/scripts/gen-scene-index.mjs` | writes `alds/src/scenes.ts` from the scene files of `alds/scenes/` |
| `alds/scripts/render-scene-stills.mjs` | renders each scene's still for the library |
| `alds/public/scenes/alds-can-spin.jpg`, `alds-hook-reveal.jpg` | the two stills (29.5 kB, 20.3 kB), rendered from the scenes |
| `workbench/src/alds/scene-library.ts` | library entries, a new commercial, add, duplicate, rename, what is said afterwards |
| `workbench/src/alds/scene-ui.ts` | the small state of the new controls (notice, drag, dialog) |
| `workbench/src/alds/scene-keys.ts` | when Ctrl+D / Command+D copies a scene, a clip, or stays with a field |
| `workbench/src/alds/ScenesPanel.tsx` | the Scenes section of the library |
| `workbench/src/alds/ScenePreview.tsx` | a scene watched before it is added |
| `workbench/src/alds/NewCommercial.tsx` | the New commercial question and the empty state |
| `workbench/scripts/test-scene-library.mjs` | 36 unit tests |
| `workbench/scripts/verify-scene-library-browser.mjs` | the browser check and the assembly of §12 |
| `alds/docs/PHASE-3B1C-SCENE-LIBRARY.md` | this report |

**Changed ALDS files**

| File | Change |
|---|---|
| `alds/scenes/lib/scene-engine.mjs`, `.d.mts` | an instance may have `name`; a scene file may have `posterFrame` and `fillsFrame`; all three checked |
| `alds/scenes/lib/scene-edit.mjs`, `.d.mts` | content end, fit, new instance, duplicate, name, overlaps; snapping also knows the edges of clips |
| `alds/scenes/alds-can-spin.scene.json`, `alds-hook-reveal.scene.json` | `posterFrame`, and `fillsFrame` for the can |
| `alds/src/scenes.ts` | now generated |
| `workbench/src/alds/SceneInspector.tsx`, `SceneTimeline.tsx`, `SceneNotices.tsx`, `AldsPanel.tsx`, `scenes.ts` | name field, Duplicate, folding groups, short warnings with details, block names, drop target, notices |
| `alds/README.md` | a section on this phase |

**Changed upstream files** (each change marked `ALDS` in the code)

| File | Change |
|---|---|
| `workbench/src/App.tsx` | New commercial button; Ctrl+D / Command+D go through the scene rule first |
| `workbench/src/preview/PreviewPanel.tsx` | scene preview, empty state, the line that says what happened, the film's length on the transport |
| `workbench/src/timeline/Timeline.tsx` | the film's length and its end mark, Duplicate for a scene, scrolling to a new scene and while dragging, dropping a scene |
| `workbench/src/panels/LibraryPanel.tsx` | the Scenes section is reachable from the empty state |
| `workbench/src/store.ts` | `hasWork` (is there anything to lose) |
| `workbench/src/i18n.ts`, `styles.css` | the words of the new controls in English, Chinese and Russian; their styles |
| `workbench/vite.config.ts` | a failed export reports its message (§14.4) |
| `workbench/scripts/gen-index.mjs`, `workbench/package.json` | the scene list is generated with the other lists; the new test file is part of `test:alds` |
| `workbench/scripts/test-platform.mjs`, `test-workbench-scenes.mjs`, `verify-scenes-browser.mjs`, `verify-scene-editing-browser.mjs` | §17, §14.2 |

Nothing was added to `package.json` dependencies. No shot recipe, demo, gallery file, export workflow or
GitHub workflow was changed. No rendered video and no uploaded artwork is in the repository.

**Private review files** (sent with this report; none of them is in Git or on a public host)

| # | File | |
|---|---|---|
| 1 | `01-alds-zero-now-in-peach-16s.mp4` | the film as the Export button wrote it (10.1 MB) |
| 2 | `02-screen-recording-blank-project-to-export.mp4` | the interface from an empty commercial to "Exported", 79 s. The recording is the real run; the ten minutes of waiting for the export are shortened, and the cut is marked on screen. |
| 3 | `03-alds-zero-now-in-peach.json` | the project file as Export JSON wrote it |
| 4 | `03-04-project-and-artwork.zip` | the project file, the two pictures it needs (under the names it refers to, and as they were before upload), and a page that says how to open it |
| 5 | `05-scene-library.png`, `05b-scene-preview-before-adding.png` | the Scenes library; a scene previewed before adding |
| 6 | `06-blank-project.png` | the empty commercial |
| 7 | `07-scene-insertion.png` | after Add to end |
| 8 | `08-scene-duplication.png` | after Ctrl+D |
| 9 | `09-three-scene-timeline.png` | the three customized scenes |
| 10 | `10-comparison-frame-sheet.png` | ten frames of the Workbench export above the same frames of the command-line render |
| 11 | `11-test-and-browser-summary.md` | §14 and §17 as one page |
| 12 | `12-export-verification-summary.md` | §15 as one page |

**To open the demonstration again** (the archive's own page says the same): copy the two files of its
`uploads` folder into `workbench/public/uploads/`, start the Workbench, and Import
`alds-zero-now-in-peach.json`. Without the two pictures the Workbench does not open the project and says what is
missing. The archive also has the two pictures under the names they had before upload; uploaded again through
a scene's Upload control they get the same names, because an uploaded file is named after its own name and a
fingerprint of its contents.

## 19. Draft pull request and CI status

| | |
|---|---|
| Branch | `feature/phase-3b1c-scene-library` |
| Base | `feature/phase-3b1b-scene-customization` at `b47fa3d` |
| Draft pull request | [alds-stack/ALDS-Commercial-Motion-Library#9](https://github.com/alds-stack/ALDS-Commercial-Motion-Library/pull/9), draft, open, into `feature/phase-3b1b-scene-customization` |
| Earlier pull requests | 5, 6, 7 and 8 are still open drafts at the commits named in the brief (`43b3c25`, `21939d4`, `cfacd51`, `b47fa3d`, read from the remote right before this branch was pushed; `main` is at `d1e42ea`); nothing was merged, rebased or force-pushed |
| **GitHub CI** | **No workflow ran. Asked of GitHub after the push, for the pushed commit `93013fe`: 0 check runs, 0 statuses, 0 workflow runs.** |

The repository's workflows run for pull requests whose base is `main`. This pull request's base is the 3B.1B
branch, so no workflow was started for it, as for the pull requests of 3B.1A and 3B.1B. **No CI result
exists for this branch, and none is claimed.** What is reported in §17 are the same commands the workflow
runs, run on this machine.

Not done, on purpose: no merge, no force-push, no change to another branch, no deploy, no subscription to
pull request activity, no change to a workflow file.

## 20. Recommended next milestone

**Before more is built: run this on Windows, then merge the stack.** Five draft pull requests now sit on
top of each other (5 → 6 → 7 → 8 → this one), none merged, and none of it has run on the machine it is
meant for. Every further phase adds to what a Windows problem could undo. The check does not need new code:
open the Workbench on Windows, build the three-scene commercial from an empty project as in §12 (the archive
of §18 has the artwork), export it, and compare the numbers with §15. The fix of §14.4 means that if the 3D
scene cannot start there, the editor will now say so in words. A person should also watch and listen to the
exported film once: nobody has.

**Then, Phase 3B.2: more scenes, because two are not a library.** The assembly workflow is in place, and
what limits a commercial now is that there is one product shot and one hook. The demonstration had to use
the same can shot twice and ends without an end card. In order of value for a short product commercial:

1. **An end card scene** (brand lockup, offer line, call to action) built from the end-lockup preset that
   already exists as an ordinary clip. Every commercial needs one and none of the scenes provides it.
2. **A product shot for a flat product picture** (box, pouch, bottle photo), so that a product without a
   3D can model has a hero scene.
3. **A benefit or feature scene** (two or three short lines over the product).

Each with its sounds, a still for the library and the same tests the two existing scenes have. The library,
the inspector and the checks read scene files, so a new scene needs no interface code (§3).

Smaller things this phase left open, none of them urgent:

| | Status |
|---|---|
| A project file and its uploaded pictures travel separately (the archive of §18 does it by hand). A "these pictures are missing, choose them again" step on Import would cover it without a packaging system. | **Proposed** |
| Preview of a library scene in the project's brand colors | **Deferred** (§4) |
| Sound made again inside the editor when a timing changes | **Deferred** (out of scope here; the command-line render does it) |
| Ripple editing (moving later scenes when one is inserted) | **Deferred** (out of scope here) |
| Scenes in 16:9 and 1:1 | **Deferred** (a scene is used at the frame it was made for) |
| One-frame variation in the crane reveal seen in 3B.1B | unchanged; the suggestion from that phase is still open |
