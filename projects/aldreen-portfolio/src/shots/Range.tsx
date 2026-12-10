// Shot 5: the creative range. The site's four supporting categories stand one behind
// the other; the camera flies forward through them, stopping at each for its name, its
// film count and its stills.
import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { AS, FONT, H, SAFE, W } from '../brand';
import { RANGE } from '../films';
import { Still } from '../lib/Plate';
import { EASE, mix, ramp } from '../lib/Polish';

const STOP = 45; // frames per category: three beats
const TRAVEL = 13;
const DEPTH = 1500; // distance between two categories
const PERSPECTIVE = 1200;
const TILES_CY = 975;

/** Camera position in categories: 0 at the first, 3 at the last. */
const camAt = (f: number) => {
  let p = 0;
  for (let i = 1; i < RANGE.length; i++) p += ramp(f, i * STOP, TRAVEL, EASE.smooth);
  return p;
};

type Tile = { x: number; y: number; w: number; rot: number; z: number };
const tiles = (n: number): Tile[] => {
  if (n === 1) return [{ x: W / 2, y: TILES_CY + 20, w: 520, rot: 0, z: 1 }];
  if (n === 2) return [-1, 1].map((s) => ({ x: W / 2 + s * 232, y: TILES_CY + s * -16, w: 432, rot: s * 1.2, z: 1 }));
  if (n === 3) return [-1, 0, 1].map((s) => ({ x: W / 2 + s * 338, y: TILES_CY - (s === 0 ? 34 : 0), w: 322, rot: s * 1.4, z: 1 }));
  // five: a fan, the middle one in front
  return [-2, -1, 0, 1, 2].map((s) => ({ x: W / 2 + s * 180, y: TILES_CY + Math.abs(s) * 26, w: 312, rot: s * 3.2, z: 3 - Math.abs(s) }));
};

const Group: React.FC<{ i: number }> = ({ i }) => {
  const g = RANGE[i];
  const t = tiles(g.films.length);
  return (
    <>
      <div style={{ position: 'absolute', left: SAFE.left, top: 300, width: SAFE.right - SAFE.left }}>
        <div style={{ font: `800 88px/0.98 ${FONT.display}`, letterSpacing: '-0.012em', color: AS.text }}>
          {g.name.map((l) => (
            <div key={l}>{l}</div>
          ))}
        </div>
        <div style={{ marginTop: 22, font: `700 30px ${FONT.sans}`, letterSpacing: '0.16em', color: AS.accent }}>{g.count}</div>
      </div>
      {g.films.map((id, k) => {
        const h = (t[k].w * 16) / 9;
        return (
          <div
            key={id}
            style={{
              position: 'absolute',
              left: t[k].x - t[k].w / 2,
              top: t[k].y - h / 2,
              width: t[k].w,
              height: h,
              zIndex: t[k].z,
              transform: `rotate(${t[k].rot}deg)`,
              overflow: 'hidden',
              outline: '1px solid rgba(255,255,255,0.18)',
              boxShadow: '0 30px 70px rgba(0,0,0,0.7), 0 4px 14px rgba(0,0,0,0.6)',
              background: '#0a0a0a',
            }}
          >
            <Still id={id} />
          </div>
        );
      })}
    </>
  );
};

export const RANGE_LEN = RANGE.length * STOP;

export const Range: React.FC<{ f: number }> = ({ f }) => {
  const cam = camAt(f);
  return (
    <AbsoluteFill style={{ background: AS.bg, overflow: 'hidden' }}>
      <Img src={staticFile('textures/background.jpg')} style={{ position: 'absolute', inset: 0, width: W, height: H, opacity: 0.8 }} />
      <AbsoluteFill style={{ perspective: PERSPECTIVE, perspectiveOrigin: `${W / 2}px ${SAFE.cy}px` }}>
        {RANGE.map((_, i) => {
          const z = (cam - i) * DEPTH; // above 0: this category is already behind the camera's stop
          const opacity = z <= 0 ? Math.max(0, 1 + z / 950) : Math.max(0, 1 - z / 520);
          if (opacity <= 0.004) return null;
          return (
            <AbsoluteFill key={i} style={{ transform: `translateZ(${z.toFixed(2)}px)`, opacity, filter: z > 40 ? `blur(${Math.min(10, z / 60).toFixed(2)}px)` : undefined }}>
              <Group i={i} />
            </AbsoluteFill>
          );
        })}
      </AbsoluteFill>
      {/* the section label stays put while the categories pass */}
      <div style={{ position: 'absolute', left: SAFE.left, top: 222, font: `700 29px ${FONT.sans}`, letterSpacing: '0.16em', color: AS.soft, opacity: mix(0, 1, ramp(f, 2, 10, EASE.out)) }}>
        CREATIVE RANGE <span style={{ color: AS.accent, marginLeft: 12 }}>11</span>
      </div>
    </AbsoluteFill>
  );
};
