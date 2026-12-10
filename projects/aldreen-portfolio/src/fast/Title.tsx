// Beats 8 to 11: the title, on the beat where the music steps up. ALDS is cut out of
// black and one of the films plays inside the letters. This is the first of the film's
// three full-frame hits: the frame lands from a little large, under a flash, with a short
// shake, a lens fringe and a teal flare through the letters. Its last two frames are
// thrown upward into the first whip of the reel.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AS, FONT, H, W } from '../brand';
import { EASE, mix, ramp } from '../lib/Polish';
import { Clip, type ClipSpec } from './Clip';
import edit from './edit.json';
import { RgbSplit, Smear, Streak, shake, whip } from './fx';

const SPEC = edit.title as ClipSpec;
const CY = 770;

export const Title: React.FC<{ f: number; len: number }> = ({ f, len }) => {
  const land = ramp(f, 0, 7, EASE.snappy);
  const s = mix(1.22, 1, land) + 0.02 * (f / len); // lands, then keeps creeping
  const flash = 1 - ramp(f, 0, 5, EASE.out);
  const sub = ramp(f, 5, 8, EASE.out);
  const [sx, sy] = shake(f, 14, 9);
  const fringe = f < 5 ? [20, 13, 8, 4, 2][f] : 0;
  const out = whip('up', len - f <= 2 ? len - f : null, null);
  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
     <Smear move={out}>
      <RgbSplit d={fringe} style={{ transform: `translate(${sx.toFixed(2)}px, ${sy.toFixed(2)}px)` }}>
      <div style={{ position: 'absolute', left: 0, top: CY - 260, width: W, height: 520, overflow: 'hidden', isolation: 'isolate', transform: `scale(${s.toFixed(5)})` }}>
        {/* the film sits a little inside the band, so its edge never shows */}
        <div style={{ position: 'absolute', inset: 14, overflow: 'hidden' }}>
          <Clip spec={SPEC} local={f} len={len} push={0.08} style={{ filter: 'contrast(1.1) saturate(1.25) brightness(1.12)' }} />
        </div>
        {/* black with white letters, multiplied: the film shows only inside the letters */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: '#000',
            mixBlendMode: 'multiply',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            font: `800 364px/1 ${FONT.display}`,
            letterSpacing: '-0.075em',
            paddingRight: '0.075em',
            color: '#fff',
          }}
        >
          ALDS
        </div>
      </div>
      <div style={{ position: 'absolute', left: 0, width: W, top: CY + 250, display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: sub, transform: `translateY(${mix(18, 0, sub).toFixed(2)}px)` }}>
        <div style={{ width: 560, height: 3, background: AS.accent }} />
        <div style={{ marginTop: 30, font: `700 34px ${FONT.sans}`, letterSpacing: '0.3em', paddingLeft: '0.3em', color: AS.text }}>ALDREEN SORIANO</div>
      </div>
      </RgbSplit>
      <Streak y={CY} t={(f + 1) / 16} width={W * 1.7} strength={0.95} />
     </Smear>
      {flash > 0.01 && <AbsoluteFill style={{ background: '#fff', opacity: flash * 0.85, width: W, height: H }} />}
    </AbsoluteFill>
  );
};
