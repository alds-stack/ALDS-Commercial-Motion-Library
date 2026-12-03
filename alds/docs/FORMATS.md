# Frame formats: what was checked

Every ALDS preset was rendered through the editor's `Main` composition at four frame sizes, three frames each
(roughly 35 %, 70 % and 90 % of the clip; 15 %, 50 % and 80 % for transitions), with **default content** and the
safe-zone guide drawn on top. This is a visual check on **Linux only** (headless Chromium, software WebGL). It
did not cover macOS or Windows, client content, long text in every field, or third-party players.

| Size | Pixels | Safe-zone guide used |
|---|---|---|
| 9:16 | 1080×1920 | top 12 %, bottom 22 %, left 6 %, right 13 % |
| 4:5 | 1080×1350 | same as 9:16 (counts as portrait: height > 1.2 × width) |
| 1:1 | 1080×1080 | 6 % on every side |
| 16:9 | 1920×1080 | 6 % on every side |

All 132 stills rendered without error. The table below is what the frames showed.

## Results

✓ = no layout problem seen at default content. ⚠ = renders, with the issue noted. ✗ = not usable at default
content. **Listed formats** is what the preset declares in `meta.formats`. The ALDS panel shows that list next to
each preset. It is a label: any preset can still be placed in any project size.

| Preset | 9:16 | 4:5 | 1:1 | 16:9 | Listed formats |
|---|---|---|---|---|---|
| Kinetic Headline | ✓ | ✓ | ✓ | ✓ | 9:16 4:5 16:9 1:1 |
| Behind-Subject Type | ✓ ¹ | ✓ ¹ | ✓ ¹ | ✓ ¹ | 9:16 4:5 16:9 1:1 |
| Spotlight Reveal | ✓ | ⚠ name and kicker fall in the bottom 22 % caption zone | ⚠ detail line below the margin | ⚠ detail line below the margin | 9:16 16:9 1:1 |
| Crane Reveal | ✓ | ✓ ² | ✓ | ✓ | 9:16 4:5 16:9 1:1 |
| Leader-Line Callouts | ✓ | ⚠ bottom label crosses into the caption zone | ✓ | ✓ | 9:16 16:9 1:1 |
| Detail Loupe | ✓ | ⚠ description sits over the top of the product; still readable | ✓ | ⚠ detail text clipped | 9:16 16:9 1:1 |
| Offer + CTA | ⚠ headline starts above the top margin (by design, so it clears the badge) | ✗ CTA button covers the prices; headline runs under the badge | ⚠ badge overlaps the old price | ✓ | 9:16 16:9 1:1 |
| Premium End Card | ✓ | ✓ | ✓ | ✓ | 9:16 4:5 16:9 1:1 |
| Brand Band Wipe | ✓ | ✓ | ✓ | ✓ | 9:16 4:5 16:9 1:1 |
| Iris Punch | ✓ | ✓ | ✓ | ✓ | 9:16 4:5 16:9 1:1 |
| Brand Stage | ✓ | ✓ | ✓ | ✓ | 9:16 4:5 16:9 1:1 |

1. The giant word is meant to run past the frame edges; the kicker stays inside the safe zone.
2. At default content. With a long three-line headline the text overlaps the top of the product at 4:5.

"4:5" was added to `meta.formats` only for the 7 presets with no 4:5 problem beyond what they already show at
9:16. Spotlight Reveal, Leader-Line Callouts, Detail Loupe and Offer + CTA are not listed for 4:5.

The same 132 stills were also rendered at `fe2adef`, the PR head before the corrective work. Only Spotlight Reveal
and the End Card differ, in portrait frames only: their name and wordmark are now sized for the centred safe box.
At `fe2adef` the Spotlight name and the End Card wordmark ran to or past the right margin. All the other issues
in the table were already present at `fe2adef` and are not fixed in this PR.

![4:5 frames of every preset](evidence/formats-4x5.jpg)

*Every preset at 1080×1350, three frames each, red box = safe-zone guide. Order: Kinetic Headline,
Behind-Subject, Crane, Loupe, End Card, Brand Stage, Band Wipe, Iris, Leader Callouts, Spotlight, Offer + CTA.*

## What this means in practice

- For **Instagram / Facebook 4:5 feed** posts, the 7 listed presets are a reasonable start. Check the safe-zone
  guide after you replace the text, especially long headlines.
- **Offer + CTA at 4:5**: use a 9:16 project instead, or move the CTA and prices with the *Vertical position*
  fields and check every frame.
- The safe zone is a conservative guide. Platform UIs differ and change, so it does not guarantee that nothing
  is covered on a given app.
