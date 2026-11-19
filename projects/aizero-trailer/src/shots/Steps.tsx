// Shot 9. Card: speed-ramp-freeze · freeze-annotate
// (demos/rhythm/speed-ramp-freeze/FreezeAnnotateReal.tsx).
// A rail of the site's five real step tabs rests, flows, and stops dead on 04 VERIFY
// like a paused video. The tab is picked up, its real panel opens under it, a marker
// loops the three things the step tells you to check and ticks each one. Then it
// un-pauses, moves one tab on and settles on 05 POST.
//
// Kept from the demo: the frame remap (flow at slope 1, an instant cut to slope 0 with
// no ease-out, a smootherstep thaw that covers one tab in 22 frames), blur tied to the
// remapped speed (SpeedBlur above 8 px a frame, none while frozen), the pause signal
// on the freeze frame (white shutter flash for 3 frames, corner brackets in 8 frames,
// PAUSED), the target picked up 4% with the others dimmed and drained of colour, the
// one-stroke super-ellipse marker loop (1.08 turns, not closed, feTurbulence wobble),
// and the ink fading as the rail moves on.
// Changed for this film: the rail is five real tabs and starts from rest; the panel
// opens at the freeze and the loop goes round a phrase inside it, with three ticks;
// the brackets ease in instead of springing (nothing bounces in this film); the demo's
// timecode, arrow, written note and comment pin are left out.
import React, { useId } from 'react';
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from 'remotion';
import { AZ, FONT, SAFE_V, useSiteFonts } from '../brand';
import { EASE, SpeedBlur, ramp, velocity } from '../lib/Polish';
import { DarkStage, Finish } from '../lib/Stage';
import layout from '../layout.json';
import { BEAT, FREEZE_AT, SHOTS, THAW_AT } from '../timeline';

export const STEPS_DURATION = SHOTS.steps.duration; // 315

// ---------- text the film adds (BRIEF.md section 6, shot 9) ----------
const REST_LINE = '5 steps, product to post.';
const PAUSE_WORD = 'PAUSED';
const FREEZE_LINE = ['YOU ', 'REVIEW', ' EACH STAGE.']; // the middle word takes the accent

// ---------- timing, in frames of this shot (locked to the music) ----------
const FREEZE = FREEZE_AT - SHOTS.steps.from; // 150, beat 97: the rail stops dead
const THAW = THAW_AT - SHOTS.steps.from; // 255, beat 104: un-pause
const FLOW = FREEZE - 3 * BEAT; // 105, beat 94: the rail starts to flow
const FLOW_EASE = 10; // frames of ease-in; after that the flow runs at constant speed
const THAW_FRAMES = 22; // one tab's travel after the un-pause
const LAND = THAW + THAW_FRAMES; // 277
const POST_ON = THAW + BEAT; // 270, beat 105: 05 takes the selected look and its panel opens
const POST_OPEN = 14; // ... complete by 284

const REST_LINE_OUT = 8; // the rest caption fades as the flow starts
const HOP = 4; // frames for the selected look to pass from one tab to the next
const FLASH_FRAMES = 3; // 150–152
const FLASH_PEAK = 0.7;
const BRACKETS_IN = 8;
const PICK_FRAMES = 10; // 150–160: the tab is picked up, the others dim
const DROP_FRAMES = 8; // 255–263: and put back
const PANEL_OPEN = 9; // counted from the freeze frame: first seen on 151, complete on 159
const LOOP_AT = FREEZE + 13; // 163
const LOOP_FRAMES = 12; // one loop, done by 175
const TICKS_AT = [FREEZE + 27, FREEZE + 33, FREEZE + 39]; // 177, 183, 189: each is complete one frame later
const NOTE_AT = FREEZE + 20; // 170
const NOTE_FRAMES = 14; // the freeze caption is in by 184
const INK_OUT = 7; // 255–262: marker, ticks, brackets, chip, caption and panel leave

// ---------- layout, 9:16 (a 16:9 pass can branch on these) ----------
const W = 1080;
const CX = SAFE_V.cx; // the centred tab, the panel and both captions sit on x 540

// the rail
const TAB_W = 322; // a tab is 124 css px wide: 2.6x, so its name (15 css px) is set at 39 px
const TAB_PITCH = 348; // the tab plus the site's 10 css px gap, at the same 2.6x
const RAIL_Y = 290;
// A tab capture is the tab's whole-css-pixel rectangle: 744 x 738 device px. The tab's own
// box is 744 x 726 and starts 6 px down; above and below it is a strip of the page.
const TAB_PNG = { w: 744, h: 738, boxTop: 6, boxH: 726 };
const TAB_H = (TAB_W * TAB_PNG.boxH) / TAB_PNG.w; // 314.2
const TAB_RADIUS = 8; // the site's 3 css px
const BAND_PAD = 80; // room above and below the rail for the picked-up tab and its glow
const EDGE_FADE: [number, number] = [6, 30]; // the rail fades out over x 30 → 6 at each side, so no sliver of a fourth tab shows

// the picked-up tab
const PICK_SCALE = 0.04;
const PICK_RISE = 8;
const DIM = 0.55; // how much light the other tabs lose
const BLUR_FROM = 8; // px a frame; slower than this the rail is drawn sharp

// the step panel
const PANEL_W = 896; // 390 css px at 2.3x: the sentence (17 css px) is set at 39 px
const PANEL_K = PANEL_W / layout.v.panels.verify.w;
const PANEL_X = CX - PANEL_W / 2; // 92
const PANEL_Y = 626;
const PANEL_PNG = { w: 2340, h: 2694 }; // both panel captures; the panel's box starts at their top-left
const PANEL_IMG_H = (PANEL_W * PANEL_PNG.h) / PANEL_PNG.w;
const PANEL_RADIUS = 7; // the site's 3 css px
// crops, in css px from the panel's top; `fade` is how many frame px of the lower edge melt into the stage
const VERIFY_CROP = { h: 258, fade: 26 }; // down to the end of the sentence's third line
const POST_CROP = { h: 115, fade: 44 }; // the small line and the headline, stopping above the rule
// "Step 04 of 05 · Verify" is 13 css px, under 32 px on screen, so it is dimmed to texture
const SMALL_LINE = { x: 18, y: 24, w: 200, h: 26, dim: 0.5 }; // css px inside the panel

// the marker: one loop round "product, claims and audio", then a tick over each word
const WORDS = layout.v.verifyWords; // word boxes, css px from the panel's top-left
const WORD_KEYS = ['product', 'claims', 'audio'] as const;
const PHRASE = {
  x0: WORDS.product.x * PANEL_K,
  x1: (WORDS.audio.x + WORDS.audio.w) * PANEL_K,
  cy: (WORDS.product.y + WORDS.product.h / 2) * PANEL_K,
};
const LOOP = {
  cx: (PHRASE.x0 + PHRASE.x1) / 2 + 10.3, // right of the phrase's middle: the left end has to pass between "the" and "product"
  cy: PHRASE.cy - 2, // the next line of the sentence is closer than the label above
  rxLeft: (PHRASE.x1 - PHRASE.x0) / 2 + 19.75, // 258: tight on the left
  rxRight: (PHRASE.x1 - PHRASE.x0) / 2 + 49.75, // 288: looser on the right, where the line is empty
  ry: 36,
  // super-ellipse exponents (the demo uses 3 all round): blunt where the "p" hangs below the line, rounder on the free side
  n: { topLeft: 3.5, bottomLeft: 5, topRight: 3, bottomRight: 3.5 },
  tilt: -1.5, // degrees: the left end sits lower, under the "p"
  start: -0.25, // radians: the pen comes down on the right-hand end ...
  turns: -1.08, // ... and goes once round anticlockwise, plus a little
  shrink: 0.02, // the radius closes in along the stroke
  tuck: { from: 0.9, x: 0.05, y: 0.22 }, // past the full turn the stroke turns inside the loop, so its end does not meet its start
  stroke: 6,
};
const TICK = { gap: 15, rise: 34, stroke: 6 }; // the tick's foot stands `gap` above the loop
const ROUGH = { frequency: 0.022, scale: 4.5 }; // hand wobble: the demo's feTurbulence, scaled down with the loop
const INK_PAD = 40;
const INK_BOX = {
  x: LOOP.cx - LOOP.rxLeft - INK_PAD,
  y: LOOP.cy - LOOP.ry - TICK.gap - TICK.rise - INK_PAD,
  w: LOOP.rxLeft + LOOP.rxRight + 2 * INK_PAD,
  h: 2 * LOOP.ry + TICK.gap + TICK.rise + 2 * INK_PAD,
};

// the two captions
const REST_CAPTION = { y: 692, size: 64 };
const FREEZE_CAPTION = { y: 1246, size: 84, rise: 24 };

// the pause signal
const BRACKETS = { x0: 36, y0: 204, x1: 1044, y1: 1336, arm: 64, line: 4, travel: 40, color: 'rgba(247,247,245,0.9)' };
const CHIP = { x: 62, y: 222, h: 50, size: 34 };

// ---------- the rail's motion: the card's frame remap ----------
const NAMES = layout.v.tabs.map((t) => t.name); // product, plan, generate, verify, post
const TARGET = NAMES.indexOf('verify');
const FLOW_SPEED = 2 / (FREEZE - FLOW - FLOW_EASE / 2); // tabs a frame at full flow: two tabs in 45 frames, 17.4 px a frame

/** Which tab is on the centre line (1 = 02 PLAN at rest, 3 = 04 VERIFY frozen, 4 = 05 POST at the end). */
const railPos = (f: number) => {
  if (f <= FLOW) return 1;
  if (f <= FREEZE) {
    // the speed rises along a smoothstep for FLOW_EASE frames (its integral is u³ − u⁴/2), then holds
    const t = f - FLOW;
    const u = Math.min(1, t / FLOW_EASE);
    return 1 + FLOW_SPEED * (FLOW_EASE * (u * u * u - (u * u * u * u) / 2) + Math.max(0, t - FLOW_EASE));
  }
  if (f <= THAW) return TARGET; // slope 0 from full speed: no ease-out
  const t = Math.min(1, (f - THAW) / THAW_FRAMES);
  return TARGET + t * t * t * (t * (6 * t - 15) + 10); // smootherstep: eases in, brakes to a stop
};
/** Left edge of tab 01, in frame px. */
const railX = (f: number) => CX - TAB_W / 2 - railPos(f) * TAB_PITCH;

// Which tab wears the selected look. At rest 01, as on the site. In the flow it is the tab
// nearest the centre line; the last hop, to 05, is on beat 105.
const flowFrame = (tabs: number) => FLOW + FLOW_EASE / 2 + tabs / FLOW_SPEED; // when the rail has travelled this far
const HOPS = [FLOW, flowFrame(0.5) - HOP / 2, flowFrame(1.5) - HOP / 2, POST_ON]; // 105, 118, 138, 270
const selectedAt = (f: number) => HOPS.reduce((s, at) => s + ramp(f, at, HOP, EASE.linear), 0);

// ---------- the marker's geometry (panel px) ----------
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const loopPath = (() => {
  const N = 260;
  const pts: string[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const a = LOOP.start + u * Math.PI * 2 * LOOP.turns;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const e = 2 / (c < 0 ? (s < 0 ? LOOP.n.topLeft : LOOP.n.bottomLeft) : s < 0 ? LOOP.n.topRight : LOOP.n.bottomRight);
    const k = 1 - LOOP.shrink * u;
    const tuck = smooth(LOOP.tuck.from, 1, u);
    const px = Math.sign(c) * Math.pow(Math.abs(c), e) * (c < 0 ? LOOP.rxLeft : LOOP.rxRight) * k * (1 - LOOP.tuck.x * tuck);
    const py = Math.sign(s) * Math.pow(Math.abs(s), e) * LOOP.ry * k * (1 - LOOP.tuck.y * tuck);
    pts.push(`${(LOOP.cx + px).toFixed(1)} ${(LOOP.cy + py).toFixed(1)}`);
  }
  return `M ${pts.join(' L ')}`;
})();
// a tick: a short stroke down to its foot, then a long one up
const tickPath = (key: (typeof WORD_KEYS)[number]) => {
  const x = (WORDS[key].x + WORDS[key].w / 2) * PANEL_K - 3;
  const y = LOOP.cy - LOOP.ry - TICK.gap;
  return `M ${(x - 16).toFixed(1)} ${(y - 14).toFixed(1)} L ${(x - 4).toFixed(1)} ${y.toFixed(1)} L ${(x + 22).toFixed(1)} ${(y - TICK.rise).toFixed(1)}`;
};

// ---------- pieces ----------
const EDGE_MASK = `linear-gradient(to right, transparent ${EDGE_FADE[0]}px, #000 ${EDGE_FADE[1]}px, #000 ${W - EDGE_FADE[1]}px, transparent ${W - EDGE_FADE[0]}px)`;

/** The top of a real step panel, wiping open downward from under the rail. */
const Panel: React.FC<{ name: 'verify' | 'post'; crop: { h: number; fade: number }; open: number; children?: React.ReactNode }> = ({ name, crop, open, children }) => {
  const mask = `linear-gradient(to bottom, #000 calc(100% - ${crop.fade}px), transparent 100%)`;
  return (
    <div
      style={{
        position: 'absolute',
        left: PANEL_X,
        top: PANEL_Y,
        width: PANEL_W,
        height: crop.h * PANEL_K * open,
        overflow: 'hidden',
        borderRadius: `${PANEL_RADIUS}px ${PANEL_RADIUS}px 0 0`,
        maskImage: mask,
        WebkitMaskImage: mask,
      }}
    >
      <Img src={staticFile(`textures/v/panel-${name}.png`)} style={{ position: 'absolute', left: 0, top: 0, width: PANEL_W, height: PANEL_IMG_H }} />
      <div
        style={{
          position: 'absolute',
          left: SMALL_LINE.x * PANEL_K,
          top: SMALL_LINE.y * PANEL_K,
          width: SMALL_LINE.w * PANEL_K,
          height: SMALL_LINE.h * PANEL_K,
          background: `rgba(11,13,13,${SMALL_LINE.dim})`, // the panel's own flat background, so only the line dims
        }}
      />
      {children}
    </div>
  );
};

const Bracket: React.FC<{ x: number; y: number; sx: 1 | -1; sy: 1 | -1; s: number }> = ({ x, y, sx, sy, s }) => {
  const edge = `${BRACKETS.line}px solid ${BRACKETS.color}`;
  return (
    <div
      style={{
        position: 'absolute',
        boxSizing: 'border-box',
        left: sx === 1 ? x : x - BRACKETS.arm,
        top: sy === 1 ? y : y - BRACKETS.arm,
        width: BRACKETS.arm,
        height: BRACKETS.arm,
        borderLeft: sx === 1 ? edge : undefined,
        borderRight: sx === -1 ? edge : undefined,
        borderTop: sy === 1 ? edge : undefined,
        borderBottom: sy === -1 ? edge : undefined,
        transform: `translate(${(-sx * (1 - s) * BRACKETS.travel).toFixed(1)}px, ${(-sy * (1 - s) * BRACKETS.travel).toFixed(1)}px)`,
        opacity: Math.min(1, s * 1.5),
      }}
    />
  );
};

export const Steps: React.FC = () => {
  const frame = useCurrentFrame();
  useSiteFonts();
  const roughId = `rough-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  // ---- the rail ----
  const frozen = frame >= FREEZE && frame < THAW;
  const x0 = railX(frame);
  const v = frozen ? 0 : velocity(railX, frame);
  const blurV = Math.sign(v) * Math.max(0, Math.abs(v) - BLUR_FROM);
  const selected = selectedAt(frame);
  // picked up over 10 frames at the freeze, put back as the rail moves on
  const focus = ramp(frame, FREEZE, PICK_FRAMES, EASE.snappy) * (1 - ramp(frame, THAW, DROP_FRAMES, EASE.swift));

  const tabs = NAMES.map((name, i) => {
    const left = x0 + i * TAB_PITCH;
    if (left > W || left + TAB_W < 0) return null;
    const on = Math.max(0, 1 - Math.abs(i - selected));
    const picked = i === TARGET ? focus : 0;
    const dim = i === TARGET ? 0 : focus;
    const s = 1 + PICK_SCALE * picked;
    const w = TAB_W * s;
    const h = TAB_H * s;
    const img: React.CSSProperties = { position: 'absolute', left: 0, top: (-TAB_PNG.boxTop / TAB_PNG.w) * w, width: w, height: (TAB_PNG.h / TAB_PNG.w) * w };
    return (
      <div
        key={name}
        style={{
          position: 'absolute',
          left: i * TAB_PITCH - (w - TAB_W) / 2,
          top: BAND_PAD - (h - TAB_H) / 2 - PICK_RISE * picked,
          width: w,
          height: h,
          borderRadius: TAB_RADIUS * s,
          overflow: 'hidden',
          zIndex: i === TARGET ? 2 : 1,
          filter: dim > 0.01 ? `brightness(${(1 - DIM * dim).toFixed(3)}) saturate(${(1 - 0.9 * dim).toFixed(3)})` : undefined,
          boxShadow: picked > 0.01 ? `0 0 ${(64 * picked).toFixed(1)}px rgba(32,214,199,${(0.22 * picked).toFixed(3)})` : undefined,
        }}
      >
        <Img src={staticFile(`textures/v/tab-${name}.png`)} style={img} />
        {on > 0.001 && <Img src={staticFile(`textures/v/tab-${name}-on.png`)} style={{ ...img, opacity: on }} />}
      </div>
    );
  });

  // ---- the pause signal ----
  const flash = frame >= FREEZE && frame < FREEZE + FLASH_FRAMES ? FLASH_PEAK * (1 - ramp(frame, FREEZE, 4, EASE.out)) : 0;
  const fade = 1 - ramp(frame, THAW, INK_OUT, EASE.out); // everything the pause put on screen leaves with this
  const bracket = frame >= FREEZE ? ramp(frame, FREEZE, BRACKETS_IN, EASE.snappy) * fade : 0;
  const paused = frame >= FREEZE && fade > 0.001;

  // ---- the panels ----
  const verifyOpen = frame > FREEZE ? ramp(frame, FREEZE, PANEL_OPEN, EASE.snappy) * (1 - ramp(frame, THAW, INK_OUT, EASE.swift)) : 0;
  const postOpen = ramp(frame, POST_ON, POST_OPEN, EASE.snappy);

  // ---- the marker ----
  const draw = ramp(frame, LOOP_AT, LOOP_FRAMES, EASE.swift);
  const showInk = frame >= LOOP_AT && fade > 0.001;

  // ---- captions ----
  const restLine = 1 - ramp(frame, FLOW, REST_LINE_OUT, EASE.out);
  const note = ramp(frame, NOTE_AT, NOTE_FRAMES, EASE.out);

  return (
    <AbsoluteFill style={{ background: AZ.bg, overflow: 'hidden' }}>
      <DarkStage haze={{ x: CX, y: 600, w: 1700, h: 1300, o: 0.7 }} />

      {/* rest: the caption under the rail */}
      {restLine > 0.001 && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: REST_CAPTION.y,
            textAlign: 'center',
            opacity: restLine,
            fontFamily: FONT.sans,
            fontWeight: 600,
            fontSize: REST_CAPTION.size,
            lineHeight: 1.2,
            letterSpacing: '-0.01em',
            color: AZ.text,
            whiteSpace: 'nowrap',
          }}
        >
          {REST_LINE}
        </div>
      )}

      {/* the rail: five real tabs; blurred along its travel only while it is fast */}
      <div style={{ position: 'absolute', left: 0, top: RAIL_Y - BAND_PAD, width: W, height: TAB_H + 2 * BAND_PAD, maskImage: EDGE_MASK, WebkitMaskImage: EDGE_MASK }}>
        <SpeedBlur vx={blurV} amount={0.3} max={26}>
          <div style={{ position: 'absolute', left: 0, top: 0, transform: `translateX(${x0.toFixed(2)}px)` }}>{tabs}</div>
        </SpeedBlur>
      </div>

      {/* frozen: the real Verify panel opens under the rail, and the marker goes round the phrase */}
      {verifyOpen > 0 && (
        <Panel name="verify" crop={VERIFY_CROP} open={verifyOpen}>
          {showInk && (
            <svg
              width={INK_BOX.w}
              height={INK_BOX.h}
              viewBox={`${INK_BOX.x} ${INK_BOX.y} ${INK_BOX.w} ${INK_BOX.h}`}
              style={{ position: 'absolute', left: INK_BOX.x, top: INK_BOX.y, opacity: fade, mixBlendMode: 'screen' }}
            >
              <defs>
                <filter id={roughId} filterUnits="userSpaceOnUse" x={INK_BOX.x} y={INK_BOX.y} width={INK_BOX.w} height={INK_BOX.h} colorInterpolationFilters="sRGB">
                  <feTurbulence type="fractalNoise" baseFrequency={ROUGH.frequency} numOctaves="2" seed="11" result="n" />
                  <feDisplacementMap in="SourceGraphic" in2="n" scale={ROUGH.scale} xChannelSelector="R" yChannelSelector="G" />
                </filter>
              </defs>
              <g filter={`url(#${roughId})`} fill="none" stroke={AZ.accent} strokeLinecap="round" strokeLinejoin="round" transform={`rotate(${LOOP.tilt} ${LOOP.cx} ${LOOP.cy})`}>
                <path d={loopPath} strokeWidth={LOOP.stroke} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - draw} />
                {WORD_KEYS.map((key, i) =>
                  frame >= TICKS_AT[i] ? (
                    <path key={key} d={tickPath(key)} strokeWidth={TICK.stroke} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - ramp(frame, TICKS_AT[i] - 1, 2, EASE.linear)} />
                  ) : null,
                )}
              </g>
            </svg>
          )}
        </Panel>
      )}

      {/* after the un-pause: the top of the real Post panel */}
      {postOpen > 0 && <Panel name="post" crop={POST_CROP} open={postOpen} />}

      {/* frozen: the caption */}
      {frame >= NOTE_AT && fade > 0.001 && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: FREEZE_CAPTION.y,
            textAlign: 'center',
            opacity: note * fade,
            transform: `translateY(${((1 - note) * FREEZE_CAPTION.rise).toFixed(2)}px)`,
            fontFamily: FONT.display,
            fontSize: FREEZE_CAPTION.size,
            lineHeight: 1,
            letterSpacing: '0.012em',
            color: AZ.text,
            whiteSpace: 'pre',
          }}
        >
          {FREEZE_LINE[0]}
          <span style={{ color: AZ.accent }}>{FREEZE_LINE[1]}</span>
          {FREEZE_LINE[2]}
        </div>
      )}

      {/* frozen: corner brackets and the PAUSED chip */}
      {bracket > 0.001 && (
        <AbsoluteFill>
          <Bracket x={BRACKETS.x0} y={BRACKETS.y0} sx={1} sy={1} s={bracket} />
          <Bracket x={BRACKETS.x1} y={BRACKETS.y0} sx={-1} sy={1} s={bracket} />
          <Bracket x={BRACKETS.x0} y={BRACKETS.y1} sx={1} sy={-1} s={bracket} />
          <Bracket x={BRACKETS.x1} y={BRACKETS.y1} sx={-1} sy={-1} s={bracket} />
        </AbsoluteFill>
      )}
      {paused && (
        <div
          style={{
            position: 'absolute',
            left: CHIP.x,
            top: CHIP.y,
            height: CHIP.h,
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            padding: '0 15px 0 18px',
            borderRadius: 8,
            background: AZ.accent,
            color: AZ.bg,
            opacity: fade,
            fontFamily: FONT.sans,
            fontWeight: 700,
            fontSize: CHIP.size,
            lineHeight: 1,
            letterSpacing: '0.14em',
          }}
        >
          <span style={{ display: 'flex', gap: 6 }}>
            <span style={{ width: 7, height: 24, background: AZ.bg, borderRadius: 1 }} />
            <span style={{ width: 7, height: 24, background: AZ.bg, borderRadius: 1 }} />
          </span>
          {PAUSE_WORD}
        </div>
      )}

      {/* the shutter: the film's second and last whole-frame impact */}
      {flash > 0.001 && <AbsoluteFill style={{ background: '#ffffff', opacity: flash }} />}
      <Finish />
    </AbsoluteFill>
  );
};
