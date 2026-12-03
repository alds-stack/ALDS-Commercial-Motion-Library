# Upstream inventory (video-shotcraft, checked 2026-11-04)

What already existed, and what it can and cannot do for 9:16 commercials. This decided which pieces became
ALDS presets and which stay "preview" entries in the catalog.

| Layer | Count | Where | Runs in the Workbench viewer? | Content-editable? | 9:16? |
|---|---|---|---|---|---|
| Recipe cards | 124 | `references/shots/<category>/<card>.md` | n/a (documents) | n/a | n/a |
| Demo components | 152 `.tsx` (150 registered) | `demos/<category>/<card>/` | Yes, all 150 registered by `workbench/scripts/gen-index.mjs`; `ClipCardLooping` needs real MP4 material and `VerticalTicker` is a helper, so both are skipped | No: constant-driven, empty schema (timing, speed, layer only) | No: all are laid out for 1920×1080 |
| Gallery previews | 150 MP4 + 54 posters | `gallery/` (MP4s live on the upstream `gallery-media` release, not in git) | n/a | n/a | No |
| Workbench native cards | 4 | `workbench/src/cards/` (text, Ink Press title card, caption strip, flash) | Yes | Yes (schema) | Partly: drawn for 1920×1080 |
| Production template | 1 film | `template/` | Yes, through `workbench.ts` manifest | Yes (scene props) | No |

Every recipe card has a runnable demo (`clipcard-looping` is the one demo folder with no recipe card). No upstream
demo reads the frame size for its layout (8 of 152 call `useVideoConfig`), so none re-flows to 9:16.

## Consequences for the ALDS catalog

- **Upstream demos are listed as `recipe` + `preview`**, never `editable`: they play in the viewer and can be
  retimed, layered and (new) fitted into a 9:16 frame with the clip's *Fit* option, but their text and images
  are constants.
- **ALDS presets port the choreography of specific upstream recipes** into new, responsive, schema-driven
  components (`alds/src/presets/`), recording the source in each preset's `basedOn`:

| ALDS preset | Upstream recipe it ports |
|---|---|
| Kinetic Headline | `typography/type-entrance-moves` (mask rise), `opening/spotlight-hero-card` (marker bar) |
| Behind-Subject Type | `opening/text-as-mask` (type and product sharing one image) |
| Spotlight Reveal | `opening/spotlight-hero-card` |
| Crane Reveal | `opening/crane-rise-reveal` |
| Leader-Line Callouts | `effects/scanline-annotate-focus` |
| Premium End Card | `outro/logo-shrink-wordmark-lockup` |
| Brand Band Wipe | `transition/wipe-transitions` |
| Iris Punch | `transition/circle-match-iris` |
| Detail Loupe, Offer + CTA, Brand Stage | new (no suitable upstream component) |

- 13 upstream demos are curated next to the presets (`alds/catalog/upstream-curated.json`): the originals of
  the ported recipes plus a few related typography, callout, end-card and transition shots.
