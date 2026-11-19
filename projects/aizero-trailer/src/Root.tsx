import React from 'react';
import { AbsoluteFill, Composition } from 'remotion';
import { MotionTest, MOTION_TEST_TOTAL } from './MotionTest';
import { AngleCardsScene } from './shots/AngleCards';
import { AngleTitle, ANGLE_TITLE_DURATION } from './shots/AngleTitle';
import { ListShot, LIST_DURATION } from './shots/ListShot';
import { Panels, PANELS_DURATION } from './shots/Panels';
import { Steps, STEPS_DURATION } from './shots/Steps';
import { EndCard, END_DURATION } from './shots/EndCard';

const V = { fps: 30, width: 1080, height: 1920 } as const;

// the three-card scene on its own: frame 0 Problem-first centred, 30 Proof-first, 60 Question-first
const AngleCardsPreview: React.FC = () => (
  <AbsoluteFill style={{ background: '#050505' }}>
    <AngleCardsScene pos={0} />
  </AbsoluteFill>
);

export const Root: React.FC = () => (
  <>
    <Composition id="MotionTestVertical" component={MotionTest} durationInFrames={MOTION_TEST_TOTAL} {...V} />
    {/* one composition per shot, for checking single frames while a shot is being built */}
    <Composition id="AngleCardsPreview" component={AngleCardsPreview} durationInFrames={30} {...V} />
    <Composition id="ShotAngleTitle" component={AngleTitle} durationInFrames={ANGLE_TITLE_DURATION} {...V} />
    <Composition id="ShotList" component={ListShot} durationInFrames={LIST_DURATION} {...V} />
    <Composition id="ShotPanels" component={Panels} durationInFrames={PANELS_DURATION} {...V} />
    <Composition id="ShotSteps" component={Steps} durationInFrames={STEPS_DURATION} {...V} />
    <Composition id="ShotEnd" component={EndCard} durationInFrames={END_DURATION} {...V} />
  </>
);
