# Portfolio film for aldreensoriano.com — brief

Status: **plan approved by the owner on 2026-12-10; first picture cut built the same day.**
Picture only. Music and sound effects follow once the owner approves the cut (section 9).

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
