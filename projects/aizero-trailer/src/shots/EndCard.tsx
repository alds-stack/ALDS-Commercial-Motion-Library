// Shot 10, the end card. Card: grain-dissolve
// (demos/outro/grain-dissolve/GrainDissolve.tsx).
// The two-line title holds, bursts into boiling grain, and the cloud condenses into
// the URL, which locks sharp on the music's hit. A note fades in and the card rests.
// Kept from the demo: the one filter chain both texts pass through (feTurbulence →
// feDisplacementMap → feGaussianBlur, then a tight and a wide bloom merged under the
// type), every curve and its place on the demo's clock, a new noise picture 23 times
// a second, the cross-fade from line to mark inside the boil, the mark pressed from
// 1.06 to 1 as it locks, the glow envelope (0.3 in the boil, up to 1 on the condense,
// back to 0.55), and the stray grains blown out and drawn back in.
// Changed: text, fonts and colours; the frame is 9:16; the filter numbers are re-set
// for 170 px type (see "the grain" below); the glow has settled by the hit instead of
// six frames after it, so nothing moves once the URL is sharp; the swap is an
// equal-power cross-fade, not a linear one. Left out, as this film has no corner marks:
// the HUD corners, the centre ticks and the selection box. The demo's one-off light
// streak is the stage's own streak here, which goes out with the title and comes back
// under the URL.
import React, { useId } from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { AZ, FONT, SAFE_V, useSiteFonts } from '../brand';
import { EASE, ramp } from '../lib/Polish';
import { DarkStage, Finish, Streak } from '../lib/Stage';
import { SHOTS, URL_AT } from '../timeline';

export const END_DURATION = SHOTS.end.duration;

// ---- layout (9:16), in frame px ----
const W = 1080;
const H = 1920;
const CX = SAFE_V.cx; // 540
const CY = SAFE_V.cy; // 770: the title pair and the URL share this centre

const TITLE_LINES = ['START WITH THE', 'FREE BUNDLE.'] as const;
const TITLE_SIZE = 170;
const TITLE_TRACK = 0.012; // em, as on the opening title
const TITLE_Y = [753, 906] as const; // baselines, 0.9 line height; the pair's capitals span 634–906
const TITLE_INK = [
  { x: 118, w: 844 }, // where each line's ink sits (measured), for the stray grains
  { x: 182, w: 716 },
] as const;

const SITE_URL = 'AIZERO.PAGES.DEV';
const URL_SIZE = 150; // at this tracking the ink spans x 84–995, just inside the 1000 limit
const URL_TRACK = 0.04; // em, as on the look frame
const URL_Y = 823; // baseline; capitals span 718–823
const URL_INK = { x: 84, w: 912 };
const CAP = 0.703; // Bebas Neue cap height, em

const NOTE = 'Your own AI tools and generation credits are needed.';
const NOTE_SIZE = 56;
const NOTE_BOX = { left: 110, width: 860, top: 944 }; // two lines, 130–950 wide
const NOTE_RISE = 16;

const STREAK_TITLE_Y = 950; // 44 px under the title, as on the opening title
const STREAK_URL_Y = 882; // 59 px under the URL, as on the look frame
const STREAK_OPACITY = 0.9;
const HAZE = { x: CX, y: CY, w: 1500, h: 820 };

// ---- timing (local frames) ----
// The demo runs 60 frames. Its clock is laid over this shot 67 frames in, so that the
// burst starts on a beat (75), the condense is centred on a beat (105) and the lock
// ends on the hit (120).
const HIT = URL_AT - SHOTS.end.from; // 120, beat 116: the URL is sharp and solid from this frame on
const win = (from: number, to: number) => [HIT + from, HIT + to] as const;
const BURST = win(-46, -37); // 74–83      demo t 0.13–0.28: clean type → grain (the title is still through 74)
const COND = win(-18, -11.5); // 102–108.5 demo t 0.60–0.71: title cloud → URL cloud
const LOCK = win(-13, 0); // 107–120       demo t 0.68–0.90: displacement and blur back to zero
const SETTLE = win(-7, 0); // 113–120      demo t 0.88–1.00, six frames early: the glow is down by the hit
const PULL = win(-20, -11.5); // 100–108.5 demo t 0.56–0.71: stray grains drawn into the URL
const SAND_OUT = win(-14, -6); // 106–114  demo t 0.66–0.80: stray grains go out
const NOTE_IN = win(17, 32); // 137–152; nothing moves after it
const BOIL_RATE = 46 / 59; // demo: seed = floor(t * 46), 23 noise pictures a second

// ---- the grain (filter numbers, in frame px) ----
// The demo's numbers are for a thin 26-unit line. Scaled by type size they would be
// baseFrequency 0.14–0.20, displacement 340 and blur 7: at that strength the two heavy
// lines here merge into one fog. These keep the word shapes faintly there in the boil
// and the grain large and crisp enough to read as grain on a phone.
const NOISE_FREQ = 0.1; // feTurbulence baseFrequency in clean type…
const NOISE_RISE = 0.045; // …plus this at full boil (the demo's 0.9 + 0.4, same ratio)
const DISPLACE = 170; // feDisplacementMap scale at full boil
const CORE_BLUR = 0.7; // at full boil; more than this and the grain turns to fog
const BLOOM_UNIT = 5.3; // px per demo unit in the two bloom layers: the settled glow is then the look frame's
const BLOOM_TIGHT = [0.541, 0.953, 0.91] as const; // AZ.soft
const BLOOM_WIDE = [0.125, 0.839, 0.78] as const; // AZ.accent
const MARK_SWELL = 0.06; // the URL is pressed from 1.06 to 1 as it locks
const FILTER_BOX = { y: 340, h: 860 }; // room for the scattered grain and the wide bloom

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const OUT_CUBIC = Easing.out(Easing.cubic);
const seg = (frame: number, range: readonly [number, number], easing: (t: number) => number = (t) => t) =>
  interpolate(frame, [range[0], range[1]], [0, 1], { ...clamp, easing });

// deterministic pseudo-random, as the demo's
const rand = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// Stray grains: they start on the title's letters, are blown out by the burst, and are
// drawn into the URL's letters faster and faster as the cloud condenses. Distances are
// the demo's scaled with the type, then a little further, because this cloud is two
// heavy lines deep and would hide them; sizes are not scaled, or they would be bubbles.
const SAND_UNIT = TITLE_SIZE / 26; // px per demo unit
const SAND_THROW = { x: 1.2, y: 1.5 };
const SAND_JITTER = 1.2 * SAND_UNIT; // how far a grain hops with each new noise picture
const SAND = Array.from({ length: 240 }, (_, i) => {
  const r = (k: number) => rand(i * 13.7 + k * 101.3);
  const line = r(12) < TITLE_INK[0].w / (TITLE_INK[0].w + TITLE_INK[1].w) ? 0 : 1;
  const ang = r(3) * Math.PI * 2;
  return {
    color: line === 0 ? AZ.text : AZ.soft, // a grain keeps the colour of the line it left
    hx: TITLE_INK[line].x + r(1) * TITLE_INK[line].w,
    hy: TITLE_Y[line] - r(2) * CAP * TITLE_SIZE,
    dx: Math.cos(ang) * (8 + r(4) * 26) * SAND_UNIT * SAND_THROW.x,
    dy: Math.sin(ang) * (5 + r(5) * 14) * SAND_UNIT * SAND_THROW.y,
    tx: URL_INK.x + r(6) * URL_INK.w,
    ty: URL_Y - r(7) * CAP * URL_SIZE,
    size: 1.3 + r(8) * 2,
    alpha: 0.45 + r(9) * 0.55,
    lag: r(10) * 3, // frames; a late start for each grain
    ph: r(11) * Math.PI * 2,
  };
});

export const EndCard: React.FC = () => {
  const frame = useCurrentFrame();
  useSiteFonts();
  const fid = `end-grain-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  const burst = seg(frame, BURST, OUT_CUBIC);
  const cond = seg(frame, COND, Easing.inOut(Easing.cubic));
  const lock = seg(frame, LOCK, OUT_CUBIC);
  const settle = seg(frame, SETTLE, OUT_CUBIC);
  // the glow: slight in the boil, up on the condense, back down to a soft afterglow
  const glow = Math.max(0, burst * 0.3 + cond * 0.7 - settle * 0.45);
  const loose = burst * (1 - lock); // 0 while the type is solid, 1 at full boil
  // the swap inside the boil: an equal-power cross-fade, so the grain keeps its contrast half way
  const titleIn = Math.cos((cond * Math.PI) / 2);
  const urlIn = Math.sin((cond * Math.PI) / 2);
  const boil = Math.floor((frame - BURST[0]) * BOIL_RATE);
  const core = loose > 0 ? 'core' : 'SourceGraphic';
  const note = ramp(frame, NOTE_IN[0], NOTE_IN[1] - NOTE_IN[0], EASE.out);

  const face: React.CSSProperties = { fontFamily: FONT.display, textRendering: 'geometricPrecision' };

  return (
    <AbsoluteFill style={{ background: AZ.bg, overflow: 'hidden' }}>
      <DarkStage haze={HAZE} />
      {burst < 1 && <Streak y={STREAK_TITLE_Y} opacity={STREAK_OPACITY * (1 - burst)} />}
      {cond > 0 && <Streak y={STREAK_URL_Y} opacity={STREAK_OPACITY * cond} />}

      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <filter id={fid} filterUnits="userSpaceOnUse" x={0} y={FILTER_BOX.y} width={W} height={FILTER_BOX.h} colorInterpolationFilters="sRGB">
            {loose > 0 && (
              <>
                <feTurbulence type="fractalNoise" baseFrequency={NOISE_FREQ + burst * NOISE_RISE} numOctaves={2} seed={boil} result="n" />
                <feDisplacementMap in="SourceGraphic" in2="n" scale={DISPLACE * loose} xChannelSelector="R" yChannelSelector="G" result="d" />
                <feGaussianBlur in="d" stdDeviation={CORE_BLUR * loose} result="core" />
              </>
            )}
            {/* two bloom layers under the type: a tight one at the edges and a wide one in the air */}
            <feGaussianBlur in={core} stdDeviation={(1.2 + glow * 1.6) * BLOOM_UNIT} result="g1" />
            <feColorMatrix
              in="g1"
              type="matrix"
              result="g1c"
              values={`0 0 0 0 ${BLOOM_TIGHT[0]}  0 0 0 0 ${BLOOM_TIGHT[1]}  0 0 0 0 ${BLOOM_TIGHT[2]}  0 0 0 ${(0.15 + glow * 0.95).toFixed(3)} 0`}
            />
            <feGaussianBlur in={core} stdDeviation={(5 + glow * 6) * BLOOM_UNIT} result="g2" />
            <feColorMatrix
              in="g2"
              type="matrix"
              result="g2c"
              values={`0 0 0 0 ${BLOOM_WIDE[0]}  0 0 0 0 ${BLOOM_WIDE[1]}  0 0 0 0 ${BLOOM_WIDE[2]}  0 0 0 ${(glow * 0.75).toFixed(3)} 0`}
            />
            <feMerge>
              <feMergeNode in="g2c" />
              <feMergeNode in="g1c" />
              <feMergeNode in={core} />
            </feMerge>
          </filter>
        </defs>

        {/* stray grains */}
        {burst > 0 && frame < SAND_OUT[1] && (
          <g>
            {SAND.map((s, i) => {
              const pull = seg(frame, [PULL[0] + s.lag, PULL[1] + s.lag * 0.4], Easing.in(Easing.poly(4)));
              const jitter = Math.sin(boil * 1.7 + s.ph) * SAND_JITTER * burst * (1 - pull);
              const sx = s.hx + s.dx * burst;
              const sy = s.hy + s.dy * burst + jitter;
              const a = s.alpha * burst * (1 - seg(frame, SAND_OUT, OUT_CUBIC)) * (0.55 + 0.45 * Math.abs(Math.sin(boil * 0.9 + s.ph)));
              if (a < 0.01) return null;
              return (
                <circle
                  key={i}
                  cx={(sx + (s.tx - sx) * pull).toFixed(2)}
                  cy={(sy + (s.ty - sy) * pull).toFixed(2)}
                  r={(s.size * (1 - 0.4 * pull)).toFixed(2)}
                  fill={s.color}
                  opacity={a.toFixed(3)}
                />
              );
            })}
          </g>
        )}

        {/* the title and the URL go through the same filter; they swap inside the boil */}
        <g filter={`url(#${fid})`}>
          {cond < 1 && (
            <g opacity={titleIn} style={{ ...face, fontSize: TITLE_SIZE, letterSpacing: `${TITLE_TRACK}em` }}>
              <text x={CX + (TITLE_TRACK * TITLE_SIZE) / 2} y={TITLE_Y[0]} textAnchor="middle" fill={AZ.text}>
                {TITLE_LINES[0]}
              </text>
              <text x={CX + (TITLE_TRACK * TITLE_SIZE) / 2} y={TITLE_Y[1]} textAnchor="middle" fill={AZ.accent}>
                {TITLE_LINES[1]}
              </text>
            </g>
          )}
          {cond > 0 && (
            <text
              x={CX + (URL_TRACK * URL_SIZE) / 2}
              y={URL_Y}
              textAnchor="middle"
              fill={AZ.text}
              opacity={urlIn}
              transform={`translate(${CX} ${CY}) scale(${(1 + MARK_SWELL * (1 - lock)).toFixed(5)}) translate(${-CX} ${-CY})`}
              style={{ ...face, fontSize: URL_SIZE, letterSpacing: `${URL_TRACK}em` }}
            >
              {SITE_URL}
            </text>
          )}
        </g>
      </svg>

      {note > 0 && (
        <div
          style={{
            position: 'absolute',
            left: NOTE_BOX.left,
            width: NOTE_BOX.width,
            top: NOTE_BOX.top,
            textAlign: 'center',
            opacity: note,
            transform: `translateY(${(1 - note) * NOTE_RISE}px)`,
            fontFamily: FONT.sans,
            fontWeight: 500,
            fontSize: NOTE_SIZE,
            lineHeight: 1.3,
            color: AZ.muted,
            textWrap: 'balance',
          }}
        >
          {NOTE}
        </div>
      )}
      <Finish />
    </AbsoluteFill>
  );
};
