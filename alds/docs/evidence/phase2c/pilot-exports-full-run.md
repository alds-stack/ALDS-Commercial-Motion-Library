# Pilot export verification — 2026-12-03-16-06-20

Machine: Windows_NT 10.0.26300 (win32 x64) · AMD Ryzen 7 5700G with Radeon Graphics × 16 · 15.4 GB · AMD Radeon(TM) Graphics · Node v24.14.0 · Remotion 4.0.484
ffmpeg version 8.1.2-full_build-www.gyan.dev Copyright (c) 2000-2026 the FFmpeg developers · Workbench http://localhost:5297

**Result: PASS**

## Format matrix

Pilots: `alds-reveal-dual-layer` 150 frames, formats 9:16 4:5 1:1, alpha: opaque · `alds-callout-screenshot-tour` 420 frames, formats 9:16 4:5 16:9 1:1, alpha: overview (showBg off) · `alds-pack-label-wrap` 150 frames, formats 9:16 4:5 16:9 1:1, alpha: every-frame (showBg off)

Seconds = export time after the Workbench accepted the job. PASS = every check of that export passed; UNSUPPORTED = aspect not in the card's formats (rendered and checked anyway); OPAQUE-BY-DESIGN = alpha export of full-frame image layers.

| Pilot | Aspect | MP4 (H.264) | Still (PNG, mid frame) | PNG sequence (alpha, bg off) | ProRes 4444 (alpha, bg off) |
|---|---|---|---|---|---|
| alds-reveal-dual-layer | 9:16 | PASS · 18.7 s | PASS · 6 s | OPAQUE-BY-DESIGN · 25.6 s: 139/150 frames fully opaque | OPAQUE-BY-DESIGN · 30.2 s: 140/150 frames fully opaque |
| alds-reveal-dual-layer | 4:5 | PASS · 15.1 s | PASS · 6 s | — | — |
| alds-reveal-dual-layer | 16:9 | UNSUPPORTED · 19.6 s: demo art crops; renders, checks pass | UNSUPPORTED · 6 s: demo art crops; renders, checks pass | — | — |
| alds-reveal-dual-layer | 1:1 | PASS · 15.1 s | PASS · 7.6 s | — | — |
| alds-callout-screenshot-tour | 9:16 | PASS · 28.7 s | PASS · 6 s | PASS · 25.7 s | PASS · 33.3 s |
| alds-callout-screenshot-tour | 4:5 | PASS · 24.2 s | PASS · 6 s | — | — |
| alds-callout-screenshot-tour | 16:9 | PASS · 36.2 s | PASS · 7.5 s | — | — |
| alds-callout-screenshot-tour | 1:1 | PASS · 27.1 s | PASS · 7.5 s | — | — |
| alds-pack-label-wrap | 9:16 | PASS · 21.1 s | PASS · 9 s | PASS · 24.1 s | PASS · 24.1 s |
| alds-pack-label-wrap | 4:5 | PASS · 18.1 s | PASS · 7.5 s | — | — |
| alds-pack-label-wrap | 16:9 | PASS · 22.7 s | PASS · 6.1 s | — | — |
| alds-pack-label-wrap | 1:1 | PASS · 19.6 s | PASS · 7.6 s | — | — |

Alpha frame checks: alds-reveal-dual-layer png-seq: 150 frames, 0/0 empty at start/end, 0 with clear corners + opaque subject, 139 fully opaque, mid-frame alpha 255–255 · alds-reveal-dual-layer prores: 150 frames, 0/0 empty at start/end, 0 with clear corners + opaque subject, 140 fully opaque, mid-frame alpha 255–255 · alds-callout-screenshot-tour png-seq: 420 frames, 2/0 empty at start/end, 120 with clear corners + opaque subject, 0 fully opaque, mid-frame alpha 0–255 · alds-callout-screenshot-tour prores: 420 frames, 2/0 empty at start/end, 121 with clear corners + opaque subject, 0 fully opaque, mid-frame alpha 0–255 · alds-pack-label-wrap png-seq: 150 frames, 1/0 empty at start/end, 125 with clear corners + opaque subject, 0 fully opaque, mid-frame alpha 0–255 · alds-pack-label-wrap prores: 150 frames, 1/0 empty at start/end, 126 with clear corners + opaque subject, 0 fully opaque, mid-frame alpha 0–255

Contact sheets: `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-reveal-dual-layer-9x16.jpg`, `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-reveal-dual-layer-9x16-alpha-png.jpg`, `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-reveal-dual-layer-4x5.jpg`, `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-reveal-dual-layer-16x9.jpg`, `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-reveal-dual-layer-1x1.jpg`, `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-callout-screenshot-tour-9x16.jpg`, `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-callout-screenshot-tour-9x16-alpha-png.jpg`, `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-callout-screenshot-tour-4x5.jpg`, `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-callout-screenshot-tour-16x9.jpg`, `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-callout-screenshot-tour-1x1.jpg`, `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-pack-label-wrap-9x16.jpg`, `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-pack-label-wrap-9x16-alpha-png.jpg`, `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-pack-label-wrap-4x5.jpg`, `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-pack-label-wrap-16x9.jpg`, `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/alds-pack-label-wrap-1x1.jpg`

## WebGL measurements (CLI, 9:16 full size, alpha PNG sequence) — PASS

Peak MB: summed working set of the render's own process tree (CLI, browser, compositor). Render s: first frame request to exit.

| Run | Pilot | Browser tabs | Frames | Wall s | Render s | ms / frame | Peak MB | Min free system MB | Leftover processes |
|---|---|---|---|---|---|---|---|---|---|
| A-pack-1tab | alds-pack-label-wrap | 1 | 150 | 20.8 | 13.8 | 92 | 1442 | 1754 | 0 |
| B-pack-1tab | alds-pack-label-wrap | 1 | 150 | 21 | 14.3 | 95 | 1411 | 2115 | 0 |
| C-pack-2tabs | alds-pack-label-wrap | 2 | 150 | 14.9 | 8.2 | 55 | 1711 | 1808 | 0 |
| D-dual-layer-config | alds-reveal-dual-layer | config (4) | 150 | 25.5 | 20.2 | 135 | 2096 | 1547 | 0 |

A vs B (one tab, repeated, SHA-256): bit-identical
C vs A (two tabs vs one, pixels): bit-identical (allowed: ≤ 1/255 on ≤ 64 px per frame)
A-pack-1tab frames: ok (125 clear-corner frames, 0 fully opaque) · sheet `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/measure-A-pack-1tab.jpg`
D-dual-layer-config frames: ok (0 clear-corner frames, 139 fully opaque) · sheet `alds/out/pilot-exports/2026-12-03-16-06-20/sheets/measure-D-dual-layer-config.jpg`

## Render-slot policy, live

| Step | Result | Detail | Timings |
|---|---|---|---|
| a: DOM render waits for a WebGL export | PASS | verify-presets printed "waiting for Workbench export "verify-pilot slot-check pack shot" (WebGL, process 11416, started 00:18) to fini…" and took its slot 3.6 s after the export was last seen running | exportSeconds 23, verifyPresetsWaitedSeconds 26.1, renderStartAfterExportLastSeenRunningSeconds 3.6, verifyPresetsTotalSeconds 38.5 |
| b: DOM export refused beside a WebGL render | PASS | HTTP 409 in 5 ms: Another render is running: verify-presets alds-pack-label-wrap (WebGL, process 19024, started 00:18). This render cannot start now: nothing else renders while a WebGL render runs, to keep memory use in check. Start it ag | responseMs 5, verifyPresetsTotalSeconds 23.3 |
| c: slot files removed | PASS | no slot file of these jobs remains |  |
