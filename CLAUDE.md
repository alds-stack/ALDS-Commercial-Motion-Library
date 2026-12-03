# Instructions for Claude Code Cloud — ALDS Commercial Motion Library

Read `docs/IMPLEMENTATION_BRIEF.md`, `docs/SOURCE_AND_LICENSE_POLICY.md`, and `docs/ACCEPTANCE.md` before modifying code. The user's target is a **usable motion library for short-form product commercials**, not a new editor framework.

## Hard boundaries

- Work only within this repository and a reviewable feature branch.
- Preserve upstream video-shotcraft's shot recipes, Remotion demos, gallery, Motion Workbench, and existing export workflows.
- Keep ALDS additions modular, preferably in `alds/` and minimal clearly marked integration points.
- Do not install or modify ALDS Creative OS, OMP, FilmCraft, OpenChatCut, or CapCut.
- No production deploy, auto-merge, code publishing, credential access, or paid APIs.
- Do not copy code, illustrations, sample music, fonts, or example assets from huashu-motion or claude-motion without a specific license and attribution review. Use those projects as design/workflow references.
- Preserve upstream Apache 2.0 LICENSE, NOTICE if present, source references, and asset credits.
- Use original placeholder product artwork in demos, not third-party brand logos or licensed music.
- Stay within the existing Remotion rendering stack. Do not bundle GSAP/Canvas/another renderer simply to demonstrate feature parity.
- Implement functional controls and real exports. No fake previews, placeholder export buttons, or claims of untested compatibility.

## Product decisions

- Primary format 1080x1920, 30 fps, with 16:9 and 1:1 selectable when the underlying composition supports them.
- Theme defaults: near-black background, white text, teal `#2BAEB0` accent. Client-brand overrides are essential.
- Creator-first editing: replace text, product image, logo, colors, duration, easing, positions; preview results immediately.
- Prioritize a curated set of fully working presets over hundreds of unverified recipe cards.
- Enable H.264 MP4 output; alpha PNG sequence when actually supported. Transparently document any ProRes 4444 or other transparency limitation.
- Include explicit labels differentiating `recipe`, `preview`, `editable`, and `render-verified`.
- Keep tests focused: one representative vertical render, essential type/build verification, export check, and no endless audits.

## Delivery

Output code and docs on a single feature branch and create a draft PR. Report actual implemented presets, actual render evidence, changes to upstream, remaining limitations, and commands to run locally. Be concise and truthful.
