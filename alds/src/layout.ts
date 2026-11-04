import { useVideoConfig } from "remotion";

/**
 * Frame-aware layout. Presets are drawn in "units" where 1u = 1px on a 1080-wide short side,
 * so the same preset reads correctly at 1080×1920, 1920×1080 and 1080×1080.
 */
export const useFrameBox = () => {
  const { width, height } = useVideoConfig();
  const u = Math.min(width, height) / 1080;
  const portrait = height > width * 1.2;
  const landscape = width > height * 1.2;
  return { width, height, u, portrait, landscape, safe: safeInsets(width, height) };
};
export type FrameBox = ReturnType<typeof useFrameBox>;

/**
 * Conservative social safe zone for vertical video (TikTok / Reels / Shorts overlay their own UI):
 * top 12% (status + header), bottom 22% (caption, CTA, audio row), right 13% (action rail), left 6%.
 * Landscape / square frames use a plain 6% title-safe margin. The Workbench draws the same
 * rectangle as a preview-only guide.
 */
export const safeInsets = (width: number, height: number) => {
  if (height > width * 1.2) {
    return { top: height * 0.12, bottom: height * 0.22, left: width * 0.06, right: width * 0.13 };
  }
  const m = Math.min(width, height) * 0.06;
  return { top: m, bottom: m, left: m, right: m };
};

/** Pick a value by frame shape. */
export const byShape = <T,>(box: FrameBox, portrait: T, landscape: T, square: T = portrait) =>
  box.portrait ? portrait : box.landscape ? landscape : square;
