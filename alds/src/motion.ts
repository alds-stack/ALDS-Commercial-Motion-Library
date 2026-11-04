import type React from "react";
import { Easing, spring } from "remotion";

/**
 * ALDS motion tokens.
 *
 * Every preset reads its curves, springs and timing defaults from here so a commercial
 * moves with one voice. The numbers follow the published taste rules of
 * whaleyxbt/claude-motion (.claude/skills/motion-design, MIT) and the timing notes in this
 * repo's own recipe cards. Nothing here is copied code; the values are re-applied to
 * this library's components.
 *
 * Time model: presets compute `t = frame / ALDS_FPS` seconds. The Workbench already converts
 * card frames to project frames (speed remap), so a 60 fps project still plays these at the
 * intended wall-clock pace.
 */
export const ALDS_FPS = 30;

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/** Named curves. "arrive" for entrances, "leave" for exits, "move" between two states,
 *  "land" overshoots slightly (a value that lands), "linear" only for continuous drift. */
export const EASE = {
  arrive: Easing.bezier(0.16, 1, 0.3, 1),
  leave: Easing.bezier(0.6, 0, 0.9, 0.35),
  move: Easing.bezier(0.65, 0, 0.35, 1),
  land: Easing.bezier(0.55, 0, 0.2, 1.12),
  /** Rise with a visible overshoot (spotlight-hero-card rise). */
  lift: Easing.bezier(0.2, 1.25, 0.3, 1),
  /** Crane pull-back: strong start, long settle (crane-rise-reveal). */
  crane: Easing.bezier(0.2, 0, 0.25, 1),
  linear: (x: number) => x,
} as const;
export type EaseName = keyof typeof EASE;

export const EASE_OPTIONS: { value: string; label: string }[] = [
  { value: "arrive", label: "Arrive (expo out)" },
  { value: "land", label: "Land (slight overshoot)" },
  { value: "move", label: "Move (in-out)" },
  { value: "lift", label: "Lift (bouncy overshoot)" },
  { value: "crane", label: "Crane (fast start, long settle)" },
  { value: "linear", label: "Linear" },
];
export const easeOf = (name: unknown) => EASE[(name as EaseName) in EASE ? (name as EaseName) : "arrive"];

/** Spring feels (damping / stiffness / mass). */
export const SPRING = {
  settle: { damping: 14, stiffness: 140, mass: 0.8 },
  heavy: { damping: 18, stiffness: 200, mass: 0.8 },
  notch: { damping: 12, stiffness: 190, mass: 0.75 },
  pop: { damping: 10, stiffness: 215, mass: 0.7 },
  /** One hero moment per film, not more. */
  elastic: { damping: 8, stiffness: 200, mass: 1 },
  /** Corner brackets closing on a target (scanline-annotate-focus). */
  frame: { damping: 15, stiffness: 210, mass: 1 },
} as const;
export type SpringName = keyof typeof SPRING;

/** Spring progress 0→1 starting at `startSec`. */
export const sp = (frame: number, startSec: number, feel: SpringName = "settle") => {
  const f = frame - startSec * ALDS_FPS;
  if (f <= 0) return 0;
  return spring({ frame: f, fps: ALDS_FPS, config: SPRING[feel] });
};

/** Tween progress of `t` (seconds) through [t0, t0+dur], eased. */
export const prog = (t: number, t0: number, dur: number, ease: (x: number) => number = EASE.arrive) =>
  ease(clamp01((t - t0) / Math.max(1e-6, dur)));

/** Timing defaults (seconds). */
export const TIMING = {
  wordStagger: 0.09,
  itemStagger: 0.22,
  dotStagger: 0.06,
  wordReveal: 0.8,
  /** Exits run about half as long as entrances and use EASE.leave. */
  exitRatio: 0.5,
  typePerChar: 0.035,
  caretHz: 2.4,
  finalHold: 2,
} as const;

/** Minimum readable hold for a phrase: 1 s, plus 0.25 s per word beyond three. */
export const readHold = (text: string) => {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, 1 + 0.25 * Math.max(0, words - 3));
};

/**
 * Exit envelope shared by presets: returns 1 while visible, easing to 0 over the last
 * `exitDur` seconds before `endSec` (the clip end injected by the Workbench as `duration`).
 */
export const exitOut = (t: number, endSec: number, exitDur: number, style: string) => {
  if (style === "none" || exitDur <= 0) return 1;
  return 1 - prog(t, endSec - exitDur, exitDur, EASE.leave);
};

export const EXIT_OPTIONS: { value: string; label: string }[] = [
  { value: "fade", label: "Fade" },
  { value: "rise", label: "Rise + fade" },
  { value: "blur", label: "Blur out" },
  { value: "none", label: "None (hold to the cut)" },
];

/** CSS for an exit at amount `k` (1 = fully visible, 0 = gone). */
export const exitStyle = (k: number, style: string, unit: number): React.CSSProperties => {
  if (style === "none" || k >= 1) return {};
  const out = 1 - k;
  if (style === "rise") return { opacity: k, transform: `translateY(${-60 * unit * out}px)` };
  if (style === "blur") return { opacity: k, filter: `blur(${18 * unit * out}px)` };
  return { opacity: k };
};

/** Deterministic pseudo-random in [0,1) (no Math.random in renders). */
export const rand = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
