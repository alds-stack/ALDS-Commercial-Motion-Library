# Audio sources

None of the audio files are in git: Mixkit's licences do not allow passing the files on
by themselves or together with source files. Fetch them with
`node scripts/fetch-audio.cjs` (it downloads into `public/audio/sfx/` and
`public/audio/music/`, and cuts the music excerpt the film plays).

Not auditioned by ear: this environment has no audio playback. The track and the effects
were chosen by title, length and measurement. Listen before publishing.

## Music

| File | Title | Artist | Mixkit id | Page |
|---|---|---|---|---|
| `music/mixkit-677.mp3` | Epical Drums 02 | Grigoriy Nuzhny | 677 | https://mixkit.co/free-stock-music/ (search the title) |

Download address: `https://assets.mixkit.co/music/677/677.mp3`.

Licence: **Mixkit Stock Music Free License** (https://mixkit.co/license/, "Stock Music
Free License", read 2026-11-19). Free for commercial and non-commercial projects,
including online videos, social media posts and online ads; no attribution required.
Not allowed: use on CD, DVD, TV or radio broadcast, video games or music apps;
passing the track on as a file; remixing it into another music-only track; registering
it with a rights or content-ID service.

Measured: 120.00 beats a minute (one beat is exactly 15 frames at 30 fps); the beat
grid is steady to 9 ms; the track's real hits sit 26 ms ahead of the fitted grid.
`music/bed.wav` is the 63 seconds from 4.915 s into the track, so that the track's
beat 4 lands on the film's frame 33. Its near-silent bar (the film's beats 104 to 107)
and its biggest hit (beat 108) are used as they are.

## Sound effects

All from Mixkit, under the **Mixkit Sound Effects Free License**
(https://mixkit.co/license/, "Sound Effects Free License", read 2026-11-19): free for
commercial and non-commercial projects, including social media video posts and online
marketing ads; no attribution required.

The files are Mixkit's preview MP3s (lossy), measured with librosa after download.
"Peak" is the loudest 10 ms from the start of the file; effects are pinned so the peak
lands on the picture (`src/audio.tsx`).

| File | Mixkit title | Length | Peak at | Used for |
|---|---|---|---|---|
| `mixkit-2299.mp3` | Short bass hit | 1.15 s | 0.08 s | Cold-open cuts, small accents, the language words, the crash landing, the cut into the four panels |
| `mixkit-563.mp3` | Drum deep impact | 5.54 s | 0.16 s | The title; the letters' takeover |
| `mixkit-546.mp3` | Cinematic mystery trailer drum hit | 5.67 s | 0.08 s | TAGLISH.; the URL forming |
| `mixkit-772.mp3` | Quick zoom impact | 1.25 s | 0.51 s | Push-through into AFFI ZERO |
| `mixkit-1492.mp3` | Cinematic whoosh fast transition | 1.38 s | 1.07 s | Pull-back to the high view |
| `mixkit-1143.mp3` | Cinematic whoosh deep impact | 4.10 s | 0.55 s | The dive |
| `mixkit-1486.mp3` | Cinematic tunnel reverb woosh | 6.79 s | 1.04 s | The row growing into the window |
| `mixkit-168.mp3` | Fast air sweep transition | 0.86 s | 0.33 s | The shape that sweeps past the lens |
| `mixkit-1465.mp3` | Vacuum swoosh transition | 2.26 s | 1.57 s | The letters' breath and burst |
| `mixkit-1464.mp3` | Quick swoosh accent | 1.10 s | 0.11 s | The angle cards stepping |
| `mixkit-2637.mp3` | Fast air transition sweep | 0.95 s | 0.49 s | The crash zoom |
| `mixkit-1490.mp3` | Fast whoosh transition | 1.76 s | 0.73 s | The whip pan |
| `mixkit-1489.mp3` | Air woosh | 2.32 s | 0.72 s | The doors; the rail flowing |
| `mixkit-1471.mp3` | Cinematic wind swoosh | 1.45 s | 0.44 s | The rail moving on to POST |
| `mixkit-2608.mp3` | Air zoom vacuum | 1.27 s | 0.45 s | The spin zoom |
| `mixkit-1387.mp3` | Fast keyboard typing | 25.3 s | played from 8.87 s | STARTING IMAGES typing on (six even key presses in 0.6 s) |
| `mixkit-1430.mp3` | Camera shutter hard click | 0.63 s | 0.14 s | The freeze |
| `mixkit-2998.mp3` | Pen marker line | 1.24 s | 0.04 s | The marker loop |
| `mixkit-1119.mp3` | Modern click box check | 0.33 s | 0.15 s | The three ticks |
| `mixkit-1448.mp3` | Static whoosh | 11.19 s | steady | The end-card line broken into grain |

Each file's page is `https://mixkit.co/free-sound-effects/` (search the title); the
download address is `https://assets.mixkit.co/active_storage/sfx/<id>/<id>-preview.mp3`.

freesound.org, the library's usual effects source, answered every request from this
cloud environment with HTTP 403 on 2026-11-19, so it was not used.

## Timing and loudness, measured on the delivered files (2026-11-19)

Pipeline: Remotion 4.0.484 renders the two soundtracks as 48 kHz WAV (`--codec=wav`);
`scripts/build.cjs` masters them with ffmpeg 6.1.1 (gain, a limiter run at 192 kHz, back to
48 kHz) and encodes AAC-LC 192 kb/s into the MP4 next to the picture. (ffmpeg's AAC encoder at
160 kb/s overshot this mix's peaks by 4 dB; at 192 kb/s it stays within 0.4 dB.)

How it was measured: each source file was cross-correlated with the encoded films around
the frame the cue table (`src/audio.tsx`) gives it; the music bed against the version with
music, the effects against the effects-only version. Where several sounds overlap, the
check was repeated with a longer stretch of the file, or above 2.5 kHz.

| What | Result |
|---|---|
| Music bed position | +1.0 ms (0.03 frames) late, the same at 12 s, 22 s and 40 s |
| 39 effect cues | each within +0.02 to +0.04 frames of its planned start (1 ms, the encoder) |
| The track's hits against the planned beat frames | median +0.03 frames |
| Cuts and key moves against the beat grid fitted on the bed | between −0.15 and +0.89 frames |
| Version with music | −14.1 LUFS integrated, true peak −1.2 dBTP |
| Effects-only version (mastered on its own) | −14.2 LUFS, true peak −1.4 dBTP |

No offset correction is applied anywhere (`DELAY = 0` in `src/audio.tsx`): none was
needed. Every level in the raw mix is scaled by 0.66 (about −3.6 dB), so no sum of hits
clips before mastering: the raw mix peaks at −1.2 dBFS, with no clipped sample.

Loudest moments of the version with music (EBU R128): the end card, −8.7 LUFS momentary and
−11.6 LUFS short-term (3 s), against −9.8 and −12.0 for the next loudest shots.

## Pitched copies

`scripts/fetch-audio.cjs` also makes pitched copies of two effects in `sfx/var/`, so that
repeated sounds differ: the check-box click (1119) at 1.07 and 1.14, and the bass hit
(2299) at 0.86, 0.94, 1.04 and 1.1 (ffmpeg `asetrate`, so pitch and length change
together). They are derived from Mixkit files, under the same licence, and are not
committed either.

## File hashes (SHA-256, as downloaded on 2026-11-19)

Mixkit's effect pages name no author; the music page credits Grigoriy Nuzhny. If a
re-download gives a different hash, Mixkit has changed the file: measure it again
(`src/audio.tsx` anchors each effect on its measured attack or peak).

| File | SHA-256 |
|---|---|
| `music/mixkit-677.mp3` | `64e5f57f3ba59c82b8f52b6b63f577ff68bc1620d1a4c5e0c1fdcfe098b1101a` |
| `sfx/mixkit-1119.mp3` | `d34e46a6ff1c4988144cfd3c7cf29e710bbd88a6b4d4768f6325f174800f1c06` |
| `sfx/mixkit-1143.mp3` | `9854bff8a78fcebef95350ff0ec72a41ba449ab372bbd601b55d84de13bd626d` |
| `sfx/mixkit-1387.mp3` | `9f647e1bae38291008ac680fdc73b9049ab7ada41feafa261cead7f6ea48a21e` |
| `sfx/mixkit-1430.mp3` | `b33152521d12edd3d6d0bdcf7e29a0b1c6fc4c4c52d613486cd2fe2bdd200692` |
| `sfx/mixkit-1448.mp3` | `9e85b5fe960ddcc4254934c6bfc4da5e0764aebe9f1c4adc56de242692f04a33` |
| `sfx/mixkit-1464.mp3` | `591d7273938a10f65e064a5a8577a655c72bbf7d13ef3ce625dfcffa860ec879` |
| `sfx/mixkit-1465.mp3` | `255101fe9c148b0e52ddafbe287e2b7cc2d8928fe0f463ae30308f12631416b9` |
| `sfx/mixkit-1471.mp3` | `8e954ccb6838372018193460d8e9e8178f379546dbf4f09941d1c8152986693c` |
| `sfx/mixkit-1486.mp3` | `b08198fe3a699296aca18c5911fd140dded026639be294036151dbc47a317f02` |
| `sfx/mixkit-1489.mp3` | `8af9843a636d3b4961f0c8b3545a21e674bd43d59f97d5c38d3f9a3f04674fd2` |
| `sfx/mixkit-1490.mp3` | `b88fd5d484251930efd6eca78c4340339908ea29d1e69bd24fb5191a10da4f78` |
| `sfx/mixkit-1492.mp3` | `5a20424fb50af5c0eda1c8aecfa2836fd347f5072391c0b3c685dc03dab7ed0d` |
| `sfx/mixkit-168.mp3` | `1d0f17dfc2baebd9a8d58aa326551b520ffe6fcf6eed3832fa8372b8dcac025d` |
| `sfx/mixkit-2299.mp3` | `8bd0c7fd63fbb8a4442ffe1176aa41b260d1fafbcf728e3c63648eb5bcd4e16b` |
| `sfx/mixkit-2608.mp3` | `0e25921648c66e30924892ee17110ae621243de770b2944496526845a15a9998` |
| `sfx/mixkit-2637.mp3` | `555a2b1230083fd3761c58cc258e129cd35198b9929e6b5e50b9dc697ef7130b` |
| `sfx/mixkit-2998.mp3` | `ae15103bc9f247c52255ea424a7c1e19e642f2eb95d2dd4e7f398e0cb7967cf4` |
| `sfx/mixkit-546.mp3` | `10dfacc620382cb13b9fbeb289f951d51a973eab14ddf0b973ab839fda93ae26` |
| `sfx/mixkit-563.mp3` | `a8497fc2f1afd4b09bf7c9d91e0017bb91483e54c6a0ddf683b77a216269a1f8` |
| `sfx/mixkit-772.mp3` | `c5eba091c94b5292d9a545576bbbee1c21dd5cbc2539822fb61ac2aec69836d0` |
