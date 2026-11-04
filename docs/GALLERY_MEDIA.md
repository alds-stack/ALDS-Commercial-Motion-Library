# Gallery preview media

The gallery (`gallery/`) shows one MP4 preview per shot style. Following upstream video-shotcraft, the MP4s are
**not stored in git** (`gallery/media/*.mp4` is ignored). They are assets on a GitHub release tagged
`gallery-media`: a bulk `gallery-media.zip` plus optional single `<style-key>.mp4` files.
`gallery/assemble-media.py` merges the two (zip first, then single files that are newer or not in the zip).
`gallery/api/library.json` references them as `./media/<style-key>.mp4?v=N`.

Three places use that script:

| Consumer | Purpose |
|---|---|
| `.github/workflows/pr-checks.yml` → `verify` | Every `library.json` preview must be a canonical `./media/…mp4` URL **and** present in the release |
| `.github/workflows/deploy-pages.yml` | Copies the previews into the published site (runs only on pushes to `main`) |
| `gallery/fetch-media.sh` | Local preview of the gallery |

## Which release is used

This repository was imported from upstream and has **no `gallery-media` release of its own**. Its
`library.json` points at the previews upstream published, so the media source is configurable:

1. `--repo owner/name` passed to `assemble-media.py`, else
2. the `GALLERY_MEDIA_REPO` environment variable. In Actions this comes from the optional repository
   variable of the same name (*Settings → Secrets and variables → Actions → Variables*), else
3. `Vincentwei1021/video-shotcraft`, the upstream publisher.

Checked on 2026-11-04: all 150 previews referenced by `gallery/api/library.json` are inside the
upstream release's `gallery-media.zip` (read by HTTP range requests against the public download URL; none were
missing).

The PR check still downloads the assets and fails on any missing or non-canonical preview. Only *where* it looks
is configurable.

## Publishing your own previews

If the gallery here starts to diverge from upstream (new shots, re-rendered previews), publish a
`gallery-media` release in this repository with the zip and/or single MP4s, then set the repository variable
`GALLERY_MEDIA_REPO=alds-stack/ALDS-Commercial-Motion-Library`. Bump the `?v=` stamp in `library.json` for every
replaced file.

The upstream previews are part of the Apache-2.0 video-shotcraft project. Keep the gallery's existing credits if
they are redistributed.
