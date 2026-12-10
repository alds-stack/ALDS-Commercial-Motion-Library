import React from 'react';
import { Img, staticFile } from 'remotion';
import { W } from '../brand';
import { CSS_W, type View, viewTransform } from './cam';

/** Frame px per CSS px when a capture is drawn 1080 px wide. */
export const K0 = W / CSS_W;
/** A page length (CSS px) in the plate's own coordinates. */
export const c = (n: number) => n * K0;

/**
 * A page capture under a camera view. Children are drawn in page space (use `c()`
 * for CSS px), so anything added to the page moves with the camera.
 */
export const Plate: React.FC<{ src: string; cssHeight: number; view: View; blur?: number; children?: React.ReactNode }> = ({ src, cssHeight, view, blur = 0, children }) => (
  <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: c(cssHeight), ...viewTransform(view), filter: blur > 0.3 ? `blur(${blur.toFixed(2)}px)` : undefined }}>
    <Img src={staticFile(src)} style={{ position: 'absolute', left: 0, top: 0, width: W, height: c(cssHeight) }} />
    {children}
  </div>
);

/** A film still, filling its box (cover). */
export const Still: React.FC<{ id: string; scale?: number; style?: React.CSSProperties }> = ({ id, scale = 1, style }) => (
  <Img
    src={staticFile(`stills/${id}.webp`)}
    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: scale === 1 ? undefined : `scale(${scale.toFixed(5)})`, ...style }}
  />
);
