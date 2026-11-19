// Shot 6. Cards: crash-zoom-punch, rebound style
// (demos/camera/crash-zoom-punch/CrashZoomReal.tsx) and list-reveal
// (demos/ui-entrance/list-reveal/ListReveal.tsx).
// The camera crash-zooms onto the centred Question-first card, the card steps aside
// as a thumbnail, and a list spells out what each direction contains.
//
// Kept from crash-zoom-punch: a 6-frame pull-back of 4%, a 6-frame push in log space
// on the strong ease-in (the speed peaks on the landing frame), the card's place on
// screen driven by the same curve as the zoom, one damped rebound on the demo's own
// curve, and motion blur by time sampling on the push frames only.
// Changed: the frame's own pose keeps at least 40% of the weight and is drawn sharp,
// so the landing frame (a music beat) shows the card at its largest and readable; the
// earlier poses share the rest equally, as in the demo.
// Left out, because this film rations them or they dress the demo's own page: the
// flash on landing, the corner brackets, the tilt, the backlight, the floor reflection.
//
// Kept from list-reveal: one bar per row, a 24-frame window per row, rows 10 frames
// apart, scale 0.82 -> 1 with a 44 px rise and focus blur on the soft back ease,
// opacity full at 45% of the window, one lit row with a single sheen, a heading that
// waits until the list is half built, and a container that drifts up on its own clock.
// Changed: the drift ends (the card's pitfall note: a converging curve when the shot
// has to hold still), because the list is read on a still frame.
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { AZ, FONT, useSiteFonts } from '../brand';
import { EASE, bezier, mix, ramp } from '../lib/Polish';
import { DarkStage, Finish } from '../lib/Stage';
import { CRASH_AT, SHOTS } from '../timeline';
import { ANGLE_CARD, ANGLE_CENTRE, ANGLE_PITCH, ANGLE_SIDE_OPACITY, ANGLE_SIDE_SCALE, AngleCard, AngleCardsScene } from './AngleCards';

export const LIST_DURATION = SHOTS.list.duration;

// ---- text (BRIEF.md section 6, shot 6) ----
const HEADING = ['EACH DIRECTION', 'INCLUDES']; // the FAQ: "What does each direction include?"
const ROWS = ['A premise', 'A hook', 'A buyer concern', 'A video structure', 'Supporting evidence', '+ A comparison'];
const LIT_ROW = ROWS.length - 1;

// ---- timing, in frames of this shot (it starts 12 frames before beat 58) ----
const HIT = CRASH_AT - SHOTS.list.from; // 12: the crash lands on beat 58
const PUSH = HIT - 6; // 6: the pull-back ends and the six-frame crash starts
const WIND = PUSH - 6; // 0: the pull-back starts
const STEP = HIT + 4; // 16: the card starts to step aside, and the first row starts
const STEP_FRAMES = 14; // the thumbnail is in place at 30
const ROW_STAGGER = 10; // rows start at 16, 26, 36, 46, 56, 66
const ROW_EACH = 24;
const HEAD_AT = STEP + 24; // 40: the list is half built
const HEAD_GAP = 4; // between the two lines
const HEAD_EACH = 14; // both lines are in by 58
const SHEEN_AT = STEP + 62; // 78: one sweep of light over the lit row as it lands, gone by 95
const SHEEN_FRAMES = 17;
const DRIFT_SPEED = 0.6; // px a frame, upward
const DRIFT_BRAKE = STEP + (ROWS.length - 1) * ROW_STAGGER; // 66: the last row starts and the drift begins to slow
const STILL = STEP + 80; // 96: from here to the end nothing moves

// ---- the crash zoom ----
const WIND_ZOOM = 0.96; // pull-back before the push
const REST_ZOOM = 980 / ANGLE_CARD.w; // where the zoom settles: the card is 980 px wide
const PEAK_ZOOM = REST_ZOOM * 1.04; // it overshoots by 4% (1019 px wide) and comes back once
const HIT_Y = 722; // the card's centre rises from 770: its own text ends at 93.3% of its height and so stays above y 1340, at the peak too
const SIDE_SPREAD = 0.1; // the neighbour is carried 10% further out, so it clears the frame edge
const SHUTTER = 0.55; // frames of exposure, about 200 degrees
const ECHO_PX = 3; // the most the card's corner may travel between two samples
const MAX_SAMPLES = 32;
const OWN_WEIGHT = 0.4; // the least the frame's own pose counts for
const CARD_RADIUS = Math.hypot(ANGLE_CARD.w, ANGLE_CARD.h) / 2; // centre to corner

// ---- layout of the list frame (9:16; inside y 200-1340 and x 56-1000, centred on y 770) ----
const THUMB = { x: 80, y: 218, w: 300 }; // the card as a thumbnail: 300 x 420
const THUMB_SCALE = THUMB.w / ANGLE_CARD.w;
const THUMB_CENTRE = { x: THUMB.x + THUMB.w / 2, y: THUMB.y + (ANGLE_CARD.h * THUMB_SCALE) / 2 };
// the card's lines that fall under 32 px in the thumbnail, as fractions of its height: [top, bottom]
// (label, title and line: the thumbnail is a picture of the card, not something to read)
const THUMB_SMALL_PRINT: [number, number][] = [[0.757, 0.945]];
const THUMB_DIM = 0.6;
const HEAD = { x: 424, y: 454, size: 112, leading: 0.9 }; // the second line's baseline sits on the thumbnail's bottom edge
const LIST = { x: 80, y: 684, w: 920, rowH: 92, gap: 14, radius: 24, pad: 36, font: 56 }; // six rows, ending at y 1332
// The site lists the comparison apart from what each direction includes ("You also get a
// comparison"), so its row is set apart from the five.
const APART = 26;
const ROW_FROM = { scale: 0.82, rise: 44, blur: 8 }; // where a row starts from

const softBack = bezier(0.3, 1.18, 0.5, 1); // the card's soft back: about 1% past the mark, then home
const tint = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// The camera, as the demo writes it: the zoom, and where the centred card sits on screen.
type Cam = { zoom: number; x: number; y: number; k: number };
const camAt = (f: number): Cam => {
  const z0 = mix(1, WIND_ZOOM, ramp(f, WIND, PUSH - WIND, EASE.smooth));
  let zoom = z0;
  let k = 0; // 0 = the wide framing, 1 = the close one
  if (f >= PUSH && f < HIT) {
    const p = ramp(f, PUSH, HIT - PUSH, EASE.exit);
    zoom = Math.exp(mix(Math.log(z0), Math.log(PEAK_ZOOM), p)); // log space: the push speeds up evenly to the eye
    k = p;
  } else if (f >= HIT) {
    const t = f - HIT;
    zoom = REST_ZOOM + (PEAK_ZOOM - REST_ZOOM) * Math.exp(-t / 2.2) * Math.cos((Math.PI * t) / 5.2);
    k = 1;
  }
  return { zoom, x: ANGLE_CENTRE.x, y: mix(ANGLE_CENTRE.y, HIT_Y, k), k };
};

// How far the card's corner travels while the shutter is open, in px.
const travelAt = (f: number) => {
  const a = camAt(f);
  const b = camAt(f - SHUTTER);
  return Math.abs(a.zoom - b.zoom) * CARD_RADIUS + Math.hypot(a.x - b.x, a.y - b.y);
};
const samplesAt = (f: number) => Math.max(1, Math.min(MAX_SAMPLES, Math.ceil(travelAt(f) / ECHO_PX)));
// A little blur over the earlier poses, sized by the gap between them, so they read as one streak.
const smearAt = (f: number, n: number) => Math.min(4, (travelAt(f) / Math.max(1, n)) * 0.6);

/** The centred card and its left neighbour under one camera pose. With the camera at rest this is AngleCardsScene at pos 2. */
const Cards: React.FC<{ cam: Cam; weight?: number }> = ({ cam, weight = 1 }) => {
  const sideScale = ANGLE_SIDE_SCALE * cam.zoom;
  const sideX = cam.x - ANGLE_PITCH * cam.zoom * (1 + SIDE_SPREAD * cam.k);
  const sideInFrame = sideX + (ANGLE_CARD.w / 2) * sideScale > 0;
  return (
    <>
      {sideInFrame && <AngleCard name="proof" x={sideX} y={cam.y} scale={sideScale} opacity={ANGLE_SIDE_OPACITY * weight} />}
      <AngleCard name="question" x={cam.x} y={cam.y} scale={cam.zoom} opacity={weight} />
    </>
  );
};

/** One sweep of light, clipped by its parent (from the library's Look helpers). */
const Sheen: React.FC<{ progress: number; width?: number; angle?: number; strength?: number }> = ({ progress, width = 0.18, angle = 18, strength = 0.6 }) => {
  if (progress <= 0 || progress >= 1) return null;
  const p = -width + (1 + 2 * width) * progress;
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        mixBlendMode: 'soft-light',
        background: `linear-gradient(${90 + angle}deg, transparent ${(p - width) * 100}%, ${tint(AZ.text, strength)} ${p * 100}%, transparent ${(p + width) * 100}%)`,
      }}
    />
  );
};

// The list drifts up at a constant speed while it builds, then brakes to a full stop.
// Returns how far below its final place the list still is.
const driftAt = (f: number) => {
  if (f >= STILL) return 0;
  const brake = STILL - DRIFT_BRAKE;
  const tail = (DRIFT_SPEED * brake) / 3; // the speed falls as (1 - s)^2, so it stops with no jolt
  if (f >= DRIFT_BRAKE) return tail * Math.pow(1 - (f - DRIFT_BRAKE) / brake, 3);
  return tail + DRIFT_SPEED * (DRIFT_BRAKE - Math.max(f, STEP));
};

export const ListShot: React.FC = () => {
  const frame = useCurrentFrame();
  useSiteFonts();

  // Until the pull-back starts (frame 0) the picture is the last one of the shot before, to the pixel.
  if (frame <= WIND) {
    return (
      <AbsoluteFill>
        <AngleCardsScene pos={2} />
        <Finish />
      </AbsoluteFill>
    );
  }

  // ---- part 1: the crash zoom ----
  const cam = camAt(frame);
  const blurred = frame > PUSH && frame <= HIT; // the six push frames, and no others
  const n = blurred ? samplesAt(frame) : 1;
  const smear = n > 1 ? smearAt(frame, n) : 0;
  // The earlier poses are layered at opacity 1/(j + own): each ends up with weight 1/(n - 1 + own)
  // and the frame's own pose with own/(n - 1 + own). own = 1 is the demo's plain average.
  const own = Math.max(1, (OWN_WEIGHT * (n - 1)) / (1 - OWN_WEIGHT));

  // ---- part 2: the card steps aside ----
  const step = ramp(frame, STEP, STEP_FRAMES, EASE.swift);
  const hero =
    frame >= STEP + STEP_FRAMES
      ? { x: THUMB_CENTRE.x, y: THUMB_CENTRE.y, scale: THUMB_SCALE }
      : { x: mix(cam.x, THUMB_CENTRE.x, step), y: mix(cam.y, THUMB_CENTRE.y, step), scale: cam.zoom * mix(1, THUMB_SCALE / REST_ZOOM, step) };
  const heroW = ANGLE_CARD.w * hero.scale;
  const heroH = ANGLE_CARD.h * hero.scale;

  const drift = driftAt(frame);

  return (
    <AbsoluteFill style={{ background: AZ.bg }}>
      {/* the same stage as AngleCardsScene, and it never moves */}
      <DarkStage haze={{ x: ANGLE_CENTRE.x, y: ANGLE_CENTRE.y, w: 1700, h: 1500, o: 0.75 }} />

      {/* the list: each row finds its place on its own clock, the container drifts on another */}
      {frame >= STEP && (
        <div style={{ position: 'absolute', left: LIST.x, top: LIST.y, width: LIST.w, transform: drift > 0 ? `translateY(${drift.toFixed(3)}px)` : undefined }}>
          {ROWS.map((label, i) => {
            const lin = ramp(frame, STEP + i * ROW_STAGGER, ROW_EACH, EASE.linear);
            if (lin <= 0) return null;
            const p = softBack(lin);
            const blur = (1 - EASE.out(lin)) * ROW_FROM.blur;
            const lit = i === LIT_ROW;
            return (
              <div
                key={label}
                style={{
                  position: 'absolute',
                  left: 0,
                  top: i * (LIST.rowH + LIST.gap) + (lit ? APART : 0),
                  width: LIST.w,
                  height: LIST.rowH,
                  borderRadius: LIST.radius,
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                  padding: `0 ${LIST.pad}px`,
                  overflow: 'hidden',
                  background: lit
                    ? `linear-gradient(180deg, ${tint(AZ.soft, 0.5)} 0%, ${tint(AZ.soft, 0)} 100%), ${AZ.accent}`
                    : `linear-gradient(180deg, ${tint(AZ.soft, 0.1)} 0%, ${tint(AZ.soft, 0.05)} 100%), ${AZ.bg}`,
                  boxShadow: lit
                    ? `inset 0 1px 0 ${tint(AZ.text, 0.6)}, 0 18px 40px -14px rgba(0,0,0,0.75), 0 0 60px -10px ${tint(AZ.accent, 0.4)}`
                    : `inset 0 0 0 1px ${tint(AZ.soft, 0.3)}, 0 14px 30px -14px rgba(0,0,0,0.8)`,
                  opacity: Math.min(1, lin * 2.2),
                  filter: blur > 0.3 ? `blur(${blur.toFixed(2)}px)` : undefined,
                  transform: lin < 1 ? `translateY(${((1 - p) * ROW_FROM.rise).toFixed(2)}px) scale(${mix(ROW_FROM.scale, 1, p).toFixed(4)})` : undefined,
                  transformOrigin: '30% 50%',
                }}
              >
                {lit && <Sheen progress={ramp(frame, SHEEN_AT, SHEEN_FRAMES, EASE.swift)} />}
                <div style={{ fontFamily: FONT.sans, fontWeight: 600, fontSize: LIST.font, lineHeight: 1, letterSpacing: '-0.01em', whiteSpace: 'nowrap', color: lit ? AZ.ink : AZ.text }}>{label}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* the cards. From STEP on the one card is drawn over the list: as it steps aside it uncovers the first row */}
      {frame < STEP ? (
        <>
          <Cards cam={cam} />
          {/* time sampling, as in the demo: the earlier poses from inside the shutter window, over the frame's own */}
          {n > 1 && (
            <AbsoluteFill style={{ filter: smear > 0.3 ? `blur(${smear.toFixed(2)}px)` : undefined }}>
              {Array.from({ length: n - 1 }, (_, j) => (
                <Cards key={j} cam={camAt(frame - (SHUTTER * (j + 1)) / (n - 1))} weight={1 / (j + 1 + own)} />
              ))}
            </AbsoluteFill>
          )}
        </>
      ) : (
        <>
          <AngleCard name="question" x={hero.x} y={hero.y} scale={hero.scale} />
          {/* the card's small print falls under 32 px in the thumbnail: dimmed so it reads as texture */}
          {THUMB_SMALL_PRINT.map(([top, bottom]) => (
            <div
              key={top}
              style={{
                position: 'absolute',
                left: hero.x - heroW * 0.44,
                top: hero.y - heroH / 2 + heroH * top,
                width: heroW * 0.88,
                height: heroH * (bottom - top),
                background: AZ.bg,
                opacity: THUMB_DIM * step,
              }}
            />
          ))}
        </>
      )}

      {/* the heading waits until the list is half built, then rises line by line from under its own edge.
          A flex column, so the negative margins of the two masks do not collapse into each other. */}
      {frame >= HEAD_AT && (
        <div style={{ position: 'absolute', left: HEAD.x, top: HEAD.y, display: 'flex', flexDirection: 'column', fontFamily: FONT.display, fontSize: HEAD.size, lineHeight: HEAD.leading, letterSpacing: '0.012em', whiteSpace: 'nowrap', color: AZ.text }}>
          {HEADING.map((line, i) => {
            const p = ramp(frame, HEAD_AT + i * HEAD_GAP, HEAD_EACH, EASE.snappy);
            return (
              <div key={line} style={{ overflow: 'hidden', padding: '0.06em 0.04em 0.12em', margin: '-0.06em -0.04em -0.12em' }}>
                <div style={{ transform: p < 1 ? `translateY(calc(${((1 - p) * 105).toFixed(2)}% + ${((1 - p) * 0.3).toFixed(3)}em))` : undefined }}>{line}</div>
              </div>
            );
          })}
        </div>
      )}

      <Finish />
    </AbsoluteFill>
  );
};
