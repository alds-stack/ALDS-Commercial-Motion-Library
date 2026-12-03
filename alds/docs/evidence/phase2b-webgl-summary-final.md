# WebGL feasibility probe — 2026-12-03-13-38-40

Machine: Windows_NT 10.0.26300 (win32 x64) · AMD Ryzen 7 5700G with Radeon Graphics × 16 · 15.4 GB · AMD Radeon(TM) Graphics (driver 31.0.21925.1001) · Node v24.14.0
Stack: remotion 4.0.484 · @remotion/three 4.0.484 · three 0.185.1 · @react-three/fiber 9.6.1 · react 19.2.7 · ffmpeg version 8.1.2-full_build-www.gyan.dev Copyright (c) 2000-2026 the FFmpeg developers

Run A: config concurrency (several browser tabs). Runs B and C: `--concurrency=1` (one tab), the same render twice.

**Gate: PASS**

Frames are checked on the top 85 % of the picture (the caption is left out); black = luma max ≤ 24, empty alpha = alpha max 0,
can missing = average alpha below 20. Black, empty-alpha and can-missing counts cover runs A, B and C. Peak MB: the render's own process tree.

| GL | WebGL renderer | frames | A (tabs) vs B (1 tab) | B vs C (1 tab, repeated) | black | empty alpha | can missing | render ms/frame | wall s (A / B / C) | peak MB (A / B / C) | min free RAM MB | leftover procs |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| angle | ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11) | 90/90 | 32 frames differ, max 1/255 on ≤7 px | bit-identical | 0 | 0 | 0 | 44 | 12.3 / 14.3 / 13.6 | 1992 / 1018 / 1007 | 752 | 0 |
| angle, MSAA off | ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11) | 90/90 | 32 frames differ, max 1/255 on ≤10 px | bit-identical | 0 | 0 | 0 | 40 | 9.4 / 15 / 14.6 | 1656 / 997 / 1011 | 2870 | 0 |
| swangle | ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver) | 90/90 | 33 frames differ, max 1/255 on ≤14 px | bit-identical | 0 | 0 | 0 | 118 | 17.8 / 18.2 / 16.5 | 1797 / 986 / 962 | 1656 | 0 |

H.264 [angle]: h264 1080x1920 yuvj420p, 90 frames, mid-frame luma 0–254
ProRes 4444 [angle]: prores 4444 yuva444p12le, 90 frames, mid-frame alpha 0–255

Workbench (http://localhost:5297): mp4 done 12.2s · png-seq done 9.2s (90 frames, 0 black, 0 empty alpha, 0 can missing, 0 without transparency, vs CLI run A: 34 frames differ, max 1/255 on ≤7 px) · prores done 12.2s

Leftover temp folders from this run: 0 (1 from an earlier run, not counted)

Flagged log lines (errors, WebGL warnings, context loss; full text in results.json and the .log files):
- swangle-seq-A: 4 line(s), first: Automatic fallback to software WebGL has been deprecated. Please use the --enable-unsafe-swiftshader (about:flags#enable-unsafe-swiftshader) flag to opt in to l
- swangle-seq-B: 1 line(s), first: Automatic fallback to software WebGL has been deprecated. Please use the --enable-unsafe-swiftshader (about:flags#enable-unsafe-swiftshader) flag to opt in to l
- swangle-seq-C: 1 line(s), first: Automatic fallback to software WebGL has been deprecated. Please use the --enable-unsafe-swiftshader (about:flags#enable-unsafe-swiftshader) flag to opt in to l
