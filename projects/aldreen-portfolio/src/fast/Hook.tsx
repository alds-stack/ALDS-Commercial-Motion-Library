// Beats 0 to 8: the hook. The strongest moving shot is on screen from the first frame
// with the role line over it, then the cuts get shorter and shorter, then half a beat
// of black before the music steps up. Two versions on the same clips:
//   A  the work first: the role line holds while the films flash past
//   B  the number first: a counter runs up to the site's 14 films
// Every cut gets a lens-fringe kick; in B the number punches in on each cut, a row of
// fourteen marks fills under it, and the count stays up through the dark half-beat.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AS, FONT, SAFE } from '../brand';
import { TOTAL_FILMS } from '../films';
import { EASE, mix, ramp } from '../lib/Polish';
import { AT, fb } from './beats';
import { Clip, type ClipSpec } from './Clip';
import edit from './edit.json';
import { RgbSplit } from './fx';

const CLIPS = edit.hook as ClipSpec[];
// clip lengths in beats, getting shorter; both add up to 7.5 and both use all fourteen clips
const CUTS = {
  A: [1.5, 1, 1, 0.5, 0.5, 0.5, 0.5, 0.5, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25],
  B: [1, 1, 0.75, 0.75, 0.5, 0.5, 0.5, 0.5, 0.25, 0.25, 0.25, 0.25, 0.25, 0.75],
} as const;

export type HookKind = 'A' | 'B';

/** Where each hook shot starts (frames) and how long it is (beats); the sound table uses it. */
export const hookCuts = (kind: HookKind): { from: number; beats: number }[] => {
  let beat = 0;
  return CUTS[kind].map((beats) => {
    const from = fb(beat);
    beat += beats;
    return { from, beats };
  });
};

const X = (SAFE.left + SAFE.right) / 2; // the middle of the part of the frame the apps leave clear
const shadow = '0 2px 22px rgba(0,0,0,0.55), 0 0 2px rgba(0,0,0,0.5)';

export const Hook: React.FC<{ f: number; kind: HookKind }> = ({ f, kind }) => {
  const dark = f >= fb(AT.black);
  if (dark && kind === 'A') return <AbsoluteFill style={{ background: '#000' }} />;
  const cuts = CUTS[kind];
  let beat = 0;
  let i = 0;
  while (i < cuts.length - 1 && f >= fb(beat + cuts[i])) beat += cuts[i++];
  const from = fb(beat);
  const len = fb(beat + cuts[i]) - from;
  const spec = CLIPS[i];
  const local = f - from;
  // the kick on each cut: red and blue apart for two frames
  const fringe = local === 0 ? 13 : local === 1 ? 5 : 0;
  // B: the number lands a little large and from just below, on every cut
  const land = ramp(local, 0, 3, EASE.out);
  const n = Math.min(TOTAL_FILMS, i + 1);
  // through the dark half-beat the count holds and draws back a touch
  const hold = dark ? 1 - 0.06 * ramp(f, fb(AT.black), fb(AT.title) - fb(AT.black), EASE.linear) : 1;

  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      {!dark && (
        <>
          <RgbSplit d={fringe}>
            <Clip key={i} spec={spec} local={local} len={len} push={cuts[i] >= 1 ? 0.06 : 0.03} />
          </RgbSplit>
          {/* a soft band behind the words, so they read over any film */}
          <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0) 20%, rgba(0,0,0,0) 44%, rgba(0,0,0,0.5) 62%, rgba(0,0,0,0.72) 100%)' }} />
        </>
      )}

      {kind === 'A' ? (
        <div style={{ position: 'absolute', left: SAFE.left, right: 1080 - SAFE.right, top: 1020 }}>
          <div style={{ font: `700 30px ${FONT.sans}`, letterSpacing: '0.24em', color: AS.accent, textShadow: shadow }}>ALDREEN SORIANO</div>
          <div style={{ marginTop: 22, font: `800 88px/0.98 ${FONT.display}`, letterSpacing: '-0.02em', color: AS.text, textShadow: shadow }}>
            AI COMMERCIAL
            <br />
            VIDEO SPECIALIST
          </div>
        </div>
      ) : (
        <>
          {!dark && (
            <div style={{ position: 'absolute', left: 0, width: X * 2, top: 228, textAlign: 'center', font: `700 33px ${FONT.sans}`, letterSpacing: '0.2em', paddingLeft: '0.2em', color: AS.text, textShadow: shadow }}>
              AI COMMERCIAL VIDEO SPECIALIST
            </div>
          )}
          <div style={{ position: 'absolute', left: 0, width: X * 2, top: 470, textAlign: 'center', transformOrigin: `50% 420px`, transform: `scale(${hold.toFixed(5)})` }}>
            <div
              style={{
                font: `800 560px/0.86 ${FONT.display}`,
                letterSpacing: '-0.06em',
                color: AS.text,
                fontVariantNumeric: 'tabular-nums',
                textShadow: '0 6px 60px rgba(0,0,0,0.5)',
                transformOrigin: '50% 58%',
                transform: dark ? undefined : `translateY(${mix(34, 0, land).toFixed(2)}px) scale(${mix(1.1, 1, land).toFixed(5)})`,
              }}
            >
              {String(n).padStart(2, '0')}
            </div>
            <div style={{ marginTop: 26, font: `800 84px ${FONT.display}`, letterSpacing: '0.3em', paddingLeft: '0.3em', color: AS.accent, textShadow: shadow }}>FILMS</div>
            {/* one mark per film; the newest one flashes white as it lights */}
            <div style={{ marginTop: 34, display: 'flex', justifyContent: 'center', gap: 8 }}>
              {Array.from({ length: TOTAL_FILMS }, (_, k) => {
                const lit = k < n;
                const fresh = k === n - 1 && !dark ? 1 - land : 0;
                return (
                  <span
                    key={k}
                    style={{
                      width: 44,
                      height: 11,
                      background: lit ? `rgb(${mix(43, 255, fresh).toFixed(0)},${mix(174, 255, fresh).toFixed(0)},${mix(176, 255, fresh).toFixed(0)})` : 'rgba(255,255,255,0.28)',
                      boxShadow: lit ? `0 0 ${(10 + 22 * fresh).toFixed(0)}px rgba(43,174,176,${(0.55 + 0.45 * fresh).toFixed(2)})` : undefined,
                    }}
                  />
                );
              })}
            </div>
          </div>
        </>
      )}
    </AbsoluteFill>
  );
};
