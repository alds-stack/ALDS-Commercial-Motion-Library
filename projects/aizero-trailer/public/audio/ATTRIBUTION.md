# Audio sources

## Sound effects

All from Mixkit, under the **Mixkit Sound Effects Free License**
(https://mixkit.co/license/ , "Sound Effects Free License", read 2026-11-19):
free for commercial and non-commercial projects, including social media video posts
and online marketing ads; no attribution required. The licence does not allow passing
the files on by themselves or together with source files, so the MP3s are **not in
git**. Fetch them with `node scripts/fetch-audio.cjs` (it downloads into
`public/audio/sfx/`).

The files are Mixkit's preview MP3s (lossy), measured with ffmpeg after download.
"Peak" is the loudest 10 ms from the start of the file; effects are pinned so the peak
lands on the picture.

| File | Mixkit title | Mixkit id | Length | Peak at | Listed under |
|---|---|---|---|---|---|
| `mixkit-2299.mp3` | Short bass hit | 2299 | 1.15 s | 0.08 s | https://mixkit.co/free-sound-effects/hit/ |
| `mixkit-563.mp3` | Drum deep impact | 563 | 5.54 s | 0.16 s | https://mixkit.co/free-sound-effects/cinematic/ |
| `mixkit-772.mp3` | Quick zoom impact | 772 | 1.25 s | 0.51 s | https://mixkit.co/free-sound-effects/impact/ |
| `mixkit-1492.mp3` | Cinematic whoosh fast transition | 1492 | 1.38 s | 1.07 s | https://mixkit.co/free-sound-effects/whoosh/ |
| `mixkit-1143.mp3` | Cinematic whoosh deep impact | 1143 | 4.10 s | 0.55 s | https://mixkit.co/free-sound-effects/impact/ |
| `mixkit-1486.mp3` | Cinematic tunnel reverb woosh | 1486 | 6.79 s | 1.04 s | https://mixkit.co/free-sound-effects/whoosh/ |
| `mixkit-546.mp3` | Cinematic mystery trailer drum hit | 546 | 5.67 s | 0.08 s | https://mixkit.co/free-sound-effects/cinematic/ |

Not auditioned by ear: this environment has no audio playback. They were chosen by
title, length and measured envelope. Listen before publishing.

freesound.org, the library's usual effects source, answered every request from this
cloud environment with HTTP 403 on 2026-11-19, so it was not used.

## Music

None yet. The motion test is effects only.
