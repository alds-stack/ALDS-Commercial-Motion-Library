# Phase 3B.1B: customizing scenes in the Workbench (settings, artwork, timeline, undo)

Branch `feature/phase-3b1b-scene-customization`, based on `feature/phase-3b1a-workbench-scenes` at `cfacd51`.
Everything below was measured on one Linux machine (4 cores, headless Chromium, 3D drawn in software).
**Windows and macOS were not tested. No sound was listened to by a person. Not production-ready on this evidence.**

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

A scene on the timeline can now be customized in the Workbench without opening a project file: select its
block, and the panel on the right shows its settings in named groups, with sliders, number fields, color
pickers, text fields and an artwork picker. Every change shows in the preview at once. A scene can be moved
along the timeline, removed, reset, and every one of these steps can be undone.

| Capability | Status | Evidence |
|---|---|---|
| Editable scene settings, generated from the scene files (16 for the can scene, 11 for the hook-and-reveal scene) | **Verified** | browser check [4]: every control compared with the scene file (§3, §11) |
| Artwork replacement from the picture list and by upload; original artwork one click away | **Verified** in the development server; upload is **not available** in the production build (§5) | browser check [5] |
| An upload that finishes late never lands on another scene or over a newer choice | **Verified** | two browser cases with a held-back upload, four unit cases |
| Four outcomes of a timing change: applied · applied with approximate sound · needs new sound · not possible | **Verified** | browser check [6]; the seven reviewed counts reproduced from the resolver (§4) |
| Picture-only preview for a timing whose sound must be made again; no film with sound leaves the editor in that state | **Verified** | film export refused by the server with the command to use; back to the original timing restores the sound |
| Live preview without a render; playhead and playback kept | **Verified** | browser check [7]; two checks assert that no render request is sent while a slider is dragged or a setting of each kind is changed |
| One undo step per finished gesture; nothing saved in mid-drag; refused values change nothing | **Verified** | browser checks [7], [8] |
| Reset of one setting and of all settings; overrides equal to the scene's value are removed, not stored | **Verified** | browser check [8], three save and reopen rounds [12] |
| Moving a scene: drag with snapping and a position readout, Escape cancels, start typed as frame or time | **Verified** | browser check [9], including the acceptance case with `proof-c-two-scenes.json` |
| Rows by time, not by file order (the reviewed defect) | **Verified** | reversed file order shares one row; overlap takes two; drawing order unchanged |
| Removing a scene: button, Delete/Backspace, toolbar Delete; never while typing | **Verified** | browser check [10] |
| Top bar no longer loses controls in narrow windows or after an export | **Verified** at 1280×720, 1366×768, 1440×900, 1600×1000, 1920×1080 | browser check [11], before and after measurements (§9) |
| Source project stays the saved form; no resolved layer is ever written | **Verified** | three edit, save and reload rounds; Export JSON opens as the same project |
| Unknown instance settings, unknown parameters and nested scenes still refused | **Verified** | browser check [12], unit tests |
| Real exports of customized projects equal the command-line render of the same saved JSON | **Verified**: 4 of 4 films byte-identical | §12 |
| ProRes 4444 and PNG sequence of a scene project (gap left by 3B.1A) | **Verified** as files; **nothing in them is transparent** (both scenes draw their own background) | §12.3 |
| Scene insertion, duplication, scene browser, Detach, sound made in the editor, migrations | **Deferred** | §18 |
| Windows verification | **Blocked** here (Linux container) | required before anything is merged into `main` |

Three defects were found by the browser checks during this phase and fixed before delivery (§11.4). One
limitation is new and worth knowing before review: with a label that wraps the whole can, the **can body color
has no visible effect**; the control now says so (§3.3).

## 2. Implementation architecture

**Approach, as proposed at the start and then built:**

1. **The source project is the only thing edited and saved.** A scene instance is one small entry in
   `project.scenes` (`id`, `scene`, `sceneVersion`, `start`, `parameters`, optional `sound` and `cues`). The
   layers and sounds a person sees are worked out from it each time (`sceneView(project)`), exactly as in 3B.1A.
   No edit touches a resolved layer, and none is ever saved.
2. **Edits are pure functions** in `alds/scenes/lib/scene-edit.mjs` (no React, no browser): `withParameters`,
   `withoutParameters`, `withStart`, `withSound`, `withoutInstance`. Each returns a new project object, or the
   *same* object when nothing would change. The resolved view is cached per project object, so a new object can
   never be answered from an old cache entry, and an unchanged one is not resolved again.
3. **A change in progress is a draft, not the project.** The store has `sceneDraft`: while a slider is dragged,
   text is typed or a block is moved, preview and timeline show the draft (`shownProject`), and the project,
   the undo history and the saved copy stay as they were. Letting go commits the draft as one undo step
   (`commitScene`); Escape or a refusal drops it (`cancelScenePreview`). Autosave only ever sees the project.
4. **The controls come from the scene files.** `sceneControls(sceneId)` reads names, kinds, defaults, groups,
   ranges, steps and units from the scene definition. The inspector contains no setting by name (a unit test
   reads the source file to make sure), so a new scene gets its panel without new interface code.
5. **Compatibility is asked of the real resolver, not written down.** `judgeInstance` resolves the instance as
   it would be and sorts the answer into the four outcomes of §4. The colored strip under a slider is the same
   question asked for each declared value of that slider with the instance's other settings as they are now.

Scene files gained presentation fields only: `groups` (display order), `help`, `multiline`, `eventLabels`
(plain names of moments, for refusal messages), and reworded `label`/`group`. The scene version did not change
and the resolved output of all 7 scene projects is byte-identical to before (hash compared).

Upstream files touched, each change marked `ALDS`: `workbench/src/store.ts`, `App.tsx`,
`timeline/Timeline.tsx`, `preview/PreviewPanel.tsx`, `styles.css`, `i18n.ts`, `package.json` (§15).

## 3. Supported customization controls

### 3.1 Can scene (`alds-can-spin`)

| Group | Setting | Kind | Range · step |
|---|---|---|---|
| Product | Label artwork | image | picture list or upload |
| Colors | Can body color · Lid and rim color · Accent color | color | #RRGGBB |
| Background | Background color · Background glow · Highlight color | color | #RRGGBB |
| Rotation | Spin amount | number | −1.5 to 1.5 turns · 0.05 |
| Rotation | Spin duration | number | 0.5 to 4 s · 0.1 |
| Camera | Zoom amount at the closest point | number | 1 to 2.5 × · 0.05 |
| Camera | Zoom peak | number | 10 to 90 % · 1 |
| Camera | Hold at the closest point | number | 0.1 to 3 s · 0.05 |
| Impact and effects | Impact, after the zoom lands | number | −0.25 to 0.25 s · 0.05 |
| Impact and effects | Splash intensity | number | 0 to 1.8 × · 0.05 |
| Impact and effects | First glint, after the impact | number | 0 to 2 s · 0.05 |
| Impact and effects | Time between glints | number | 0.05 to 2 s · 0.01 |
| Sound status | (read-only statements, and the sound choice of §4) | | |

### 3.2 Hook-and-reveal scene (`alds-hook-reveal`)

| Group | Setting | Kind | Range · step |
|---|---|---|---|
| Product artwork | Product image | image | picture list or upload |
| Headline and supporting text | Kicker above the headline | text | one line |
| Headline and supporting text | Headline · Supporting line | text | several lines |
| Product positioning | Close-up point, left to right · top to bottom | number | 0 to 100 % · 1 |
| Reveal text | Line over the reveal · Close-up label | text | one line |
| Product statistics | Counted figure | number | 0 to 1,000,000 · 1 |
| Product statistics | Figure suffix · Figure label | text | one line |
| Sound status | (read-only statements) | | |

### 3.3 How each kind of control behaves

- **Number**: a slider and a number field side by side, the unit after the field, the declared minimum,
  maximum and step from the scene file. A typed number between two steps goes to the nearest step.
- **Color**: the browser's color picker and a field for `#RRGGBB`. `c0c4c8` is accepted and written as
  `#C0C4C8`; `teal` is refused with an explanation. Only plain hexadecimal colors are ever saved: the scene
  engine does not take brand tokens, and none is offered here.
- **Text**: one line, or several where the scene file says `multiline` (headline, supporting text).
- **Image**: the Workbench's existing picker, with a thumbnail of the current artwork.
- **Every setting**: a dot and a Reset button appear when its value differs from the scene's own.
- Labels are the scene file's words. Internal names (`zoomPeak`, `glint-3`) are shown only inside the folded
  "Scene details" part at the bottom, for support.
- **Known limit, found in the browser:** the *can body color* is the color of the can under its label. With a
  label that wraps the whole can (all three bundled labels do), it is completely covered and changing it does
  nothing visible. The control now carries that explanation. Under a see-through label it shows at once
  (checked with an uploaded label: picture difference 0.00 under the full label,
  34.59 under the see-through one, on a 0 to 255 scale).

## 4. Sound compatibility behavior

A setting's declared range is not a promise. Whether a value can be used depends on the instance's other
settings and on the sound files that come with the scene. The editor asks the resolver and sorts the answer:

| Outcome | What the editor does | Example text shown under the control |
|---|---|---|
| **A · fits** | applies it, no message | |
| **B · approximate sound** | applies it; warning under the control, at the top of the panel, above the preview and on the block; export allowed and labelled | "6 sound effects use approximate timing. Current audio was created for the original animation." |
| **C · needs new sound** | does not apply it; explains; offers **Preview the picture without its sound** | "2.5 s was not applied. This timing needs regenerated audio. Spin whoosh: the whoosh rises and falls with a spin of this length (made for 2.6 s; here 2.5 s)." |
| **D · not possible** | does not apply it; explains; project and preview stay | "0.6 s was not applied. The last glint would fall outside the scene." |

A slider cannot be dragged into C or D: the thumb stays on the last usable value and the reason appears. The
strip under each slider shows the four zones before anything is tried.

**The reviewed counts, reproduced.** With every other setting at its default and the shipped sound, counted by
`parameterCompatibility` through the real resolver (asserted by a unit test; nothing is hardcoded in the editor):

| Setting | Declared values | Usable (A or B) |
|---|---|---|
| Spin duration | 36 | 1 |
| Time between glints | 196 | 3 |
| Zoom peak | 81 | 57 |
| Hold at the closest point | 59 | 59 |
| Spin amount | 61 | 60 |
| Impact, after the zoom lands | 11 | 11 |
| First glint, after the impact | 41 | 31 |

The counts move with the other settings: with the zoom peak at 40 %, a first glint 1.9 s after the impact is
usable; at the scene's own 55 % it is not. That is why even a **Reset** is judged like any other value: the
reset of the zoom peak in that case is refused with "55 % was not applied. The second glint and the last glint
would fall outside the scene."

**Picture-only (outcome C).** The button applies the value and marks the instance `"sound": "regenerate"` in
one undo step. From then on the preview is labelled "Picture only", the block says its sound is not made, and
the server refuses a film export with the command that makes the sound
(`node alds/scripts/render-project.mjs …`). The editor never runs Python and never regenerates sound. When the
timing is put back, the Sound status group offers **Use the scene's sound**; it is a separate click on purpose,
so an explicit sound choice is never dropped silently. A still frame and a PNG sequence carry no sound and are
still exported, labelled as a picture.

A warning is shown under a control only when that change *causes* it. Touching an unrelated setting of an
already retimed scene does not repeat the warning there (the box at the top of the panel keeps saying it).

## 5. Artwork replacement

- **Where:** can scene → *Label artwork*; hook-and-reveal scene → *Product image*.
- **How:** pick from the list of pictures in the Workbench, or upload a local file (development server only:
  the upload service is part of it; the production build shows "could not be uploaded … The artwork was not
  changed").
- **Checked before it is applied:** the file must be served, must not be the app's own page in disguise, and
  must decode as a picture in the browser. A file that fails leaves the previous artwork in place and says why:
  "“not-a-picture-….png” is not a picture this browser can show. The artwork was not changed."
- **What changes:** only the artwork reference of that one instance. Geometry, camera, lighting, motion and the
  way the label is wrapped are untouched. Another instance of the same scene and the scene file keep theirs.
- **Back to the original:** the *Original artwork* button removes the override.
- **Late uploads:** every request is numbered per instance and setting. A result is applied only if it is still
  the newest request for that instance and setting, and it is always applied to the instance it was started
  for, never to "whatever is selected now".
- **Saved form:** the path of the picture (`uploads/<name>-<8 hex>.<ext>` for an upload). Uploaded files live in
  `workbench/public/uploads`, which git ignores; none is committed. **A saved project that uses an uploaded
  picture needs that file when it is opened on another computer.** The panel says so next to the picker.
  Packaging a project with its files is not part of this phase.

## 6. Live preview behavior

- The preview shows the draft through the existing preview pipeline. No render is started by an edit: two
  browser checks count the requests to the export service while a slider is dragged and while a setting of each
  kind is changed, and the count is 0.
- The playhead stays where it is; playback goes on through an edit (frame 37 → 57 → 78 before, right
  after and 0.6 s after a typed value, while playing).
- Picture difference caused by one change, preview before against preview after, mean per color value (0–255):
  lid color 1.67, accent color 2.20, background color 12.44, background glow 2.03, spin amount 1.64, zoom amount 28.30, zoom peak 6.04, splash intensity 0.53, first glint 0.98; in the other scene: headline 9.86, supporting line 0.31, close-up point 1.78, counted figure 0.49.
- **Edit transactions:**

| Action | Undo steps | Saved while in progress |
|---|---|---|
| one slider drag through five values | 1 | no |
| one typed number (Enter or leaving the field) | 1 | no |
| one color chosen in the picker · one typed color | 1 each | no |
| one finished text edit (leaving the field, or a 1.2 s pause in typing) | 1 | no |
| one artwork change | 1 | no |
| one block moved on the timeline | 1 | no |
| a value typed that is already the value | 0 | |
| a refused value · a cancelled drag · Escape in a text field | 0 | |

- Ctrl/Cmd+Z works while a slider or a color field has the focus; inside a text field it stays the field's own
  undo, as browsers do.

## 7. Timeline editing

- **Move:** drag a scene block sideways. The block, its layers and its sounds move together because only the
  instance's `start` changes. A readout above the block shows "starts at frame N · S s · Esc cancels".
- **Snap:** to the start of the timeline, the playhead, and the start and end of other scenes and clips, within
  6 pixels. Holding Alt turns snapping off. The block lands on whole frames and never before frame 0.
- **Type:** *Start frame* and *Start time* fields in the panel. A negative start is placed at 0 and says so.
- **Cancel:** Escape during a drag puts the block back; no undo step, nothing saved.
- **Nothing else moves.** Other scenes and the project's own clips keep their place; gaps are kept; overlaps
  are allowed and shown on separate rows.
- **Rows (the reviewed defect):** rows are now given by time. Two scenes that do not overlap share one row
  whatever their order in the file; overlapping scenes take two rows. The order of drawing is still the order
  in the file and is not changed by a move.
- **Remove:** *Remove scene* in the panel, Delete or Backspace with the block selected, or the timeline's
  Delete button. Keys do nothing while the focus is in a field, on a slider or on a button. Only the selected
  instance goes; the scene file and its assets are never touched; removing the last scene leaves an ordinary
  empty project. Undo restores the instance exactly.
- **Still locked:** trimming, Split, Duplicate, per-layer edits and canvas edits of a scene's picture.

**Acceptance case** (`proof-c-two-scenes.json`, second block dragged in the browser from 120 to 150):

| Expected | Found |
|---|---|
| first instance stays at 0 | 0 |
| second instance 120 → 150 | 150 (saved `start`), shown 133, 144, 150 during the drag, 120 saved until release |
| first impact stays on frame 59 | 59 |
| second impact 179 → 209 | 209 |
| content length 270 frames | 270 (the editor shows 300: its existing 1 s of padding) |
| the fourteen sound clips keep their place relative to their scene | both scenes: "7 sound clips, each on the frame it has at the scene's default timing" |
| no new sound warning | none; both blocks stay "ok" |

## 8. Undo, reset and recovery

- **Reset** (one setting) removes that override. **Reset all settings** removes all of them and keeps the
  instance's id, scene, version, position, sound choice and cue settings, the other instances, the project's
  own tracks and its brand. Both are one undo step each and are reversed by Undo.
- A value equal to the scene's own is not stored: the override is removed instead. After three rounds of edits
  the second instance of the two-scene proof holds 7 overrides, none repeated.
- **Undo/Redo** keep the scene selected if it still exists, and drop any draft.
- **Invalid edits** change nothing: project, saved copy, undo history and preview stay, and the editor never
  goes blank because of a slider.
- If a reset changes the sound's standing, it shows (the warning appears or goes; Undo brings it back).

## 9. Responsive layout

**Cause of the reported overflow:** the top bar was a single row that could not wrap. Its content needs about
1,500 px idle and about 1,760 px after an export, so controls left the window on the right.

**Before** (controls outside the window):

| Window | Idle | After an export |
|---|---|---|
| 1280×720 | Import, Reset demo, language | Export again, Export JSON, Import, Reset demo, language |
| 1366×768 | Reset demo, language | Export again, Export JSON, Import, Reset demo, language |
| 1440×900 | language | Export JSON, Import, Reset demo, language |
| 1600×1000 | none | Reset demo, language |
| 1920×1080 | none | none |

**Fix (no redesign):** the actions are one group that moves to a second row and wraps inside it when the row
is too narrow; the project-name field gives way first (down to 90 px, long names end in an ellipsis, the full
name is in the tooltip); the notes about an export hang below the bar whatever its height.

**After:** no control outside the window or covered, in English and with the longer Russian labels, with an
ordinary project, a scene project and a 100-character project name. Bar height: 

| Window | Idle (English) | Idle (Russian) | After an export |
|---|---|---|---|
| 1280×720 | 82 px | 117 px | 117 px |
| 1366×768 | 82 px | 82 px | 117 px |
| 1440×900 | 82 px | 82 px | 82 px |
| 1600×1000 | 50 px | 82 px | 82 px |
| 1920×1080 | 50 px | 50 px | 50 px |

50 px is one row, 82 px two rows, 117 px three rows. The area below the bar gets that much shorter.

At all five sizes the scene panel is 299 px wide with 174 px sliders, no control leaves the panel, sound
warnings are readable, a number can be typed and a block can be selected and moved. Desktop only; no mobile
layout was built.

## 10. Source project preservation

- Saved, autosaved and exported JSON is always the source project. The browser check reads the saved text for
  resolved layers after each round and finds none.
- **Three consecutive rounds** of edit → autosave → reload in one browser profile: every customization is
  there after each reload; an override set back to the scene's value disappears instead of piling up; ids,
  scene references, versions and cue settings are unchanged; a reloaded project starts with no undo steps.
- **Export JSON** after the third round is equal to the saved source and opens in a fresh profile as the same
  project.
- Changing one instance never changes another instance or the scene file (browser and unit tests).
- Still refused, with the project left as it was: an instance setting the engine does not know (`trim`), an
  unknown parameter (`wobble`), a scene inside a scene.

## 11. Browser verification

Script: `workbench/scripts/verify-scene-editing-browser.mjs` (new). It drives a real Chromium in a fresh
profile per case and does what a person does: clicks, drags, types, picks, uploads, reloads. Playwright is not
a dependency of the repository; it was taken from the machine.

### 11.1 Results

| Mode | Passed | Failed | Skipped |
|---|---|---|---|
| Development server | 55 | 0 | 0 |
| Production build (`vite preview`) | 46 | 0 | 6 |

Skipped in the production build, because the service does not exist there: C · a film export of the picture-only project is refused · a local picture is uploaded and becomes the artwork · a file that is not a picture is refused after upload; the artwork stays · stale upload: a slow upload does not land on the scene that is selected when it finishes · stale upload: a slow upload does not overwrite a later choice · after an export every control of the top bar is still inside the window, at the five sizes.
In their place the production run checks that a chosen file changes nothing and that the reason is shown.
The six demonstrations were also run against the production build without their uploads and exports:
6 of 6 passed.

**One check failed in the first final run and was corrected, in the check, not in the editor.** "The uploaded
picture is still the artwork after a reload" read the picker's list in the instant before the list of uploaded
pictures had arrived from the server (it failed in 3 of 5 runs). The saved project held the right file every
time, and the picker showed the file's name the whole time. The check now reads what a person reads: the name at
once, the list entry once the list is there. The numbers above are from the run after that correction.

The 3B.1A check (`verify-scenes-browser.mjs`) was run again: development 38 passed, 0 failed, 1 skipped, production 38 passed, 0 failed, 1 skipped.
Two of its assertions were updated on purpose, because this phase changes what they described: a scene block
may now be moved and removed (the check keeps everything that is still locked: no trim, Split, Duplicate or
canvas edit), and the scene's moments are in a folded part of the panel. Everything else in it runs unchanged.

Projects covered: ordinary (the bundled demo and `alds-zero-can-spin.json`), the six scene proofs and
`mixed-scene-and-clips.json`.

### 11.2 Demonstrations (all through the interface; no project file was edited by hand)

| | What was done | Result |
|---|---|---|
| A | ALDS zero scene: uploaded an original placeholder label ("ALDS PEACH", drawn for this check), changed body, lid, accent, background, glow and highlight colors, spin −1 turn, zoom 1.9×, splash 1.4×, exported | **Verified** · artwork uploads/alds-peach-label-84b6d092.svg; 6 colors, spin −1 turn, zoom 1.9×, splash 1.4×; exported (file of 2026-12-30-11-45-55) in 194 s |
| B | two-scene proof: only the second instance customized (artwork, four colors, spin, splash), moved to frame 150, saved, reopened, exported | **Verified** · first instance untouched; second: 9 settings of its own, start 150; exported (file of 2026-12-30-11-49-42) in 406 s |
| C | zoom peak 55 → 50 %: impact 59 → 53, five sound clips six frames earlier, six cues approximate, two still at frame 0, exported with the warning | **Verified** · impact 59 → 53; moved 6 frames earlier: Push-in riser, Hit + splash, Can open + fizz, Pull-back air, Glint tings; 6 approximate; exported (file of 2026-12-30-11-56-42) in 214 s with the warning |
| D | spin duration 2.6 → 2.5 s: refused with the reason; picture-only preview; film export refused; back to 2.6 s and the scene's sound | **Verified** · refused: "2.5 s was not applied. This timing needs regenerated audio. Spin whoosh: the whoosh rises …"; film export: Scene "zero": its sound has to be made again for this timing ("sound": "regenerate"), and the editor does not make sound; back at 2.6 s with the scene's sound |
| E | hook-and-reveal scene: kicker, three-line headline, two-line supporting text, product image, focus, reveal texts, counted figure 4800 " lines", exported | **Verified** · 11 settings of its own; headline on three lines; exported (file of 2026-12-30-12-00-26) in 46 s |
| F | reset one, refused value, refused picture, reset all, undo, redo, remove, restore, save, reopen | **Verified** · reset one, refused value, refused picture, reset all, undo, redo, remove, restore, save, reopen: the first scene untouched; the second keeps its one new color and the reset splash |

The settings in A were chosen to be easy to see, not to look good: at 1.9× the can's label runs out of the frame
at the closest point. The film shows what the controls do; it is not a finished commercial.

### 11.3 What the browser checks do not show

- Sound is checked as text and as placement, never by ear.
- Dragging was done with a mouse. Touch and pen were not tried.
- A drag does not scroll the timeline: to move a scene beyond the visible part, type its start or zoom out.

### 11.4 Defects found by these checks and fixed

| Found | Cause | Fix |
|---|---|---|
| A drag stopped dead when the block changed rows (leaving or entering an overlap) | the pointer was followed on the block, and a block that changes rows is a new element | the pointer is followed on the window for the length of the drag |
| The sound warning appeared under whichever control was touched next | the note showed the instance's standing, not what the change caused | a note is shown only when the change alters that standing |
| The timeline's Delete button stayed off with a scene selected | it knew only clips | it removes the selected scene, like the Delete key |

## 12. Render and export comparison

Each customized project was exported twice from the same saved state: as a film with the **Export video** button and as its project file with **Export JSON**. The project file was then rendered from the command line (`node alds/scripts/render-project.mjs <file>.json`) and the two films compared.

### 12.1 Workbench export against command-line render of the same exported JSON

| Project | Frames · size · length | Picture, frame by frame | Sound, sample by sample | Whole file | Loudness · true peak | Export button | Command line |
|---|---|---|---|---|---|---|---|
| A · customized ALDS zero | 120 · 1080×1920 · 4.011 s | 120 of 120 identical | identical (192,512 samples) | same bytes | -15.2 LUFS · -1.1 dBTP | 194 s · 2336 MB | 194 s · 2146 MB |
| B · two instances, second customized and moved | 270 · 1080×1920 · 9.003 s | 270 of 270 identical | identical (432,128 samples) | same bytes | -15.3 LUFS · -1.0 dBTP | 406 s · 2339 MB | 377 s · 2166 MB |
| C · retimed (zoom peak 50 %) | 120 · 1080×1920 · 4.011 s | 120 of 120 identical | identical (192,512 samples) | same bytes | -15.1 LUFS · -0.9 dBTP | 214 s · 2307 MB | 200 s · 2117 MB |
| E · customized hook and reveal | 240 · 1080×1920 · 8.021 s | 240 of 240 identical | identical (385,024 samples) | same bytes | -21.9 LUFS · -6.9 dBTP | 46 s · 2455 MB | 39 s · 2744 MB |

Times are wall-clock for the whole export; memory is the peak resident memory of the process tree (for the Export button: the development server and the renderer it starts). 30 fps, H.264 High, AAC 48 kHz stereo, audio starting at 0.000 s in every file.

One more cross-check came for free: the retimed film of demonstration C, made by dragging a slider, has the same bytes as last phase's render of `proof-d-retimed.json`, the project that was written by hand for the same retiming.

### 12.2 Where the sound is, and where the hit is

Each cue's file was located in the decoded sound of the exported film by cross-correlation and compared with the frame the scene report gives it. The hit flash was located as the largest jump in picture brightness.

| Project | Cues found | Largest offset from the placed position | Approximate cues | Hit flash on frame |
|---|---|---|---|---|
| A · customized ALDS zero | 7 | 0 samples | 0 | 59 |
| B · two instances, second customized and moved | 14 | 0 samples | 0 | 59, 209 |
| C · retimed (zoom peak 50 %) | 7 | 0 samples | 6 | 53 |
| E · customized hook and reveal | 2 | 0 samples | 0 | (no flash in this scene) |

Retimed project (C), frame of each sound clip: zoom-riser 16 → 10, impact 59 → 53, can-open 75 → 69, pull-back 74 → 68, sparkle 91 → 85; unchanged: water-bed 0, spin-whoosh 0. Five clips are six frames earlier and the hit flash moved from frame 59 to frame 53 with them.
Two-scene project (B): the first scene's 7 clips are on the frames they have in project A (0, 0, 16, 59, 75, 74, 91); the second scene's 7 clips are on the same frames plus 150 (150, 150, 166, 209, 225, 224, 241).

**These are measurements of position and level. Nobody listened to anything, and no sound is marked as approved.** The existing output protection (a film is published only when complete) and the single 42.7 ms AAC start correction were left as they are; no second correction was added.

### 12.3 ProRes 4444 and PNG sequence of a scene project

| Export (with the Export button) | File | Against the command-line render | Alpha, every frame |
|---|---|---|---|
| E · hook and reveal · MOV ProRes 4444 | prores 4444 1080×1920 30/1 yuva444p12le · 240 frames · 172 MB · PCM sound | same bytes · 74 s against 62 s | lowest 4095, highest 4095 of 4095 in 240 frames: **fully opaque** |
| A · customized can · MOV ProRes 4444 | prores 4444 1080×1920 30/1 yuva444p12le · 120 frames · 148 MB · PCM sound | same bytes · 268 s against 261 s | lowest 4095, highest 4095 of 4095 in 120 frames: **fully opaque** |
| E · hook and reveal · PNG sequence | 240 files, `element-000.png` to `element-239.png`, 1080×1920 | 240 of 240 files identical · 47 s against 44 s | 240 files rgb24: **no alpha channel in the files**, the frames are opaque |

**Finding: both formats are produced correctly from a scene project, and neither contains anything transparent.** Both scenes draw a background of their own that fills the frame (the can scene its water background, the hook scene its stage), and a scene has no setting to leave it out. The editor's note after the export says the same: "alpha constant 255 (no transparency in sampled frame)". The measurement above confirms it for every frame, not only the sampled one.

Control, to make sure the export path itself still carries transparency: the ordinary (non-scene) project `alds/projects/alds-zero-can-spin.json`, with its *Background* track hidden by the eye button, exported as ProRes 4444 with the same Export button: alpha from 0 to 4095 of 4095 over 120 frames, so the can stands on a transparent frame. A transparent can is therefore possible today from the ordinary project, and not from the scene.

Status: ProRes 4444 and PNG-sequence export of scene projects **Verified** as files (they render, and equal the command-line render). Transparent output of a scene **not available**: it needs a scene setting that leaves the background out (**Proposed**, §18). Import of these files into an editing program was not tested.

### 12.4 What the comparison does not show

- The Export button and the command line share the renderer, so identical files show that the editor sends the project unchanged and that the server resolves it the same way. They do not show that the picture is right; the screenshots, the frame sheet and the films are for that.
- One machine, one run each. Render times vary by a few percent between runs.
- Project A uses an uploaded picture. The command-line render found it because it ran on the same computer (§5).

## 13. Performance and limitations

**Measured** on this machine with nothing else running: one slider dragged through 24 positions, three rounds
per case; the figures are the medians of the rounds and the worst single step.

| One slider step | Development server (how the editor is run today) | Production build |
|---|---|---|
| Scene without 3D (hook and reveal): the editor's own work | 17–21 ms (worst 35) | 3–4 ms (worst 11) |
| Scene without 3D: until the browser has drawn two frames | 33 ms (worst 51) | 33 ms (worst 36) |
| 3D can scene: the editor's own work | 166–182 ms (worst 307) | 23–24 ms (worst 37) |
| 3D can scene: until the browser has drawn two frames | 600–656 ms (worst 824) | 460–483 ms (worst 629) |

| The scene engine's share, measured in Node | |
|---|---|
| Judging one tried value | about 0.3 ms |
| Resolving a changed project for the view | about 0.3 ms |
| The compatibility strips of all nine number settings of the can scene, first time | about 130 ms, worked out after the panel is drawn, then kept per set of other settings |
| A setting with 1,000,001 declared values (counted figure) | sampled at 200 values, never walked |

What these numbers say:

- **The scene without 3D follows a slider at once.** The change is on screen within two screen frames (33 ms).
- **The 3D can lags behind a slider by about half a second on this machine**, in both builds. Two frames of the
  can take that long here, where 3D is drawn without a graphics card. That is an inference from the two rows
  above (the same editor, the same step, with and without 3D), not a profile of the renderer.
  **How it feels on a computer with a GPU was not measured.**
- In the development server the editor's own work for the can scene is about 150 ms more than in the production
  build. The cause was not investigated. It matters because the development server is how the editor is run
  today (upload and export exist only there).
- Under load the figures rise: the full browser check, run while another job was using the machine, measured
  271 ms (worst 393 ms) and about 890 ms (worst 1140 ms) for the same can-scene step.
- No film is rendered while a control moves: the preview is the editor's own player. Two browser checks assert
  that no export request is sent while a slider is dragged and while a setting of each kind is changed.

**Limitations**

- Labels of settings and the reasons that come from the scene engine are English only. The panel's own words
  (buttons, hints, warnings) are in English, Chinese and Russian.
- The can body color is hidden by a full-wrap label (§3.3).
- A typed number is moved to the nearest declared step.
- Uploaded pictures are local files (§5). Upload and export exist only in the development server.
- A drag does not scroll the timeline. Touch and pen input were not tried.
- After a picture-only preview, the sound choice stays until *Use the scene's sound* is clicked.
- Cue settings and sound choices can be seen in the panel but are edited only in the project file.
- Scene insertion, duplication and a scene browser do not exist: a project gets its scenes from a file.
- The undo history is the editor's existing 50 steps and is not kept across a reload.
- Seen once while testing, and older than this phase: running the test suites while the editor is open in the
  development server refreshes the page, and an export that was in progress then never shows "Exported" in that
  page. The file was complete in `workbench/exports`. Nothing a creator does in the editor triggers this.
- Linux, headless Chromium, software WebGL only. Windows verification remains required before `main`.

## 14. Regression test results

All suites were run on the committed code of this phase.

| Suite | Command | Result |
|---|---|---|
| ALDS presets, scenes, scenes in the Workbench, scene editing | `npm --prefix workbench run test:alds` | 243 passed, 0 failed (190 before this phase, 53 new) |
| Export errors and render output | `npm --prefix workbench run test:platform` | 84 passed, 0 failed |
| Themes and palettes | `npm --prefix workbench run test:themes` | 11 passed, 0 failed |
| Retired demos | `npm --prefix workbench run test:legacy` | 6 passed, 0 failed |
| Helper functions | `npm test` | 23 passed, 0 failed |
| Sound source script | `python3 -m unittest discover -s assets/scripts -p 'test_sfx_source.py'` | 12 passed, 0 failed |
| **Total** | | **379 passed, 0 failed** (baseline: 326) |
| Type check | `npx tsc -b` in `workbench` | no errors |
| Production build | `npx vite build` in `workbench` | built |
| Template type check | `tsc --noEmit` in `template` with the Workbench's packages, as CI does | no errors |
| Generated gallery files | `python3 gallery/sync-from-cards.py`, `python3 gallery/build-seo.py` | no file changed |

No existing test was removed, skipped or loosened. The one existing check that was changed is the 3B.1A browser script (§11.1).

**The 53 new tests** (`workbench/scripts/test-scene-editing.mjs`), by subject: scene files as the source of the controls (2) · compatibility counted through the resolver, including the seven reviewed counts (5) · the four outcomes of a timing change (8) · edits that leave the old project alone, override removal, reset (4) · start, movement, removal, rows, snapping (7) · store transactions: draft, one undo step, refusal, undo and redo, removal (7) · the acceptance case in the editor (2) · three save and reopen rounds, Export JSON, strict refusals, ordinary clips (4) · inspector built from the scene file, tried values, cache (4) · artwork: check, failure, four late-upload cases (8) · keys (2).

**Fault injection** (in a separate git worktree, after all renders had finished; never in the checkout that renders): 21 faults were put into the new code one at a time, each followed by the unit tests (262 tests in the four files that cover scenes). **18 were caught by at least one failing test; 3 were not.** A test was then written for each of the 3, and those faults were put in again: **3 of 3 caught**, each by its new test. The copy was green before and after every pass.

| Fault put in | Result |
|---|---|
| A value equal to the scene's own is stored as an override | caught (4 failing) |
| An edit that changes nothing still makes a new project | caught (4 failing) |
| A scene can be given a start before frame 0 | caught (1 failing) |
| Removing the last scene leaves an empty scene list in the project | caught (2 failing) |
| A timing the shipped sound cannot follow is let through | caught (6 failing) |
| Picture-only is accepted for a scene that has no way to make sound | not caught at first; **caught after a test was added**: "picture-only is refused for a scene that has no way to make its sound again" |
| Rows follow the order in the file again (the reviewed defect) | caught (2 failing) |
| Snapping may pull a block to before frame 0 | not caught at first; **caught after a test was added**: "a boundary that could only be reached by starting before frame 0 does not pull the block there" |
| Reset all settings also drops the sound choice | caught (2 failing) |
| The engine accepts a parameter the scene does not have | caught (3 failing) |
| A commit that changes nothing adds an undo step | caught (1 failing) |
| An edit the scenes cannot be resolved with becomes the project | caught (1 failing) |
| A draft the scenes cannot be resolved with is shown (blank preview) | caught (1 failing) |
| A removed scene stays selected | caught (1 failing) |
| A draft stays on screen after the project changed under it | caught (1 failing) |
| A value that needs new sound is applied without asking | caught (1 failing) |
| A warning that was already true is repeated under the next control | caught (1 failing) |
| Backspace in a field removes the selected scene | caught (1 failing) |
| An upload that finishes late replaces a newer choice | caught (1 failing) |
| A file that is not a picture becomes the artwork | caught (1 failing) |
| An upload for a scene that was removed meanwhile is reported as applied | not caught at first; **caught after a test was added**: "stale upload: a scene removed while its new picture is still being looked at is not reported as changed" |

None of the three gaps was reachable through the interface in a way the browser checks would have missed (the picture-only button is not offered for such a scene; a block is clamped at frame 0 by the edit itself; the removed-scene case changed nothing and only reported the wrong result), but a rule that no test holds in place is a rule the next change can break unnoticed.

## 15. Files changed

Against `feature/phase-3b1a-workbench-scenes` (`cfacd51`): 24 files changed, 4883 insertions(+), 174 deletions(-).

| File | What |
|---|---|
| **New** | |
| `alds/scenes/lib/scene-edit.mjs`, `.d.mts` | the pure edits, the judgement of a tried value, compatibility counting, rows, snapping |
| `workbench/src/alds/scene-artwork.ts` | artwork replacement: check before use, numbered requests |
| `workbench/src/alds/scene-keys.ts` | which keys act on a scene, and where they must not |
| `workbench/scripts/test-scene-editing.mjs` | the 53 new tests |
| `workbench/scripts/verify-scene-editing-browser.mjs` | the browser check and the six demonstrations |
| `alds/docs/PHASE-3B1B-SCENE-CUSTOMIZATION.md` | this report |
| **Changed, ALDS files** | |
| `alds/scenes/alds-can-spin.scene.json`, `alds-hook-reveal.scene.json` | presentation fields only: groups, labels, help, multi-line marks, names of moments |
| `alds/scenes/lib/scene-engine.mjs`, `.d.mts` | `tryScene` (the resolver's answer without throwing), error details, checks for the new presentation fields |
| `workbench/src/alds/SceneInspector.tsx` | the editable inspector |
| `workbench/src/alds/SceneTimeline.tsx` | drag, snap, readout, rows by time |
| `workbench/src/alds/scenes.ts` | controls read from scene files, tried values, compatibility cache |
| `workbench/src/alds/controls.tsx` | image picker: a pick can be checked before it is applied; *Original artwork* |
| `workbench/scripts/verify-scenes-browser.mjs` | two assertions updated (§11.1) |
| `alds/README.md` | section for this phase |
| **Changed, upstream files** (each change marked `ALDS`) | |
| `workbench/src/store.ts` | the draft, commit, cancel and remove actions |
| `workbench/src/App.tsx` | keys for a selected scene; the top bar's action group; tooltip on the project name |
| `workbench/src/timeline/Timeline.tsx` | shows the draft; the Delete button also removes a selected scene |
| `workbench/src/preview/PreviewPanel.tsx` | shows the draft |
| `workbench/src/styles.css` | inspector, timeline and top-bar rules |
| `workbench/src/i18n.ts` | 40 texts in English, Chinese and Russian |
| `workbench/package.json` | `test:alds` also runs the new test file |

Not changed: dependencies (nothing was added; Playwright stays outside the repository), the Remotion version, the render and export scripts, the sound files, the verification records, the GitHub workflows, upstream shot recipes, demos and gallery. No generated media and no uploaded picture is in the commit.

## 16. Git branches, commits and draft PR

| | |
|---|---|
| Branch | `feature/phase-3b1b-scene-customization` |
| Based on | `feature/phase-3b1a-workbench-scenes` at `cfacd51` |
| Commits | `bb0d1dd` Phase 3B.1B: customize, move and remove scenes in the Workbench<br>`ebae945` Phase 3B.1B: three tests for gaps found by fault injection; steadier artwork check<br>`2836196` docs: Phase 3B.1B report<br>and the commit that adds the final numbers to this report |
| Draft pull request | [pull request 8](https://github.com/alds-stack/ALDS-Commercial-Motion-Library/pull/8) into `feature/phase-3b1a-workbench-scenes`, draft |
| Left as they were | `main` `d1e42ea` · PR 5 `43b3c25` · PR 6 `21939d4` · PR 7 `cfacd51` (read from the remote before the first edit and again before the push) |

Nothing was merged, force-pushed, rebased or deployed, and no pull request was subscribed to. Windows verification is still required before anything goes into `main`.

## 17. Actual GitHub CI status

**No GitHub workflow ran for this branch or its pull request.** The repository's checks (`.github/workflows/pr-checks.yml`) start for pull requests into `main`; this one targets the Phase 3B.1A branch, as asked. Asked after the push, GitHub reported 0 check runs and 0 workflow runs for the branch's commits.

Run here by hand instead (§14), with the same commands as the workflow: the sound-source tests, the helper tests, the generated-files check, the Workbench type check and build, the template type check, and the four Workbench test suites.

Three workflow steps were **not** run here:

| Workflow step | Why not |
|---|---|
| Every `library.json` preview exists on the gallery-media release | it asks another repository's release, which this session may not reach; no gallery file is changed in this phase |
| Demo components compile (`tsc --strict` over `demos/`) | it installs the template's own packages; this phase changes no demo and no file under `assets/lib`. The Workbench type check and build, which were run, compile the demos the Workbench links in |
| `demo-smoke` (first frame of every upstream demo) | same reason; none of these demos is touched |

A green local run on Linux is not a CI result, and it says nothing about Windows.

## 18. Recommended next development milestone

**Phase 3B.2: add and duplicate scenes from inside the Workbench** (a small scene browser, insertion at the
playhead, duplication of an instance), because after this phase the one thing a creator still cannot do without
a project file is put a scene into a project.

Before that, three things are worth settling from real use of this phase rather than now:

1. **Whether sound should be made from the editor.** Outcome C currently ends in a command line. For a
   non-technical creator that is the roughest edge left. It needs a listening pass on the generated sound first.
2. **Whether the can scene needs fewer timing sliders.** Spin duration has 1 usable value of 36 and the glint
   gap 3 of 196 while the shipped sound is in use. The strips make that visible, but a control that can almost
   never move may be better shown as fixed until new sound exists.
3. **A scene setting that leaves the background out** (**Proposed**). ProRes 4444 and PNG-sequence export work
   for scene projects, but a scene always draws its own background, so the can alone on a transparent frame
   cannot be made from a scene today (§12.3). One yes/no setting per scene would close that. It is small and
   does not depend on 3B.2.

One check is worth doing before any more interface work on the can scene: **try this branch on a computer with
a graphics card** (the Windows verification is a natural moment). The half-second lag between a slider and the 3D can (§13) is the number in
this report that depends most on the machine. If it is gone there, nothing needs doing; if it is not, the
preview of the can scene needs attention before more controls are added to it.

Not recommended yet: a migration framework (there is still only version 1 of each scene), portable project
packages, more preset collections.
