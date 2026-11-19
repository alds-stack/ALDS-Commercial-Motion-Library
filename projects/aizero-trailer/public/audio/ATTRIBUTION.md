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

The owner asked on 2026-11-19 for no generic effects: every effect is the sound of the
action on screen at that moment. Titles below are checked against each file's own card on
Mixkit's listing pages. (An earlier version of this record paired some ids with the wrong
titles; none of those files are used any more.)

The files are Mixkit's preview MP3s (lossy). `src/audio.tsx` anchors each one on its
measured attack or peak. "Used for" lists each cue with the frame it starts on.

| File | Mixkit title | Id | Length | Used for |
|---|---|---|---|---|
| `sfx/mixkit-1434.mp3` | Nikon camera shutter | 1434 | 0.44 s | cut 1: the Proof-first card with its camera (f0) |
| `sfx/mixkit-1113.mp3` | Mouse click close | 1113 | 1.41 s | cut 2: the row of workflow tabs (f9) |
| `sfx/mixkit-1104.mp3` | Page turn single | 1104 | 0.50 s | cut 3: the Affi Zero page (f14); the Verify panel opens (f1429); the Post panel opens, just after the reel stops (f1542) |
| `sfx/mixkit-2579.mp3` | Light switch sound | 2579 | 0.21 s | the title lights up (f33) |
| `sfx/mixkit-3201.mp3` | Electric charge hum | 3201 | 2.53 s | the glow behind the title comes up (f33) |
| `sfx/mixkit-2625.mp3` | Fast air zoom | 2625 | 1.33 s | push-through into AFFI ZERO (f107) |
| `sfx/mixkit-1119.mp3` | Hard typewriter click | 1119 | 0.37 s | AFFI lands, filling the frame (f119) |
| `sfx/mixkit-1125.mp3` | Typewriter soft click | 1125 | 0.26 s | ZERO slides into place (f143) |
| `sfx/mixkit-1168.mp3` | Woosh wind | 1168 | 3.97 s | pull-back: rising to the high view (f180) |
| `sfx/mixkit-1576.mp3` | Landing jet flying whoosh | 1576 | 11.49 s | the dive: coming down to land (f235) |
| `sfx/mixkit-386.mp3` | Newspaper falling to the floor | 386 | 0.65 s | the page lands (f268) |
| `sfx/mixkit-2380.mp3` | Paper quick movement | 2380 | 0.94 s | step 2 lifts off the page (f392) |
| `sfx/mixkit-1105.mp3` | Big paper page turn | 1105 | 0.86 s | the row opens into the language card (f418) |
| `sfx/mixkit-1062.mp3` | Clock knob spin | 1062 | 0.78 s | ENGLISH. (f450) |
| `sfx/var/mixkit-1062-p106.wav` | Clock knob spin (pitched copy, x1.06) | 1062 | 0.70 s | TAGALOG. (f465) |
| `sfx/var/mixkit-1062-p112.wav` | Clock knob spin (pitched copy, x1.12) | 1062 | 0.66 s | TAGLISH. (f480) |
| `sfx/mixkit-1167.mp3` | Swoosh wind passing | 1167 | 5.72 s | the sweep passes the lens (f534) |
| `sfx/mixkit-2386.mp3` | Pages of paper moving | 2386 | 1.49 s | the letters burst (f699) |
| `sfx/mixkit-2384.mp3` | Paper quick slice | 2384 | 0.39 s | through the letter (f732) |
| `sfx/mixkit-2001.mp3` | Poker card placement | 2001 | 1.15 s | the angle cards take the frame (f738) |
| `sfx/mixkit-2002.mp3` | Poker card flick | 2002 | 1.38 s | Proof-first moves to the centre (f766); Question-first moves to the centre (f796) |
| `sfx/mixkit-1439.mp3` | Camera closing lens | 1439 | 1.28 s | crash zoom onto Question-first (f836) |
| `sfx/mixkit-1530.mp3` | Paper slide | 1530 | 1.12 s | the card slides aside (f842) |
| `sfx/mixkit-2580.mp3` | Light button | 2580 | 0.44 s | list row 1 lands (f856); list row 2 lands (f866); list row 3 lands (f876); list row 4 lands (f886); list row 5 lands (f896) |
| `sfx/mixkit-2627.mp3` | Fast swipe zoom | 2627 | 1.10 s | whip pan to the Faceless Video Kit (f1014) |
| `sfx/mixkit-3096.mp3` | Tape switch | 3096 | 2.04 s | hard cut into the four panels (f1105) |
| `sfx/mixkit-1387.mp3` | Fast keyboard typing | 1387 | 25.36 s | STARTING IMAGES types on (f1115) |
| `sfx/mixkit-2181.mp3` | Microphone hit | 2181 | 1.07 s | SHORT drops in (voiceovers) (f1114); TAGLISH drops in (f1129); VOICEOVERS drops in (f1154) |
| `sfx/mixkit-1433.mp3` | Camera lens shutter | 1433 | 1.46 s | the starting-image slot appears (f1132) |
| `sfx/mixkit-1830.mp3` | Metal button push | 1830 | 0.65 s | the 8 punches in: a stopwatch button (f1155) |
| `sfx/mixkit-2857.mp3` | Gear fast lock tap | 2857 | 1.18 s | the seam opens: a latch (f1267) |
| `sfx/mixkit-1523.mp3` | Heavy sliding door | 1523 | 1.31 s | the doors slide apart (f1274) |
| `sfx/mixkit-1442.mp3` | Fast movie projector | 1442 | 33.10 s | the rail runs, cut dead at the freeze (f1383) |
| `sfx/mixkit-1430.mp3` | Camera shutter hard click | 1430 | 0.68 s | freeze: the shutter flash (f1424) |
| `sfx/mixkit-2998.mp3` | Pen marker line | 2998 | 1.28 s | the marker loops the phrase (f1441) |
| `sfx/mixkit-2367.mp3` | Writing with a pen on paper | 2367 | 1.52 s | tick: product (f1453) |
| `sfx/mixkit-3196.mp3` | Fast writing | 3196 | 0.84 s | tick: claims (f1461) |
| `sfx/mixkit-2369.mp3` | Writing scribble on paper | 2369 | 1.23 s | tick: audio (f1463) |
| `sfx/mixkit-1096.mp3` | Reel to reel fast forward | 1096 | 4.36 s | the rail fast-forwards to POST (f1521) |
| `sfx/mixkit-1493.mp3` | Swirling whoosh | 1493 | 2.53 s | spin zoom into the end card (f1578) |
| `sfx/mixkit-1494.mp3` | Sand swish | 1494 | 1.93 s | the line breaks into grains (f1664) |
| `sfx/mixkit-2494.mp3` | Sand in the desert | 2494 | 5.56 s | the grains boil (f1672) |
| `sfx/var/mixkit-1494-rev.wav` | Sand swish (reversed copy) | 1494 | 1.91 s | the grains are drawn back into the URL (f1683) |
| `sfx/mixkit-2854.mp3` | Quick lock sound | 2854 | 1.18 s | the URL locks (f1713) |

Each file's page is on https://mixkit.co/free-sound-effects/ (search the title); the
download address is `https://assets.mixkit.co/active_storage/sfx/<id>/<id>-preview.mp3`.
The copies in `sfx/var/` are made by `scripts/fetch-audio.cjs` (ffmpeg `asetrate` for the
pitched knob clicks, `areverse` for the sand drawn back in) and are not committed either.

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
| 53 effect cues | each within 0.01 frames of its planned start in the raw render; the encoded film adds 1 ms (the encoder) |
| The track's hits against the planned beat frames | median +0.03 frames |
| Cuts and key moves against the beat grid fitted on the bed | between −0.15 and +0.89 frames |
| Version with music | −14.1 LUFS integrated, true peak −1.2 dBTP |
| Effects-only version (mastered on its own) | −14.1 LUFS, true peak −3.2 dBTP |

No offset correction is applied anywhere (`DELAY = 0` in `src/audio.tsx`): none was
needed. Every level in the raw mix is scaled by 0.66 (about −3.6 dB), so nothing clips
before mastering: the raw mix peaks at −2.7 dBFS, with no clipped sample.

Loudest moment of the version with music (EBU R128): the end card, −9.5 LUFS momentary and
−11.7 LUFS short-term (3 s).

## File hashes (SHA-256, as downloaded on 2026-11-19)

Mixkit's effect pages name no author; the music page credits Grigoriy Nuzhny. If a
re-download gives a different hash, Mixkit has changed the file: measure it again
(`src/audio.tsx` anchors each effect on its measured attack or peak).

| File | SHA-256 |
|---|---|
| `music/mixkit-677.mp3` | `64e5f57f3ba59c82b8f52b6b63f577ff68bc1620d1a4c5e0c1fdcfe098b1101a` |
| `sfx/mixkit-1062.mp3` | `e674cb671a3ccda5d6565360e2153e7843b4a0782edcd4995be27279bda8a9c3` |
| `sfx/mixkit-1096.mp3` | `865600b6a2bf4fe30505683697fa5c0724908df815b65c06ff0ff17fd343ef16` |
| `sfx/mixkit-1104.mp3` | `3b2b05dd402127a6ee15f33c5c6690568f389848b1a8d11d6d70cab7d0268bd4` |
| `sfx/mixkit-1105.mp3` | `d3b034ccdc89c75c6091a048c3f487847fad14e9d7ad663d343dc8766a206433` |
| `sfx/mixkit-1113.mp3` | `41872975675ec1116f37cb76f2bad6e61dcb57662428d7f0f35923ff60d0be16` |
| `sfx/mixkit-1119.mp3` | `d34e46a6ff1c4988144cfd3c7cf29e710bbd88a6b4d4768f6325f174800f1c06` |
| `sfx/mixkit-1125.mp3` | `f4f432c63e8cd5972af0832389b7ff6150175c1b1139b700c51dc9f6fac5312d` |
| `sfx/mixkit-1167.mp3` | `cad0e96c9d02d7ae01e67c38b43816c21695825cfea6570ce4c12cf566c5d1ce` |
| `sfx/mixkit-1168.mp3` | `c40a1c4f72374a6a017264454407464d4e5f4b46c673e833ef36143520e09d5d` |
| `sfx/mixkit-1387.mp3` | `9f647e1bae38291008ac680fdc73b9049ab7ada41feafa261cead7f6ea48a21e` |
| `sfx/mixkit-1430.mp3` | `b33152521d12edd3d6d0bdcf7e29a0b1c6fc4c4c52d613486cd2fe2bdd200692` |
| `sfx/mixkit-1433.mp3` | `fa11a2de7e3d0215bb21955e8d67f690dd9b219e46952aba7e2372c78ccf2ce4` |
| `sfx/mixkit-1434.mp3` | `3f70ab77cfe980ff8a392eebad66963ea0c73779eacf206218f1757190c57cd9` |
| `sfx/mixkit-1439.mp3` | `739b072e5a9d92a6a5da55cb75ccc0eb4989d1a7fc741bff59f387afb18aa315` |
| `sfx/mixkit-1442.mp3` | `15f490f1de1417f886421651820e3b536d69b373869596d3d72f064184037188` |
| `sfx/mixkit-1493.mp3` | `6c79c8d1c60e17a155898f056c30cce728196efb66519df8a58e191671d8d496` |
| `sfx/mixkit-1494.mp3` | `fa134db08d28f852af41b473efa26376f8f5e449c94f1dde61fcc085907d581a` |
| `sfx/mixkit-1523.mp3` | `027b6c50a7bd0af86c1518d4d61f501a1fa86570f7eed57ba96dbdc8c21de41a` |
| `sfx/mixkit-1530.mp3` | `630ac68a95829c9b04cd981b8e8249efb2a03947a95f05ff4296b2e5169e1c82` |
| `sfx/mixkit-1576.mp3` | `ce0af0c534b4343fc9494ec913beac1719182b935f6983eaefe6f64e4ffe4f25` |
| `sfx/mixkit-1830.mp3` | `c7089a4d8eddac2d2330367a4a7726f23e1f72e3b93cd818ea9ad53a74590a4a` |
| `sfx/mixkit-2001.mp3` | `1500327ee39666f8be0dede91b3e76b6762d61dfcf52e1d05e81d56e1d09ec2a` |
| `sfx/mixkit-2002.mp3` | `e01b891315f2ef3de5b03bc12d6f3715a649ba6159d6f111514465ced94641de` |
| `sfx/mixkit-2181.mp3` | `306e34a9817ee88d27bc829362e83f9f0c0b7bd10c7d3ef6c46ced1e81efd1fc` |
| `sfx/mixkit-2367.mp3` | `97262cfbbe1e60f75e30316a174b88b4743edec44094bb8f13737f9aa9446df9` |
| `sfx/mixkit-2369.mp3` | `71157e7d44d9a624fc3449ef36b229065367e216e333817e6013c2a87333ad56` |
| `sfx/mixkit-2380.mp3` | `22558bf3e8ee65ffd6f31f420caf4952334316f4d818bd6f6291b5ae7621a744` |
| `sfx/mixkit-2384.mp3` | `ed7434e6bca4db8f3129ab730e1fc509664388df7ce67450843a1e8c75303095` |
| `sfx/mixkit-2386.mp3` | `59ae5d30fa15d26b2d12374a361538a3cacb48481bdd98746413e7b0f7748271` |
| `sfx/mixkit-2494.mp3` | `74fffc38af5f1c1883f171cdd80820ae7272acd7e3a5c1429529d726b0622b7f` |
| `sfx/mixkit-2579.mp3` | `0fecade047acf3a1742ef9c68802d4b2797478ffe76cd82e6b45f88b2cac772c` |
| `sfx/mixkit-2580.mp3` | `a1b92ba8d2db6c2474ffe62e3c612c4bf8266d779b7851028751aba468db9325` |
| `sfx/mixkit-2625.mp3` | `2e5b2abe472be35746fd594e95525d6c74bacd1d9338af31d929f7327f73bbba` |
| `sfx/mixkit-2627.mp3` | `d9158ed4d147b58a2575c3979d097dc36333f8d8c001af1f6fcbf3fc5c7461ef` |
| `sfx/mixkit-2854.mp3` | `f98e79cc54e56e48b24613197f8280204e666854c72de267a4ee6ef1972e439c` |
| `sfx/mixkit-2857.mp3` | `8b1d710301c4304e9fad0b97a70b4e511572c3711ef9340cc2949c6bdc26f33f` |
| `sfx/mixkit-2998.mp3` | `ae15103bc9f247c52255ea424a7c1e19e642f2eb95d2dd4e7f398e0cb7967cf4` |
| `sfx/mixkit-3096.mp3` | `5c7c2fad6aa4c6bd0da580a56c680aeb338ea3224e195656a7c3e151c862006c` |
| `sfx/mixkit-3196.mp3` | `bd95206772576c78f6316f05a559017350e1c6c2d5e6bd744e768bf3076da984` |
| `sfx/mixkit-3201.mp3` | `efd1369b0944558ed32eb2204fc3dc311385f2f6b9acefdd04ac84e6beecc23a` |
| `sfx/mixkit-386.mp3` | `b7da601e4ce519731188f65fabe7105b565bd3d17c5722373484d0b8053d39d4` |
