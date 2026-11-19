// Shot 8. Card: quad-split-parallel-scenes
// (demos/rhythm/quad-split-parallel-scenes/QuadSplitParallelScenes.tsx).
// A hard cut to a 2 x 2 board. Four small scenes run at once, one thing the kit gives
// you in each, and no two of them start on the same frame. After 62 frames the four
// rest as one poster and nothing moves again.
//
// Kept from the demo: the hard cut with no entrance, 8 px seams and 20 px corners,
// neighbouring panels far apart in brightness, the stagger, and the four behaviours
// with their numbers: typing with a caret; lines that step in over 5 frames and then a
// whip zoom of 1.85 over 10 frames with a sine blur that peaks at 5 px; words dropped
// over 8 frames from 70 px up at 1.12; a 10-frame slide of 60 px. Then the poster.
// Changed: the scenes are type only (the film has no screen to show); the click chain
// is four words sliding in; the drops land without the demo's overshoot (this film has
// no bounce); nothing fades at the punch, because every word is part of the line; and
// the poster is truly still: no slow push, and the caret stops blinking.
//
// Stagger table, local frames. A number is the frame a move starts from; the first
// frame that looks different is one later. The music's beats fall on 0, 15, 30, 45, 60.
//
//   f      top-left          top-right              bottom-left         bottom-right
//   0      hard cut: the board, four backgrounds, the caret
//   1-16   types, 1 char/f
//   4                                                                   FOR      4-14
//   8                        -SECOND        8-13
//   13                                              SHORT      13-21
//   17                       PROMPTS FOR    17-22
//   21     slot 1    21-29
//   24                       VERTICAL CLIPS 24-29
//   28                                              TAGLISH    28-36
//   31                                                                  GOOGLE   31-41
//   35                       the 8 + punch  35-45
//   40     slot 2    40-48
//   48                                                                  FLOW     48-58
//   52                                              VOICEOVERS 52-60
//   56     slot 3    56-62
//   62     the poster; still from here on
//
// The site: the kit "prepares starting images, short English-first Taglish voiceovers and
// prompts for 8-second vertical clips in Google Flow". It makes the prompts; the clips are
// made in Flow. FOR GOOGLE FLOW is true read down the right column and across the bottom row:
// everything the kit prepares is for Flow.
//
// Starts are 3 to 5 frames apart (8 across the punch) and never twice running in one
// panel. The heavy hits sit on the beats: SHORT is in place on 15, TAGLISH on 30, the
// punch lands on 45, VOICEOVERS settles on 60. The caret is off for frames 20-26 and
// 34-40, between other panels' starts, and on for good from 41.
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
const PAD = 52; // inner margin: the left panels' words start at frame x 60
const SAFE_RIGHT = 996; // words in the right panels end here, left of x 1000
const WIDE_L = PW - 2 * PAD; // 424: text width in the left panels
const WIDE_R = SAFE_RIGHT - COL[1] - PAD; // 400: text width in the right panels
const STAGE_GRID_X = 28; // the stage's grid offset; panel grids line up with it

// panel colours, all site tokens; the two dark ones sit on a diagonal
const LIGHT = AZ.lightBg;
const DARK = AZ.bg;
const DEEP = AZ.ink; // the site's green-black
const TEAL = AZ.accent;

// ---------- type ----------
// Bebas Neue, measured from the font, in 1/1000 em: [left side bearing, ink width].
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
  // measured in the browser and brought onto this table's scale (the browser reads about 10 units wider each side)
  'PROMPTS FOR': [41, 4095],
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

/** Baselines of a stack of lines, centred in the panel's height. */
const stack = (sizes: number[], gap: number) => {
  const total = sizes.reduce((sum, s) => sum + CAP * s, 0) + gap * (sizes.length - 1);
  let y = (PH - total) / 2;
  return sizes.map((s) => {
    y += CAP * s;
    const base = y;
    y += gap;
    return base;
  });
};
const STACK_GAP = 26;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

// ---------- rows shared by the two top panels ----------
// A headline row that ends on HEAD_BASE (IMAGES, 8-SECOND) and a second row that ends
// on FOOT_BASE (the slots, CLIPS). The 8 takes all the height the two lines leave.
const TOP = PAD;
const FOOT_BASE = PH - PAD; // 506
const TR_SIZE = fit('VERTICAL', WIDE_R); // 138
const TR_GAP = [20, 16]; // under the 8, between the two lines
const TR_BASE = [FOOT_BASE - CAP * TR_SIZE - TR_GAP[1], FOOT_BASE];
const PF = { size: 72, gap: 18 }; // "PROMPTS FOR", a lead-in line above the 8
const PF_BASE = TOP + CAP * PF.size; // 102
const EIGHT_TOP = PF_BASE + PF.gap;
const EIGHT = (TR_BASE[0] - CAP * TR_SIZE - TR_GAP[0] - EIGHT_TOP) / CAP; // 223
const HEAD_BASE = EIGHT_TOP + CAP * EIGHT; // 276, the row IMAGES shares

// ---------- top-left: STARTING IMAGES types on ----------
const TYPE_LINES = ['STARTING', 'IMAGES'];
const TYPE_KEYS = TYPE_LINES.join(' ').length; // 15 keystrokes; the space is the line break
const TYPE_START = 1;
const TYPE_END = TYPE_START + TYPE_KEYS; // 16: one character a frame
const CARET_HALF = 8; // the caret goes dark for 8 frames, lit for 8, dark for 8, then stays lit (the demo's 16-frame blink)
const CARET_OFF = TYPE_END + 6; // 22
const CARET_REST = CARET_OFF + 3 * CARET_HALF; // 46
const TL_SIZE = fit('STARTING', WIDE_L); // 146
const TL_BASE = [TOP + CAP * TL_SIZE, HEAD_BASE];
const SLOT_AT = [20, 42, 56]; // three empty 9:16 slots
const SLOT_FILLED = 0; // the first one is solid: the starting image (-1 for three outlines)
const SLOT_IN = [8, 8, 6];
const SLOT_H = 176;
const SLOT_W = (SLOT_H * 9) / 16;
const SLOT_GAP = (inkWidth('IMAGES', TL_SIZE) - 3 * SLOT_W) / 2; // the row is as wide as IMAGES

const SceneTL: React.FC<{ f: number }> = ({ f }) => {
  const keys = Math.min(TYPE_KEYS, Math.max(0, f - TYPE_START));
  const shown = [Math.min(keys, TYPE_LINES[0].length), Math.max(0, keys - TYPE_LINES[0].length - 1)];
  const caretLine = keys > TYPE_LINES[0].length ? 1 : 0;
  const caretOn = f < CARET_OFF || f >= CARET_REST || Math.floor((f - CARET_OFF) / CARET_HALF) % 2 === 1;
  return (
    <div style={{ position: 'absolute', inset: 0, ...gridBg(LIGHT, AZ.lightGrid, STAGE_GRID_X - COL[0], -ROW[0]) }}>
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 80% 70% at 28% 18%, rgba(255,255,255,0.9), rgba(255,255,255,0) 70%)' }} />
      {TYPE_LINES.map((word, i) => (
        <Line key={word} of={word} x={PAD} base={TL_BASE[i]} size={TL_SIZE} color={AZ.ink}>
          {word.slice(0, shown[i])}
          {caretLine === i && (
            <span style={{ display: 'inline-block', width: '0.07em', height: '0.82em', marginLeft: '0.055em', verticalAlign: '-0.06em', background: AZ.lightAccent, opacity: caretOn ? 1 : 0 }} />
          )}
        </Line>
      ))}
      {SLOT_AT.map((at, i) => {
        const k = ramp(f, at, SLOT_IN[i], EASE.snappy);
        if (k <= 0) return null;
        return (
          <div
            key={at}
            style={{
              position: 'absolute',
              left: PAD + i * (SLOT_W + SLOT_GAP),
              top: FOOT_BASE - SLOT_H,
              width: SLOT_W,
              height: SLOT_H,
              boxSizing: 'border-box',
              border: `4px solid ${i === SLOT_FILLED ? AZ.lightAccent : AZ.ink}`,
              background: i === SLOT_FILLED ? AZ.lightAccent : undefined,
              borderRadius: 14,
              opacity: Math.min(1, k * 2),
              transform: `translateY(${((1 - k) * 22).toFixed(2)}px) scale(${mix(0.9, 1, k).toFixed(4)})`,
              transformOrigin: '50% 100%',
            }}
          />
        );
      })}
    </div>
  );
};

// ---------- top-right: PROMPTS FOR 8-SECOND VERTICAL CLIPS, the panel punches in on the 8 ----------
const EIGHT_ADVANCE = 400; // the 8's advance width, 1/1000 em
const EIGHT_RUN = ((EIGHT_ADVANCE + TRACK - INK['8'][0]) * EIGHT) / 1000; // from the 8's ink to where the next glyph starts
const SECOND_SIZE = ((WIDE_R - EIGHT_RUN) * 1000) / (INK['-SECOND'][0] + INK['-SECOND'][1] + 6 * TRACK); // 104: "8-SECOND" fills the text width
const SECOND_X = PAD + EIGHT_RUN + (INK['-SECOND'][0] * SECOND_SIZE) / 1000; // set straight after the 8, as one word
const LINE_AT = [8, 23, 16]; // -SECOND, then VERTICAL CLIPS; PROMPTS FOR
const LINE_IN = 5;
const PUNCH = { at: 35, frames: 10, zoom: 1.85, blur: 5 };
const EIGHT_MID = HEAD_BASE - (CAP * EIGHT) / 2;
const PIVOT = { x: PAD, y: EIGHT_MID }; // the 8's left edge, half-way up: the left margin holds through the zoom, as in the demo
// the panel's own grid and glow, large enough to fill the panel at the wide end of the zoom (offsets in whole cells)
const WORLD = { x: -64, y: -192, w: 1088, h: 1152 };
const GLOW = { x: PAD + 120, y: EIGHT_MID, w: 840, h: 760 };

const SceneTR: React.FC<{ f: number }> = ({ f }) => {
  const zip = ramp(f, PUNCH.at, PUNCH.frames, EASE.smooth);
  const scale = mix(1, PUNCH.zoom, zip) / PUNCH.zoom; // the poster is the zoomed-in end, drawn at 1
  const blur = PUNCH.blur * PUNCH.zoom * Math.sin(Math.PI * zip); // on screen: the demo's 5 px times its zoom
  const stepIn = (at: number): React.CSSProperties => {
    const k = ramp(f, at, LINE_IN, EASE.out);
    return { opacity: k, transform: `translateX(${((1 - k) * -30).toFixed(2)}px)` };
  };
  return (
    <div style={{ position: 'absolute', inset: 0, background: DARK }}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `scale(${scale.toFixed(5)})`,
          transformOrigin: `${PIVOT.x}px ${PIVOT.y}px`,
          filter: blur > 0.2 ? `blur(${blur.toFixed(2)}px)` : undefined,
        }}
      >
        {/* the grid is part of the panel's world, so it zooms too; at rest it lines up with the stage's grid */}
        <div style={{ position: 'absolute', left: WORLD.x, top: WORLD.y, width: WORLD.w, height: WORLD.h, ...gridBg(DARK, AZ.darkGrid, STAGE_GRID_X - COL[1], -ROW[0]) }} />
        <div
          style={{
            position: 'absolute',
            left: GLOW.x - GLOW.w / 2,
            top: GLOW.y - GLOW.h / 2,
            width: GLOW.w,
            height: GLOW.h,
            background: 'radial-gradient(ellipse, rgba(32,214,199,0.24), rgba(32,214,199,0.07) 46%, rgba(32,214,199,0) 70%)',
          }}
        />
        <Line of="8" x={PAD} base={HEAD_BASE} size={EIGHT} color={AZ.accent} style={{ opacity: ramp(f, PUNCH.at, LINE_IN, EASE.out), textShadow: '0 0 70px rgba(32,214,199,0.45)' }} />
        <Line of="PROMPTS FOR" x={PAD} base={PF_BASE} size={PF.size} color={AZ.text} style={stepIn(LINE_AT[2])} />
        <Line of="-SECOND" x={SECOND_X} base={HEAD_BASE} size={SECOND_SIZE} color={AZ.text} style={stepIn(LINE_AT[0])} />
        <Line of="VERTICAL" x={PAD} base={TR_BASE[0]} size={TR_SIZE} color={AZ.text} style={stepIn(LINE_AT[1])} />
        <Line of="CLIPS" x={PAD} base={TR_BASE[1]} size={TR_SIZE} color={AZ.text} style={stepIn(LINE_AT[1])} />
      </div>
    </div>
  );
};

// ---------- bottom-left: SHORT / TAGLISH / VOICEOVERS drop in ----------
const DROPS: [string, number][] = [
  ['SHORT', 12],
  ['TAGLISH', 27],
  ['VOICEOVERS', 52],
];
const DROP = { frames: 8, from: -70, scale: 1.12 };
const BL_SIZE = DROPS.map(([w]) => fit(w, WIDE_L)); // 215, 173, 114: each word fills the width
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
            transformOrigin: '0% 80%', // the left end of the baseline
          }}
        />
      );
    })}
  </div>
);

// ---------- bottom-right: FOR GOOGLE FLOW slides in a word at a time ----------
const SLIDE_AT = { FOR: 4, GOOGLE: 31, FLOW: 48 };
const SLIDE = { frames: 10, from: -60 };
const BR_LINES = ['FOR GOOGLE', 'FLOW'];
const BR_SIZE = BR_LINES.map((w) => fit(w, WIDE_R)); // 110, 247: each line fills the width
const BR_BASE = stack(BR_SIZE, STACK_GAP);

const SceneBR: React.FC<{ f: number }> = ({ f }) => {
  const slideIn = (at: number): React.CSSProperties => {
    const k = ramp(f, at, SLIDE.frames, EASE.snappy);
    return { display: 'inline-block', opacity: k, transform: `translateX(${((1 - k) * SLIDE.from).toFixed(2)}px)` };
  };
  return (
    <div style={{ position: 'absolute', inset: 0, background: TEAL }}>
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 90% 80% at 24% 14%, rgba(138,243,232,0.6), rgba(138,243,232,0) 70%)' }} />
      <Line of="FOR GOOGLE" x={PAD} base={BR_BASE[0]} size={BR_SIZE[0]} color={AZ.ink}>
        <span style={slideIn(SLIDE_AT.FOR)}>FOR</span> <span style={slideIn(SLIDE_AT.GOOGLE)}>GOOGLE</span>
      </Line>
      <Line of="FLOW" x={PAD} base={BR_BASE[1]} size={BR_SIZE[1]} color={AZ.ink}>
        <span style={slideIn(SLIDE_AT.FLOW)}>FLOW</span>
      </Line>
    </div>
  );
};

// ---------- the board ----------
// `rim` is a hairline that keeps a dark panel's edge readable against the dark seam.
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
      <DarkStage gridOffset={STAGE_GRID_X} haze={{ x: SAFE_V.cx, y: SAFE_V.cy, w: 1700, h: 1700, o: 0.7 }} />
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
