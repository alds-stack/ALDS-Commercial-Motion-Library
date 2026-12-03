# Pilot export verification — 2026-12-03-16-38-13

Machine: Windows_NT 10.0.26300 (win32 x64) · AMD Ryzen 7 5700G with Radeon Graphics × 16 · 15.4 GB · AMD Radeon(TM) Graphics · Node v24.14.0 · Remotion 4.0.484
ffmpeg version 8.1.2-full_build-www.gyan.dev Copyright (c) 2000-2026 the FFmpeg developers · Workbench http://localhost:5297

**Result: PASS**

## Format matrix

Pilots: `alds-reveal-dual-layer` 150 frames, formats 9:16 4:5 1:1, alpha: opaque

Seconds = export time after the Workbench accepted the job. PASS = every check of that export passed; UNSUPPORTED = aspect not in the card's formats (rendered and checked anyway); OPAQUE-BY-DESIGN = alpha export of full-frame image layers.

| Pilot | Aspect | MP4 (H.264) | Still (PNG, mid frame) | PNG sequence (alpha, bg off) | ProRes 4444 (alpha, bg off) |
|---|---|---|---|---|---|
| alds-reveal-dual-layer | 9:16 | PASS · 18.1 s | PASS · 7.5 s | OPAQUE-BY-DESIGN · 27.1 s: 139/150 frames fully opaque | OPAQUE-BY-DESIGN · 31.7 s: 140/150 frames fully opaque |

Alpha frame checks: alds-reveal-dual-layer png-seq: 150 frames, 0/0 empty at start/end, 0 with clear corners + opaque subject, 139 fully opaque, mid-frame alpha 255–255 · alds-reveal-dual-layer prores: 150 frames, 0/0 empty at start/end, 0 with clear corners + opaque subject, 140 fully opaque, mid-frame alpha 255–255

Contact sheets: `alds/out/pilot-exports/2026-12-03-16-38-13/sheets/alds-reveal-dual-layer-9x16.jpg`, `alds/out/pilot-exports/2026-12-03-16-38-13/sheets/alds-reveal-dual-layer-9x16-alpha-png.jpg`

## WebGL measurements (CLI, 9:16 full size, alpha PNG sequence) — PASS

Peak MB: summed working set of the render's own process tree (CLI, browser, compositor). Render s: first frame request to exit.

| Run | Pilot | Browser tabs | Frames | Wall s | Render s | ms / frame | Peak MB | Min free system MB | Leftover processes |
|---|---|---|---|---|---|---|---|---|---|
| A-pack-1tab | alds-pack-label-wrap | 1 | 150 | 20.6 | 14 | 93 | 1384 | 2559 | 0 |
| B-pack-1tab | alds-pack-label-wrap | 1 | 150 | 21.6 | 14.7 | 98 | 1396 | 2476 | 0 |
| C-pack-2tabs | alds-pack-label-wrap | 2 | 150 | 16.7 | 9.2 | 61 | 1743 | 2006 | 0 |
| D-dual-layer-config | alds-reveal-dual-layer | config (4) | 150 | 29.5 | 22.6 | 151 | 2093 | 675 | 0 |

A vs B (one tab, repeated, SHA-256): bit-identical
C vs A (two tabs vs one, pixels): bit-identical (allowed: ≤ 1/255 on ≤ 64 px per frame)
A-pack-1tab frames: ok (125 clear-corner frames, 0 fully opaque) · sheet `alds/out/pilot-exports/2026-12-03-16-38-13/sheets/measure-A-pack-1tab.jpg`
D-dual-layer-config frames: ok (0 clear-corner frames, 139 fully opaque) · sheet `alds/out/pilot-exports/2026-12-03-16-38-13/sheets/measure-D-dual-layer-config.jpg`
