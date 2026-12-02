# ALDS Commercial Motion Library

A focused workspace for short-form product commercials (1080×1920, 30 fps), built inside the existing
**video-shotcraft Motion Workbench**. Nothing upstream was rebuilt: the same timeline, inspector, Remotion preview
and export pipeline now have an **ALDS** tab with curated, brand-aware presets, client brand profiles, three
complete demo commercials, on-canvas editing and more export formats.

![ALDS workspace](docs/evidence/workspace.png)

- [What you get](#what-you-get) · [Install and launch](#install-and-launch) · [Edit a commercial](#edit-a-commercial)
- [Brand profiles](#brand-profiles) · [Replace images and logos](#replace-the-product-image-and-logo)
- [Behind-subject type](#behind-subject-type-needs-your-cutout) · [Export](#export) · [Use exports in other editors](#use-exports-in-other-editors)
- [Status labels](#status-labels) · [Command line](#command-line) · [Limitations](#limitations) · [Licenses](#licenses)

## What you get

**11 ALDS presets** (in `alds/src/presets/`), each a Remotion component whose text, images, colours, timing,
easing and position are inspector fields. They lay themselves out for 9:16, 16:9 and 1:1.

| Preset | Category | What it does | Ported from (upstream recipe) |
|---|---|---|---|
| Kinetic Headline | Typography | Words rise out of masks on a 0.09 s stagger; `*accent*` words get a marker bar | `type-entrance-moves`, `spotlight-hero-card` |
| Behind-Subject Type | Typography | A giant word between your background plate and your transparent cutout (or mask) | `text-as-mask` |
| Spotlight Reveal | Product reveal | Lights down, light pool locks on the product, it lifts and hovers, camera pushes in | `spotlight-hero-card` |
| Crane Reveal | Product reveal | Framed close-up of one detail, crane pull-back to the whole product, stat counts up | `crane-rise-reveal` |
| Leader-Line Callouts | Feature callout | Scan line fires up to 4 anchors; leader lines draw out to typed labels | `scanline-annotate-focus` |
| Detail Loupe | Feature callout | Focus ring, leader line, magnifier showing that detail, counting stat | new |
| Offer + CTA | CTA / offer | Old price struck, new price lands, badge stamps, CTA button is tapped | new |
| Premium End Card | End card | Ring collapses onto the logo, wordmark letters stagger in, tagline, URL, handle | `logo-shrink-wordmark-lockup` |
| Brand Band Wipe | Transition | Brand-colour bands sweep across and out (covered at the clip midpoint) | `wipe-transitions` |
| Iris Punch | Transition | Brand disc bursts from a point and opens onto the next shot | `circle-match-iris` |
| Brand Stage | Background | Brand background, soft glow, drifting dot grid, vignette, grain | new |

The catalog also lists **13 curated upstream shots** (status `recipe` + `preview`): they play in the viewer and
can be retimed or fitted into 9:16, but their text and images are fixed. All 150 upstream shots stay in the
**Motion** tab (now searchable). See [docs/UPSTREAM_INVENTORY.md](docs/UPSTREAM_INVENTORY.md) for what was
checked upstream.

**3 demo commercials** (9:16, about 20 s each, original placeholder products, no music):

| Demo | Brand profile | Shots |
|---|---|---|
| Everyday Tote | Tessel Goods (example client) | behind-subject hook → spotlight reveal → leader-line callouts → stitch loupe → end card |
| Kilo Puck 10K | Kilo Labs (example client) | slam headline → crane reveal → spec callouts → launch offer → end card |
| ALDS Studio service | ALDS default | headline → service reveal → "what you get" callouts → founding-client offer → premium end card |

Each demo is an ordinary editable project: every clip is a preset you can change.

![Demo contact sheets](docs/evidence/commercials.jpg)

## Install and launch

You need [Node.js 22](https://nodejs.org/) and [ffmpeg](https://ffmpeg.org/) (for exports and checks).

```bash
cd workbench
```

```bash
npm install
```

```bash
npm run dev
```

Then open **http://localhost:5198/?alds=tote** (or `?alds=power-puck`, `?alds=studio-service`).
Plain http://localhost:5198 opens your last saved project; the ALDS tab is the first tab of the library.

The editor saves your project in the browser automatically. Use **Export JSON / Import** in the top bar to keep
project files.

## Edit a commercial

1. **Pick a frame size** in the top bar (`9:16 · 1080×1920` is the default for ALDS demos).
2. **ALDS tab → Presets**: search ("price", "callout", "logo"), filter by category or status, click a preset to
   preview it, drag it onto the timeline to add it.
3. **Click anything in the preview** to select it: the clip is selected and its field is highlighted in the
   Properties panel.
   - **Double-click text** to type over it on the canvas (Enter saves, Esc cancels; multi-line fields use ⌘/Ctrl+Enter).
   - **Drag** an element to move it. Presets with a *Vertical position* field move along it; anything else, or
     Shift-drag, moves the whole clip layer.
   - Turn on **Safe zones** to see a conservative social-UI safe area (top 12%, bottom 22%, right 13%, left 6%).
     It is a guide only and never rendered.
4. **Properties panel** fields are grouped: *Content* (text), *Media* (images), *Style* (brand colours or custom
   colours), *Layout* (position, size, camera push), *Animation* (start delay, entrance length, easing, stagger,
   exit style and length). Use `*word*` in headlines to mark the accent word.
5. **Timeline**: drag clip edges to change timing (presets time their exit to the clip end), drag clips between
   tracks, `S` splits, ⌘/Ctrl+D duplicates, ⌘/Ctrl+Z undoes. Put a transition on the track above two shots with its
   middle on the cut.

## Brand profiles

**ALDS tab → Brand.** Every ALDS preset reads the project brand: name, tagline, default CTA, URL, handle, logo,
six colours (background, surface, text, muted, accent, text-on-accent), three fonts, corner radius and grain.

- **Default**: `alds/config/brand.json` (near-black `#0B0B0C`, white text, teal `#2BAEB0`).
- **Client profiles** store only the fields that differ from the default. Two examples ship in
  `alds/config/clients/`. Your own profiles: **Save as client…** stores them in this browser; **Export JSON /
  Import JSON** moves them between machines.
- **↺** resets one field; **Reset to ALDS default** resets the whole brand (undoable).
- Colour fields in presets can follow a brand token (`Brand: Accent`) or take a custom colour.

## Replace the product image and logo

Select the clip, then use the image field's **Upload…** button (or pick an existing workspace image). Uploads are
copied to `workbench/public/uploads/` on your machine; nothing is sent anywhere else. Remote URLs are refused on
purpose. Logos are replaced the same way in **Brand → Logo**. Transparent PNG or SVG works best for products.

## Behind-subject type needs your cutout

Behind-Subject Type does **not** segment images. Provide either:

- a **background plate** plus a **foreground cutout**: the same image with everything except the subject made
  transparent, exported at the same size and framing (any tool: Photoshop, Photopea, Affinity, Pixelmator,
  Canva's background remover); or
- a background plate plus an **alpha mask**: an image whose opaque pixels mark the subject. The preset cuts the
  subject out of the plate with it.

Without either, the word simply sits on top of the plate. The tote demo uses a plate/cutout pair drawn from the
same vector (`alds/public/products/tote-plate.svg`, `tote-cutout.svg`).

## Export

Top bar: choose a format, optionally tick **Draft ½** for a half-resolution check, then **Export video**. Files go
to `workbench/exports/`; **⇣ Download** fetches single-file exports in the browser.

| Format | What you get | Checked |
|---|---|---|
| MP4 · H.264 | The full timeline with audio track | Draft export from the UI probed (540×960, 30 fps, H.264, 612 frames); full 1080×1920 renders of all three demos via the same composition from `render-commercials.mjs` |
| PNG · current frame | One frame at the playhead | Exported from the UI: 1080×1920 PNG |
| PNG sequence · alpha | One RGBA PNG per frame, no stage colour | Real export inspected: RGBA, alpha 0–255 |
| MOV · ProRes 4444 alpha | `yuva444p12le` ProRes 4444 | Real export inspected: alpha 0–255, decoded frame matches the PNG sequence |

For transparent exports, **hide background tracks and turn off *Draw background*** on presets that have it, so
only the overlay is drawn. After an alpha export the top bar shows the server's alpha inspection (requires ffmpeg).

## Use exports in other editors

These are plain media files; no editor project format is produced.

- **MP4**: import into any editor (Premiere Pro, DaVinci Resolve, Final Cut Pro, CapCut desktop / mobile).
- **PNG sequence**: Premiere Pro (*Import → select the first frame → tick Image Sequence*), DaVinci Resolve
  (media pool shows the folder as one clip), After Effects (*PNG Sequence* checkbox). Set the sequence to 30 fps
  if the editor asks.
- **ProRes 4444 MOV**: for editors that prefer a single file with alpha (Final Cut Pro, Premiere Pro, Resolve).
  Only the file's alpha channel was verified here; the import in each editor was not tested.
- **CapCut (international)**: import the MP4 as media. This repo does not create CapCut projects. The upstream
  JianYing export (`jianying-export/`, CapCut China) is a separate, mac-tested feature and is not CapCut
  international project compatibility.

## Status labels

| Label | Meaning |
|---|---|
| `recipe` | A documented recipe card exists in `references/shots/` |
| `preview` | Plays live in the Workbench viewer |
| `editable` | Text, images, colours, timing, easing and position are inspector fields |
| `render-verified` | `alds/scripts/verify-presets.mjs` rendered it without error at default settings (1080×1920 H.264, through the CLI), the codec, size and fps probe as expected, and three sampled frames are not blank. It does **not** check layout, other aspect ratios or other machines. Recorded in `alds/catalog/verification.json` with the date and the machine (OS, CPU, graphics, Node, Remotion); never set by hand |

## Command line

Run from the repository root after `npm install` in `workbench/`:

```bash
node alds/scripts/render-commercials.mjs
```

renders all three demos to `alds/out/commercials/<id>.mp4` with a contact sheet (pass `tote`, `power-puck` or
`studio-service` for one, `--scale=0.5` for a draft).

```bash
node alds/scripts/verify-presets.mjs
```

renders every preset at 1080×1920, checks it and updates `alds/catalog/verification.json`.

```bash
npm --prefix workbench run test:alds
```

checks preset schemas, brand validation and that every demo clip, field and image exists.

Remotion Studio (`cd workbench && npm run studio`) also lists each preset and `ALDS-tote`, `ALDS-power-puck`,
`ALDS-studio-service`.

**Offline / sandboxed machines.** Remotion downloads a headless Chrome on first render. Where that is blocked,
point it at a local `chrome-headless-shell` (used by the CLI, Studio and the editor's export):

```bash
export REMOTION_BROWSER_EXECUTABLE=/path/to/chrome-headless-shell
```

## Limitations

- **Upstream shots are 16:9 and fixed-content.** In a 9:16 project they are letterboxed or cropped (clip *Fit*);
  their text and images cannot be edited without porting them like the ALDS presets.
- **No automatic segmentation** for behind-subject type; a cutout or mask is required.
- **No music or SFX in the demos.** Add licensed audio from the Sound tab; check `assets/audio/ATTRIBUTION.md`
  before using upstream BGM in client work.
- **Fonts**: the brand panel offers the six bundled OFL families. Adding another means dropping a WOFF2 into
  `alds/public/fonts/` and registering it in `alds/src/fonts.ts`.
- **Uploads** need the dev server (`npm run dev`); a static build of the editor cannot upload or export.
- **Client profiles** saved in the browser stay in that browser; export them as JSON to share.
- **MP4 colour range**: exports use the upstream render settings (JPEG frames), and ffprobe reports `yuvj420p`.
  Playback looked correct in the frames checked here; it was not tested in third-party editors.
- **Editors**: imports into Premiere, Resolve, Final Cut and CapCut were not tested in this environment.
- **Remotion license**: companies above Remotion's size threshold need a Remotion company license.
- Tested on Linux (headless Chromium) only. The upstream project is primarily tested on macOS.

## Licenses

See [NOTICE.md](NOTICE.md). Code: Apache-2.0 (as upstream). Fonts: SIL OFL 1.1. Placeholder art: original to this
repository. huashu-motion and claude-motion were studied as references only; none of their code, assets, fonts or
music are included.
