# Phase 3B.0 — Reusable commercial scenes: technical proof

Branch `feature/phase-3b-scene-proof`, based on the Phase 3A.1 head `1d11ef7` (draft PR #5). Everything below was
run in one Linux cloud container (4 cores, 15 GB, Node 22.24, Remotion 4.0.484, Chrome Headless Shell, ffmpeg,
Python 3 with NumPy). **Nothing in this phase was run on Windows, and nobody listened to any output.** The scene
system is a proof; it is not production-ready.

Status labels used here: **Implemented** (code exists and its tests pass), **Verified** (measured on a real render
in this container), **Partially verified**, **Proposed**, **Deferred**, **Blocked**.

## 1. Executive summary

| Item | Status | Evidence in one line |
|---|---|---|
| Scene format, resolver, instance model | Implemented, Verified (Linux) | 30 engine and file tests, 9 integration tests; 19 deliberate faults each caught by a test |
| Proof A — scene reproduces the original | Verified | the two MP4 files are byte-identical (same SHA-256) |
| Proof B — second product from the same scene | Verified | 7 parameter values in the project file; same scene file; sound identical to A, picture differs in all 120 frames |
| Proof C — two instances in one project | Verified | 240 frames; each instance's hit flash and all 14 sounds on their own frames |
| Proof D — retiming | Clip placement: Verified. Inside the shipped sound files: Partially verified (§5.5). Listening: not done | zoom turning point 55 % → 50 %: the hit flash moves from frame 59 to 53; 5 of the 7 sound clips start 6 frames earlier and 2 stay at frame 0; 6 of the 7 are reported as approximate inside |
| Proof E — a scene that is not the can | Partially verified | renders; both sounds land where placed; the sync points are measured, not heard |
| Phase 3A.1 correction (kept-beside outputs, Windows stop command) | Implemented, Verified (Linux); the Windows command itself: Blocked | separate commit `43b3c25`, 5 new tests; no Windows machine here |
| Editor support for scenes | Deferred | the editor refuses scene projects with a message naming the command-line route |
| Windows verification | Blocked | no Windows machine in this environment; required before any merge |

What changed for a person making a commercial: a project file can now say "play the can scene here, with this
label and these colours, hit a fifth of a second earlier" in a dozen lines, and the render works out the clips, the
frame of every named moment, and where each sound goes, or refuses with the reason.

## 2. Architecture chosen and why

Two designs were compared before any code was written.

| | A. Scene as a nested composition (one clip) | B. Scene instances resolved into ordinary tracks and clips before rendering |
|---|---|---|
| Existing safeguards (missing files, WebGL policy, output protection, duration, ids) | each must be taught to look inside the nested clip | run unchanged on the resolved project |
| Sound | sits inside a picture clip; a retimed picture clip is drawn through `Freeze`, which silences sound | stays on `audio-clip` clips of the timeline, which never pass through `Freeze` |
| Exact reproduction of the existing commercial | a different render tree; equality would have to be shown pixel by pixel | the renderer is handed the same tracks; equality can be shown on the data |
| New rendering code | a new card/composition path | none; `Composition.tsx` is untouched |
| One block per scene in a future timeline | natural | the editor has to group the resolved clips by instance |

**Decision: B.** Its cost falls on the future editor (grouping, and keeping the reference when saving), where it
can be designed with review. A's cost falls on the render path and the safeguards that Phase 3A just made
reliable. The source project keeps only the reference (`"scenes": [...]`); resolved clips exist in memory and in
the render's private working folder, never in the project file.

Flow: `render-project.mjs` reads the project → `resolveSceneProject()` (pure function, plus file checks) → an
ordinary project → every existing check → the existing renderer. Resolving a scene project takes about 10 ms,
file checks included.

What each safeguard sees:

| Safeguard | With scenes | Evidence |
|---|---|---|
| Sound and the `Freeze` path | every cue becomes an `audio-clip` at speed 1; audio cards are returned before the retiming wrapper | test on the resolved clips and on `Composition.tsx` |
| Missing files | the resolved clips go through the existing check; in addition each parameter file and each cue file is checked, cue files by SHA-256 | tests; refusals run through the real script |
| Unknown card | every card of a scene is checked against the real registry before the render (command line) | test; the editor's own reader names it too |
| WebGL detection and one-tab policy | read from the resolved clips; an unresolved scene project is refused, not answered "no WebGL" | test; can renders ran in 1 tab, the other scene in 4 |
| Project duration | from the resolved tracks | two-scene render is 240 frames |
| Clip and track ids | `<instance>.<id>`; collisions refused | tests |
| Output protection | unchanged; a refused scene project leaves the previous output and report untouched | real-process test |
| Transparency | unchanged code path | the alpha PNG export of the Proof E project gave the same 240 files as the same content exported as an ordinary project (see §10, item 11). Its presets draw opaque backgrounds, so this shows equal handling only; no transparent pixels were produced |

## 3. Scene format

A scene is one JSON file, `alds/scenes/<id>.scene.json` (`"format": "alds-scene"`, `"formatVersion": 1`).
Declarative only: no expressions, no code, no references to other scenes.

| Field | Meaning |
|---|---|
| `id`, `version`, `name`, `summary` | stable id (also the file name), the scene's own version, display text |
| `width`, `height`, `fps`, `durationInFrames` | the frame it was made for; an instance in a project with another frame or rate is refused |
| `tracks` | ordinary Workbench tracks and clips, timed from frame 0 |
| `parameters` | what an instance may set: `id`, `label`, `type` (`number`, `color`, `image`, `text`), range and step, `default`, and `targets` (which clip property each value goes to, optionally through a linear map) |
| `events` | named moments: scene start or end, a clip's start or end, the zoom reaching or leaving its closest point, or another event plus seconds (a number or a parameter) |
| `eventOrder` | orders that must hold (for example impact before can-open before scene end) |
| `bindings` | clip properties set from an event (the effect layer's hit time is the `impact` event) |
| `cues` | sounds: file, SHA-256 of the file, the event, the anchor inside the file, offset, volume, length, and what the file assumes about the timing |
| `soundGenerator` | optional: which generator can make the cue files again, and which events it needs |

An instance in a project:

```json
{ "id": "yuzu", "scene": "alds-can-spin", "sceneVersion": 1, "start": 120,
  "parameters": { "bodyColor": "#F5F1E4", "zoomPeak": 50 },
  "sound": "cues",
  "cues": { "sparkle": { "volume": 0.8 } } }
```

Instances share nothing: each resolves from a fresh copy of the scene. Resolved ids are `<instance>.<id>`, so two
instances of one scene cannot collide; a collision with the project's own ids is refused, never renamed. The
project's own tracks stay above the scenes.

Refused with a named reason, before anything renders: unknown scene (the message lists the library), unreadable
file, unsupported `formatVersion`, `sceneVersion` that differs from the file, scenes inside scenes, circular
event references, duplicate instance or clip ids, missing required parameter, value of the wrong type or outside
its range, unknown parameter, frame size or rate mismatch, an event outside the scene or out of order, a sound
file that is missing or is not the file the cue was timed for, a card the library does not have.

A project without `scenes` is not touched by any of this (test: "a project without scene instances is not
touched"); existing project files keep working unchanged.

## 4. Product replacement

`alds-can-spin` is the ALDS zero can spin with its fixed values turned into 16 parameters. Each one goes to a
control the presets already have, inside that control's range (a test checks every target against the card
registry).

| Requested | Parameter | Goes to | Range, default |
|---|---|---|---|
| Label artwork | `labelArt` | can: `label` | image file |
| Can body colour | `bodyColor` | can: `bodyColor` | `#151613` |
| Lid colour | `lidColor` | can: `lidColor` | `#B89C74` |
| Accent colour | `accentColor` | can: `rimColor`; effect layer: `tint` | `#5AA672` |
| Background colours | `backgroundColor`, `backgroundGlow`, `highlightColor` | water: `base`, `glow`, `light` | `#0C0D0B`, `#2F6A45`, `#E9D6B2` |
| Spin amount | `spinTurns` | can: `turns` | −1.5 to 1.5 turns, 1 |
| Spin duration | `spinDuration` | can: `spinDur` | 0.5 to 4 s, 2.6 |
| Zoom amount | `zoomAmount` | can and effect layer: `zoomAmount`; water: `zoomAmount`, scaled 1.7 → 1.22 as in the original | 1 to 2.5 ×, 1.7 |
| Zoom timing | `zoomPeak`, `zoomHold` | all three layers | 10 to 90 %, 55; 0.1 to 3 s, 0.5 |
| Impact timing | `impactOffset` | no control of its own: it moves the `impact` event, and the effect layer's `hitAt` is bound to that event | −0.25 to 0.25 s, 0 |
| Splash intensity | `splashIntensity` | effect layer: `flash`, `streak`, `droplets`, scaled from their original values (0.55, 0.7, 40) and clamped to the controls' ranges | 0 to 1.8 ×, 1 |
| Glint timing | `glintDelay`, `glintGap` | effect layer: `glintDelay`, `glintGap` | 0 to 2 s, 1.05; 0.05 to 2 s, 0.27 |

Two of these (`impactOffset`, `splashIntensity`) are names at scene level for values the cards already take; no
card gained a control. Narrower ranges than the cards' own (spin duration to 4 s, glint delay to 2 s) are what
fits in a 4-second scene.

**Second product.** `alds/projects/scenes/proof-b-yuzu.json` is a fictional "Wavelet" yuzu and lime sparkling
water: the same scene file with seven values (the label artwork `sparkling-yuzu-can.svg`, already in the repo's
demo set, and body, lid, accent, background, glow, highlight). There is no second animation; the project file is
26 lines.

## 5. Named events and sound synchronisation

### 5.1 Events

One function (`sceneEvents` in `alds/scenes/lib/scene-engine.mjs`) works out every named moment from the
parameters. The picture and the sound both read it.

| Event | Rule | Default (s) | Default frame |
|---|---|---|---|
| `scene-start`, `spin-start`, `push-start` | start of the scene / of the can clip | 0 | 0 |
| `spin-end` | spin start + spin duration | 2.6 | 78 |
| `push-peak` | the zoom reaches its closest point: turning point − hold ÷ 2 | 1.95 | 59 |
| `impact` | push-peak + impact offset | 1.95 | **59** |
| `pull-back` | the zoom leaves: turning point + hold ÷ 2 | 2.45 | 74 |
| `can-open` | pull-back + 0.05 s | 2.5 | 75 |
| `glint-1`, `glint-2`, `glint-3` | impact + delay, then + gap each | 3.0, 3.27, 3.54 | 90, 99, 107 |
| `scene-end` | end of the scene | 4.0 | 120 |

Frame rule, unchanged from Phase 3A: an event belongs to the first frame at or after it (1.95 s × 30 = 58.5 →
frame 59). That is the frame on which the effect layer first draws its flash, and the frame the impact sound was
already placed on. Two tests tie the engine to the picture code: the zoom events are compared with the camera's
own `zoomAt` arithmetic, and the glint and hit moments with the effect layer's.

`alds/scripts/build-sfx.py` held these timing relationships privately. It still derives them itself when run on
the original project (so the committed stems are reproduced byte for byte: all seven SHA-256 hashes match), and
it now takes them from the engine (`--events`) for a scene instance. A test runs both and compares them.

### 5.2 Cues

A cue says which sound, which event, and which point inside the file belongs on that event:

`start frame = round(event frame + offset − anchor position in frames)`

The rounding error that the frame grid forces is reported per cue (`residualMs`), never hidden.

| The brief's distinction | In the format |
|---|---|
| Clip start | `anchor.method: "clip-start"` |
| Sample peak | `"sample-peak"` |
| Measured loudest moment | `"loudest-5ms"`, `"loudest-50ms-k"` (as measured in Phase 3A.1) |
| Intended perceptual sync point | `"by-ear"` (and `"onset-30db"` as a measured stand-in) |
| Manually approved anchor | `anchor.status: "approved"`, which requires `approvedBy` and `approvedOn` |

No shipped cue is marked approved. The seven ALDS zero cues are `clip-start` / `authored`: the generator writes
each file so that its first sample belongs on its event, which is how the Phase 3A commercial was placed. The two
kit sounds of the second scene are `loudest-5ms` / `measured`, with the note "Measured, not listened to".

### 5.3 The AAC start-up correction

Unchanged and still the only one. No cue, anchor or offset contains 42.7 ms. Every render below printed "Audio
start aligned", and in every one each sound was found at 0 samples from the frame it was placed on (§7).

### 5.4 When a timing change breaks a sound file

The ALDS zero stems were synthesised for one timing: the water bed dips under the hit, the riser climbs for the
length of the push-in, the three glint tings are inside one file. Moving a file cannot fix that. Each cue
therefore lists what its file assumes, and the render checks it:

| Result | Meaning | What the render does |
|---|---|---|
| `exact` | the file fits this timing | nothing to report |
| `approximate` | the sound starts on its event, but its inner shape is from the old timing | renders, and prints one line per sound naming what no longer fits |
| `stale` | moving it cannot make it right | refuses, unless the cue is left out or the instance asks for new sound |

| Change | Sounds affected with the shipped files |
|---|---|
| Artwork, colours, zoom amount, splash intensity, spin amount (not zero) | none |
| Zoom turning point, hold, impact offset | water bed, riser, impact, can-open, pull-back, sparkle: *approximate* |
| Glint delay | sparkle: *approximate* |
| Spin duration; spin amount = 0 | whoosh: *stale* (refused) |
| Gap between glints | sparkle: *stale* (refused) |

`"sound": "regenerate"` on the instance has the generator make the seven stems again from the engine's events,
into the render's private copy of `public/` (`alds/generated/<instance>/`). The committed stems are never
written; the script refuses to if asked. Regeneration took about 3 s here and needs Python 3 with NumPy.

One incident, found and closed in this phase. A measurement script of mine made the stems again into a folder
that was a copy of `public/` in name only (its `alds` entry was still a link to `alds/public`), and seven stems
landed in `alds/public/generated/` as untracked files. No committed file was changed; the files were removed.
The render script was not affected, because its copy is a real one (an existing test holds that). Since `e65e9a7`
the function checks where it would really write and refuses before writing anything when a link leads out of
the folder it was given, with a test that reproduces the case.

An interval counts as unchanged within half a frame (16.7 ms). A smaller change is not reported.

`exact` is a statement about the assumptions a cue declares, and those cover how each sound was synthesised.
They do not cover one thing the generator does to all stems together: it applies one gain and one linked peak
limiter across the mix and bakes both into every file. Every shipped stem therefore also carries a small level
imprint of the default mix. Measured on the spin whoosh, the one sound reported `exact` after the retiming of
Proof D: against the whoosh the generator makes for the retimed timing, the shipped file differs in 34 % of its
samples, by at most 151 of 32,768 (about −47 dBFS). Whether the cues should declare this is decision 7 in §15.

### 5.5 Four statements about a sound that must not be confused

| Statement | What it says | How it is established here |
|---|---|---|
| **Clip placement** | the frame on which a sound clip starts on the timeline | worked out by the resolver from the cue's event, anchor and offset; checked in the finished video by finding each file in the decoded sound (cross-correlation). This says where a file starts and nothing about what is inside it |
| **Internal sound timing** | what happens inside the file, counted from its start: where the water bed dips, how long the riser climbs, how long a tail lasts, how far apart the tings are | declared per cue (`assumes`) and compared with the events by arithmetic, giving `exact`, `approximate` or `stale`. The audio itself is not analysed |
| **Regenerated audio** | files made again by the generator from the instance's own events | the generator is handed the engine's numbers (test), the files are hashed, and their start is found in the finished video. What is inside the new files was not measured |
| **Listening approval** | a person heard it and accepted it | not done for any output of this phase. No cue has `status: "approved"` |

A sound can be right on the first and wrong on the second. In Proof D the water bed does not move and is still
approximate: it stays at frame 0, and its dip stays where the hit used to be.

## 6. Results per proof

Every render here was made from commit `b56ebd4` with `REMOTION_BROWSER_EXECUTABLE` set and no other job running;
the scene sources were hashed before and after each render and were identical. `e65e9a7`, made afterwards, adds
a refusal that none of these renders meets; output 5b rendered again at that commit is byte-identical. H.264
High, 1080×1920, 30 fps, AAC 48 kHz stereo, one browser tab for the can renders (WebGL policy).

**A. Original against scene default — Verified.**
`alds/projects/alds-zero-can-spin.json` (unchanged, the control) against `proof-a-zero-scene.json` (one instance,
no parameters).

| | Control | Scene |
|---|---|---|
| File | 3,568,619 bytes, SHA-256 `a3bea2f5e479…` | 3,568,619 bytes, SHA-256 `a3bea2f5e479…` |
| Frames, duration | 120, 4.011 s | 120, 4.011 s |
| Decoded picture | 120 of 120 frames identical (MD5 of every decoded frame) |
| Decoded sound | identical, 192,512 samples |
| Loudness, true peak | −15.2 LUFS, −1.1 dBTP | −15.2 LUFS, −1.1 dBTP |
| Hit flash (largest brightness rise) | frame 59 | frame 59 |
| Render time, peak memory | 163 s, 2153 MB | 162 s, 2132 MB |

The two files are the same bytes: the scene, resolved, is the same project the renderer was given before, so
positioning, camera and effect timing are identical by construction. The engine test "resolves to the original
ALDS zero project, clip for clip" holds the same fact without a render.

**B. Second product — Verified.** `proof-b-yuzu.json`. 120 frames, 4,869,810 bytes. Picture: 120 of 120 frames
differ from A. Sound: identical to A, sample for sample. Flash at frame 59; −15.2 LUFS, −1.1 dBTP. All seven
sounds at 0 samples from their frames. 161 s, 2142 MB.

**C. Two instances — Verified.** `proof-c-two-scenes.json`: the ALDS zero instance at frame 0, the Yuzu instance
at frame 120 with its own colours, a reversed spin (`spinTurns: -1`) and a stronger splash (`1.4`).
240 frames, 8.021 s, 8,548,255 bytes, −15.3 LUFS, −0.9 dBTP, 323 s, 2181 MB.

- Flash at frame 59 (first instance) and frame 179 (second; 120 + 59).
- All 14 sounds were found at 0 samples from their placed frames; the second instance's are the first's plus 120.
- First instance against the single-scene render (output 2): 85 of its 120 decoded frames are bit-identical and
  the other 35 are at 49.7 dB PSNR or better (a longer video is encoded differently). Its decoded sound is
  identical sample for sample for the first 3.9 s; in the last 0.1 s before the second scene starts the largest
  difference is −64.7 dBFS (the AAC frame that spans the join).
- Ids are unique (`zero.zero-can`, `yuzu.zero-can` …); the engine test shows that changing one instance leaves
  the other's clips and the scene file untouched.

**D. Retiming — clip placement Verified; inside the shipped files Partially verified; listening not done.**
`proof-d-retimed.json` sets one value, `zoomPeak: 50`. The `impact` event moves from 1.95 s (frame 59) to
1.75 s (frame 53), and the hit flash in the picture moves from frame 59 to frame 53 (measured). The zoom on all
three picture layers, the splash and the glints move with it.

The seven sounds, with the shipped files (output 5):

| Sound | Placed on | Clip start, default → retimed | Clip placement | Inside the shipped file |
|---|---|---|---|---|
| Water bed | `scene-start` | 0 → 0 | unchanged | approximate: its dips under the hit and under the can opening are where they were made (1.95 s and 2.5 s); the picture's are now at 1.75 s and 2.3 s |
| Spin whoosh | `spin-start` | 0 → 0 | unchanged | reported exact: the spin did not change (see §5.4 for what that does not cover) |
| Zoom riser | `impact` − 43 frames | 16 → 10 | 6 frames earlier | approximate: its climb was made for a push-in of 1.95 s; here it is 1.75 s |
| Impact | `impact` | 59 → 53 | 6 frames earlier | approximate: its tail and fade were made for 2.05 s to the scene end; here 2.25 s remain |
| Can open | `can-open` | 75 → 69 | 6 frames earlier | approximate: its fizz and fade were made for 1.5 s to the scene end; here 1.7 s |
| Pull-back | `pull-back` | 74 → 68 | 6 frames earlier | approximate: made for a pull-back of 1.55 s to the scene end; here 1.75 s |
| Sparkle | `glint-1` + 1 frame | 91 → 85 | 6 frames earlier | approximate: its ring-out was made for 1 s to the scene end; here 1.2 s. The spacing of the three tings still fits |

So 5 of the 7 clip starts changed, each by 6 frames, and 2 did not change. 6 of the 7 are approximate inside:
the five that moved, and the water bed that did not.

The same four statements (§5.5) for both retimed outputs:

| | Output 5: shipped files | Output 5b: `"sound": "regenerate"` |
|---|---|---|
| Clip placement | 5 clips start 6 frames earlier, 2 stay at frame 0. Each file was found in the finished video at 0 samples from its placed frame | the same seven start frames. Four clips are longer (impact 61 → 66 frames, can-open 45 → 51, pull-back 45 → 50, sparkle 29 → 35). Each file was found at 0 samples from its placed frame |
| Internal sound timing | that of the default timing: 6 approximate, 1 reported exact | made by the generator from this instance's events (hit at frame 53, can opening at 2.3 s, glints at 2.8, 3.07 and 3.34 s). Not measured inside the files |
| Regenerated audio | none | all 7 files written again; all 7 differ from the shipped files, the two unmoved ones included (shared gain and limiter, §5.4). Made a second time, they have the same SHA-256 |
| Listening approval | none | none |
| Loudness, true peak | −15.1 LUFS, −0.9 dBTP | −15.2 LUFS, −1.4 dBTP |
| Render | 160 s, 2116 MB | 168 s, 2122 MB |

For comparison, the default (output 2): 7 exact, −15.2 LUFS, −1.1 dBTP, 162 s, 2132 MB. The two retimed renders
have the same picture (120 of 120 decoded frames identical) and differ only in sound.

What this proof shows: one number moves the picture's hit and the start of every sound that is placed on a
moved event, and the render names each sound whose inside no longer fits. What it does not show: that either
retimed output sounds right.

An earlier render of this project showed the flash at frame 59. Cause: that render started while a
fault-injection test run was temporarily rewriting the engine file in the same folder. It was discarded. The
renders reported here were made with no test running and the sources hashed before and after.

**E. A scene that is not the can — Partially verified.** `alds-hook-reveal` is the first eight seconds of the
Kilo Puck 10K demo commercial (slam headline, iris cut, crane reveal with a counted figure) in the same format:
11 parameters, 6 events, 2 cues, no WebGL, colours and fonts from the project's brand. The commercial itself has
no sound; the two cues (riser and hit from the repo's film kit, volume 0.6) are new and are placed by measured
anchors on the `cut` event (frame 90): riser from frame 47 (its loudest 5 ms lands 10.8 ms before the cut), hit
from frame 83 (8.2 ms after).
240 frames, 8.021 s, 2,089,717 bytes, −21.9 LUFS, −6.9 dBTP, 32 s,
2710 MB, 4 browser tabs. Both sounds were found at 0 samples from their placed frames.
Not verified: whether those sync points and that volume sound right. No preset pack was added.

## 7. Comparison measurements

Tool: `alds/docs/evidence/phase3b0/measure-proofs.py` (ffprobe facts, EBU R128 loudness and true peak, an MD5 of
every decoded frame, sample-by-sample sound comparison, cross-correlation to find each sound in the finished
video, per-frame brightness for the flash).

| # | File | Frames | Seconds | Bytes | LUFS | dBTP | Flash frame | Sound clips: start of each file against its placed frame |
|---|---|---|---|---|---|---|---|---|
| 1 | `1-original-control.mp4` | 120 | 4.011 | 3,568,619 | −15.2 | −1.1 | 59 | (same file as 2) |
| 2 | `2-scene-reproduction.mp4` | 120 | 4.011 | 3,568,619 | −15.2 | −1.1 | 59 | all 7 at 0 samples |
| 3 | `3-second-product.mp4` | 120 | 4.011 | 4,869,810 | −15.2 | −1.1 | 59 | all 7 at 0 samples |
| 4 | `4-two-scenes.mp4` | 240 | 8.021 | 8,548,255 | −15.3 | −0.9 | 59, 179 | all 14 at 0 samples |
| 5 | `5-retimed.mp4` | 120 | 4.011 | 3,558,700 | −15.1 | −0.9 | 53 | all 7 at 0 samples |
| 5b | `5b-retimed-new-sound.mp4` | 120 | 4.011 | 3,558,700 | −15.2 | −1.4 | 53 | all 7 at 0 samples |
| 6 | `6-other-commercial-type.mp4` | 240 | 8.021 | 2,089,717 | −21.9 | −6.9 | n/a | all 2 at 0 samples |

Audio `start_time` is 0 in every file. Loudness and true peak were not tuned in this phase; the retimed and
two-scene values are what the unchanged stems add up to. The last column is clip placement only (§5.5): it
says where each file starts in the finished video, and nothing about what is inside the file.

## 8. Performance and memory

Wall time of the whole `render-project.mjs` run and the peak resident memory of its process tree (sampled four
times a second).

| # | Wall (s) | Peak memory (MB) | Tabs |
|---|---|---|---|
| 1 control | 163 | 2153 | 1 |
| 2 scene default | 162 | 2132 | 1 |
| 3 second product | 161 | 2142 | 1 |
| 4 two scenes (240 frames) | 323 | 2181 | 1 |
| 5 retimed | 160 | 2116 | 1 |
| 5b retimed, new sound | 168 | 2122 | 1 |
| 6 hook and reveal (no WebGL) | 32 | 2710 | 4 |

Scenes add no measurable render cost: the scene default took 162 s and peaked at 2132 MB, the control 163 s and
2153 MB. The card check adds about 3.6 s before a scene render starts.

The first measurements were different, which is why commit `b56ebd4` exists. In two earlier pairs the scene
render peaked above the control: 2478 against 2351 MB, and 2368 against 2132 MB. Cause: the card check loaded
the TypeScript compiler into the render script's own process, which grew from 46 MB to 295 MB and stayed that
size for the whole render. The check now runs in a short-lived process and the render script stays at 45 MB
(measured). A test holds that the compiler is not loaded into the caller.

One run each; these are not benchmarks.

## 9. Regression results

Local runs of the commands the repository's PR workflow uses, at `e65e9a7`. The commit after it changes only
documents and the measurement script.

| Check | Result |
|---|---|
| `npx tsc -b` (workbench) | pass |
| `npx vite build` (workbench) | pass |
| template `tsc --noEmit` | pass |
| `npm --prefix workbench run test:themes` | 11 / 11 |
| `npm --prefix workbench run test:platform` | 80 / 80 |
| `npm --prefix workbench run test:legacy` | 6 / 6 |
| `npm --prefix workbench run test:alds` | 124 / 124 |
| `npm test` (root, vitest) | 23 / 23 |
| Freesound sourcing tests (Python) | 12 / 12 |

| Tests | Count |
|---|---|
| Existing before this branch (at `1d11ef7`) | 212 (platform 72, ALDS 88, themes 11, legacy 6, root 23, Freesound 12) |
| New, Phase 3A.1 correction | 5 |
| New, scenes | 39 (30 engine and files, 6 presets and editor, 1 Workbench export, 2 real-process render script) |
| Total now | 256, all passing; none removed |

No existing test was changed to make the new code pass. The render-script test fixture gained the scene modules
(the script imports them) and its stand-in renderer logs the clips it is handed.

- `alds/projects/alds-zero-can-spin.json` and the seven committed stems are unchanged (`git diff` empty).
- `build-sfx.py` without the new options writes byte-identical stems, project and mix.
- No verification record was rewritten (`alds/catalog/` is untouched).
- Fault injection: 16 deliberate faults in the engine and 3 in the render script's scene path; each made at
  least one test fail.

## 10. Known limitations

1. **Linux only.** Not run on Windows or macOS. Paths, the Python launcher and the render working folders are
   the likely places for surprises.
2. **Nobody listened.** What was measured is clip placement: where each sound file starts. Whether a sound
   fits the picture inside is declared and checked by arithmetic, never measured in the audio, and never heard
   (§5.5). Anchors of the kit sounds are measured, not approved.
3. **The editor cannot open or export a scene project.** It refuses with a message naming the two commands.
   `resolve-scenes.mjs --out` writes an ordinary project, one-way, and not for instances that ask for new sound.
4. **Unknown cards** inside a scene are checked by the command-line render only.
5. **Shipped ALDS zero stems fit one timing.** Retiming gives approximate or refused sounds unless they are made
   again (§5.4). The other scene has no generator: its sounds only move. `exact` does not cover the gain and
   limiter the generator shares across all stems (§5.4), so a sound reported `exact` after a retiming is not
   the file the generator would make now.
6. **Not modelled:** with zoom amount 1 there is no push-in, yet the riser and pull-back sounds are still placed.
   A change smaller than half a frame is not reported.
7. **No nesting, no per-clip overrides inside an instance, no trimming of an instance,** no scenes of another
   frame size or rate than the project. A second instance that overlaps the first in time is allowed and simply
   layers; nothing checks that it looks right.
8. **Generated sound is not kept.** It is made for each render; the hashes are in `<name>-scenes.json`.
9. **Scene files are trusted to describe their cards.** The validator checks structure, ranges, defaults and
   event rules; whether a parameter is meaningful for a card is covered by a test for the shipped scenes only.
10. **One sample each.** Two scenes, one generator, one run per render.
11. **Seen in passing, not a scene matter:** the crane reveal preset renders frame 123 of the Proof E content in
    one of two variants from run to run (41 of 129,600 pixels differ at quarter scale). Three renders of the
    ordinary project gave both variants; the scene render matched one of them in all 240 files. Not investigated.

## 11. Files changed (against `1d11ef7`)

| Area | Files |
|---|---|
| New: scene engine | `alds/scenes/lib/scene-engine.mjs` (pure), `scene-files.mjs` (files, sound generator), `card-library.mjs` |
| New: scenes | `alds/scenes/alds-can-spin.scene.json`, `alds/scenes/alds-hook-reveal.scene.json` |
| New: proof projects | `alds/projects/scenes/proof-a…e*.json` (6 files) |
| New: tools | `alds/scripts/resolve-scenes.mjs`, `alds/docs/evidence/phase3b0/measure-proofs.py` |
| New: tests | `workbench/scripts/test-scenes.mjs`; additions to `test-alds.mjs`, `test-platform.mjs`, `test-render-output.mjs` |
| Changed: render path | `alds/scripts/render-project.mjs` (resolve first, card check, sound generation, report), `alds/scripts/build-sfx.py` (`--events`, `--public-prefix`, `--print-events`; default output unchanged) |
| Changed: guards | `workbench/scripts/project-check.mjs`, `render-slots.mjs` (refuse an unresolved scene project), `workbench/vite.config.ts` (export answers 400), `workbench/src/alds/project-file.ts`, `workbench/src/i18n.ts` (import refusal, en/zh/ru), `workbench/package.json` (test script) |
| Phase 3A.1 correction | `workbench/scripts/render-output.mjs`, `test-render-output.mjs`, `alds/docs/PHASE-3A-ASSESSMENT.md`, `alds/README.md` |
| Docs | this file; "Reusable scenes" in `alds/README.md` |

Not changed: `Composition.tsx`, every preset and card, upstream recipes, demos, gallery, licences, the Remotion
version, dependencies. No rendered media is committed.

## 12. Branch and commits

| | |
|---|---|
| Branch | `feature/phase-3b-scene-proof` (pushed; not merged, no force-push) |
| Base | `1d11ef7`, head of `claude/zealous-davinci-ajhnrm` (draft PR #5), confirmed on the remote before editing |
| `43b3c25` | Phase 3A.1 correction, separate commit |
| `035e6a9` | scene engine, scenes, proof projects, integration, tests |
| `b56ebd4` | the card check runs in a process of its own (§8) |
| `e65e9a7` | new sound is refused when the public folder it is given links back to the original (§5.4) |
| following commit | this report and the README section |
| Pull request | draft PR #6, `feature/phase-3b-scene-proof` → `claude/zealous-davinci-ajhnrm` (https://github.com/alds-stack/ALDS-Commercial-Motion-Library/pull/6) |

PR #5's branch was fast-forwarded from `1d11ef7` to `43b3c25` on the owner's approval after the review of this
report (a normal push, one commit, the Phase 3A.1 correction). Nothing else on it was changed. A later commit on
this branch corrects the Proof D wording (§5.5, §6 D).

## 13. CI results

**GitHub Actions: none ran for this PR, and none will as it stands.** The repository's pull-request workflows (`pr-checks.yml`, `contact-sheet-tests.yml`) trigger only for pull requests whose base is `main`; this PR's base is the Phase 3A.1 branch. Check runs on the head commit: 0.

Run locally instead, with the commands of `pr-checks.yml` (results in §9): `workbench-build` (all six steps, with the dependencies already installed in place of a fresh `npm ci`), `unit-tests`, `freesound-tests`.

Not run: `verify` (gallery artifacts in sync, preview files on the media release, demo components compile) and `demo-smoke` (first frame of every demo). This branch changes nothing under `gallery/`, `demos/`, `template/`, `assets/` or `references/`.

The full workflow will run when this work is proposed against `main`.

## 14. Recommended editor integration plan (Proposed)

In this order, each step reviewable on its own:

1. **Open and play.** The engine is plain JavaScript with no file access, so the Workbench can run it: load the
   scene files, resolve on open, preview and export through the existing pipeline, and write `scenes` back
   unchanged on save. Clips that come from an instance are shown locked, grouped under the instance's name.
2. **Instance inspector.** A form generated from `parameters` (type, range, step, group), with the event frames
   and each sound's sync state (exact, approximate, refused) shown as the render prints them.
3. **Place instances.** Add from a short list of scenes, move by start frame, remove. One block per instance.
4. **New sound from the editor.** Needs the dev server to run the generator, as export runs the renderer.
   Keep it command-line only until that is approved.
5. **Detach.** The existing one-way `--out` behaviour, offered explicitly.

Not recommended yet: nested scenes, per-clip overrides inside an instance, a scene browser with thumbnails.

## 15. Decisions requiring approval

1. ~~Put the Phase 3A.1 correction on PR #5?~~ Approved and done: PR #5's branch is at `43b3c25`.
2. **Windows verification** of Phase 3A.1 and of scenes (`render-project.mjs` on the six proof projects) before
   any merge.
3. **Listen to** outputs 5, 5b and 6 and either approve the anchors (name and date go into the scene file) or
   correct them.
4. **Scope of the editor work** (§14): which steps, and whether new sound from the editor is wanted.
5. **Scene versioning rule:** proposed, any change to a default, a range, an event rule or a cue raises
   `version`, and projects that name the old version are refused until updated.
6. **Keep the proof projects** in `alds/projects/scenes/` as regression fixtures, or move them under
   `alds/docs/evidence/`.
7. **Should every ALDS zero cue declare the shared gain and limiter** (§5.4)? Then all seven sounds, the whoosh
   included, would be reported approximate whenever the hit moves, in place of six. Not changed here.

## Run it locally

```bash
node alds/scripts/resolve-scenes.mjs --list
```

```bash
node alds/scripts/resolve-scenes.mjs alds/projects/scenes/proof-d-retimed.json
```

```bash
node alds/scripts/render-project.mjs alds/projects/scenes/proof-c-two-scenes.json
```

```bash
npm --prefix workbench run test:alds
```
