// Shot 4: the three featured films, one full-frame still each, on a strip that advances
// like film through a gate. Titles, types and labels are the site's (films.ts).
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AS, FONT, H, SAFE } from '../brand';
import { FEATURED, type Film } from '../films';
import { Still } from '../lib/Plate';
import { EASE, SpeedBlur, bezier, mix, ramp, velocity } from '../lib/Polish';
import { PUSH_LEN } from '../timeline';

export const STRIP_GAP = 28; // the black line between two frames of the strip
const PITCH = H + STRIP_GAP;
const STEP_AT = [0, 60, 120] as const; // when each film starts to arrive
const ADVANCE = bezier(0.6, 0, 0.14, 1);

/** How far the strip has advanced, in frames of the strip. 0 = the About page, 1 = the first film. */
export const stripPos = (f: number) => STEP_AT.reduce<number>((p, at) => p + ramp(f, at, PUSH_LEN, ADVANCE), 0);
/** The offset the outgoing About page takes while the first film pushes it up. */
export const aboutPushY = (f: number) => -Math.min(1, stripPos(f)) * PITCH;

const Line: React.FC<{ at: number; f: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, f, children, style }) => {
  const q = ramp(f, at, 9, EASE.out);
  return <div style={{ opacity: q, transform: `translateY(${mix(26, 0, q).toFixed(2)}px)`, ...style }}>{children}</div>;
};

// Where the text sits on each still, so it stays off the subject.
const AT_TOP: Record<string, boolean> = { 'pistachio-cream-commercial': true };
const SCRIM = {
  top: 'linear-gradient(180deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.78) 22%, rgba(0,0,0,0.3) 36%, rgba(0,0,0,0) 46%, rgba(0,0,0,0) 78%, rgba(0,0,0,0.5) 100%)',
  bottom: 'linear-gradient(180deg, rgba(0,0,0,0.3) 0%, rgba(0,0,0,0) 14%, rgba(0,0,0,0) 30%, rgba(0,0,0,0.5) 42%, rgba(0,0,0,0.74) 54%, rgba(0,0,0,0.86) 72%, rgba(0,0,0,0.9) 100%)',
};

const FilmFrame: React.FC<{ film: Film; n: number; lf: number; hold: number }> = ({ film, n, lf, hold }) => {
  const t0 = PUSH_LEN - 4; // text starts as the frame lands
  const spec = film.label.startsWith('SPEC AD');
  const top = AT_TOP[film.id] === true;
  return (
    <AbsoluteFill style={{ background: AS.bg, overflow: 'hidden' }}>
      <Still id={film.id} scale={1 + 0.05 * Math.min(1, Math.max(0, lf / hold))} />
      <div style={{ position: 'absolute', inset: 0, background: top ? SCRIM.top : SCRIM.bottom }} />
      <div
        style={{
          position: 'absolute',
          left: SAFE.left,
          width: SAFE.right - SAFE.left,
          ...(top ? { top: SAFE.top + 20 } : { bottom: H - SAFE.bottom }),
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
        }}
      >
        <Line at={t0} f={lf} style={{ font: `700 30px ${FONT.sans}`, letterSpacing: '0.16em', color: AS.accent, textShadow: '0 2px 16px rgba(0,0,0,0.75)' }}>
          <span style={{ color: AS.text, marginRight: 18 }}>{String(n).padStart(2, '0')}</span>
          {film.category}
        </Line>
        <Line at={t0 + 2} f={lf} style={{ marginTop: 22, font: `800 82px/0.98 ${FONT.display}`, letterSpacing: '-0.012em', color: AS.text, textWrap: 'balance' as never }}>
          {film.title.join(' ')}
        </Line>
        <Line at={t0 + 4} f={lf} style={{ marginTop: 26, font: `600 31px ${FONT.sans}`, letterSpacing: '0.12em', color: AS.text, whiteSpace: 'nowrap' }}>
          {film.type}
          <span style={{ color: AS.soft, fontWeight: 500, marginLeft: 20 }}>{film.meta}</span>
        </Line>
        <Line
          at={t0 + 6}
          f={lf}
          style={
            spec
              ? { marginTop: 24, padding: '13px 20px', border: `2px solid ${AS.accent}`, font: `700 30px ${FONT.sans}`, letterSpacing: '0.1em', color: AS.text, background: 'rgba(0,0,0,0.55)' }
              : { marginTop: 20, font: `500 27px ${FONT.sans}`, letterSpacing: '0.1em', color: AS.soft }
          }
        >
          {film.label}
        </Line>
      </div>
    </AbsoluteFill>
  );
};

export const FEATURED_LEN = 255;

/** `f` counts from the frame the first film starts pushing the About page up. */
export const Featured: React.FC<{ f: number }> = ({ f }) => {
  const pos = stripPos(f);
  const vy = -velocity(stripPos, f) * PITCH;
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <SpeedBlur vx={0} vy={vy} amount={0.22} max={30}>
        {FEATURED.map((film, i) => {
          const y = (i + 1 - pos) * PITCH;
          if (y <= -PITCH || y >= PITCH) return null;
          const hold = (i < 2 ? STEP_AT[i + 1] : FEATURED_LEN) - STEP_AT[i];
          return (
            <AbsoluteFill key={film.id} style={{ transform: `translateY(${y.toFixed(2)}px)` }}>
              <FilmFrame film={film} n={i + 1} lf={f - STEP_AT[i]} hold={hold} />
            </AbsoluteFill>
          );
        })}
      </SpeedBlur>
    </AbsoluteFill>
  );
};
