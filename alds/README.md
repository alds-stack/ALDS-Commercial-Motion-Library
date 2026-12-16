# ALDS Commercial Motion Library

A focused workspace for short-form product commercials (1080×1920, 30 fps), built inside the existing
**video-shotcraft Motion Workbench**. Nothing upstream was rebuilt: the same timeline, inspector, Remotion preview
and export pipeline now have an **ALDS** tab with curated, brand-aware presets, client brand profiles, six
complete demo commercials, on-canvas editing and more export formats.

![ALDS workspace](docs/evidence/workspace.png)

- [What you get](#what-you-get) · [Install and launch](#install-and-launch) · [Edit a commercial](#edit-a-commercial)
- [Brand profiles](#brand-profiles) · [Replace images and logos](#replace-the-product-image-and-logo)
- [Behind-subject type](#behind-subject-type-needs-your-cutout) · [Phase 2C presets](#phase-2c-presets) ·
  [Sound effects](#sound-effects) · [Export](#export) · [WebGL render policy](#webgl-render-policy) · [Use exports in other editors](#use-exports-in-other-editors)
- [Status labels](#status-labels) · [Command line](#command-line) · [Windows](#windows) ·
  [Move a project to another machine](#move-a-project-to-another-machine) · [Limitations](#limitations) ·
  [Licenses](#licenses)

## What you get

**14 ALDS presets** (in `alds/src/presets/`), each a Remotion component whose text, images, colours, timing,
easing and position are inspector fields. The first 11 lay themselves out for 9:16, 16:9 and 1:1, and 7 of them
also for 4:5; the three Phase 2C presets list their own formats below. [docs/FORMATS.md](docs/FORMATS.md) shows
what each frame size looked like when checked, including known layout issues.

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
angle, length, easing), float, tilt, product size, dolly-in and camera angle are fields. The label should be a
wrap-around image: about 2.05 : 1 for the standard 330 ml can (see the field's hint for other shapes); *Label fit*
*Auto* wraps it as is when the ratio is close and otherwise fits it without stretching. Turn off *Draw background*
for a transparent export (PNG sequence or ProRes 4444). Arbitrary 3D models, bottles and image-to-3D are not
supported.

If WebGL cannot start, the label cannot be loaded, the WebGL context is lost, or the can is missing from a rendered
frame, the export stops with a plain message instead of writing blank frames (for example *"Label-Wrap Pack Shot
needs WebGL, and this browser could not start it…"*).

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
| `type` | a mechanical key pressed softly | typed text | 9 f | 0 f |
| `shutter` | a camera shutter | a snapshot, a confirmation | 11 f | 3 f |
| `hit` | a stick swung into a heavy bag dropped | under a headline | 14 f | 7 f |
| `impact` | a car door with the bag under it | a hard landing | 16 f | 8 f |
| `drop` | a heavy bag on a deep thud | the beat after a stop | 7 f | 1 f |
| `riser` | a breath of air growing to a cut | the build before a reveal | 45 f | 44 f |
| `swell` | a slam played backwards | into a reveal | 36 f | 35 f |
| `glint` | a sword drawn, only its edge | a highlight or shine | 11 f | 6 f |
| `success` | a click | a confirmed action | 9 f | 0 f |
| `sting` | air played backwards into a low hit | a short reveal | 24 f | 20 f |
| `logo` | a heavy bag dropped, low and short | under the logo | 14 f | 9 f |

Lengths and *Loudest at* are frames at 30 fps.

**Landing a sound on a frame.** A sound's loudest moment comes some frames after the clip starts (last column), and
the exported MP4 plays sound about 43 ms (1.3 frames) later than the timeline shows. That delay was measured on
this pipeline; [references/sound-design.md](../references/sound-design.md) §4.6 explains where it comes from. To land a sound on frame F, start its
clip at F − *Loudest at* − 1. Example: `hit` under a headline that lands on frame 30 starts at frame 22.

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

Each render copies `workbench/public/` into its own folder under `workbench/.render-tmp/` and deletes it when
done, so a Workbench export, `render-commercials.mjs` and `verify-presets.mjs` can run at the same time. Start
the second one after the first shows render progress: each script first refreshes the generated card index and the
links in `public/`, which a render reads while it starts. Folders left behind by a killed render are removed after
24 hours.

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
npm --prefix workbench run test:alds
```

checks preset schemas, brand validation, that every demo clip, field and image exists, and the sound effects kit.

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

## Windows

**Not yet verified on Windows.** Everything in this README was run on Linux. The Workbench relies on symbolic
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
| Cards from a linked film project | The machine's `proj` link | Link the same film project on both machines. A clip whose card is missing is skipped without a warning |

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
   replaces the current project (Ctrl+Z restores it until you reload).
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
- **The demos are silent and no music is included.** The effects kit ([Sound effects](#sound-effects)) was
  measured and export-checked but not listened to here, and `make-sfx.mjs` has run on Linux only. Check
  `assets/audio/ATTRIBUTION.md` before using upstream BGM in client work.
- **Fonts**: the brand panel offers the six bundled OFL families. Adding another means dropping a WOFF2 into
  `alds/public/fonts/` and registering it in `alds/src/fonts.ts`.
- **Uploads** need the dev server (`npm run dev`); a static build of the editor cannot upload or export.
- **Client profiles** saved in the browser stay in that browser; export them as JSON to share.
- **MP4 colour range**: exports use the upstream render settings (JPEG frames), and ffprobe reports `yuvj420p`.
  Playback looked correct in the frames checked here; it was not tested in third-party editors.
- **Editors**: imports into Premiere, Resolve, Final Cut and CapCut were not tested in this environment.
- **Remotion license**: companies above Remotion's size threshold need a Remotion company license.
- The first 11 presets were developed and format-checked on Linux (headless Chromium, software WebGL). The
  Phase 2C presets, the current `verification.json` (all 14 presets) and the six demos were rendered on Windows 11
  (AMD Radeon integrated GPU, ANGLE / Direct3D 11). macOS has not been checked for this library; the upstream
  project is primarily tested on macOS. See [Windows](#windows).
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
- **Render policy scope**: only renders started by the Workbench or the ALDS scripts are coordinated; a raw
  Remotion CLI or Studio render can still overlap a WebGL render. The policy is per Windows user account.
- `verify-presets.mjs` rewrites `alds/catalog/verification.json`; use `--no-write` for a check that changes no
  files.

## Licenses

See [NOTICE.md](NOTICE.md). Code: Apache-2.0 (as upstream). Fonts: SIL OFL 1.1. Sound effects: made with earshot
(MIT) from CC0 recordings, free to use. Placeholder art: original to this
repository. huashu-motion and claude-motion were studied as references only; none of their code, assets, fonts or
music are included.
