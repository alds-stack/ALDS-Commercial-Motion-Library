// Camera maths for page captures. A capture is a phone-layout screenshot, 430 CSS px
// wide. A view is the part of the page the frame shows: its left, top and width in
// CSS px (the height follows from 9:16).
import type React from 'react';
import { W } from '../brand';

export const CSS_W = 430;
export type View = { x: number; y: number; w: number };
export type Pt = [number, number];

/** Transform for a capture drawn 1080 px wide at the frame's top left (origin 0 0). */
export const viewTransform = (v: View): React.CSSProperties => {
  const s = CSS_W / v.w;
  const k = W / v.w;
  return { transformOrigin: '0 0', transform: `translate(${(-v.x * k).toFixed(3)}px, ${(-v.y * k).toFixed(3)}px) scale(${s.toFixed(6)})` };
};

/** Where a page point lands in the frame under a view. */
export const toFrame = (v: View, p: Pt): Pt => [((p[0] - v.x) * W) / v.w, ((p[1] - v.y) * W) / v.w];

/**
 * A zoom from view a to view b. The width changes geometrically, so the zoom
 * speed looks even, and the position follows the width, so the move heads
 * straight for its target instead of sliding sideways first.
 */
export const zoomView = (a: View, b: View, t: number): View => {
  if (Math.abs(a.w - b.w) < 1e-6) return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w };
  const w = a.w * Math.pow(b.w / a.w, t);
  const u = (w - b.w) / (a.w - b.w);
  return { x: b.x + (a.x - b.x) * u, y: b.y + (a.y - b.y) * u, w };
};

/** The 9:16 view centred on a page point. */
export const viewAt = (cx: number, cy: number, w: number): View => ({ x: cx - w / 2, y: cy - (w * 16) / 9 / 2, w });

/**
 * CSS matrix3d that draws a w×h element (transform-origin 0 0) onto four frame
 * points, clockwise from the top left. Heckbert's square-to-quad mapping.
 */
export const quadMatrix = (w: number, h: number, q: Pt[]): string => {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den;
  const hh = (dx1 * sy - sx * dy1) / den;
  const a = (x1 - x0 + g * x1) / w, b = (x3 - x0 + hh * x3) / h, c = x0;
  const d = (y1 - y0 + g * y1) / w, e = (y3 - y0 + hh * y3) / h, f = y0;
  const n = (v: number) => v.toFixed(8);
  return `matrix3d(${n(a)},${n(d)},0,${n(g / w)}, ${n(b)},${n(e)},0,${n(hh / h)}, 0,0,1,0, ${n(c)},${n(f)},0,1)`;
};

export const lerpPt = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
