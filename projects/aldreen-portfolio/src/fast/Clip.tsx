// A piece of one of the films, played from a given second at a given speed. The speed
// can change over the clip (a ramp); the source time is the sum of the speeds so far,
// which is how Remotion wants a changing speed done (docs: videos/accelerated-video).
import React from 'react';
import { OffthreadVideo, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { EASE, mix } from '../lib/Polish';
import { FPS } from './beats';

export type ClipSpec = {
  film: string;
  /** where the clip starts in the film, in seconds */
  at: number;
  /** playback speed, or [from, to] for a ramp */
  rate?: number | number[];
  /** the one landscape film: play it wide, on black */
  wide?: boolean;
  beats?: number;
  /** crop in, to keep a film's own captions or tags out of the way of the reel's words */
  zoom?: number;
  /** the crop's vertical anchor, 0 (top) to 100 (bottom) */
  oy?: number;
};

const rateAt = (spec: ClipSpec, i: number, len: number): number => {
  const r = spec.rate ?? 1;
  if (typeof r === 'number') return r;
  return mix(r[0], r[1], EASE.out(len <= 1 ? 1 : i / (len - 1)));
};

/** Source position, in composition frames, of the clip's local frame. */
export const sourceFrame = (spec: ClipSpec, local: number, len: number): number => {
  let t = spec.at * FPS;
  for (let i = 0; i < local; i++) t += rateAt(spec, i, len);
  return Math.max(0, Math.round(t));
};

// One light grade over every film, so thirteen different looks sit in one reel.
export const GRADE = 'contrast(1.07) saturate(1.06) brightness(0.985)';

export const Clip: React.FC<{
  spec: ClipSpec;
  /** frames since the clip started */
  local: number;
  /** the clip's length in frames (for ramps and the push) */
  len: number;
  /** how far the frame pushes in over the clip */
  push?: number;
  /** extra scale on top (a landing, for instance) */
  scale?: number;
  style?: React.CSSProperties;
}> = ({ spec, local, len, push = 0.05, scale = 1, style }) => {
  const frame = useCurrentFrame();
  const s = scale * (spec.zoom ?? 1) * (1.02 + push * Math.min(1, local / Math.max(1, len)));
  return (
    <Sequence from={frame} layout="none">
      <OffthreadVideo
        src={staticFile(`films/${spec.film}.mp4`)}
        trimBefore={sourceFrame(spec, local, len)}
        muted
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transformOrigin: `50% ${spec.oy ?? 50}%`, transform: `scale(${s.toFixed(5)})`, filter: GRADE, ...style }}
      />
    </Sequence>
  );
};
