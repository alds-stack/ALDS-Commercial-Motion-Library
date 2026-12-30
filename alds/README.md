# ALDS Commercial Motion Library

A focused workspace for short-form product commercials (1080×1920, 30 fps), built inside the existing
**video-shotcraft Motion Workbench**. Nothing upstream was rebuilt: the same timeline, inspector, Remotion preview
and export pipeline now have an **ALDS** tab with curated, brand-aware presets, client brand profiles, six
complete demo commercials, on-canvas editing and more export formats.

![ALDS workspace](docs/evidence/workspace.png)

- [What you get](#what-you-get) · [Install and launch](#install-and-launch) · [Edit a commercial](#edit-a-commercial)
- [Brand profiles](#brand-profiles) · [Replace images and logos](#replace-the-product-image-and-logo)
- [Behind-subject type](#behind-subject-type-needs-your-cutout) · [Phase 2C presets](#phase-2c-presets) ·
  [Water Drip, zoom move, ALDS zero can](#water-drip-background-zoom-move-and-the-alds-zero-can-spin) ·
  [ALDS zero sound and hit effect](#alds-zero-sound-and-hit-effect) · [Sound effects](#sound-effects) ·
  [Export](#export) · [WebGL render policy](#webgl-render-policy) · [Use exports in other editors](#use-exports-in-other-editors)
- [Status labels](#status-labels) · [Command line](#command-line) · [Windows](#windows) ·
  [Move a project to another machine](#move-a-project-to-another-machine) · [Limitations](#limitations) ·
  [Licenses](#licenses)
- What was verified in Phase 3A, and what the evidence says about the next phases:
  [docs/PHASE-3A-ASSESSMENT.md](docs/PHASE-3A-ASSESSMENT.md)

## What you get

**16 ALDS presets** (in `alds/src/presets/`), each a Remotion component whose text, images, colours, timing,
easing and position are inspector fields. The first 11 lay themselves out for 9:16, 16:9 and 1:1, and 7 of them
also for 4:5; the three Phase 2C presets, the Water Drip background and the Impact Splash effect list their own
formats below.
[docs/FORMATS.md](docs/FORMATS.md) shows what each frame size looked like when checked, including known layout
issues.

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
| Dual-Layer Reveal | Product reveal | Two framed image layers and one reveal: wipe (6 directions, soft edge, divider, handle, stops part-way for before/after), iris, split or depth lift; type in front of or between the layers. 9:16, 4:5, 1:1 | new (Phase 2C) |
| Screenshot Feature Tour | Feature callout | Your screenshot in a browser, app, card or phone frame; the camera flies to up to 4 regions, dims and blurs the rest, outlines the focus, clicks, and pairs each stop with a callout card. All 4 formats | new (Phase 2C) |
| Label-Wrap Pack Shot | Product reveal | 3D can, slim can, tin or tub (straight cylinders) with your label wrapped round it, studio light, accent rim, a spin that lands on the front, contact shadow, clean type; background off exports with transparency. All 4 formats. **WebGL** | new (Phase 2C) |
| Water Drip Background | Background | Dark wet glass: condensation, drops that run down and wipe a trail, out-of-focus drips falling behind the glass, bokeh, a light sweep, optional floor light. All 4 formats | new |
| Impact Splash FX | Effect | Transparent hit layer for the track above a product: a flash, an anamorphic lens streak and droplets bursting toward the camera, then star glints on the product's rim. Takes the product clip's zoom move. All 4 formats | new |

The catalog also lists **13 curated upstream shots** (status `recipe` + `preview`): they play in the viewer and
can be retimed or fitted into 9:16, but their text and images are fixed. All 150 upstream shots stay in the
**Motion** tab (now searchable). See [docs/UPSTREAM_INVENTORY.md](docs/UPSTREAM_INVENTORY.md) for what was
checked upstream.

**6 demo commercials** (9:16, 15–21 s, original placeholder products and fictional brands, no music):

| Demo | Brand profile | Shots |
|---|---|---|
| Everyday Tote | Tessel Goods (example client) | behind-subject hook → spotlight reveal → leader-line callouts → stitch loupe → end card |
| Kilo Puck 10K | Kilo Labs (example client) | slam headline → crane reveal → spec callouts → launch offer → end card |
| ALDS Studio service | ALDS default | headline → service reveal → "what you get" callouts → founding-client offer → premium end card |
| Foamwell sneaker foam (16.0 s) | Foamwell (example client) | Dual-Layer before/after wipe → Dual-Layer lift of the bottle → starter-kit offer → end card |
| Querra AI analytics (17.6 s) | Querra (example client) | headline → Screenshot Feature Tour of a dashboard (3 stops) → end card |
| Wavelet sparkling water (14.6 s) | Wavelet (example client) | headline → Label-Wrap spin → Label-Wrap high angle onto the lid → end card (mixed DOM + WebGL) |

Each demo is an ordinary editable project: every clip is a preset you can change.

**17 sound effects** (whooshes, hits, ticks, a riser, a logo thump) ship in the Sound tab; see
[Sound effects](#sound-effects). No music is included.

![Demo contact sheets](docs/evidence/commercials.jpg)

Phase 2C demos: [Foamwell](docs/evidence/phase2c/commercial-sneaker-foam.jpg) ·
[Querra](docs/evidence/phase2c/commercial-querra-analytics.jpg) ·
[Wavelet](docs/evidence/phase2c/commercial-wavelet-sparkling.jpg) (contact sheets).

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

Then open **http://localhost:5198/?alds=tote** (or `?alds=power-puck`, `?alds=studio-service`, `?alds=sneaker-foam`,
`?alds=querra-analytics`, `?alds=wavelet-sparkling`).
Plain http://localhost:5198 opens your last saved project; the ALDS tab is the first tab of the library.

The editor saves your project in the browser automatically. Use **Export JSON / Import** in the top bar to keep
project files.

If the browser already holds a project with clips or brand settings, a `?alds=` link (and the ALDS tab's **Open** button) asks
before replacing it. Press Cancel and use **Export JSON** first to keep a copy. Undo (Ctrl+Z) also brings it back
until you reload the page. With an empty project and no brand settings the demo opens without asking.

On Windows, read [Windows](#windows) before cloning.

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
   exit style and length). The Phase 2C presets add their own groups (for example *Layer A*, *Reveal*, *Stop 1–4*,
   *Camera*, *Packaging*, *Scene*). Use `*word*` in headlines to mark the accent word.
5. **Timeline**: drag clip edges to change timing (presets time their exit to the clip end), drag clips between
   tracks, `S` splits, ⌘/Ctrl+D duplicates, ⌘/Ctrl+Z undoes. Put a transition on the track above two shots with its
   middle on the cut.

## Brand profiles

**ALDS tab → Brand.** Every ALDS preset reads the project brand: name, tagline, default CTA, URL, handle, logo,
six colours (background, surface, text, muted, accent, text-on-accent), three fonts, corner radius and grain.

- **Default**: `alds/config/brand.json` (near-black `#0B0B0C`, white text, teal `#2BAEB0`).
- **Client profiles** store only the fields that differ from the default. Five examples ship in
  `alds/config/clients/`. Your own profiles: **Save as client…** stores them in this browser; **Export JSON /
  Import JSON** moves them between machines.
- **↺** resets one field; **Reset to ALDS default** resets the whole brand (undoable).
- Colour fields in presets can follow a brand token (`Brand: Accent`) or take a custom colour.

## Replace the product image and logo

Select the clip, then use the image field's **Upload…** button (or pick an existing workspace image). Uploads are
copied to `workbench/public/uploads/` on your machine; nothing is sent anywhere else. Remote URLs are refused on
purpose. Logos are replaced the same way in **Brand → Logo**. Transparent PNG or SVG works best for products.

If you edit a project file by hand, an image value must be a path relative to `workbench/public/` with forward
slashes, such as `uploads/tote-1a2b3c4d.png`. Spaces and non-English file names are fine. Not accepted: URLs,
drive letters (`C:`), backslashes, a leading `/`, a `public/` prefix, and `.` or `..` in the path.

**Exports never draw the editor's "Add an image" or "Missing image" placeholders.** If a required image field is
empty or not a local image, the export stops and the top bar names the field, for example
`image field "product" is empty`. Choose or upload the image and export again. Optional image fields can stay
empty: the End Card's product, the logo (the brand name is shown instead), and Behind-Subject's foreground and
mask.

## Behind-subject type needs your cutout

Behind-Subject Type does **not** segment images. Provide either:

- a **background plate** plus a **foreground cutout**: the same image with everything except the subject made
  transparent, exported at the same size and framing (any tool: Photoshop, Photopea, Affinity, Pixelmator,
  Canva's background remover); or
- a background plate plus an **alpha mask**: an image whose opaque pixels mark the subject. The preset cuts the
  subject out of the plate with it.

Without either, the word simply sits on top of the plate. The tote demo uses a plate/cutout pair drawn from the
same vector (`alds/public/products/tote-plate.svg`, `tote-cutout.svg`).

Every exported frame waits until the mask image has loaded. If the mask file cannot be loaded, the export stops
with a message naming it (`mask image "…" could not be loaded`) instead of drawing frames without the cut-out; the
preview shows a *Missing mask* slot.

## Phase 2C presets

Three presets added in Phase 2C. Every field is in the Properties panel; the full list with defaults and ranges is
in [docs/evidence/phase2c-pilots.md](docs/evidence/phase2c-pilots.md).

**Dual-Layer Reveal.** Layer A (before / background) and layer B (after / foreground) are two images, each with its
own fit (*Fill frame* or *Fit inside*), focus point, scale, tint and depth motion. The reveal is a wipe (six
directions, edge tilt, soft edge, divider line and handle; *Wipe stops at* below 100 holds a before/after split), an
iris, a split or a **lift** (layer B, ideally a transparent cutout, rises out of a blurred layer A with a shadow).
Text sits in front of both layers or between them. Both images are required: an empty or missing image stops the
export and names the field.

**Screenshot Feature Tour.** Upload a website or app screenshot of any shape; *Screenshot shape* reads it from the
image (or crops to a fixed ratio) and the frame can be a browser window, app window, card, phone or nothing. Up to
four stops, each with a title (empty = skipped), a description, a focus box (left, top, width, height in % of the
screenshot) and an optional cursor click. The camera flies to each box, dims and blurs the rest and pairs the stop
with a callout card that keeps to the safe zone at every frame size; long titles shrink to fit. The clip length is
split between the stops, so make the clip longer for more reading time.

**Label-Wrap Pack Shot (WebGL).** A Three.js scene inside Remotion: a can, slim can, tin or tub (straight
cylinders only) with your label artwork wrapped round the body. Diameter, height, label coverage, body and lid
colours, finish (satin, gloss, matte), background and glow, contact shadow, key and rim light, spin (turns, resting
angle, length, easing), float, tilt, product size, dolly-in, camera angle and a zoom move
([below](#water-drip-background-zoom-move-and-the-alds-zero-can-spin)) are fields. The label should be a
wrap-around image: about 2.05 : 1 for the standard 330 ml can (see the field's hint for other shapes); *Label fit*
*Auto* wraps it as is when the ratio is close and otherwise fits it without stretching. Turn off *Draw background*
for a transparent export (PNG sequence or ProRes 4444). Arbitrary 3D models, bottles and image-to-3D are not
supported.

If WebGL cannot start, the label cannot be loaded, the WebGL context is lost, or the can is missing from a rendered
frame, the export stops with a plain message instead of writing blank frames (for example *"Label-Wrap Pack Shot
needs WebGL, and this browser could not start it…"*).

## Water Drip background, zoom move and the ALDS zero can spin

**Water Drip Background** (`alds-bg-water-drip`). Dark wet glass in front of a backlit backdrop: condensation
beads, drops that run down in short jumps and wipe a clear trail through the beads (the trail fogs over again
afterwards), out-of-focus drips falling behind the glass, a few bokeh lights, a light sweep and an optional floor
light. Backdrop, backlight and highlight colours take a brand colour or any hex value. The *Water* group sets the
amount of condensation, the number of running drops and falling drips, drop size, speed, glass softness and a
*Variation* number for a different arrangement. It is drawn with SVG and CSS (no WebGL), and a given frame comes
out the same on every render. Put it on the bottom track under a preset whose own background is off. It fills
9:16, 4:5, 1:1 and 16:9 ([stills at frame 60](docs/evidence/alds-zero/water-drip-formats.jpg)).

**Zoom move** (Label-Wrap Pack Shot and Water Drip Background, *Camera* group). *Zoom in, then out* starts at the
normal framing, eases in to *Zoom amount* at the turning point, holds there for *Hold at the turning point* and
eases back out by the end of the clip. *Zoom out, then in* does the reverse. The turning point is a percentage of
the clip, so it follows the clip length. The move runs on clip time, so two clips with the same start, length and
zoom settings move as one camera. Give the background a smaller amount than the product for a sense of depth: the
defaults are 1.4× for Label-Wrap and 1.15× for Water Drip. Label-Wrap moves its 3D camera closer, so the label is
drawn again at full resolution instead of being enlarged; Water Drip is vector and stays sharp. The default is
*None*, and with it both presets draw the same frames as before the zoom move existed: the zoom factor is exactly
1, and sample frames rendered before and after the change are pixel-identical.

**ALDS zero can spin** (`alds/projects/alds-zero-can-spin.json`). A 4 s, 9:16 project: Label-Wrap Pack Shot with
an off-black can, tan lid and green rim light over the Water Drip background. The can rises in and turns once
while the camera zooms in. It lands on the front as the camera reaches a 1.7× close-up of the label (held from
1.95 s to 2.45 s), then the camera pulls back out to the full can by 4 s. The water zooms 1.22× with it, which
gives a little depth. The label, `alds/public/demo/label-wrap/alds-zero-can.svg`, is
original art for this repository at the 330 ml can ratio (2050 × 1000). Its lettering was set in the bundled
Anton, Montserrat and Space Grotesk and converted to outlines. The "A" tile is the placeholder ALDS mark from
`alds/public/brand/`, not a final logo.

To use it: open **ALDS → Commercials**, scroll to **Projects with sound** and click **Open in editor** (this
replaces the current project; it asks first, and Ctrl+Z restores the previous one until you reload). **Import**
with the file does the same. Change any field (label image, can colours, spin, water), then **Export video**, or
render the file from a terminal with `node alds/scripts/render-project.mjs alds/projects/alds-zero-can-spin.json`
([Command line](#command-line)). The Label-Wrap clip makes it a WebGL render, so it renders in one browser tab
(see [WebGL render policy](#webgl-render-policy)).

Render evidence: [contact sheet, every 15th frame](docs/evidence/alds-zero/alds-zero-can-spin.jpg). Exported on
Linux with **Import** → **Export video** (MP4 · H.264) in the Workbench, with the hit effect and the sound below:
1080×1920, 30 fps, 120 frames, `yuvj420p`, AAC 48 kHz stereo, 3.6 MB, in 198 s. The audio measures −15.2 LUFS
integrated with a true peak of −1.1 dBTP, and once the 43 ms offset ([below](#alds-zero-sound-and-hit-effect)) is
taken out it matches the generated mix (correlation 0.9965, level −0.09 dB). The preview shows 5 s because the
player adds 1 s after the last clip; the export is the exact 4 s of video (the AAC track runs to 4.05 s). A
command-line render of the same `Main` composition has the same audio; its frames match the Workbench export
within encoding noise (PSNR 48–59 dB per frame), not bit for bit. Without the sound and effect tracks the two
decoded to identical frames.

Rendered again for Phase 3A on Linux with `render-project.mjs` (same size, frame count and codecs, 190 s). That
export has its audio start corrected ([below](#alds-zero-sound-and-hit-effect)), and each of the seven sound files
was found in the decoded audio at its timeline position, to the sample. Same loudness and peak as above.

### ALDS zero sound and hit effect

**Impact Splash FX** (`alds-fx-impact-splash`, category *Effect*). A transparent layer for the track above a
product. At *Hit at* a flash blooms from the product, an anamorphic lens streak crosses the frame and water
droplets burst toward the camera; they grow, streak with their speed and go out of focus as they get close. After
*First glint after the hit*, star glints catch on the product's rim one after another. The glints sit on a
*Product box* (centre and size at zoom 1), and the layer has the same *Camera* fields as Label-Wrap: copy the
product clip's zoom values and the glints stay on the rim while the camera moves. Light and tint colours, flash,
streak, droplet count and size, *Variation*, and glint count, timing and size are fields. SVG only (no WebGL); a
given frame draws the same SVG on every render (no random numbers or clock). 9:16, 4:5, 1:1 and 16:9
([stills over Water Drip](docs/evidence/alds-zero/impact-fx-formats.jpg)).

In the ALDS zero project it is the top track and runs the same 4 s as the can. The hit is at 1.95 s, where the
camera reaches the close-up; the glints come at 3.00, 3.27 and 3.54 s during the pull-back
([frames of the hit and the glints](docs/evidence/alds-zero/impact-fx.jpg)).

**Sound.** Seven *SFX* tracks under the picture tracks, one clip each:

| Track | Frames (s) | What it is |
|---|---|---|
| Water drops | 0–4.00 | Drips and small bubbles in a wet room; dips under the hit |
| Spin whoosh | 0–2.50 | Air that follows the can's rise and spin speed, panned left to right |
| Push-in riser | 0.53–1.93 | Reversed-cymbal swell and a tone that climbs with the zoom; cuts just before the hit |
| Hit + splash | 1.97–4.00 | Sub drop, body thump, snap, short metal ring, splash and scattered droplets, hall tail |
| Can open + fizz | 2.50–4.00 | Tab crack, gas release and fizz as the camera pulls back |
| Pull-back air | 2.47–3.97 | Falling air sweep that follows the pull-back |
| Glint tings | 3.03–4.00 | One ting per glint, a frame after each glint lights up |

The hit sound starts on the first frame of the flash (frame 59). All of it is synthesised by
`alds/scripts/build-sfx.py` with numpy (noise, sine waves, filters and a synthetic reverb): no recordings, samples
or sound libraries, so the WAV files in `alds/public/audio/alds-zero/` are original to this repository. The script
reads the can's spin and zoom fields and the effect's hit and glint timing from the project, places every sound on
those frames, balances the stems as one mix (about −15 LUFS integrated, true peak −2 dBTP before the export's AAC
encode) and writes the stems and the SFX tracks. After changing the timing, run it again:

```bash
python3 alds/scripts/build-sfx.py
```

It needs numpy, takes about 4 s and writes the same files on every run. It keeps the clip volumes and hidden
tracks you set on the SFX tracks, and also writes the full mix to `alds/out/alds-zero/sfx-mix.wav` (not committed)
for listening. Clip volume 1 on every SFX track plays the balanced mix.

**Sound and picture in MP4 exports.** Remotion 4.0.484 encodes the audio as a separate AAC stream and copies it
into the MP4 without the entry that tells players to skip the encoder's 2048 start-up samples. Left alone, every
sound plays 42.7 ms (1.28 frames at 30 fps) after its picture. Since Phase 3A an MP4 made by **Export video**,
`render-commercials.mjs` or `render-project.mjs` gets that entry written after the render: four header fields
change, and no sound or picture data is re-encoded or moved. The top bar (or the terminal) then says *Audio start
aligned*. Place a sound on the frame where it should be heard; do not shift it to compensate.

- The amount is measured, not assumed. `node alds/scripts/verify-audio-sync.mjs` renders a click-and-flash test
  through the real export, measures the delay and writes `alds/catalog/audio-sync.json`. The correction is applied
  only when that record was made with the installed Remotion version and the file has the measured layout;
  otherwise the file is left as rendered and the top bar says why. Run the script again after changing the
  Remotion version (a test fails until you do). Remotion fixed this itself in 4.0.531; after such an upgrade the
  script measures 0 and nothing is corrected.
- **MOV · ProRes 4444** carries uncompressed sound and was measured exact; it is never touched.
- `ALDS_AUDIO_SYNC=off` in the environment turns the correction off.
- The correction cannot damage an export (Phase 3A.1). The rendered file is never written to: a copy beside it
  gets the four numbers, the copy is compared with the rendered file byte for byte (it must differ in those
  numbers and nowhere else) and read back as a corrected file, and only then does one rename put it in the
  rendered file's place. If any step fails (disk full, a write error, the file open in a player on Windows), the
  copy is removed, the export stays exactly as rendered, and the message says *Audio start not corrected: … The
  export is unchanged.* The sound of that file is then 42.7 ms late, as rendered. The copy needs room for the file
  once more for a moment. Measured on Linux: 10 ms for the 3.6 MB ALDS zero export, 0.15 s for 100 MB and 1.4 s
  for 1 GB. On a file system that can share data between files (APFS on a Mac) the copy itself should cost
  almost nothing; that was not measured.
- Measured on Linux by decoding with ffmpeg 6.1 and 7.1. A player or editor that ignores MP4 edit lists would
  still play the sound 42.7 ms late; none was tested. Nothing here was judged by ear.
- An MP4 exported before Phase 3A can be fixed by hand without re-encoding:

```bash
ffmpeg -i in.mp4 -itsoffset -0.042666667 -i in.mp4 -map 0:v -map 1:a -c copy -movflags +faststart out.mp4
```

Do not run that command on a file that already says *Audio start aligned*: the sound would then be 42.7 ms early.

## Sound effects

**17 short effects ship in `alds/public/sfx/film/`** and appear in the editor under **Sound → Project audio**.
Click one to hear it, drag it onto the timeline, and it is part of the MP4 export. They are 48 kHz stereo WAV files
made with [earshot](https://github.com/Leonxlnx/earshot), which computes each sound from a model of a
public-domain (CC0) recording. They are free to use in client work with no credit line ([NOTICE.md](NOTICE.md)).

**Status: measured and export-checked, not listened to.** They were made and checked on a machine without
speakers ([docs/evidence/sfx-earshot.md](docs/evidence/sfx-earshot.md)), and earshot's author lists this set as not
yet judged by ear either. Listen before you use one in a client video. The six demos stay silent.

| File | What it is, per earshot | Typical use | Length | Loudest at |
|---|---|---|---|---|
| `whoosh` | a stick swung through the air | a fast move or cut | 9 f | 1 f |
| `whoosh_soft` | a broom's stroke | a slower move | 13 f | 9 f |
| `slide` | a sheet of paper sliding | a card or panel sliding in | 10 f | 7 f |
| `pop` | a door falling shut, deep and short | something appears | 6 f | 1 f |
| `tick` | the top of a mechanical key | a small arrival, a counter step | 2 f | 0 f |
| `click` | a mouse button | a cursor click | 4 f | 0 f |
| `type` | a mechanical key pressed softly | typed text | 9 f | 1 f |
| `shutter` | a camera shutter | a snapshot, a confirmation | 11 f | 3 f |
| `hit` | a stick swung into a heavy bag dropped | under a headline | 14 f | 7 f |
| `impact` | a car door with the bag under it | a hard landing | 16 f | 8 f |
| `drop` | a heavy bag on a deep thud | the beat after a stop | 7 f | 1 f |
| `riser` | a breath of air growing to a cut | the build before a reveal | 45 f | 43 f |
| `swell` | a slam played backwards | into a reveal | 36 f | 35 f |
| `glint` | a sword drawn, only its edge | a highlight or shine | 11 f | 6 f |
| `success` | a click | a confirmed action | 9 f | 0 f |
| `sting` | air played backwards into a low hit | a short reveal | 24 f | 19 f |
| `logo` | a heavy bag dropped, low and short | under the logo | 14 f | 10 f |

Lengths and *Loudest at* are frames at 30 fps. *Loudest at* is the middle of the loudest 5 ms of the shipped file,
rounded to a frame. It was measured again in Phase 3A.1
([evidence, section 6](docs/evidence/sfx-earshot.md#6-where-the-loudest-moment-is-measured-again-in-phase-3a1));
before that the column repeated earshot's own figures, and `type`, `riser`, `sting` and `logo` each moved by one
frame. It is a measured starting point and nobody has approved it by ear. For `riser`, `success` and `logo`, other
ways of measuring land more than a frame away, so set those three by listening. The kit's `manifest.json` does
not hold these positions: it lists each sound's length and loudness level only.

**Landing a sound on a frame.** A sound's loudest moment comes some frames after the clip starts (last column). To
land a sound on frame F, start its clip at F − *Loudest at*. Example: `hit` under a headline that lands on frame 30
starts at frame 23. Clips start on whole frames, so the sound can sit up to half a frame (17 ms) off the measured
moment. MP4 exports play sound where the timeline shows it
([sound and picture in MP4 exports](#alds-zero-sound-and-hit-effect)); before Phase 3A they played it 1.3 frames
late and this rule subtracted one more frame. The upstream guide
[references/sound-design.md](../references/sound-design.md) §4.6 still subtracts that delay in project code
(`OUTPUT_AUDIO_OFFSET_F`); a project that does so must not also be exported with the correction, or its sound
lands 1.3 frames early. No Workbench card or ALDS preset subtracts it.

Sounds dropped from the Sound tab start at volume 0.4; change *Volume* in the inspector.

**Make more.** From the repository root:

```bash
node alds/scripts/make-sfx.mjs "a paper slide" --name card-slide
```

writes `alds/public/sfx/custom/card-slide.wav` (plus a small `.json` note of what made it) and lists it in the Sound
tab. Name the sound itself; words about the product or the scene choose nothing. earshot prints the design it
picked and an `also:` line of alternatives: add `--sound slide/paper` to take one, `--seed 1` for another take,
`--dur 0.6` for another length in seconds. If it has no such sound it still writes its nearest one and says so in
the line it prints, so read that line.

```bash
node alds/scripts/make-sfx.mjs --set ui
```

writes earshot's 17 interface sounds (taps, toggles, a notification, an error) to `alds/public/sfx/ui/` for app
demos. `node alds/scripts/make-sfx.mjs` with no arguments remakes the film kit.

The script needs [uv](https://docs.astral.sh/uv/). It runs earshot at one reviewed commit inside uv's own cache:
nothing is installed globally and no model is downloaded. The first run
downloads about 400 MB of Python packages. earshot makes effects and short ambience, not music or speech.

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
only the overlay is drawn. After an alpha export the top bar shows the server's alpha inspection (requires ffmpeg;
without ffmpeg it says the alpha was not inspected).

If an export stops on a missing image or mask, the top bar shows the message next to **Export failed · Retry**.
For any other failure, hover over that button to see the renderer's error line.

**A missing sound, video or image file stops the export before it starts.** If a clip on a visible track points to
a file that is not in `workbench/public/` (a sound you deleted, uploads that were not copied to this machine), the
export is refused with a message that names each file, what it is and its track. Nothing is rendered. Before
Phase 3A such an export failed part-way with a download error that was only visible in a tooltip.

After an MP4 export the top bar also says whether the audio start was aligned
([sound and picture in MP4 exports](#alds-zero-sound-and-hit-effect)).

Each render copies `workbench/public/` into its own folder under `workbench/.render-tmp/` and deletes it when
done, so a Workbench export, `render-commercials.mjs` and `verify-presets.mjs` can run at the same time. Start
the second one after the first shows render progress: each script first refreshes the generated card index and the
links in `public/`, which a render reads while it starts. Folders left behind by a killed render are removed after
24 hours.

**A render does not touch its output until it is finished** (`workbench/scripts/render-output.mjs`, Phase 3A.1).
Every render works in a folder of its own beside its output, named `<output>-rendering/` (for example
`alds/out/projects/alds-zero-can-spin.mp4-rendering/`). Its settings file, the video being encoded and its contact
sheet are written there. The finished file or frame folder gets its final name only after the render and the audio
start correction have succeeded. This holds for Workbench exports, `render-project.mjs`, `render-commercials.mjs`
and `verify-presets.mjs`:

- A render that fails, is refused a render slot or is interrupted leaves the previous MP4, PNG sequence and
  contact sheet exactly as they were. In the Workbench's `exports/` folder a failed export leaves no file at all.
- A second render of the same output is refused while the first is running. The message names the other render,
  its project file and its process. Renders of different outputs still run side by side.
- After Ctrl-C, `render-project.mjs` removes its working folder at once. After a crash or a killed process the
  folder stays until the next render into the same output folder removes it (its process is gone). A folder held
  from another computer, on a shared drive, is never removed automatically; the message says which folder to
  delete once you know that render is gone.
- While a render runs, the previous output and the new one exist together. Replacing a large PNG sequence
  therefore needs disk room for both for a moment. Publishing is a rename, so nothing is copied and it takes no
  measurable time.
- If the previous output cannot be replaced because another program has it open (a player on Windows), it is
  left as it is and the finished render is kept beside it as `<name>.new.mp4` (a frame folder: `<name>.new`).
  If that name is taken, the next free one is used: `<name>.new-2.mp4`, `<name>.new-3.mp4` and so on. A file or
  folder that is already there is never deleted or written over, and the message names the one that was
  written.

`render-project.mjs` names its output after the project file. Two files called `promo.json` in different folders
therefore share one output: rendered one after the other, the second replaces the first; started together, the
second is refused. Give one of them its own output with `--name=client-b-promo`. A ProRes render now writes its
contact sheet to `<name>-sheet-alpha.jpg`, so it no longer replaces the MP4's `<name>-sheet.jpg`.

One limit comes from Remotion's command line (4.0.484): it will not write a PNG sequence into a folder whose full
path contains a dot. `render-project.mjs` now says so before it renders. If the dot is in the project's file name,
`--name=` solves it. If it is in the path of the checkout (a Windows user folder such as `C:\Users\first.last\`),
export the sequence from the Workbench, which passes a short relative path, or use `--format=prores`.

**Upstream cards in another frame size** (for example a 16:9 shot in a 9:16 project) are drawn exactly as before
this library was added. To letterbox or crop one, select the clip and set **Fit in frame** to *Fit inside*,
*Fill* or *Stretch*. *Original (as before)* is the default.

## WebGL render policy

Label-Wrap Pack Shot draws with WebGL, which uses much more memory per browser tab than the other presets. On the
reference Windows PC a WebGL render split across several tabs peaked at 1.6–2.5 GB, and multi-tab output could
differ run to run by 1/255 on a few pixels, while one-tab renders repeated exactly. So
(`workbench/scripts/render-slots.mjs`):

- A project or commercial that contains a WebGL preset renders in **one browser tab**. Set
  `ALDS_WEBGL_CONCURRENCY=2` before starting the dev server or script to allow two (never more). Projects
  without WebGL keep their normal tab count.
- A WebGL render starts only when no other render is running, and nothing else starts while it runs. Renders
  without WebGL may still run side by side, as before.
- This covers Workbench exports, `render-commercials.mjs`, `verify-presets.mjs` and `verify-pilot-exports.mjs`,
  from every checkout of this repository on the machine (one registry per Windows user, in the system temp
  folder; `ALDS_RENDER_SLOTS_DIR` moves it). Renders started directly with the Remotion CLI or from Remotion
  Studio are **not** tracked.
- When the Workbench is busy, **Export video** answers at once with the reason, for example *"Another render is
  running: … Start it again when that one has finished."* Command-line scripts wait for their turn instead (up to
  30 minutes; `ALDS_RENDER_SLOT_WAIT_SECONDS` changes that) and print what they are waiting for.
- A render that was killed leaves an entry that the next render removes (its process is gone).

The renderer uses Chrome's ANGLE backend (Direct3D 11 on Windows), the same setting as upstream. No browser
security setting or software-GL flag is changed. If WebGL is unavailable, the export stops with a plain message.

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
| `reference` | **Not a preset.** A link to someone else's published work in the **References** sub-tab (Phase 2A): searchable by category, status, pilot and prompt availability, text and links only, nothing loads until you click. See `alds/docs/REFERENCES.md` |

The WebGL feasibility probe (Phase 2B) in `alds/experiments/webgl-feasibility/` is a disposable test, not a
preset; it is hidden from the library. See its README. The render policy above treats it as a WebGL card too.

## Command line

Run from the repository root after `npm install` in `workbench/`:

```bash
node alds/scripts/render-commercials.mjs
```

renders all six demos to `alds/out/commercials/<id>.mp4` with a contact sheet (pass `tote`, `power-puck`,
`studio-service`, `sneaker-foam`, `querra-analytics` or `wavelet-sparkling` for one, `--scale=0.5` for a draft).

```bash
node alds/scripts/verify-presets.mjs
```

renders every preset at 1080×1920, checks it and updates `alds/catalog/verification.json`.

```bash
node alds/scripts/render-project.mjs alds/projects/alds-zero-can-spin.json
```

renders a saved project file (the JSON from **Export JSON**, or one in `alds/projects/`) with the same settings as
the Workbench export, to `alds/out/projects/`. Add `--format=prores`, `--format=png-seq` or `--format=still
--frame=59` for the other export formats and `--scale=0.5` for a draft. It checks the project's sound, video and
image files first and names any that are missing. The output is named after the project file; `--name=<name>`
gives it another name ([what a render leaves on disk](#export)).

```bash
node alds/scripts/verify-audio-sync.mjs
```

measures where sound lands in MP4 and ProRes exports with a click-and-flash test and writes
`alds/catalog/audio-sync.json` (about 20 s; needs ffmpeg). Run it after changing the Remotion version; see
[sound and picture in MP4 exports](#alds-zero-sound-and-hit-effect).

```bash
npm --prefix workbench run test:alds
```

checks preset schemas, brand validation, that every demo clip, field and image exists (the ALDS zero project
file included, with its sound files and their timing), the sound effects kit, the audio-start correction and
project-file reading.

```bash
python3 alds/scripts/build-sfx.py
```

regenerates the ALDS zero sound effects from the project's timing (needs numpy; see
[ALDS zero sound and hit effect](#alds-zero-sound-and-hit-effect)).

```bash
node alds/scripts/make-sfx.mjs "a paper slide" --name card-slide
```

makes a sound effect for the Sound tab (needs uv); see [Sound effects](#sound-effects).

```bash
node alds/scripts/verify-pilot-exports.mjs --workbench http://localhost:5198 --matrix --measure --concurrency-check
```

checks the three Phase 2C presets end to end with the dev server running: every export format at every frame
size through the Workbench, WebGL memory and repeatability, and the render policy above. About 15 minutes;
results in `alds/out/pilot-exports/<time>/summary.md`.

Remotion Studio (`cd workbench && npm run studio`) also lists each preset and each demo as `ALDS-<id>`
(`ALDS-tote`, `ALDS-wavelet-sparkling`, …).

**Offline / sandboxed machines.** Remotion downloads a headless Chrome on first render. Where that is blocked,
point it at a local `chrome-headless-shell` (used by the CLI, Studio and the editor's export):

```bash
export REMOTION_BROWSER_EXECUTABLE=/path/to/chrome-headless-shell
```

## Reusable scenes (Phase 3B.0, technical proof)

A **scene** is a short commercial sequence kept once in `alds/scenes/<id>.scene.json` and used by reference from
any project: ordinary tracks and clips, plus named parameters, named events and sound cues. Status: **proof,
verified on Linux only**. Scenes render from the command line; since Phase 3B.1A the editor opens, previews,
saves and exports projects that use them ([next section](#scenes-in-the-workbench-phase-3b1a)), and since Phase
3B.1B it customizes, moves and removes them ([the section after](#customizing-scenes-in-the-workbench-phase-3b1b)),
and since Phase 3B.1C it lists, adds, duplicates and names them, starting from an empty commercial
([the section after that](#building-a-commercial-from-scenes-in-the-workbench-phase-3b1c)).
Measurements and limits are in [docs/PHASE-3B-SCENE-PROOF.md](docs/PHASE-3B-SCENE-PROOF.md).

| Scene | What it is | Parameters |
|---|---|---|
| `alds-can-spin` | The ALDS zero can spin (4 s): spin, push-in, impact, splash, glints, 7 sounds | label artwork, 6 colours, spin amount and duration, zoom amount, turning point and hold, impact offset, splash intensity, glint timing |
| `alds-hook-reveal` | Headline hook cut into a product reveal (8 s), 2 kit sounds | texts, product image, close-up point, counted figure |

A project uses a scene through an instance. The project file keeps the reference and the values that differ from
the scene's defaults, never a copy of the clips:

```json
{
  "name": "Two cans",
  "fps": 30, "width": 1080, "height": 1920, "background": "#0C0D0B",
  "tracks": [],
  "scenes": [
    { "id": "zero", "scene": "alds-can-spin", "sceneVersion": 1 },
    { "id": "yuzu", "scene": "alds-can-spin", "sceneVersion": 1, "start": 120,
      "parameters": { "labelArt": "alds/demo/label-wrap/sparkling-yuzu-can.svg", "bodyColor": "#F5F1E4", "spinTurns": -1 } }
  ]
}
```

```bash
node alds/scripts/resolve-scenes.mjs --list
```

```bash
node alds/scripts/resolve-scenes.mjs alds/projects/scenes/proof-c-two-scenes.json
```

```bash
node alds/scripts/render-project.mjs alds/projects/scenes/proof-c-two-scenes.json
```

The first lists the scenes with their parameters and ranges. The second prints, without rendering, the frame of
every named event and where every sound lands. The third renders; it writes `<name>-scenes.json` next to the MP4
with the same facts.

- **Timing.** Events (`impact`, `pull-back`, `glint-1` …) are worked out from the parameters. The picture's hit
  and the sound clips are placed on the same events, so moving the zoom's turning point moves the hit and the
  start of every sound placed on a moved event (five of the seven; the water bed and the spin whoosh start with
  the scene and stay). Where a clip starts and whether the sound still fits inside are separate questions; the
  next point is about the second.
- **Sound.** Each cue names a sound file, the event it belongs to and the point inside the file that belongs on
  that event. When a changed timing no longer fits a file (the ALDS zero stems were made for one timing), the
  render says so per sound: *approximate* (it starts on its event; its inner shape is from the old timing) or a
  refusal when moving the file cannot fix it. `"sound": "regenerate"` on the instance has the seven stems made
  again for the new timing (needs Python 3 with NumPy); they go into the render's own copy of `public/`, never
  over the committed files.
- **Checks.** An unknown scene, an unsupported version, a missing or out-of-range value, a missing or changed
  file, a duplicate id, or a scene inside a scene stops the render before it starts, with the reason.
- **One-way conversion.** `resolve-scenes.mjs <project> --out=<file>` writes an ordinary project whose clips
  can all be edited; the result no longer follows the scene.

## Scenes in the Workbench (Phase 3B.1A)

Status: **open, preview, play, save, reopen and export work**. (Phase 3B.1B then made the settings, the position
and the removal of a scene editable; what follows about a "locked" block now means the inside of a scene: its
layers cannot be trimmed, split or edited one by one.) Verified on Linux in a real
browser (development server and production build). Not verified on Windows or macOS. What was measured and what
is still missing is in [docs/PHASE-3B1A-WORKBENCH-SCENES.md](docs/PHASE-3B1A-WORKBENCH-SCENES.md).

- **Open.** Import takes a project with scenes, a project without, or a mix (`alds/projects/scenes/` has six
  proof projects and `mixed-scene-and-clips.json`). Before the current project is replaced, the file's scenes
  are checked: scene and version, settings and their ranges, ids, frame size, cards, and that the artwork and
  sound files they need are on the server. A file that fails changes nothing and the message names the scene
  instance and the reason.
- **What is kept.** The editor holds the project as it is written: the references. The clips they resolve to
  are worked out for the preview and are never saved, exported as JSON or put in the undo history.
- **Timeline.** Each instance is one locked block in a *Scenes* row below the project's own tracks: scene name,
  instance id, start frame, length and a warning badge. Click it to see its events, settings and sound status
  in the inspector (read-only). The project's own clips are edited as always. The frame size of a project with
  scenes cannot be changed.
- **Sound status.** Five separate statements per instance: where the files come from, where the clips sit,
  whether the inside of each file still fits the picture, how the files were mixed, and whether anyone listened.
  A retimed scene on its shipped files shows, for example, *6 sound effects use approximate timing. Regenerate
  audio for the updated animation.* No sound in this library is marked as approved by a listener.
- **Sound that has to be made again.** A project whose instance says `"sound": "regenerate"` opens as a labelled
  picture-only preview. The editor does not make sound, so exporting it as MP4 or ProRes is refused with this
  command (a single frame or a PNG sequence can still be exported):

```bash
node alds/scripts/render-project.mjs <the exported file>.json
```

- **Export.** The Export button sends the project as written; the export server resolves the scenes itself with
  the same functions and checks as `render-project.mjs`, then runs the existing export (one browser tab for a
  3D scene, the output published only when complete, the MP4 sound-start correction).
- **A saved project that no longer opens** (for example a scene that was removed): the editor starts with the
  demo project, says why, keeps the saved text and offers it as a download. Nothing is saved over the only copy.
- **Scene versions.** A reference keeps the version it names; it is never moved to a newer one. A reference
  without a version gets the library's version written in when it is opened, and the editor says so.

The browser check that was used, for another machine (it needs Playwright, which this repository does not
install; start the editor first and pass its address):

```bash
node workbench/scripts/verify-scenes-browser.mjs --url=http://127.0.0.1:5173 --out=scene-browser-check
```

## Customizing scenes in the Workbench (Phase 3B.1B)

Status: **settings, artwork, position, removal, reset and undo work in the editor**. Verified on Linux in a real
browser. Not verified on Windows or macOS; no sound was listened to. Measurements and limits are in
[docs/PHASE-3B1B-SCENE-CUSTOMIZATION.md](docs/PHASE-3B1B-SCENE-CUSTOMIZATION.md).

- **Settings.** Click a scene block: the panel on the right lists the scene's settings in groups (for the can:
  Product, Colors, Background, Rotation, Camera, Impact and effects, Sound status). Sliders with a number field,
  color pickers with a `#RRGGBB` field, text fields, an artwork picker. The controls are built from the scene
  file, so a new scene gets its panel without new interface code. The preview follows while you drag.
- **Artwork.** Pick from the picture list or upload a file (uploading needs the development server). A file that
  is not a picture is refused and the previous artwork stays. An uploaded picture is a local file in
  `workbench/public/uploads` (not in Git): a saved project that uses it needs that file on another computer.
- **When a timing does not fit the sound.** The strip under each slider shows which values fit the scene's
  sound, which make it approximate, which need new sound and which are not possible. A value that needs new
  sound is not applied; *Preview the picture without its sound* applies it as a picture-only preview, and a film
  with sound is then not exported until the sound is made by a command-line render or the timing is put back.
  The editor never makes sound itself.
- **Timeline.** Drag a block to move the scene (it snaps to the start, the playhead and other blocks; Alt turns
  snapping off; Esc cancels), or type its start frame or time. *Remove scene*, Delete or Backspace takes the
  selected scene out of the project; the scene file and its assets stay.
- **Reset and undo.** Each changed setting has a Reset; *Reset all settings* clears them all and keeps the
  position and the sound choice. A value equal to the scene's own is not stored. One finished gesture is one
  undo step.
- **Not there yet.** Turning a scene into ordinary clips inside the editor, trimming or editing one layer of a
  scene, making sound from the editor. (Adding and duplicating a scene and a scene browser came with Phase
  3B.1C, [next section](#building-a-commercial-from-scenes-in-the-workbench-phase-3b1c).)

The browser check for this phase (same requirements as the one above; add `--static` for a production build):

```bash
node workbench/scripts/verify-scene-editing-browser.mjs --url=http://127.0.0.1:5173 --out=scene-editing-check
```

## Building a commercial from scenes in the Workbench (Phase 3B.1C)

Status: **a commercial can be started empty, assembled from library scenes, saved and exported without a
prepared project file**. Verified on Linux in a real browser. Not verified on Windows or macOS; no film was
watched or listened to by a person. Measurements and limits are in
[docs/PHASE-3B1C-SCENE-LIBRARY.md](docs/PHASE-3B1C-SCENE-LIBRARY.md).

- **New commercial** (top bar). An empty 1080×1920, 30 fps project. If the current project has clips, scenes
  or brand changes, the editor asks first and offers *Export project JSON*; Cancel keeps everything, and Undo
  brings the old project back afterwards. Uploaded pictures, sound files and earlier exports are not touched.
- **Scenes** (ALDS tab → Scenes). Every scene file in `alds/scenes/` is listed with a still, its length, frame
  size, what can be changed, how many sounds it brings and whether it covers the frame. The list is generated
  from the scene files (`alds/scripts/gen-scene-index.mjs`), so a new scene file appears without interface code.
  Its still comes from the scene itself:

```bash
node alds/scripts/render-scene-stills.mjs
```

- **Preview before adding.** Click a still: the scene plays on its own in the preview, with the project, the
  undo history and the playhead left as they are. Sound plays only after Play is pressed.
- **Adding.** *Add to end* puts the scene on the first frame after the last content (not after the editor's
  padding). *Insert at playhead* and dragging a still onto the Scenes row put it where you say; if it overlaps
  another scene the editor says which one and moves nothing. A scene made for another frame size or frame rate
  is not added, and the reason is given.
- **Duplicating.** *Duplicate scene* in the panel, the timeline's Duplicate button, or Ctrl+D / Command+D. The
  copy has its own id and its own settings, goes right after the original, or to the end of the commercial when
  that place is taken, and the editor says where it went.
- **Names.** Each scene in a project can be given a name (panel → Name). The name is shown on the block; the
  id, which the file uses, does not change. Project files without names open as before.
- **Length.** The timeline shows *Commercial 16.00 s · 480 frames* (what will be exported) next to how many
  seconds the editor shows, and marks the end of the content.
- **Not there yet.** More scenes than the two, an end card scene, moving later scenes automatically when one is
  inserted, scenes in 16:9 or 1:1, sound made inside the editor, a project file that carries its uploaded
  pictures with it.

The browser check for this phase (same requirements as the ones above; add `--static` for a production build).
With `--assemble --art=<folder> --export` it also builds and exports the three-scene demonstration of the
report; the folder must hold the demonstration's two pictures, which are not in the repository:

```bash
node workbench/scripts/verify-scene-library-browser.mjs --url=http://127.0.0.1:5173 --out=scene-library-check
```

## Windows

**Partly verified on Windows.** The records in `alds/catalog/verification.json` show the first 14 presets rendered
on a Windows 11 PC (Ryzen 7 5700G, Radeon integrated graphics through ANGLE / Direct3D 11). Everything added
since then (Water Drip, Impact Splash FX, the ALDS zero project, the sound scripts, the Phase 3A export and
project-file changes, and the Phase 3A.1 output protection) was run on Linux only. The first check on the PC is
described in the [Phase 3A assessment](docs/PHASE-3A-ASSESSMENT.md), section 11.7: a separate clone, and
`--no-write` so no record changes until the results are reviewed. The Workbench relies on symbolic
links (`workbench/alds-lib`, `workbench/demosrc` in Git, and five links `npm ci` creates under
`workbench/public/`), so Windows needs a one-time setup first:

1. Turn on **Developer Mode** (Settings → System → For developers; on older Windows 11 builds, Privacy & security →
   For developers). It lets Git and Node create symbolic links without administrator rights.
2. Install Git for Windows, Node.js 22 and ffmpeg.
3. Clone into a plain local folder such as `C:\dev`. Avoid folders synced by OneDrive (Desktop, Documents).
4. Clone with links turned on:

```powershell
git clone -c core.symlinks=true https://github.com/alds-stack/ALDS-Commercial-Motion-Library.git C:\dev\ALDS-Commercial-Motion-Library
```

To check the links after `npm ci` in `workbench`, this should list five `SymbolicLink` rows (`cardpreviews`,
`bgmlib`, `alds`, `legacy-textures`, `textures\live`):

```powershell
Get-ChildItem public, public\textures -Force | Where-Object LinkType | Select-Object FullName, LinkType, Target
```

**Caution:** in Windows PowerShell 5.1, do not delete a single link folder with `Remove-Item -Recurse`; it can
delete the contents of the folder the link points to. To start over, delete the whole clone folder in File
Explorer. All links point inside the clone.

## Move a project to another machine

A project file (**Export JSON**) holds no absolute paths or drive letters, and it carries its own brand settings.
Three things do not travel inside it:

| What | Where it lives | How to move it |
|---|---|---|
| Uploaded images | `workbench/public/uploads/` | Copy the folder (below) |
| Saved client profiles | This browser | Brand panel → **Export JSON** / **Import JSON**. Only needed to reuse a profile in new projects |
| Cards from a linked film project | The machine's `proj` link | Link the same film project on both machines. **Import** lists the cards this library does not have; those clips stay on the timeline and draw nothing, in the preview and in exports |

1. On both machines, be on the same commit (`git rev-parse --short HEAD`); pull and run `npm ci` in `workbench`
   if needed.
2. In the Workbench, **Export JSON** (top bar).
3. Zip the uploads from the repository folder. Windows (built-in `tar`; it writes forward slashes, unlike
   `Compress-Archive` in PowerShell 5.1):

```powershell
tar -a -cf $HOME\Desktop\alds-uploads.zip -C workbench\public uploads
```

   macOS (`COPYFILE_DISABLE=1` keeps hidden `._` files out of the zip):

```bash
COPYFILE_DISABLE=1 tar -a -cf ~/Desktop/alds-uploads.zip -C workbench/public uploads
```

4. On the other machine, from the repository folder. macOS:

```bash
tar -xf ~/Downloads/alds-uploads.zip -C workbench/public
```

   Windows:

```powershell
tar -xf $HOME\Downloads\alds-uploads.zip -C workbench\public
```

5. In the Workbench, export the current project first if you need it, then **Import** the JSON file. Import
   replaces the current project (Ctrl+Z restores it until you reload). A file the editor cannot draw is refused
   with the reason and changes nothing: one without `width`, `height` and `fps`, or with a clip that has no
   `cardId`, `start` or `duration`. A hand-written file may leave out a clip's `inOffset`, `speed`, `opacity`,
   `scale`, `x`, `y` and `props`; they open as 0, 1, 1, 1, 0, 0 and empty.
6. Play it through: there should be no *Missing image* slots and no empty stretches. Delete any `__MACOSX` folder
   or `._` files that appear in `workbench/public`.

These archive commands were not run on Windows or macOS for this guide.

## Limitations

- **Upstream shots are 16:9 and fixed-content.** In a 9:16 project they are drawn as before unless you choose a
  clip *Fit*; their text and images cannot be edited without porting them like the ALDS presets.
- **Layout issues at some frame sizes** (all predate the PR #1 fixes): Offer + CTA is not usable at 4:5, and
  several presets put a line of text in the bottom caption zone at some sizes. See
  [docs/FORMATS.md](docs/FORMATS.md).
- **Centred text in Kinetic Headline and Behind-Subject's kicker** is centred between the asymmetric vertical
  safe margins, so it sits about 3.5 % left of the frame centre in 9:16. Other centred text boxes use equal
  margins.
- **Click to play** (deferred): while *Edit on canvas* is on (the default), clicking the preview selects an
  element instead of playing. Space and the Play button still play. No effect on projects or exports.
- **Translations** (deferred): the Chinese and Russian interfaces show some ALDS labels in English. No effect on
  exports.
- **No automatic segmentation** for behind-subject type; a cutout or mask is required.
- **No music is included, and the six demo commercials are silent.** Sound effects are in the ALDS zero spot and
  in the effects kit ([Sound effects](#sound-effects)). The kit was measured and export-checked but not listened
  to here, and `make-sfx.mjs` has run on Linux only. Add licensed audio from the Sound tab; check
  `assets/audio/ATTRIBUTION.md` before using upstream BGM in client work.
- **ALDS zero sound**: timed to this project's motion. After changing the spin, zoom, hit or glint timing, run
  `build-sfx.py` again; moving or trimming a clip in the timeline does not retime its sound. The script is written
  for this spot (one Label-Wrap can clip and one Impact Splash FX clip), not as a general sound designer. The mix
  was checked by measurement only (loudness, peaks, spectrum, timing, a phone-speaker filter), not by ear: listen on
  a phone speaker and on headphones before a client delivery. The can-open and fizz are implied; the can does not
  visibly open. MP4 exports have their audio start corrected after the render
  ([how, and what was measured](#alds-zero-sound-and-hit-effect)).
- **Impact Splash FX**: the product box is set by hand and does not track the product, and the glints sit at fixed
  points of that box rather than where light falls on the 3D can. The droplets are drawn, not simulated, and the
  layer composites normally (no additive blending).
- **Fonts**: the brand panel offers the six bundled OFL families. Adding another means dropping a WOFF2 into
  `alds/public/fonts/` and registering it in `alds/src/fonts.ts`.
- **Uploads** need the dev server (`npm run dev`); a static build of the editor cannot upload or export.
- **Client profiles** saved in the browser stay in that browser; export them as JSON to share.
- **MP4 encode settings**: exports use Remotion's default H.264 settings, unchanged from upstream. Measured on four
  exports in Phase 3A: High profile, full-range `yuvj420p`, AAC at about 317 kb/s, few keyframes (one in the
  4-second ALDS zero file; four in the 20-second tote demo, up to 4.7 s apart), video peaks of 1.3 to 7.7 Mb/s,
  index at the start of the file. Frames looked correct here; playback on a phone and import into third-party
  editors were not tested. Another project made with the same defaults recorded a file that would not play on a
  phone; see [the assessment](docs/PHASE-3A-ASSESSMENT.md#10-outstanding-risks-and-decisions).
- **Audio start correction**: measured on Linux only, with two ffmpeg decoders. It has not been run on Windows or
  checked in a player that ignores MP4 edit lists (there the sound would still be 43 ms late, as before), and
  nothing was judged by ear. Details: [Sound and picture in MP4 exports](#alds-zero-sound-and-hit-effect).
- **`render-project.mjs`** renders what the file says. A clip whose card this library does not have draws nothing
  and the script does not mention it (Import in the editor lists such clips). It reports size, codec and frame
  count; it does not check transparency.
- **Keep the terminal quiet during an export.** A command that rebuilds the card index (`npm run test:alds`,
  `test:legacy`, the render and sound scripts) makes the open editor reload, and the top bar then loses the
  running export's progress and its download link. The export itself finishes; the file is in
  `workbench/exports/`.
- **Project files**: Import refuses a file it cannot draw and names cards it does not have, but it does not check
  that media files exist (Export does), and it does not convert projects written for other tools.
- **Editors**: imports into Premiere, Resolve, Final Cut and CapCut were not tested in this environment.
- **Remotion license**: companies above Remotion's size threshold need a Remotion company license.
- The first 11 presets were developed and format-checked on Linux (headless Chromium, software WebGL). The
  Phase 2C presets, the `verification.json` entries of the first 14 presets and the six demos were rendered on
  Windows 11 (AMD Radeon integrated GPU, ANGLE / Direct3D 11). The Water Drip and Impact Splash FX entries and the
  ALDS zero renders were made on Linux (headless Chromium, SwiftShader) and have not been rendered on Windows.
  Nothing in Phase 3A (the audio start correction, the project file checks, `render-project.mjs`) was run on
  Windows.
  macOS has not been checked for this library; the upstream project is primarily tested on macOS. See
  [Windows](#windows).
- **Dual-Layer Reveal**: not listed for 16:9 (full-frame portrait art crops). *Wipe stops at* applies to the wipe
  only. With *Text depth: between* and text at the top, a tall layer B can cover the headline; check the frame.
  Alpha exports are opaque because both layers fill the frame.
- **Screenshot Feature Tour**: focus boxes are set with % sliders (no drawing on the canvas). Raster screenshots
  soften above about 1.5× zoom; use a large or vector screenshot for close stops. In the *Phone* frame the camera
  cutout covers the top centre of the screenshot.
- **Label-Wrap Pack Shot**: straight cylinders only (no bottles, tapers, imported or image-generated 3D). The
  shadow is a soft contact shadow, not a cast shadow. The demo labels' small print uses system fonts, so it can
  differ slightly between machines. WebGL renders are slower and use one browser tab (see
  [WebGL render policy](#webgl-render-policy)).
- **Zoom move**: with Label-Wrap's text on, a large zoom can push the package into the text block, which does not
  move. The Brand Stage that Label-Wrap draws with *Draw background* on does not zoom (the floor light under the
  package does). Each clip has its own zoom fields: give every clip that should move together the same move,
  turning point and hold.
- **Water Drip Background**: drawn water, not a fluid simulation. Drops follow set paths, do not merge or react
  to the product in front, and the water is on the glass only (nothing wet on the product itself). Running drops
  repeat with a new path every 6.5–9.5 s (at speed 1). Alpha exports are opaque because the backdrop fills the
  frame.
- **Render policy scope**: only renders started by the Workbench or the ALDS scripts are coordinated; a raw
  Remotion CLI or Studio render can still overlap a WebGL render. The policy is per Windows user account.
- `verify-presets.mjs` rewrites `alds/catalog/verification.json`; use `--no-write` for a check that changes no
  files.

## Licenses

See [NOTICE.md](NOTICE.md). Code: Apache-2.0 (as upstream). Fonts: SIL OFL 1.1. Placeholder art: original to this
repository. ALDS zero sound effects: synthesised by `alds/scripts/build-sfx.py`, original to this repository
(Apache-2.0). Sound effects kit: made with earshot (MIT) from CC0 recordings, free to use. huashu-motion and
claude-motion were studied as references only; none of their code, assets, fonts or
music are included.
