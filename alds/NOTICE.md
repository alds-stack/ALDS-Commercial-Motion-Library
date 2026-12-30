# ALDS Commercial Motion Library: notices and attribution

## Base project

This repository is built on **video-shotcraft** by Wei Yihao
(https://github.com/Vincentwei1021/video-shotcraft), licensed under Apache-2.0 (see the root `LICENSE`).
Its shot recipes, demos, gallery, Motion Workbench, template and asset credits are kept unchanged except
for the integration points marked `ALDS:` in `workbench/`. The ALDS additions (`alds/`, `workbench/src/alds/`,
`workbench/scripts/test-alds.mjs`, `docs/`) are contributed under the same Apache-2.0 license.

## Projects studied as references (no code, assets, fonts or music copied)

| Project | License | What was studied | What this repo contains |
|---|---|---|---|
| [alchaincyf/huashu-motion](https://github.com/alchaincyf/huashu-motion) | MIT (with a non-MIT cartoon character and third-party GSAP/font licenses) | Point-to-edit studio: click an element on the frame, double-click bound text to edit it in place, selection linked to its editable fields, scene strip | An independent implementation for the Remotion Player in `workbench/src/alds/CanvasEditor.tsx`. huashu-motion's GSAP/HTML renderer, runtime, templates, fonts, scores and character are **not** included or required. |
| [whaleyxbt/claude-motion](https://github.com/whaleyxbt/claude-motion) | MIT | `motion-design` and `review-loop` skills: named easing curves, spring feels, stagger / hold / exit timing numbers, safe area, one-accent rule, contact-sheet review | The numbers are re-applied as tokens in `alds/src/motion.ts` (written from scratch) and the review idea became `alds/scripts/verify-presets.mjs`. claude-motion's code, sound engine, sims pipeline and fonts are **not** included. |

## Bundled fonts

`alds/public/fonts/`: Inter, Space Grotesk, Playfair Display, Anton, JetBrains Mono and Montserrat, all under the
SIL Open Font License 1.1, taken unmodified from the Fontsource npm packages. Per-font copyright lines are in
`alds/public/fonts/LICENSES.md`; the license text is `alds/public/fonts/OFL.txt`.

## Artwork, brands and audio in the demos

- Product art, logos and marks in `alds/public/{products,brand,clients}` are original placeholder vectors drawn
  for this repository by `alds/scripts/build-placeholder-art.py`.
- The ALDS zero can label (`alds/public/demo/label-wrap/alds-zero-can.svg`) is original art drawn for this
  repository. Its lettering was set in the bundled OFL fonts Anton, Montserrat and Space Grotesk and converted to
  outlines; the "A" tile is the placeholder ALDS mark.
- "Tessel Goods", "Kilo Labs" and their products are fictional demo brands. The "ALDS Studio" mark is a
  placeholder; replace it with the real ALDS logo through the Brand panel.
- The six demo commercials ship **without music or sound effects**. Upstream BGM in `assets/audio/bgm` keeps its
  own terms (`assets/audio/ATTRIBUTION.md`); review them before using any track in a client export.
- The sound effects of the ALDS zero spot (`alds/public/audio/alds-zero/`) are synthesised from noise and sine
  waves by `alds/scripts/build-sfx.py`. No recordings, samples or sound libraries were used; the files are original
  to this repository and fall under its Apache-2.0 license.

## Sound effects (`alds/public/sfx`)

The WAV files in `alds/public/sfx/film/` were rendered by [earshot](https://github.com/Leonxlnx/earshot) 1.0.0
(MIT, © 2026 Leon Lin) at commit `7a7f7c5c70d4a763a1eca4b3666af7c77e313f97`, through
`alds/scripts/make-sfx.mjs`. earshot itself is **not** included in this repository: the script fetches it with uv
at that commit when someone runs it.

- earshot's licence section says everything it renders belongs to whoever rendered it, free for any use,
  commercial too, without credit.
- The sounds are computed from models of recordings released under CC0 or a public-domain dedication
  (BigSoundBank, CC0 uploads on Freesound, Kenney, VCSL, VSCO-2 CE, Karoryfer). earshot credits each recording in
  its `earshot/data/*/CREDITS.md` files. No recording and no file from earshot's repository is stored here.
- These terms were read from earshot's `LICENSE`, `README.md` and credits files at that commit.
- Checked again in Phase 3A (December 2026), from the package uv fetched at that commit:
  - its `LICENSE` is the MIT licence;
  - running `make-sfx.mjs` reproduced the 17 WAV files, `manifest.json` and `source.json` byte for byte;
  - every one of the 17 sounds was followed through earshot's source to the recording models it is built from,
    and all 943 entries in earshot's four credits files say CC0 or public domain; none names another licence;
  - BigSoundBank's licence page and one of its sound pages were opened and both say CC0.
  The Freesound and Kenney pages were not opened one by one. For those recordings the CC0 status rests on
  earshot's credits, which cite each page.

## Remotion

Rendering uses [Remotion](https://www.remotion.dev/), which has its own license: free for individuals and small
teams, while companies above Remotion's threshold need a company license. Check
https://github.com/remotion-dev/remotion/blob/main/LICENSE.md before producing client work commercially.

Read in Phase 3A from `LICENSE.md` at the pinned version's tag (v4.0.484): the free licence covers individuals,
for-profit organisations with up to three employees, and non-profits, and allows making videos commercially.
Anything larger needs the company licence. Remotion's terms can change between versions; read the file for the
version you install.

## External motion references (Phase 2A)

`alds/catalog/external-references.json` lists links to third-party videos and posts. It reuses facts
(creator handles, links, flags, dates) from the `data/videos.json` file of
[yihui-dev/awesome-opus5-5-videos](https://github.com/yihui-dev/awesome-opus5-5-videos) at commit
`92aee2f586ac0715cb3cbcb6384834f98a33383d`, which carries this notice:

> MIT License
>
> Copyright (c) 2026 yihui-dev
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
> associated documentation files (the "Software"), to deal in the Software without restriction, including
> without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
> following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial
> portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
> LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO
> EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
> IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE
> USE OR OTHER DEALINGS IN THE SOFTWARE.

The linked videos, posts, prompts and Skillry remakes belong to their creators and are **not** covered by
that licence or included here: no prompt text, media, posters or remake code is stored. Titles and notes
in the catalogue are ALDS's own words. Policy and flags: `alds/docs/REFERENCES.md`.
