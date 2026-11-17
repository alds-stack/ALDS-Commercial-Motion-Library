import { useVisualTheme, sceneDefaults } from '../../themes/visual-theme';
import { Img, interpolate, staticFile, useCurrentFrame, Easing } from 'remotion';
import { PageCam, CamKey } from './PageCam';
import layout from '../live-layout.json';
import { AZ, DARK_GRID, FONT, useFormat, useSiteFonts } from '../brand';

const L = layout.getstarted;
const cards = L.options;
const PAGE_H = L.pageH;

/** Context-level defaults (screen-space counter copy / palette), editable per clip in the workbench. */
export const SCENE_PAPERS_DEFAULTS = {
  title: 'Free bundle',
  subtitle: 'Options',
  counterSize: 96,
  amber: AZ.accent,
  muted: AZ.muted,
};
type ScenePapersProps = Partial<typeof SCENE_PAPERS_DEFAULTS>;

// each option enters at cue, staggered 12 frames, over dur=22 with overshoot ease
const CUES = [18, 30, 42];
const DUR = 22;
const RISE = 300; // px below the slot an option starts (options are 67px tall)
const FLY_EASE = Easing.bezier(0.45, 0.05, 0.25, 1.12);
const TILTS = [2, -2, 2];

// camera starts tight on the "Choose your download" list, then eases out to
// the whole final-CTA panel (heading left, form and button right)
const CAM_KEYS: CamKey[] = [
  { frame: 0, cx: 1290, cy: 250, zoom: 1.6 },
  { frame: 30, cx: 1290, cy: 290, zoom: 1.45 },
  { frame: 36, cx: 1220, cy: 360, zoom: 1.28 },
  { frame: 74, cx: 1000, cy: 520, zoom: 1.03 },
  { frame: 100, cx: 960, cy: 540, zoom: 1.0 }, // settle ≤105
];

// 9:16: same form-first move, ending on the whole panel at full width
const V_CAM_KEYS: CamKey[] = [
  { frame: 0, cx: 1290, cy: 300, zoom: 1.6 },
  { frame: 30, cx: 1290, cy: 330, zoom: 1.5 },
  { frame: 36, cx: 1275, cy: 370, zoom: 1.42 },
  { frame: 66, cx: 1275, cy: 380, zoom: 1.42 }, // third option seats at 64
  { frame: 100, cx: 1275, cy: 520, zoom: 1.36 }, // reveal the fields + download button above the caption
];
// panel interior colour (rgb 11,13,13): hides the left column the form framing would crop
const PANEL_FILL = 'rgb(11,13,13)';

/** Free bundle: the three download options stack into the form one by one (the
 * list-stack motif), each landing pressing the settled stack down and bouncing
 * back, a teal edge flashing on each landing, and a screen-space counter. */
export const ScenePapers: React.FC<ScenePapersProps> = (props) => {
  useSiteFonts();
  const theme = useVisualTheme();
  const { title, subtitle, counterSize, amber: AMBER, muted } = { ...sceneDefaults(theme, 'chart', SCENE_PAPERS_DEFAULTS), ...props };
  const frame = useCurrentFrame();
  const { V } = useFormat();

  // continuous odometer: each landing advances the strip one cell over 8f
  const ODO_EASE = Easing.bezier(0.25, 0.8, 0.25, 1);
  const odoPos = CUES.reduce((acc, c) => acc + interpolate(frame, [c + DUR, c + DUR + 8], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ODO_EASE,
  }), 0);
  const lineH = counterSize * 1.15;

  // when a *later* option enters, the settled stack is pressed down 6px then springs back
  const stackPress = (settledIndex: number) => {
    let press = 0;
    for (let j = settledIndex + 1; j < CUES.length; j++) {
      const cue = CUES[j];
      const p = interpolate(frame, [cue, cue + 4, cue + 8], [0, 6, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
      press = Math.max(press, p);
    }
    return press;
  };

  // one glaze pass across the settled stack (after the last landing at 64),
  // clipped inside each option's rounded rect
  const glazeX = interpolate(frame, [68, 81], [-500, 2300], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.45, 0, 0.35, 1),
  });
  const glazeOn = frame >= 68 && frame <= 81;

  return (
    <>
      <PageCam src="textures/live/getstarted-empty.png" pageH={PAGE_H} keys={V ? V_CAM_KEYS : CAM_KEYS} ease={Easing.bezier(0.33, 0, 0.15, 1)} bg={AZ.bg} plane={DARK_GRID}>
        {V ? <div style={{ position: 'absolute', left: 440, top: 380, width: 625, height: 320, background: PANEL_FILL }} /> : null}
        {cards.map((c, i) => {
          const cue = CUES[i];
          const t = interpolate(frame, [cue, cue + DUR], [0, 1], {
            extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: FLY_EASE,
          });
          if (t <= 0) return null;
          const settled = t >= 0.999;
          const dy = RISE * (1 - t) + (settled ? stackPress(i) : 0);
          const rot = TILTS[i] * (1 - t);
          const scale = 1.06 - 0.06 * t;
          const shadow = settled
            ? '0 2px 8px rgba(0,0,0,.35)'
            : `0 32px 64px rgba(0,0,0,${0.55 * (1 - t) + 0.15})`;

          // teal edge flash on landing (12f: 7 grow + 5 fade)
          const hlStart = cue + DUR;
          const hlGrow = interpolate(frame, [hlStart, hlStart + 7], [0, 1], {
            extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.3, 0, 0.2, 1),
          });
          const hlFade = interpolate(frame, [hlStart + 7, hlStart + 12], [1, 0], {
            extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
          });

          return (
            <div
              key={c.file}
              style={{
                position: 'absolute', left: c.x, top: c.y, width: c.w, height: c.h,
                transform: `translateY(${dy}px) rotate(${rot}deg) scale(${scale})`,
                transformOrigin: 'center center',
                boxShadow: shadow,
                borderRadius: c.r,
              }}
            >
              <Img src={staticFile(`textures/live/${c.file}`)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
              {glazeOn ? (
                <div style={{ position: 'absolute', inset: 0, borderRadius: c.r, overflow: 'hidden', pointerEvents: 'none' }}>
                  <div
                    style={{
                      position: 'absolute', top: -80, height: c.h + 160, left: glazeX - c.x, width: 360,
                      transform: 'rotate(14deg)', mixBlendMode: 'soft-light',
                      background: 'linear-gradient(90deg, transparent, rgba(220,255,250,0.9) 45%, rgba(220,255,250,0.9) 55%, transparent)',
                    }}
                  />
                </div>
              ) : null}
              {hlGrow > 0 && hlFade > 0 ? (
                <div
                  style={{
                    position: 'absolute', inset: -1, borderRadius: c.r + 1,
                    boxShadow: `0 0 0 1.5px ${AMBER}, 0 0 ${18 * hlGrow}px rgba(32,214,199,0.45)`,
                    opacity: hlGrow * hlFade,
                    pointerEvents: 'none',
                  }}
                />
              ) : null}
            </div>
          );
        })}

      </PageCam>

      {/* screen-space counter, top-right */}
      <div style={{ position: 'absolute', top: V ? 230 : 64, right: V ? 70 : 96, textAlign: 'right', pointerEvents: 'none' }}>
        <div style={{ fontFamily: FONT.sans, fontWeight: 600, fontSize: 32, letterSpacing: '0.14em', color: muted, textTransform: 'uppercase' }}>
          {title}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6, fontFamily: FONT.display, height: lineH, overflow: 'hidden' }}>
          <div style={{ transform: `translateY(${-odoPos * lineH}px)` }}>
            {'01234567890123456789'.split('').map((d, j) => (
              <div key={j} style={{ fontSize: counterSize, lineHeight: `${lineH}px`, height: lineH, color: AMBER, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{d}</div>
            ))}
          </div>
        </div>
        <div style={{ fontFamily: FONT.sans, fontWeight: 600, fontSize: 32, letterSpacing: '0.14em', color: muted, marginTop: 4, textTransform: 'uppercase' }}>
          {subtitle}
        </div>
      </div>
    </>
  );
};
