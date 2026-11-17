# AIZERO promo — production brief

Film: `out/aizero-promo.mp4` (render locally; see "Deliverables and mastering"). 1920×1080, 30 fps, 1085 frames (36.2 s), music + SFX.

## Mode

Template route: **Ink Press** (`template/TEMPLATE.md`), requested by the user as
"make a promo for aizero.pages.dev using the Ink Press template". The template's
shot structure, motion grammar, easing curves, durations and hold budgets are kept;
screenshots, layout coordinates, copy, fonts and colours are replaced with AIZERO's.

## Product brief (from aizero.pages.dev, the user's own site)

- **AIZERO**: "Tools for planning and creating product videos." Audience: Philippine
  TikTok Shop / Shopee affiliate creators. Site copy mixes English and Tagalog (Taglish).
- **Affi Zero** (₱999 one-time; ₱1,499 with a 60-minute coaching session): a paid
  workflow "built around your chosen creator": a reusable creator profile, product
  plans and starting images, Google Flow prompts and clip review. Dialogue in English, Tagalog or Taglish.
- **Complete Free Tools Bundle** (free): Angle Zero (plan an angle in Claude: three
  directions) + Faceless Video Kit (starting images and prompts for Google Flow).
- **AIZERO workflow**: five steps — Product, Plan, Generate, Verify, Post.

Must-show: Affi Zero offer and price; the free bundle; the five-step workflow; the
three Affi Zero steps (creator profile → scenes → frames and prompts); brand name and URL.

## Brand tokens (read from the site's CSS / computed styles)

| Token | Value |
|---|---|
| Dark background | `#050505`, 64px grid `rgba(97,153,135,0.14)` |
| Light background | `#f7f7f5`, 64px grid `rgba(57,103,82,0.1)` |
| Text on dark / muted | `#f7f7f5` / `#b2bdb8` |
| Ink on light / muted | `#111614` / `#505b55` |
| Accent (dark) / accent (light) | `#20d6c7` / `#08796d` |
| Display font | Bebas Neue (uppercase headings; line 1 base colour, line 2 accent) |
| Body font | Inter |
| Wordmark / card titles | Montserrat 800 / 600–700 |

Fonts are the site's own woff2 files (SIL OFL), in `public/fonts/`.

## Template → AIZERO replacement record

| # | Frames | Template shot (card) | AIZERO content |
|---|---|---|---|
| 1 | 0–220 | brand-ink-open + spotlight-hero-card | AIZERO wordmark + kicker "PRODUCT VIDEO TOOLS" → pricing section → Affi Zero ₱999 card lifts, beam laps, note "BUILT AROUND / YOUR CREATOR." (from card copy "built around your chosen creator") |
| 2 | 220–275 | paper-title-card | "PLAN YOUR NEXT / PRODUCT VIDEO." (site H1) |
| 3 | 275–465 | deck-deal-flyin + type-and-filter | Pile of the three "Start here" cards → deal into their slots → rest → "Workflow" route tab in its real :hover colour → the two other cards dim → the workflow card's pill in its real :hover state → click on "See the steps" → push-in. The site has no search box, so the typing beat is replaced by the tab hover. |
| 4 | 465–565 | row-embed | Workflow section: the five step tabs (Product → Post) fly in and embed (this is the section "See the steps" links to) |
| 5 | 565–620 | paper-title-card + DigitRoll | "PLAN AN ANGLE, THEN / PREPARE A FACELESS VIDEO." + "2 FREE TOOLS IN ONE DOWNLOAD" |
| 6 | 620–725 | list-stack-press | Final CTA panel: the three download options stack into "Choose your download"; counter "FREE BUNDLE / n / DOWNLOAD OPTIONS" |
| 7 | 725–775 | paper-title-card | "IKAW ANG PIPILI NG / SCENES AT LANGUAGE." (site hero line) |
| 8 | 775–885 | document-typewriter-reveal | Affi Zero section: heading and two paragraphs write in behind a caret; the three numbered steps drop into the right column; kicker "AFFI ZERO · ₱999" |
| 9 | 885–940 | paper-title-card | "START WITH / THE FREE BUNDLE." (footer copy) |
| 10 | 940–1085 | outro-group-photo-launch | Blurred site hero; real elements (nav dock, Affi Zero card, start card, workflow panel, Free card, bundle option, step tab, two CTA buttons) fly in → AIZERO wordmark → teal rule → "AIZERO.PAGES.DEV" |

Flash cuts at 275, 465, 620, 775 (from = cut − 5, 10 f).

## Captions (absolute frames)

Inter 600, 56px, sentence case, in a dark pill (aesthetic rule Q11: captions ≥ 56px,
supporting text ≥ 32px).

| From | Dur | Text |
|---|---|---|
| 90 | 40 | Free bundle · ₱999 · ₱1,499 |
| 318 | 44 | Free tools · Workflow · Resources |
| 395 | 55 | For TikTok Shop and Shopee affiliate posts |
| 477 | 68 | From product research to posting |
| 662 | 48 | Angle Zero + Faceless Video Kit |
| 833 | 47 | English, Tagalog or Taglish dialogue |

## SFX plan

Pinned in `src/aifl/Main.tsx` (`SFX`) so each file's measured PEAK lands on its
action (`from = action − peak − 1`; envelopes listed in the code). Template
vocabulary: whoosh on camera moves and deals, click on the "See the steps" click
and on the last option seating, keyboard under the write-in, pop per landing step,
riser → impact → sparkle on the outro (riser cut with a fade at the impact).
Effects that the music would bury (step pops, last-option click, rule sparkle) were
raised; the impact, pops and riser were trimmed so the raw mix doesn't clip.

**Source status:** Freesound returned HTTP 403 to the cloud environment this was
made in, so the cut uses the template's historical audio (`public/audio/`). Per
`public/audio/ATTRIBUTION.md`, 6 files have Mixkit records and 5 (`keyboard`,
`riser-cine`, `sparkle`, `whoosh-big`, `pop`) are unverified. Re-source from
Freesound (`references/sfx-sourcing.md`) before publishing.

## Music

"Cat Walk" by Arulo (Mixkit Stock Music Free License), house, 130.0 BPM. Chosen from
the repo's licensed options (`assets/audio/bgm/`) by measured fit: the excerpt starting
at 6.33 s puts the track's kick entry (a bar downbeat) on the cut into the deal shot
(frame 275); 7 of 9 cuts land within 1.5 f of a beat, the outro starts on a downbeat and
the wordmark impact is 0.8 f off a beat, with a near-silent break in the music just
before it. Its full lift arrives as the last download option seats (~690).

The excerpt is pre-cut to `public/audio/bgm/cat-walk-aizero.wav` (fades and a −6 dB duck
under the outro impact baked in; command in that folder's ATTRIBUTION.md), so the film
and the workbench play identical audio. Level: `BGM.volume` in `src/aifl/Main.tsx`.
The timeline was not re-cut to the music (the toolkit's rule for music chosen after the
picture is locked).

**Alternative track:** "Tonight" by Michael Ramir C. (Mixkit), hip hop, 105 BPM, rendered
with `--props=props-tonight.json`. Excerpt from 18.63 s: a strong kick lands on the wordmark
impact, a drum hit on the cut into the deal shot, the music dips under the outro assembly
and lifts 9 dB on the impact. Cut alignment is looser than Cat Walk's (syncopated drums).
The track is dense and loud from the start, so ducks are baked in under the hero-card
rise, the "See the steps" click and the impact; the beam sparkle, step pops and rule
sparkle sit under the beat (subtle by design: the drums carry the rhythm).

## Deliverables and mastering

| File | Audio |
|---|---|
| `out/aizero-promo.mp4` | music + effects, mastered to −14 LUFS / −1.1 dBTP (social platforms) |
| `out/aizero-promo-tonight.mp4` | Tonight + effects, mastered to −14 LUFS / −1.3 dBTP |
| `out/aizero-promo-nobgm.mp4` | effects only, unmastered (−21.2 LUFS, −4.5 dBTP): headroom for your own music |

```bash
npx remotion render src/index.ts AiflPromo out/aizero-promo-mix.mp4
node scripts/master.cjs out/aizero-promo-mix.mp4 out/aizero-promo.mp4
npx remotion render src/index.ts AiflPromo out/aizero-promo-tonight-mix.mp4 --props=props-tonight.json
node scripts/master.cjs out/aizero-promo-tonight-mix.mp4 out/aizero-promo-tonight.mp4
npx remotion render src/index.ts AiflPromo out/aizero-promo-nobgm.mp4 --props=props-nobgm.json
```

`master.cjs` = gain to −14 LUFS, then a look-ahead brickwall limiter (ceiling −1.7 dBFS
sample peak), two passes; video is stream-copied. On this mix the limiter acts on 38 of
1085 frames, mostly under 2 dB (max ~4 dB on the impact, riser tail and two pops).
Workbench exports are unmastered: run `master.cjs` on them too.

## 9:16 vertical (TikTok / Reels / Shorts)

Composition `AiflPromoVertical` (1080×1920): same timeline, scenes, captions, music and
SFX as the 16:9 master. Scenes branch on `useFormat()` (`src/aifl/brand.ts`) for camera
keys and overlay positions; the 16:9 output is unchanged.

Layout rules: TikTok's UI covers roughly the top 150 px, the bottom ~420 px and a
right-hand icon column, so key content sits in y ≈ 200–1340 and captions wrap (max 940 px,
balanced) with their bottom edge at y = 1450.

| Shot | Vertical treatment |
|---|---|
| 1 | Section fits the width (0.86); the portrait Affi Zero card fills the frame at 1.45 with a gentler swing; note sits above the card with a vertical leader |
| 3 | Same pile close-up and deal; select beat frames the route tabs + workflow and resources cards |
| 4 | Camera follows the step tabs as they land (left → right), then pulls back to the whole section |
| 6 | Form-first move ending on the whole panel at full width; counter top-right inside the safe area |
| 8 | Writes in on the left column, then pans to the steps column as they drop |
| 10 | Group photo re-arranged above and below the centred wordmark; hero backdrop scaled to the frame height |
| Titles | 116 px max, 960 px measure |

```bash
npx remotion render src/index.ts AiflPromoVertical out/aizero-promo-vertical-mix.mp4
node scripts/master.cjs out/aizero-promo-vertical-mix.mp4 out/aizero-promo-vertical.mp4
npx remotion render src/index.ts AiflPromoVertical out/aizero-promo-vertical-tonight-mix.mp4 --props=props-tonight.json
node scripts/master.cjs out/aizero-promo-vertical-tonight-mix.mp4 out/aizero-promo-vertical-tonight.mp4
```

The workbench manifest describes the 16:9 film only.

## Data

All screen content is the public marketing site of the user's own product. No
customer data, form input, or personal contact details appear (the footer email is
not captured). Prices and copy are as published on 2026-11-17.

## Render

```bash
cd projects/aizero-promo
npm install            # or symlink ../../template/node_modules
npx remotion render src/index.ts AiflPromo out/aizero-promo.mp4
```

Re-capture the site (needs Playwright): `node scripts/capture-aizero.cjs`.
