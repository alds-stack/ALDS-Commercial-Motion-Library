// Shot 10: end card. Placeholder until the shot is built.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { SHOTS } from '../timeline';

export const END_DURATION = SHOTS.end.duration;

export const EndCard: React.FC = () => <AbsoluteFill style={{ background: '#050505' }} />;
