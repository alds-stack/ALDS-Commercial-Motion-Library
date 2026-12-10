// The picture effects of the fast cut. All of them are short and sit on a cut or a
// landing; nothing here runs all the time.
import React from 'react';
import { AS, H, W } from '../brand';

const fill: React.CSSProperties = { position: 'absolute', inset: 0 };

/** Red and blue pulled apart sideways by d pixels (a lens-fringe kick on a cut). */
export const RgbSplit: React.FC<{ d: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ d, children, style }) => {
  const id = `rgb-${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (Math.abs(d) < 0.5) return <div style={{ ...fill, ...style }}>{children}</div>;
  return (
    <div style={{ ...fill, ...style }}>
      <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
        <filter id={id} x="-4%" y="0%" width="108%" height="100%" colorInterpolationFilters="sRGB">
          <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
          <feOffset in="r" dx={d} result="ro" />
          <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
          <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
          <feOffset in="b" dx={-d} result="bo" />
          <feBlend in="ro" in2="g" mode="screen" result="rg" />
          <feBlend in="rg" in2="bo" mode="screen" />
        </filter>
      </svg>
      <div style={{ ...fill, filter: `url(#${id})` }}>{children}</div>
    </div>
  );
};

export type Move = { x: number; y: number; scale: number; bx: number; by: number };
export const STILL: Move = { x: 0, y: 0, scale: 1, bx: 0, by: 0 };

/** Moves, scales and blurs along the move (x and y in frame widths / heights). */
export const Smear: React.FC<{ move: Move; children: React.ReactNode }> = ({ move, children }) => {
  const id = `smear-${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const blurred = move.bx > 0.3 || move.by > 0.3;
  const transform = `translate(${(move.x * W).toFixed(2)}px, ${(move.y * H).toFixed(2)}px) scale(${move.scale.toFixed(5)})`;
  return (
    <div style={{ ...fill, transform, filter: blurred ? `url(#${id})` : undefined }}>
      {blurred && (
        <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
          <filter id={id} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
            <feGaussianBlur stdDeviation={`${move.bx.toFixed(2)} ${move.by.toFixed(2)}`} />
          </filter>
        </svg>
      )}
      {children}
    </div>
  );
};

export type Dir = 'left' | 'right' | 'up';
const VEC: Record<Dir, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1] };

/**
 * A whip between two shots: the old shot is thrown one way over its last two frames,
 * the new one arrives from the other side and settles in three.
 *   toCut: frames until the cut (2, 1 for the outgoing shot), sinceCut: 0, 1, 2 for the new one
 */
export const whip = (dir: Dir, toCut: number | null, sinceCut: number | null): Move => {
  const [vx, vy] = VEC[dir];
  const blur = (b: number) => (vx ? { bx: b, by: 0 } : { bx: 0, by: b * 1.5 });
  const at = (shift: number, scale: number, b: number): Move => ({ x: vx * shift, y: vy * shift, scale, ...blur(b) });
  if (toCut === 2) return at(0.03, 1.1, 16);
  if (toCut === 1) return at(0.12, 1.32, 54);
  if (sinceCut === 0) return at(-0.12, 1.32, 60);
  if (sinceCut === 1) return at(-0.04, 1.13, 26);
  if (sinceCut === 2) return at(-0.008, 1.04, 8);
  return STILL;
};

/** A zoom through the cut: the old shot rushes at the lens, the new one lands from large. */
export const punch = (toCut: number | null, sinceCut: number | null): Move => {
  if (toCut === 2) return { ...STILL, scale: 1.1, bx: 5, by: 5 };
  if (toCut === 1) return { ...STILL, scale: 1.3, bx: 15, by: 15 };
  if (sinceCut === 0) return { ...STILL, bx: 16, by: 16 };
  if (sinceCut === 1) return { ...STILL, bx: 7, by: 7 };
  if (sinceCut === 2) return { ...STILL, bx: 2.5, by: 2.5 };
  return STILL;
};

/** A thin horizontal flare, the kind an anamorphic lens draws through a bright point. */
export const Streak: React.FC<{ y: number; x?: number; t: number; width?: number; color?: string; strength?: number }> = ({ y, x = W / 2, t, width = W * 1.5, color = AS.accent, strength = 1 }) => {
  if (t <= 0 || t >= 1) return null;
  const grow = 0.25 + 0.75 * (1 - (1 - t) ** 3);
  const fade = (1 - t) ** 1.6 * strength;
  const line = `linear-gradient(90deg, rgba(255,255,255,0) 0%, ${color} 30%, #ffffff 50%, ${color} 70%, rgba(255,255,255,0) 100%)`;
  const at = (h: number, blur: number, opacity: number): React.CSSProperties => ({
    position: 'absolute',
    left: x - width / 2,
    top: y - h / 2,
    width,
    height: h,
    background: line,
    borderRadius: h,
    filter: blur ? `blur(${blur}px)` : undefined,
    opacity: opacity * fade,
    transform: `scaleX(${grow.toFixed(4)})`,
    mixBlendMode: 'screen',
  });
  return (
    <div style={{ ...fill, pointerEvents: 'none' }}>
      <div style={at(90, 34, 0.55)} />
      <div style={at(18, 7, 0.9)} />
      <div style={at(4, 0, 1)} />
    </div>
  );
};

/** A light leak crossing the frame during a whip: a warm bloom and a teal one. */
export const Leak: React.FC<{ t: number; dir: Dir; strength?: number }> = ({ t, dir, strength = 1 }) => {
  if (t <= 0 || t >= 1) return null;
  const [vx, vy] = VEC[dir];
  const amp = Math.sin(Math.PI * t) ** 1.2 * strength;
  // the blooms travel the way the picture is thrown
  const cx = 50 + vx * (t - 0.5) * 120 + (vy ? 28 : 0);
  const cy = 46 + vy * (t - 0.5) * 120 + (vx ? -16 : 0);
  return (
    <div
      style={{
        ...fill,
        pointerEvents: 'none',
        mixBlendMode: 'screen',
        opacity: amp,
        background:
          `radial-gradient(ellipse 70% 46% at ${cx.toFixed(1)}% ${cy.toFixed(1)}%, rgba(255,150,70,0.62) 0%, rgba(255,110,40,0.2) 45%, rgba(255,110,40,0) 72%), ` +
          `radial-gradient(ellipse 60% 40% at ${(100 - cx).toFixed(1)}% ${(cy + 26).toFixed(1)}%, rgba(43,174,176,0.5) 0%, rgba(43,174,176,0) 70%)`,
      }}
    />
  );
};

/** A small decaying shake for the frames after an impact (not a handheld wobble). */
export const shake = (f: number, amp = 12, frames = 9): [number, number] => {
  if (f < 0 || f >= frames) return [0, 0];
  const k = (1 - f / frames) ** 2 * amp;
  return [Math.sin(f * 2.4 + 0.6) * k, Math.cos(f * 3.1) * k * 0.8];
};
