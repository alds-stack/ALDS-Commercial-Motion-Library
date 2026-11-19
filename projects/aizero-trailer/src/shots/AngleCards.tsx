// The three real angle cards as one scene, shared by the Angle Zero shots:
// the letter burst lands on it, the cards step through it, and the crash zoom starts
// from it. Layout follows the site's phone carousel: one card large in the centre,
// its neighbours peeking in at the sides.
import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { SAFE_V } from '../brand';
import { DarkStage } from '../lib/Stage';
import layout from '../layout.json';

export const ANGLE_KEYS = ['problem', 'proof', 'question'] as const;
export type AngleKey = (typeof ANGLE_KEYS)[number];

const CSS = layout.v.angle.proof; // every card is 300 x 420 css px
// The centred card is 300 css px wide on the site; at 720 px its line (14 css px) is set at
// 33.6 px, so it can be read. Its label (11 css px) stays under 32 px and is dimmed below.
export const ANGLE_CARD = { w: 720, h: (720 * CSS.h) / CSS.w }; // size of the centred card on screen
export const ANGLE_CENTRE = { x: SAFE_V.cx, y: SAFE_V.cy }; // where the centred card sits
export const ANGLE_PITCH = 690; // distance between neighbouring cards: they peek in at the frame edges
export const ANGLE_SIDE_SCALE = 0.84;
export const ANGLE_SIDE_OPACITY = 0.42;

// The "01 / ANGLE" label, as fractions of the card's height (measured on the captures).
const LABEL_BAND = { top: 0.758, bottom: 0.795, left: 0.06, right: 0.94, dim: 0.6 };

/** One card image at the centred size, positioned by its centre. Its small label is dimmed to texture. */
export const AngleCard: React.FC<{ name: AngleKey; x: number; y: number; scale?: number; opacity?: number; style?: React.CSSProperties }> = ({ name, x, y, scale = 1, opacity = 1, style }) => (
  <div
    style={{
      position: 'absolute',
      left: x - ANGLE_CARD.w / 2,
      top: y - ANGLE_CARD.h / 2,
      width: ANGLE_CARD.w,
      height: ANGLE_CARD.h,
      transform: scale === 1 ? undefined : `scale(${scale.toFixed(4)})`,
      opacity,
      ...style,
    }}
  >
    <Img src={staticFile(`textures/v/angle-${name}.png`)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', borderRadius: 38 }} />
    <div
      style={{
        position: 'absolute',
        left: `${LABEL_BAND.left * 100}%`,
        right: `${(1 - LABEL_BAND.right) * 100}%`,
        top: `${LABEL_BAND.top * 100}%`,
        bottom: `${(1 - LABEL_BAND.bottom) * 100}%`,
        background: '#050505',
        opacity: LABEL_BAND.dim,
      }}
    />
  </div>
);

/**
 * `pos` is which card is centred: 0 Problem-first, 1 Proof-first, 2 Question-first.
 * Fractions slide between them. `stage` draws the dark grid stage behind the cards.
 */
export const AngleCardsScene: React.FC<{ pos: number; stage?: boolean }> = ({ pos, stage = true }) => (
  <AbsoluteFill>
    {stage && <DarkStage haze={{ x: ANGLE_CENTRE.x, y: ANGLE_CENTRE.y, w: 1700, h: 1500, o: 0.75 }} />}
    {ANGLE_KEYS.map((name, i) => {
      const slot = i - pos;
      const k = Math.min(1, Math.abs(slot));
      return <AngleCard key={name} name={name} x={ANGLE_CENTRE.x + slot * ANGLE_PITCH} y={ANGLE_CENTRE.y} scale={1 - (1 - ANGLE_SIDE_SCALE) * k} opacity={1 - (1 - ANGLE_SIDE_OPACITY) * k} />;
    })}
  </AbsoluteFill>
);
