# Acceptance checklist for Claude Cloud PR

- [ ] Existing video-shotcraft workbench boots and the upstream gallery still opens.
- [ ] ALDS commercial category/workspace is visible.
- [ ] Default theme is near-black/white/teal #2BAEB0; client overrides are editable and saved locally.
- [ ] Curated presets are counted accurately; statuses distinguish recipes/previews/editable/render-verified.
- [ ] At least eight editable motion presets actually open in the viewer.
- [ ] Product image and logo can be replaced without changing source code.
- [ ] Text, timings, easing, colors, and positions are configurable where appropriate.
- [ ] Transparent foreground compositing requires explicit user-provided alpha/mask, not unsupported automatic segmentation.
- [ ] The default vertical composition is 1080x1920 at 30fps with usable safe-zone guides.
- [ ] One complete demo is rendered and its output verified; report the file and measurements.
- [ ] H.264 MP4 export works; transparency formats are only listed if actually inspected.
- [ ] Exports avoid unlicensed music, logos, or third-party images.
- [ ] Documentation explains local install, launching the editor, replacing assets, editing a preset, rendering, and importing overlays into editors.
- [ ] Source attribution and licensing are preserved.
- [ ] No changes outside this repository; no deploy, merge, credential storage, or integration with ALDS Creative OS.
- [ ] PR reports actual implemented functionality, representative render evidence, and limitations without unsupported claims.
