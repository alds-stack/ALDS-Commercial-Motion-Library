import { useVisualTheme, sceneDefaults } from '../../themes/visual-theme';
import { Img, interpolate, staticFile, useCurrentFrame, Easing, getRemotionEnvironment } from 'remotion';
import { PageCam, CamKey } from './PageCam';
import layout from '../live-layout.json';
import { AZ, LIGHT_GRID, useFormat, useSiteFonts } from '../brand';

const L = layout.starthere;
const PAGE_H = L.pageH;

const HOVER_H = 40; // px above the slot (translateZ) a card hovers at mid-dive
const SETTLE_EASE = Easing.bezier(0.3, 0, 0.25, 1.15); // slight overshoot / compress
const DIVE_EASE = Easing.bezier(0.3, 0, 0.2, 1); // decelerate into the hover

// ---- the DECK: the three "Start here" cards start stacked in one pile right
// of the grid. The shot opens on a rotating 3D close-up of the pile (0–35),
// pulls back to reveal the section (35–62) as the cards deal themselves into
// their real slots in reading order. Three cards, so the cadence is an even
// 6f (the template's 26-card acceleration has nothing to accelerate here). ----
const PILE = { x: 1520, y: 330 };
const N_CARDS = L.cards.length;
const DEAL_START = 36;
const DEAL_GAP = 6;
const STACK_STEP = 5; // px of physical height per card

// spotlit "stage" over the page during the pile close-up; fades with the pull-back
const STAGE_FADE = [34, 56] as const;

const grid = L.cards
  .map((c) => ({ ...c }))
  .sort((a, b) => a.y - b.y || a.x - b.x)
  .map((c, k) => ({
    ...c,
    cue: DEAL_START + DEAL_GAP * k,
    px: PILE.x + (((k * 7) % 9) - 4) * 2,
    py: PILE.y + (((k * 5) % 7) - 3) * 2,
    protZ: ((k * 11) % 7) - 3,
    pz: (N_CARDS - k) * STACK_STEP, // k=0 rides on top
  }));

// ---- the target: "Follow the workflow" (links to #workflow on the site) ----
const TARGET = 1;
const PILL = L.seeSteps;
const CLICK_C = { x: PILL.x + PILL.w / 2, y: PILL.y + PILL.h / 2 };
const TABS = L.tabRow;

/** Context-level defaults, editable per clip in the workbench. */
export const SCENE_FLYIN_DEFAULTS = {
  accent: AZ.accent, // click ripple / selected outline
};
type SceneFlyInProps = Partial<typeof SCENE_FLYIN_DEFAULTS>;
const HOVER_START = 128; // "Workflow" tab takes its real :hover colour
const FILTER_START = 160; // the two other routes step back
const CARD_HOVER = 166; // card :hover — its "See the steps" pill darkens

const PILE_CX = PILE.x + L.cards[0].w / 2;
const PILE_CY = PILE.y + L.cards[0].h / 2;

// Narrative: close-up on the pile orbiting left→right oblique, pull back as the
// cards deal into the section, settle and REST half a second on the full board
// → swoosh up to the route tabs → "Workflow" lights (hover), the other two
// cards step back, the workflow card's pill darkens → click ripple, push in.
const CAM_KEYS: CamKey[] = [
  { frame: 0, cx: PILE_CX - 30, cy: PILE_CY + 40, zoom: 1.3, rotX: 46, rotY: -30, rotZ: 9, persp: 1100 },
  { frame: 34, cx: PILE_CX + 30, cy: PILE_CY + 20, zoom: 1.22, rotX: 42, rotY: 26, rotZ: -7, persp: 1100 },
  { frame: 62, cx: 960, cy: 560, zoom: 0.86, rotX: 26, rotY: 0, rotZ: 2, persp: 1300 },
  { frame: 82, cx: 960, cy: 525, zoom: 0.92, rotX: 10, rotY: 0, rotZ: 0, persp: 1300 },
  { frame: 98, cx: 960, cy: 505, zoom: 0.95, rotX: 0, rotY: 0, rotZ: 0, persp: 1300 },
  { frame: 113, cx: 960, cy: 505, zoom: 0.95, rotX: 0, rotY: 0, rotZ: 0, persp: 1300 }, // 0.5s REST on the full board
  // push up to the heading, route tabs and all three cards (cards end above the caption)
  { frame: 124, cx: 960, cy: 465, zoom: 1.1, rotX: 0, rotY: 0, rotZ: 0, persp: 1300 },
  { frame: 174, cx: 960, cy: 465, zoom: 1.1, rotX: 0, rotY: 0, rotZ: 0, persp: 1300 },
  { frame: 190, cx: CLICK_C.x, cy: CLICK_C.y, zoom: 2.2, rotX: 0, rotY: 0, rotZ: 0, persp: 1300 }, // push into the clicked card
];

// 9:16: same pile close-up; the board fits the width at 0.88 with its content
// centred above TikTok's bottom UI; the select beat frames the route tabs and the
// workflow + resources cards (card bottoms clear the caption strip).
const V_CAM_KEYS: CamKey[] = [
  { ...CAM_KEYS[0], zoom: 1.6, rotX: 40 },
  { ...CAM_KEYS[1], zoom: 1.5, rotX: 37 },
  { frame: 62, cx: 960, cy: 600, zoom: 0.86, rotX: 26, rotY: 0, rotZ: 2, persp: 1300 },
  { frame: 82, cx: 960, cy: 590, zoom: 0.88, rotX: 10, rotY: 0, rotZ: 0, persp: 1300 },
  { frame: 98, cx: 960, cy: 580, zoom: 0.88, rotX: 0, rotY: 0, rotZ: 0, persp: 1300 },
  { frame: 113, cx: 960, cy: 580, zoom: 0.88, rotX: 0, rotY: 0, rotZ: 0, persp: 1300 },
  // route tabs close-up for the hover; the resources card's title stays above the caption
  { frame: 124, cx: 1420, cy: 455, zoom: 1.6, rotX: 0, rotY: 0, rotZ: 0, persp: 1300 },
  { frame: 150, cx: 1420, cy: 455, zoom: 1.6, rotX: 0, rotY: 0, rotZ: 0, persp: 1300 },
  { frame: 164, cx: 960, cy: 560, zoom: 1.3, rotX: 0, rotY: 0, rotZ: 0, persp: 1300 }, // workflow card centred, neighbours dim
  { frame: 174, cx: 960, cy: 560, zoom: 1.3, rotX: 0, rotY: 0, rotZ: 0, persp: 1300 },
  { frame: 190, cx: 960, cy: 560, zoom: 1.9, rotX: 0, rotY: 0, rotZ: 0, persp: 1300 }, // push into the whole card
];

export const SceneFlyIn: React.FC<SceneFlyInProps> = (props) => {
  const { V } = useFormat();
  useSiteFonts();
  const theme = useVisualTheme();
  const { accent } = { ...sceneDefaults(theme, 'table', SCENE_FLYIN_DEFAULTS), ...props };
  const frame = useCurrentFrame();
  const { isRendering } = getRemotionEnvironment();
  const S = AZ.shadowRgb;

  const dofStrength = interpolate(frame, [82, 98], [5, 0], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const stage = interpolate(frame, [STAGE_FADE[0], STAGE_FADE[1]], [1, 0], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const tabHover = interpolate(frame, [HOVER_START, HOVER_START + 4], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const cardHover = interpolate(frame, [CARD_HOVER, CARD_HOVER + 4], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });

  return (
    <PageCam
      src="textures/live/starthere-empty.png"
      pageH={PAGE_H}
      keys={V ? V_CAM_KEYS : CAM_KEYS}
      ease={Easing.bezier(0.33, 0, 0.15, 1)}
      dof={dofStrength > 0.1 ? { focusY: 260, strength: dofStrength } : undefined}
      bg={`color-mix(in srgb, ${V ? '#262626' : AZ.bg} ${Math.round(stage * 100)}%, ${AZ.lightBg})`}
      plane={LIGHT_GRID}
    >
      {/* ---- stage light over the pile close-up: the page falls to near-black
              around a soft pool on the stack, lifting away with the pull-back.
              Preview uses a flat dim (huge gradients strobe in real time). ---- */}
      {stage > 0 ? (
        <div
          style={{
            position: 'absolute', left: -3000, top: -3000, width: 9000, height: 9000,
            opacity: stage,
            background: isRendering
              ? `radial-gradient(900px 700px at ${3000 + PILE_CX}px ${3000 + PILE_CY}px, rgba(5,5,5,0.05), rgba(5,5,5,0.55) 55%, rgba(5,5,5,0.86) 80%)`
              : 'rgba(5,5,5,0.55)',
            pointerEvents: 'none',
          }}
        />
      ) : null}

      {/* ---- hover state of the "Workflow" route tab (site :hover colour) ---- */}
      {tabHover > 0 ? (
        <Img
          src={staticFile('textures/live/tabs-workflow.png')}
          style={{ position: 'absolute', left: TABS.x, top: TABS.y, width: TABS.w, height: TABS.h, opacity: tabHover }}
        />
      ) : null}

      {/* ---- the three cards: pile at right from frame 0, each deals itself to
              its slot (arc flight, roll resolving); on the "filter" beat the
              two other routes dim and sink a touch ---- */}
      {grid.map((c, i) => {
        const { cue } = c;
        const radius = c.r;
        const isTarget = i === TARGET;

        const outCue = FILTER_START + (i > TARGET ? i - 1 : i) * 0.4;
        const outT = isTarget
          ? 0
          : interpolate(frame, [outCue, outCue + 5], [0, 1], {
              extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.quad),
            });

        // beat 1: deal (cue → cue+8), arcing up off the top of the deck
        const diveT = interpolate(frame, [cue, cue + 8], [0, 1], {
          extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: DIVE_EASE,
        });
        // beat 2: settle (cue+8 → cue+12)
        const settleT = interpolate(frame, [cue + 8, cue + 12], [0, 1], {
          extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: SETTLE_EASE,
        });

        const dx = (c.px - c.x) * (1 - diveT);
        const dy = (c.py - c.y) * (1 - diveT);
        const rotFlight = c.protZ * (1 - diveT);
        const arc = Math.sin(diveT * Math.PI) * 90;
        const zDive = interpolate(diveT, [0, 1], [c.pz, HOVER_H]) + arc;
        const z = frame < cue ? c.pz : zDive * (1 - settleT);
        const dealScale = 1 + Math.sin(diveT * Math.PI) * 0.06;
        const press = interpolate(frame, [cue + 10, cue + 11, cue + 12], [1, 0.996, 1], {
          extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
        });
        const scale = dealScale * press;

        const landed = frame >= cue + 12;
        const inPile = frame < cue;
        const transform = outT > 0
          ? `translate3d(0px, ${8 * outT}px, 0px)`
          : landed
            ? 'translate3d(0px, 0px, 0px)'
            : inPile
              ? `translate3d(${c.px - c.x}px, ${c.py - c.y}px, ${c.pz}px) rotateZ(${c.protZ}deg)`
              : `translate3d(${dx}px, ${dy}px, ${z}px) rotateZ(${rotFlight}deg) scale(${scale})`;

        const shadow = landed
          ? `0 2px 6px rgba(${S},.10)`
          : inPile
            ? `0 1px 3px rgba(${S},.2)`
            : `0 ${36 - 30 * settleT}px ${70 - 60 * settleT}px rgba(${S},${0.34 - 0.24 * settleT})`;

        const showGhost = diveT > 0.02 && diveT < 0.98;
        const ghostLagX = (c.px - c.x) * 0.05;
        const ghostLagY = (c.py - c.y) * 0.05;
        const src = staticFile(`textures/live/${c.file}`);

        return (
          <div key={c.file} style={{ transformStyle: 'preserve-3d' }}>
            {showGhost ? (
              <div
                style={{
                  position: 'absolute', left: c.x, top: c.y, width: c.w, height: c.h,
                  transform: `translate3d(${dx + ghostLagX}px, ${dy + ghostLagY}px, ${z}px) rotateZ(${rotFlight}deg) scale(${scale})`,
                  transformOrigin: 'center center',
                  opacity: 0.25 * (1 - diveT),
                  filter: 'blur(6px)',
                  borderRadius: radius, overflow: 'hidden', pointerEvents: 'none',
                }}
              >
                <Img src={src} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
              </div>
            ) : null}

            <div
              style={{
                position: 'absolute', left: c.x, top: c.y, width: c.w, height: c.h,
                transform, transformOrigin: 'center center',
                boxShadow: shadow, borderRadius: radius,
                opacity: 1 - 0.62 * outT,
                overflow: 'hidden',
              }}
            >
              <Img src={src} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
              {isTarget && cardHover > 0 ? (
                <Img
                  src={staticFile('textures/live/start2-hover.png')}
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', opacity: cardHover }}
                />
              ) : null}
            </div>
          </div>
        );
      })}

      {/* ---- click ripple on the "See the steps" pill: two concentric teal rings ---- */}
      {[0, 1].map((r) => {
        const start = 176 + r * 3;
        if (frame < start || frame > start + 10) return null;
        const t = interpolate(frame, [start, start + 10], [0, 1], {
          extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic),
        });
        const rad = interpolate(t, [0, 1], [14, r === 0 ? 54 : 78]);
        return (
          <div
            key={`ripple-${r}`}
            style={{
              position: 'absolute', left: CLICK_C.x - rad, top: CLICK_C.y - rad,
              width: rad * 2, height: rad * 2, borderRadius: '50%',
              border: `2px solid ${accent}`, opacity: 1 - t, pointerEvents: 'none',
            }}
          />
        );
      })}

      {/* ---- selected-card teal outline, lit from the click until the cut ---- */}
      {frame >= 178 ? (
        <div
          style={{
            position: 'absolute',
            left: grid[TARGET].x - 6, top: grid[TARGET].y - 6,
            width: grid[TARGET].w + 12, height: grid[TARGET].h + 12,
            borderRadius: grid[TARGET].r + 6,
            border: `3px solid ${accent}`,
            boxShadow: '0 0 40px rgba(32,214,199,0.45)',
            opacity: interpolate(frame, [178, 181], [0.5, 1], {
              extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
            }),
            pointerEvents: 'none',
          }}
        />
      ) : null}
    </PageCam>
  );
};
