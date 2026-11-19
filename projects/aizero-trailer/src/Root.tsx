import React from 'react';
import { Composition } from 'remotion';
import { MotionTest, MOTION_TEST_TOTAL } from './MotionTest';

export const Root: React.FC = () => (
  <>
    <Composition id="MotionTestVertical" component={MotionTest} durationInFrames={MOTION_TEST_TOTAL} fps={30} width={1080} height={1920} />
  </>
);
