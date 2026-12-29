# Sound effects kit (earshot): evidence

Linux cloud container **with no audio output**: Node v22.23.5, Remotion 4.0.484, ffmpeg 6.1.1, uv 0.11.32,
Python 3.12.3 (uv-managed), headless Chromium (`chrome-headless-shell`). No dependency was added or upgraded; no
`package.json` or lockfile changed. Nothing ran on Windows or macOS. **No sound was listened to.**

## 1. What was added

| Path | What |
|---|---|
| `alds/scripts/make-sfx.mjs` | Runs earshot through `uv tool run` at one commit; writes a set or one sound into `alds/public/sfx/` |
| `alds/public/sfx/film/` | 17 WAV files (1.5 MB), earshot's `manifest.json`, `source.json` (tool, commit, command) |
| `workbench/scripts/test-alds.mjs` | 3 tests added (45 in total, all pass): the pin, the script's arguments, the kit against its manifest and the Sound tab's list |

No upstream file changed: the Workbench already lists every audio file under `public/alds/` (a link to
`alds/public`) in **Sound → Project audio**. The six demo commercials are unchanged and silent.

## 2. earshot at commit `7a7f7c5` (release 1.0.0), as reviewed before use

| Checked | Result |
|---|---|
| Install-time code | `pyproject.toml` only: no `setup.py`, no install hooks. Its Claude Code plugin, MCP server and agent skills are not used here |
| Runtime code (254 Python files) | Subprocess calls go only to `ffmpeg` / `ffprobe` with argument lists; no `eval` / `exec`; every `np.load` uses `allow_pickle=False`; no telemetry |
| Network | Only two opt-in paths, neither reachable from `make`: the listening-model download (the `listen` extra, not installed) and a Gemini critique that needs a key and an upload flag |
| Licence | MIT. Its licence section: renders belong to whoever rendered them, any use, no credit. Credits files name CC0 / public-domain sources only (terms read from the repository; source pages not opened) |
| Project | First commit 2026-10-16, 189 commits, about 90 % by one maintainer, no commit after 2026-11-20 at review time |

The script sets `EARSHOT_OFFLINE=1` and passes on four options only (`--set`, `--seed`, `--dur`, `--sound`), so the
listening models (torch, about 2 GB) are never pulled in.

## 3. The film kit, measured

`node alds/scripts/make-sfx.mjs` (6 s with a warm uv cache). All 17 passed earshot's own check (clicks, cut tails,
clipping, DC). Two runs on this machine gave byte-identical files; that is not claimed across machines.

| File | earshot design | Length | Loudest at (earshot) | Sample peak at | Peak | Loudness (earshot) |
|---|---|---|---|---|---|---|
| `whoosh.wav` | `whoosh/fast` | 0.31 s | 0.04 s | 0.04 s | −5.4 dBFS | −23.1 LUFS |
| `whoosh_soft.wav` | `whoosh/sweep` | 0.42 s | 0.30 s | 0.30 s | −5.0 dBFS | −15.4 LUFS |
| `slide.wav` | `slide/paper` | 0.32 s | 0.24 s | 0.24 s | −2.5 dBFS | −16.5 LUFS |
| `pop.wav` | `thump/door` | 0.20 s | 0.03 s | 0.03 s | −5.0 dBFS | −23.3 LUFS |
| `tick.wav` | `tick/key` | 0.07 s | 0.00 s | 0.00 s | −1.5 dBFS | −20.4 LUFS |
| `click.wav` | `click/cursor` | 0.13 s | 0.01 s | 0.01 s | −1.4 dBFS | −21.8 LUFS |
| `type.wav` | `type/mechanical` | 0.30 s | 0.01 s | 0.01 s | −1.7 dBFS | −18.7 LUFS |
| `shutter.wav` | `success/shutter` | 0.36 s | 0.10 s | 0.10 s | −1.5 dBFS | −15.2 LUFS |
| `hit.wav` | `title/bag` | 0.46 s | 0.24 s | 0.24 s | −6.7 dBFS | −19.2 LUFS |
| `impact.wav` | `impact/car` | 0.53 s | 0.25 s | 0.25 s | −5.9 dBFS | −22.7 LUFS |
| `drop.wav` | `drop/sack` | 0.22 s | 0.02 s | 0.02 s | −7.7 dBFS | −22.0 LUFS |
| `riser.wav` | `rise/breath` | 1.50 s | 1.47 s | 1.37 s | −4.4 dBFS | −14.0 LUFS |
| `swell.wav` | `rise/hit` | 1.20 s | 1.18 s | 1.18 s | −1.1 dBFS | −17.5 LUFS |
| `glint.wav` | `shine/blade` | 0.36 s | 0.19 s | 0.19 s | −5.2 dBFS | −16.2 LUFS |
| `success.wav` | `success/click` | 0.31 s | 0.01 s | 0.10 s | −1.6 dBFS | −17.3 LUFS |
| `sting.wav` | `sting/reveal` | 0.81 s | 0.65 s | 0.65 s | −6.4 dBFS | −19.2 LUFS |
| `logo.wav` | `logo/bag` | 0.47 s | 0.30 s | 0.30 s | −8.5 dBFS | −21.0 LUFS |

All files: 48 kHz, stereo, 16-bit PCM. *Length*, *Sample peak at* and *Peak* were measured here from the files;
*Loudest at* and *Loudness* are earshot's own figures. The two timing columns differ for `riser` and `success`.
Until Phase 3A.1 the README table used earshot's column. Those figures are stored in no committed file and could
not be reproduced from the shipped files, so the README now uses the measured column of section 6.

## 4. Sound tab

Dev server opened in headless Chromium, **Sound** tab: the group *Project audio (public/)* lists 17 files, all 17
kit names present. Clicking `hit.wav` opened the audio preview and the file loaded (HTTP 206), no page errors.
Dragging a sound onto the timeline was not exercised in the browser; the export check below uses the same clip a
drag creates.

![Sound tab with the kit](sfx-sound-tab.png)

## 5. Export check (one vertical render)

The **Everyday Tote** demo with one added track of five kit sounds (`audio-clip` clips, the card the Sound tab
drops, volume 1), rendered at 1080×1920 through the Workbench's `Main` composition, the one **Export video** uses.
72 s to render.

| Measured (ffprobe) | Value |
|---|---|
| Video | H.264, 1080×1920, 30 fps, 612 frames, `yuvj420p` |
| Audio | AAC, 48 kHz, stereo |
| File | 20.46 s, 5.9 MB |

| Sound | Clip starts at | Peak in source | Peak in export | Export later than timeline |
|---|---|---|---|---|
| `hit` | frame 6 | −6.68 dBFS | −6.66 dBFS | 42.7 ms |
| `whoosh` | frame 97 | −5.39 dBFS | −5.37 dBFS | 42.3 ms |
| `whoosh_soft` | frame 108 | −4.99 dBFS | −4.95 dBFS | 42.7 ms |
| `slide` | frame 246 | −2.50 dBFS | −2.53 dBFS | 42.7 ms |
| `logo` | frame 374 | −8.50 dBFS | −8.52 dBFS | 43.0 ms |

Outside the five clips the track is digital silence. Levels survive the export within 0.05 dB. Every sound plays
about 43 ms (1.3 frames) after its timeline position: 2048 samples at 48 kHz, the AAC encoder delay that
`references/sound-design.md` §4.6 documents for this pipeline. The README's placement rule subtracts one frame for
it. Timing was measured by cross-correlating the decoded MP4 audio with each source file.

**Later change (Phase 3A).** The table above is the export as it was when this check ran. MP4 exports now get
their audio start corrected after the render, so a sound plays on its timeline position and the README's rule no
longer subtracts a frame. See "Sound and picture in MP4 exports" in the [README](../../README.md) and the
measurement in `alds/catalog/audio-sync.json`.

The frames chosen were shot starts, to test the pipeline; they are not a sound design. The check project and its
MP4 are not committed (`alds/out/` is ignored).

## 6. Where the loudest moment is (measured again in Phase 3A.1)

**`manifest.json` holds no position in time.** Its fields per sound are `name`, `file`, `files`, `sound` (the
design), `dur_s`, `lufs_max`, `loop`, `ok` and `member`. `lufs_max` is a level: the highest loudness a meter would
show for the sound (K-weighted, 400 ms windows, as earshot defines it). Recomputed from the files it matches the
manifest within 0.1 LU for all 17. The custom-sound notes (`alds/public/sfx/custom/<name>.json`) hold `dur_s`,
`peak_dbfs` and `lufs_max`, and no position either. Until this pass the only timing figures were the two columns
of section 3, in this document and (rounded to frames) in the README.

`python3 alds/docs/evidence/phase3a1/measure-sfx-timing.py alds/public/sfx/film` (numpy only, 0.4 s, writes
nothing) measures each shipped file four ways. Frames at 30 fps, counted from the start of the file:

| File | Length | Sample peak | Loudest 5 ms | Loudest 50 ms, K-weighted | Onset | README *Loudest at*: was → now |
|---|---|---|---|---|---|---|
| `whoosh` | 9.2 | 1.34 | 1.30 | 1.32 | 0.01 | 1 |
| `whoosh_soft` | 12.6 | 9.01 | 9.20 | 8.80 | 0.70 | 9 |
| `slide` | 9.5 | 7.14 | 7.18 | 6.99 | 0.38 | 7 |
| `pop` | 5.9 | 0.82 | 0.82 | 1.31 | 0.16 | 1 |
| `tick` | 2.1 | 0.10 | 0.28 | 0.76 | 0.02 | 0 |
| `click` | 3.9 | 0.16 | 0.19 | 0.76 | 0.04 | 0 |
| `type` | 9.0 | 0.40 | 0.61 | 0.90 | 0.09 | 0 → **1** |
| `shutter` | 10.8 | 3.01 | 3.02 | 2.36 | 0.12 | 3 |
| `hit` | 13.9 | 7.10 | 7.25 | 6.55 | 2.59 | 7 |
| `impact` | 15.8 | 7.51 | 7.67 | 8.07 | 4.15 | 8 |
| `drop` | 6.5 | 0.61 | 0.92 | 1.22 | 0.07 | 1 |
| `riser` | 45.0 | 41.04 | 42.68 | 43.32 | 0.33 | 44 → **43** |
| `swell` | 36.0 | 35.32 | 35.27 | 34.91 | 0.62 | 35 |
| `glint` | 10.7 | 5.74 | 5.75 | 5.69 | 1.37 | 6 |
| `success` | 9.2 | 3.03 | 0.38 | 0.89 | 0.14 | 0 |
| `sting` | 24.4 | 19.61 | 19.04 | 18.68 | 5.71 | 20 → **19** |
| `logo` | 14.2 | 8.88 | 9.98 | 9.20 | 1.66 | 9 → **10** |

- **Sample peak:** the one largest sample. Exact and repeatable, but one sample long (1/48000 s), so a short spike
  decides it. In `success` the largest sample comes 2.7 frames after the click that carries the sound's energy;
  in `riser` it comes 1.6 frames before the loudest stretch.
- **Loudest 5 ms:** the middle of the 5 ms window with the most energy. It is the definition earshot uses for its
  own `peak_s`, and this script's figures equal earshot's own function run on the same files, to two decimals of a
  frame. **The README column is now this figure, rounded to a frame.**
- **Loudest 50 ms, K-weighted:** the same idea with a longer window and the filter loudness meters use, which
  counts low rumble less and the range the ear is most sensitive to more.
- **Onset:** where the sound first comes within 30 dB of its loudest millisecond. For a sound that builds (`hit`,
  `impact`, `sting`, `logo`, the risers) it is frames earlier than any of the three above.

What the table shows:

- The first three agree within one frame for 14 of the 17 sounds. They spread 1.1 frames for `logo`, 2.3 for
  `riser` and 2.7 for `success`.
- Four README entries moved by one frame. Only `riser` disagreed with every measurement before (44, where the
  three round to 41, 43 and 43). For `type`, `sting` and `logo` the old figure equals one of the three
  measurements rounded; they moved because the column now follows one stated definition.
- None of these columns is "the moment the sound is heard". Where a listener places a hit depends on how the
  sound rises, and for a sound with a slow rise it can lie anywhere between the onset and the loudest stretch.
  That needs an ear. **These are measurements; no sync point here was approved by listening.**
- A project places clips on whole frames, so a sound can sit up to half a frame (16.7 ms at 30 fps) off any of
  these positions.

The file that would hold approved positions for a future cue helper is described in the
[Phase 3A assessment](../PHASE-3A-ASSESSMENT.md) (section 11.4). It does not exist yet, and `manifest.json` was not
changed: earshot writes that file and `make-sfx.mjs` replaces it on every run.

## 7. Not checked

- **How any sound sounds.** No listening here, and earshot's README says its film and motion sounds "have been
  measured but not yet judged by anyone".
- `make-sfx.mjs` on Windows or macOS.
- Dragging from the Sound tab in a browser, and the exported MP4 in a third-party editor or player.
- The `ui` set: it ran here (17 sounds, all passed earshot's check) but is not shipped or measured.
- The CC0 status of each source recording on its own page.
