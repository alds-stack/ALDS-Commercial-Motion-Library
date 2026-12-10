// Beats 0 to 8: the hook. The strongest moving shot is on screen from the first frame
// with the role line over it, then the cuts get shorter and shorter, then half a beat
// of black before the music steps up. Two versions on the same clips:
//   A  the work first: the role line holds while the films flash past
//   B  the number first: a counter runs up to the site's 14 films
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AS, FONT, SAFE } from '../brand';
import { TOTAL_FILMS } from '../films';
import { AT, fb } from './beats';
import { Clip, type ClipSpec } from './Clip';
import edit from './edit.json';

const CLIPS = edit.hook as ClipSpec[];
// clip lengths in beats, getting shorter; both add up to 7.5 and both use all fourteen clips
const CUTS = {
  A: [1.5, 1, 1, 0.5, 0.5, 0.5, 0.5, 0.5, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25],
  B: [1, 1, 0.75, 0.75, 0.5, 0.5, 0.5, 0.5, 0.25, 0.25, 0.25, 0.25, 0.25, 0.75],
} as const;

export type HookKind = 'A' | 'B';

const X = (SAFE.left + SAFE.right) / 2; // the middle of the part of the frame the apps leave clear
const shadow = '0 2px 22px rgba(0,0,0,0.55), 0 0 2px rgba(0,0,0,0.5)';

export const Hook: React.FC<{ f: number; kind: HookKind }> = ({ f, kind }) => {
  if (f >= fb(AT.black)) return <AbsoluteFill style={{ background: '#000' }} />;
  const cuts = CUTS[kind];
  let beat = 0;
  let i = 0;
  while (i < cuts.length - 1 && f >= fb(beat + cuts[i])) beat += cuts[i++];
  const from = fb(beat);
  const len = fb(beat + cuts[i]) - from;
  const spec = CLIPS[i];

  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      <Clip key={i} spec={spec} local={f - from} len={len} push={cuts[i] >= 1 ? 0.06 : 0.03} />
      {/* a soft band behind the words, so they read over any film */}
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0) 20%, rgba(0,0,0,0) 44%, rgba(0,0,0,0.5) 62%, rgba(0,0,0,0.72) 100%)' }} />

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
          <div style={{ position: 'absolute', left: 0, width: X * 2, top: 228, textAlign: 'center', font: `700 33px ${FONT.sans}`, letterSpacing: '0.2em', paddingLeft: '0.2em', color: AS.text, textShadow: shadow }}>
            AI COMMERCIAL VIDEO SPECIALIST
          </div>
          <div style={{ position: 'absolute', left: 0, width: X * 2, top: 470, textAlign: 'center' }}>
            <div style={{ font: `800 560px/0.86 ${FONT.display}`, letterSpacing: '-0.06em', color: AS.text, fontVariantNumeric: 'tabular-nums', textShadow: '0 6px 60px rgba(0,0,0,0.5)' }}>
              {String(Math.min(TOTAL_FILMS, i + 1)).padStart(2, '0')}
            </div>
            <div style={{ marginTop: 26, font: `800 84px ${FONT.display}`, letterSpacing: '0.3em', paddingLeft: '0.3em', color: AS.accent, textShadow: shadow }}>FILMS</div>
          </div>
        </>
      )}
    </AbsoluteFill>
  );
};
