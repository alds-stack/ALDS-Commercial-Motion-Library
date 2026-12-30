import React, { useId } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import type { AldsCardDef, PropField } from "../types";
import { ALDS_FPS, clamp01 } from "../motion";
import { useFrameBox } from "../layout";
import { resolveColor } from "../brand";
import { num, useBrand } from "../ui";
import { zoomAt, zoomFields } from "../camera";
import { rnd } from "../noise";

/**
 * Impact Splash FX: the light and water of a product "hit", drawn as a transparent layer for the track above
 * the product. At `hitAt` a flash blooms from the product, an anamorphic lens streak crosses the frame and
 * water droplets burst toward the camera (they grow, stretch with their speed and go out of focus as they
 * come close). Later, star glints catch on the product's rim, one after another.
 *
 * The glints sit on a product box (centre and size as measured at zoom 1). The layer takes the same zoom
 * move as Label-Wrap Pack Shot and Water Drip, so the glints stay on the rim while the camera zooms. The
 * flash and streak are lens effects and stay screen-sized; the droplets leave the product face, so their
 * spread follows the zoom but their size does not. alds/scripts/build-sfx.py reads `hitAt` and the glint
 * timing from this clip to time its sounds.
 *
 * A pure function of the frame and the props (hash noise, never Math.random), so preview and render
 * match frame for frame. SVG only; no WebGL, no blend modes (Workbench layers are composited normally).
 */
export const IMPACT_FX_DUR = 75;

const g = { timing: "Timing", place: "Product box", look: "Look", glints: "Glints", camera: "Camera" };

export const IMPACT_FX_SCHEMA: PropField[] = [
  { type: "slider", key: "hitAt", label: "Hit at", default: 0.3, min: 0, max: 10, step: 0.05, unit: "s", group: g.timing },

  { type: "slider", key: "cx", label: "Centre X", default: 50, min: 0, max: 100, step: 0.5, unit: "%", group: g.place },
  { type: "slider", key: "cy", label: "Centre Y", default: 45, min: 0, max: 100, step: 0.5, unit: "%", group: g.place },
  { type: "slider", key: "boxW", label: "Width at zoom 1", default: 46, min: 5, max: 100, step: 0.5, unit: "%", group: g.place },
  { type: "slider", key: "boxH", label: "Height at zoom 1", default: 50, min: 5, max: 100, step: 0.5, unit: "%", group: g.place },

  { type: "brandColor", key: "light", label: "Light colour", default: "text", group: g.look },
  { type: "brandColor", key: "tint", label: "Tint colour", default: "accent", group: g.look },
  { type: "slider", key: "flash", label: "Flash", default: 0.5, min: 0, max: 1, step: 0.05, group: g.look },
  { type: "slider", key: "streak", label: "Lens streak", default: 0.7, min: 0, max: 1, step: 0.05, group: g.look },
  { type: "slider", key: "droplets", label: "Splash droplets", default: 34, min: 0, max: 80, step: 1, group: g.look },
  { type: "slider", key: "dropSize", label: "Droplet size", default: 1, min: 0.5, max: 2, step: 0.05, unit: "×", group: g.look },
  { type: "slider", key: "seed", label: "Variation", default: 1, min: 1, max: 50, step: 1, group: g.look },

  { type: "slider", key: "glints", label: "Glints", default: 3, min: 0, max: 6, step: 1, group: g.glints },
  { type: "slider", key: "glintDelay", label: "First glint after the hit", default: 1.05, min: 0, max: 5, step: 0.05, unit: "s", group: g.glints },
  { type: "slider", key: "glintGap", label: "Time between glints", default: 0.27, min: 0.05, max: 2, step: 0.01, unit: "s", group: g.glints },
  { type: "slider", key: "glintSize", label: "Glint size", default: 1, min: 0.3, max: 2.5, step: 0.05, unit: "×", group: g.glints },

  // the same zoom move as Label-Wrap Pack Shot: copy the product clip's values so the glints stay on its rim
  ...zoomFields(g.camera, { amount: 1.4 }),
];

// ———————————————————————————————————————— props ————————————————————————————————————————

type Props = Record<string, unknown>;
const FIELDS = new Map<string, PropField>(IMPACT_FX_SCHEMA.map((f) => [f.key, f]));

/** Slider value clamped to the schema range (anything that is not a finite number falls back to the default). */
const slider = (p: Props, key: string) => {
  const f = FIELDS.get(key);
  if (f?.type !== "slider") return 0;
  return Math.min(f.max, Math.max(f.min, num(p[key], f.default)));
};
/** Select value that is one of the schema options, else the default. */
const choice = (p: Props, key: string) => {
  const f = FIELDS.get(key);
  if (f?.type !== "select") return "";
  return f.options.some((o) => o.value === p[key]) ? (p[key] as string) : f.default;
};

// ———————————————————————————————————————— timing ————————————————————————————————————————

const TAU = Math.PI * 2;
const K_DROP = 21;
const K_GLINT = 22;
/** How long each part lasts after the hit (s). */
const FLASH_TAU = 0.09;
const STREAK_TAU = 0.24;
const GLINT_LIFE = 0.42;
const GLINT_RISE = 0.1; // share of the life spent lighting up

/** Where the glints catch, as offsets in product-box units from its centre: a can's lid rim and edges first. */
const GLINT_ANCHORS: [number, number][] = [
  [-0.4, -0.44],
  [0.47, -0.08],
  [0.2, -0.49],
  [-0.47, 0.24],
  [0.33, 0.47],
  [0.02, -0.5],
];

/** Glint i starts at hitAt + glintDelay + i × glintGap (the sound script uses the same rule). */
export const glintTimes = (p: Props): number[] => {
  const n = Math.round(slider(p, "glints"));
  return Array.from({ length: n }, (_, i) => slider(p, "hitAt") + slider(p, "glintDelay") + i * slider(p, "glintGap"));
};

interface Drop {
  /** sideways start offset and speed, in units of half the frame's short side at depth 1 */
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  /** depth speed toward the lens (depth 1 → 0) per second */
  vz: number;
  /** radius at depth 1 (px) */
  r0: number;
}

/** A four-point sparkle with curved, tapering arms. */
const sparkle = (len: number, waist: number) => {
  const h = len * 0.82;
  return `M${len},0 Q${waist},${waist} 0,${h} Q${-waist},${waist} ${-len},0 Q${-waist},${-waist} 0,${-h} Q${waist},${-waist} ${len},0Z`;
};

// ———————————————————————————————————————— component ————————————————————————————————————————

export const ImpactFx: React.FC<Props> = (p) => {
  const brand = useBrand(p.brand);
  const { width: W, height: H, u } = useFrameBox();
  const frame = useCurrentFrame();
  const t = frame / ALDS_FPS;
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const clipSec = Math.max(1, num(p.duration, IMPACT_FX_DUR)) / ALDS_FPS;
  const light = resolveColor(p.light, brand, "text");
  const tint = resolveColor(p.tint, brand, "accent");
  const hitAt = slider(p, "hitAt");
  const cx = (slider(p, "cx") / 100) * W;
  const cy = (slider(p, "cy") / 100) * H;
  const bw = (slider(p, "boxW") / 100) * W;
  const bh = (slider(p, "boxH") / 100) * H;
  const seed = slider(p, "seed");
  const zoom = zoomAt({ move: choice(p, "zoomMove"), amount: slider(p, "zoomAmount"), peak: slider(p, "zoomPeak"), hold: slider(p, "zoomHold") }, t, clipSec);
  const since = t - hitAt;

  // —— flash and lens streak ——
  const flash = since >= 0 ? slider(p, "flash") * Math.exp(-since / FLASH_TAU) : 0;
  const streak = since >= 0 ? slider(p, "streak") * Math.exp(-since / STREAK_TAU) : 0;
  const streakLen = W * (0.55 + 0.95 * (1 - Math.exp(-Math.max(0, since) / 0.16)));

  // —— droplets bursting toward the camera ——
  // Each drop leaves the product face (depth 1) and flies at the lens: on screen it accelerates outward
  // from the centre and grows as its depth falls (perspective), streaks with its speed (a 1/60 s shutter)
  // and goes out of focus when it gets close.
  const drops: React.ReactNode[] = [];
  const size = slider(p, "dropSize");
  const nDrops = Math.round(slider(p, "droplets"));
  const reach = Math.max(W, H);
  const lens = 0.5 * Math.min(W, H) * zoom; // px per unit of sideways offset at depth 1
  const onScreen = (d: Drop, s: number) => {
    const z = Math.max(0.12, 1 - d.vz * s);
    return { x: cx + ((d.x0 + d.vx * s) / z) * lens, y: cy + ((d.y0 + d.vy * s + 0.5 * 0.9 * s * s) / z) * lens, z };
  };
  for (let i = 0; i < nDrops && since >= 0; i++) {
    const R = (k: number) => rnd(seed, K_DROP, i, k);
    const ang = TAU * R(1);
    const spread = 0.3 + 0.6 * R(2);
    const d: Drop = {
      x0: 0.44 * (R(3) - 0.5),
      y0: 0.5 * (R(4) - 0.5),
      vx: Math.cos(ang) * spread,
      vy: Math.sin(ang) * spread - 0.25, // a splash throws up a little
      vz: 0.8 + 1.2 * R(5),
      r0: (4 + 9 * R(6) * R(6)) * u * size,
    };
    const age = since - 0.03 * R(7);
    const life = 0.55 + 0.4 * R(8);
    if (age <= 0 || age >= life) continue;
    const now = onScreen(d, age);
    const prev = onScreen(d, Math.max(0, age - 1 / 60));
    const r = d.r0 / now.z;
    if (now.x < -4 * r || now.x > W + 4 * r || now.y < -4 * r || now.y > H + 4 * r) continue;
    const dx = now.x - prev.x;
    const dy = now.y - prev.y;
    const streakLen = Math.min(Math.hypot(dx, dy), r * 9);
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    const close = clamp01((0.55 - now.z) / 0.35); // 0 far … 1 right at the lens
    const a = clamp01(age / 0.03) * (1 - clamp01((age / life - 0.6) / 0.4)) * (1 - 0.55 * close);
    const blur = close > 0.66 ? 2 : close > 0.25 ? 1 : 0;
    const mx = now.x - dx / 2;
    const my = now.y - dy / 2;
    drops.push(
      <g key={`d-${i}`} opacity={a} filter={blur ? `url(#${id}-blur${blur})` : undefined}>
        {/* the drop smeared along its path, brightest at its head */}
        <ellipse
          cx={mx}
          cy={my}
          rx={r + streakLen / 2}
          ry={r}
          transform={`rotate(${deg.toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)})`}
          fill={`url(#${id}-drop)`}
        />
        {/* the light caught on its front */}
        <circle cx={now.x - 0.22 * r} cy={now.y - 0.28 * r} r={Math.max(0.8 * u, 0.36 * r)} fill={light} fillOpacity={0.9 - 0.5 * close} />
      </g>,
    );
  }

  // —— glints on the product rim (they follow the camera zoom) ——
  const glints: React.ReactNode[] = [];
  const glintSize = slider(p, "glintSize");
  glintTimes(p).forEach((at, i) => {
    const age = t - at;
    if (age < -1e-6 || age > GLINT_LIFE) return;
    // lights up within one frame (its sound lands one frame after `at`), then fades
    const q = Math.max(0, age) / GLINT_LIFE;
    const env = q < GLINT_RISE ? Math.sin((q / GLINT_RISE) * (Math.PI / 2)) : Math.pow(1 - (q - GLINT_RISE) / (1 - GLINT_RISE), 1.6);
    const [ax, ay] = GLINT_ANCHORS[i % GLINT_ANCHORS.length];
    const jx = (rnd(seed, K_GLINT, i, 0) - 0.5) * 0.04;
    const jy = (rnd(seed, K_GLINT, i, 1) - 0.5) * 0.03;
    const gx = cx + (ax + jx) * bw * zoom;
    const gy = cy + (ay + jy) * bh * zoom;
    const len = 120 * u * glintSize * (0.8 + 0.4 * rnd(seed, K_GLINT, i, 2)) * (0.4 + 0.6 * env);
    const spin = -10 + 28 * q;
    glints.push(
      <g key={`g-${i}`} transform={`translate(${gx.toFixed(2)} ${gy.toFixed(2)}) rotate(${spin.toFixed(2)})`} opacity={env}>
        <circle r={len * 0.42} fill={`url(#${id}-halo)`} />
        <path d={sparkle(len * 0.5, len * 0.022)} fill={`url(#${id}-ray)`} fillOpacity={0.6} transform="rotate(45)" />
        <path d={sparkle(len, len * 0.03)} fill={`url(#${id}-ray)`} />
        <circle r={len * 0.045} fill={light} />
      </g>,
    );
  });

  if (flash < 0.004 && streak < 0.004 && !drops.length && !glints.length) return <AbsoluteFill style={{ pointerEvents: "none" }} />;

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <radialGradient id={`${id}-flash`} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r={reach * 0.62}>
            <stop offset="0" stopColor={light} stopOpacity={Math.min(1, 0.62 * flash)} />
            <stop offset="0.3" stopColor={tint} stopOpacity={Math.min(1, 0.26 * flash)} />
            <stop offset="1" stopColor={tint} stopOpacity={0} />
          </radialGradient>
          <linearGradient id={`${id}-streak`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={light} stopOpacity={0} />
            <stop offset="0.5" stopColor={light} stopOpacity={1} />
            <stop offset="1" stopColor={light} stopOpacity={0} />
          </linearGradient>
          <radialGradient id={`${id}-streakGlow`}>
            <stop offset="0" stopColor={tint} stopOpacity={0.55} />
            <stop offset="1" stopColor={tint} stopOpacity={0} />
          </radialGradient>
          <linearGradient id={`${id}-drop`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={tint} stopOpacity={0} />
            <stop offset="0.45" stopColor={tint} stopOpacity={0.28} />
            <stop offset="0.82" stopColor={light} stopOpacity={0.75} />
            <stop offset="1" stopColor={light} stopOpacity={0.95} />
          </linearGradient>
          <radialGradient id={`${id}-ray`}>
            <stop offset="0" stopColor={light} stopOpacity={1} />
            <stop offset="0.22" stopColor={light} stopOpacity={0.85} />
            <stop offset="1" stopColor={light} stopOpacity={0} />
          </radialGradient>
          <radialGradient id={`${id}-halo`}>
            <stop offset="0" stopColor={light} stopOpacity={0.8} />
            <stop offset="0.18" stopColor={light} stopOpacity={0.3} />
            <stop offset="0.5" stopColor={tint} stopOpacity={0.1} />
            <stop offset="1" stopColor={tint} stopOpacity={0} />
          </radialGradient>
          <filter id={`${id}-blur1`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={3 * u} />
          </filter>
          <filter id={`${id}-blur2`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={8 * u} />
          </filter>
        </defs>
        {flash >= 0.004 && <rect width={W} height={H} fill={`url(#${id}-flash)`} />}
        {streak >= 0.004 && (
          <g opacity={streak}>
            <ellipse cx={cx} cy={cy} rx={streakLen * 0.62} ry={46 * u} fill={`url(#${id}-streakGlow)`} />
            <ellipse cx={cx} cy={cy} rx={streakLen / 2} ry={3.2 * u} fill={`url(#${id}-streak)`} />
            <ellipse cx={cx} cy={cy} rx={streakLen * 0.22} ry={1.4 * u} fill={light} />
          </g>
        )}
        {drops}
        {glints}
      </svg>
    </AbsoluteFill>
  );
};

export const impactFxCard: AldsCardDef = {
  id: "alds-fx-impact-splash",
  name: "Impact Splash FX",
  category: "ALDS · Effect",
  durationInFrames: IMPACT_FX_DUR,
  // the thumbnail rests inside the splash; the default 45% frame falls in the pause before the first glint
  posterFrame: 13,
  width: 1080,
  height: 1920,
  component: ImpactFx,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary:
    "Transparent hit effect for the track above a product: a flash, an anamorphic lens streak and droplets bursting toward the camera at the hit, then star glints on the product's rim. Set the hit time, the product box and the product clip's zoom move.",
  alds: {
    category: "effect",
    tags: ["effect", "impact", "hit", "flash", "lens streak", "splash", "water", "droplets", "glint", "sparkle", "drink"],
    formats: ["9:16", "4:5", "16:9", "1:1"],
    overlay: true,
  },
  schema: IMPACT_FX_SCHEMA,
};
