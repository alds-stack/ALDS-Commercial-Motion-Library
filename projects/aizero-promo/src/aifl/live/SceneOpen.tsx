import { useVisualTheme, sceneDefaults } from '../../themes/visual-theme';
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, Easing } from 'remotion';
import { AIFL_SHOTS } from '../Main';
import { PageCam, CamKey } from './PageCam';
import layout from '../live-layout.json';
import { AZ, DARK_GRID, FONT, gridBg, useFormat, useSiteFonts } from '../brand';

/** Context-level defaults (copy / sizes / palette), editable per clip in the
 * workbench. Motion timing below stays fixed. */
export const SCENE_OPEN_DEFAULTS = {
  wordmark: 'AIZERO',
  wordmarkSize: 168,
  kicker: 'PRODUCT VIDEO TOOLS',
  kickerSize: 34,
  noteLine1: 'Built around',
  noteLine2: 'your creator.',
  noteSize: 56,
  ink: AZ.lightInk, // note ink on the light pricing page
  amber: AZ.accent, // teal: crosshair, cursor, beam
  muted: AZ.muted, // kicker
  paper: AZ.bg, // brand field
};
type SceneOpenProps = Partial<typeof SCENE_OPEN_DEFAULTS>;

const PAGE_H = layout.pricing.pageH;
const PRICING_PLANE = gridBg(AZ.lightBg, AZ.lightGrid, 1); // pricing grid rows start at y=1

// --- the ONE hero card the whole opening focuses on -------------------------
// The Affi Zero offer sits in the centre column; its centre x is exactly 960
// (page centre), so the push-in stays perfectly framed.
const CARD = layout.pricing.cards[1];
const MCX = CARD.x + CARD.w / 2; // ≈ 960
const MCY = CARD.y + CARD.h / 2; // ≈ 595
const RADIUS = 16;

// Camera: straight-on wide view of the section (82→114, static while the
// spotlight roves and locks), then a 16-frame push-in that swings to a
// LEFT-SIDE view (rotY dominant, slight rotX) until the single card nearly
// fills the frame (114→130), then held to the end with an almost-imperceptible
// pull. The card is ~2x taller than the template's, so the push lands at 1.32.
const CAM_KEYS: CamKey[] = [
  { frame: 82, cx: 960, cy: 560, zoom: 0.8, rotX: 0, rotY: 0, rotZ: 0, persp: 1200 },
  { frame: 114, cx: 960, cy: 560, zoom: 0.8, rotX: 0, rotY: 0, rotZ: 0, persp: 1200 },
  { frame: 130, cx: MCX - 30, cy: MCY, zoom: 1.32, rotX: 8, rotY: 34, rotZ: 2, persp: 1200 },
  { frame: 220, cx: MCX - 30, cy: MCY, zoom: 1.31, rotX: 8, rotY: 34, rotZ: 2, persp: 1200 },
];
// 9:16: the section fits the width at 0.86 with the content centred a little above
// the frame middle (TikTok's bottom UI); the portrait-shaped card then fills the
// frame at 1.45 with a gentler swing (rotY 24) so both edges stay in frame.
const V_CAM_KEYS: CamKey[] = [
  { frame: 82, cx: 960, cy: 600, zoom: 0.86, rotX: 0, rotY: 0, rotZ: 0, persp: 1200 },
  { frame: 114, cx: 960, cy: 600, zoom: 0.86, rotX: 0, rotY: 0, rotZ: 0, persp: 1200 },
  { frame: 130, cx: MCX - 10, cy: MCY + 65, zoom: 1.45, rotX: 6, rotY: 24, rotZ: 1.5, persp: 1200 },
  { frame: 220, cx: MCX - 10, cy: MCY + 65, zoom: 1.44, rotX: 6, rotY: 24, rotZ: 1.5, persp: 1200 },
];
const V_NOTE_TOP = 120; // note sits above the card (right of the section heading)
const PUSH_EASE = Easing.bezier(0.35, 0, 0.2, 1);

const POP_EASE = Easing.bezier(0.2, 1.25, 0.3, 1); // spring with overshoot
const RESEAT_EASE = Easing.bezier(0.4, 0, 0.3, 1.05); // compress on touchdown

// hero card centre in the straight-on view, as screen % (spotlight lock point)
const LOCK_X = 50;
const LOCK_Y = ((540 + (MCY - 560) * 0.8) / 1080) * 100; // ≈ 52.6
const V_LOCK_Y = ((960 + (MCY - 600) * 0.86) / 1920) * 100; // ≈ 49.8 (9:16)

/** Brand open (0–83): an invisible pen draws a teal crosshair, the AIZERO
 * wordmark presses in glyph by glyph, a kicker types itself out, then the
 * lockup RESTS fully-on for a second (46–76) before dissolving.
 *
 * Hero macro (82–220): a spotlight roves the pricing section, locks onto the
 * Affi Zero offer (pool shrinks, surroundings dim); the camera pushes in and
 * swings to a left-side view, a crisp 4x capture crossfading in; the card
 * springs up off the plane and hovers ~54f while a teal beam runs two laps
 * around it; then it settles flush back into its slot. */
export const SceneOpen: React.FC<SceneOpenProps> = (props) => {
  useSiteFonts();
  const theme = useVisualTheme();
  const {
    wordmark: WORDMARK, wordmarkSize, kicker: KICKER, kickerSize, noteLine1, noteLine2, noteSize,
    ink: INK, amber: AMBER, muted: INK2, paper,
  } = { ...sceneDefaults(theme, 'morning', SCENE_OPEN_DEFAULTS), ...props };
  const SLOT_TEAL = AZ.lightAccent;
  const BEAM_CORE = 'rgba(240,255,252,0.98)';
  const frame = useCurrentFrame();
  const duration = AIFL_SHOTS.morning.duration; // 220

  // --- crosshair draw-on (SVG pathLength = 100) ---
  const vDraw = interpolate(frame, [0, 9], [100, 0], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.3, 0, 0.2, 1),
  });
  const hDraw = interpolate(frame, [8, 18], [100, 0], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.linear,
  });
  const crossFade = interpolate(frame, [24, 34], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // --- kicker typewriter (28 -> ~41), 0.7 frames per char ---
  const perChar = 0.7;
  const kickStart = 28;
  const kickChars = Math.floor(Math.max(0, frame - kickStart) / perChar);
  const kickDone = kickStart + KICKER.length * perChar;
  const cursorOn = (() => {
    if (frame < kickStart) return false;
    if (frame < kickDone) return true;
    if (frame > 74) return false; // keep blinking through the 1s rest
    const b = frame - kickDone;
    return Math.floor(b / 2) % 2 === 0;
  })();

  // --- brand group rests fully-on for ~1s (46 -> 76), then dissolves (76 -> 83) ---
  const brandOut = interpolate(frame, [76, 83], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.4, 0, 0.5, 1),
  });
  const brandOpacity = 1 - brandOut;
  const groupY = -brandOut * 40;
  const groupScale = 1 - brandOut * 0.12;

  // --- macro fades in only after the brand is gone (82 -> 90) ---
  const macroIn = interpolate(frame, [82, 90], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.3, 0, 0.2, 1),
  });

  // --- roving spotlight (screen space): three deterministic waypoints across
  // the flat section, then locks onto the hero card and rides the push-in.
  const spotEase = Easing.bezier(0.4, 0, 0.3, 1);
  const { V } = useFormat();
  const spotX = interpolate(frame, [86, 90, 98, 104, 110, 130], V ? [25, 25, 72, 35, LOCK_X, 50] : [22, 22, 74, 38, LOCK_X, 50], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: spotEase,
  });
  const spotY = interpolate(frame, [86, 90, 98, 104, 110, 130], V ? [38, 38, 46, 56, V_LOCK_Y, 45] : [34, 34, 48, 58, LOCK_Y, 50], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: spotEase,
  });
  const spotOn = interpolate(frame, [84, 92], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });

  // pool radius: 620 while roving, shrinks to 420 on lock, then tightens
  // through the push-in; a small pulse at the lock moment.
  const poolBase = interpolate(frame, [104, 114, 130], [620, 420, 360], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.4, 0, 0.3, 1),
  });
  const poolPulse = interpolate(frame, [114, 118, 123], [0, 0.06, 0], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const poolRx = poolBase * (1 + poolPulse);
  const poolRy = poolBase * (V ? 1.3 : 0.8) * (1 + poolPulse);
  const vignette = interpolate(frame, [104, 114, 130], [0.12, 0.26, 0.32], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });

  // --- DOF rises through the push-in, then relaxes while the card hovers ---
  const dofStrength = interpolate(frame, [114, 130, 140, 150], [0, 9, 9, 0], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });

  // --- hero card pop-up: rise 130→140, hover 140→194, reseat 194→212 ---
  const rise = interpolate(frame, [130, 140], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: POP_EASE,
  });
  const reseat = interpolate(frame, [194, 212], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: RESEAT_EASE,
  });
  const lift = rise * (1 - reseat);
  const bob = Math.sin(((frame - 140) / 40) * Math.PI * 2) * 4 * lift;
  const z = 110 * lift + bob;
  const landed = frame >= 212;
  const press = interpolate(frame, [208, 211, 212], [1, 0.997, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const S = AZ.shadowRgb;
  const shadow = `0 ${8 * lift}px ${10 + 12 * lift}px rgba(${S},${0.2 * lift}), 0 ${46 * lift}px ${90 * lift}px rgba(${S},${0.26 * lift})`;

  // vacated slot (the real empty-section grid) + breathing teal outline
  const slotVis = Math.min(1, rise * 2) * (1 - reseat);
  const landPulse = interpolate(frame, [208, 212, 216], [0, 1, 0], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const slotEdge = Math.min(1, 0.4 * (1 - reseat)) + landPulse * 0.6;

  // --- perimeter beam: lap 1 fast/bright (142→156), lap 2 slower (162→182) ---
  const beam1Prog = interpolate(frame, [142, 156], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.linear,
  });
  const beam1On = frame >= 141 && frame <= 157;
  const beam2Prog = interpolate(frame, [162, 182], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.4, 0, 0.4, 1),
  });
  const beam2On = frame >= 161 && frame <= 183;
  const beamTrail = interpolate(frame, [182, 194], [0.35, 0], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const bw = CARD.w + 6;
  const bh = CARD.h + 6;

  // --- hi-res hero: the 4x capture crossfades in as the push-in starts ---
  const hiresIn = interpolate(frame, [114, 120], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });

  // --- whole scene dissolves just before the cut -> title card 1 ---
  const outT = interpolate(frame, [duration - 5, duration], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.5, 0, 0.6, 1),
  });
  const rootOpacity = 1 - outT;

  // note geometry: floats in the Free offer's empty band (below its feature
  // list, above its button), so it never sits on top of other copy
  const FREE = layout.pricing.cards[0];
  const NOTE_X = FREE.x + 29;
  const NOTE_Y = 656;

  return (
    <AbsoluteFill style={{ ...DARK_GRID, backgroundColor: paper, opacity: rootOpacity }}>
      {frame >= 84 ? (
        <AbsoluteFill style={{ opacity: macroIn }}>
          <PageCam
            src="textures/live/pricing-full.png"
            pageH={PAGE_H}
            keys={V ? V_CAM_KEYS : CAM_KEYS}
            ease={PUSH_EASE}
            dof={{ focusY: 240, strength: dofStrength }}
            bg={AZ.lightBg}
            plane={PRICING_PLANE}
          >
            {/* rim light along the near (bottom) edge of the tilted plane */}
            <div
              style={{
                position: 'absolute', left: 0, right: 0, bottom: 0, height: 8,
                background: 'rgba(255,255,255,0.85)', filter: 'blur(6px)',
                opacity: 0.6 * Math.min(1, lift + Math.max(0, (frame - 114) / 16)),
                pointerEvents: 'none',
              }}
            />

            <div style={{ transformStyle: 'preserve-3d' }}>
              {/* vacated slot: the real empty section behind the card + teal outline */}
              {slotVis > 0.02 ? (
                <div
                  style={{
                    position: 'absolute', left: CARD.x - 2, top: CARD.y - 2,
                    width: CARD.w + 4, height: CARD.h + 4,
                    backgroundImage: `url(${staticFile('textures/live/pricing-empty.png')})`,
                    backgroundSize: `1920px ${PAGE_H}px`,
                    backgroundPosition: `-${CARD.x - 2}px -${CARD.y - 2}px`,
                    borderRadius: RADIUS,
                    boxShadow: `inset 0 0 26px rgba(8,121,109,${0.14 * slotEdge})`,
                    opacity: slotVis,
                  }}
                >
                  <div
                    style={{
                      position: 'absolute', inset: 0, borderRadius: RADIUS,
                      border: `1.5px solid ${SLOT_TEAL}`, opacity: slotEdge,
                      pointerEvents: 'none',
                    }}
                  />
                </div>
              ) : null}

              {/* the levitating card */}
              <div
                style={{
                  position: 'absolute', left: CARD.x, top: CARD.y,
                  width: CARD.w, height: CARD.h,
                  transform: `translateZ(${z}px) scale(${press})`,
                  transformOrigin: 'center center',
                  transformStyle: 'preserve-3d',
                }}
              >
                <div
                  style={{
                    position: 'absolute', inset: 0, borderRadius: RADIUS,
                    overflow: 'hidden',
                    boxShadow: landed ? 'none' : shadow,
                  }}
                >
                  <Img
                    src={staticFile(`textures/live/${CARD.file}`)}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
                  />
                  {/* 4x capture on top: rasterizes at the enlarged device size under
                      PageCam's layout-level zoom, so the hero reads crisp */}
                  <Img
                    src={staticFile('textures/live/offer-affi-4x.png')}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', opacity: hiresIn }}
                  />
                  {/* top-light sheen, lit from above by the spot */}
                  <div
                    style={{
                      position: 'absolute', inset: 0,
                      background: 'linear-gradient(160deg, rgba(255,255,255,0.16), transparent 42%)',
                      opacity: lift, pointerEvents: 'none',
                    }}
                  />
                </div>
                {/* 1px lit edge */}
                <div
                  style={{
                    position: 'absolute', inset: 0, borderRadius: RADIUS,
                    boxShadow: `inset 0 0 0 1px rgba(138,243,232,${0.45 * lift})`,
                    pointerEvents: 'none',
                  }}
                />

                {(beam1On || beam2On) && lift > 0.4 ? (
                  <svg
                    width={bw}
                    height={bh}
                    viewBox={`0 0 ${bw} ${bh}`}
                    style={{
                      position: 'absolute', left: -3, top: -3, overflow: 'visible',
                      pointerEvents: 'none',
                      opacity: beam1On ? 1 : 0.62,
                      filter: `drop-shadow(0 0 6px ${AMBER}) drop-shadow(0 0 18px rgba(138,243,232,0.55))`,
                    }}
                  >
                    <rect
                      x={2} y={2} width={bw - 4} height={bh - 4} rx={RADIUS} fill="none"
                      stroke={AMBER} strokeWidth={beam1On ? 5 : 3.5} strokeLinecap="round"
                      pathLength={1} strokeDasharray="0.14 1" strokeDashoffset={-(beam1On ? beam1Prog : beam2Prog)}
                    />
                    <rect
                      x={2} y={2} width={bw - 4} height={bh - 4} rx={RADIUS} fill="none"
                      stroke={BEAM_CORE} strokeWidth={beam1On ? 2.5 : 1.75} strokeLinecap="round"
                      pathLength={1} strokeDasharray="0.14 1" strokeDashoffset={-(beam1On ? beam1Prog : beam2Prog)}
                    />
                  </svg>
                ) : null}

                {beamTrail > 0.01 ? (
                  <div
                    style={{
                      position: 'absolute', inset: -3, borderRadius: RADIUS + 3,
                      border: `1.5px solid ${AMBER}`, opacity: beamTrail,
                      pointerEvents: 'none',
                    }}
                  />
                ) : null}
              </div>
            </div>

            {/* Floating note in the Free offer's empty band (below its list,
                above its button), in the site's heading style: Bebas Neue, line 2
                in the light-section teal under a soft marker. No backing slab
                (nothing underneath to hide), low Z so parallax keeps it inside
                the card, and a teal leader line + dot running to the lifted
                Affi Zero card so the copy reads as describing THAT offer. */}
            {frame >= 142 && frame <= 212 ? (() => {
              const noteIn = interpolate(frame, [142, 152], [0, 1], {
                extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.2, 0.75, 0.3, 1),
              });
              const noteOut = interpolate(frame, [198, 208], [1, 0], {
                extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
              });
              const noteVis = noteIn * noteOut;
              const noteZ = 48 + Math.sin(((frame - 142) / 44) * Math.PI * 2) * 3;
              const hl = interpolate(frame, [156, 168], [0, 1], {
                extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.3, 0, 0.2, 1),
              });
              const lead = interpolate(frame, [160, 172], [0, 1], {
                extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.3, 0, 0.2, 1),
              });
              return (
                V ? (
                  <div style={{ transformStyle: 'preserve-3d', pointerEvents: 'none' }}>
                    <div
                      style={{
                        position: 'absolute', left: CARD.x - 40, top: V_NOTE_TOP, width: CARD.w + 80, height: CARD.y - 4 - V_NOTE_TOP,
                        display: 'flex', flexDirection: 'column', alignItems: 'center',
                        transform: `translateZ(${noteZ}px) translateY(${(1 - noteIn) * 26}px)`,
                        opacity: noteVis,
                        filter: `blur(${(1 - noteIn) * 4}px)`,
                      }}
                    >
                      <div style={{ fontFamily: FONT.display, fontSize: noteSize, color: INK, lineHeight: 1.0, textTransform: 'uppercase' }}>
                        {noteLine1}
                      </div>
                      <div style={{ position: 'relative', display: 'inline-block' }}>
                        <div
                          style={{
                            position: 'absolute', left: -6, top: '30%', bottom: '2%',
                            width: `calc(${hl} * (100% + 12px))`,
                            background: 'rgba(138,243,232,0.55)',
                            borderRadius: 3,
                          }}
                        />
                        <div style={{ position: 'relative', fontFamily: FONT.display, fontSize: noteSize, color: AZ.lightAccent, lineHeight: 1.0, textTransform: 'uppercase' }}>
                          {noteLine2}
                        </div>
                      </div>
                      {/* leader: drops from the words to the card's top edge */}
                      <div style={{ flex: 1, marginTop: 8, display: 'flex', flexDirection: 'column', alignItems: 'center', transformOrigin: 'center top', transform: `scaleY(${lead})` }}>
                        <div style={{ flex: 1, width: 3, borderRadius: 2, background: AZ.lightAccent }} />
                        <div style={{ width: 12, height: 12, borderRadius: 6, background: AZ.lightAccent, boxShadow: '0 0 0 4px rgba(138,243,232,0.6)' }} />
                      </div>
                    </div>
                  </div>
                ) : (
                <div style={{ transformStyle: 'preserve-3d', pointerEvents: 'none' }}>
                  <div
                    style={{
                      position: 'absolute', left: NOTE_X, top: NOTE_Y, width: CARD.x - 10 - NOTE_X,
                      transform: `translateZ(${noteZ}px) translateY(${(1 - noteIn) * 26}px)`,
                      opacity: noteVis,
                      filter: `blur(${(1 - noteIn) * 4}px)`,
                    }}
                  >
                    <div style={{ fontFamily: FONT.display, fontSize: noteSize, color: INK, lineHeight: 1.0, textTransform: 'uppercase' }}>
                      {noteLine1}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <div style={{ position: 'relative', display: 'inline-block', flexShrink: 0 }}>
                        <div
                          style={{
                            position: 'absolute', left: -6, top: '30%', bottom: '2%',
                            width: `calc(${hl} * (100% + 12px))`,
                            background: 'rgba(138,243,232,0.55)',
                            borderRadius: 3,
                          }}
                        />
                        <div style={{ position: 'relative', fontFamily: FONT.display, fontSize: noteSize, color: AZ.lightAccent, lineHeight: 1.0, textTransform: 'uppercase' }}>
                          {noteLine2}
                        </div>
                      </div>
                      {/* leader: draws left→right from the words to the card edge */}
                      <div style={{ flex: 1, marginLeft: 14, display: 'flex', alignItems: 'center', transformOrigin: 'left center', transform: `scaleX(${lead})` }}>
                        <div style={{ flex: 1, height: 3, borderRadius: 2, background: AZ.lightAccent }} />
                        <div style={{ width: 12, height: 12, borderRadius: 6, background: AZ.lightAccent, boxShadow: '0 0 0 4px rgba(138,243,232,0.6)' }} />
                      </div>
                    </div>
                  </div>
                </div>
                )
              );
            })() : null}
          </PageCam>

          {/* roving / locking spotlight: neutral white pool + green-black dim outside */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(${poolRx}px ${poolRy}px at ${spotX}% ${spotY}%, rgba(255,255,255,0.07), rgba(255,255,255,0.02) 45%, rgba(${AZ.shadowRgb},${vignette * spotOn}) 100%)`,
              pointerEvents: 'none',
              opacity: spotOn,
            }}
          />
          <AbsoluteFill
            style={{
              background: `radial-gradient(300px 220px at ${spotX - 6}% ${spotY + 10}%, rgba(235,255,251,0.16), transparent 70%)`,
              pointerEvents: 'none',
              opacity: spotOn * 0.7 * interpolate(frame, [110, 124], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
            }}
          />
        </AbsoluteFill>
      ) : null}

      {/* brand group: crosshair + wordmark + kicker on the dark hero grid */}
      {brandOpacity > 0 ? (
        <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', pointerEvents: 'none', opacity: brandOpacity }}>
          <div
            style={{
              textAlign: 'center',
              transform: `translateY(${groupY}px) scale(${groupScale})`,
              transformOrigin: 'center center',
            }}
          >
            <svg
              width={64}
              height={64}
              viewBox="0 0 64 64"
              style={{ display: 'block', margin: '0 auto 30px', opacity: crossFade }}
            >
              <line
                x1={32} y1={2} x2={32} y2={62}
                stroke={AMBER} strokeWidth={5} strokeLinecap="round"
                pathLength={100} strokeDasharray={100} strokeDashoffset={vDraw}
              />
              <line
                x1={2} y1={32} x2={62} y2={32}
                stroke={AMBER} strokeWidth={5} strokeLinecap="round"
                pathLength={100} strokeDasharray={100} strokeDashoffset={hDraw}
              />
            </svg>

            {/* wordmark: Montserrat 800 as in the site footer, glyph-by-glyph press-in */}
            <div
              style={{
                fontFamily: FONT.brand, fontSize: wordmarkSize, fontWeight: 800, color: AZ.text,
                letterSpacing: '-0.035em', lineHeight: 1, whiteSpace: 'pre',
                display: 'inline-flex', alignItems: 'flex-end',
              }}
            >
              {WORDMARK.split('').map((ch, i) => {
                const delay = 10 + i * 3;
                const t = interpolate(frame, [delay, delay + 12], [0, 1], {
                  extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
                  easing: Easing.bezier(0.2, 0.7, 0.25, 1),
                });
                const glintCenter = delay + 12;
                const glint = interpolate(frame, [glintCenter - 4, glintCenter, glintCenter + 4], [0, 1, 0], {
                  extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
                });
                return (
                  <span
                    key={i}
                    style={{
                      position: 'relative',
                      display: 'inline-block',
                      opacity: t,
                      transform: `scale(${1.6 - 0.6 * t})`,
                      transformOrigin: 'center bottom',
                      filter: `blur(${(1 - t) * 6}px)`,
                    }}
                  >
                    {ch === ' ' ? ' ' : ch}
                    <span
                      style={{
                        position: 'absolute', left: '50%', bottom: -8,
                        transform: 'translateX(-50%)',
                        width: `${glint * 100}%`, height: 3,
                        background: AMBER, opacity: glint, borderRadius: 2,
                      }}
                    />
                  </span>
                );
              })}
            </div>

            <div
              style={{
                fontFamily: FONT.sans, fontWeight: 600, fontSize: kickerSize, letterSpacing: '0.22em', color: INK2,
                marginTop: 30, textTransform: 'uppercase', height: 40,
                display: 'flex', justifyContent: 'center', alignItems: 'center',
              }}
            >
              <span style={{ whiteSpace: 'pre' }}>{KICKER.slice(0, kickChars)}</span>
              <span
                style={{
                  display: 'inline-block', width: 16, height: 32, marginLeft: 8,
                  background: AMBER, opacity: cursorOn ? 0.9 : 0,
                }}
              />
            </div>
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
