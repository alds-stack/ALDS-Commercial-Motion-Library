// Cut 4 → 5a. Card: transition-hidden-cut · invisible-cut
// (demos/transition/transition-hidden-cut/InvisibleCut.tsx).
// A dark, out-of-focus shape passes close to the lens from right to left. On the
// frame its solid core covers the whole picture, the language card is swapped for
// the Angle Zero letters. Kept from the demo: 14 frames, bezier(0.3,0,0.7,1), a
// solid core wider than the frame with soft edges on both sides (the softness is
// the blur), a soft shadow running ahead of it, a rim of light on its leading edge,
// and the picture dragged 28 px with it before the cut and settling back after.
// Changed: the sizes are for a 1080-wide frame and the colours are the site's.
// Left out: the demo's slow pan through the whole shot, because both shots here
// hold still while their lines are read.
import React from 'react';
import { EASE, bezier, mix, ramp } from '../lib/Polish';
import { SWEEP_AT } from '../timeline';

const SWEEP_F = 14;
export const SWEEP_START = SWEEP_AT - SWEEP_F / 2; // 566
export const SWEEP_END = SWEEP_START + SWEEP_F; // 580
const SOFT = 200; // soft edge on each side
const CORE = 1700; // solid middle: wider than the frame, so one whole frame is fully covered
const WIDTH = CORE + SOFT * 2;
const LEAD = 360; // the shadow it throws ahead
const START_X = 1100;
const END_X = -WIDTH - 20;
const SWEEP_EASE = bezier(0.3, 0, 0.7, 1);

/** Left edge of the shape. */
export const sweepX = (frame: number) => mix(START_X, END_X, ramp(frame, SWEEP_START, SWEEP_F, SWEEP_EASE));

/** True when the solid core covers the whole 1080-wide frame. */
export const sweepCovers = (frame: number) => {
  const x = sweepX(frame);
  return x + SOFT <= 0 && x + SOFT + CORE >= 1080;
};

/** Sideways drag on the picture: pulled left before the cut, settling from the right after it. */
export const sweepShove = (frame: number) =>
  frame < SWEEP_AT
    ? -28 * ramp(frame, SWEEP_START - 2, SWEEP_AT - SWEEP_START + 2, EASE.exit)
    : 28 * (1 - ramp(frame, SWEEP_AT, 14, EASE.out));

export const SweepShape: React.FC<{ frame: number }> = ({ frame }) => {
  if (frame < SWEEP_START || frame > SWEEP_END) return null;
  const x = sweepX(frame);
  return (
    <>
      <div
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: x - LEAD,
          width: LEAD + SOFT,
          background: `linear-gradient(90deg, rgba(2,8,7,0) 0px, rgba(2,8,7,0.38) ${LEAD}px, rgba(2,8,7,0.5) ${LEAD + SOFT}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: -40,
          bottom: -40,
          left: x,
          width: WIDTH,
          background: `linear-gradient(90deg, rgba(3,12,11,0) 0px, rgba(3,12,11,0.85) ${SOFT * 0.6}px, #030c0b ${SOFT}px, #020807 ${SOFT + CORE}px, rgba(2,8,7,0.8) ${SOFT + CORE + SOFT * 0.4}px, rgba(2,8,7,0) ${WIDTH}px)`,
        }}
      >
        {/* light catching the leading edge, so it reads as an object and not a fade */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: SOFT * 0.35,
            width: 150,
            background: 'linear-gradient(90deg, rgba(32,214,199,0) 0%, rgba(32,214,199,0.34) 45%, rgba(32,214,199,0) 100%)',
          }}
        />
      </div>
    </>
  );
};
