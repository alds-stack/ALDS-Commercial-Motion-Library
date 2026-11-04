# ALDS Commercial Motion Graphics Library — Implementation Brief

## Objective

Use the existing `video-shotcraft` gallery, recipe catalog, Remotion compositions, and Motion Workbench as the foundation for a focused commercial-editor workspace. Deliver something a non-technical creator can browse, adjust, export, and reuse for client-facing product ads. This must be a standalone new repository.

## Sources and roles

- **Base (code):** `Vincentwei1021/video-shotcraft`, `main`. Reuse its components and workbench rather than rebuilding their functionality. Repository: https://github.com/Vincentwei1021/video-shotcraft
- **Reference only (workflow):** `alchaincyf/huashu-motion`. Study frame-specific review, on-canvas editing, and director/shot workflow. Repository: https://github.com/alchaincyf/huashu-motion
- **Reference only (motion craft):** `whaleyxbt/claude-motion`. Study easing, timing, staging, sound design, and frame evaluation principles. Repository: https://github.com/whaleyxbt/claude-motion

## Ordered scope

### A. Discover and reuse

Inspect the upstream folder structures and integration contracts. Determine which existing recipe cards have actually runnable Remotion demos, which are previews only, and which render in 9:16. Do not equate recipes/previews with working presets. Use a small, curated list of reliable existing implementations as the initial catalog.

### B. ALDS commercial workspace

Integrate an `ALDS Commercial` category into the existing gallery/workbench as appropriate. Support search or filters by category (typography / reveal / callout / transition / end card) and technical status (recipe / preview / editable / render-verified). Do not duplicate gallery components unnecessarily.

Add an editable brand profile, initialized from `alds/config/brand.json`, with separate per-client overrides and reset-to-default behavior. All selected asset paths must resolve to a local workspace / project asset; do not upload client media to an external server.

### C. Focused, high-quality presets

Curate *at least eight* editable compositions from actual working upstream demos or implement small new components only when no suitable component exists. They should cover:

- Two kinetic typography variants, including an animated behind-subject version accepting a supplied alpha subject/mask
- Two product presentations with image/graphic placeholders and camera motion
- Two feature callouts with editable labels/leader lines
- One CTA / offer sequence
- One premium brand/product end card

Do not pretend behind-subject segmentation is automatic; V1 uses a user-supplied transparent foreground layer or mask. Differentiate recipes from working demos in the UI.

### D. Commercial editing and rendering

Target 1080x1920 30fps and mobile readability; provide conservative safe-zone overlays. Reuse the existing workbench timeline, changes to copy, colors, timings, shot selection, and render controls.

Implement and verify H.264 MP4 preview/export. Add PNG-sequence transparency export only after a real alpha inspection. ProRes 4444 alpha export can be a follow-up if current upstream constraints prevent correct rendering; mark unavailable rather than fake support. Include editor-agnostic import instructions and avoid implying international CapCut project-file compatibility from JianYing (CapCut CN) support.

### E. Three commercial examples

Create original demonstration projects: (1) premium everyday tote product, (2) technology accessory feature showcase, (3) creator/brand service end card. Use non-branded placeholders and editable parameters; no user-owned media required. Each example must be linked to its editable composition and must preview using the real code.

## Definition of done

- Existing upstream gallery and workbench continue functioning.
- An ALDS category/workspace exists and is visibly distinct but client-brand-neutral when overridden.
- At least eight usable presets are selectable, editable, and previewable, each with a clearly defined status.
- One complete vertical demo renders without missing assets.
- At least one real export is saved and verified (resolution, duration, readable text and output format).
- Basic launch and customization documentation is suitable for a non-developer.
- A reviewable draft PR records what is shipped, what remains unverified, and relevant upstream license/attribution considerations.

## Non-goals for V1

- Rebuilding video-shotcraft's complete library or timeline.
- Live manipulation of a desktop video editor.
- AI generation of user images or footage.
- Integrating third-party music without checking licenses.
- Publishing to social platforms, storing credentials, or connecting a payment service.
- Mixing the huashu GSAP/Canvas engine into Remotion by default.
- Modifying the user's ALDS Creative OS or Phase 2D orchestration.

## Preferred technical choices

Retain upstream Node/npm and current Remotion version. Use upstream dependency versions and project conventions unless a concrete compatibility problem requires a small documented change. No broad dependency upgrades. No continuous integration expansion solely for the sake of testing.
