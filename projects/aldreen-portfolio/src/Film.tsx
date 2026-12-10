// The film, 9:16. Shots sit on the beat grid in timeline.ts. Each cut is carried by a
// different move: hard cuts in the cold open, a pull back out of a screen, a dive into
// a screen, a strip advance, a whip pan, a fly-through, a focus pull and a light sweep.
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { AS, H, W, useSiteFonts } from './brand';
import { EASE, Grain, SpeedBlur, Vignette, bezier, ramp, velocity } from './lib/Polish';
import { About } from './shots/About';
import { End } from './shots/End';
import { Featured, aboutPushY } from './shots/Featured';
import { Open, aboutPortal } from './shots/Open';
import { Process } from './shots/Process';
import { Range } from './shots/Range';
import { FOCUS_IN, FOCUS_OUT, PUSH_LEN, SHOTS, SWEEP_LEN, WHIP_LEN } from './timeline';

const WHIP = bezier(0.7, 0, 0.3, 1);
const WHIP_FROM = SHOTS.range.from - WHIP_LEN / 2;
const whipP = (f: number) => ramp(f, WHIP_FROM, WHIP_LEN, WHIP);
const SWEEP_FROM = SHOTS.end.from - SWEEP_LEN / 2;

const Finish: React.FC = () => (
  <>
    <Vignette strength={0.34} inner={0.5} color="#000000" cy={0.42} />
    <Grain opacity={0.05} />
  </>
);

export const Film: React.FC = () => {
  const frame = useCurrentFrame();
  const fonts = useSiteFonts();
  if (!fonts) return <AbsoluteFill style={{ background: AS.bg }} />;

  const { about, featured, range, process, end } = SHOTS;
  const portal = aboutPortal(frame);

  // range -> process: the range goes out of focus, the process page comes into focus
  const blurOut = ramp(frame, process.from - FOCUS_OUT, FOCUS_OUT, EASE.exit);
  const blurIn = 1 - ramp(frame, process.from, FOCUS_IN, EASE.out);
  const soft = (q: number, grow: number): React.CSSProperties | undefined =>
    q > 0.002 ? { filter: `blur(${(q * 26).toFixed(2)}px)`, transform: `scale(${(1 + q * grow).toFixed(5)})`, opacity: 1 - q * 0.35 } : undefined;

  // process -> end: a bar of light crosses the frame and the end card is behind it
  const sweep = ramp(frame, SWEEP_FROM, SWEEP_LEN, EASE.smooth);
  const sweepX = -160 + sweep * (W + 320);

  const whip = whipP(frame);
  const whipV = velocity(whipP, frame) * W;

  return (
    <AbsoluteFill style={{ background: AS.bg }}>
      {/* 1 and 2: cold open, studio */}
      {frame < about.from && <Open f={frame} />}

      {/* 3: About. During the dive it is drawn inside its screen in the studio. */}
      {portal && (
        <div style={portal.wrap}>
          <div style={portal.inner}>
            <About t={frame - about.from} />
          </div>
        </div>
      )}
      {frame >= about.from && frame < featured.from + PUSH_LEN && (
        <AbsoluteFill style={{ transform: `translateY(${aboutPushY(frame - featured.from).toFixed(2)}px)` }}>
          <About t={frame - about.from} />
        </AbsoluteFill>
      )}

      {/* 4: featured films, leaving on the whip pan that brings in 5 */}
      {frame >= featured.from && frame < WHIP_FROM + WHIP_LEN && (
        <SpeedBlur vx={-whipV} amount={0.2} max={44} style={{ transform: `translateX(${(-whip * W).toFixed(2)}px)` }}>
          <Featured f={frame - featured.from} />
        </SpeedBlur>
      )}

      {/* 5: creative range */}
      {frame >= WHIP_FROM && frame < process.from && (
        <SpeedBlur vx={-whipV} amount={0.2} max={44} style={{ transform: `translateX(${((1 - whip) * W).toFixed(2)}px)` }}>
          <AbsoluteFill style={soft(blurOut, 0.06)}>
            <Range f={frame - range.from} />
          </AbsoluteFill>
        </SpeedBlur>
      )}

      {/* 6: process */}
      {frame >= process.from && frame < SWEEP_FROM + SWEEP_LEN && (
        <AbsoluteFill style={soft(blurIn, 0.06)}>
          <Process f={frame - process.from} />
        </AbsoluteFill>
      )}

      {/* 7: end card, revealed left to right behind the bar of light */}
      {frame >= SWEEP_FROM && (
        <>
          <AbsoluteFill style={sweep < 1 ? { clipPath: `inset(0 ${Math.max(0, W - sweepX).toFixed(2)}px 0 0)` } : undefined}>
            <End f={frame - end.from} />
          </AbsoluteFill>
          {sweep > 0 && sweep < 1 && (
            <div
              style={{
                position: 'absolute',
                left: sweepX - 90,
                top: 0,
                width: 180,
                height: H,
                background: 'linear-gradient(90deg, rgba(43,174,176,0) 0%, rgba(43,174,176,0.5) 42%, rgba(190,255,255,0.95) 50%, rgba(43,174,176,0.5) 58%, rgba(43,174,176,0) 100%)',
                mixBlendMode: 'screen',
              }}
            />
          )}
        </>
      )}

      <Finish />
    </AbsoluteFill>
  );
};
