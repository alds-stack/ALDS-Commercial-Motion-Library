import { useVisualTheme, sceneDefaults } from '../../themes/visual-theme';
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, Easing } from 'remotion';
import { PageCam, CamKey } from './PageCam';
import { AIFL_SHOTS } from '../Main';
import layout from '../live-layout.json';
import { AZ, FONT, useFormat, useSiteFonts } from '../brand';

/** Context-level defaults (copy / sizes / palette), editable per clip in the workbench. */
export const SCENE_OUTRO_DEFAULTS = {
  wordmark: 'AIZERO',
  wordmarkSize: 176,
  tagline: 'aizero.pages.dev',
  taglineSize: 44,
  ink: AZ.text,
  amber: AZ.accent,
  muted: AZ.muted,
};
type SceneOutroProps = Partial<typeof SCENE_OUTRO_DEFAULTS>;
const HERO_H = layout.hero.pageH;

// real overshoot on landing
const FLY_EASE = Easing.bezier(0.34, 1.4, 0.44, 1);
const CRANE_EASE = Easing.bezier(0.3, 0, 0.2, 1);

/** One member of the group photo: a real site element flying in from
 * off-screen to its settled pose around the wordmark. Sizes in CSS px. */
type FlyEl = {
  key: string; file: string; w: number; h: number; cx: number; cy: number;
  scale: number; rot: number; dx: number; dy: number; radius: number; cue: number;
};

const P = layout.pricing.cards;
const S = layout.starthere.cards;
const W = layout.workflow;
const G = layout.getstarted;
// render order = cue order, so later arrivals stack on top
const ELS: FlyEl[] = [
  { key: 'nav', file: 'nav.png', w: layout.nav.w, h: layout.nav.h, cx: 960, cy: 74, scale: 1.15, rot: 0, dx: 0, dy: -120, radius: 11, cue: 4 },
  { key: 'affi', file: 'offer-affi-4x.png', w: P[1].w, h: P[1].h, cx: 300, cy: 430, scale: 0.62, rot: -5, dx: -500, dy: 0, radius: 16, cue: 7 },
  { key: 'start1', file: 'start1.png', w: S[0].w, h: S[0].h, cx: 1630, cy: 410, scale: 0.6, rot: 4, dx: 500, dy: 0, radius: 28, cue: 10 },
  { key: 'panel', file: 'wpanel.png', w: W.panel.w, h: W.panel.h, cx: 1490, cy: 822, scale: 0.5, rot: -3, dx: 450, dy: 260, radius: 8, cue: 13 },
  { key: 'free', file: 'offer-free.png', w: P[0].w, h: P[0].h, cx: 250, cy: 826, scale: 0.5, rot: 3, dx: -400, dy: 300, radius: 16, cue: 16 },
  { key: 'opt1', file: 'opt1.png', w: G.options[0].w, h: G.options[0].h, cx: 660, cy: 962, scale: 1.0, rot: 2, dx: 0, dy: 320, radius: 10, cue: 19 },
  { key: 'wtab1', file: 'wtab1.png', w: W.tabs[0].w, h: W.tabs[0].h, cx: 640, cy: 206, scale: 0.95, rot: -2, dx: 0, dy: -240, radius: W.tabs[0].r, cue: 22 },
  { key: 'download', file: 'btn-download.png', w: G.button.w, h: G.button.h, cx: 1500, cy: 978, scale: 0.95, rot: -2, dx: 380, dy: 0, radius: 10, cue: 25 },
  { key: 'buy', file: 'btn-affi.png', w: layout.pricing.affiBtn.w, h: layout.pricing.affiBtn.h, cx: 1590, cy: 168, scale: 1.0, rot: 2.5, dx: 360, dy: -200, radius: 10, cue: 28 },
];

// 9:16 arrangement: the photo frames the centred wordmark from above (nav, offers,
// tab, buy button) and below (workflow panel, free offer, bundle option, download)
const ELS_V: FlyEl[] = [
  { ...ELS[0], cx: 540, cy: 262, scale: 1.35, dx: 0, dy: -200 },
  { ...ELS[1], cx: 250, cy: 560, scale: 0.6, dx: -500, dy: 0 },
  { ...ELS[2], cx: 830, cy: 548, scale: 0.6, dx: 500, dy: 0 },
  { ...ELS[3], cx: 540, cy: 1262, scale: 0.78, rot: -2, dx: 0, dy: 500 },
  { ...ELS[4], cx: 228, cy: 1440, scale: 0.42, dx: -400, dy: 300 },
  { ...ELS[5], cx: 735, cy: 1420, scale: 1.0, dx: 400, dy: 300 },
  { ...ELS[6], cx: 540, cy: 420, scale: 1.0, dx: 0, dy: -260 },
  { ...ELS[7], cx: 735, cy: 1505, scale: 0.95, dx: 380, dy: 0 },
  { ...ELS[8], cx: 540, cy: 698, scale: 1.0, dx: 0, dy: -300 },
];

// 20 teal dust motes, all parameters index-derived (deterministic)
const DUST = Array.from({ length: 20 }, (_, i) => ({
  x: i * 439 + 137, // folded into the frame (x % W, y0 % H) at render: 16:9 unchanged
  y0: i * 613 + 271,
  rise: 0.3 + (i % 5) * 0.11,
  swayAmp: 9 + (i % 4) * 5,
  swayFreq: 0.022 + (i % 3) * 0.008,
  phase: (i * 0.83) % (Math.PI * 2),
  size: 2 + (i % 3) * 0.5,
  opacity: 0.12 + ((i * 7) % 5) * 0.04,
}));

/** Sign-off as a "group photo": real elements from every shot fly in from
 * off-screen in staggered beats and settle in an arc; then the AIZERO wordmark
 * presses in while the assembled elements recede slightly. Crane-in camera on
 * the photo layer, ghost trails + teal landing glows, a stage light behind the
 * wordmark, dust and a single opening light sweep for atmosphere. */
export const SceneOutroLive: React.FC<SceneOutroProps> = (props) => {
  useSiteFonts();
  const theme = useVisualTheme();
  const { wordmark, wordmarkSize, tagline, taglineSize, ink, amber, muted } = { ...sceneDefaults(theme, 'outro', SCENE_OUTRO_DEFAULTS), ...props };
  const LETTERS = wordmark.split('');
  const frame = useCurrentFrame();
  const duration = AIFL_SHOTS.outro.duration;
  const { W, H, V } = useFormat();
  const els = V ? ELS_V : ELS;

  const blur = interpolate(frame, [0, 24], [0, 14], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.4, 0, 0.4, 1),
  });
  const rule = interpolate(frame, [58, 70], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.3, 0, 0.2, 1),
  });
  const tag = interpolate(frame, [68, 80], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const fadeOut = interpolate(frame, [duration - 12, duration], [1, 0], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const recede = interpolate(frame, [42, 50], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const craneT = interpolate(frame, [0, 40], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: CRANE_EASE,
  });
  const pushT = interpolate(frame, [40, duration], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const camScale = 1.06 - 0.06 * craneT + 0.035 * pushT;
  const camTilt = 4 * (1 - craneT);

  const sweepX = interpolate(frame, [2, 14], [-700, 2020], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.4, 0, 0.6, 1),
  });
  const sweepOpacity = interpolate(frame, [2, 5, 11, 14], [0, 0.1, 0.1, 0], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const stageLight = interpolate(frame, [42, 50, 58], [0, 0.5, 0.25], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const vignette = interpolate(frame, [42, 54], [0, 0.35], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const ruleExt = interpolate(frame, [58, 66], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.3, 0, 0.2, 1),
  });
  const ruleExtFade = interpolate(frame, [66, 72], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const wordSpacing = interpolate(frame, [62, 66], [-0.045, -0.03], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.3, 0, 0.2, 1),
  });

  // 9:16: the hero is scaled to the frame height (its centre column fills the frame)
  const CAM: CamKey[] = [{ frame: 0, cx: 960, cy: 540, zoom: V ? H / 1080 : 1.0 }];

  return (
    <AbsoluteFill style={{ opacity: fadeOut, backgroundColor: AZ.bg }}>
      <AbsoluteFill
        style={{
          transform: `perspective(1400px) rotateX(${camTilt}deg) scale(${camScale})`,
          transformOrigin: '50% 45%',
        }}
      >
        {/* the site hero, defocused, as the backdrop */}
        <PageCam src="textures/live/hero-full.png" pageH={HERO_H} keys={CAM} blur={blur} saturate={0.9} bg={AZ.bg} />
        {/* dark scrim: keeps the centre clean for the white wordmark */}
        <AbsoluteFill style={{ background: `radial-gradient(${V ? '900px 1300px' : '1200px 800px'} at 50% 48%, rgba(5,5,5,0.93), rgba(5,5,5,0.7) 60%, rgba(5,5,5,0.52))`, pointerEvents: 'none' }} />

        <AbsoluteFill style={{ pointerEvents: 'none' }}>
          {els.map((el) => {
            if (frame < el.cue) return null;
            const t = interpolate(frame, [el.cue, el.cue + 12], [0, 1], {
              extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: FLY_EASE,
            });
            const opacity = interpolate(frame, [el.cue, el.cue + 3], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
            const x = el.dx * (1 - t);
            const y = el.dy * (1 - t);
            const rot = el.rot * (2 - t);
            const scale = el.scale * (1.12 - 0.12 * t);
            const air = Math.max(0, 1 - t);
            const shadow = `0 ${10 + 26 * air}px ${24 + 46 * air}px rgba(0,0,0,${0.45 + 0.15 * air}), 0 2px 6px rgba(0,0,0,.3)`;
            const settledOpacity = opacity * (1 - 0.22 * recede);
            const saturate = 1 - 0.1 * recede;
            const linT = interpolate(frame, [el.cue, el.cue + 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
            const showGhost = linT > 0.05 && linT < 0.95;
            const glow = interpolate(frame, [el.cue + 12, el.cue + 18], [0.3, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
            const showGlow = frame >= el.cue + 12 && frame < el.cue + 18;
            const glowR = el.w * el.scale * 0.5;
            const src = staticFile(`textures/live/${el.file}`);
            const box = { position: 'absolute' as const, left: el.cx - el.w / 2, top: el.cy - el.h / 2, width: el.w, height: el.h, transformOrigin: 'center center', borderRadius: el.radius, overflow: 'hidden' as const };

            return (
              <div key={el.key}>
                {showGhost ? (
                  <div style={{ ...box, transform: `translate(${x + el.dx * 0.08}px, ${y + el.dy * 0.08}px) rotate(${rot}deg) scale(${scale})`, opacity: 0.2 * Math.max(0, 1 - linT), filter: 'blur(8px)' }}>
                    <Img src={src} style={{ position: 'absolute', inset: 0, width: el.w, height: el.h, display: 'block' }} />
                  </div>
                ) : null}
                <div style={{ ...box, transform: `translate(${x}px, ${y}px) rotate(${rot}deg) scale(${scale})`, boxShadow: shadow, opacity: settledOpacity, filter: `saturate(${saturate})` }}>
                  <Img src={src} style={{ position: 'absolute', inset: 0, width: el.w, height: el.h, display: 'block' }} />
                </div>
                {showGlow ? (
                  <div
                    style={{
                      position: 'absolute', left: el.cx - glowR, top: el.cy - glowR, width: glowR * 2, height: glowR * 2,
                      borderRadius: '50%',
                      background: 'radial-gradient(circle, rgba(32,214,199,0.75), rgba(32,214,199,0) 70%)',
                      opacity: glow, mixBlendMode: 'screen',
                    }}
                  />
                ) : null}
              </div>
            );
          })}
        </AbsoluteFill>
      </AbsoluteFill>

      {/* atmosphere: teal dust drifting up in front of the group photo */}
      <AbsoluteFill style={{ pointerEvents: 'none' }}>
        {DUST.map((d, i) => {
          const y = (((d.y0 % H - frame * d.rise) % H) + H) % H;
          const x = (d.x % W) + Math.sin(frame * d.swayFreq + d.phase) * d.swayAmp;
          return (
            <div key={i} style={{ position: 'absolute', left: x, top: y, width: d.size, height: d.size, borderRadius: '50%', background: AZ.accentSoft, opacity: d.opacity }} />
          );
        })}
      </AbsoluteFill>

      {sweepOpacity > 0 ? (
        <AbsoluteFill style={{ pointerEvents: 'none', mixBlendMode: 'screen' }}>
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: sweepX - 300, width: 600, background: 'linear-gradient(90deg, rgba(235,255,251,0), rgba(235,255,251,1) 50%, rgba(235,255,251,0))', opacity: sweepOpacity }} />
        </AbsoluteFill>
      ) : null}

      {stageLight > 0 ? (
        <AbsoluteFill
          style={{
            pointerEvents: 'none',
            background: `radial-gradient(${V ? '600px 420px' : '720px 380px'} at ${W / 2}px ${V ? H * 0.485 : 480}px, rgba(32,214,199,0.28), rgba(32,214,199,0.09) 55%, rgba(32,214,199,0) 76%)`,
            opacity: stageLight,
          }}
        />
      ) : null}

      {vignette > 0 ? (
        <AbsoluteFill style={{ pointerEvents: 'none', background: `radial-gradient(${V ? '900px 1500px' : '1400px 900px'} at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.8) 100%)`, opacity: vignette }} />
      ) : null}

      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', pointerEvents: 'none' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontFamily: FONT.brand, fontSize: wordmarkSize, fontWeight: 800, color: ink, letterSpacing: `${wordSpacing}em`, lineHeight: 1, display: 'flex', justifyContent: 'center' }}>
            {LETTERS.map((ch, i) => {
              const delay = Math.round(42 + i * 1.8);
              const t = interpolate(frame, [delay, delay + 8], [0, 1], {
                extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.2, 0.75, 0.3, 1),
              });
              return (
                <span key={i} style={{ opacity: t, transform: `translateY(${(1 - t) * 28}px) scale(${1.35 - 0.35 * t})`, filter: `blur(${(1 - t) * 8}px)`, display: 'inline-block', whiteSpace: 'pre' }}>
                  {ch}
                </span>
              );
            })}
          </div>
          <div style={{ position: 'relative', height: 6, width: 260, margin: '38px auto 0' }}>
            <div style={{ position: 'absolute', inset: 0, borderRadius: 3, background: amber, transform: `scaleX(${rule})` }} />
            {ruleExt > 0 && ruleExtFade > 0 ? (
              <>
                <div style={{ position: 'absolute', top: 2.5, height: 1, right: '100%', width: 190 * ruleExt, background: amber, opacity: ruleExtFade }} />
                <div style={{ position: 'absolute', top: 2.5, height: 1, left: '100%', width: 190 * ruleExt, background: amber, opacity: ruleExtFade }} />
              </>
            ) : null}
          </div>
          <div style={{ fontFamily: FONT.sans, fontWeight: 600, fontSize: taglineSize, letterSpacing: '0.16em', color: muted, marginTop: 34, opacity: tag, textTransform: 'uppercase' }}>
            {tagline}
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
