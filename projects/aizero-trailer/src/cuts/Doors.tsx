// Cut 8 → 9. Card: page-turn-transitions · barn-door-split
// (demos/transition/page-turn-transitions/BarnDoorSplit.tsx).
// The four-panel poster splits down its middle seam and the two halves slide out
// like doors; the five-step rail comes up from behind. Kept from the demo: a
// hairline of light drawn along the seam first (10 frames), the gap easing open
// to 16 px (10 frames), then both doors accelerating out over 24 frames on
// bezier(0.42,0,0.8,0.25) with blur from their speed; a 10 px lit edge on each
// door and light staining the door faces near the seam; the new page rising from
// 1.08 to 1, starting two frames after the doors. Changed: sizes are for a
// 1080-wide frame; the light through the seam is kept to a narrow glow instead of
// the demo's over-exposed beam, because this film rations whole-frame flashes.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { EASE, SpeedBlur, bezier, mix, ramp, velocity } from '../lib/Polish';
import { DOORS_AT } from '../timeline';

// The demo gives the hairline and the gap 10 frames each; 8 here, so the four panels
// stay whole for the 132 frames their 88 characters need.
const CRACK_AT = DOORS_AT - 16; // the hairline starts
const GAP_AT = DOORS_AT - 8; // the gap starts to open
const SLIDE_F = 24;
const SLIDE_EASE = bezier(0.42, 0, 0.8, 0.25);
const TRAVEL = 584; // each door is 540 wide; it has to clear the frame with its blur
const HALF = 540;

export const DOORS_FROM = CRACK_AT; // 1262: from here the poster is drawn as two doors
export const DOORS_GAP_AT = GAP_AT; // 1270: from here the next shot shows through the gap
export const DOORS_OPEN = DOORS_AT + SLIDE_F; // 1302: both doors are out of frame

const gapAt = (f: number) => 16 * ramp(f, GAP_AT, 8, EASE.exit);
const slideAt = (f: number) => TRAVEL * ramp(f, DOORS_AT, SLIDE_F, SLIDE_EASE);
const doorAt = (f: number) => gapAt(f) / 2 + slideAt(f); // how far one door has moved

/** Scale of the page behind the doors. */
export const doorsUnderScale = (frame: number) => mix(1.08, 1, ramp(frame, DOORS_AT + 2, 36, EASE.snappy));
export const DOORS_SETTLED = DOORS_AT + 2 + 36; // 1316

const Door: React.FC<{ side: 'left' | 'right'; offset: number; vx: number; light: number; edge: number; children: React.ReactNode }> = ({ side, offset, vx, light, edge, children }) => {
  const left = side === 'left';
  const toward = left ? '270deg' : '90deg'; // gradients run from the seam outward
  return (
    <SpeedBlur vx={left ? -vx : vx} amount={0.09} max={22}>
      <div style={{ position: 'absolute', top: 0, left: left ? 0 : HALF, width: HALF, height: 1920, overflow: 'hidden', transform: `translateX(${(left ? -offset : offset).toFixed(2)}px)` }}>
        <div style={{ position: 'absolute', top: 0, left: left ? 0 : -HALF, width: 1080, height: 1920 }}>{children}</div>
        {light > 0.01 && (
          <div
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              [left ? 'right' : 'left']: 0,
              width: 350,
              opacity: light,
              mixBlendMode: 'screen',
              background: `linear-gradient(${toward}, rgba(138,243,232,0.36) 0%, rgba(138,243,232,0.1) 30%, rgba(138,243,232,0) 100%)`,
            }}
          />
        )}
        {edge > 0.01 && (
          <div
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              [left ? 'right' : 'left']: 0,
              width: 10,
              opacity: edge,
              background: `linear-gradient(${toward}, #eafffb 0%, #20d6c7 35%, #06302c 100%)`,
            }}
          />
        )}
      </div>
    </SpeedBlur>
  );
};

/** The glow that comes through the seam, drawn over the page behind and under the doors. */
export const DoorsSeamGlow: React.FC<{ frame: number }> = ({ frame }) => {
  const glow = ramp(frame, GAP_AT, 12, EASE.exit) * (1 - ramp(frame, DOORS_AT + 4, 14, EASE.out));
  if (glow < 0.01) return null;
  const half = doorAt(frame) + 60;
  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: HALF - half,
        width: half * 2,
        opacity: glow,
        mixBlendMode: 'screen',
        background: 'linear-gradient(90deg, rgba(138,243,232,0) 0%, rgba(138,243,232,0.28) 40%, rgba(234,255,251,0.45) 50%, rgba(138,243,232,0.28) 60%, rgba(138,243,232,0) 100%)',
      }}
    />
  );
};

/** `poster` is the outgoing picture, held still; it is drawn once in each door. */
export const Doors: React.FC<{ frame: number; poster: React.ReactNode }> = ({ frame, poster }) => {
  if (frame < DOORS_FROM || frame >= DOORS_OPEN) return null;
  const door = doorAt(frame);
  const vx = velocity(doorAt, frame);
  const crack = ramp(frame, CRACK_AT, 8, EASE.snappy);
  const seamLight = ramp(frame, CRACK_AT, 12, EASE.out);
  const doorLight = seamLight * (1 - ramp(frame, DOORS_AT, 14, EASE.out) * 0.6);
  const edge = frame >= GAP_AT ? 1 : 0;
  return (
    <AbsoluteFill>
      <Door side="left" offset={door} vx={vx} light={doorLight} edge={edge}>
        {poster}
      </Door>
      <Door side="right" offset={door} vx={vx} light={doorLight} edge={edge}>
        {poster}
      </Door>
      {/* where it will split: a hairline of light drawn from the middle of the seam, up and down */}
      {crack > 0 && frame < DOORS_AT + 4 && (
        <div
          style={{
            position: 'absolute',
            left: HALF - 1,
            top: 0,
            width: 2,
            height: 1920,
            transform: `scaleY(${crack.toFixed(4)})`,
            transformOrigin: '50% 770px',
            opacity: 1 - ramp(frame, DOORS_AT, 4, EASE.out),
            background: 'linear-gradient(180deg, rgba(138,243,232,0) 0%, #8af3e8 22%, #eafffb 40%, #8af3e8 60%, rgba(138,243,232,0) 100%)',
            boxShadow: '0 0 22px 4px rgba(32,214,199,0.85)',
          }}
        />
      )}
    </AbsoluteFill>
  );
};
