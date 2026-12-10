// Shot 7: the end card. The site's wordmark and role line, one line from its Contact
// page and the address. The background is a capture of the site's own.
import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { AS, FONT, H, SAFE, W } from '../brand';
import { END } from '../films';
import { EASE, mix, ramp } from '../lib/Polish';

export const END_LEN = 120;

export const End: React.FC<{ f: number }> = ({ f }) => {
  const letters = [...END.wordmark];
  const rule = ramp(f, 16, 16, EASE.smooth);
  const role = ramp(f, 22, 12, EASE.out);
  const line = ramp(f, 32, 12, EASE.out);
  const url = ramp(f, 42, 12, EASE.out);
  const rise = (q: number) => `translateY(${mix(28, 0, q).toFixed(2)}px)`;
  return (
    <AbsoluteFill style={{ background: AS.bg, overflow: 'hidden' }}>
      <Img src={staticFile('textures/background.jpg')} style={{ position: 'absolute', inset: 0, width: W, height: H, transform: `scale(${(1.04 + 0.03 * (f / END_LEN)).toFixed(5)})` }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: SAFE.cy - 330, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        {/* the wordmark: each letter rises out of a mask */}
        <div style={{ display: 'flex', overflow: 'hidden', padding: '0 20px 10px', font: `800 300px/1 ${FONT.display}`, letterSpacing: '-0.075em', color: AS.text }}>
          {letters.map((ch, i) => {
            const q = ramp(f, 4 + i * 3, 14, EASE.snappy);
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
            border: `2px solid ${AS.line}`,
            background: 'rgba(0,0,0,0.5)',
            font: `700 42px ${FONT.sans}`,
            letterSpacing: '0.14em',
            color: AS.text,
            opacity: url,
            transform: rise(url),
          }}
        >
          {END.url}
        </div>
      </div>
    </AbsoluteFill>
  );
};
