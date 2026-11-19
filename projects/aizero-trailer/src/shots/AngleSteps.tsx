// Shot 5b. The three real angle cards step one place, twice, the way the site's own
// carousel moves: Problem-first hands the centre to Proof-first, then to Question-first.
// Each step starts on a beat and takes 10 frames; the centred card then sits still for
// at least 20 frames so its name can be read. No card of its own in the library; kept
// deliberately simple (BRIEF.md, section 8).
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { useSiteFonts } from '../brand';
import { EASE, SpeedBlur, ramp, velocity } from '../lib/Polish';
import { DarkStage, Finish } from '../lib/Stage';
import { ANGLE_CENTRE, ANGLE_PITCH, AngleCardsScene } from './AngleCards';
import { CARD_STEPS, SHOTS } from '../timeline';

export const ANGLE_STEPS_DURATION = SHOTS.angleCards.duration; // 63

const STEP_F = 10;
const STEP_AT = CARD_STEPS.map((f) => f - SHOTS.angleCards.from); // local 0 and 30
const posAt = (f: number) => STEP_AT.reduce((p, at) => p + ramp(f, at, STEP_F, EASE.swift), 0);

export const AngleSteps: React.FC = () => {
  const frame = useCurrentFrame();
  useSiteFonts();
  const pos = posAt(frame);
  const vx = -velocity(posAt, frame) * ANGLE_PITCH; // px per frame; the cards travel left
  return (
    <AbsoluteFill style={{ background: '#050505' }}>
      <DarkStage haze={{ x: ANGLE_CENTRE.x, y: ANGLE_CENTRE.y, w: 1700, h: 1500, o: 0.75 }} />
      <SpeedBlur vx={vx} amount={0.1} max={18}>
        <AngleCardsScene pos={pos} stage={false} />
      </SpeedBlur>
      <Finish />
    </AbsoluteFill>
  );
};
