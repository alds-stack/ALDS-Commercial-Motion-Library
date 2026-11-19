// Shots 3 and 4, one take.
//
// Shot 3. Card: space-camera-moves · drone-dive-landing
// (demos/camera/space-camera-moves/DroneDiveLanding.tsx).
// The Affi Zero section lies far below as a tilted slab; the camera dives and
// lands square on its three steps, on beat 20. Kept from the demo: one travel curve driving
// tilt, scale and position together (lift before the dive, 25f cubic-in dive that
// covers 82% of the way, 20f quint-out cushion), the slab hovering over a floor
// that rushes at the camera, camera motion blur on the dive only, true stillness
// after landing. Changed: the floor is the site's own grid, the slab is the real
// page capture, the frame is 9:16.
//
// Seam into shot 4. Card: shot-transitions · mask-wipe
// (demos/transition/shot-transitions/PortalWipeV2.tsx).
// Step 2's row lifts, its neighbours dim, and the row grows into a full-frame
// window with the language card inside. Kept from the demo: the 12f lift, a 40f
// window on bezier(0.7,0,0.3,1), the inner scene growing from 0.42 on the same t,
// the row's face gone within the first 28% of the way, two parallax layers only
// (0.08 and 0.3) that stop 8f after the window closes, then stillness.
import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { CameraMotionBlur } from '@remotion/motion-blur';
import { AZ, FONT, SAFE_V, useSiteFonts } from '../brand';
import { EASE, mix, ramp, softShadow } from '../lib/Polish';
import { DarkStage, Finish } from '../lib/Stage';
import layout from '../layout.json';
import { DIVE_LAND_AT, LANGUAGE_BEATS, SHOTS, WINDOW_AT } from '../timeline';

const FROM = SHOTS.affiSteps.from; // film frame of this take's first frame
export const AFFI_DIVE_DURATION = WINDOW_AT - FROM; // 180: up to the frame the window starts to grow
export const LANGUAGE_DURATION = SHOTS.affiSteps.duration - AFFI_DIVE_DURATION; // 165

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// ---------- geometry: phone capture (430 css px) laid out at frame width ----------
const K = 1080 / 430;
const LAND = 0.955; // landed scale: the page sits just inside the frame edges
const AFFI = layout.v.affi;
const PLATE = { w: 1080, h: AFFI.section.h * K };
const PLATE_VISIBLE_H = 870 * K; // the section's light card ends 870 css px down; the capture runs on into black
const LIST = AFFI.list[0];
const TARGET = { x: (LIST.x + LIST.w / 2) * K, y: (LIST.y + LIST.h / 2) * K }; // middle of the three steps
const START_SCALE = LAND * 0.311; // the demo's 0.42 : 1.35
const START_TY = 930 - TARGET.y;
const END_TY = SAFE_V.cy - TARGET.y;

// ---------- shot 3 timing (the demo's 25f dive and 20f cushion, placed on the music) ----------
const ARRIVE = 10; // second half of the pull-back from the title card: 1.8x settling to 1
const ARRIVE_FROM = 1.8;
const DIVE_END = DIVE_LAND_AT - FROM; // 45: the dive ends on beat 20, the strongest early hit
const DIVE_START = DIVE_END - 25; // 20
const LAND_END = DIVE_END + 20; // 65: landed; nothing moves until the row lifts
const DIVE_SHARE = 0.82;
const PRE_LIFT = 0.025;
const LIFT = 150;

const travel = (frame: number) => {
  const pre = -PRE_LIFT * ramp(frame, 4, DIVE_START - 4, EASE.smooth);
  if (frame < DIVE_START) return pre;
  const dive = interpolate(frame, [DIVE_START, DIVE_END], [-PRE_LIFT, DIVE_SHARE], { ...clamp, easing: Easing.in(Easing.cubic) });
  if (frame < DIVE_END) return dive;
  return DIVE_SHARE + interpolate(frame, [DIVE_END, LAND_END], [0, 1 - DIVE_SHARE], { ...clamp, easing: Easing.out(Easing.poly(5)) });
};

// ---------- the floor: the site's grid, projected by hand ----------
// A real 3D floor would be a layer of ~60 megapixels redrawn for each of the twelve
// motion-blur samples, which runs the renderer out of memory at full size. The grid is
// instead drawn as lines, put through the same maths as the CSS transform on the slab
// (scale about the target, tilt, shift, perspective), so it moves exactly with the page
// and lands on the same 64 px grid as every other shot.
const PERSP = 1500;
const CELL = 64 / LAND;
const mod = (a: number, n: number) => ((a % n) + n) % n;
const GRID_X0 = TARGET.x - (SAFE_V.cx - 28) / LAND; // a line that lands on screen x = 28
const GRID_Y0 = TARGET.y - SAFE_V.cy / LAND; // a line that lands on screen y = 0
const SPAN = { left: 4400, right: 4400, far: 6200, near: 4600 }; // plate px around the target

type Cam = { ty: number; rotX: number; scale: number };
const project = (x: number, y: number, cam: Cam) => {
  const dx = (x - TARGET.x) * cam.scale;
  const dy = (y - TARGET.y) * cam.scale;
  const th = (cam.rotX * Math.PI) / 180;
  const X = TARGET.x + dx;
  const Y = TARGET.y + cam.ty + dy * Math.cos(th);
  const Z = dy * Math.sin(th); // above the target tilts away from the camera
  const f = PERSP / Math.max(60, PERSP - Z);
  return { x: SAFE_V.cx + (X - SAFE_V.cx) * f, y: SAFE_V.cy + (Y - SAFE_V.cy) * f, f };
};
const fadeOut = (d: number, reach: number) => {
  const k = Math.min(1, Math.abs(d) / reach);
  return 1 - k * k;
};

const Floor: React.FC<{ cam: Cam; pc: number }> = ({ cam, pc }) => {
  const width = mix(5, 1.2, pc) * cam.scale; // thick and bright while far, hairline once landed
  const alpha = mix(0.6, 0.2, pc);
  const shapes: React.ReactNode[] = [];
  const yFar = TARGET.y - SPAN.far;
  const yNear = TARGET.y + SPAN.near;
  const xLeft = TARGET.x - SPAN.left;
  const xRight = TARGET.x + SPAN.right;
  // lines running away from the camera: they taper with distance, so each is a thin quad
  for (let x = GRID_X0 + Math.ceil((xLeft - GRID_X0) / CELL) * CELL; x <= xRight; x += CELL) {
    const a = project(x, yFar, cam);
    const b = project(x, yNear, cam);
    const ha = (width * a.f) / 2;
    const hb = (width * b.f) / 2;
    shapes.push(
      <polygon
        key={`v${x.toFixed(1)}`}
        points={`${(a.x - ha).toFixed(2)},${a.y.toFixed(2)} ${(a.x + ha).toFixed(2)},${a.y.toFixed(2)} ${(b.x + hb).toFixed(2)},${b.y.toFixed(2)} ${(b.x - hb).toFixed(2)},${b.y.toFixed(2)}`}
        opacity={(alpha * fadeOut(x - TARGET.x, SPAN.left)).toFixed(3)}
      />,
    );
  }
  // lines across: constant depth, so constant width
  for (let y = GRID_Y0 + Math.ceil((yFar - GRID_Y0) / CELL) * CELL; y <= yNear; y += CELL) {
    const a = project(xLeft, y, cam);
    const b = project(xRight, y, cam);
    if (PERSP - (y - TARGET.y) * cam.scale * Math.sin((cam.rotX * Math.PI) / 180) < 120) continue; // behind the lens
    const reach = y < TARGET.y ? SPAN.far : SPAN.near;
    shapes.push(
      <rect
        key={`h${y.toFixed(1)}`}
        x={a.x.toFixed(2)}
        y={(a.y - (width * a.f) / 2).toFixed(2)}
        width={(b.x - a.x).toFixed(2)}
        height={(width * a.f).toFixed(2)}
        opacity={(alpha * fadeOut(y - TARGET.y, reach)).toFixed(3)}
      />,
    );
  }
  return (
    <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: 'absolute', inset: 0 }} fill="rgb(97,153,135)">
      {shapes}
    </svg>
  );
};

const DiveScene: React.FC = () => {
  const frame = useCurrentFrame();
  const p = travel(frame);
  const cam: Cam = { rotX: mix(72, 0, p), scale: mix(START_SCALE, LAND, p), ty: mix(START_TY, END_TY, p) };
  const pc = Math.min(1, Math.max(0, p));
  const lift = LIFT * Math.pow(1 - pc, 1.4);
  const glowOp = interpolate(p, [0, 0.9, 1], [0.3, 0.2, 0.1], clamp);
  const spill = 260 + lift * 2; // how far the page's light reaches across the floor

  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Floor cam={cam} pc={pc} />
      <AbsoluteFill style={{ perspective: PERSP, perspectiveOrigin: `${SAFE_V.cx}px ${SAFE_V.cy}px` }}>
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: PLATE.w,
            height: PLATE.h,
            transformOrigin: `${TARGET.x}px ${TARGET.y}px`,
            transform: `translate(0px, ${cam.ty.toFixed(2)}px) rotateX(${cam.rotX.toFixed(3)}deg) scale(${cam.scale.toFixed(5)})`,
            transformStyle: 'preserve-3d',
          }}
        >
          {/* light the page throws on the floor: wide up high, tight once landed (a gradient, no blur filter) */}
          <div
            style={{
              position: 'absolute',
              left: -spill,
              top: -spill + lift * 0.2,
              width: PLATE.w + spill * 2,
              height: PLATE.h + spill * 2,
              opacity: glowOp,
              background: 'radial-gradient(closest-side, rgba(138,243,232,0.95) 0%, rgba(138,243,232,0.55) 48%, rgba(138,243,232,0) 100%)',
              transform: 'translateZ(-1px)', // behind the page, so it lights the floor and never tints the page
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: PLATE.w,
              height: PLATE_VISIBLE_H, // the capture's last 38 css px are the page's black background
              borderRadius: 28,
              overflow: 'hidden',
              transform: `translateZ(${lift.toFixed(2)}px)`,
              boxShadow: '0 0 0 1px rgba(138,243,232,0.25)',
              background: AZ.lightBg,
            }}
          >
            <Img src={staticFile('textures/v/affi.png')} style={{ display: 'block', width: PLATE.w, height: PLATE.h }} />
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- seam: step 2's row, in screen space once the page has landed ----------
const toScreenX = (cssX: number) => SAFE_V.cx + (cssX * K - TARGET.x) * LAND;
const toScreenY = (cssY: number) => SAFE_V.cy + (cssY * K - TARGET.y) * LAND;
const STEP2 = AFFI.steps[1];
const PAD = 8; // css px around the row so it reads as a card
const ROW = {
  x: toScreenX(LIST.x),
  y: toScreenY(STEP2.y - PAD),
  w: LIST.w * K * LAND,
  h: (STEP2.h + PAD * 2) * K * LAND,
};
const PAGE = { x: toScreenX(0), y: toScreenY(0), w: PLATE.w * LAND, h: PLATE.h * LAND };

const HOVER_F = 7; // the demo lifts over 12f; shorter here so the page is still for 105 frames (69 characters need 104)
const HOVER = AFFI_DIVE_DURATION - HOVER_F; // 173: the row lifts
const WINDOW = AFFI_DIVE_DURATION; // 180: the window starts to grow, on beat 29
const WINDOW_F = 40;
const SPREAD: [number, number] = [WINDOW + 16, WINDOW + WINDOW_F + 8];
const BEATS = LANGUAGE_BEATS.map((f) => f - FROM); // the three languages land on beats 32, 33 and 34

const FAR_K = 1.08;
const NEAR_K = 1.3;
const pre = (v: number, c: number, k: number) => c + (v - c) / k; // where a layer sits before it spreads

const WORDS = ['ENGLISH.', 'TAGALOG.', 'TAGLISH.'];
const WORD_Y = [700, 882, 1064];
const WORD_SIZE = 196;

const LanguageWorld: React.FC<{ spread: number; frame: number; reveal: number }> = ({ spread, frame, reveal }) => (
  <AbsoluteFill style={{ background: AZ.bg }}>
    <DarkStage haze={{ x: 540, y: 860, w: 1600, h: 1300, o: 0.85 }} />
    {/* far layer: the site's own line */}
    <div style={{ position: 'absolute', inset: 0, transform: `scale(${(1 + spread * (FAR_K - 1)).toFixed(4)})`, transformOrigin: `${SAFE_V.cx}px ${SAFE_V.cy}px` }}>
      <div
        style={{
          position: 'absolute',
          left: pre(120, SAFE_V.cx, FAR_K),
          width: 840 / FAR_K,
          top: pre(456, SAFE_V.cy, FAR_K),
          opacity: reveal,
          textAlign: 'center',
          fontFamily: FONT.sans,
          fontWeight: 600,
          fontSize: 60 / FAR_K,
          lineHeight: 1.24,
          color: AZ.text,
          textWrap: 'balance',
        }}
      >
        Ikaw ang pipili ng scenes at language.
      </div>
    </div>
    {/* near layer: the three languages, one per beat */}
    <div style={{ position: 'absolute', inset: 0, transform: `scale(${(1 + spread * (NEAR_K - 1)).toFixed(4)})`, transformOrigin: `${SAFE_V.cx}px ${SAFE_V.cy}px` }}>
      {WORDS.map((w, i) => {
        if (frame < BEATS[i]) return null;
        const settle = mix(1.06, 1, ramp(frame, BEATS[i], 6, EASE.snappy));
        return (
          <div
            key={w}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: pre(WORD_Y[i], SAFE_V.cy, NEAR_K),
              textAlign: 'center',
              fontFamily: FONT.display,
              fontSize: WORD_SIZE / NEAR_K,
              lineHeight: 0.92,
              letterSpacing: '0.012em',
              color: i === 2 ? AZ.accent : AZ.text,
              transform: `scale(${settle.toFixed(4)})`,
            }}
          >
            {w}
          </div>
        );
      })}
    </div>
  </AbsoluteFill>
);

const PageSlice: React.FC<{ style?: React.CSSProperties }> = ({ style }) => (
  <Img src={staticFile('textures/v/affi.png')} style={{ position: 'absolute', left: PAGE.x - ROW.x, top: PAGE.y - ROW.y, width: PAGE.w, height: PAGE.h, ...style }} />
);

export const AffiDivePortal: React.FC = () => {
  const frame = useCurrentFrame();
  useSiteFonts();

  // arrival: the second half of the pull-back from the title card
  const arrive = ramp(frame, 0, ARRIVE, EASE.out);
  // Motion blur only while the dive is fast. Its layered samples shift the page's colour a
  // little (8-bit blending), so it is switched on and off while the page is moving quickly,
  // where the shift cannot be seen, and never over the slow start or the cushion.
  const blurring = frame >= DIVE_START + 10 && frame <= DIVE_END + 3;
  // the page's paragraph above the steps ends up against the top edge: shade it once landed
  const topShade = ramp(frame, LAND_END - 12, 12, EASE.out);

  const hover = ramp(frame, HOVER, HOVER_F, EASE.snappy);
  const t = interpolate(frame, [WINDOW, WINDOW + WINDOW_F], [0, 1], { ...clamp, easing: Easing.bezier(0.7, 0, 0.3, 1) });
  const spread = interpolate(frame, SPREAD, [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });

  const s0 = 1 + 0.03 * hover;
  const c0 = { x: ROW.x - (ROW.w * (s0 - 1)) / 2, y: ROW.y - 10 * hover - (ROW.h * (s0 - 1)) / 2, w: ROW.w * s0, h: ROW.h * s0, r: 22 };
  const win = { x: mix(c0.x, 0, t), y: mix(c0.y, 0, t), w: mix(c0.w, 1080, t), h: mix(c0.h, 1920, t), r: mix(c0.r, 0, t) };
  const innerScale = mix(0.42, 1, t);
  const elev = (4 + 18 * hover) * (1 - t) + 56 * Math.sin(Math.PI * Math.min(1, t * 1.1)) * (1 - t);
  const neighbours = 0.13 * hover + 0.3 * ramp(frame, WINDOW, 34, EASE.out);

  return (
    <AbsoluteFill style={{ background: AZ.bg, overflow: 'hidden' }}>
      {t < 1 && (
        <AbsoluteFill
          style={{
            transform: `scale(${Math.exp(Math.log(ARRIVE_FROM) * (1 - arrive)).toFixed(4)})`,
            transformOrigin: `${SAFE_V.cx}px ${SAFE_V.cy}px`,
            filter: arrive < 0.99 ? `blur(${((1 - arrive) * 9).toFixed(2)}px)` : undefined,
            opacity: mix(0.45, 1, arrive),
          }}
        >
          <AbsoluteFill style={{ background: 'radial-gradient(ellipse 70% 46% at 50% 40%, rgba(32,214,199,0.10), rgba(32,214,199,0) 70%)' }} />
          {blurring ? (
            <CameraMotionBlur shutterAngle={220} samples={12}>
              <DiveScene />
            </CameraMotionBlur>
          ) : (
            <DiveScene />
          )}
          {neighbours > 0.002 && <AbsoluteFill style={{ background: `rgba(5,5,5,${neighbours.toFixed(3)})` }} />}
          {topShade > 0.002 && <AbsoluteFill style={{ opacity: topShade, background: 'linear-gradient(180deg, rgba(5,5,5,0.97) 0px, rgba(5,5,5,0.9) 120px, rgba(5,5,5,0) 250px)' }} />}
        </AbsoluteFill>
      )}

      {/* the row, then the window it becomes */}
      {frame >= HOVER && (
        <div
          style={{
            position: 'absolute',
            left: win.x,
            top: win.y,
            width: win.w,
            height: win.h,
            borderRadius: win.r,
            overflow: 'hidden',
            background: AZ.bg,
            boxShadow: t < 1 ? `${softShadow(elev, { color: '#000000', strength: 2.4 })}, 0 0 0 1px rgba(138,243,232,${(0.3 * (1 - t)).toFixed(3)})` : 'none',
          }}
        >
          {t > 0 && (
            <div style={{ position: 'absolute', width: 1080, height: 1920, left: '50%', top: '50%', transform: `translate(-50%, -50%) scale(${innerScale.toFixed(4)})`, overflow: 'hidden' }}>
              <LanguageWorld spread={spread} frame={frame} reveal={interpolate(t, [0.3, 0.62], [0, 1], clamp)} />
            </div>
          )}
          {t < 0.3 && (
            <div style={{ position: 'absolute', inset: 0, opacity: Math.max(0, 1 - t * 3.6), background: AZ.lightBg }}>
              <div style={{ position: 'absolute', left: 0, top: 0, width: ROW.w, height: ROW.h, transform: `scale(${(win.w / ROW.w).toFixed(4)})`, transformOrigin: '0 0', overflow: 'hidden' }}>
                <PageSlice />
              </div>
            </div>
          )}
        </div>
      )}
      <Finish tone={t > 0.5 ? 'dark' : 'light'} />
    </AbsoluteFill>
  );
};
