// Shots 1 and 2, one take: three stills on hard cuts, then the camera pulls back out of
// the last one, which turns out to be the main screen in the studio (a real capture of
// the site's home page), holds, and dives into the About screen on the desk.
import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { AS, FONT, H, W } from '../brand';
import { COLD_OPEN, TOTAL_FILMS } from '../films';
import layout from '../layout.json';
import { type Pt, type View, lerpPt, quadMatrix, toFrame, viewAt, zoomView } from '../lib/cam';
import { Plate, Still, c } from '../lib/Plate';
import { EASE, bezier, mix, ramp } from '../lib/Polish';
import { COLD_CUTS, COUNT_AT, DIVE_FROM, DIVE_LAND, PULL_FROM, PULL_LAND } from '../timeline';

const L = layout.home;
const HOME: View = { x: 0, y: 0, w: 430 };
const STUDIO_IN: View = { x: 5, y: 4, w: 420 };
const tile = L.heroTileBox;
// the view in which the main screen fills the frame
const TILE_VIEW: View = { x: tile.x, y: tile.y + (tile.h - (tile.w * 16) / 9) / 2, w: tile.w };
const mon = L.profileBox;
const MON: Pt = [mon.x + mon.w / 2, mon.y + mon.h / 2];
const MON_VIEW = viewAt(MON[0], MON[1], mon.w);

const PULL_EASE = bezier(0.5, 0, 0.12, 1);
const DIVE_EASE = bezier(0.72, 0, 0.22, 1);
const PUSH = 0.045; // how far each still pushes in while it holds

const diveT = (f: number) => DIVE_EASE(Math.min(1, Math.max(0, (f - DIVE_FROM) / (DIVE_LAND - DIVE_FROM))));

const viewAtFrame = (f: number): View => {
  if (f < PULL_LAND) return zoomView(TILE_VIEW, STUDIO_IN, ramp(f, PULL_FROM, PULL_LAND - PULL_FROM, PULL_EASE));
  if (f < DIVE_FROM) return zoomView(STUDIO_IN, HOME, (f - PULL_LAND) / (DIVE_FROM - PULL_LAND));
  return zoomView(HOME, MON_VIEW, diveT(f));
};

/**
 * Where the About page sits while the camera dives at its screen: a window on the
 * screen that grows to the full frame. Used by the film to draw the next shot.
 */
export const aboutPortal = (f: number): { wrap: React.CSSProperties; inner: React.CSSProperties } | null => {
  if (f < DIVE_FROM || f >= DIVE_LAND) return null;
  const e = diveT(f);
  const v = viewAtFrame(f);
  const [cx, cy] = toFrame(v, MON);
  const s = mon.w / v.w; // the About frame is as wide as the screen
  const cw = W * s;
  const ch = mix((mon.h / mon.w) * cw, H * s, ramp(e, 0.3, 0.55, EASE.smooth));
  return {
    wrap: { position: 'absolute', left: cx - cw / 2, top: cy - ch / 2, width: cw, height: ch, overflow: 'hidden', opacity: ramp(e, 0.22, 0.4, EASE.linear) },
    inner: { position: 'absolute', left: cw / 2 - W / 2, top: ch / 2 - H / 2, width: W, height: H, transform: `scale(${s.toFixed(6)})` },
  };
};

export const Open: React.FC<{ f: number }> = ({ f }) => {
  // ---- cold open: the first two stills ----
  if (f < COLD_CUTS[2]) {
    const i = f < COLD_CUTS[1] ? 0 : 1;
    const t = (f - COLD_CUTS[i]) / (COLD_CUTS[i + 1] - COLD_CUTS[i]);
    return (
      <AbsoluteFill style={{ background: AS.bg, overflow: 'hidden' }}>
        <Still id={COLD_OPEN[i]} scale={1 + PUSH * t} />
      </AbsoluteFill>
    );
  }

  const view = viewAtFrame(f);
  // ---- the third still: full frame while it holds, then drawn onto the studio's main screen ----
  const hold = Math.min(1, (f - COLD_CUTS[2]) / (PULL_FROM - COLD_CUTS[2]));
  const s0 = 1 + PUSH * hold;
  const full: Pt[] = [[0, 0], [W, 0], [W, H], [0, H]].map(([x, y]) => [W / 2 + (x - W / 2) * s0, H / 2 + (y - H / 2) * s0] as Pt);
  const onScreen = (L.heroTile as Pt[]).map((p) => toFrame(view, p));
  const fit = ramp(f, PULL_FROM, 9, EASE.smooth);
  const corners = full.map((p, i) => lerpPt(p, onScreen[i], fit));
  const stillOpacity = 1 - ramp(f, PULL_LAND - 10, 12, EASE.linear);

  // zoom speed, for a touch of blur while the camera travels
  const prev = viewAtFrame(f - 1);
  const speed = Math.abs(Math.log(prev.w / view.w));
  const blur = f >= DIVE_FROM ? Math.min(14, speed * 70) : Math.min(6, speed * 22);

  const count = Math.round(TOTAL_FILMS * ramp(f, COUNT_AT, 14, EASE.out));
  const countIn = ramp(f, COUNT_AT, 9, EASE.out);

  return (
    <AbsoluteFill style={{ background: AS.bg, overflow: 'hidden' }}>
      {f >= PULL_FROM && (
        <Plate src="textures/home.jpg" cssHeight={L.h} view={view} blur={blur}>
          {/* the film count, as the desktop site shows it beside the title; drawn in page space */}
          {f >= COUNT_AT && (
            <div
              style={{
                position: 'absolute',
                right: c(20),
                top: c(L.title.y),
                height: c(L.title.h),
                display: 'flex',
                alignItems: 'baseline',
                gap: c(5),
                opacity: countIn,
                transform: `translateY(${mix(c(6), 0, countIn).toFixed(2)}px)`,
              }}
            >
              <span style={{ font: `800 ${c(34)}px/${c(L.title.h)}px ${FONT.display}`, letterSpacing: '-0.01em', color: AS.accent, fontVariantNumeric: 'tabular-nums' }}>{String(count).padStart(2, '0')}</span>
              <span style={{ font: `600 ${c(13)}px ${FONT.sans}`, letterSpacing: '0.16em', color: AS.text }}>FILMS</span>
            </div>
          )}
        </Plate>
      )}
      {stillOpacity > 0 && (
        <Img
          src={staticFile(`stills/${COLD_OPEN[2]}.webp`)}
          style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: '0 0', transform: quadMatrix(W, H, corners), opacity: stillOpacity }}
        />
      )}
    </AbsoluteFill>
  );
};
