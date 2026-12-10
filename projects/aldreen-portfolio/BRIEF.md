# Portfolio film for aldreensoriano.com — brief

Status: **second cut with an effects pass, built on 2026-12-10, waiting for the owner's
review.** The owner chose hook B, accepted the music and the clips, and asked for more
sound and picture effects; that pass is section 12. The first cut (sections 1 to 10) and
hook A are still in the project.

## 1. What this is

A 37.5-second, 9:16, 30 fps film that introduces the owner's portfolio site,
aldreensoriano.com, for TikTok and Reels. It is rendered with Remotion from real captures
of the site (phone layout) and the stills the site serves for its 14 films, plus type in
the site's own fonts. It follows the method of the AIZERO trailer
(`projects/aizero-trailer`, branch `claude/busy-heisenberg-uldpns`).

It replaces the first draft (`alds/projects/aldreen-portfolio.json`), which was the ALDS
Studio service demo with the owner's name on it.

## 2. Intent

The owner's notes on the first draft: "use stills from my films instead of the placeholder
camera" and "use the website like what you did on the aizero.pages.dev". The principles
read from those notes, and agreed in the plan:

1. A portfolio film's subject is the work. No stand-in graphics.
2. Shots that show the site use real captures, never a rebuilt copy.
3. The look comes from the site: its black, its teal, its type, its studio.
4. Every line the film adds is in the site's own words (section 5).
5. The camera carries each cut, and no move leads twice (section 6).
6. No claim the site does not make.
7. Sound is added after the picture is locked.

## 3. Goals, non-goals, anti-goals

**Goals**

- Show the work first: three stills before any text.
- Show the site as it is: the studio, the About page and the Process page, captured.
- Name every category the site has, with its real film count.
- Keep the text that has to be read inside the area TikTok and Reels leave clear
  (y 200–1340 of 1920).

**Non-goals**

- Clips from the films. The owner asked for stills.
- A 16:9 version. It follows once the 9:16 cut is approved.
- Music and sound effects in this cut.
- The owner's email address on the end card (it is on the site's Contact page; the owner
  has not asked for it in the film).

**Anti-goals (the film has failed if any of these is true)**

- The Shark WANDVAC still is the subject of a frame without the site's label,
  "SPEC AD · NOT AFFILIATED WITH SHARK". Without it the still could be read as client work.
- A line that is not in the copy deck, or anything that implies clients, results or
  endorsements. Every film on the site is labelled self-initiated or spec.
- A placeholder graphic stands in for the work.
- A tool logo (Kling, Runway and the rest) is the subject of a shot. The site credits them
  under its own notice; the film does not need them.

## 4. Sources

| What | Where it comes from | In the repo |
|---|---|---|
| 14 film stills | `/media/selected-work/<id>/poster.webp` on the site, at each film's own size (ten 1080×1920, three 720×1280, one 1280×720 landscape) | `public/stills/` |
| Home, About, Process pages; page background | Screenshots at 430 CSS px wide, 4× density, by `scripts/capture.cjs` | `public/textures/` |
| Step tabs (idle and selected) and step panels | Element screenshots, same script | `public/textures/tab-*`, `panel-*` |
| Where things sit on the pages | Measured by the same script | `src/layout.json` |
| Fonts: Montserrat, Inter | The site's two families; the files are this library's OFL copies (`alds/public/fonts/`) | `public/fonts/` |
| Finish helpers (easing, grain, vignette, speed blur) | `demos/_fixtures/Polish.tsx` from this library, unchanged | `src/lib/Polish.tsx` |

The capture hides the site's bottom tab bar and removes the keyboard focus ring. Nothing
else on the pages is changed. The site was read and captured on 2026-12-10.

## 5. Copy deck

The only text the film adds. Text inside a capture is the site's and stays as it is.

| Shot | On-screen text | Where it comes from on the site |
|---|---|---|
| 2 | 14 FILMS | Desktop header, beside "THE STUDIO" |
| 4 | 01 BRAND & PRODUCT COMMERCIALS · PISTACHIO CREAM COMMERCIAL · FACELESS FOOD COMMERCIAL · 9:16 / 27 SEC · SELF-INITIATED CONCEPT · UNBRANDED PRODUCT | Film panel |
| 4 | 02 UGC & PRESENTER VIDEOS · GINGER & CALAMANSI REFRESHMENT · AI PRESENTER VIDEO · 9:16 / 25 SEC · SELF-INITIATED CONCEPT · AI-GENERATED PRESENTER | Film panel |
| 4 | 03 BRAND & PRODUCT COMMERCIALS · SHARK WANDVAC PRODUCT DEMONSTRATION · AI PRODUCT DEMONSTRATION · 9:16 / 19 SEC · SPEC AD · NOT AFFILIATED WITH SHARK | Film panel |
| 5 | CREATIVE RANGE 11 · TRANSFORMATIONS 03 FILMS · VISUAL EXPLAINERS 05 FILMS · CREATIVE STORYTELLING 02 FILMS · CREATIVE CONTENT 01 FILM | Category tabs and their counts |
| 7 | ALDS · AI COMMERCIAL VIDEO SPECIALIST | Header and footer |
| 7 | For brand and product video projects | Contact page, first clause of its sentence |
| 7 | ALDREENSORIANO.COM | The address |

Shots 1, 2, 3 and 6 add no other text: the stills, the studio, the About page (name, role,
"I create AI-powered product commercials and presenter-led videos for brands and
businesses.") and the Process page ("FROM IDEA TO FINAL VIDEO", steps 01 to 07) speak in
the site's own captures.

The numbers 01 to 03 in shot 4 are the order the site lists its featured films in.

## 6. Shots and moves

| # | Shot | Frames | The move that carries it in |
|---|---|---|---|
| 1 | Cold open: The Kite Maker, Ginger & Calamansi, Pistachio Cream, full frame | 0–90 | Hard cuts, on the beat |
| 2 | The studio (home page capture) | 90–180 | Pull back: the pistachio still turns out to be the studio's main screen |
| 3 | About page: portrait, then name, role and lead line | 180–420 | Dive into the About screen on the studio desk; then one tilt down |
| 4 | Three featured films | 420–675 | Strip advance: each still pushes the last one up, like film through a gate |
| 5 | Creative range, four categories | 675–855 | Whip pan in; then a fly-through from one category to the next |
| 6 | Process page, steps 01 to 07 | 855–1005 | Focus pull; then the step rail travels and each step lights |
| 7 | End card | 1005–1125 | A bar of light sweeps the frame |

Total 1125 frames, 37.5 s. The plan said about 30 s; the extra time is reading time for the
About lines and for the Shark label.

## 7. Clock

30 fps on a 120 BPM grid (one beat is 15 frames), so that music can be laid under the cut
with every cut on a beat. Shot boundaries and the moments inside shots are in
`src/timeline.ts`.

## 8. Decisions made while building (the owner has not seen these yet)

- The third still of the cold open is the pistachio jar because it is the still on the
  studio's main screen, which is what makes the pull back work. The Shark still is not in
  the cold open: at one second its label could not be read.
- The Shark still appears in the studio capture, small, as it does on the site's own home
  page. It is the subject of a frame only in shot 4, with its label.
- The pistachio title sits at the top of its frame and the other two at the bottom, so
  that no title covers its product or its presenter.
- One still is landscape (The Night the Wall Opened). In the fan of five it is cropped to
  the same upright shape as the others.
- "14 FILMS" is on the desktop site but not on the phone layout, so the film adds it
  beside the title, in page space.
- The section below the lead line on the About page is dimmed so the three timed lines
  lead.

## 9. Not done yet

- Music and sound effects. They are chosen and placed after the picture is approved.
- The 16:9 version.
- An independent review of the cut.

## 10. Commands

From `projects/aldreen-portfolio/`:

```bash
npm install
```

```bash
npm run render
```

writes `out/aldreen-portfolio-9x16.mp4`. `npm run dev` opens Remotion Studio.
`npm run capture` re-captures the site and re-downloads the stills (needs Playwright; it
overwrites `public/textures/`, `public/stills/` and `src/layout.json` with the site as it
is that day).

On a machine where Remotion cannot download its browser, set
`REMOTION_BROWSER_EXECUTABLE` to a local `chrome-headless-shell` first.

## 11. The fast cut (second cut)

The owner's note on the first cut: "Pacing is too slow, hook is very simple and too
boring. I want to make this video look cinematic and fast-pacing introduction video."

### What it is

22.2 s, 9:16, 24 fps, with music. 43 shots, 42 cuts, median shot 0.46 s. Compositions
`PortfolioFast` (hook A) and `PortfolioFastB` (hook B); everything is in `src/fast/`.
The cut list, with every in-point, is `src/fast/edit.json`.

| Beats | Time | What |
|---|---|---|
| 0 to 7.5 | 0 to 3.5 s | Hook: fourteen clips, each shorter than the last. A holds the role line over them; B counts up to the site's 14 films. |
| 7.5 to 8 | 3.5 to 3.7 s | Black. |
| 8 to 11 | 3.7 to 5.1 s | ALDS, cut out of black, a film playing inside the letters. |
| 11 to 34 | 5.1 to 15.7 s | The work in the site's six categories, 26 clips, hard cuts on the beat. |
| 34 to 40 | 15.7 to 18.5 s | The site: the film playing turns out to be the studio's main screen. Real capture. |
| 40 to 48 | 18.5 to 22.2 s | End card: wordmark, role line, contact line, address. |

### What changed from the first cut, and why

- Moving clips of the films instead of stills. This reverses the earlier "use stills"
  instruction; the owner approved it.
- Music first. The cut is on the beat grid of the track, so the track was chosen and
  measured before any shot was placed (`references/music-beat-sync.md`).
- 24 fps, the films' own frame rate. The two 30 fps films play at 0.8 speed, which shows
  every one of their frames.
- The About and Process walk-throughs are gone. The site appears once, for 2.8 s, and in
  the address.
- The Shark spec ad is left out: its "not affiliated" label cannot be read at this speed.
  It still appears, small and still, in the studio capture, as it does on the site.

### Music

"Cat Walk" by Arulo, from this library's candidates (`assets/audio/bgm/cat-walk.mp3`).
`assets/audio/ATTRIBUTION.md` records it under the Mixkit Stock Music Free License. The
licence text itself was not read for this project (the Mixkit page refused the request),
so the owner should confirm the terms before posting, or supply a track of their own.

Grid: 129.99 BPM, measured with librosa (least-squares fit over 247 beats, worst residual
9 ms). The excerpt starts at track beat 54. The picture uses three moments in it: the
step up in energy at beat 62 (the title), the one-bar drop-out at beat 94 (the end card
arrives) and the return at beat 98 (the address lands).

Nobody has listened to the result. The track was picked from tempo and energy
measurements only. The film's audio measures -14.3 LUFS, true peak -2.7 dB.

Sync, measured on the rendered file: the encoded audio comes out 42.7 ms late, and
`scripts/media.cjs` starts the excerpt 43 ms further in to cancel it. The three moments
above then sit within 0.4 frame of their picture cuts.

A different track means a different grid: change `BEAT_S` in `src/fast/beats.ts` and the
numbers in `scripts/media.cjs`, then check the three moments still fall on cuts.

### Decisions made while building (the owner has not seen these yet)

- Several films carry their own captions or corner tags. Where those collided with the
  reel's words, the clip is cropped in (`zoom` in `edit.json`) so only one set of words
  is on screen. The talking-bottle film keeps its captions, dimmed, below the label.
- The hook counts fourteen cuts but shows thirteen films, with Pistachio Cream first and
  last, because Shark is left out. "14 films" is the site's own count.
- The two time-lapse films play at 8 to 16 times speed, so each transformation completes
  inside its clip.
- Full-frame hits are kept to three: the title, the first Creative Storytelling shot and
  the address (`references/aesthetic-rules.md`, R4).
- Three films are 720 px wide on the site (Ginger & Calamansi, Orange Cat, the talking
  bottle), so their clips are softer than the rest.

### Not done, not checked

- Nobody has listened to it or watched it in motion; checks were on frames and
  measurements.
- No 16:9 version. No version without music (`bgm: false` in the props renders one).
- Not played on a phone or uploaded anywhere.

### Commands

```bash
npm run media
```

fetches the thirteen films from the owner's media host into `public/films/` and cuts the
music excerpt into `public/audio/` (both git-ignored; needs curl and ffmpeg). Then:

```bash
npm run render:fast
```

```bash
npm run render:fast-b
```

write `out/aldreen-portfolio-fast-a-9x16.mp4` and `out/aldreen-portfolio-fast-b-9x16.mp4`.

## 12. The effects pass on the fast cut

The owner's note on the fast cut: hook B; the music works "but if you can add more sfx
and vfx the better"; the clips are fine. The cut list and the timing did not change.

### Sound effects

29 cues, all in one table (`src/fast/Sfx.tsx`), each pinned to the frame where the
picture does the thing the sound belongs to. Eleven files, all CC0 from Freesound, kept
in `public/audio/sfx/` with `audio-manifest.json` and `FREESOUND-CREDITS.md` (CC0 needs
no credit; the file is there so the sources can be traced). They are the MP3 previews
Freesound serves, not the uploaders' originals.

| Where | Sound |
|---|---|
| Hook, every cut | A camera shutter, two cameras taking turns, stepping down in the quarter-beat burst |
| Hook, into the dark half-beat | White-noise riser, topping out where the picture goes dark |
| Title | One low impact |
| Each change of category | A whoosh, two samples taking turns |
| Creative Storytelling landing | Last second of a reversed cymbal, then a low hit |
| Studio | A long swoosh on the pull-back, a shutter as the count lands |
| End card | A quiet swish as the letters rise, a reversed crash through the bar where the music drops out, a low hit and a sparkle as the address lands |

The music is turned down a tenth, and dips for half a second under each of the three
hits. Measured on the rendered file: -14.5 LUFS, true peak -1.4 dB, no clipped samples.
Six cues were located in the final mix by cross-correlation; all sit within half a frame
of their target frame.

Nobody has listened to it. The sounds were chosen from their descriptions, loudness
curves and frequency balance, which says where a sound peaks and how bright it is, not
whether it sounds right against this track.

`sfx: false` in the props renders the film without them; `bgm: false` without the music.

### Picture effects

All in `src/fast/fx.tsx`; each is a few frames long and sits on a cut or a landing.

- Hook: a lens fringe (red and blue pulled apart) for two frames on every cut. In B the
  number punches in on each cut, a row of fourteen marks fills under it, and "14 FILMS"
  stays up through the dark half-beat instead of the frame going fully black.
- Title: a short shake, a fringe and a teal flare through the letters on the landing;
  its last two frames are thrown upward into the reel.
- Between categories: a whip. The old shot is thrown and blurred along the move for two
  frames, the new one arrives from the other side over three, with a light leak across
  the change. Cuts inside a category are still hard cuts.
- Creative Storytelling: lands through a zoom, with a flash, a fringe and a flare.
- Studio: a flare where the count lands.
- End card: the letters rise with a little blur, a teal glint crosses them, and the
  address lands with a flare, a fringe and a glow on the letters.

Kept as before: three full-frame flashes in the whole film (title, landing, address),
several seconds apart; no flashing on the fast cuts; no handheld wobble.

### Not done, not checked

- Not listened to, not watched in motion, not played on a phone.
- Hook A takes the same effects from the shared code but was not re-rendered or checked.
- The music's licence is still for the owner to confirm (section 11).
