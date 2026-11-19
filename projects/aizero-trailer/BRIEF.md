# AIZERO trailer — design brief

Status: **approved by the owner on 2026-11-19, with two changes folded in below:
a different kind of zoom on each cut, and music.** During the build one line of copy
was taken out of shot 1 and shots 1 to 4 were re-cut on the same music, so that every
line can be read (section 14, first item). After the independent review, three lines were
corrected against the live site and shot 9's captions changed (section 14, second item). The 9:16 film is built first; the 16:9
version follows once the owner has seen it.
Look frames: `design/styleframes/out/` (five key frames per format).

## 1. What this is

A second promo film for the owner's site, aizero.pages.dev, cut like a movie trailer.
61 seconds, 30 fps, in two formats: 9:16 for TikTok and Reels (the main one) and 16:9
for Facebook. It is rendered with Remotion from real captures of the site plus type,
using shot cards from this library, and cut to a 120 BPM percussion track.

The first film (`projects/aizero-promo` on branch `claude/relaxed-bohr-p36sn0`) used the
Ink Press template: 36 seconds, paper title cards, card dealing, a pricing shot and a
brand-name open and close. This one must look and move differently.

## 2. Intent

The owner asked for "another edit" with "a different design", leaning cinematic, that
"gives detailed features of the product", and with no pricing page. From three directions
offered, the owner picked **Trailer**, and said: no watermark. In order, the owner then
said:

1. After the first storyboard and stills: "we can still make better than this with
   better zooms and transitions."
2. After the motion test: "Yes, but I want different kinds of zoom applied here", and
   "How about the music for this video, include it." About a minute is acceptable.

The film has to feel like a trailer, keep the camera moving through every cut with a
different kind of move each time, and still leave a viewer able to say what each tool
does.

## 3. Goals, non-goals, anti-goals

**Goals**

- Cover every item in the copy deck in section 6, in the site's own words.
- Every cut is carried by a zoom or a designed transition, and **no kind of zoom is
  used twice** (section 8). One bare hard cut is allowed, into the four-panel shot,
  where the hard cut is the device.
- Music, with every cut on a beat.
- A 9:16 cut composed for a phone first, and a 16:9 cut from the same timeline.
- A look that comes from the site: its black, its teal, its 64px grid, its three fonts.
- No shot card from the first film is reused.

**Non-goals**

- Voiceover. On-screen text, music and sound effects only.
- A shorter cutdown, a square cut, or any other extra version.
- Showing the tools running. The site has no screenshots of Angle Zero, the Video Kit or
  Affi Zero in use, and the owner has none to supply.
- Posting the film anywhere.

**Anti-goals (the film has failed if any of these is true)**

- A peso amount, the word "packages", the packages section, the checkout page or the
  payment FAQ appears in any frame.
- A watermark, a logo stamp, a persistent corner label, or a shot whose subject is the
  brand name. "AIZERO" may appear only inside the URL on the end card.
- Any sentence added by the film that is not in the copy deck, or anything that implies
  views, sales or platform acceptance. The site itself says those are not guaranteed.
- An invented sample output (a made-up angle, prompt, image or clip) presented as what
  the tools produce.
- It reads as a second Ink Press film.
- The moves get in the way of reading: a timed line that cannot be read because the
  frame is still travelling.

## 4. Constraints

From the owner:

1. No pricing anywhere (see the anti-goal for the full list).
2. No watermark and no brand-name title shot.
3. Direction: Trailer, with strong zooms and transitions, a different kind on each cut.
4. Music included.
5. Formats: 9:16 (TikTok/Reels) and 16:9 (Facebook).
6. No extra assets and no reference film. Work with what the site has.

From this library (`SKILL.md`, `references/aesthetic-rules.md`):

- Shots that show the real page use real captures, never a hand-built copy (Q1).
- One motion technique leads once in the film (P4).
- Anything meant to be remembered rests at least 1 second before the cut (R1).
- At most three uses of a whole-frame impact: a flash, a shake or a frame-wide pulse
  (R4, counted per card use), at least 16 beats apart. Two are planned: the letter
  burst in shot 5a and the shutter flash in shot 9. Zooms and transitions are camera
  moves, not impacts; none of them adds a flash or a shake. The crash zoom in shot 6
  is used without the exposure flash its demo adds on landing, for that reason.
- One transition per cut, never stacked (shot-transitions card).
- With a strong beat, every cut and key move lands on it (music-beat-sync).
- No handheld shake (Q3). Captions are sized to be read on a phone (Q11).
- Deterministic render: no `Date.now()`, no `Math.random()`.
- A shot card is implemented from its exact demo source, not from its name. Parameters a
  card marks as critical are not weakened.

Reading time, set for this film: text that is timed to be read stays on screen, still
and complete, for at least one second per 20 characters, and never less than 20 frames.
When several timed lines share the screen, their characters are added up. For a list
that builds up, the clock starts at the first item. Frames spent inside a zoom or a
transition do not count.

## 5. Approaches considered

| Direction | What it is | Trade-off |
|---|---|---|
| Dark Stage | Site's black as an unlit stage, teal as the only light, slow camera | Best for reading detail; quiet ending |
| **Trailer (picked by the owner)** | Three-cut cold open, big title cards, moves on the beat | Strong first two seconds; less reading time per feature |
| Blueprint | The site's grid as a drafting board, sections draw in as wireframes | Clear on how pieces fit; reads as a tech explainer |

Claude recommended Dark Stage because the owner asked for detailed features. The owner
chose Trailer, then asked twice for more from the camera: first better zooms and
transitions than hard cuts, then a different kind of zoom on each cut. The cost in
reading time is paid in length: 61 seconds.

## 6. Product facts and copy deck

The site was read on 2026-11-19. This table is the only source of text the film adds.
Site lines in Taglish stay in Taglish. "Timed" means the reading rule applies.

| Shot | On-screen text | Timed | Where it comes from on the site |
|---|---|---|---|
| 1 | PLAN YOUR NEXT / PRODUCT VIDEO. | Yes | Hero heading |
| 2 | AFFI ZERO · For creator-led videos. | Yes | Free-bundle section link, "See Affi Zero for creator-led videos" |
| 3 | The three step titles: Save your creator profile · Choose your scenes · Prepare frames and prompts | Yes | Affi Zero section (real capture) |
| 3 | The line under each step | No, but 32 px or more once landed | Same capture |
| 4 | Ikaw ang pipili ng scenes at language. · ENGLISH. TAGALOG. TAGLISH. | Yes | Hero summary; Affi Zero step 2 |
| 5a | FREE CLAUDE SKILL · ANGLE ZERO · Three filmable directions for one product. | Yes | FAQ "What is Angle Zero?" |
| 5b | Problem-first · Proof-first · Question-first | Yes | Angle carousel (real captures) |
| 5b | The line on each card | No, legible while its card is centred | Same captures |
| 6 | EACH DIRECTION INCLUDES · A premise · A hook · A buyer concern · A video structure · Supporting evidence | Yes | FAQ "What does each direction include?" The answer lists these five, then "You also get a comparison": the comparison is extra, so it is left out of this list (section 14) |
| 7 | FACELESS VIDEO KIT · Free. Hands-only videos. | Yes | FAQ "What is the Faceless Video Kit?" |
| 8 | STARTING IMAGES · SHORT TAGLISH VOICEOVERS · PROMPTS FOR 8-SECOND VERTICAL CLIPS · FOR GOOGLE FLOW | Yes | Same FAQ answer: "starting images, short English-first Taglish voiceovers and prompts for 8-second vertical clips in Google Flow". The kit makes the prompts; the clips are made in Flow |
| 9 | You review each stage. · the step tabs 01 PRODUCT to 05 POST · REVIEW THE CLIPS. · the phrase "product, claims and audio" · EDIT AND POST. | Yes | Affi Zero paragraph; workflow tabs and panels (real captures) |
| 10 | START WITH THE FREE BUNDLE. · AIZERO.PAGES.DEV · Your own AI tools and generation credits are needed. | Yes | Hero link text; URL; hero note |

Device text, allowed and not part of the message: the word PAUSED in shot 9.

Text inside real captures is allowed as it stands. Page text that is not in the table
and falls under 32 px is dimmed so it reads as texture.

Left out on purpose: prices and coaching (owner's instruction), the four "resource
topics" cards (they repeat the workflow), the FAQ limits (clips per plan, retries) and
licence terms. Also left out: the hero's first summary sentence, "Build a video plan
around your chosen creator and product." It was in shot 1 in the approved storyboard;
with it, shots 1, 3 and 4 gave their text about a fifth less time than the reading rule
in section 4 asks. Shots 2 to 4 say the same thing in more detail (section 14).

Tool names (Claude, ChatGPT, Google Flow) appear as text, never as logos.

## 7. Visual direction

Tokens are the site's own, read from its CSS (`src/brand.ts`).

| Token | Value |
|---|---|
| Stage (dark) | `#050505`, 64px grid `rgba(97,153,135,0.14)` |
| Stage (light) | `#f7f7f5`, 64px grid `rgba(57,103,82,0.1)` |
| Text on dark / muted | `#f7f7f5` / `#b2bdb8` |
| Ink on light / muted | `#111614` / `#505b55` |
| Accent on dark / on light | `#20d6c7` (soft `#8af3e8`) / `#08796d` |
| Title type | Bebas Neue, uppercase. Two-line titles: line 1 text colour, line 2 accent, as on the site |
| Body and captions | Inter 500–600 |
| Heavy letters (shot 5a only) | Montserrat 900 |

Fonts are the site's woff2 files (SIL OFL) in `public/fonts/`.

Look rules, as shown in the stills and the motion test:

- Title cards sit on the dark grid stage with a soft teal glow behind the type and one
  thin horizontal light streak.
- Film grain and a vignette go over every frame except the six black frames in shot 1,
  which are empty.
- Real page sections are shown as lit plates on the dark stage. The stage floor is the
  site's grid, drawn as projected lines so it moves with the camera.
- No letterbox bars. They would shrink the type on a phone.
- No corner labels. Chapter names are full-screen title cards. The one exception is the
  pause signal in shot 9 (corner brackets and a PAUSED chip), on screen only while the
  frame is frozen. It is part of that card and is not a brand mark.
- Motion voice: the camera keeps moving, in a different way each time. Fast in, soft
  landing, no bounce, then true stillness while a line is read.

## 8. Moves: one kind of zoom per cut

Sample clips: `gallery/media/<style>.mp4` (run `gallery/fetch-media.sh`) or the online
Gallery. Read each card file in full and its demo source before implementing.

| Where | Kind of move | Card · style | Demo source |
|---|---|---|---|
| Shot 1 | Three cuts, each creeping in 4% | `trailer-grammar-moves` · `trailer-bumper` | `demos/rhythm/trailer-grammar-moves/TrailerBumper.tsx` |
| Cut 1 to 2 | **Push-through**: the title rushes at the lens and blurs out | New, from the exit of `lead-word-zoom-assemble` | — |
| Shot 2 | **Type zoom**: one word fills the frame, then shrinks into its line | `lead-word-zoom-assemble` | `demos/typography/lead-word-zoom-assemble/LeadWordZoomAssemble.tsx` |
| Cut 2 to 3 | **Pull-back**: the title drops away as the camera rises to a high view | New, the push-through run backwards | — |
| Shot 3 | **Dive**: from the high view down onto the page | `space-camera-moves` · `drone-dive-landing` | `demos/camera/space-camera-moves/DroneDiveLanding.tsx` |
| Cut 3 to 4 | **Portal zoom**: one row grows into the next scene | `shot-transitions` · `mask-wipe` | `demos/transition/shot-transitions/PortalWipeV2.tsx` |
| Cut 4 to 5a | A dark shape sweeps past the lens (not a zoom) | `transition-hidden-cut` · `invisible-cut` | `demos/transition/transition-hidden-cut/InvisibleCut.tsx` |
| Shot 5a | **Letter burst**: the camera goes through giant letters | `text-as-mask` | `demos/opening/text-as-mask/TextAsMask.tsx` |
| Cut 5b to 6 | **Crash zoom**: six frames onto one card, a small rebound, then the card steps aside for the list | `crash-zoom-punch` (rebound style) + `list-reveal` | `demos/camera/crash-zoom-punch/CrashZoomReal.tsx`, `demos/ui-entrance/list-reveal/ListReveal.tsx` |
| Cut 6 to 7 | Whip pan with a hard brake (not a zoom) | `shot-transitions` · `whip-pan` | `demos/transition/shot-transitions/WhipBrakeReal.tsx` |
| Shot 8 | Hard cut into four panels; inside one, the 8 punches in | `quad-split-parallel-scenes` | `demos/rhythm/quad-split-parallel-scenes/QuadSplitParallelScenes.tsx` |
| Cut 8 to 9 | The frame splits open like doors (not a zoom) | `page-turn-transitions` · `barn-door-split` | `demos/transition/page-turn-transitions/BarnDoorSplit.tsx` |
| Shot 9 | Flow, dead stop, the chosen tab lifts 4% | `speed-ramp-freeze` · `freeze-annotate` | `demos/rhythm/speed-ramp-freeze/FreezeAnnotateReal.tsx` |
| Cut 9 to 10 | **Spin zoom**: the frame turns about 12 degrees as it rushes in, and the end card turns back out of it | New | — |
| Shot 10 | The line breaks into grain and re-forms as the URL | `grain-dissolve` | `demos/outro/grain-dissolve/GrainDissolve.tsx` |

Eight kinds of zoom, each used once: push-through, type zoom, pull-back, dive, portal,
letter burst, crash zoom, spin zoom. Three cuts use a move that is not a zoom, for
contrast.

New work with no card of its own, kept deliberately simple:

- **Push-through**: the outgoing frame scales up 20% over its last 12 frames while it
  blurs and dims.
- **Pull-back**: the outgoing frame scales down to 30% over 11 frames while it blurs and
  dims; the next scene arrives from 1.8x and settles in 10 frames, so the two read as
  one move backwards. It is the wind-up for the dive.
- **Spin zoom**: over 10 frames the outgoing frame turns +12 degrees and scales to 1.5x
  with blur; the incoming frame starts at −12 degrees and 1.5x and settles in 12 frames.
  No flash.
- **Title card** (shot 7): arrives on the whip pan's glide and then holds dead still,
  so its two lines can be read.
- **Carousel step** (shot 5b): the three real angle cards slide one place, twice, the
  way the site's own carousel moves.

Considered and left out: `transition-travel · letterform-zoom` (its card forbids using
it in the same film as `text-as-mask`), `circle-match-iris` (needs a real circle on both
sides of the cut that mean the same thing; the film has no such pair),
`transition-hidden-cut · light-leak-burn` (a second bright flash five seconds before the
letter burst), `tension-camera-moves · pull-back-isolation` (a four-second ending move
the length cannot pay for), `countdown-arc-scatter` and `flying-words` (cut to pay for
the transitions), `rhythm-interrupt-moves` (replaced by the dive) and `timeline-travel`
(it made the film stop twice).

Cards used in the first film and therefore not used here: `brand-ink-open`,
`spotlight-hero-card`, `paper-title-card`, `deck-deal-flyin`, `type-and-filter`,
`row-embed`, `list-stack-press`, `document-typewriter-reveal`,
`outro-group-photo-launch`, `shot-transitions · flash-cut`.

## 9. Storyboard, locked to the music

The track runs at 120 beats a minute, so a beat is exactly 15 frames. The title lands on
the track's beat 4; film frame = 33 + 15 × (beat − 4). Every cut below is on a beat.

| # | Frames | Beats | What happens | How it leaves |
|---|---|---|---|---|
| 1 | 0–123 | to 10 | Three 9-frame cuts (the Proof-first angle card close up; the row of workflow tabs; the first step close), each creeping in. Six frames of pure black, silent. The title comes up on beat 4 (frame 33) and is still from frame 52. | Push-through, frames 111–123 |
| 2 | 123–228 | 10–17 | AFFI fills the frame and keeps pushing, then shrinks to size as the line slides over and ZERO is pushed in. The line under it rises. Still for 48 frames. | Pull-back, frames 217–228 |
| 3 | 228–408 | 17–29 | The high view settles out of the pull-back. The Affi Zero page lies far below as a tilted slab over the grid floor. The dive ends on beat 20 (frame 273), the strongest hit in the first half of the track, cushions for 20 frames and lands square on the three steps. Still for 105 frames. | Step 2's row lifts at 401 and grows into a window from beat 29 |
| 4 | 408–573 | 29–40 | Inside the window: the Taglish line, then ENGLISH. TAGALOG. TAGLISH. on beats 32, 33 and 34. Two layers drift apart slightly and stop. | The sweeping shape, centred on beat 40 |
| 5a | 573–768 | 40–53 | Light stage. Giant ANGLE ZERO letters with the three angle cards drifting inside them for 115 frames. The letters take a breath and burst open; the takeover lands on beat 51 (frame 738) with Problem-first in the centre. | Continues |
| 5b | 768–843 | 53–58 | The cards step on beats 53 and 55 (10 frames to move), so Proof-first and then Question-first take the centre. | Crash zoom on beat 58 |
| 6 | 843–1023 | 58–70 | Six frames onto the centred card, a small rebound, and the card steps aside. The five items land ten frames apart while the list drifts slowly upward and comes to rest; the heading arrives once the list is half built; "Supporting evidence" is the highlighted row. | Whip pan, frames 1018–1049, halfway across on beat 70 |
| 7 | 1023–1113 | 70–76 | Title card: FACELESS VIDEO KIT and its line, arriving on the whip's glide. Still for 64 frames. | Hard cut on beat 76, a strong hit |
| 8 | 1113–1278 | 76–87 | Four panels working at once: STARTING IMAGES types on; PROMPTS FOR 8-SECOND VERTICAL CLIPS punches in on the 8; SHORT, TAGLISH, VOICEOVERS drop in; FOR GOOGLE FLOW slides in word by word. Read down the right column or across the bottom row, it stays true: everything the kit prepares is for Flow. No two panels start on the same frame. After 62 frames all four rest as one poster. | The poster splits down its middle seam: a hairline from 1262, the gap from 1270, the doors from beat 87; open by frame 1302 |
| 9 | 1278–1593 | 87–108 | Behind the doors: a rail of the five real step tabs with "You review each stage." The rail flows from beat 94 and stops dead on beat 97 (frame 1428): shutter flash, corner brackets, PAUSED. The tab lifts, the others dim, its real panel opens under it. A marker loops "product, claims and audio" and ticks each word, the three ticks rising in pitch. The other tabs dim to texture. Frozen 90 frames. On beat 103 the rail moves one tab on, as the music falls away, and settles on 05 POST with its headline, the other tab dimmed, still for about 40 frames in the quiet. | Spin zoom, frames 1583–1593 |
| 10 | 1593–1833 | 108–124 | The end card turns out of the spin on beat 108, the track's biggest hit. START WITH THE FREE BUNDLE. holds until frame 1670. It breaks into grain and re-forms as AIZERO.PAGES.DEV on beat 116 (frame 1713), another strong hit. The note fades in by frame 1745 and holds to the end. | Music fades over the last 45 frames |

Total 1833 frames, 61.1 seconds.

Energy follows the track: full from the title, a quieter stretch under the freeze, one
bar of near silence as the rail settles on POST, then the biggest hit on the end card.

### Format notes

9:16 is composed first. TikTok covers roughly the top 150 px, the bottom 420 px and a
column on the right, so key content stays inside y 200–1340 and moves are centred on
y 770, not on the middle of the frame. The lower part of the frame is stage only.

| Shot | 9:16 | 16:9 |
|---|---|---|
| Page shots (3, 5b, 9) | The site's phone layout, captured at 430 px wide and shown at about 2.4x, so the page's own body text lands near 38 px. (The stills used a 540 px capture at 2x.) | The site's desktop layout, captured at 1920 px wide. Its body text is 15–16 px, so a line that must be read needs a view of at least 2.1x |
| 1 | Title at about 178 px, two lines, alone on the stage | About 258 px |
| 2 | AFFI ZERO at about 236 px on one line | About 300 px |
| 3 | The whole section as the slab; it lands with the three steps filling the width | The slab is the desktop section; it lands on the steps column alone |
| 4 | The window grows from the full-width row | The window grows from the step-2 row in the steps column |
| 5a | Two lines, ANGLE over ZERO, about 274 and 340 px, 960 px wide | Two lines, about 358 and 446 px, 1260 px wide |
| 5b | Centre card large, the other two peeking at the sides, as on the phone site | Centre card large with both neighbours readable |
| 6 | The card steps up and the list builds under it | The card steps left and the list builds beside it |
| 8 | Two by two inside the safe area, each panel 540 by 570 | Two by two, each 960 by 540 |
| 9 | Tabs at about 3.6x, two to three in view at a time | Tabs at about 2.6x, three in view. The open panel is shown at 2.1x or more so the marked sentence is at least 32 px |

## 10. Audio

- **Music.** "Epical Drums 02" by Grigoriy Nuzhny, from Mixkit (track 677), under the
  Mixkit Stock Music Free License: free for commercial use including social media posts
  and online ads; not for broadcast, discs or games; not to be remixed into a music-only
  track or registered with a rights service. Measured: 120.00 BPM, beat grid steady to
  9 ms; its real hits sit 26 ms ahead of the fitted grid, which the edit accounts for.
  The film starts 1.1 s before the track's beat 4 (source time 4.915 s) and the music is
  silent until that beat, so the cold open runs on effects alone. The track's own
  near-silent bar (beats 104 to 107) and its biggest hit (beat 108) are used as they
  are. Fade out over the last 45 frames. Lowered about 4 dB while the frame is frozen and
  lifted about 3 dB for the end card, so the finale is the loudest stretch.
- **Effects.** The owner, after the first cut: "I do not want those generic sfx ... use a
  sfx depending on the action that happened on that specific time." So there are no
  trailer hits, booms or generic whooshes; the music carries the beat, and every effect
  is the sound of what is on screen at that moment: a shutter on the camera card, a mouse
  click on the tabs, a light switch as the title lights up, typewriter keys as AFFI and
  ZERO land, wind and a descending jet for the rise and the dive, paper landing on the
  page, a selector knob for each language, card flicks for the carousel, a lens motor for
  the crash zoom, a tape-deck switch, typing, microphone thumps and a shutter in the
  Video Kit panels, a latch and a sliding door for the doors, a film projector running
  until the freeze's shutter, a marker and pen strokes, a reel fast-forwarding to POST,
  a swirl for the spin, and sand blown out and drawn back into the URL with a lock click.
  41 files from Mixkit under its Sound Effects Free License (the library asks for
  Freesound, which refused every request from this environment); the full list with
  each cue's frame is in `public/audio/ATTRIBUTION.md`.
- **Not heard.** This environment cannot play audio. The track and the effects were
  chosen by title, tags and measurement (tempo, steadiness, loudness shape, where the
  hits are). The owner should listen before publishing.
- **Not in git.** Mixkit's licences do not allow passing the files on with source files.
  `scripts/fetch-audio.cjs` downloads them; `public/audio/ATTRIBUTION.md` lists them.
- **Mix.** One table pins each effect to its frame. Master to −14 LUFS with true peak at
  or below −1 dBTP. Also render an effects-only version from the same timeline.

## 11. Capture rules

- Source: https://aizero.pages.dev/, the owner's public marketing page. No form input,
  no personal data. The footer email is not captured.
- Hidden before any capture: `.hero-price`, `.hero-actions a.az-button--primary`,
  `a[href="#pricing"]`, `#pricing`, and the top nav. `/checkout/` is never opened.
- Two capture sets: phone layout (430 px viewport) and desktop layout (1920 px), at a
  pixel ratio high enough for each shot's closest view. Each of the five workflow tabs
  and each of the five panels is captured on its own, using the page's own tabs to
  switch state. Each of the three angle cards is captured as the centred card.
- `scripts/capture.cjs` is the film's capture script and writes `src/layout.json`.
  `design/styleframes/capture.cjs` is the older pre-check capture used only for the
  stills.

## 12. Deliverables

| File | Content |
|---|---|
| `out/aizero-trailer-9x16.mp4` | 1080×1920, music and effects, mastered; H.264 High 4.1 with a keyframe every 2 s and the bitrate capped, AAC 192 kb/s, so phones play it |
| `out/aizero-trailer-9x16-nomusic.mp4` | Effects only |
| `out/aizero-trailer-9x16-preview-720p.mp4` | A light copy (720×1280, about 7.5 MB) for watching on a phone |
| `out/aizero-trailer-16x9.mp4` and its effects-only twin | After the owner has seen the 9:16 film |
| `projects/aizero-trailer/` | The Remotion project, this brief, the capture and fetch scripts, audio licence records |

`out/` is not committed. The films are sent to the owner in the session.

## 13. Acceptance

The film is done when all of these hold, checked on rendered frames and by an
independent reviewer with a clean context (`references/final-review.md`):

1. No frame shows a price, "packages", the packages section, checkout or payment text.
2. No watermark, logo stamp or brand-name title, and no corner label other than the
   pause signal in shot 9. "AIZERO" appears only in the end-card URL.
3. Every line the film adds is in the copy deck in section 6. Text inside real captures
   and the device text listed there are the only other text on screen.
4. Every line marked "Timed" meets the reading rule in section 4.
5. In 9:16, no key content falls outside y 200–1340.
6. Captions and title-card lines are at least 56 px in both formats; other text meant to
   be read is at least 32 px, measured on the rendered frame. Page text that falls below
   32 px in a wide view is dimmed so it reads as texture, never left half-readable.
7. The end card rests at least 45 frames after the note is in.
8. No more than three uses of a whole-frame impact. No zoom or transition adds a flash
   or a shake, and no cut carries two transitions.
9. Every cut except the one into shot 8 is carried by a move from section 8, and no
   kind of zoom appears twice.
10. Every cut in section 9 is within 2 frames of a beat, measured on the rendered audio.
11. Every audio file has a licence record. Loudness is −14 LUFS within 1 LU.
12. The film renders without errors, and `npx tsc --noEmit` passes in the project.

## 14. Calls Claude made (owner to check)

- **One line was taken out of shot 1 during the build:** "Build a video plan around
  your chosen creator and product." With it, the opening needed 87 characters read in
  3.6 seconds, and the step titles (shot 3) and the language card (shot 4) were about
  as tight. Nothing else could give: the music fixes the length of this part. Without
  the line the opening is 4.1 seconds instead of 5.6, and the time saved went to shots
  3 and 4, where the same point is made in detail. Putting the line back needs about
  two more seconds of film and a re-cut of the music.
- **Copy corrected after the independent review, against the live site:**
  - Four panels: the kit makes *prompts* for 8-second vertical clips; the clips themselves
    are made in Google Flow. The approved panels read "8-SECOND VERTICAL CLIPS" and
    "PROMPTS FOR GOOGLE FLOW" as two separate things the kit gives you, which overstates
    it. They now read PROMPTS FOR 8-SECOND VERTICAL CLIPS and FOR GOOGLE FLOW (the site
    says "in Google Flow"; "for" keeps the bottom row true when it is read across).
  - List heading: EACH DIRECTION INCLUDES (the FAQ asks "What does each direction
    include?"); "GIVES YOU" was not the site's wording. "+ A comparison" is left out: the
    site lists it as extra ("You also get a comparison"), and under this heading it read
    as part of each direction. Saying it correctly ("You also get a comparison to help you
    choose your first test") needs about 1.5 seconds the list does not have.
  - Shot 9: "5 steps, product to post." is not on the site (it says "Five steps" and "from
    product research to posting"). The rail now opens with the site's own "You review each
    stage.", and the frozen frame has no caption: with the tab, the headline and the marked
    phrase, a caption made the freeze too long to read in the time the music gives it.
  - "Short Taglish voiceovers" drops the site's "English-first" for length. It is not
    wrong, only shorter.
- **Affi Zero is a paid workflow on the site.** The film shows no price (owner's
  instruction) and never calls Affi Zero free; its "FREE" labels sit on Angle Zero and the
  Video Kit, and the end card says "START WITH THE FREE BUNDLE." A viewer could still
  assume all three tools are free. Owner to decide whether that needs a line.
- "No watermark" is read as: no logo stamp, no corner labels and no brand-name title
  shots.
- "Different kinds of zoom" is read as: no kind of zoom twice, eight kinds in all. The
  motion test used the push-through twice; the second one is now a pull-back.
- The music was chosen without hearing it (section 10).
- The 9:16 film first; 16:9 after the owner has seen it, so a change is made once.
- The film ends on the free bundle and the URL, since pricing is out.
- The site's Taglish lines stay as written.
- No voiceover, no letterbox bars.
- Phone-layout captures for 9:16, desktop-layout captures for 16:9.
- The four resource-topic cards and the FAQ limits are left out.
- The word PAUSED shows for about three seconds in shot 9.
- Departures from the cards, kept on purpose (found by the independent review):
  - Crash zoom (shot 6): the card asks for a 45-frame hold on the close-up. Here the
    close-up is a hand-off into the list, and the card was read while it was centred just
    before; the card starts to step aside 4 frames after the landing, during the rebound.
  - The two whole-frame impacts land on beats 51 and 97, not on bar downbeats: the
    letter burst has to leave Problem-first 30 frames to be read before the cards step,
    and the freeze is placed by the rail's reading time.
  - Shot 8 types one character a frame (the card's demo types half as fast), so the four
    panels are complete early enough to be read.
  - The cards step sideways in shot 5b and the rail flows sideways in shot 9. The rail's
    flow leads the freeze; the step is a 10-frame link, not a lead technique.
  - No finale that gathers the features: the film ends on the free bundle and the URL, and
    the end card carries the film's loudest hits.
  - Each version is mastered to −14 LUFS on its own, so the effects in the effects-only
    version are about 2.5 dB louder than in the version with music; their timing is
    identical, and so is the picture.

## 15. Left to the builder

- Easing values and per-shot camera numbers, starting from each card's demo.
- How the three cold-open images are framed, as long as the three look clearly different.
- Which Mixkit effect goes on which move, within section 10.
- The workbench manifest (`references/workbench.md`), for whichever format the workbench
  can open.

## 16. Risks

- Most of these cards were tuned on placeholder material (their own notes say so). One
  or two may need to be swapped after the first real stills. A swap must still respect
  sections 3 and 4.
- Many moves in one minute can read as a transitions showcase. The guard is section 4:
  one transition per cut, stillness while a line is read, and each move tied to what it
  leads into (the row that grows is the row about language; the crash zoom goes into
  the card whose contents the list spells out; the doors split along the seam the four
  panels already have).
- Music and effects chosen without listening may suit the picture on paper and still
  feel wrong. The effects-only version exists so the track can be swapped.
- `text-as-mask` needs dark, colourful content inside the letters and a zoom origin
  inside a solid stroke. The stills show it works with the angle cards; the burst still
  has to be proven in motion.
- Shot 9 adapts its card: the rail is five tabs, and the panel opens at the freeze.
  The card's pause signal, instant stop and marker loop are kept as written.
- Shot 8's fourth panel replaces the demo's click chain with words sliding in, because
  the film has no real screen to click. Its stagger table has to be re-planned.
- `barn-door-split` is written for an old page giving way to a new one with the same
  layout. Here it joins two chapters with different layouts, split along the four-panel
  seam. If it reads as a slide change, use a different move from section 8's reserve.
- The dive shot runs the renderer out of memory at four parallel tabs on a 16 GB
  machine. Render with two.
