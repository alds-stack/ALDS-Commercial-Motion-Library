// Cut 9 → 10, the spin zoom. No card of its own; kept deliberately simple
// (BRIEF.md, section 8). Over ten frames the outgoing picture turns 12 degrees and
// rushes in to 1.5x with blur; the end card starts turned 12 degrees the other way
// at 1.5x and settles in twelve frames, so the turn carries on through the cut in
// one direction. No flash.
import type React from 'react';
import { Easing, interpolate } from 'remotion';
import { SAFE_V } from '../brand';
import { SPIN_AT } from '../timeline';

const OUT_F = 10;
const IN_F = 12;
const DEGREES = 12;
const SCALE = 1.5;
const BLUR = 10;
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export const SPIN_FROM = SPIN_AT - OUT_F; // 1583
export const SPIN_SETTLED = SPIN_AT + IN_F; // 1605

const spun = (p: number, sign: 1 | -1): React.CSSProperties => ({
  transform: `rotate(${(sign * DEGREES * p).toFixed(3)}deg) scale(${(1 + (SCALE - 1) * p).toFixed(4)})`,
  transformOrigin: `${SAFE_V.cx}px ${SAFE_V.cy}px`,
  filter: p > 0.02 ? `blur(${(BLUR * p).toFixed(2)}px)` : undefined,
});

/** Style for the outgoing shot. Empty outside the spin. */
export const spinOut = (frame: number): React.CSSProperties =>
  frame < SPIN_FROM ? {} : spun(interpolate(frame, [SPIN_FROM, SPIN_AT], [0, 1], { ...clamp, easing: Easing.in(Easing.quad) }), 1);

/** Style for the incoming shot. Empty once it has settled. */
export const spinIn = (frame: number): React.CSSProperties =>
  frame >= SPIN_SETTLED ? {} : spun(interpolate(frame, [SPIN_AT, SPIN_SETTLED], [1, 0], { ...clamp, easing: Easing.out(Easing.cubic) }), -1);
