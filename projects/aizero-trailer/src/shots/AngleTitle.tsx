// Shot 5a. Card: text-as-mask (demos/opening/text-as-mask/TextAsMask.tsx).
// Giant ANGLE / ZERO letters are cut into the light stage, and the three-card scene
// drifts inside them. The letters take a breath, then burst at the lens until the
// stroke the zoom is pinned in swallows the frame and the scene inside takes over.
//
// Kept from the demo: the letters as a window with a soft shadow under them, the
// 1.04 → 1 settle, the picture inside at 1.32 drifting +150 → -150 px on
// bezier(0.3,0,0.7,1) while the letters hold still, the 8f breath to 0.965 with both
// lines leaving, the 24f burst in log space on t^1.8 with its origin on a solid
// upright, the letters pulled to the frame centre as they grow, the picture inside
// counter-scaled so it never distorts, its expo-out settle that trails the burst by
// 4f, and the unmasked cover that fades in only once the upright fills the frame.
// Changed: no wipe-up entrance (a sweep at film level hides the cut), the letters are
// live SVG text used as a clip path (an SVG data-URI mask cannot see the film's font),
// the drift lasts 115f, the picture inside is the shared three-card scene, the top
// scale of the burst is worked out for this frame and this upright, the frame is 9:16.
import React, { useEffect, useId, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, interpolate, useCurrentFrame } from 'remotion';
import { AZ, FONT, SAFE_V, gridBg, useSiteFonts } from '../brand';
import { EASE, Grain, Vignette, bezier, mix, ramp } from '../lib/Polish';
import { Finish } from '../lib/Stage';
import { SHOTS } from '../timeline';
import { ANGLE_CARD, AngleCardsScene } from './AngleCards';

export const ANGLE_TITLE_DURATION = SHOTS.angleTitle.duration; // 195

// ---------- layout, 9:16 (a 16:9 pass branches on these) ----------
const W = 1080;
const H = 1920;
const LETTERS = { cx: SAFE_V.cx, cy: SAFE_V.cy, w: 960, gap: 50 }; // ink width of each line; space between the lines
const EYEBROW = { text: 'FREE CLAUDE SKILL', top: 396, size: 56, track: 0.2 }; // a title-card line: 56 px
const SUB = { lines: ['Three filmable directions', 'for one product.'], top: 1082, size: 58, leading: 1.3, rise: 16 };

// Montserrat 900 at -0.035 em, in em, measured as it is drawn here (SVG text in the
// film's own browser). Measure again if the words, the font or the tracking change.
const TRACK = -0.035;
const FACE = {
  cap: 0.7, // cap height
  angle: { ink: 3.5139, nudge: 0.00915 }, // ink width of the word; anchor shift that centres the ink, not the advance
  zero: { ink: 2.7866, nudge: -0.01916 },
  upright: { x: 1.4325, w: 0.2363 }, // R's upright: its middle, from the left edge of ZERO's ink, and its width
};
const SIZE_ANGLE = LETTERS.w / FACE.angle.ink; // 273.2
const SIZE_ZERO = LETTERS.w / FACE.zero.ink; // 344.5
const CAP_LINE = LETTERS.cy - (FACE.cap * (SIZE_ANGLE + SIZE_ZERO) + LETTERS.gap) / 2; // 529: top of ANGLE
const ANGLE = { text: 'ANGLE', size: SIZE_ANGLE, x: LETTERS.cx + FACE.angle.nudge * SIZE_ANGLE, base: CAP_LINE + FACE.cap * SIZE_ANGLE }; // baseline 720
const ZERO = { text: 'ZERO', size: SIZE_ZERO, x: LETTERS.cx + FACE.zero.nudge * SIZE_ZERO, base: ANGLE.base + LETTERS.gap + FACE.cap * SIZE_ZERO }; // baseline 1011

// Zoom origin: the middle of R's upright (x 513–594, y 770–1011). It is the widest
// solid stroke and sits 14 px from the frame's centre line. Off a solid stroke the
// burst would open onto the light stage instead of the picture.
const ORIGIN = { x: LETTERS.cx - LETTERS.w / 2 + FACE.upright.x * SIZE_ZERO, y: ZERO.base - (FACE.cap * SIZE_ZERO) / 2 }; // 553.5, 890.6
const ORIGIN_CSS = `${ORIGIN.x.toFixed(2)}px ${ORIGIN.y.toFixed(2)}px`;
const UPRIGHT_W = FACE.upright.w * SIZE_ZERO; // 81.4

// the soft shadow that makes the letters read as windows cut into the stage
const SHADOW = { color: AZ.ink, opacity: 0.5, blur: 20, drop: 16, pad: 76 };
const SHADOW_BOX = { top: CAP_LINE - SHADOW.pad, height: ZERO.base - CAP_LINE + SHADOW.pad * 2 };
const KEY_LIGHT = 'radial-gradient(ellipse at 30% 22%, rgba(255,255,255,0.95), rgba(255,255,255,0) 58%)';

// ---------- timing, local frames ----------
const SETTLE_END = 18; // the letters settle 1.04 → 1
const SUB_IN = 14; // the line under rises in; complete on frame 28
const SUB_F = 14;
const DRIFT0 = 18; // the picture inside drifts; the letters and both lines hold still
const DRIFT1 = 133;
const BREATH0 = 133; // the breath; both lines leave
const LINES_OUT_F = 10;
const RUSH0 = 141; // the burst
const RUSH1 = 165; // beat 51: the inside has the whole frame
const LAND1 = RUSH1 + 4; // where the settle of the picture inside ends

// ---------- motion ----------
const SETTLE_FROM = 1.04;
const BREATH_TO = 0.965;
const RUSH_POW = 1.8;
// Top scale of the burst: twice the scale at which the upright is as wide as the frame.
// That is the demo's own ratio (46 for an 83 px upright on a 1920 frame); here it comes
// to 26.5, and the last light leaves the frame two frames before the beat, as it does there.
const MAX_S = (2 * W) / UPRIGHT_W;
const COVER: [number, number] = [0.86, 0.95]; // when the unmasked cover fades in, on the burst's progress
const SHADOW_OUT = 0.25; // the shadow is gone by this point of the burst's progress
// The picture inside: larger than life, and lower, so the cards' pictures (which sit
// above the middle of each card) fill the letters instead of the cards' empty halves.
const SCENE_S0 = (1.32 * 620) / ANGLE_CARD.w; // the cards inside the letters stay 818 px wide, as tuned
const DRIFT_X: [number, number] = [150, -150];
const SCENE_DY = ANGLE_CARD.h * 0.185 * SCENE_S0; // 212
const DRIFT_EASE = bezier(0.3, 0, 0.7, 1);
const FINISH_TURN: [number, number] = [0.35, 0.8]; // light finish to dark finish, on the burst's progress

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const Letters: React.FC<{ fill?: string }> = ({ fill }) => (
  <>
    {[ANGLE, ZERO].map((l) => (
      <text
        key={l.text}
        x={l.x.toFixed(2)}
        y={l.base.toFixed(2)}
        textAnchor="middle"
        fontFamily={FONT.heavy}
        fontWeight={900}
        fontSize={l.size.toFixed(2)}
        letterSpacing={(l.size * TRACK).toFixed(3)}
        textRendering="geometricPrecision"
        fill={fill}
      >
        {l.text}
      </text>
    ))}
  </>
);

/** `Finish`, turning from its light tone to its dark tone as the window takes the frame. The numbers are the ones in `Finish`. */
const FinishTurn: React.FC<{ k: number }> = ({ k }) =>
  k <= 0 ? (
    <Finish tone="light" />
  ) : k >= 1 ? (
    <Finish />
  ) : (
    <>
      <Vignette strength={0.2 * (1 - k)} inner={0.5} color={AZ.ink} cy={0.42} />
      <Vignette strength={0.62 * k} inner={0.42} color="#000000" cy={0.42} />
      <Grain opacity={mix(0.06, 0.09, k)} />
    </>
  );

export const AngleTitle: React.FC = () => {
  const frame = useCurrentFrame();
  const fontsReady = useSiteFonts();
  const clipId = `angle-letters-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  // the letters are a clip path made of live text: hold the frame until it is cut in the real font
  const [handle] = useState(() => delayRender('angle title: letters', { timeoutInMilliseconds: 60000 }));
  useEffect(() => {
    if (fontsReady) continueRender(handle);
    return () => continueRender(handle); // never leave the hold behind when the shot unmounts
  }, [fontsReady, handle]);

  // ---- landed: exactly the shared scene, because the next shot starts on it. The settle
  // curve runs on to LAND1, but by RUSH1 it has under a tenth of a pixel left to travel. ----
  if (frame >= RUSH1) {
    return (
      <AbsoluteFill style={{ background: AZ.bg }}>
        <AngleCardsScene pos={0} />
        <Finish />
      </AbsoluteFill>
    );
  }

  // ---- the letters: settle, breath, burst (log space: the growth per frame keeps rising) ----
  const settle = ramp(frame, 0, SETTLE_END, EASE.snappy);
  const breath = ramp(frame, BREATH0, RUSH0 - BREATH0, EASE.swift);
  const rush = Math.pow(ramp(frame, RUSH0, RUSH1 - RUSH0, EASE.linear), RUSH_POW);
  const s0 = mix(SETTLE_FROM, 1, settle) * mix(1, BREATH_TO, breath);
  const maskS = s0 * Math.pow(MAX_S / s0, rush);
  // the upright is pulled to the frame centre as it grows; the layer inside undoes both, so the picture stays put
  const cdx = (W / 2 - ORIGIN.x) * rush;
  const cdy = (H / 2 - ORIGIN.y) * rush;
  const wrapT = `translate(${cdx.toFixed(2)}px, ${cdy.toFixed(2)}px) scale(${maskS})`;
  const innerT = `scale(${1 / maskS}) translate(${(-cdx).toFixed(2)}px, ${(-cdy).toFixed(2)}px)`;

  // ---- the picture inside: drift, then home on an expo-out that trails the burst ----
  const drift = ramp(frame, DRIFT0, DRIFT1 - DRIFT0, DRIFT_EASE);
  const land = ramp(frame, RUSH0, LAND1 - RUSH0, EASE.snappy);
  const dx = mix(DRIFT_X[0], DRIFT_X[1], drift) * (1 - land);
  const dy = SCENE_DY * (1 - land);
  const sceneS = mix(SCENE_S0, 1, land);
  const scene = (
    <AbsoluteFill
      style={{
        transform: `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) scale(${sceneS.toFixed(4)})`,
        transformOrigin: `${SAFE_V.cx}px ${SAFE_V.cy}px`,
      }}
    >
      <AngleCardsScene pos={0} />
    </AbsoluteFill>
  );

  const cover = interpolate(rush, COVER, [0, 1], clamp); // not before the upright fills the frame, or it lays a grey veil on the light stage
  const shadow = SHADOW.opacity * (1 - interpolate(rush, [0, SHADOW_OUT], [0, 1], clamp));
  const sub = ramp(frame, SUB_IN, SUB_F, EASE.out);
  const out = 1 - ramp(frame, BREATH0, LINES_OUT_F, EASE.exit);

  return (
    <AbsoluteFill style={{ background: AZ.bg, overflow: 'hidden' }}>
      {/* the light stage */}
      <AbsoluteFill style={gridBg(AZ.lightBg, AZ.lightGrid)} />
      <AbsoluteFill style={{ background: KEY_LIGHT }} />

      {/* the letter shapes; cut again once the font is in */}
      <svg key={fontsReady ? 'cut' : 'wait'} width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
        <defs>
          <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
            <Letters />
          </clipPath>
        </defs>
      </svg>

      {/* the shadow under the letters */}
      {shadow > 0 && (
        <div style={{ position: 'absolute', inset: 0, transform: wrapT, transformOrigin: ORIGIN_CSS, opacity: shadow }}>
          <svg
            width={W}
            height={SHADOW_BOX.height}
            viewBox={`0 ${SHADOW_BOX.top} ${W} ${SHADOW_BOX.height}`}
            style={{ position: 'absolute', left: 0, top: SHADOW_BOX.top + SHADOW.drop, overflow: 'visible', filter: `blur(${SHADOW.blur}px)` }}
            aria-hidden
          >
            <Letters fill={SHADOW.color} />
          </svg>
        </div>
      )}

      {/* the letters: the wrapper carries the clip and the scale, the layer inside undoes the scale */}
      <div style={{ position: 'absolute', inset: 0, transform: wrapT, transformOrigin: ORIGIN_CSS, clipPath: `url(#${clipId})` }}>
        <div style={{ position: 'absolute', inset: 0, transform: innerT, transformOrigin: ORIGIN_CSS, background: AZ.bg }}>{scene}</div>
      </div>

      {/* the cover: the same picture with no clip */}
      {cover > 0 && <AbsoluteFill style={{ opacity: cover }}>{scene}</AbsoluteFill>}

      {out > 0 && (
        <>
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: EYEBROW.top,
              paddingLeft: `${EYEBROW.track}em`, // makes up for the tracking after the last letter, so the ink is centred
              textAlign: 'center',
              whiteSpace: 'nowrap',
              fontFamily: FONT.sans,
              fontWeight: 600,
              fontSize: EYEBROW.size,
              lineHeight: 1,
              letterSpacing: `${EYEBROW.track}em`,
              color: AZ.lightMuted,
              opacity: out,
            }}
          >
            {EYEBROW.text}
          </div>
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: SUB.top,
              textAlign: 'center',
              whiteSpace: 'nowrap',
              fontFamily: FONT.sans,
              fontWeight: 500,
              fontSize: SUB.size,
              lineHeight: SUB.leading,
              color: AZ.ink,
              opacity: sub * out,
              transform: `translateY(${((1 - sub) * SUB.rise).toFixed(2)}px)`,
            }}
          >
            {SUB.lines[0]}
            <br />
            {SUB.lines[1]}
          </div>
        </>
      )}

      <FinishTurn k={interpolate(rush, FINISH_TURN, [0, 1], clamp)} />
    </AbsoluteFill>
  );
};
