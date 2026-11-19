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
48 kHz) and encodes AAC 320 kb/s into the MP4 next to the picture (video stream copied).

How it was measured: each source file was cross-correlated with the encoded films around
the frame the cue table (`src/audio.tsx`) gives it; the music bed against the version with
music, the effects against the effects-only version. Where several sounds overlap, the
check was repeated with a longer stretch of the file, or above 2.5 kHz.

| What | Result |
|---|---|
| Music bed position | +1.0 ms (0.03 frames) late, the same at 12 s, 22 s and 40 s |
| 38 effect cues | each within +0.02 to +0.04 frames of its planned start (1 ms, the encoder) |
| The track's hits against the planned beat frames | median +0.03 frames |
| Cuts and key moves against the beat grid fitted on the bed | between −0.15 and +0.89 frames |
| Version with music | −14.1 LUFS integrated, true peak −1.1 dBTP |
| Effects-only version (same gain) | −15.4 LUFS, true peak −1.1 dBTP |

No offset correction is applied anywhere (`DELAY = 0` in `src/audio.tsx`): none was
needed. The raw mix is kept 1.5 dB below full scale before mastering, so no sum of hits
clips.
