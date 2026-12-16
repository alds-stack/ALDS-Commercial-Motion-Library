import React, { useId, useMemo } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import type { AldsCardDef, PropField } from "../types";
import { ALDS_FPS, EASE, clamp01 } from "../motion";
import { useFrameBox } from "../layout";
import { alpha, resolveColor } from "../brand";
import { Grain, num, useBrand } from "../ui";
import { zoomAt, zoomFields } from "../camera";

/**
 * Water Drip background: a dark, wet pane of glass in front of a backlit backdrop. Condensation beads,
 * drops that run down in stick-slip jumps and clear a trail through the beads, out-of-focus drips
 * falling behind the glass, soft bokeh lights, a light sweep and an optional floor light. Put it on
 * the bottom track under a preset whose own background is off (Label-Wrap Pack Shot, Kinetic Headline,
 * Screenshot Feature Tour). Its zoom move uses the same fields as Label-Wrap's, so the two clips can zoom
 * in and out as one camera.
 *
 * Every value is a pure function of the frame number and the props (a hash, not Math.random), so the
 * preview, every render tab and every re-render draw the same frame. SVG and CSS only; no WebGL.
 */
export const WATER_DRIP_DUR = 300;

const g = { style: "Style", water: "Water", light: "Light", camera: "Camera" };

export const WATER_DRIP_SCHEMA: PropField[] = [
  { type: "brandColor", key: "base", label: "Backdrop", default: "background", group: g.style },
  { type: "brandColor", key: "glow", label: "Backlight colour", default: "accent", group: g.style },
  { type: "slider", key: "glowStrength", label: "Backlight strength", default: 0.3, min: 0, max: 0.8, step: 0.01, group: g.style },
  { type: "slider", key: "glowY", label: "Backlight height", default: 45, min: 0, max: 100, step: 1, unit: "%", group: g.style },
  { type: "slider", key: "grain", label: "Grain (-1 = brand)", default: -1, min: -1, max: 0.2, step: 0.01, group: g.style },

  { type: "slider", key: "density", label: "Condensation", default: 0.6, min: 0, max: 1, step: 0.05, group: g.water },
  { type: "slider", key: "runners", label: "Running drops", default: 7, min: 0, max: 16, step: 1, group: g.water },
  { type: "slider", key: "drips", label: "Falling drips (behind the glass)", default: 5, min: 0, max: 12, step: 1, group: g.water },
  { type: "slider", key: "dropSize", label: "Drop size", default: 1, min: 0.6, max: 1.6, step: 0.05, unit: "×", group: g.water },
  { type: "slider", key: "speed", label: "Water speed", default: 1, min: 0.3, max: 2, step: 0.05, unit: "×", group: g.water },
  { type: "slider", key: "focus", label: "Glass softness (depth of field)", default: 0.2, min: 0, max: 1, step: 0.05, group: g.water },
  { type: "slider", key: "seed", label: "Variation", default: 1, min: 1, max: 50, step: 1, group: g.water },

  { type: "brandColor", key: "light", label: "Highlight colour", default: "text", group: g.light },
  { type: "slider", key: "shine", label: "Highlight strength", default: 1, min: 0, max: 2, step: 0.05, unit: "×", group: g.light },
  { type: "boolean", key: "sweep", label: "Light sweep across the glass", default: true, group: g.light },
  { type: "slider", key: "bokeh", label: "Background lights (bokeh)", default: 0.5, min: 0, max: 1, step: 0.05, group: g.light },
  { type: "slider", key: "pool", label: "Floor light", default: 0, min: 0, max: 1, step: 0.05, group: g.light },
  { type: "slider", key: "poolY", label: "Floor light height", default: 78, min: 40, max: 100, step: 1, unit: "%", group: g.light },

  { type: "slider", key: "push", label: "Camera push over the clip", default: 0.04, min: 0, max: 0.15, step: 0.01, unit: "×", group: g.camera },
  // the same zoom move as Label-Wrap Pack Shot; a smaller amount than the product's gives depth
  ...zoomFields(g.camera, { amount: 1.15 }),
];

// ———————————————————————————————————————— props ————————————————————————————————————————

type Props = Record<string, unknown>;
const FIELDS = new Map<string, PropField>(WATER_DRIP_SCHEMA.map((f) => [f.key, f]));

/** Slider value clamped to the schema range (anything that is not a finite number falls back to the default). */
const slider = (p: Props, key: string) => {
  const f = FIELDS.get(key);
  if (f?.type !== "slider") return 0;
  return Math.min(f.max, Math.max(f.min, num(p[key], f.default)));
};
const flag = (p: Props, key: string) => {
  const f = FIELDS.get(key);
  return typeof p[key] === "boolean" ? (p[key] as boolean) : f?.type === "boolean" ? f.default : false;
};
/** Select value that is one of the schema options, else the default. */
const choice = (p: Props, key: string) => {
  const f = FIELDS.get(key);
  if (f?.type !== "select") return "";
  return f.options.some((o) => o.value === p[key]) ? (p[key] as string) : f.default;
};

// ———————————————————————————————————————— deterministic noise ————————————————————————————————————————

/** Integer hash of a key → [0, 1). Same key, same value, on every machine and every frame. */
const rnd = (...key: number[]) => {
  let h = 0x811c9dc5;
  for (const k of key) {
    h = Math.imul(h ^ (k | 0), 0x01000193);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12;
  }
  h = Math.imul(h ^ (h >>> 16), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
};
const TAU = Math.PI * 2;
// salts that keep the different kinds of random draws apart
const K_BEAD = 1;
const K_DROP = 2;
const K_RUN = 3;
const K_PATH = 4;
const K_SLIP = 5;
const K_RES = 6;
const K_DRIP = 7;
const K_BOKEH = 8;
const K_CLUMP = 9;

// ———————————————————————————————————————— water model ————————————————————————————————————————

/** A drop resting on the glass (condensation bead or a larger standing drop). */
interface Bead {
  x: number;
  y: number;
  r: number;
  /** vertical stretch (drops on a vertical pane sag a little) */
  e: number;
  /** base opacity */
  a: number;
  tilt: number;
}

/** One pass of a running drop: where it starts, how it wanders and how it slides (stick-slip). */
interface RunPath {
  x0: number;
  y0: number;
  r: number;
  amp1: number;
  amp2: number;
  f1: number;
  f2: number;
  ph1: number;
  ph2: number;
  /** slips: start time, length (s) and distance (px) */
  slips: { at: number; dur: number; dist: number }[];
}

const xOn = (p: RunPath, y: number) => p.x0 + p.amp1 * Math.sin(y * p.f1 + p.ph1) + p.amp2 * Math.sin(y * p.f2 + p.ph2);

/** Slip easing: quick start, soft stop (a drop breaks loose, then catches on the glass). */
const slipEase = (q: number) => 1 - (1 - q) * (1 - q) * (1 - q * 0.35);

/** The drop's height and speed (px/s) at time tau into its pass. */
const runAt = (p: RunPath, tau: number) => {
  let y = p.y0;
  for (const s of p.slips) {
    if (tau <= s.at) return { y, v: 0 };
    if (tau < s.at + s.dur) {
      const q = (tau - s.at) / s.dur;
      const dq = 1e-3;
      const v = ((slipEase(Math.min(1, q + dq)) - slipEase(q)) / dq) * (s.dist / s.dur);
      return { y: y + s.dist * slipEase(q), v };
    }
    y += s.dist;
  }
  return { y, v: 0 };
};

/** Running drops: each one repeats a pass of `cycle` seconds; pass k gets its own path. */
const runnerPass = (seed: number, i: number, k: number, W: number, H: number, u: number, size: number, speed: number, cycle: number): RunPath => {
  const R = (n: number) => rnd(seed, K_PATH, i, k, n);
  const r = (13 + 10 * R(0)) * u * size;
  const p: RunPath = {
    x0: (0.04 + 0.92 * R(1)) * W,
    y0: (-0.04 + 0.52 * R(2)) * H,
    r,
    amp1: (3 + 9 * R(3)) * u,
    amp2: (1 + 4 * R(4)) * u,
    f1: 1 / ((70 + 110 * R(5)) * u),
    f2: 1 / ((22 + 30 * R(6)) * u),
    ph1: R(7) * TAU,
    ph2: R(8) * TAU,
    slips: [],
  };
  // slip schedule: a short hold, then jumps of 40–300 px separated by pauses, until the drop leaves the
  // frame or the pass ends (the pass keeps its last second for the trail to fade)
  let at = (0.1 + 0.5 * rnd(seed, K_SLIP, i, k, 0)) / speed;
  let y = p.y0;
  for (let j = 1; j < 40 && y < H + 4 * r && at < cycle - 1; j++) {
    const S = (n: number) => rnd(seed, K_SLIP, i, k, j * 8 + n);
    const dist = (40 + 260 * S(1) ** 1.4) * u * (0.8 + 0.4 * size);
    const vel = (380 + 620 * S(2)) * u * speed;
    const dur = Math.max(0.06, dist / vel);
    p.slips.push({ at, dur, dist });
    y += dist;
    at += dur + (0.08 + 0.75 * S(3) ** 1.6) / speed;
  }
  return p;
};

/** Seconds per pass of running drop i (so passes of different drops never line up). */
const runnerCycle = (seed: number, i: number, speed: number) => (6.5 + 3 * rnd(seed, K_RUN, i, 0)) / speed;

// ———————————————————————————————————————— component ————————————————————————————————————————

export const WaterDrip: React.FC<Props> = (p) => {
  const brand = useBrand(p.brand);
  const { width: W, height: H, u } = useFrameBox();
  const frame = useCurrentFrame();
  const t = frame / ALDS_FPS;
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const base = resolveColor(p.base, brand, "background");
  const glow = resolveColor(p.glow, brand, "accent");
  const light = resolveColor(p.light, brand, "text");
  const glowStrength = slider(p, "glowStrength");
  const glowY = slider(p, "glowY");
  const grainRaw = slider(p, "grain");
  const density = slider(p, "density");
  const nRunners = Math.round(slider(p, "runners"));
  const nDrips = Math.round(slider(p, "drips"));
  const size = slider(p, "dropSize");
  const speed = slider(p, "speed");
  const focus = slider(p, "focus");
  const seed = Math.round(slider(p, "seed"));
  const shine = slider(p, "shine");
  const bokeh = slider(p, "bokeh");
  const pool = slider(p, "pool");
  const poolY = slider(p, "poolY");
  const push = slider(p, "push");
  const sweepOn = flag(p, "sweep");
  const clipSec = Math.max(1, num(p.duration, WATER_DRIP_DUR)) / ALDS_FPS;
  const area = (W * H) / (1080 * 1920);

  // —— resting drops: fixed for the clip ——
  const beads = useMemo(() => {
    const out: Bead[] = [];
    const want = Math.round(density * 900 * area);
    const cx = rnd(seed, K_CLUMP, 0) * TAU;
    const cy = rnd(seed, K_CLUMP, 1) * TAU;
    // condensation gathers in patches: accept a bead with a probability from two slow waves
    for (let i = 0; i < want * 3 && out.length < want; i++) {
      const B = (n: number) => rnd(seed, K_BEAD, i, n);
      const x = B(0) * W;
      const y = B(1) * H;
      const patch = 0.5 + 0.5 * Math.sin(x / (W * 0.19) + cx) * Math.sin(y / (H * 0.13) + cy);
      if (B(2) > 0.3 + 0.7 * patch) continue;
      out.push({ x, y, r: (1.5 + 6.5 * B(3) ** 2.2) * u * size, e: 1 + 0.16 * B(4), a: 0.5 + 0.5 * B(5), tilt: (B(6) - 0.5) * 24 });
    }
    // standing drops, and a few large ones
    const drops = Math.round(density * 70 * area);
    const large = Math.round(density * 12 * area);
    for (let i = 0; i < drops + large; i++) {
      const D = (n: number) => rnd(seed, K_DROP, i, n);
      const r = i < drops ? 6 + 11 * D(2) ** 1.4 : 13 + 10 * D(2);
      out.push({ x: D(0) * W, y: D(1) * H, r: r * u * size, e: 1.04 + 0.14 * D(3), a: 0.85 + 0.15 * D(4), tilt: (D(5) - 0.5) * 16 });
    }
    return out;
  }, [density, area, seed, W, H, u, size]);

  // —— running drops: the current pass and the previous one (its cleared track re-fogs) ——
  const runners: { i: number; k: number; tau: number; cycle: number; path: RunPath; y: number; v: number; prev: RunPath; prevEnd: number; fadeTrail: number }[] = [];
  for (let i = 0; i < nRunners; i++) {
    const cycle = runnerCycle(seed, i, speed);
    const tt = t + rnd(seed, K_RUN, i, 1) * cycle; // drops start part-way through a pass: the glass is already wet
    const k = Math.floor(tt / cycle);
    const tau = tt - k * cycle;
    const path = runnerPass(seed, i, k, W, H, u, size, speed, cycle);
    const now = runAt(path, tau);
    const prev = runnerPass(seed, i, k - 1, W, H, u, size, speed, cycle);
    const prevEnd = runAt(prev, cycle).y;
    const fadeTrail = 1 - clamp01((tau - (cycle - 1)) / 1); // the last second of a pass fades its trail
    runners.push({ i, k, tau, cycle, path, y: now.y, v: now.v, prev, prevEnd, fadeTrail });
  }

  /** How much of a resting drop is left: 0 where a running drop has wiped it, re-fogging after the pass. */
  const remains = (b: Bead) => {
    let keep = 1;
    for (const rn of runners) {
      const hit = (pp: RunPath, yTop: number, yBottom: number) =>
        b.y > yTop - pp.r && b.y < yBottom && Math.abs(b.x - xOn(pp, b.y)) < 0.9 * (pp.r + b.r);
      if (hit(rn.path, rn.path.y0, rn.y - rn.path.r * 0.6)) keep = Math.min(keep, 1 - rn.fadeTrail);
      else if (hit(rn.prev, rn.prev.y0, rn.prevEnd)) keep = Math.min(keep, clamp01(rn.tau / 2.5)); // fog forms again
    }
    return keep;
  };

  // —— light sweep: one diagonal pass over the clip (a 3.5 s minimum keeps short clips from strobing) ——
  const sweepP = (t / Math.max(3.5, clipSec)) % 1;
  const sweepC = -0.25 + 1.5 * EASE.move(sweepP);
  const sweepAt = (x: number, y: number) => {
    if (!sweepOn) return 0;
    const d = (x / W) * 0.58 + (y / H) * 0.42;
    return Math.exp(-(((d - sweepC) / 0.11) ** 2));
  };

  const hl = (x: number, y: number, a: number) => Math.min(1, a * shine * (0.8 + 1.1 * sweepAt(x, y)));

  // —— one resting drop ——
  const drop = (key: string, x: number, y: number, r: number, e: number, a: number, tilt: number) => {
    if (r < 2.1 * u) {
      // a tiny bead is a glint and a dark dot
      return (
        <g key={key} opacity={a}>
          <circle cx={x} cy={y + r * 0.25} r={r} fill="#000" fillOpacity={0.35} />
          <circle cx={x - r * 0.25} cy={y - r * 0.25} r={r * 0.55} fill={light} fillOpacity={hl(x, y, 0.55)} />
        </g>
      );
    }
    return (
      <g key={key} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt.toFixed(1)})`} opacity={a}>
        <ellipse rx={r} ry={r * e} fill={`url(#${id}-body)`} />
        <ellipse rx={r} ry={r * e} fill="none" stroke={light} strokeOpacity={hl(x, y, 0.16)} strokeWidth={Math.max(0.6 * u, r * 0.06)} />
        <ellipse cx={-r * 0.32} cy={-r * e * 0.4} rx={r * 0.32} ry={r * 0.19} transform="rotate(-28)" fill={light} fillOpacity={hl(x, y, 0.9)} />
        <ellipse cx={0} cy={r * e * 0.58} rx={r * 0.46} ry={r * 0.13} fill={light} fillOpacity={hl(x, y, 0.22)} />
      </g>
    );
  };

  // —— running drops, their trails and the small beads they leave behind ——
  // A trail is a wiped channel: it is cut out of the glass haze (mask) and slightly darker than the glass.
  const trails: React.ReactNode[] = [];
  const wipes: React.ReactNode[] = [];
  const runDrops: React.ReactNode[] = [];
  const trailPath = (pp: RunPath, yTop: number, yBottom: number) => {
    const step = 9 * u;
    let d = "";
    for (let yy = yTop; yy <= yBottom; yy += step) d += `${d ? "L" : "M"}${xOn(pp, yy).toFixed(1)} ${yy.toFixed(1)}`;
    return `${d}${d ? "L" : "M"}${xOn(pp, yBottom).toFixed(1)} ${yBottom.toFixed(1)}`;
  };
  for (const rn of runners) {
    // the previous pass's channel fogs over again during the first seconds of this pass
    const refog = 1 - clamp01(rn.tau / 2.5);
    if (refog > 0 && rn.prevEnd > rn.prev.y0 + rn.prev.r)
      wipes.push(<path key={`wipe-prev-${rn.i}`} d={trailPath(rn.prev, rn.prev.y0, Math.min(rn.prevEnd, H + rn.prev.r))} fill="none" stroke="#000" strokeOpacity={refog} strokeWidth={rn.prev.r * 1.5} strokeLinecap="round" />);
  }
  for (const rn of runners) {
    const { path, y, v, fadeTrail } = rn;
    const appear = clamp01(rn.tau / 0.35);
    if (y > path.y0 + path.r * 0.5 && fadeTrail > 0) {
      const d = trailPath(path, path.y0, Math.min(y, H + path.r));
      wipes.push(<path key={`wipe-${rn.i}`} d={d} fill="none" stroke="#000" strokeOpacity={fadeTrail * appear} strokeWidth={path.r * 1.5} strokeLinecap="round" />);
      trails.push(
        <path key={`trail-${rn.i}`} d={d} fill="none" stroke="#000" strokeOpacity={0.16 * fadeTrail * appear} strokeWidth={path.r * 0.95} strokeLinecap="round" />,
      );
      // residual beads every 14–44 px behind the drop
      let yy = path.y0 + 10 * u;
      for (let j = 0; j < 400 && yy < y - path.r * 1.4; j++) {
        const Q = (n: number) => rnd(seed, K_RES, rn.i, rn.k, j * 4 + n);
        const rr = path.r * (0.12 + 0.22 * Q(0));
        const xx = xOn(path, yy) + (Q(1) - 0.5) * path.r * 0.5;
        trails.push(drop(`res-${rn.i}-${j}`, xx, yy, rr, 1.08, 0.75 * fadeTrail, 0));
        yy += (14 + 30 * Q(2)) * u;
      }
    }
    if (y < H + path.r * 3 && appear * fadeTrail > 0) {
      const x = xOn(path, y);
      const stretch = Math.min(0.55, v / (1400 * u)); // a moving drop sags into a teardrop
      const r = path.r * (0.7 + 0.3 * appear);
      const ry = r * (1.06 + stretch);
      runDrops.push(
        // a drop still on the glass when its pass ends thins out with its trail
        <g key={`run-${rn.i}`} transform={`translate(${x.toFixed(1)} ${(y - ry + r).toFixed(1)})`} opacity={appear * fadeTrail}>
          <ellipse cx={0} cy={-ry * stretch * 0.5} rx={r * (1 - stretch * 0.28)} ry={ry} fill={`url(#${id}-body)`} />
          <ellipse cx={0} cy={-ry * stretch * 0.5} rx={r * (1 - stretch * 0.28)} ry={ry} fill="none" stroke={light} strokeOpacity={hl(x, y, 0.2)} strokeWidth={Math.max(0.8 * u, r * 0.06)} />
          <ellipse cx={-r * 0.3} cy={-ry * 0.42 - ry * stretch * 0.5} rx={r * 0.3} ry={r * 0.2} transform="rotate(-24)" fill={light} fillOpacity={hl(x, y, 0.95)} />
          <ellipse cx={0} cy={ry * 0.62 - ry * stretch * 0.5} rx={r * 0.5} ry={r * 0.14} fill={light} fillOpacity={hl(x, y, 0.3)} />
        </g>,
      );
    }
  }

  // —— drips falling behind the glass (out of focus, two depth layers) ——
  const near: React.ReactNode[] = [];
  const far: React.ReactNode[] = [];
  for (let i = 0; i < nDrips; i++) {
    const cycle = (1.9 + 1.7 * rnd(seed, K_DRIP, i, 0)) / speed;
    const tt = t + rnd(seed, K_DRIP, i, 1) * cycle;
    const k = Math.floor(tt / cycle);
    const tau = tt - k * cycle;
    const D = (n: number) => rnd(seed, K_DRIP, i, k, n);
    const fall = (1.15 + 0.7 * D(0)) / speed; // seconds to cross the frame (slow motion)
    if (tau > fall) continue;
    const z = D(1); // depth: 0 far, 1 near
    const q = tau / fall;
    const y = -0.06 * H + 1.14 * H * q * q;
    const v = (2 * 1.14 * H * q) / fall;
    const r = (3.5 + 6 * z) * u * size;
    const streak = Math.min(110 * u, v / ALDS_FPS / 2); // a 180° shutter
    const x = (0.05 + 0.9 * D(2)) * W;
    const a = (0.4 + 0.5 * z) * Math.min(1, shine);
    const el = (
      <g key={`drip-${i}`}>
        <ellipse cx={x} cy={y - streak / 2} rx={r} ry={r + streak / 2} fill={light} fillOpacity={a * 0.55} />
        <ellipse cx={x} cy={y - r * 0.2} rx={r * 0.55} ry={r * 0.7} fill={light} fillOpacity={a} />
      </g>
    );
    (z > 0.55 ? near : far).push(el);
  }

  // —— bokeh: a few soft lights far behind ——
  const lights: React.ReactNode[] = [];
  const nBokeh = Math.round(bokeh * 10);
  for (let i = 0; i < nBokeh; i++) {
    const B = (n: number) => rnd(seed, K_BOKEH, i, n);
    const r = (18 + 46 * B(0)) * u;
    const x = B(1) * W + Math.sin(t * 0.16 + B(2) * TAU) * 14 * u;
    const y = B(3) * H + Math.cos(t * 0.12 + B(4) * TAU) * 10 * u;
    const breathe = 0.8 + 0.2 * Math.sin(t * 0.7 + B(5) * TAU);
    const warm = i % 3 === 1;
    lights.push(<circle key={`bokeh-${i}`} cx={x} cy={y} r={r} fill={warm ? light : glow} fillOpacity={(warm ? 0.07 : 0.12 + 0.14 * B(6)) * breathe * (0.5 + bokeh)} />);
  }

  const zoom = zoomAt({ move: choice(p, "zoomMove"), amount: slider(p, "zoomAmount"), peak: slider(p, "zoomPeak"), hold: slider(p, "zoomHold") }, t, clipSec);
  const pushNow = (1 + push * EASE.move(clamp01(t / clipSec))) * zoom;
  const grain = grainRaw < 0 ? brand.grain : grainRaw;
  const soft = focus * 2.4 * u;
  const sweepBand = sweepOn ? Math.exp(-(((sweepP - 0.5) / 0.42) ** 2)) : 0;

  return (
    <AbsoluteFill style={{ background: base, overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${pushNow})`, transformOrigin: `50% ${glowY}%` }}>
        {/* backlight behind the product, and a soft top light */}
        <AbsoluteFill style={{ background: `radial-gradient(72% 46% at 50% ${glowY}%, ${alpha(glow, glowStrength)}, transparent 72%)` }} />
        <AbsoluteFill style={{ background: `radial-gradient(60% 26% at 50% -6%, ${alpha(light, 0.07 * shine)}, transparent 75%)` }} />
        {pool > 0 && (
          <AbsoluteFill
            style={{
              background: `radial-gradient(42% 7% at 50% ${poolY}%, ${alpha(light, 0.16 * pool)}, ${alpha(glow, 0.12 * pool)} 45%, transparent 75%)`,
            }}
          />
        )}
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <defs>
            <filter id={`${id}-far`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation={7 * u} />
            </filter>
            <filter id={`${id}-near`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation={3.2 * u} />
            </filter>
            <filter id={`${id}-bokeh`} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation={6 * u} />
            </filter>
            <filter id={`${id}-wipe-soft`} x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur stdDeviation={2.6 * u} />
            </filter>
            {/* the glass haze: brightest where the backlight comes through; running drops wipe channels through it */}
            <radialGradient id={`${id}-haze`} cx="0.5" cy={glowY / 100} r="0.75">
              <stop offset="0" stopColor={light} stopOpacity={Math.min(1, 0.075 * shine)} />
              <stop offset="0.55" stopColor={glow} stopOpacity={Math.min(1, 0.06 * shine)} />
              <stop offset="1" stopColor={light} stopOpacity={Math.min(1, 0.02 * shine)} />
            </radialGradient>
            <mask id={`${id}-wipe`} maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
              <rect width={W} height={H} fill="#fff" />
              <g filter={`url(#${id}-wipe-soft)`}>{wipes}</g>
            </mask>
            {soft > 0.05 && (
              <filter id={`${id}-soft`} x="-5%" y="-5%" width="110%" height="110%">
                <feGaussianBlur stdDeviation={soft} />
              </filter>
            )}
            {/* a drop is a small lens: it shows the backlight upside down (bright low), dark at the rim */}
            <radialGradient id={`${id}-body`} cx="0.5" cy="0.62" r="0.62" fx="0.5" fy="0.82">
              <stop offset="0" stopColor={light} stopOpacity={Math.min(1, 0.55 * shine)} />
              <stop offset="0.3" stopColor={glow} stopOpacity={Math.min(1, 0.4 * shine)} />
              <stop offset="0.7" stopColor="#000" stopOpacity={0.22} />
              <stop offset="0.92" stopColor="#000" stopOpacity={0.48} />
              <stop offset="1" stopColor={light} stopOpacity={Math.min(1, 0.38 * shine)} />
            </radialGradient>
          </defs>
          <g filter={`url(#${id}-bokeh)`}>{lights}</g>
          <g filter={`url(#${id}-far)`}>{far}</g>
          <g filter={`url(#${id}-near)`}>{near}</g>
          {density > 0 && <rect width={W} height={H} fill={`url(#${id}-haze)`} mask={`url(#${id}-wipe)`} />}
          <g filter={soft > 0.05 ? `url(#${id}-soft)` : undefined}>
            {trails}
            {beads.map((b, i) => {
              const keep = remains(b);
              return keep > 0.02 ? drop(`b-${i}`, b.x, b.y, b.r, b.e, b.a * keep, b.tilt) : null;
            })}
            {runDrops}
          </g>
        </svg>
        {/* the sweep's sheen on the glass itself */}
        {sweepBand > 0.01 && (
          <AbsoluteFill
            style={{
              background: `linear-gradient(114deg, transparent ${(sweepC * 100 - 16).toFixed(1)}%, ${alpha(light, 0.035 * sweepBand * shine)} ${(sweepC * 100).toFixed(1)}%, transparent ${(sweepC * 100 + 16).toFixed(1)}%)`,
            }}
          />
        )}
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "radial-gradient(120% 85% at 50% 45%, transparent 50%, rgba(0,0,0,0.62))" }} />
      <Grain amount={grain} />
    </AbsoluteFill>
  );
};

export const waterDripCard: AldsCardDef = {
  id: "alds-bg-water-drip",
  name: "Water Drip Background",
  category: "ALDS · Background",
  durationInFrames: WATER_DRIP_DUR,
  width: 1080,
  height: 1920,
  component: WaterDrip,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary:
    "Dark wet glass: condensation, drops that run down and clear a trail, out-of-focus drips falling behind, bokeh, a light sweep and an optional floor light. Put it on the bottom track under a preset with its background off.",
  alds: { category: "background", tags: ["background", "water", "drip", "wet", "glass", "condensation", "drink", "cinematic"], formats: ["9:16", "4:5", "16:9", "1:1"] },
  schema: WATER_DRIP_SCHEMA,
};
