# Phase 2B: WebGL feasibility probe (disposable)

**Status: experiment. Not a production preset.** It decides one question: can the existing Workbench +
Remotion stack render Three.js scenes reliably enough on the Windows production machine to build
**Label-Wrap Pack Shot** (pilot 3)? If not, pilot 3 becomes Shape-Morph UI Story.

Nothing new is installed: it uses `three` 0.185.1, `@react-three/fiber` 9.6.1 and `@remotion/three`
4.0.484, which the Workbench already ships, with Remotion 4.0.484 and the existing render pipeline. No GSAP,
no other renderer, no Remotion upgrade.

## What is here

| File | Role |
|---|---|
| `LabelWrapProbe.tsx` | The scene: a can with user-supplied label art wrapped round a cylinder, metal lids, lights, a contact shadow and a DOM caption over the WebGL canvas. Every value is a function of the frame number (no clock, no `useFrame`, no randomness). |
| `card.tsx` | A hidden **compatibility card** (`x-alds-webgl-probe`): saved projects and exports can use it, but it is not in the library, the ALDS preset list or Remotion Studio. Three.js loads on demand, so the Workbench page only grows by this wrapper at start-up. While the probe is registered, every Remotion render bundle (preset renders included) also contains the Three.js code as a separate chunk that is only loaded when the probe is used; bundling takes a little longer (not measured). |
| `probe-project.json` | A 1080×1920, 30 fps, 3-second project with the probe clip only (no background clip, so alpha exports have real transparency). |
| `label-probe.svg` | Original placeholder label art for a fictional product (2050×1000 ≈ circumference : height). Kept out of `alds/public/` so it never shows up in the production image picker. |
| `run.mjs` | The test harness. |

Outside this folder: a marked import and a marked line in `workbench/src/cards/registry.ts`, and two tests
named `2B: …` in `workbench/scripts/test-alds.mjs`.

## How the probe avoids wrong frames

- The label image is loaded once under `delayRender`. After the texture is on the mesh the scene asks
  `@remotion/three` to redraw, and only then releases the hold, so no frame can be captured without its
  label. A missing label, or a label that is not an uploaded file inside `public/` (a web address, for
  example), stops a render with a message instead of exporting a blank can; in the live preview it shows
  the message on the frame.
- The Three.js scene is loaded on demand under its own hold, which is released only after the scene has
  mounted and taken over with the label hold.
- The camera dolly is set in a layout effect, which runs before `@remotion/three` draws the frame.

## What `run.mjs` tests

All renders use the same path as the Workbench **Export** button: Remotion CLI, entry
`workbench/src/remotion/index.ts`, composition `Main`, the project as a props file, a private copy of
`public/` (`workbench/scripts/render-public.mjs`) and `workbench/remotion.config.ts`.

| Requirement | How it is checked |
|---|---|
| Workbench + Remotion integration | CLI renders through the export entry above; `--workbench <url>` also uploads the label through the real `/api/alds/upload` endpoint and exports MP4, alpha PNG and ProRes 4444 through `/api/export` of a running Workbench |
| Deterministic frame-based animation | Scene is a pure function of the frame; run A (config concurrency, up to 4 tabs) and run B (`--concurrency=1`) render the same frames in different tabs and order |
| Identical-frame reproducibility | SHA-256 of every PNG: run A vs run B (does the tab split change pixels?) and run B vs run C, the same one-tab render repeated (does a render repeat exactly?). When files differ, the decoded pixels are compared: largest channel difference and number of differing pixels |
| Existing Three.js compatibility | Versions recorded; render logs scanned for errors, WebGL warnings and context loss, listed at the end of `summary.md` |
| GPU and software rendering | `--gl angle` (ANGLE → Direct3D 11 on the GPU on Windows) and `--gl swangle` (ANGLE → SwiftShader, CPU). The WebGL renderer string is recorded per backend and per render (the probe logs it); an `angle` render that drew on SwiftShader fails the gate |
| Render speed and memory | Wall time, render-phase time per frame, peak summed working set of the render's own process tree (the CLI and everything it starts: browser tabs, compositor, ffmpeg; other programs are not counted), sampled about every 0.7 s, and lowest free system memory during the render |
| Black or missing frames | Frame count vs expected for runs A, B and C, and per frame, on the top 85 % of the picture (the caption at the bottom would otherwise hide a blank WebGL canvas): black = luma max ≤ 24, empty = alpha max 0, can missing = average alpha below 20 (the can gives about 95) |
| Alpha PNG and ProRes 4444 | Every alpha PNG frame must have transparent pixels; ProRes 4444 `yuva444p12le` with mid-frame alpha range; H.264 probed for codec, size, frames |
| MSAA as a source of differences | The first backend also renders with multisampling off (`msaa: false`) and repeats the A/B comparison |
| Cleanup and render isolation | Processes of each render's tree still running after it ends (by PID and name), the private `public/` copy and props file removed, no `x-webgl-*` folder from this run left in `workbench/.render-tmp/` (folders from an interrupted earlier run are listed, not counted) |
| Workbench export path | With `--workbench`: frames of all three exports; black, empty-alpha, can-missing and fully opaque frames of the exported PNG sequence, and its pixels against CLI run A (both split frames across tabs); ProRes pixel format `yuva444p12le` |

At the end `run.mjs` applies the pass gate below, prints **Gate: PASS** or **Gate: FAIL** with the reasons
at the top of `summary.md`, and exits with code 1 when it fails. A failed or short render shows as
`FAILED (run B exit 1)` or `FAILED (run A 87/90 frames)` in the comparison columns, never as a result.

Output: `alds/out/webgl-feasibility/<stamp>/` (git-ignored): `summary.md`, `results.json`, contact sheets
(`contact-<gl>.jpg`, frames on grey to show alpha), the renders and one log per render.

## Run it on Windows (production machine)

Prerequisites, already true on the Ryzen 7 5700G PC: Node 24, ffmpeg on PATH, the worktree
`C:\dev\ALDS-CML-phase2` on branch `claude/phase2-motion-references` with `npm ci` done in `workbench\`.
Close other heavy apps first: a multi-tab GPU render takes up to about 2.5 GB of RAM, and free memory fell
below 300 MB on this PC with browsers open.

**1. Automated matrix (about 6 minutes)**

```powershell
cd C:\dev\ALDS-CML-phase2
node alds/experiments/webgl-feasibility/run.mjs
```

**2. Through the Workbench (preview + real exports)** — terminal 1:

```powershell
cd C:\dev\ALDS-CML-phase2\workbench
npm run dev -- --port 5297
```

Terminal 2:

```powershell
cd C:\dev\ALDS-CML-phase2
node alds/experiments/webgl-feasibility/run.mjs --gl angle --workbench http://localhost:5297
```

**3. Look at it yourself**

1. Open http://localhost:5297, Library → **Import project** → `C:\dev\ALDS-CML-phase2\alds\experiments\webgl-feasibility\probe-project.json`.
2. The frame says the label could not be loaded (the default path only exists inside test renders).
   Select the clip, Inspector → **Label artwork** → **Upload…** → `label-probe.svg` from the same folder.
3. Play it: the can turns about three quarters of a turn, label legible, no flicker or black frames.
4. Export **MP4**, **PNG sequence (alpha)** and **ProRes 4444**; open the MP4 and step through it.
5. Open `alds\out\webgl-feasibility\<newest>\summary.md` and the `contact-*.jpg` files.

Stop the dev server with Ctrl+C. Renders and logs stay in git-ignored `alds\out\` and `workbench\exports\`.

**Pass** (the gate for Label-Wrap Pack Shot, checked by `run.mjs` for every backend tested): every render
finishes with all frames; 0 black, 0 empty-alpha and 0 can-missing frames in runs A, B and C, and transparent
pixels in every frame; run B vs C
bit-identical; run A vs B at most 1/255 on at most 64 pixels per frame; `angle` renders drawn on the GPU;
H.264 with all frames and a non-black middle frame; ProRes 4444 with all frames and alpha 0–255; no
leftover processes, `public/` copies, props files or temp folders; with `--workbench`, the three exports
done with all frames, ProRes with alpha, and the PNG sequence with no black, empty, can-missing or fully
opaque frame. **Also a fail, judged by
you:** a visible difference between runs in the contact sheets, or the machine running out of memory.

**Known behaviour on the Ryzen 7 5700G PC (2026-12-03):** one-tab renders repeat bit for bit. Renders that
split frames across tabs (the default) differ from run to run by 1/255 in one channel on up to about 15
opaque pixels per frame, in about a third of the frames: invisible, but enough to change file hashes. It
happens on the GPU and on SwiftShader, with and without MSAA, so it depends on which frames each tab
draws, not on the graphics driver. Use `--concurrency=1` when a check compares hashes. The tab split
also raises the render's peak memory: 1.6–2.5 GB against about 1 GB for one tab. With other browsers and
apps open, free system memory fell to 278 MB during a multi-tab GPU render.
`swangle` renders log one Chrome notice per tab, "Automatic fallback to software WebGL has been
deprecated…". It is expected with this Chrome and is not a render error; `angle` renders log nothing.

## Remove the experiment

Delete `alds/experiments/webgl-feasibility/`, then in `workbench/src/cards/registry.ts` delete the comment
and import marked `ALDS Phase 2B` and change the marked `buildCardRegistry` line back to
`buildCardRegistry(ALL, LEGACY_CARDS)`, and delete the tests named `2B: …` in
`workbench/scripts/test-alds.mjs`. No other code depends on it. Documents that mention it and should be
updated at the same time: `alds/README.md` and `alds/docs/evidence/phase2-2a-2b.md`.
