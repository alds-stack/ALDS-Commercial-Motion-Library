# AIZERO trailer — design brief

Status: **design, awaiting the owner's approval. Nothing is animated yet.**
Written 2026-11-19. Look frames: `design/styleframes/out/` (five key frames per format).

## 1. What this is

A second promo film for the owner's site, aizero.pages.dev, cut like a movie trailer.
About 54 seconds, 30 fps, in two formats: 9:16 for TikTok and Reels (the main one) and
16:9 for Facebook. It is rendered with Remotion from real captures of the site plus type,
using shot cards from this library.

The first film (`projects/aizero-promo` on branch `claude/relaxed-bohr-p36sn0`) used the
Ink Press template: 36 seconds, paper title cards, card dealing, a pricing shot and a
brand-name open and close. This one must look and move differently.

## 2. Intent

The owner asked for "another edit" with "a different design", leaning cinematic, that
"gives detailed features of the product", and with no pricing page. From three directions
offered, the owner picked **Trailer**. The owner also said: no watermark.

The film has to do two things at once: feel like a trailer (fast open, big title cards,
hits on cuts) and still leave a viewer able to say what each tool does.

## 3. Goals, non-goals, anti-goals

**Goals**

- Cover every item in the feature list in section 6, in the site's own words.
- A 9:16 cut composed for a phone first, and a 16:9 cut from the same timeline.
- A look that comes from the site: its black, its teal, its 64px grid, its three fonts.
- No shot card from the first film is reused.

**Non-goals**

- Voiceover. On-screen text, music and sound effects only.
- A 30-second cutdown, a square cut, or any other extra version.
- Showing the tools running. The site has no screenshots of Angle Zero, the Video Kit or
  Affi Zero in use, and the owner has none to supply.
- Posting the film anywhere.

**Anti-goals (the film has failed if any of these is true)**

- A peso amount, the word "packages", the packages section, the checkout page or the
  payment FAQ appears in any frame.
- A watermark, a logo stamp, a persistent corner label, or a shot whose subject is the
  brand name. "AIZERO" may appear only inside the URL on the end card.
- Any sentence that is not traceable to the site, or that implies views, sales or
  platform acceptance. The site itself says those are not guaranteed.
- An invented sample output (a made-up angle, prompt, image or clip) presented as what
  the tools produce.
- It reads as a second Ink Press film.

## 4. Constraints

From the owner:

1. No pricing anywhere (see the anti-goal for the full list).
2. No watermark and no brand-name title shot.
3. Direction: Trailer.
4. Formats: 9:16 (TikTok/Reels) and 16:9 (Facebook).
5. No extra assets. Work with what the site has.

From this library (`SKILL.md`, `references/aesthetic-rules.md`):

- Shots that show the real page use real captures, never a hand-built copy (Q1).
- One motion technique leads once in the film (P4).
- Anything meant to be remembered rests at least 1 second before the cut (R1).
- At most three whole-frame impacts in the film (R4). Planned: the opening title, the
  letter burst in shot 5a, the end card.
- No handheld shake (Q3). Captions are sized to be read on a phone (Q11).
- Deterministic render: no `Date.now()`, no `Math.random()`.
- A shot card is implemented from its exact demo source, not from its name. Parameters a
  card marks as critical are not weakened.

## 5. Approaches considered

| Direction | What it is | Trade-off |
|---|---|---|
| Dark Stage | Site's black as an unlit stage, teal as the only light, slow camera | Best for reading detail; needs about 60 s; quiet ending |
| **Trailer (picked by the owner)** | Three-cut cold open, big title cards, hits on cuts | Strong first two seconds; less reading time per feature |
| Blueprint | The site's grid as a drafting board, sections draw in as wireframes | Clear on how pieces fit; reads as a tech explainer |

Claude recommended Dark Stage because the owner asked for detailed features. The owner
chose Trailer. The reading-time cost is handled this way: every feature shot rests at
least one second after it lands, chapter names are full-screen cards, and the two
densest items (what each direction includes, what the Video Kit prepares) get steady,
one-thing-at-a-time shots.

## 6. Product facts and copy deck

The site was read on 2026-11-19. This table is the only source of on-screen text.
Site lines in Taglish stay in Taglish.

| Shot | On-screen text | Where it comes from on the site |
|---|---|---|
| 1 | PLAN YOUR NEXT / PRODUCT VIDEO. | Hero heading |
| 1 | Build a video plan around your chosen creator and product. | Hero summary |
| 2 | AFFI ZERO · The plan, starting images and prompts for Google Flow. | Affi Zero section, first paragraph |
| 3 | 1. Save your creator profile · 2. Choose your scenes · 3. Prepare frames and prompts, each with its line | Affi Zero section (real capture) |
| 4 | ENGLISH. TAGALOG. TAGLISH. · Ikaw ang pipili ng scenes at language. | Affi Zero step 2; hero summary |
| 5a | FREE CLAUDE SKILL · ANGLE ZERO · Three filmable directions for one product. | FAQ "What is Angle Zero?" |
| 5b | 01 Problem-first · 02 Proof-first · 03 Question-first, each with its line | Angle carousel (real captures) |
| 6 | Each direction gives you: a premise, a hook, a buyer concern, a video structure, supporting evidence. And a comparison. | FAQ "What does each direction include?" |
| 7 | FACELESS VIDEO KIT · Free. Hands-only product videos. | FAQ "What is the Faceless Video Kit?" |
| 8 | STARTING IMAGES · SHORT TAGLISH VOICEOVERS (English-first) · 8-SECOND VERTICAL CLIPS · the real "Faceless Video Kit, Prepare for Google Flow" row opening | Same FAQ answer; free-tools section (real capture) |
| 9 | 5 steps, product to post. · Work on one product at a time. | Start-here card ("Five steps", "from product research to posting"); workflow section |
| 10 | 01 PRODUCT · 02 PLAN · 03 GENERATE · 04 VERIFY with their headlines: CHECK YOUR PRODUCT. / CHOOSE ONE ANGLE. / PREPARE AND GENERATE. / REVIEW THE CLIPS. | Workflow tabs and panels (real captures) |
| 11 | "Check the product, claims and audio against your references." with the three words marked · YOU REVIEW EACH STAGE. · then 05 POST: EDIT AND POST. | Workflow step 4 and 5 panels; Affi Zero paragraph |
| 12 | START WITH / THE FREE BUNDLE. over a tunnel of feature words (list below) | Hero link text |
| 13 | AIZERO.PAGES.DEV · Angle Zero and the Faceless Video Kit in one free download. · Your own AI tools and generation credits are needed. | URL; free-bundle section; hero note |

Tunnel words for shot 12, all taken from lines above: CREATOR PROFILE, SCENES, ENGLISH,
TAGALOG, TAGLISH, STARTING IMAGES, PROMPTS, FLOW, PROBLEM-FIRST, PROOF-FIRST,
QUESTION-FIRST, PREMISE, HOOK, EVIDENCE, STRUCTURE, HANDS-ONLY, 8 SECONDS, VOICEOVERS,
PRODUCT, PLAN, GENERATE, VERIFY, POST.

Left out on purpose: prices and coaching (owner's instruction), the four "resource
topics" cards (they repeat the workflow), the FAQ limits (clips per plan, retries) and
licence terms.

Tool names (Claude, ChatGPT, Google Flow) appear as text, never as logos.

## 7. Visual direction

Tokens are the site's own, read from its CSS.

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
  thin horizontal light streak. Film grain and a vignette go over every frame.
- Real page sections are shown as lit plates floating on the dark stage, tilted a few
  degrees, or full width where the section's own background is already the dark grid.
- No letterbox bars. They would shrink the type on a phone.
- No corner labels. Chapter names are full-screen title cards.
- Motion voice: fast in, hard stop, no bounce. Cuts are hard cuts on the beat. The one
  exception is the settle inside a shot card whose own recipe calls for it.

## 8. Shot cards

Sample clips: `gallery/media/<style>.mp4` (run `gallery/fetch-media.sh`) or the online
Gallery. Read each card file in full and its demo source before implementing.

| Shot | Card · style | Card file | Demo source |
|---|---|---|---|
| 1 | `trailer-grammar-moves` · `trailer-bumper` | `references/shots/rhythm/trailer-grammar-moves.md` | `demos/rhythm/trailer-grammar-moves/TrailerBumper.tsx` |
| 3 | `rhythm-interrupt-moves` · `jump-cut-punch-in` | `references/shots/rhythm/rhythm-interrupt-moves.md` | `demos/rhythm/rhythm-interrupt-moves/JumpCutPunchIn.tsx` |
| 5a | `text-as-mask` | `references/shots/opening/text-as-mask.md` | `demos/opening/text-as-mask/TextAsMask.tsx` |
| 6 | `pill-slot-cycle` | `references/shots/typography/pill-slot-cycle.md` | `demos/typography/pill-slot-cycle/PillSlotCycle.tsx` |
| 8 | `quad-split-parallel-scenes` | `references/shots/rhythm/quad-split-parallel-scenes.md` | `demos/rhythm/quad-split-parallel-scenes/QuadSplitParallelScenes.tsx` |
| 9 | `countdown-arc-scatter` | `references/shots/typography/countdown-arc-scatter.md` | `demos/typography/countdown-arc-scatter/CountdownArcScatter.tsx` |
| 10 | `timeline-travel` | `references/shots/data/timeline-travel.md` | `demos/data/timeline-travel/TimelineTravel.tsx` |
| 11 | `speed-ramp-freeze` · `freeze-annotate` | `references/shots/rhythm/speed-ramp-freeze.md` | `demos/rhythm/speed-ramp-freeze/FreezeAnnotateReal.tsx` |
| 12 | `flying-words` | `references/shots/typography/flying-words.md` | `demos/typography/flying-words/FlyingWords.tsx` |
| 13 | `grain-dissolve` | `references/shots/outro/grain-dissolve.md` | `demos/outro/grain-dissolve/GrainDissolve.tsx` |

New work with no card behind it, kept deliberately simple:

- **Title card** (shots 2, 4, 7): hard cut in on a hit, a slow 3–4% push while it holds,
  hard cut out. Shot 4 brings its three words in on three beats.
- **Carousel step** (shot 5b): the three real angle cards slide one place, twice, the
  way the site's own carousel moves.

Cards used in the first film and therefore not used here: `brand-ink-open`,
`spotlight-hero-card`, `paper-title-card`, `deck-deal-flyin`, `type-and-filter`,
`row-embed`, `list-stack-press`, `document-typewriter-reveal`,
`outro-group-photo-launch`, `shot-transitions · flash-cut`.

## 9. Storyboard

Frames are provisional. Once the music is chosen, every cut snaps to the nearest beat
and this table is updated.

| # | Frames | Sec | What happens | Sound |
|---|---|---|---|---|
| 1 | 0–140 | 4.7 | Three 9-frame cuts (the Proof-first angle card close up; the row of workflow tabs; the step "Save your creator profile"), each with a slight push. Six frames of pure black, silent. Then the title, held 77 frames. | A dry hit on each cut; silence; music enters on the title with the film's first big hit |
| 2 | 140–185 | 1.5 | Title card: AFFI ZERO and its line | Hit |
| 3 | 185–335 | 5.0 | The Affi Zero section as a lit plate. Three hard jumps closer, ending on the three steps filling the frame, held long enough to read all three. | A tick on each jump |
| 4 | 335–410 | 2.5 | Title card: ENGLISH. TAGALOG. TAGLISH. on three beats, then the Taglish line under them | Three hits, rising |
| 5a | 410–575 | 5.5 | Light stage. Giant ANGLE ZERO letters with the three angle cards drifting inside them. The letters take a breath, burst open, and the cards take over the frame on a dark stage. | Riser into the burst; second big hit |
| 5b | 575–650 | 2.5 | The cards step twice, so Problem-first, Proof-first and Question-first each take the centre | A soft slide on each step |
| 6 | 650–816 | 5.5 | "Each direction gives you" stays still; the last slot rolls through the five parts at 18 frames each, then "and a comparison." lands and holds 45 frames | A light tick per roll |
| 7 | 816–856 | 1.3 | Title card: FACELESS VIDEO KIT and its line | Hit |
| 8 | 856–986 | 4.3 | Hard cut to four panels working at once: STARTING IMAGES types on; 8-SECOND VERTICAL CLIPS punches in on the 8; SHORT, TAGLISH, VOICEOVERS drop in; a cursor opens the real Video Kit row. Then all four rest as one poster. | Keyboard, a short whoosh, three drops, one click, staggered |
| 9 | 986–1086 | 3.3 | Light stage. A dial of numbers sweeps and stops on 5, which slides into place as the first character of "5 steps, product to post." | A mechanical stop, then a soft landing |
| 10 | 1086–1236 | 5.0 | The camera runs along the real row of step tabs. Each step's headline pops up as it passes. It brakes hard at 04 VERIFY. | Whoosh; a tap per step; a hit on the brake |
| 11 | 1236–1414 | 5.9 | The frame freezes on "Review the clips." A marker loops "product, claims and audio" and ticks each word. YOU REVIEW EACH STAGE. Then motion resumes and settles on 05 POST. | Music ducks; marker scribble; music returns |
| 12 | 1414–1504 | 3.0 | Feature words fly past the camera from deep in the frame, with START WITH THE FREE BUNDLE. steady in front | Riser |
| 13 | 1504–1609 | 3.5 | The title breaks into grain and pulls together as AIZERO.PAGES.DEV. The two small lines fade in. Held at least 45 frames. | Third big hit, then a tail |

Total 1609 frames, 53.6 seconds.

Energy: high open, a steady middle (shots 3 to 6), a dense peak at shot 8, speed in shot
10, a deliberate quiet in shot 11, then the finish.

### Format notes

9:16 is composed first. TikTok covers roughly the top 150 px, the bottom 420 px and a
column on the right, so key content stays inside y 200–1340 and captions end by y 1450.
The lower part of the frame is stage only.

| Shot | 9:16 | 16:9 |
|---|---|---|
| Page shots (3, 5b, 8, 10, 11) | The site's phone layout, captured at 430 px wide and shown at about 2.5x, so the page's own body text lands near 40 px. (The stills used a 540 px capture at 2x; the film's page text is a little larger than in the stills.) | The site's desktop layout, captured at 1920 px wide. Its body text is 15–16 px, so a line that must be read needs a view of at least 2.1x |
| 1 | Title at about 178 px, two lines | About 258 px |
| 3 | Three jumps pinned on the middle of the steps list: about 0.97x, 1.55x and 2.5x of the capture. The last view is the three steps filling the width, every line readable, held at least 60 frames | Three jumps, 1.0x, 1.6x, 2.6x, pinned on the middle of the steps column. The last view is the steps column alone, all three steps readable, held at least 60 frames |
| 5a | Two lines, ANGLE over ZERO, about 274 and 340 px, 960 px wide | Two lines, about 358 and 446 px, 1260 px wide |
| 5b | Centre card large, the other two peeking at the sides, as on the phone site | Centre card large with both neighbours readable |
| 6 | Stem on one line, the rolling slot on the next | One line |
| 8 | Two by two, each panel 540 by 960 | Two by two, each 960 by 540 |
| 10 | The phone tab row already scrolls sideways; the camera follows it | Along the five desktop tabs, pushing in on the Verify panel at the brake |
| 11 | The marked sentence is at least 32 px tall as text when the frame freezes | Same: the freeze view is close enough (at least 2.1x) for the marked sentence to be 32 px or more |

## 10. Audio

- **Music.** A trailer-style percussion track, new to this project. The five tracks in
  `assets/audio/bgm/` are house or hip-hop, and two were used in the first film. Pick
  from a source with a clear commercial licence, record the licence in
  `public/audio/ATTRIBUTION.md`, measure its beat grid (`references/music-beat-sync.md`)
  and choose by fit: a strong hit for the title, for the letter burst and for the end
  card. The cold open runs on effects only; the music starts on the title.
- **Effects.** Sourced per `references/sfx-sourcing.md` with
  `assets/scripts/sfx-source.py`, CC0 by default, with the manifest and credits it
  writes. Film vocabulary only: hits, whooshes, risers, ticks, and real-object sounds
  for the click, the keyboard and the marker. No game-style sounds.
- **Mix.** Each effect is pinned to its frame in one table. Master to −14 LUFS with true
  peak at or below −1 dBTP. Also render an effects-only version from the same timeline.

## 11. Capture rules

- Source: https://aizero.pages.dev/, the owner's public marketing page. No form input,
  no personal data. The footer email is not captured.
- Hidden before any capture: `.hero-price`, `.hero-actions a.az-button--primary`,
  `a[href="#pricing"]`, `#pricing`, and the top nav. `/checkout/` is never opened.
- Two capture sets: phone layout (540 px viewport) and desktop layout (1920 px), at a
  pixel ratio high enough for each shot's closest view. The workflow panels are captured
  in each of their five tab states by using the page's own tabs.
- `design/styleframes/capture.cjs` is the pre-check capture used for the stills. The
  final set is captured again once this brief is approved, with a layout file of element
  positions.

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
2. No watermark, logo stamp, corner label or brand-name title. "AIZERO" appears only in
   the end-card URL.
3. Every line on screen is in the copy deck in section 6.
4. Every item in section 6 is on screen long enough to read.
5. In 9:16, no key content falls outside y 200–1340.
6. Captions are at least 56 px in both formats; other text meant to be read is at least
   32 px, measured on the rendered frame. Page text that falls below 32 px in a wide view
   is dimmed so it reads as texture, never left half-readable.
7. The end card rests at least 45 frames. Shot 3 rests at least 60 frames on its last
   view. Shots 5b, 6, 8 and 11 each rest at least 30 frames after their last move.
8. No more than three whole-frame impacts.
9. Cuts land within 2 frames of a beat, measured on the rendered audio.
10. Every audio file has a licence record. Loudness is −14 LUFS within 1 LU.
11. Both formats render without errors, and `npx tsc --noEmit` passes in the project.

## 14. Calls Claude made (owner to check)

- "No watermark" is read as: no logo stamp, no corner labels and no brand-name title
  shots. The first plan's opening and closing brand-name shots are gone.
- Length about 54 seconds rather than a shorter trailer, to fit the feature list.
- The film ends on the free bundle and the URL, since pricing is out.
- The site's Taglish lines stay as written.
- No voiceover, no letterbox bars.
- Phone-layout captures for 9:16, desktop-layout captures for 16:9.
- The four resource-topic cards and the FAQ limits are left out.

## 15. Left to the builder

- The music track, within section 10.
- Exact frame numbers after beat-sync, easing values, and per-shot camera numbers,
  starting from each card's demo.
- How the three cold-open images are framed, as long as the three look clearly different.
- Whether `@remotion/motion-blur` is needed for shot 10.
- The workbench manifest (`references/workbench.md`), for whichever format the workbench
  can open.

## 16. Risks

- Most of these cards were tuned on placeholder material (their own notes say so). One
  or two may need to be swapped after the first real stills. A swap must still respect
  sections 3 and 4.
- `text-as-mask` needs dark, colourful content inside the letters and a zoom origin
  inside a solid stroke. The stills show it works with the angle cards; the burst still
  has to be proven in motion.
- Trailer pacing against detail. If a first render shows a feature cannot be read, the
  fix is a longer rest on that shot, not smaller text.
- Effect sourcing was blocked in the session that made the first film. If it is blocked
  again, say so and stop for the owner rather than use audio without a licence record.
