// Cut 6 → 7. Card: shot-transitions · whip-pan, the hard-brake style
// (demos/transition/shot-transitions/WhipBrakeReal.tsx).
// The camera whips sideways off the list and brakes on the title card. Kept from
// the demo: one continuous speed curve (three frames to get going, then an
// exponential decay) integrated into the position, so the speed never restarts;
// most of the distance in the first third of the time; a long soft tail into
// place; blur along the direction of travel from the actual speed (0.085 x speed,
// capped at 64 px), only while it is fast; both scenes on one horizontal line.
// Changed: the tail is 31 frames instead of 60, because the title card needs
// 64 still frames to be read before the next cut; the two scenes are 2432 px
// apart so the peak speed still reaches about 360 px a frame.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AZ } from '../brand';
import { SpeedBlur, velocity } from '../lib/Polish';
import { DarkStage } from '../lib/Stage';
import { WHIP_AT } from '../timeline';

export const WHIP_F = 31;
export const WHIP_START = WHIP_AT - 5; // 1018: halfway across on beat 70, when neither scene is in frame
export const WHIP_END = WHIP_START + WHIP_F; // 1049
export const WHIP_DISTANCE = 2432; // 38 grid cells: the grid of both scenes and of the stage between them line up
const FRAME_W = 1080;

// progress along the way, from the speed curve e^(-6u/T) * smoothstep(0,3,u)
const STEP = 0.05;
const TABLE = (() => {
  const n = Math.round(WHIP_F / STEP);
  const speed = (u: number) => {
    const r = Math.min(1, u / 3);
    return Math.exp((-6 * u) / WHIP_F) * r * r * (3 - 2 * r);
  };
  const out = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) out[i] = out[i - 1] + ((speed((i - 1) * STEP) + speed(i * STEP)) / 2) * STEP;
  const total = out[n];
  for (let i = 0; i <= n; i++) out[i] /= total;
  return out;
})();
const progress = (u: number) => {
  if (u <= 0) return 0;
  if (u >= WHIP_F) return 1;
  const x = u / STEP;
  const i = Math.floor(x);
  return TABLE[i] + (TABLE[i + 1] - TABLE[i]) * (x - i);
};

/** How far the camera has travelled, in px. */
export const whipDx = (frame: number) => WHIP_DISTANCE * progress(frame - WHIP_START);

export const Whip: React.FC<{ frame: number; outgoing: React.ReactNode; incoming: React.ReactNode }> = ({ frame, outgoing, incoming }) => {
  const dx = whipDx(frame);
  const v = velocity(whipDx, frame);
  const moving = frame >= WHIP_START && frame < WHIP_END;
  return (
    <AbsoluteFill style={{ background: AZ.bg }}>
      <SpeedBlur vx={-v} amount={0.085} max={64}>
        {/* the stage between the two scenes, travelling with them */}
        {moving && <DarkStage gridOffset={28 - (dx % 64)} />}
        {dx < FRAME_W + 80 && <AbsoluteFill style={{ transform: dx ? `translateX(${(-dx).toFixed(2)}px)` : undefined }}>{outgoing}</AbsoluteFill>}
        {dx > WHIP_DISTANCE - FRAME_W - 80 && (
          <AbsoluteFill style={{ transform: dx < WHIP_DISTANCE ? `translateX(${(WHIP_DISTANCE - dx).toFixed(2)}px)` : undefined }}>{incoming}</AbsoluteFill>
        )}
      </SpeedBlur>
    </AbsoluteFill>
  );
};
