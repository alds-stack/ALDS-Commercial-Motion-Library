// Beats 34 to 40: the site. The film that is playing turns out to be the main screen of
// the studio on the home page (a real capture), and it keeps playing there while the
// camera pulls back. The count beside the title is the site's own; a small flare marks
// the frame it lands on.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AS, FONT, H, W } from '../brand';
import { TOTAL_FILMS } from '../films';
import layout from '../layout.json';
import { type Pt, type View, lerpPt, quadMatrix, toFrame, zoomView } from '../lib/cam';
import { Plate, c } from '../lib/Plate';
import { EASE, bezier, mix, ramp } from '../lib/Polish';
import { Clip, type ClipSpec } from './Clip';
import edit from './edit.json';
import { RgbSplit, Streak } from './fx';

const SPEC = edit.site as ClipSpec;
const L = layout.home;
const HOME: View = { x: 0, y: 0, w: 430 };
const STUDIO_IN: View = { x: 5, y: 4, w: 420 };
const tile = L.heroTileBox;
const TILE_VIEW: View = { x: tile.x, y: tile.y + (tile.h - (tile.w * 16) / 9) / 2, w: tile.w };

export const PULL_FROM = 3;
const PULL_LAND = 25;
export const COUNT_AT = 31;
// the middle of the count, on the page
const COUNT_PT: Pt = [372, L.title.y + L.title.h / 2];
const PULL_EASE = bezier(0.5, 0, 0.12, 1);

export const Studio: React.FC<{ f: number; len: number }> = ({ f, len }) => {
  const viewAtFrame = (t: number): View =>
    t < PULL_LAND ? zoomView(TILE_VIEW, STUDIO_IN, ramp(t, PULL_FROM, PULL_LAND - PULL_FROM, PULL_EASE)) : zoomView(STUDIO_IN, HOME, (t - PULL_LAND) / (len - PULL_LAND));
  const view = viewAtFrame(f);
  const speed = Math.abs(Math.log(viewAtFrame(f - 1).w / view.w));
  const blur = Math.min(9, speed * 34);

  // the film: full frame at first, then drawn onto the screen in the studio
  const full: Pt[] = [[0, 0], [W, 0], [W, H], [0, H]];
  const onScreen = (L.heroTile as Pt[]).map((p) => toFrame(view, p));
  const fit = ramp(f, PULL_FROM, 8, EASE.smooth);
  const corners = full.map((p, i) => lerpPt(p, onScreen[i], fit));

  const count = Math.round(TOTAL_FILMS * ramp(f, COUNT_AT, 12, EASE.out));
  const countIn = ramp(f, COUNT_AT, 7, EASE.out);
  const glint = toFrame(view, COUNT_PT);
  const fringe = f === 0 ? 12 : f === 1 ? 5 : 0;

  return (
    <AbsoluteFill style={{ background: AS.bg, overflow: 'hidden' }}>
     <RgbSplit d={fringe}>
      {f >= PULL_FROM && (
        <Plate src="textures/home.jpg" cssHeight={L.h} view={view} blur={blur}>
          {f >= COUNT_AT && (
            <div style={{ position: 'absolute', right: c(20), top: c(L.title.y), height: c(L.title.h), display: 'flex', alignItems: 'baseline', gap: c(5), opacity: countIn, transform: `translateY(${mix(c(6), 0, countIn).toFixed(2)}px)` }}>
              <span style={{ font: `800 ${c(34)}px/${c(L.title.h)}px ${FONT.display}`, letterSpacing: '-0.01em', color: AS.accent, fontVariantNumeric: 'tabular-nums' }}>{String(count).padStart(2, '0')}</span>
              <span style={{ font: `600 ${c(13)}px ${FONT.sans}`, letterSpacing: '0.16em', color: AS.text }}>FILMS</span>
            </div>
          )}
        </Plate>
      )}
      <Clip spec={SPEC} local={f} len={len} style={{ transformOrigin: '0 0', transform: quadMatrix(W, H, corners), filter: blur > 0.3 ? `blur(${(blur * 0.5).toFixed(2)}px)` : undefined }} />
     </RgbSplit>
      <Streak x={glint[0]} y={glint[1]} t={(f - COUNT_AT + 1) / 13} width={760} strength={0.9} />
    </AbsoluteFill>
  );
};
