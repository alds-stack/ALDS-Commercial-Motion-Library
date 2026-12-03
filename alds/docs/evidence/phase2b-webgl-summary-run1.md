# WebGL feasibility probe — 2026-12-03-12-44-27

> Earlier version of `run.mjs`: frames were checked on the whole picture, and "peak MB" summed every `chrome.exe` on the PC, desktop browsers included, so that column is not valid. Frame counts, hashes and pixel comparisons are valid. Current figures: `phase2b-webgl-summary-final.md`.

Machine: Windows_NT 10.0.26300 (win32 x64) · AMD Ryzen 7 5700G with Radeon Graphics × 16 · 15.4 GB · AMD Radeon(TM) Graphics (driver 31.0.21925.1001) · Node v24.14.0
Stack: remotion 4.0.484 · @remotion/three 4.0.484 · three 0.185.1 · @react-three/fiber 9.6.1 · react 19.2.7 · ffmpeg version 8.1.2-full_build-www.gyan.dev Copyright (c) 2000-2026 the FFmpeg developers

| GL | WebGL renderer | frames | run A vs run B | black | empty alpha | render ms/frame | wall s (A / B) | peak MB (A / B) | min free RAM MB | leftover procs |
|---|---|---|---|---|---|---|---|---|---|---|
| angle | ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11) | 90/90 | 32 frames differ, max 1/255 on ≤8 px | 0 | 0 | 47 | 12.5 / 14.1 | 2856 / 1801 | 1288 | 0 |
| angle, MSAA off | ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11) | 90/90 | 31 frames differ, max 1/255 on ≤8 px | 0 | 0 | 56 | 12.2 / 17.5 | 4130 / 3452 | 760 | 0 |
| swangle | ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver) | 90/90 | 33 frames differ, max 1/255 on ≤15 px | 0 | 0 | 114 | 15.2 / 16.3 | 2527 / 1741 | 1833 | 0 |

H.264 [angle]: h264 1080x1920 yuvj420p, 90 frames, mid-frame luma 0–254
ProRes 4444 [angle]: prores 4444 yuva444p12le, 90 frames, mid-frame alpha 0–255

Workbench (http://localhost:5297): mp4 done 10.7s · png-seq done 10.7s · prores done 12.6s

Leftover temp folders: 0
