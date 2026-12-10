import React from 'react';
import { Composition } from 'remotion';
import { Film } from './Film';
import { FastFilm, type FastProps } from './fast/FastFilm';
import { FPS as FAST_FPS, TOTAL as FAST_TOTAL } from './fast/beats';
import { TOTAL } from './timeline';

const fast = (hook: FastProps['hook']): FastProps => ({ hook, bgm: true });

export const Root: React.FC = () => (
  <>
    {/* the first cut: stills and page captures, 37.5 s */}
    <Composition id="PortfolioVertical" component={Film} durationInFrames={TOTAL} fps={30} width={1080} height={1920} />
    {/* the fast cut: moving clips on the beat, 22 s, with its two hooks */}
    <Composition id="PortfolioFast" component={FastFilm} durationInFrames={FAST_TOTAL} fps={FAST_FPS} width={1080} height={1920} defaultProps={fast('A')} />
    <Composition id="PortfolioFastB" component={FastFilm} durationInFrames={FAST_TOTAL} fps={FAST_FPS} width={1080} height={1920} defaultProps={fast('B')} />
  </>
);
