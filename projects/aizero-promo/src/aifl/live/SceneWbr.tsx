import { useVisualTheme, sceneDefaults } from '../../themes/visual-theme';
import { Img, interpolate, staticFile, useCurrentFrame, Easing } from 'remotion';
import { PageCam, CamKey } from './PageCam';
import layout from '../live-layout.json';
import { AZ, FONT, LIGHT_GRID, useFormat, useSiteFonts } from '../brand';

const L = layout.affizero;
const PAGE_H = L.pageH;

// heading close-up → ease out to the whole section → tiny breathing hold
const CAM_KEYS: CamKey[] = [
  { frame: 0, cx: 640, cy: 190, zoom: 2.1 },
  { frame: 22, cx: 650, cy: 210, zoom: 2.0 }, // slow push while the heading writes in
  { frame: 64, cx: 960, cy: 345, zoom: 1.5 }, // whole section, both columns in frame
  { frame: 78, cx: 960, cy: 345, zoom: 1.506 }, // micro-breath
  { frame: 102, cx: 960, cy: 345, zoom: 1.494 }, // exhale — reading hold
];

// 9:16: write in on the left column (legible at 1.85), then pan to the steps column
// as they drop (first step cue 50)
const V_CAM_KEYS: CamKey[] = [
  { frame: 0, cx: 640, cy: 250, zoom: 1.95 },
  { frame: 22, cx: 650, cy: 262, zoom: 1.9 },
  { frame: 40, cx: 640, cy: 275, zoom: 1.85 },
  { frame: 56, cx: 1280, cy: 378, zoom: 1.85 },
  { frame: 102, cx: 1280, cy: 378, zoom: 1.83 },
];

const REVEAL_EASE = Easing.bezier(0.4, 0, 0.6, 1);

// Written blocks: the two heading lines (one h2 capture, split at the <em>) and
// the two paragraphs. `ink` = measured text width, so the caret stops where the
// words do. Each slice is revealed left→right over the empty section.
type Block = { file: string; x: number; y: number; w: number; h: number; srcY: number; srcH: number; ink: number };
const H2_SPLIT = L.em.y - L.h2.y; // ≈ 62
const BLOCKS: Block[] = [
  { file: 'affi-h2.png', x: L.h2.x, y: L.h2.y, w: L.h2.w, h: H2_SPLIT, srcY: 0, srcH: L.h2.h, ink: 404 },
  { file: 'affi-h2.png', x: L.h2.x, y: L.em.y, w: L.h2.w, h: L.h2.h - H2_SPLIT, srcY: H2_SPLIT, srcH: L.h2.h, ink: 449 },
  ...L.paras.map((p, i) => ({ file: p.file, x: p.x, y: p.y, w: p.w, h: p.h, srcY: 0, srcH: p.h, ink: [524, 497][i] })),
];
const cueFor = (i: number) => 6 + i * 7;
const WIPE = 10;

// the three numbered steps drop into the right column one after another
const STEP_CUE = (i: number) => 50 + i * 8;
const STEP_DROP = Easing.bezier(0.2, 1.15, 0.3, 1); // drop with a light bounce

/** Context-level defaults (kicker copy / palette), editable per clip in the workbench. */
export const SCENE_WBR_DEFAULTS = {
  kicker: 'Affi Zero · ₱999',
  kickerSize: 32,
  amber: AZ.lightAccent,
  muted: AZ.lightMuted,
};
type SceneWbrProps = Partial<typeof SCENE_WBR_DEFAULTS>;

/** Affi Zero section: the heading and copy are "written" in block by block
 * (left→right reveal behind a teal caret), then the three steps (save your
 * creator profile → choose your scenes → prepare frames and prompts) drop into
 * the right column, and the whole section settles into frame. */
export const SceneWbr: React.FC<SceneWbrProps> = (props) => {
  useSiteFonts();
  const theme = useVisualTheme();
  const { kicker, kickerSize, amber: AMBER, muted } = { ...sceneDefaults(theme, 'wbr', SCENE_WBR_DEFAULTS), ...props };
  const frame = useCurrentFrame();
  const { V } = useFormat();

  const kick = interpolate(frame, [8, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // caret follows only the newest block still being written
  let caretIdx = -1;
  BLOCKS.forEach((_, i) => {
    if (frame >= cueFor(i) && frame <= cueFor(i) + WIPE + 2) caretIdx = i;
  });

  return (
    <>
      <PageCam src="textures/live/affizero-empty.png" pageH={PAGE_H} keys={V ? V_CAM_KEYS : CAM_KEYS} ease={Easing.bezier(0.33, 0, 0.15, 1)} bg={AZ.lightBg} plane={LIGHT_GRID}>
        {BLOCKS.map((b, i) => {
          const cue = cueFor(i);
          if (frame < cue) return null;
          const t = interpolate(frame, [cue, cue + WIPE], [0, 1], {
            extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: REVEAL_EASE,
          });
          const revealW = t >= 1 ? b.w : b.ink * t;
          const caretH = Math.min(b.h - 8, 44);
          return (
            <div key={i}>
              <div style={{ position: 'absolute', left: b.x, top: b.y, width: revealW, height: b.h, overflow: 'hidden', pointerEvents: 'none' }}>
                <Img src={staticFile(`textures/live/${b.file}`)} style={{ position: 'absolute', left: 0, top: -b.srcY, width: b.w, height: b.srcH, maxWidth: 'none' }} />
              </div>
              {i === caretIdx ? (
                <div
                  style={{
                    position: 'absolute', left: b.x + b.ink * t + 3, top: b.y + (b.h - caretH) / 2,
                    width: 3, height: caretH, background: AMBER,
                    opacity: t < 1 ? 1 : interpolate(frame, [cue + WIPE, cue + WIPE + 2], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
                    pointerEvents: 'none',
                  }}
                />
              ) : null}
            </div>
          );
        })}

        {frame < cueFor(0) && Math.floor(frame / 3) % 2 === 0 ? (
          <div style={{ position: 'absolute', left: BLOCKS[0].x + 3, top: BLOCKS[0].y + (BLOCKS[0].h - 44) / 2, width: 3, height: 44, background: AMBER, pointerEvents: 'none' }} />
        ) : null}

        {L.steps.map((s, i) => {
          const cue = STEP_CUE(i);
          if (frame < cue) return null;
          const t = interpolate(frame, [cue, cue + 8], [0, 1], {
            extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: STEP_DROP,
          });
          const appear = interpolate(frame, [cue, cue + 3], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          const air = Math.max(0, 1 - t);
          return (
            <Img
              key={s.file}
              src={staticFile(`textures/live/${s.file}`)}
              style={{
                position: 'absolute', left: s.x, top: s.y, width: s.w, height: s.h,
                transform: `translateY(${-60 * air}px)`,
                opacity: appear,
                filter: air > 0.02 ? `blur(${2 * air}px)` : undefined,
                pointerEvents: 'none',
              }}
            />
          );
        })}
      </PageCam>

      {/* screen-space kicker, top-right (₱ falls back to Montserrat, as on the site) */}
      <div
        style={{
          position: 'absolute', top: V ? 230 : 44, right: V ? 70 : 96, textAlign: 'right',
          fontFamily: FONT.sans, fontWeight: 600, fontSize: kickerSize, letterSpacing: '0.16em',
          color: muted, textTransform: 'uppercase', opacity: kick, pointerEvents: 'none',
        }}
      >
        {kicker}
      </div>
    </>
  );
};
