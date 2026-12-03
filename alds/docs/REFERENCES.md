# External motion references (Phase 2A)

The **References** sub-tab of the ALDS workspace (Workbench → ALDS → References) lists 58 short-form
motion pieces made by other people. They show what is possible and which techniques are worth building
as ALDS presets. **They are not presets.** A reference cannot be previewed, dragged onto the timeline,
edited or rendered, and it never appears in the Presets list.

Data: `alds/catalog/external-references.json` · UI: `workbench/src/alds/ReferencesPanel.tsx` ·
filter logic: `workbench/src/alds/references.ts` · checks: `workbench/scripts/test-alds.mjs` (tests named
`2A: …`) and `alds/scripts/verify-references.mjs`.

## Source

| | |
|---|---|
| List | [yihui-dev/awesome-opus5-5-videos](https://github.com/yihui-dev/awesome-opus5-5-videos), `data/videos.json` |
| Pinned commit | `92aee2f586ac0715cb3cbcb6384834f98a33383d` (2026-10-13), retrieved 2026-12-03 |
| Gallery | [skillry.dev/ai-videos/opus-5-5](https://skillry.dev/ai-videos/opus-5-5) |
| Selection | 58 of the 703 entries, one per distinct prompt, chosen for commercial use |

The previous Phase 2 planning report and decision addendum were not available in this session (no
transcript, artifact, memory or repository copy). The selection was rebuilt from the owner's Phase 2
instruction (categories, pilot priorities, link-only rule) and the source list's own metadata.

## Link-only policy

| Stored | Not stored |
|---|---|
| Creator handle and profile link, link to the original post, link to the Skillry remake page (when one exists), the source's category and tech tags, the date added, whether the prompt is published in full or in part | Prompt text, video files, posters or thumbnails, remake code, music, fonts, logos or any other media |
| ALDS-written title, one-line note, techniques, commercial uses, reconstruction status, licensing / stack flags | Text copied from the creator's prompt or post |

- Nothing loads until a link is clicked. Links open in a new browser tab with `rel="noopener noreferrer
  nofollow"` and no referrer. The panel renders no images, video, iframes or scripts from third parties.
- Titles and notes were written from the list's metadata and the published prompt / post text, **not from
  watching the videos**. Treat each note as a pointer, then watch the original.
- `verify-references.mjs` fails if any ALDS-written field repeats 40 or more characters of the creator's
  prompt. It caught three phrases during curation; they were rewritten.

## Licensing

- **The list:** MIT, Copyright (c) 2026 yihui-dev. The licence covers the list's own text and data. The
  catalogue reuses facts from that data (handles, links, flags), so the notice is reproduced in
  `alds/NOTICE.md`.
- **The linked work:** every video, post, prompt and Skillry remake belongs to its creator (or to Skillry).
  None of it is licensed to ALDS. Study the technique and rebuild it from scratch; do not copy prompts,
  footage, music, brand marks, UI or code.
- **Flags on the cards:**

| Flag | Meaning | Count |
|---|---|---|
| `third-party-brand` | The piece promotes a real company's brand, product or UI | 21 |
| `partial-prompt` | Only part of the prompt, or just the post text, is published | 9 |
| `gsap` | The original uses GSAP; an ALDS rebuild uses Remotion `interpolate` / `spring` instead | 8 |
| `interactive` | Built as an interactive page; a fixed-frame ad needs a frame-driven rewrite | 7 |
| `real-footage` | Relies on the creator's own photos or clips | 7 |
| `ai-imagery` | Uses AI-generated images | 2 |
| `webgpu` | Uses WebGPU / WGSL, outside the Remotion render path | 1 |
| `code-audio` | Soundtrack synthesised in code | 1 |
| `ai-model` | Depends on separate AI models (depth, segmentation) | 1 |

## Categories

A reference can carry more than one category; the first is its primary one.

| Category | Primary | Any |
|---|---|---|
| SaaS / digital product | 11 | 16 |
| Kinetic typography | 7 | 11 |
| Physical product ad | 6 | 7 |
| Brand commercial | 6 | 11 |
| Product presentation | 5 | 7 |
| Feature demo | 5 | 9 |
| UGC motion overlay | 4 | 6 |
| Procedural background | 4 | 6 |
| Commercial explainer | 3 | 6 |
| Logo animation | 3 | 8 |
| Particles | 3 | 5 |
| Transition | 1 | 10 |

Physical product ads are under-represented because the source has few of them: it is dominated by SaaS
launch films and showreels.

## Reconstruction status

| Status | Meaning | Count |
|---|---|---|
| Pilot candidate | Informs an approved pilot preset. Not built: needs the owner's approval | 12 |
| Covered | An existing ALDS preset already does it (named on the card) | 10 |
| Deferred | Informs Shader Brand Backdrop or 3D Logo Sting | 6 |
| Reference only | Pacing, structure or style inspiration; no rebuild planned | 25 |
| Out of scope | Needs interaction, WebGPU, simulation, AI models or arbitrary 3D reconstruction | 5 |

Pilot candidates by preset: Dual-Layer Reveal 1, Screenshot Feature Tour 7, Label-Wrap Pack Shot 1,
Shape-Morph UI Story (fallback) 3.

## Re-check attribution

```powershell
cd C:\dev\ALDS-CML-phase2
curl.exe -L -o "$env:TEMP\videos.json" https://raw.githubusercontent.com/yihui-dev/awesome-opus5-5-videos/92aee2f586ac0715cb3cbcb6384834f98a33383d/data/videos.json
node alds/scripts/verify-references.mjs --data "$env:TEMP\videos.json"
```

Use `curl.exe`, not `> file`: in Windows PowerShell 5.1 that writes UTF-16 and can damage non-English
text, and the script refuses such a file. The data file is read as JSON only and is not kept in the
repository. Expected output: `references: 58, problems: 0` (checked on this PC, 2026-12-03).
