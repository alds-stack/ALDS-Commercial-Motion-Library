import type { PropField } from "./types";
import { EASE, clamp01 } from "./motion";

/**
 * Zoom move: a camera that zooms in to a turning point and back out (or out and back in) over one clip.
 *
 * Presets share these fields so that two clips with the same start, length and zoom settings move as one
 * camera. Give the layer behind the product a smaller zoom amount than the product for a little depth
 * (parallax): the Water Drip background defaults to 1.15×, Label-Wrap Pack Shot to 1.4×.
 *
 * The move runs on clip time, not on a preset's start delay, so every layer of a shot turns at the same frame.
 */
export const ZOOM_OPTIONS: { value: string; label: string }[] = [
  { value: "none", label: "None" },
  { value: "in-out", label: "Zoom in, then out" },
  { value: "out-in", label: "Zoom out, then in" },
];

export const zoomFields = (group: string, o: { amount?: number } = {}): PropField[] => [
  { type: "select", key: "zoomMove", label: "Zoom move", default: "none", options: ZOOM_OPTIONS, group },
  { type: "slider", key: "zoomAmount", label: "Zoom amount at the closest point", default: o.amount ?? 1.4, min: 1, max: 2.5, step: 0.05, unit: "×", group },
  { type: "slider", key: "zoomPeak", label: "Turning point (% of the clip)", default: 50, min: 10, max: 90, step: 1, unit: "%", group },
  { type: "slider", key: "zoomHold", label: "Hold at the turning point", default: 0.4, min: 0, max: 3, step: 0.05, unit: "s", group },
];

export interface ZoomMove {
  /** "none", "in-out" or "out-in" */
  move: string;
  /** zoom factor at the closest point (1 = no zoom) */
  amount: number;
  /** turning point, % of the clip */
  peak: number;
  /** seconds held at the turning point */
  hold: number;
}

/**
 * Zoom factor (≥ 1) at `t` seconds into a clip of `clipSec` seconds. A pure function of its arguments.
 *
 * "in-out": 1× at the start, eased in to `amount` at the turning point, held, eased back out to 1× by the end of
 * the clip. "out-in" is the reverse (starts and ends at `amount`, 1× at the turning point). Both halves use the
 * "move" curve and are interpolated in log space, so the zoom speed looks even at any amount.
 */
export const zoomAt = (z: ZoomMove, t: number, clipSec: number): number => {
  if ((z.move !== "in-out" && z.move !== "out-in") || !(z.amount > 1) || !Number.isFinite(z.amount)) return 1;
  const total = Number.isFinite(clipSec) && clipSec > 0 ? clipSec : 1;
  const peak = clamp01((Number.isFinite(z.peak) ? z.peak : 50) / 100) * total;
  const hold = Math.min(total, Math.max(0, Number.isFinite(z.hold) ? z.hold : 0));
  const reach = Math.max(0, peak - hold / 2); // the turning point is reached here
  const leave = Math.min(total, peak + hold / 2); // and left here
  const time = Number.isFinite(t) ? t : 0;
  let k: number; // 0 = the framing at the clip start and end, 1 = the framing at the turning point
  if (time < reach) k = EASE.move(clamp01(time / reach));
  else if (time <= leave || leave >= total) k = 1;
  else k = 1 - EASE.move(clamp01((time - leave) / (total - leave)));
  return Math.pow(z.amount, z.move === "in-out" ? k : 1 - k);
};
