// Shot 1. Card: trailer-grammar-moves · trailer-bumper
// (demos/rhythm/trailer-grammar-moves/TrailerBumper.tsx).
// Three 9-frame cuts with a slight push, six frames of pure black, then the title.
// Kept from the demo: equal 9f cuts, the 1 → 1.04 push inside each cut, an empty
// black beat, a 16f title fade with a 44px rise, tracking that settles over 30f.
// Added for this film: the line under the title, and a push-through exit.
import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { AZ, FONT, SAFE_V, useSiteFonts } from '../brand';
import { EASE, Grain, Vignette, mix, ramp } from '../lib/Polish';
import { DarkStage, Finish, Streak } from '../lib/Stage';
import layout from '../layout.json';

export const OPEN_DURATION = 165;

const CUT_2 = 9;
const CUT_3 = 18;
const BLACK = 27;
const TITLE = 33;
const TITLE_IN = 16;
const SETTLED = TITLE + 30;
const SUB = 50; // the line under the title: in by frame 66, so it has 87 still frames before the exit
const CRASH = 12; // push-through exit: the last 12 frames

const K = 1080 / 430; // phone capture → frame width
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const push = (frame: number, start: number) => interpolate(frame, [start, start + 9], [1, 1.04], clamp);

const Cut: React.FC<{ s: number; bg: string; children: React.ReactNode }> = ({ s, bg, children }) => (
  <AbsoluteFill style={{ background: bg, overflow: 'hidden' }}>
    <AbsoluteFill style={{ transform: `scale(${s})`, transformOrigin: `${SAFE_V.cx}px ${SAFE_V.cy}px` }}>{children}</AbsoluteFill>
    <Vignette strength={0.5} inner={0.45} color="#000000" cy={0.42} />
    <Grain opacity={0.08} />
  </AbsoluteFill>
);

export const OpenBumper: React.FC = () => {
  const frame = useCurrentFrame();
  useSiteFonts();

  // ---- three cuts: three clearly different pictures ----
  if (frame < BLACK) {
    if (frame < CUT_2) {
      // 1: the Proof-first angle card, close
      const w = 880;
      const h = (w * layout.v.angle.proof.h) / layout.v.angle.proof.w;
      return (
        <Cut s={push(frame, 0)} bg={AZ.bg}>
          <DarkStage haze={{ x: 540, y: 760, w: 1500, h: 1500, o: 0.7 }} />
          <Img src={staticFile('textures/v/angle-proof.png')} style={{ position: 'absolute', left: (1080 - w) / 2, top: SAFE_V.cy - h / 2, width: w, height: h, borderRadius: 54 }} />
        </Cut>
      );
    }
    if (frame < CUT_3) {
      // 2: the row of workflow tabs with the step panel under it (section heading kept out of frame)
      const fromY = 205;
      return (
        <Cut s={push(frame, CUT_2)} bg={AZ.bg}>
          <DarkStage />
          <div style={{ position: 'absolute', left: 0, top: 240, width: 1080, height: 1240, overflow: 'hidden' }}>
            <Img src={staticFile('textures/v/workflow-01.png')} style={{ position: 'absolute', left: 0, top: -fromY * K, width: 1080, height: layout.v.workflow.section.h * K }} />
          </div>
        </Cut>
      );
    }
    // 3: the first step, close enough to fill the width without cropping its title
    const Z = 2.85;
    const title = layout.v.affi.stepTitles[0];
    const step = layout.v.affi.steps[0];
    const fx = title.x + title.w / 2 - 6;
    const fy = step.y + step.h * 0.45;
    return (
      <Cut s={push(frame, CUT_3)} bg={AZ.lightBg}>
        <Img src={staticFile('textures/v/affi.png')} style={{ position: 'absolute', left: SAFE_V.cx - fx * Z, top: SAFE_V.cy - fy * Z, width: 430 * Z, height: layout.v.affi.section.h * Z }} />
      </Cut>
    );
  }

  // ---- the black beat: nothing on screen ----
  if (frame < TITLE) return <AbsoluteFill style={{ background: '#000000' }} />;

  // ---- the title ----
  const opacity = interpolate(frame, [TITLE, TITLE + TITLE_IN], [0, 1], { ...clamp, easing: Easing.out(Easing.quad) });
  const rise = interpolate(frame, [TITLE, TITLE + TITLE_IN], [44, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  const track = mix(0.05, 0.012, ramp(frame, TITLE, SETTLED - TITLE, EASE.out));
  const lightUp = ramp(frame, TITLE, 12, EASE.out);
  const sub = ramp(frame, SUB, 16, EASE.out);
  const crash = interpolate(frame, [OPEN_DURATION - CRASH, OPEN_DURATION - 1], [0, 1], { ...clamp, easing: Easing.in(Easing.quad) });

  return (
    <AbsoluteFill style={{ background: '#000000', overflow: 'hidden' }}>
      <AbsoluteFill style={{ opacity: lightUp }}>
        <DarkStage haze={{ x: 540, y: 760, w: 1500, h: 820 }} />
      </AbsoluteFill>
      <AbsoluteFill
        style={{
          transform: `scale(${1 + crash * 0.2})`,
          transformOrigin: `${SAFE_V.cx}px ${SAFE_V.cy}px`,
          filter: crash > 0.01 ? `blur(${(crash * 9).toFixed(2)}px)` : undefined,
          opacity: 1 - crash * 0.55,
        }}
      >
        <div style={{ position: 'absolute', left: 0, right: 0, top: 500, textAlign: 'center', transform: `translateY(${rise}px)` }}>
          <div
            style={{
              opacity,
              fontFamily: FONT.display,
              fontSize: 178,
              lineHeight: 0.9,
              letterSpacing: `${track.toFixed(4)}em`,
              color: AZ.text,
              whiteSpace: 'nowrap',
            }}
          >
            PLAN YOUR NEXT
            <br />
            <span style={{ color: AZ.accent }}>PRODUCT VIDEO.</span>
          </div>
        </div>
        <Streak y={838} opacity={opacity * 0.9} />
        <div
          style={{
            position: 'absolute',
            left: 110,
            right: 110,
            top: 900,
            textAlign: 'center',
            opacity: sub,
            transform: `translateY(${(1 - sub) * 16}px)`,
            fontFamily: FONT.sans,
            fontWeight: 500,
            fontSize: 56,
            lineHeight: 1.3,
            color: AZ.muted,
            textWrap: 'balance',
          }}
        >
          Build a video plan around your chosen creator and product.
        </div>
      </AbsoluteFill>
      <Finish />
    </AbsoluteFill>
  );
};
