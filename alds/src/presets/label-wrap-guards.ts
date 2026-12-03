// ALDS Phase 2C — Label-Wrap Pack Shot: the decisions behind the scene's WebGL safeguards, as pure functions
// (no Three.js, no React), so they can be tested without a browser. Used by ./label-wrap-scene.tsx; the
// SAFEGUARD numbers match the list at the top of that file.
import { isLocalAsset } from "../brand";

export const LABEL_HINT = "a wrap-around label image, about 2.05 : 1 for the 330 ml can";

/** SAFEGUARD 3: why `src` cannot be the label (an "ALDS: …" message naming the field), or null for an
 *  uploaded local file, which is then loaded. */
export const labelProblem = (src: unknown): string | null => {
  if (!isLocalAsset(src))
    return src
      ? `ALDS: the "Label artwork" field of Label-Wrap Pack Shot is set to ${JSON.stringify(String(src).slice(0, 120))}, which is not a local image. Upload the label in the Workbench (Inspector → Label artwork → Upload) and export again.`
      : `ALDS: the "Label artwork" field of Label-Wrap Pack Shot is empty. Upload ${LABEL_HINT}, in the Inspector, then export again.`;
  return null;
};

/** SAFEGUARD 3: a local label file that could not be loaded. */
export const labelLoadError = (src: string) =>
  `ALDS: the label artwork "${src}" ("Label artwork" field of Label-Wrap Pack Shot) could not be loaded. Choose or upload the image again, then export.`;

/**
 * SAFEGUARD 6: the blank-canvas verdict. `points` are probe points on the package body, projected to
 * normalised device coordinates; `alphaAt(x, y)` reads the alpha (0–255) of a drawing-buffer pixel (origin
 * bottom left, as readPixels). Points off-screen or outside the depth range are skipped; reading stops at the
 * first drawn pixel. Returns true when nothing was drawn where the body should be, false when it was drawn,
 * null when every point is off-screen (no verdict).
 */
export const bodyMissingAt = (
  points: readonly { x: number; y: number; z: number }[],
  width: number,
  height: number,
  alphaAt: (x: number, y: number) => number,
): boolean | null => {
  let tested = 0;
  for (const p of points) {
    if (Math.abs(p.x) > 0.97 || Math.abs(p.y) > 0.97 || Math.abs(p.z) > 1) continue;
    tested++;
    if (alphaAt(Math.round(((p.x + 1) / 2) * (width - 1)), Math.round(((p.y + 1) / 2) * (height - 1))) > 0) return false;
  }
  return tested ? true : null;
};

const reason = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200);

/** SAFEGUARD 4: the WebGL context cannot be created. */
export const webglMessage = (e: unknown) =>
  `ALDS: WebGL is not available in this render browser, so Label-Wrap Pack Shot cannot draw its 3D package (${reason(e)}). ` +
  `The GPU path is --gl=angle (the Workbench default); software rendering is --gl=swangle (slower). Update the graphics driver or render with one of those, then export again.`;

/** SAFEGUARD 4: an error thrown while drawing the scene; one that points at WebGL gets the WebGL message. */
export const sceneMessage = (e: unknown) => {
  const r = reason(e);
  return /webgl|context|gpu|shader/i.test(r) ? webglMessage(e) : `ALDS: Label-Wrap Pack Shot could not draw its 3D scene (${r}). Check the packaging and label settings, then export again.`;
};

/** SAFEGUARD 5: the browser lost the WebGL context. */
export const contextLostMessage = (rendering: boolean) =>
  `ALDS: the render browser lost its WebGL context while drawing Label-Wrap Pack Shot, usually because graphics or system memory ran out. Close other apps and export again (WebGL renders use one browser tab).${rendering ? "" : " Reload the preview to draw it again."}`;

/** SAFEGUARD 6: a rendered frame without the package. */
export const blankFrameMessage = (frame: number) =>
  `ALDS: the 3D package was not drawn at frame ${frame} of Label-Wrap Pack Shot (the WebGL canvas is empty where the package should be), so the render was stopped instead of exporting an empty frame. Export again; if it repeats, render with --gl=angle or --gl=swangle.`;
