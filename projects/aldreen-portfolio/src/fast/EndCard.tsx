// Beats 40 to 48: the end card. It arrives in the bar where the music drops out, and
// the address lands on the beat where the music comes back (the third full-frame hit
// is kept to the address box and a lift in the background). The letters rise with a
// little blur, a teal glint crosses them once they are up, and the address lands with a
// flare, a lens fringe and a glow on the letters.
import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { AS, FONT, H, SAFE, W } from '../brand';
import { END } from '../films';
import { EASE, mix, ramp } from '../lib/Polish';
import { RgbSplit, Streak } from './fx';

// the middle of the address box, down the frame
const URL_Y = 1100;

export const EndCard: React.FC<{ f: number; len: number; hit: number }> = ({ f, len, hit }) => {
  const letters = [...END.wordmark];
  const bg = ramp(f, 0, 10, EASE.out);
  const rule = ramp(f, 8, 10, EASE.smooth);
  const role = ramp(f, 11, 8, EASE.out);
  const line = ramp(f, 22, 9, EASE.out);
  const url = ramp(f, hit, 7, EASE.snappy);
  const pulse = 1 - ramp(f, hit, 12, EASE.out);
  const rise = (q: number) => `translateY(${mix(26, 0, q).toFixed(2)}px)`;
  const letterQ = (i: number, t: number) => ramp(t, 1 + i * 2, 9, EASE.snappy);
  const glint = ramp(f, 15, 17, EASE.smooth);
  const fringe = f >= hit && f < hit + 3 ? [8, 5, 2][f - hit] : 0;
  const word: React.CSSProperties = { display: 'flex', overflow: 'hidden', padding: '0 20px 10px', font: `800 300px/1 ${FONT.display}`, letterSpacing: '-0.075em' };
  return (
    <AbsoluteFill style={{ background: AS.bg, overflow: 'hidden' }}>
      <Img
        src={staticFile('textures/background.jpg')}
        style={{ position: 'absolute', inset: 0, width: W, height: H, opacity: bg, transform: `scale(${(1.04 + 0.04 * (f / len)).toFixed(5)})`, filter: f >= hit ? `brightness(${(1 + 0.5 * pulse).toFixed(3)})` : undefined }}
      />
     <RgbSplit d={fringe}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: SAFE.cy - 330, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        {/* the glow goes on the whole word from outside, so the mask the letters rise through does not clip it */}
        <div style={{ position: 'relative', filter: f >= hit && pulse > 0.02 ? `drop-shadow(0 0 ${(46 * pulse).toFixed(1)}px rgba(43,174,176,${(0.9 * pulse).toFixed(3)}))` : undefined }}>
          <div style={{ ...word, color: AS.text }}>
            {letters.map((ch, i) => {
              const q = letterQ(i, f);
              // blurred by how fast it is rising
              const v = (letterQ(i, f + 0.5) - letterQ(i, f - 0.5)) * 315;
              return (
                <span key={i} style={{ display: 'inline-block', transform: `translateY(${mix(105, 0, q).toFixed(2)}%)`, filter: v > 6 ? `blur(${Math.min(9, v * 0.09).toFixed(2)}px)` : undefined }}>
                  {ch}
                </span>
              );
            })}
          </div>
          {/* the glint: the same word, drawn only where a slanted teal band is */}
          {glint > 0 && glint < 1 && (
            <div
              style={{
                ...word,
                position: 'absolute',
                left: 0,
                top: 0,
                color: 'transparent',
                backgroundImage: 'linear-gradient(105deg, rgba(43,174,176,0) 40%, rgba(43,174,176,0.95) 48%, rgba(120,235,236,1) 50%, rgba(43,174,176,0.95) 52%, rgba(43,174,176,0) 60%)',
                backgroundSize: '300% 100%',
                backgroundPosition: `${mix(100, 0, glint).toFixed(2)}% 0`,
                backgroundRepeat: 'no-repeat',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
              }}
            >
              {END.wordmark}
            </div>
          )}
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
     </RgbSplit>
      <Streak y={URL_Y} t={(f - hit + 1) / 16} width={W * 1.6} strength={0.9} />
    </AbsoluteFill>
  );
};
