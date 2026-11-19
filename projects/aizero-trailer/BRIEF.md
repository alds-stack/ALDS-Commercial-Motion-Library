# AIZERO trailer — design brief

Status: **design, awaiting the owner's approval.** A motion test of shots 1 to 4 exists
(`npm run test:motion`); the rest of the film is not built.
Written 2026-11-19, revised the same day after the owner asked for better zooms and
transitions. Look frames: `design/styleframes/out/` (five key frames per format).

## 1. What this is

A second promo film for the owner's site, aizero.pages.dev, cut like a movie trailer.
About 61 seconds, 30 fps, in two formats: 9:16 for TikTok and Reels (the main one) and
16:9 for Facebook. It is rendered with Remotion from real captures of the site plus type,
using shot cards from this library.

The first film (`projects/aizero-promo` on branch `claude/relaxed-bohr-p36sn0`) used the
Ink Press template: 36 seconds, paper title cards, card dealing, a pricing shot and a
brand-name open and close. This one must look and move differently.

## 2. Intent

The owner asked for "another edit" with "a different design", leaning cinematic, that
"gives detailed features of the product", and with no pricing page. From three directions
offered, the owner picked **Trailer**. The owner also said: no watermark. After seeing
the first storyboard and stills the owner said: "we can still make better than this with
better zooms and transitions", and accepted a length of about a minute.

The film has to do three things at once: feel like a trailer, keep the camera moving
through every cut, and still leave a viewer able to say what each tool does.

## 3. Goals, non-goals, anti-goals

**Goals**

- Cover every item in the copy deck in section 6, in the site's own words.
- Every cut is carried by a zoom or a designed transition. One bare hard cut is allowed,
  into the four-panel shot, where the hard cut is the device.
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
3. Direction: Trailer, with strong zooms and transitions.
4. Formats: 9:16 (TikTok/Reels) and 16:9 (Facebook).
5. No extra assets. Work with what the site has.

From this library (`SKILL.md`, `references/aesthetic-rules.md`):

- Shots that show the real page use real captures, never a hand-built copy (Q1).
- One motion technique leads once in the film (P4). The push-through in section 8 is the
  film's standing way of leaving a title card, not a lead technique.
- Anything meant to be remembered rests at least 1 second before the cut (R1).
- At most three uses of a whole-frame impact: a flash, a shake or a frame-wide pulse
  (R4, counted per card use). Two are planned: the letter burst in shot 5a and the
  shutter flash in shot 9. Zooms and transitions are camera moves, not impacts; none of
  them adds a flash or a shake.
- One transition per cut, never stacked (shot-transitions card).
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
chose Trailer. The first Trailer storyboard used hard cuts and static title cards; the
owner asked for better zooms and transitions, so this version carries every cut with a
move. The cost in reading time is paid in length: about 61 seconds.

## 6. Product facts and copy deck

The site was read on 2026-11-19. This table is the only source of text the film adds.
Site lines in Taglish stay in Taglish. "Timed" means the reading rule applies.

| Shot | On-screen text | Timed | Where it comes from on the site |
|---|---|---|---|
| 1 | PLAN YOUR NEXT / PRODUCT VIDEO. | Yes | Hero heading |
| 1 | Build a video plan around your chosen creator and product. | Yes | Hero summary |
| 2 | AFFI ZERO · For creator-led videos. | Yes | Free-bundle section link, "See Affi Zero for creator-led videos" |
| 3 | The three step titles: Save your creator profile · Choose your scenes · Prepare frames and prompts | Yes | Affi Zero section (real capture) |
| 3 | The line under each step | No, but 32 px or more once landed | Same capture |
| 4 | Ikaw ang pipili ng scenes at language. · ENGLISH. TAGALOG. TAGLISH. | Yes | Hero summary; Affi Zero step 2 |
| 5a | FREE CLAUDE SKILL · ANGLE ZERO · Three filmable directions for one product. | Yes | FAQ "What is Angle Zero?" |
| 5b | Problem-first · Proof-first · Question-first | Yes | Angle carousel (real captures) |
| 5b | The line on each card | No, legible while its card is centred | Same captures |
| 6 | EACH DIRECTION GIVES YOU · A premise · A hook · A buyer concern · A video structure · Supporting evidence · + A comparison | Yes | FAQ "What does each direction include?" |
| 7 | FACELESS VIDEO KIT · Free. Hands-only videos. | Yes | FAQ "What is the Faceless Video Kit?" |
| 8 | STARTING IMAGES · SHORT TAGLISH VOICEOVERS · 8-SECOND VERTICAL CLIPS · PROMPTS FOR GOOGLE FLOW | Yes | Same FAQ answer |
| 9 | 5 steps, product to post. · the step tabs 01 PRODUCT to 05 POST · REVIEW THE CLIPS. · the phrase "product, claims and audio" · YOU REVIEW EACH STAGE. · EDIT AND POST. | Yes | Start-here card; workflow tabs and panels (real captures); Affi Zero paragraph |
| 10 | START WITH THE FREE BUNDLE. · AIZERO.PAGES.DEV · Your own AI tools and generation credits are needed. | Yes | Hero link text; URL; hero note |

Device text, allowed and not part of the message: the word PAUSED in shot 9.

Text inside real captures is allowed as it stands. Page text that is not in the table
and falls under 32 px is dimmed so it reads as texture.

Left out on purpose: prices and coaching (owner's instruction), the four "resource
topics" cards (they repeat the workflow), the FAQ limits (clips per plan, retries) and
licence terms.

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

Look rules, as shown in the stills:

- Title cards sit on the dark grid stage with a soft teal glow behind the type and one
  thin horizontal light streak.
- Film grain and a vignette go over every frame except the six black frames in shot 1,
  which are empty.
- Real page sections are shown as lit plates on the dark stage. The stage floor is the
  site's grid, in the same 3D space as the plate, so it moves with the camera.
- No letterbox bars. They would shrink the type on a phone.
- No corner labels. Chapter names are full-screen title cards. The one exception is the
  pause signal in shot 9 (corner brackets and a PAUSED chip), on screen only while the
  frame is frozen. It is part of that card and is not a brand mark.
- Motion voice: the camera keeps moving forward. Fast in, soft landing, no bounce, then
  true stillness while a line is read.

## 8. Shot cards, zooms and transitions

Sample clips: `gallery/media/<style>.mp4` (run `gallery/fetch-media.sh`) or the online
Gallery. Read each card file in full and its demo source before implementing.

| Where | Card · style | Card file | Demo source |
|---|---|---|---|
| Shot 1 | `trailer-grammar-moves` · `trailer-bumper` | `references/shots/rhythm/trailer-grammar-moves.md` | `demos/rhythm/trailer-grammar-moves/TrailerBumper.tsx` |
| Shot 2 | `lead-word-zoom-assemble` | `references/shots/typography/lead-word-zoom-assemble.md` | `demos/typography/lead-word-zoom-assemble/LeadWordZoomAssemble.tsx` |
| Shot 3 | `space-camera-moves` · `drone-dive-landing` | `references/shots/camera/space-camera-moves.md` | `demos/camera/space-camera-moves/DroneDiveLanding.tsx` |
| Cut 3 to 4 | `shot-transitions` · `mask-wipe` | `references/shots/transition/shot-transitions.md` | `demos/transition/shot-transitions/PortalWipeV2.tsx` |
| Cut 4 to 5a | `transition-hidden-cut` · `invisible-cut` | `references/shots/transition/transition-hidden-cut.md` | `demos/transition/transition-hidden-cut/InvisibleCut.tsx` |
| Shot 5a | `text-as-mask` | `references/shots/opening/text-as-mask.md` | `demos/opening/text-as-mask/TextAsMask.tsx` |
| Cut 5b to 6 | `shot-transitions` · `whip-pan` | `references/shots/transition/shot-transitions.md` | `demos/transition/shot-transitions/WhipBrakeReal.tsx` |
| Shot 6 | `list-reveal` | `references/shots/ui-entrance/list-reveal.md` | `demos/ui-entrance/list-reveal/ListReveal.tsx` |
| Shot 8 | `quad-split-parallel-scenes` | `references/shots/rhythm/quad-split-parallel-scenes.md` | `demos/rhythm/quad-split-parallel-scenes/QuadSplitParallelScenes.tsx` |
| Cut 8 to 9 | `page-turn-transitions` · `barn-door-split` | `references/shots/transition/page-turn-transitions.md` | `demos/transition/page-turn-transitions/BarnDoorSplit.tsx` |
| Shot 9 | `speed-ramp-freeze` · `freeze-annotate` | `references/shots/rhythm/speed-ramp-freeze.md` | `demos/rhythm/speed-ramp-freeze/FreezeAnnotateReal.tsx` |
| Shot 10 | `grain-dissolve` | `references/shots/outro/grain-dissolve.md` | `demos/outro/grain-dissolve/GrainDissolve.tsx` |

New work with no card of its own, kept deliberately simple:

- **Push-through** (cuts 1 to 2, 2 to 3, 6 to 7, 7 to 8 and 9 to 10): the outgoing frame
  pushes in 20% over its last 12 frames while it blurs and dims, and the next shot
  arrives from 22% larger and settles in 10 frames. It is the exit that
  `lead-word-zoom-assemble` already has, used as the film's standing way out of a title.
- **Title card** (shot 7): arrives by push-through, a slow 3–4% push while it holds,
  leaves by push-through. No flash and no shake.
- **Carousel step** (shot 5b): the three real angle cards slide one place, twice, the
  way the site's own carousel moves.

Considered and left out: `transition-travel · letterform-zoom` (its card forbids using
it in the same film as `text-as-mask`), `transition-hidden-cut · light-leak-burn` (a
second bright flash five seconds before the letter burst), `countdown-arc-scatter` and
`flying-words` (cut to pay for the transitions), `rhythm-interrupt-moves` (replaced by
the dive, a smoother zoom) and `timeline-travel` (it made the film stop twice).

Cards used in the first film and therefore not used here: `brand-ink-open`,
`spotlight-hero-card`, `paper-title-card`, `deck-deal-flyin`, `type-and-filter`,
`row-embed`, `list-stack-press`, `document-typewriter-reveal`,
`outro-group-photo-launch`, `shot-transitions · flash-cut`.

## 9. Storyboard

Frames are provisional. Once the music is chosen, every cut snaps to the nearest beat
and this table is updated, keeping each shot at least as long as it is here.

| # | Frames | Sec | What happens | How it leaves | Sound |
|---|---|---|---|---|---|
| 1 | 0–165 | 5.5 | Three 9-frame cuts (the Proof-first angle card close up; the row of workflow tabs; the first step very close), each with a slight push. Six frames of pure black, silent. The title fades up from frame 33, the line under it by frame 66, then both hold. | Push-through | A dry hit on each cut; silence; music enters on the title |
| 2 | 165–271 | 3.5 | AFFI fills the frame and keeps pushing, then shrinks to size as the line slides over and ZERO is pushed in. The line under it rises. Still for 48 frames. | Push-through | A low whoosh on the shrink; a hit as ZERO lands |
| 3 | 271–441 | 5.7 | The Affi Zero page lies far below as a tilted slab over the grid floor. The camera lifts, dives for 25 frames, cushions for 20 and lands square on the three steps. Then still. | Step 2's row lifts and grows into a window | Rising whoosh on the dive; a soft thud on landing |
| 4 | 441–589 | 4.9 | Inside the window: the Taglish line, then ENGLISH. TAGALOG. TAGLISH. on three beats. Two layers drift apart slightly and stop. | A dark shape sweeps across close to the lens; behind it the stage has turned light | Three hits, rising; a pass-by whoosh on the sweep |
| 5a | 589–791 | 6.7 | Light stage. Giant ANGLE ZERO letters with the three angle cards drifting inside them for 108 frames. The letters take a breath, burst open, and the cards take over the frame on a dark stage with Problem-first in the centre. | Continues into 5b | Riser into the burst; big hit |
| 5b | 791–871 | 2.7 | The cards step twice (10 frames to move, 30 to rest), so Proof-first and then Question-first take the centre. | Whip pan with a hard brake and a long glide in | A soft slide on each step; a whip whoosh |
| 6 | 871–1051 | 6.0 | The list arrives on the whip's glide. Its six items land ten frames apart while the whole list drifts slowly upward. The heading arrives once the list is half built. The last row, "+ A comparison", is the highlighted one. | Push-through | A light tap per item |
| 7 | 1051–1136 | 2.8 | Title card: FACELESS VIDEO KIT and its line. | Push-through, straight into a hard cut | Hit |
| 8 | 1136–1306 | 5.7 | Four panels working at once: STARTING IMAGES types on; 8-SECOND VERTICAL CLIPS punches in on the 8; SHORT, TAGLISH, VOICEOVERS drop in; PROMPTS FOR GOOGLE FLOW slides in word by word. No two panels move on the same frame. After 62 frames all four rest as one poster for 108. | The poster splits down its middle seam and the halves slide away | Keyboard, a short whoosh, three drops, soft slides, staggered; a heavy slide on the split |
| 9 | 1306–1619 | 10.4 | Behind the doors: a rail of the five real step tabs with "5 steps, product to post." Rest 82 frames. The rail flows for 45 frames and stops dead on 04 VERIFY: shutter flash, corner brackets, PAUSED. The tab lifts, the others dim, its real panel opens under it. A marker loops "product, claims and audio" and ticks each word; YOU REVIEW EACH STAGE. comes in. Frozen 104 frames. Then the marks fade, the rail moves one tab on in 22 frames and settles on 05 POST with its headline, held 36. | Push-through | Whoosh under the flow; shutter; music ducks; marker scribble; music returns on the release |
| 10 | 1619–1829 | 7.0 | START WITH THE FREE BUNDLE. arrives and holds 41 frames. It breaks into grain and pulls together as AIZERO.PAGES.DEV. The note fades in. Held to the end, at least 84 frames after the note. | End | Big hit as the URL forms, then a tail |

Total 1829 frames, 61.0 seconds.

Energy: a fast open, two big zooms early (the title and the dive), a steady stretch
(shots 5b and 6), a dense peak at shot 8, speed and a dead stop in shot 9, then the
finish.

### Format notes

9:16 is composed first. TikTok covers roughly the top 150 px, the bottom 420 px and a
column on the right, so key content stays inside y 200–1340 and moves are centred on
y 770, not on the middle of the frame. The lower part of the frame is stage only.

| Shot | 9:16 | 16:9 |
|---|---|---|
| Page shots (3, 5b, 9) | The site's phone layout, captured at 430 px wide and shown at about 2.4x, so the page's own body text lands near 38 px. (The stills used a 540 px capture at 2x.) | The site's desktop layout, captured at 1920 px wide. Its body text is 15–16 px, so a line that must be read needs a view of at least 2.1x |
| 1 | Title at about 178 px, two lines | About 258 px |
| 2 | AFFI ZERO at about 236 px on one line | About 300 px |
| 3 | The whole section as the slab; it lands with the three steps filling the width | The slab is the desktop section; it lands on the steps column alone |
| 4 | The window grows from the full-width row | The window grows from the step-2 row in the steps column |
| 5a | Two lines, ANGLE over ZERO, about 274 and 340 px, 960 px wide | Two lines, about 358 and 446 px, 1260 px wide |
| 5b | Centre card large, the other two peeking at the sides, as on the phone site | Centre card large with both neighbours readable |
| 6 | Heading above the list | Heading beside the list, as in the demo |
| 8 | Two by two inside the safe area, each panel 540 by 570 | Two by two, each 960 by 540 |
| 9 | Tabs at about 3.6x, two to three in view at a time | Tabs at about 2.6x, three in view. The open panel is shown at 2.1x or more so the marked sentence is at least 32 px |

## 10. Audio

- **Music.** A trailer-style percussion track, new to this project. The five tracks in
  `assets/audio/bgm/` are house or hip-hop, and two were used in the first film. Pick
  from a source with a clear commercial licence, record the licence in
  `public/audio/ATTRIBUTION.md`, measure its beat grid (`references/music-beat-sync.md`)
  and choose by fit: a strong hit for the title, for the letter burst and for the URL.
  The cold open runs on effects only; the music starts on the title.
- **Effects.** Film vocabulary only: hits, whooshes, risers, ticks, and real-object sounds
  for the shutter, the keyboard and the marker. No game-style sounds. Every zoom and
  transition gets its own sound, pinned to its fastest frame.
- **Mix.** Each effect is pinned to its frame in one table. Master to −14 LUFS with true
  peak at or below −1 dBTP. Also render an effects-only version from the same timeline.
- **Source in use.** On 2026-11-19 freesound.org answered every request from this cloud
  environment with HTTP 403, as it did when the first film was made. The effects are
  taken from Mixkit instead, under its Sound Effects Free License (commercial use and
  social posts allowed, no attribution). That licence does not allow passing the files
  on with source files, so they are fetched by `scripts/fetch-audio.cjs` and kept out
  of git; the list is in `public/audio/ATTRIBUTION.md`. They were chosen by title and
  measured envelope, not by ear, because this environment cannot play audio.

## 11. Capture rules

- Source: https://aizero.pages.dev/, the owner's public marketing page. No form input,
  no personal data. The footer email is not captured.
- Hidden before any capture: `.hero-price`, `.hero-actions a.az-button--primary`,
  `a[href="#pricing"]`, `#pricing`, and the top nav. `/checkout/` is never opened.
- Two capture sets: phone layout (430 px viewport) and desktop layout (1920 px), at a
  pixel ratio high enough for each shot's closest view. Each of the five workflow tabs
  and each of the five panels is captured on its own, using the page's own tabs to
  switch state. Each of the three angle cards is captured as the centred card.
- `scripts/capture.cjs` is the film's capture script (it has the pieces for shots 1 to
  4 so far) and writes `src/layout.json`. `design/styleframes/capture.cjs` is the older
  pre-check capture used only for the stills.

## 12. Deliverables

| File | Content |
|---|---|
| `out/aizero-trailer-9x16.mp4` | 1080×1920, music and effects, mastered |
| `out/aizero-trailer-16x9.mp4` | 1920×1080, music and effects, mastered |
| `out/aizero-trailer-9x16-nobgm.mp4`, `out/aizero-trailer-16x9-nobgm.mp4` | Effects only |
| `projects/aizero-trailer/` | The Remotion project, this brief, the capture script, audio licence records |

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
9. Every cut except the one into shot 8 is carried by a zoom or a transition from
   section 8.
10. Cuts land within 2 frames of a beat, measured on the rendered audio.
11. Every audio file has a licence record. Loudness is −14 LUFS within 1 LU.
12. Both formats render without errors, and `npx tsc --noEmit` passes in the project.

## 14. Calls Claude made (owner to check)

- "No watermark" is read as: no logo stamp, no corner labels and no brand-name title
  shots. The first plan's opening and closing brand-name shots are gone.
- Length about 61 seconds: every timed line can be read and every cut is carried by a
  move. The number dial and the flying-words recap were cut to keep it near a minute.
- The film ends on the free bundle and the URL, since pricing is out.
- The site's Taglish lines stay as written.
- No voiceover, no letterbox bars.
- Phone-layout captures for 9:16, desktop-layout captures for 16:9.
- The four resource-topic cards and the FAQ limits are left out.
- The word PAUSED shows for about three seconds in shot 9.
- The light-sweep transition shown in the reference reel is not used; the sweeping
  shape takes its place.

## 15. Left to the builder

- The music track, within section 10.
- Exact frame numbers after beat-sync, easing values, and per-shot camera numbers,
  starting from each card's demo.
- How the three cold-open images are framed, as long as the three look clearly different.
- The workbench manifest (`references/workbench.md`), for whichever format the workbench
  can open.

## 16. Risks

- Most of these cards were tuned on placeholder material (their own notes say so). One
  or two may need to be swapped after the first real stills. A swap must still respect
  sections 3 and 4.
- Many moves in one minute can read as a transitions showcase. The guard is section 4:
  one transition per cut, stillness while a line is read, and each move tied to what it
  leads into (the row that grows is the row about language; the doors split along the
  seam the four panels already have).
- `text-as-mask` needs dark, colourful content inside the letters and a zoom origin
  inside a solid stroke. The stills show it works with the angle cards; the burst still
  has to be proven in motion.
- Shot 9 adapts its card: the rail is five tabs, and the panel opens at the freeze.
  The card's pause signal, instant stop and marker loop are kept as written.
- Shot 8's fourth panel replaces the demo's click chain with words sliding in, because
  the film has no real screen to click. Its stagger table has to be re-planned.
- `barn-door-split` is written for an old page giving way to a new one with the same
  layout. Here it joins two chapters with different layouts, split along the four-panel
  seam. If it reads as a slide change, use a push-through instead.
- The effects were picked without listening to them (section 10). The owner should
  listen to the motion test before the same sounds are used across the film.
