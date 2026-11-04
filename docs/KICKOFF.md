# ALDS Commercial Motion Graphics Library — Cloud Kickoff

A bounded implementation handoff for Claude Code Cloud. This is a build specification and starter configuration, **not a finished or verified application**.

## Intended repository

Create a NEW private GitHub repository, `ALDS-Commercial-Motion-Library`, by importing the public upstream `https://github.com/Vincentwei1021/video-shotcraft.git` (main branch). Retain the upstream Git history, LICENSE, attribution, and existing components. Do not put this in ALDS Creative OS.

Upstream project: https://github.com/Vincentwei1021/video-shotcraft

The source is Apache-2.0 for its code/docs; assets and Remotion have additional licenses. Consult `docs/SOURCE_AND_LICENSE_POLICY.md`.

## Launch

1. Open GitHub's Import Repository feature, use the upstream URL above, choose `alds-stack` and `ALDS-Commercial-Motion-Library`, and set repository visibility to **private**.
2. If you want Claude to read these files, add them to the new repository (the root `CLAUDE.md`, `docs/` and `alds/config/`). These handoff files are not required when using the full prompt provided in the chat.
3. Open Claude Code Cloud and choose that repository.
4. Paste the concise prompt from `docs/LAUNCH_PROMPT.md`.
5. Review Claude's branch and PR. Do not merge until one real vertical preview and export are inspected.

The kickoff kit deliberately does not vendor huashu-motion or claude-motion. They are references for patterns and quality, not drop-in dependencies.

## What success looks like

A working ALDS-branded 9:16 commercial preset workspace **inside the existing video-shotcraft / Motion Workbench architecture**, with editable presets, a discoverable catalog, commercial examples, a working render pipeline, and clearly documented export limitations. Source functionality must stay intact.

## Status

- Upstream sources reviewed from public documentation on 2026-11-04.
- No Claude Cloud session has been launched by this kit.
- No external GitHub repository has been created by this kit.
- No claim is made that production rendering has been tested.
