import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AZ, SAFE_V, gridBg } from '../brand';
import { Grain, Vignette } from './Polish';

/**
 * The dark grid stage every title card and page plate sits on.
 * `zoom` scales the grid and the glow about the safe-area centre without ever
 * uncovering the frame edges (used when the camera pulls back or pushes in).
 */
export const DarkStage: React.FC<{
  haze?: { x: number; y: number; w: number; h: number; o?: number };
  gridOffset?: number;
  zoom?: number;
  children?: React.ReactNode;
}> = ({ haze, gridOffset = 28, zoom = 1, children }) => {
  const about = (v: number, c: number) => c + (v - c) * zoom;
  const cell = 64 * zoom;
  return (
    <AbsoluteFill
      style={{
        ...gridBg(AZ.bg, AZ.darkGrid, gridOffset),
        ...(zoom === 1
          ? null
          : { backgroundSize: `${cell.toFixed(3)}px ${cell.toFixed(3)}px`, backgroundPosition: `${about(gridOffset, SAFE_V.cx).toFixed(2)}px ${about(0, SAFE_V.cy).toFixed(2)}px` }),
        overflow: 'hidden',
      }}
    >
      {haze && (
        <div
          style={{
            position: 'absolute',
            left: about(haze.x - haze.w / 2, SAFE_V.cx),
            top: about(haze.y - haze.h / 2, SAFE_V.cy),
            width: haze.w * zoom,
            height: haze.h * zoom,
            opacity: haze.o ?? 1,
            background: 'radial-gradient(ellipse, rgba(32,214,199,0.24), rgba(32,214,199,0.07) 46%, rgba(32,214,199,0) 70%)',
          }}
        />
      )}
      {children}
    </AbsoluteFill>
  );
};

/** A thin horizontal light streak under a title. */
export const Streak: React.FC<{ y: number; opacity?: number }> = ({ y, opacity = 1 }) => (
  <div
    style={{
      position: 'absolute',
      left: '-8%',
      right: '-8%',
      top: y,
      height: 3,
      opacity,
      background: 'linear-gradient(90deg, rgba(138,243,232,0) 6%, rgba(138,243,232,0.82) 50%, rgba(138,243,232,0) 94%)',
      boxShadow: '0 0 70px 16px rgba(32,214,199,0.22)',
    }}
  />
);

/** Film finish: vignette and grain. Goes over everything except the black beat. */
export const Finish: React.FC<{ tone?: 'dark' | 'light' }> = ({ tone = 'dark' }) =>
  tone === 'dark' ? (
    <>
      <Vignette strength={0.62} inner={0.42} color="#000000" cy={0.42} />
      <Grain opacity={0.09} />
    </>
  ) : (
    <>
      <Vignette strength={0.2} inner={0.5} color="#111614" cy={0.42} />
      <Grain opacity={0.06} />
    </>
  );
