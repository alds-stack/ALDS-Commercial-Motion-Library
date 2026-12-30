// ALDS: the export formats and their Remotion CLI arguments, in one place for the Workbench export
// (vite.config.ts) and the command-line renders (alds/scripts/render-project.mjs, verify-audio-sync.mjs),
// so a file rendered from a terminal is made exactly like the one the Export button makes.

/** Format ids, in the order of the Workbench's export menu. */
export const EXPORT_FORMATS = Object.freeze(["mp4", "still", "png-seq", "prores"]);

/**
 * @param {unknown} format one of EXPORT_FORMATS; anything else is H.264 MP4 (the original behaviour)
 * @param {string} base output path without extension
 * @param {{ frame?: unknown, scale?: unknown }} [opts] `frame` for a still, `scale` between 0 and 1 for a draft
 * @returns {{ cmd: "render" | "still", output: string, args: string[], transparent: boolean }}
 */
export function exportPlan(format, base, opts = {}) {
  const scale = Number(opts.scale);
  const scaleArg = Number.isFinite(scale) && scale > 0 && scale < 1 ? [`--scale=${scale}`] : [];
  switch (format) {
    case "still":
      return { cmd: "still", output: `${base}.png`, args: [`--frame=${Math.max(0, Math.round(Number(opts.frame) || 0))}`, "--image-format=png", ...scaleArg], transparent: false };
    case "png-seq":
      return { cmd: "render", output: `${base}-alpha-png`, args: ["--sequence", "--image-format=png", ...scaleArg], transparent: true };
    case "prores":
      return { cmd: "render", output: `${base}-alpha.mov`, args: ["--codec=prores", "--prores-profile=4444", "--pixel-format=yuva444p10le", "--image-format=png", ...scaleArg], transparent: true };
    default:
      return { cmd: "render", output: `${base}.mp4`, args: ["--codec=h264", ...scaleArg], transparent: false };
  }
}
