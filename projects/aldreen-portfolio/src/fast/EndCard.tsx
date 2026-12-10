// Beats 40 to 48: the end card. It arrives in the bar where the music drops out, and
// the address lands on the beat where the music comes back (the third full-frame hit
// is kept to the address box and a lift in the background).
import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { AS, FONT, H, SAFE, W } from '../brand';
import { END } from '../films';
import { EASE, mix, ramp } from '../lib/Polish';

export const EndCard: React.FC<{ f: number; len: number; hit: number }> = ({ f, len, hit }) => {
  const letters = [...END.wordmark];
  const bg = ramp(f, 0, 10, EASE.out);
  const rule = ramp(f, 8, 10, EASE.smooth);
  const role = ramp(f, 11, 8, EASE.out);
  const line = ramp(f, 22, 9, EASE.out);
  const url = ramp(f, hit, 7, EASE.snappy);
  const pulse = 1 - ramp(f, hit, 12, EASE.out);
  const rise = (q: number) => `translateY(${mix(26, 0, q).toFixed(2)}px)`;
  return (
    <AbsoluteFill style={{ background: AS.bg, overflow: 'hidden' }}>
      <Img
        src={staticFile('textures/background.jpg')}
        style={{ position: 'absolute', inset: 0, width: W, height: H, opacity: bg, transform: `scale(${(1.04 + 0.04 * (f / len)).toFixed(5)})`, filter: f >= hit ? `brightness(${(1 + 0.5 * pulse).toFixed(3)})` : undefined }}
      />
      <div style={{ position: 'absolute', left: 0, right: 0, top: SAFE.cy - 330, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ display: 'flex', overflow: 'hidden', padding: '0 20px 10px', font: `800 300px/1 ${FONT.display}`, letterSpacing: '-0.075em', color: AS.text }}>
          {letters.map((ch, i) => {
            const q = ramp(f, 1 + i * 2, 9, EASE.snappy);
            return (
              <span key={i} style={{ display: 'inline-block', transform: `translateY(${mix(105, 0, q).toFixed(2)}%)` }}>
                {ch}
              </span>
            );
          })}
        </div>
        <div style={{ marginTop: 26, width: 620, height: 3, background: AS.accent, transform: `scaleX(${rule.toFixed(4)})` }} />
        <div style={{ marginTop: 34, font: `700 31px ${FONT.sans}`, letterSpacing: '0.2em', color: AS.accent, opacity: role, transform: rise(role) }}>{END.role}</div>
        <div style={{ marginTop: 92, font: `400 46px ${FONT.sans}`, color: AS.text, opacity: line, transform: rise(line) }}>{END.line}</div>
        <div
          style={{
            marginTop: 50,
            padding: '26px 44px',
            border: `2px solid rgba(${mix(255, 43, pulse).toFixed(0)},${mix(255, 174, pulse).toFixed(0)},${mix(255, 176, pulse).toFixed(0)},${mix(0.16, 1, pulse).toFixed(3)})`,
            background: 'rgba(0,0,0,0.5)',
            font: `700 42px ${FONT.sans}`,
            letterSpacing: '0.14em',
            color: AS.text,
            opacity: f >= hit ? 1 : 0,
            transform: `scale(${mix(1.14, 1, url).toFixed(5)})`,
          }}
        >
          {END.url}
        </div>
      </div>
    </AbsoluteFill>
  );
};
