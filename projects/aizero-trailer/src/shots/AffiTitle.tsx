// Shot 2. Card: lead-word-zoom-assemble
// (demos/typography/lead-word-zoom-assemble/LeadWordZoomAssemble.tsx).
// The first word fills the frame and keeps pushing 6%, then one curve shrinks it
// to size while the line slides into place and the second word is pushed in.
// Kept from the demo: every timing and curve, the measured pivot (first word's
// centre, on the baseline), words pushed in rather than faded. Changed: text,
// fonts, colours, a longer still (48f, so the line can be read), the frame is
// 9:16, and the exit: the demo crashes in, this film already used that move on the
// cut before, so here the camera pulls back and the title drops away (BRIEF.md,
// section 8, "pull-back"). The next shot arrives from 1.8x, so the two read as one
// move backwards.
import React, { Fragment, useEffect, useRef, useState } from 'react';
import { AbsoluteFill, Easing, continueRender, delayRender, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { AZ, FONT, SAFE_V, useSiteFonts } from '../brand';
import { DarkStage, Finish } from '../lib/Stage';
import { SHOTS } from '../timeline';

export const AFFI_TITLE_DURATION = SHOTS.affiTitle.duration; // 105

const TEXT = 'AFFI ZERO';
const HIGHLIGHT_WORD = 'ZERO';
const SUBLINE = 'For creator-led videos.';
const FONT_SIZE = 236;
const INITIAL_SCALE = 2.3;
const INTRO_DURATION = 6;
const HOLD_DURATION = 12;
const PUSH_SCALE = 1.06;
const RECEDE_DURATION = 12;
const ASSEMBLE_DURATION = 24;
const WORD_DELAY = 6;
const WORD_STAGGER = 4;
const WORD_DURATION = 12;
const WORD_PUSH = 0.5;
const WORD_FADE = 2;

const LIFT: [number, number] = [32, 46];
const LIFT_DISTANCE = -56;
const PULL_FRAMES = 11; // pull-back exit: the last 11 frames
const PULL_SCALE = 0.3; // the title ends at 30% of its size
const PULL_STAGE = 0.55; // the stage is further away, so it shrinks less
const PULL_BLUR = 9;

const PUSH_EASE = Easing.bezier(0.25, 1, 0.5, 1);
const ZOOM_EASE = Easing.bezier(0.5, 0, 0.05, 1);
const WORD_EASE = Easing.bezier(0.22, 0.8, 0.36, 1);
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const lineScale = (f: number) =>
  interpolate(f, [0, HOLD_DURATION], [INITIAL_SCALE, INITIAL_SCALE * PUSH_SCALE], { ...clamp, easing: PUSH_EASE }) +
  interpolate(f, [HOLD_DURATION, HOLD_DURATION + RECEDE_DURATION], [0, 1 - INITIAL_SCALE * PUSH_SCALE], { ...clamp, easing: ZOOM_EASE });

const TextReveal: React.FC<{ fontsReady: boolean }> = ({ fontsReady }) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();

  // line width, first word's centre and the baseline: measured once the fonts are in
  const lineRef = useRef<HTMLSpanElement>(null);
  const leadRef = useRef<HTMLSpanElement>(null);
  const baselineRef = useRef<HTMLSpanElement>(null);
  const [handle] = useState(() => delayRender('affi title: measure line'));
  const [metrics, setMetrics] = useState<{ lineWidth: number; leadRatio: number; baseline: number } | null>(null);

  useEffect(() => {
    if (!fontsReady) return;
    const line = lineRef.current;
    const lead = leadRef.current;
    if (!line || !lead) {
      continueRender(handle);
      return;
    }
    setMetrics({
      lineWidth: line.offsetWidth,
      leadRatio: (lead.offsetLeft + lead.offsetWidth / 2) / line.offsetWidth,
      baseline: baselineRef.current?.offsetTop ?? line.offsetHeight * 0.8,
    });
  }, [fontsReady, handle]);

  useEffect(() => {
    if (metrics) continueRender(handle);
  }, [metrics, handle]);

  const words = TEXT.split(' ').filter(Boolean);
  const ready = metrics !== null;
  const leadRatio = metrics?.leadRatio ?? 0.25;
  const lineWidth = metrics?.lineWidth ?? width * 0.7;
  const baseline = metrics?.baseline ?? FONT_SIZE * 0.88;

  const zoomStart = HOLD_DURATION;
  const slideDistance = lineWidth * (0.5 - leadRatio);
  const introBlur = interpolate(frame, [0, INTRO_DURATION], [8 / INITIAL_SCALE, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  const v = Math.abs(lineScale(frame + 0.5) - lineScale(frame - 0.5));
  const blur = Math.min(3.5, v * 10) + introBlur;

  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
      <span
        ref={lineRef}
        style={{
          position: 'relative',
          display: 'inline-block',
          fontFamily: FONT.display,
          fontSize: FONT_SIZE,
          color: AZ.text,
          letterSpacing: '0.012em',
          lineHeight: 1.1,
          whiteSpace: 'nowrap',
          transformOrigin: `${leadRatio * 100}% ${baseline}px`,
          scale: String(lineScale(frame)),
          filter: blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : undefined,
          translate: `${interpolate(frame, [zoomStart, zoomStart + ASSEMBLE_DURATION], [slideDistance, 0], { ...clamp, easing: ZOOM_EASE })}px`,
          opacity: ready ? 1 : 0,
          textRendering: 'geometricPrecision',
        }}
      >
        {words.map((word, i) => {
          const isLead = i === 0;
          const pushStart = zoomStart + WORD_DELAY + (i - 1) * WORD_STAGGER;
          const opacity = isLead
            ? interpolate(frame, [0, INTRO_DURATION], [0, 1], clamp)
            : interpolate(frame, [pushStart, pushStart + WORD_FADE], [0, 1], clamp);
          return (
            <Fragment key={word}>
              <span
                ref={isLead ? leadRef : undefined}
                style={{
                  display: 'inline-block',
                  opacity,
                  color: word === HIGHLIGHT_WORD ? AZ.accent : undefined,
                  translate: isLead
                    ? undefined
                    : `${interpolate(frame, [pushStart, pushStart + WORD_DURATION], [WORD_PUSH * FONT_SIZE, 0], { ...clamp, easing: WORD_EASE })}px`,
                }}
              >
                {word}
              </span>
              {/* the space sits outside the inline-block, or the line box trims it */}
              {i < words.length - 1 ? ' ' : null}
            </Fragment>
          );
        })}
        {/* baseline ruler: a zero-size inline-block whose offsetTop is the baseline */}
        <span ref={baselineRef} style={{ display: 'inline-block', width: 0, height: 0 }} />
      </span>
    </AbsoluteFill>
  );
};

export const AffiTitle: React.FC = () => {
  const frame = useCurrentFrame();
  const fontsReady = useSiteFonts();

  const lift = interpolate(frame, LIFT, [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const pull = interpolate(frame, [AFFI_TITLE_DURATION - PULL_FRAMES, AFFI_TITLE_DURATION - 1], [0, 1], { ...clamp, easing: Easing.in(Easing.quad) });
  const shrink = (to: number) => Math.exp(Math.log(to) * pull); // in log space, so the retreat feels even
  // the frame's vertical centre is 960; the safe area's is 770
  const up = SAFE_V.cy - 960;

  return (
    <AbsoluteFill style={{ background: AZ.bg }}>
      <AbsoluteFill style={{ opacity: 1 - pull * 0.55 }}>
        <DarkStage haze={{ x: 540, y: SAFE_V.cy, w: 1600, h: 900, o: 0.9 }} zoom={shrink(PULL_STAGE)} />
      </AbsoluteFill>
      <AbsoluteFill
        style={{
          transform: `scale(${shrink(PULL_SCALE).toFixed(4)})`,
          transformOrigin: `${SAFE_V.cx}px ${SAFE_V.cy}px`,
          filter: pull > 0.01 ? `blur(${(pull * PULL_BLUR).toFixed(2)}px)` : undefined,
          opacity: 1 - pull * 0.55,
        }}
      >
        <AbsoluteFill style={{ transform: `translateY(${up + lift * LIFT_DISTANCE}px)` }}>
          <TextReveal fontsReady={fontsReady} />
        </AbsoluteFill>
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: SAFE_V.cy + 96,
            textAlign: 'center',
            fontFamily: FONT.sans,
            fontSize: 56,
            fontWeight: 500,
            color: AZ.muted,
            opacity: lift,
            transform: `translateY(${(1 - lift) * 16}px)`,
          }}
        >
          {SUBLINE}
        </div>
      </AbsoluteFill>
      <Finish />
    </AbsoluteFill>
  );
};
