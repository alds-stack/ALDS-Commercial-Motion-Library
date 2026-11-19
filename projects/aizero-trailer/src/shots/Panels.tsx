// Shot 8. Card: quad-split-parallel-scenes
// (demos/rhythm/quad-split-parallel-scenes/QuadSplitParallelScenes.tsx).
// A hard cut to a 2 x 2 board. Four small scenes run at once, one thing the kit gives
// you in each, and no two of them move on the same frame. After 62 frames the four
// rest as one poster and nothing moves again.
//
// Kept from the demo: the hard cut with no entrance, 8 px seams and 20 px corners,
// panels that alternate in brightness, the one-frame-one-panel stagger, the four
// behaviours (typing with a caret, lines that step in and then a whip zoom of 1.85
// over 10 frames with a sine blur that peaks at 5 px, three words dropped 8 frames
// each from 70 px up at 1.12, a 10-frame slide of 60 px), and the rest on a poster.
// Changed: the scenes are type only (the film has no screen to show), the click chain
// is four words sliding in, drops land without the demo's overshoot (this film has no
// bounce), and the poster is truly still: no slow push, no blinking caret after 62.
//
// Stagger table (local frames; a number is the frame a move starts from, its first
// visible change is one frame later). Beats of the music fall on 0, 15, 30, 45, 60.
//
//   f      top-left          top-right             bottom-left        bottom-right
//   0      hard cut: the board, four backgrounds, the caret
//   2-17   types, 1 char/f
//   4                                                                 PROMPTS   4-14
//   8                        -SECOND      8-13
//   13                                             SHORT     13-21
//   17                                                                FOR      17-27
//   21     frame 1   21-29
//   24                       VERTICAL CLIPS 24-29
//   28                                             TAGLISH   28-36
//   31                                                                GOOGLE   31-41
//   35                       the 8, punch 35-45
//   40     frame 2   40-48
//   48                                                                FLOW     48-58
//   52                                             VOICEOVERS 52-60
//   56     frame 3   56-62
//   62     the poster; still to the end
//
// Neighbouring starts are 3 to 5 frames apart and never in the same panel twice
// running. The three drops and the punch are the heavy hits: SHORT and TAGLISH are
// in place on beats 77 and 78 (frames 15 and 30), the punch lands on beat 79
// (frame 45), VOICEOVERS settles on beat 80 (frame 60). The caret blinks 8 on, 8 off
// from frame 17 and stays on from 49.
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { AZ, FONT, SAFE_V, gridBg, useSiteFonts } from '../brand';
import { EASE, mix, ramp } from '../lib/Polish';
import { DarkStage, Finish } from '../lib/Stage';
import { SHOTS } from '../timeline';

export const PANELS_DURATION = SHOTS.panels.duration;

// ---------- layout (9:16) ----------
const BOARD = { x: 0, y: SAFE_V.top, w: 1080, h: SAFE_V.bottom - SAFE_V.top }; // x 0-1080, y 200-1340
const GAP = 8; // seam width; the outer margin is the same, as in the demo
const RADIUS = 20;
const PW = (BOARD.w - 3 * GAP) / 2; // 528
const PH = (BOARD.h - 3 * GAP) / 2; // 558
const COL = [BOARD.x + GAP, BOARD.x + 2 * GAP + PW]; // 8 and 544: the vertical seam is x 536-544, centred on 540
const ROW = [BOARD.y + GAP, BOARD.y + 2 * GAP + PH]; // 208 and 774
const PAD = 48; // inner margin: the left panels' words start at frame x 56
const SAFE_RIGHT = 1000; // words in the right panels stay left of this
const WIDE_L = PW - 2 * PAD; // 432
const WIDE_R = SAFE_RIGHT - COL[1] - PAD; // 408
const DEEP = AZ.ink; // the site's green-black ink, here as a panel colour

// ---------- type ----------
// Bebas Neue, read from the font file, in 1/1000 em: [left side bearing, ink width].
// Caps are 700 tall. With line-height 1 the baseline sits 0.8 em under the top of the box.
const INK: Record<string, [number, number]> = {
  STARTING: [22, 2814],
  IMAGES: [41, 2194],
  '8': [28, 344],
  '-SECOND': [25, 2565],
  VERTICAL: [12, 2806],
  CLIPS: [34, 1625],
  SHORT: [22, 1923],
  TAGLISH: [12, 2383],
  VOICEOVERS: [12, 3602],
  PROMPTS: [41, 2788],
  'FOR GOOGLE': [41, 3533],
  FLOW: [41, 1585],
};
const TRACK = 12; // the site's display tracking, 0.012 em
const CAP = 0.7;
const inkWidth = (w: string, size: number) => ((INK[w][1] + (w.length - 1) * TRACK) * size) / 1000;
/** The size at which a word's ink is exactly `width` wide. */
const fit = (w: string, width: number) => (width * 1000) / (INK[w][1] + (w.length - 1) * TRACK);

/** One line of Bebas Neue, placed by the left edge of its ink and by its baseline. */
const Line: React.FC<{ of: string; x: number; base: number; size: number; color: string; style?: React.CSSProperties; children?: React.ReactNode }> = ({ of, x, base, size, color, style, children }) => (
  <div
    style={{
      position: 'absolute',
      left: x - (INK[of][0] * size) / 1000,
      top: base - 0.8 * size,
      fontFamily: FONT.display,
      fontSize: size,
      lineHeight: 1,
      letterSpacing: `${TRACK / 1000}em`,
      whiteSpace: 'nowrap',
      color,
      textRendering: 'geometricPrecision',
      ...style,
    }}
  >
    {children ?? of}
  </div>
);

const blink = (f: number, period: number) => (Math.floor(f / (period / 2)) % 2 === 0 ? 1 : 0);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

// ---------- top-left: STARTING IMAGES types on ----------
const TYPE_LINES = ['STARTING', 'IMAGES'];
const TYPE_KEYS = TYPE_LINES.join(' ').length; // 15 keystrokes; the space is the line break
const TYPE_START = 2;
const TYPE_END = TYPE_START + TYPE_KEYS; // 17: one character a frame
const CARET_PERIOD = 16;
const CARET_REST = TYPE_END + 2 * CARET_PERIOD; // 49: on for good
const TL_SIZE = 148;
const TL_BASE = [376, 506];
const FRAME_AT = [21, 40, 56]; // the three empty 9:16 frames
const FRAME_IN = [8, 8, 6];
const FRAME_BOX = { w: 99, h: 176, gap: 20, top: PAD, stroke: 4, r: 14 };

const SceneTL: React.FC<{ f: number }> = ({ f }) => {
  const keys = Math.min(TYPE_KEYS, Math.max(0, f - TYPE_START));
  const shown = [Math.min(keys, TYPE_LINES[0].length), Math.max(0, keys - TYPE_LINES[0].length - 1)];
  const caretLine = keys > TYPE_LINES[0].length ? 1 : 0;
  const caret = f < TYPE_END || f >= CARET_REST ? 1 : blink(f - TYPE_END, CARET_PERIOD);
  return (
    <div style={{ position: 'absolute', inset: 0, ...gridBg(AZ.lightBg, AZ.lightGrid, 28 - COL[0], -ROW[0]) }}>
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 80% 70% at 28% 18%, rgba(255,255,255,0.9), rgba(255,255,255,0) 70%)' }} />
      {FRAME_AT.map((at, i) => {
        const k = ramp(f, at, FRAME_IN[i], EASE.snappy);
        if (k <= 0) return null;
        return (
          <div
            key={at}
            style={{
              position: 'absolute',
              left: PAD + i * (FRAME_BOX.w + FRAME_BOX.gap),
              top: FRAME_BOX.top,
              width: FRAME_BOX.w,
              height: FRAME_BOX.h,
              boxSizing: 'border-box',
              border: `${FRAME_BOX.stroke}px solid ${AZ.ink}`,
              borderRadius: FRAME_BOX.r,
              opacity: Math.min(1, k * 2),
              transform: `translateY(${((1 - k) * 22).toFixed(2)}px) scale(${mix(0.9, 1, k).toFixed(4)})`,
              transformOrigin: '50% 100%',
            }}
          />
        );
      })}
      {TYPE_LINES.map((word, i) => (
        <Line key={word} of={word} x={PAD} base={TL_BASE[i]} size={TL_SIZE} color={AZ.ink}>
          {word.slice(0, shown[i])}
          {caretLine === i && (
            <span style={{ display: 'inline-block', width: '0.075em', height: `${CAP}em`, marginLeft: '0.03em', background: AZ.lightAccent, opacity: caret }} />
          )}
        </Line>
      ))}
    </div>
  );
};

// ---------- top-right: 8-SECOND VERTICAL CLIPS, the panel punches in on the 8 ----------
const EIGHT = 360;
const EIGHT_ADVANCE = 400; // the 8's advance width, 1/1000 em
const EIGHT_BASE = PAD + CAP * EIGHT; // 300: the 8 hangs from the top margin
const SECOND_SIZE = 100;
const SECOND_X = PAD + ((EIGHT_ADVANCE + TRACK - INK['8'][0]) * EIGHT + INK['-SECOND'][0] * SECOND_SIZE) / 1000; // set straight after the 8, as one word
const TR_SIZE = 120;
const TR_BASE = [406, 506];
const LINE_AT = [8, 24]; // -SECOND, then VERTICAL CLIPS
const LINE_IN = 5;
const PUNCH = { at: 35, frames: 10, zoom: 1.85, blur: 5 };
const PIVOT = { x: PAD + inkWidth('8', EIGHT) / 2, y: EIGHT_BASE - (CAP * EIGHT) / 2 }; // the middle of the 8

const SceneTR: React.FC<{ f: number }> = ({ f }) => {
  const zip = ramp(f, PUNCH.at, PUNCH.frames, EASE.smooth);
  const scale = mix(1, PUNCH.zoom, zip) / PUNCH.zoom; // the poster is the zoomed-in end, drawn at 1
  const blur = PUNCH.blur * PUNCH.zoom * Math.sin(Math.PI * zip); // on screen: 5 px x the demo's zoom
  const line = (at: number) => ramp(f, at, LINE_IN, EASE.out);
  const step = (k: number): React.CSSProperties => ({ opacity: k, transform: `translateX(${((1 - k) * -30).toFixed(2)}px)` });
  const eight = ramp(f, PUNCH.at, LINE_IN, EASE.out);
  return (
    <div style={{ position: 'absolute', inset: 0, background: AZ.bg }}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `scale(${scale.toFixed(5)})`,
          transformOrigin: `${PIVOT.x}px ${PIVOT.y}px`,
          filter: blur > 0.2 ? `blur(${blur.toFixed(2)}px)` : undefined,
        }}
      >
        {/* the grid belongs to the panel's world, so it zooms too; at rest it lines up with the stage's grid */}
        <div style={{ position: 'absolute', left: -192, top: -192, width: 1088, height: 1152, ...gridBg(AZ.bg, AZ.darkGrid, 28 - COL[1], -ROW[0]) }} />
        <div
          style={{
            position: 'absolute',
            left: PIVOT.x - 420,
            top: PIVOT.y - 380,
            width: 840,
            height: 760,
            background: 'radial-gradient(ellipse, rgba(32,214,199,0.24), rgba(32,214,199,0.07) 46%, rgba(32,214,199,0) 70%)',
          }}
        />
        <Line of="8" x={PAD} base={EIGHT_BASE} size={EIGHT} color={AZ.accent} style={{ opacity: eight }} />
        <Line of="-SECOND" x={SECOND_X} base={EIGHT_BASE} size={SECOND_SIZE} color={AZ.text} style={step(line(LINE_AT[0]))} />
        <Line of="VERTICAL" x={PAD} base={TR_BASE[0]} size={TR_SIZE} color={AZ.text} style={step(line(LINE_AT[1]))} />
        <Line of="CLIPS" x={PAD} base={TR_BASE[1]} size={TR_SIZE} color={AZ.text} style={step(line(LINE_AT[1]))} />
      </div>
    </div>
  );
};

// ---------- bottom-left: SHORT / TAGLISH / VOICEOVERS drop in ----------
const DROPS: [string, number][] = [
  ['SHORT', 13],
  ['TAGLISH', 28],
  ['VOICEOVERS', 52],
];
const DROP = { frames: 8, from: -70, scale: 1.12 };
const STACK_GAP = 18;

/** Baselines of a stack of fitted lines, centred in the panel's height. */
const stack = (sizes: number[], gap: number) => {
  const total = sizes.reduce((a, s) => a + CAP * s, 0) + gap * (sizes.length - 1);
  let y = (PH - total) / 2;
  return sizes.map((s) => {
    y += CAP * s;
    const base = y;
    y += gap;
    return base;
  });
};
const BL_SIZE = DROPS.map(([w]) => fit(w, WIDE_L));
const BL_BASE = stack(BL_SIZE, STACK_GAP);

const SceneBL: React.FC<{ f: number }> = ({ f }) => (
  <div style={{ position: 'absolute', inset: 0, background: DEEP }}>
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 90% 80% at 22% 12%, rgba(32,214,199,0.16), rgba(32,214,199,0) 70%)' }} />
    {DROPS.map(([word, at], i) => {
      const s = clamp01((f - at) / DROP.frames);
      if (s <= 0) return null;
      const k = EASE.snappy(s);
      return (
        <Line
          key={word}
          of={word}
          x={PAD}
          base={BL_BASE[i]}
          size={BL_SIZE[i]}
          color={i === DROPS.length - 1 ? AZ.accent : AZ.text}
          style={{
            opacity: Math.min(1, s * 3),
            transform: `translateY(${((1 - k) * DROP.from).toFixed(2)}px) scale(${mix(DROP.scale, 1, k).toFixed(4)})`,
            transformOrigin: '0% 80%',
          }}
        />
      );
    })}
  </div>
);

// ---------- bottom-right: PROMPTS FOR GOOGLE FLOW slides in a word at a time ----------
const SLIDE_AT = { PROMPTS: 4, FOR: 17, GOOGLE: 31, FLOW: 48 };
const SLIDE = { frames: 10, from: -60 };
const BR_LINES = ['PROMPTS', 'FOR GOOGLE', 'FLOW'];
const BR_SIZE = BR_LINES.map((w) => fit(w, WIDE_R));
const BR_BASE = stack(BR_SIZE, STACK_GAP);

const SceneBR: React.FC<{ f: number }> = ({ f }) => {
  const slide = (at: number): React.CSSProperties => {
    const k = ramp(f, at, SLIDE.frames, EASE.snappy);
    return { display: 'inline-block', opacity: k, transform: `translateX(${((1 - k) * SLIDE.from).toFixed(2)}px)` };
  };
  return (
    <div style={{ position: 'absolute', inset: 0, background: AZ.accent }}>
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 90% 80% at 24% 14%, rgba(138,243,232,0.6), rgba(138,243,232,0) 70%)' }} />
      <Line of="PROMPTS" x={PAD} base={BR_BASE[0]} size={BR_SIZE[0]} color={AZ.ink}>
        <span style={slide(SLIDE_AT.PROMPTS)}>PROMPTS</span>
      </Line>
      <Line of="FOR GOOGLE" x={PAD} base={BR_BASE[1]} size={BR_SIZE[1]} color={AZ.ink}>
        <span style={slide(SLIDE_AT.FOR)}>FOR</span> <span style={slide(SLIDE_AT.GOOGLE)}>GOOGLE</span>
      </Line>
      <Line of="FLOW" x={PAD} base={BR_BASE[2]} size={BR_SIZE[2]} color={AZ.ink}>
        <span style={slide(SLIDE_AT.FLOW)}>FLOW</span>
      </Line>
    </div>
  );
};

// ---------- the board ----------
const PANELS: { col: number; row: number; Scene: React.FC<{ f: number }>; rim?: string }[] = [
  { col: 0, row: 0, Scene: SceneTL },
  { col: 1, row: 0, Scene: SceneTR, rim: 'rgba(138,243,232,0.16)' },
  { col: 0, row: 1, Scene: SceneBL, rim: 'rgba(138,243,232,0.12)' },
  { col: 1, row: 1, Scene: SceneBR },
];

export const Panels: React.FC = () => {
  const f = useCurrentFrame();
  useSiteFonts();
  return (
    <AbsoluteFill style={{ background: AZ.bg }}>
      <DarkStage haze={{ x: SAFE_V.cx, y: SAFE_V.cy, w: 1700, h: 1700, o: 0.7 }} />
      {PANELS.map(({ col, row, Scene, rim }) => (
        <div key={`${col}${row}`} style={{ position: 'absolute', left: COL[col], top: ROW[row], width: PW, height: PH, borderRadius: RADIUS, overflow: 'hidden' }}>
          <Scene f={f} />
          {rim && <div style={{ position: 'absolute', inset: 0, borderRadius: RADIUS, boxShadow: `inset 0 0 0 1px ${rim}` }} />}
        </div>
      ))}
      <Finish />
    </AbsoluteFill>
  );
};
