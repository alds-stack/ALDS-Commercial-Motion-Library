import React, { useEffect, useRef, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, getRemotionEnvironment, staticFile } from "remotion";
import type { AldsCardDef, PropField } from "../types";
import { ALDS_FPS, EASE, clamp01, easeOf, exitOut, exitStyle, lerp, prog, readHold } from "../motion";
import { useFrameBox } from "../layout";
import { alpha, isLocalAsset, resolveColor } from "../brand";
import { AssetImg, Stage, bool, field, fonts, num, parseWords, plain, str, useBrand, useSeconds } from "../ui";
import { animationFields, backgroundFields } from "../schema";
import { ASSET_TIMEOUT_MS } from "../fonts";

/**
 * Screenshot Feature Tour — a website / app / AI-tool screenshot sits in a browser, app, card or
 * phone frame; the camera flies to up to four feature regions in turn. Each stop dims (and
 * optionally blurs) everything outside its focus rectangle, outlines it in the accent colour, can
 * show a cursor click, and pairs it with a callout card (step counter, title, short description)
 * placed in the safe area on the side away from the focus. Then the camera pulls back to the
 * overview for a closing line.
 *
 * Any screenshot shape works: the image's own pixel size is read before the first frame (raster
 * decode, or the SVG viewBox), so focus rectangles given in % of the screenshot always land on the
 * same pixels. If the size cannot be read the render stops with a message instead of guessing.
 * Stop timing is spread over the clip length, weighted by how long each stop's text takes to read.
 */
const DUR = 420;
const SHOT = "alds/demo/screenshot-tour/querra-dashboard.svg";

type Rect = { x: number; y: number; w: number; h: number };
type Cam = { s: number; ax: number; ay: number; vx: number; vy: number };

const STOP_DEFAULTS = [
  { title: "Ask in plain English", text: "Type a question. No SQL, no setup.", x: 74.2, y: 74.6, w: 25.4, h: 25, click: true, cx: 97.2, cy: 92.6 },
  { title: "Insights in seconds", text: "A chart and a clear answer, pinned to your report.", x: 14.8, y: 27.2, w: 35.6, h: 36, click: false, cx: 35.5, cy: 52 },
  { title: "Share with your team", text: "Invite anyone. Everyone sees the same live numbers.", x: 77.8, y: 0.4, w: 22, h: 29.6, click: true, cx: 96.1, cy: 11.9 },
  { title: "", text: "See which accounts grow, and who owns them.", x: 14.8, y: 63.4, w: 57.8, h: 34.2, click: false, cx: 62, cy: 75 },
];

const ASPECTS: Record<string, number> = {
  "16:10": 16 / 10,
  "16:9": 16 / 9,
  "3:2": 3 / 2,
  "4:3": 4 / 3,
  "1:1": 1,
  "4:5": 4 / 5,
  "9:16": 9 / 16,
  "9:19.5": 9 / 19.5,
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const pad2 = (n: number) => String(n).padStart(2, "0");

// —— screenshot pixel size ————————————————————————————————————————————————

/** Pixel size of a screenshot; null when the file has none (an SVG without viewBox or absolute size). */
type ShotSize = { w: number; h: number } | null;
const SHOT_SIZES = new Map<string, ShotSize>();

/** Width / height of an SVG from its root tag: viewBox first, then absolute width/height attributes. */
export const svgSize = (src: string): ShotSize => {
  const tag = /<svg\b[^>]*>/i.exec(src)?.[0];
  if (!tag) return null;
  const attr = (name: string) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, "i").exec(tag)?.[1]?.trim();
  const vb = attr("viewBox")?.split(/[\s,]+/).map(Number);
  if (vb && vb.length === 4 && vb[2] > 0 && vb[3] > 0) return { w: vb[2], h: vb[3] };
  const abs = (v?: string) => (v && /^[\d.]+(px)?$/i.test(v) ? parseFloat(v) : 0);
  const w = abs(attr("width"));
  const h = abs(attr("height"));
  return w > 0 && h > 0 ? { w, h } : null;
};

const readShotSize = async (src: string): Promise<ShotSize> => {
  const url = staticFile(src);
  if (/\.svg$/i.test(src)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return svgSize(await res.text());
  }
  const img = new Image();
  img.src = url;
  await img.decode();
  return img.naturalWidth > 0 && img.naturalHeight > 0 ? { w: img.naturalWidth, h: img.naturalHeight } : null;
};

/**
 * Reads the screenshot's pixel size, holding the first frame until it is known. A file that cannot
 * be read cancels a render with a message naming the field; the live preview logs it and AssetImg
 * shows its "Missing image" slot.
 */
const useShotSize = (src: string | null) => {
  const [hold] = useState(() =>
    src && !SHOT_SIZES.has(src) && typeof document !== "undefined"
      ? delayRender(`ALDS screenshot size ${src}`, { timeoutInMilliseconds: ASSET_TIMEOUT_MS })
      : null,
  );
  const released = useRef(false);
  const [, bump] = useState(0);
  useEffect(() => {
    const release = () => {
      if (hold !== null && !released.current) {
        released.current = true;
        continueRender(hold);
      }
    };
    if (!src || SHOT_SIZES.has(src)) {
      release();
      return;
    }
    let alive = true;
    readShotSize(src).then(
      (size) => {
        SHOT_SIZES.set(src, size);
        if (alive) bump((n) => n + 1);
        release();
      },
      (err) => {
        const error = new Error(
          `ALDS: screenshot "${src}" (field "screenshot") could not be read (${err instanceof Error ? err.message : String(err)}). Upload it again in the Inspector, then export again.`,
        );
        if (getRemotionEnvironment().isRendering) {
          cancelRender(error);
          return;
        }
        console.warn(String(error));
        release();
      },
    );
    return () => {
      alive = false;
    };
  }, [src, hold]);
  return src && SHOT_SIZES.has(src) ? { known: true, size: SHOT_SIZES.get(src) ?? null } : { known: false, size: null };
};

// —— text fitting (deterministic estimate; a CSS line clamp is the guard) ——————————————

const wrapLines = (text: string, fs: number, boxW: number, k: number) => {
  let lines = 0;
  for (const para of plain(text).split("\n")) {
    lines++;
    let w = 0;
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const ww = word.length * k * fs;
      if (w > 0 && w + 0.3 * fs + ww > boxW) {
        lines++;
        w = ww;
      } else w += (w > 0 ? 0.3 * fs : 0) + ww;
    }
  }
  return lines;
};
/** Average advance per character in em for the bundled faces: [display bold, body regular]. */
const CHAR_EM: Record<string, [number, number]> = {
  Inter: [0.58, 0.53],
  "Space Grotesk": [0.58, 0.54],
  "Playfair Display": [0.56, 0.5],
  Anton: [0.47, 0.47],
  "JetBrains Mono": [0.62, 0.6],
  Montserrat: [0.68, 0.61],
};
const charEm = (family: string, i: 0 | 1) => (CHAR_EM[family] ?? [0.62, 0.56])[i];
/** Perceived lightness of a #rrggbb colour (0 dark … 1 light). */
const lightness = (hex: string) => {
  const n = parseInt(/^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : "000000", 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};
const fitText = (text: string, fs0: number, boxW: number, maxLines: number, k: number) => {
  if (!text.trim()) return { fs: fs0, lines: 0 };
  let fs = fs0;
  while (fs > fs0 * 0.6 && wrapLines(text, fs, boxW, k) > maxLines) fs *= 0.95;
  return { fs, lines: Math.min(maxLines, wrapLines(text, fs, boxW, k)) };
};
const clampLines = (n: number): React.CSSProperties => ({ display: "-webkit-box", WebkitLineClamp: n, WebkitBoxOrient: "vertical", overflow: "hidden" });

// —— frames ——————————————————————————————————————————————————————————————————

type Chrome = { top: number; side: number; bottom: number; radius: number; screenRadius: number[] };
const chromeFor = (frame: string, sw: number, u: number): Chrome => {
  if (frame === "browser" || frame === "app") {
    const bar = clamp(sw * (frame === "app" ? 0.042 : 0.05), 30 * u, 54 * u);
    const r = bar * 0.34;
    return { top: bar, side: 0, bottom: 0, radius: r, screenRadius: [0, 0, r, r] };
  }
  if (frame === "phone") {
    const b = Math.max(9 * u, sw * 0.03);
    const sr = sw * 0.115;
    return { top: b, side: b, bottom: b, radius: sr + b, screenRadius: [sr, sr, sr, sr] };
  }
  if (frame === "card") {
    const r = Math.min(20 * u, sw * 0.03);
    return { top: 0, side: 0, bottom: 0, radius: r, screenRadius: [r, r, r, r] };
  }
  return { top: 0, side: 0, bottom: 0, radius: 0, screenRadius: [0, 0, 0, 0] };
};

const THEMES = {
  dark: { bar: "#1C1D21", pill: "#2B2D32", pillText: "#A3A6AD", dot: "#3E4046", edge: "rgba(255,255,255,0.09)", bezel: "#0C0D0F", bezelEdge: "#3A3C42" },
  light: { bar: "#ECEDF0", pill: "#FFFFFF", pillText: "#5F6368", dot: "#C8CAD0", edge: "rgba(0,0,0,0.10)", bezel: "#E4E5E8", bezelEdge: "#BFC1C7" },
};

/** Rounded-rectangle path (for the dim overlay with a focus hole). */
const rr = (x: number, y: number, w: number, h: number, r: number) => {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  return `M${x + k} ${y}H${x + w - k}A${k} ${k} 0 0 1 ${x + w} ${y + k}V${y + h - k}A${k} ${k} 0 0 1 ${x + w - k} ${y + h}H${x + k}A${k} ${k} 0 0 1 ${x} ${y + h - k}V${y + k}A${k} ${k} 0 0 1 ${x + k} ${y}Z`;
};

const mixCam = (A: Cam, B: Cam, q: number, dip: number): Cam => ({
  s: Math.exp(lerp(Math.log(A.s), Math.log(B.s), q)) * (1 - dip * Math.sin(Math.PI * q)),
  ax: lerp(A.ax, B.ax, q),
  ay: lerp(A.ay, B.ay, q),
  vx: lerp(A.vx, B.vx, q),
  vy: lerp(A.vy, B.vy, q),
});
const mixRect = (a: Rect, b: Rect, q: number): Rect => ({ x: lerp(a.x, b.x, q), y: lerp(a.y, b.y, q), w: lerp(a.w, b.w, q), h: lerp(a.h, b.h, q) });
const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 };

export const ScreenshotTour: React.FC<Record<string, unknown>> = (p) => {
  const brand = useBrand(p.brand);
  const box = useFrameBox();
  const t = useSeconds();
  const { u, width, height, safe, portrait, landscape } = box;
  const F = fonts(brand);
  const rendering = getRemotionEnvironment().isRendering;

  const endSec = Math.max(0.5, num(p.duration, DUR) / ALDS_FPS);
  const exit = str(p.exit, "fade");
  const k = exitOut(t, endSec, clamp(num(p.exitDur, 0.4), 0, 1.5), exit);
  const hl = resolveColor(p.hlColor, brand, "accent");
  const textColor = resolveColor(p.textColor, brand, "text");
  const showBg = bool(p.showBg, true);
  const ts = clamp(num(p.textSize, 1), 0.8, 1.3);
  const kD = charEm(brand.displayFont, 0);
  const kB = charEm(brand.bodyFont, 1);
  const shadowA = lightness(showBg ? resolveColor(p.bgColor, brand, "background") : "#000000") > 0.5 ? 0.2 : 0.55;

  // —— screenshot shape ——
  const aspectOpt = str(p.aspect, "auto");
  const manual = Object.prototype.hasOwnProperty.call(ASPECTS, aspectOpt);
  const src = isLocalAsset(p.screenshot) ? p.screenshot : null;
  const shot = useShotSize(manual ? null : src);
  const sizeUnknown = !manual && src !== null && shot.known && shot.size === null;
  if (sizeUnknown && rendering) {
    cancelRender(
      new Error(
        `ALDS: the pixel size of screenshot "${src}" (field "screenshot") cannot be read (an SVG without viewBox or width/height). Choose "Screenshot shape" in the Inspector, then export again.`,
      ),
    );
  }
  const aspect = manual ? ASPECTS[aspectOpt] : shot.size ? shot.size.w / shot.size.h : 16 / 10;
  const frame = ["browser", "app", "card", "phone", "none"].includes(str(p.frame, "browser")) ? str(p.frame, "browser") : "browser";
  const theme = THEMES[str(p.frameTheme, "dark") === "light" ? "light" : "dark"];

  // —— copy ——
  const kicker = str(p.kicker, "QUERRA · AI ANALYTICS").trim();
  const headline = str(p.headline, "Ask your data *anything.*").trim();
  const outroText = str(p.outro, "Answers your whole team *can trust.*").trim();
  const closing = outroText || headline;
  const headW = portrait
    ? width - 2 * Math.max(safe.left, safe.right)
    : landscape
      ? Math.min(width - safe.left - safe.right, 1500 * u)
      : width - safe.left - safe.right;
  const headFs0 = (portrait ? 76 : landscape ? 66 : 62) * u * ts;
  const H1 = fitText(headline, headFs0, headW, portrait ? 3 : 2, kD);
  const H2 = fitText(closing, headFs0, headW, portrait ? 3 : 2, kD);
  const kFs = 24 * u * ts;
  const headLines = Math.max(headline ? H1.lines * H1.fs : 0, closing ? H2.lines * H2.fs : 0) * 1.06;
  const headBlock = (kicker ? kFs * 1.3 + 18 * u : 0) + headLines;

  // —— overview layout (camera = 1) ——
  const sx0 = safe.left;
  const sx1 = width - safe.right;
  const sy0 = safe.top;
  const sy1 = height - safe.bottom;
  const size = clamp(num(p.size, 1), 0.6, 1.15);
  const gap = 46 * u;
  const bw = (portrait ? width * 0.88 : sx1 - sx0) * size;
  const bh = Math.max(200 * u, sy1 - sy0 - (headBlock > 0 ? headBlock + gap : 0)) * size;
  let sw = Math.min(bw, bh * aspect);
  for (let i = 0; i < 2; i++) {
    const c = chromeFor(frame, sw, u);
    sw = Math.min(bw - 2 * c.side, (bh - c.top - c.bottom) * aspect);
  }
  const ch = chromeFor(frame, sw, u);
  const sh = sw / aspect;
  const dw = sw + 2 * ch.side;
  const dh = sh + ch.top + ch.bottom;
  const groupH = (headBlock > 0 ? headBlock + gap : 0) + dh;
  // centred on the frame, kept inside the safe area
  const headTop = clamp(height / 2 - groupH / 2, sy0, Math.max(sy0, sy1 - groupH));
  const devX = width / 2 - dw / 2;
  const devY = headTop + (headBlock > 0 ? headBlock + gap : 0);
  const scrX = devX + ch.side;
  const scrY = devY + ch.top;
  const OV: Cam = { s: 1, ax: width / 2, ay: devY + dh / 2, vx: width / 2, vy: devY + dh / 2 };

  // —— stops ——
  const strength = clamp(num(p.zoom, 0.85), 0, 1);
  const maxZoom = clamp(num(p.maxZoom, 2.6), 1, 4);
  const posOpt = str(p.cardPos, "auto");
  const counter = bool(p.counter, true);
  const cardW = landscape ? Math.min(640 * u, (sx1 - sx0) * 0.36) : sx1 - sx0;
  const pad = (landscape ? 34 : 38) * u;
  const vGap = 40 * u;
  const stops = STOP_DEFAULTS.map((d, i) => {
    const n = i + 1;
    const title = str(p[`s${n}Title`], d.title).trim();
    const text = str(p[`s${n}Text`], d.text).trim();
    const x = clamp(num(p[`s${n}X`], d.x), 0, 98) / 100;
    const y = clamp(num(p[`s${n}Y`], d.y), 0, 98) / 100;
    const r: Rect = { x, y, w: clamp(num(p[`s${n}W`], d.w) / 100, 0.02, 1 - x), h: clamp(num(p[`s${n}H`], d.h) / 100, 0.02, 1 - y) };
    return {
      n,
      title,
      text,
      r,
      click: bool(p[`s${n}Click`], d.click),
      cx: clamp(num(p[`s${n}ClickX`], d.cx), 0, 100) / 100,
      cy: clamp(num(p[`s${n}ClickY`], d.cy), 0, 100) / 100,
    };
  })
    .filter((s) => s.title.length > 0)
    .map((s) => {
      // callout card: side and size first, then the viewport the focus is flown into
      const mid = landscape ? s.r.x + s.r.w / 2 : s.r.y + s.r.h / 2;
      const side = posOpt === "start" || posOpt === "end" ? posOpt : landscape ? (mid > 0.5 ? "start" : "end") : mid > 0.55 ? "start" : "end";
      const innerW = cardW - 2 * pad;
      const T = fitText(s.title, (landscape ? 50 : portrait ? 56 : 48) * u * ts, innerW, 2, kD);
      const D = fitText(s.text, (landscape ? 29 : portrait ? 32 : 29) * u * ts, innerW, 3, kB);
      const cardH = 2 * pad + (counter ? 46 * u : 0) + T.lines * T.fs * 1.08 + (D.lines ? 14 * u + D.lines * D.fs * 1.38 : 0);
      const card = landscape
        ? { x: side === "start" ? sx0 : sx1 - cardW, y: (sy0 + sy1) / 2 - cardH / 2 }
        : { x: sx0, y: side === "start" ? sy0 : sy1 - cardH };
      const vp = landscape
        ? side === "start"
          ? { x0: card.x + cardW + vGap, x1: sx1, y0: sy0, y1: sy1 }
          : { x0: sx0, x1: card.x - vGap, y0: sy0, y1: sy1 }
        : side === "start"
          ? { x0: sx0, x1: sx1, y0: card.y + cardH + vGap, y1: sy1 }
          : { x0: sx0, x1: sx1, y0: sy0, y1: card.y - vGap };
      const fw = s.r.w * sw;
      const fh = s.r.h * sh;
      const fit = Math.min(((vp.x1 - vp.x0) * 0.9) / fw, ((vp.y1 - vp.y0) * 0.9) / fh);
      const z = clamp(lerp(1, fit, strength), 0.5, maxZoom);
      const ax = scrX + (s.r.x + s.r.w / 2) * sw;
      const ay = scrY + (s.r.y + s.r.h / 2) * sh;
      // Focus centred in the viewport, then nudged (as little as possible) so the zoomed device covers
      // the frame on that axis, or sits wholly inside it when smaller — never so far that the focus
      // leaves the viewport. This keeps empty stage out of the shot when the focus is near an edge.
      const vx = (vp.x0 + vp.x1) / 2;
      const vy = (vp.y0 + vp.y1) / 2;
      const nudge = (d0: number, len: number, c1: number, f0: number, flen: number, v0: number, v1: number) => {
        const d = len >= c1 ? clamp(0, c1 - (d0 + len), -d0) : clamp(0, -d0, c1 - (d0 + len));
        const m = (v1 - v0) * 0.04;
        const lo = v0 + m - f0;
        const hi = v1 - m - (f0 + flen);
        return lo <= hi ? clamp(d, lo, hi) : (lo + hi) / 2;
      };
      const dx = nudge(vx + (devX - ax) * z, dw * z, width, vx + (scrX + s.r.x * sw - ax) * z, fw * z, vp.x0, vp.x1);
      const dy = nudge(vy + (devY - ay) * z, dh * z, height, vy + (scrY + s.r.y * sh - ay) * z, fh * z, vp.y0, vp.y1);
      const cam: Cam = { s: z, ax, ay, vx: vx + dx, vy: vy + dy };
      // 16:9: the side card lines up with the focus (inside the safe area)
      if (landscape) card.y = clamp(cam.vy - cardH / 2, sy0, sy1 - cardH);
      return { ...s, side, T, D, card, cam };
    });
  const N = stops.length;

  // —— timeline: overview → stops → (pull back) ——
  const pull = bool(p.pullBack, true) && N > 0;
  const intro0 = clamp(num(p.delay, 1.6), 0.2, 6);
  const move0 = clamp(num(p.inDur, 0.9), 0.3, 3);
  const outro0 = pull ? Math.max(1.5, readHold(plain(closing))) : 0;
  const fixed = intro0 + N * move0 + (pull ? move0 + outro0 : 0);
  // a short clip compresses intro / moves / outro (to 35 % at most) before stop holds drop below 1 s
  const f = N > 0 ? clamp((endSec - N * 1.0) / fixed, 0.35, 1) : 1;
  const M = move0 * f;
  const avail = Math.max(0, endSec - (intro0 * f + N * M + (pull ? M + outro0 * f : 0)));
  const weights = stops.map((s) => readHold(`${s.title} ${s.text}`));
  const wSum = weights.reduce((a, b) => a + b, 0) || 1;
  type Key = { cam: Cam; rect: Rect; dim: number; t0: number; hold: number };
  const keys: Key[] = [{ cam: OV, rect: FULL, dim: 0, t0: 0, hold: N > 0 ? intro0 * f : endSec }];
  stops.forEach((s, j) => keys.push({ cam: s.cam, rect: s.r, dim: 1, t0: 0, hold: (avail * weights[j]) / wSum }));
  if (pull) keys.push({ cam: OV, rect: FULL, dim: 0, t0: 0, hold: 0 });
  for (let i = 1; i < keys.length; i++) keys[i].t0 = keys[i - 1].t0 + keys[i - 1].hold + M;
  const last = keys[keys.length - 1];
  last.hold = Math.max(0.01, endSec - last.t0);

  const drift = clamp(num(p.drift, 0.03), 0, 0.1);
  const ease = easeOf(p.ease === undefined ? "move" : p.ease);
  let ki = keys.length - 1;
  for (let i = 0; i < keys.length - 1; i++)
    if (t < keys[i + 1].t0) {
      ki = i;
      break;
    }
  const K = keys[ki];
  const holdEnd = K.t0 + K.hold;
  const drifted = (c: Cam, amt: number): Cam => ({ ...c, s: c.s * (1 + drift * amt) });
  let cam: Cam;
  let rect: Rect;
  let dimK: number;
  let onK: number;
  if (t <= holdEnd || ki === keys.length - 1) {
    cam = drifted(K.cam, clamp01((t - K.t0) / K.hold));
    rect = K.rect;
    dimK = K.dim;
    onK = K.dim;
  } else {
    const B = keys[ki + 1];
    const q = ease(clamp01((t - holdEnd) / M));
    const both = K.dim > 0 && B.dim > 0;
    // a long hop between two close-ups pulls out a little mid-move, like a camera re-framing
    const dist = Math.hypot(K.cam.ax - B.cam.ax, K.cam.ay - B.cam.ay) * Math.min(K.cam.s, B.cam.s);
    cam = mixCam(drifted(K.cam, 1), B.cam, q, both ? clamp((dist / width) * 0.3, 0, 0.3) : 0);
    rect = mixRect(K.rect, B.rect, q);
    dimK = lerp(K.dim, B.dim, q);
    onK = both ? 1 : B.dim > 0 ? clamp01((q - 0.55) / 0.45) : clamp01(1 - q / 0.35);
  }

  // —— world → screen ——
  const S = cam.s;
  const P = (x: number, y: number) => ({ x: cam.vx + (x - cam.ax) * S, y: cam.vy + (y - cam.ay) * S });
  const dev = P(devX, devY);
  const DW = dw * S;
  const DH = dh * S;
  const scr = P(scrX, scrY);
  const SW = sw * S;
  const SH = sh * S;
  const fr = { x: scr.x + rect.x * SW, y: scr.y + rect.y * SH, w: rect.w * SW, h: rect.h * SH };
  const rF = 14 * u;
  const dim = clamp(num(p.dim, 0.6), 0, 0.9) * dimK;
  const blur = clamp(num(p.blur, 4), 0, 16) * u * dimK;
  const scrRadius = ch.screenRadius.map((r) => `${r * S}px`).join(" ");

  // —— intro entrance (device) and headline ——
  const entrance = str(p.entrance, "tilt");
  const eq = prog(t, 0.05, 1.1, EASE.arrive);
  const devTf =
    eq >= 1
      ? undefined
      : entrance === "rise"
        ? `translateY(${lerp(200, 0, eq) * u}px)`
        : entrance === "zoom"
          ? `scale(${lerp(1.16, 1, eq)})`
          : `perspective(${2600 * u}px) translateY(${lerp(150, 0, eq) * u}px) rotateX(${lerp(30, 0, eq)}deg) scale(${lerp(0.9, 1, eq)})`;
  const firstMove = N > 0 ? keys[0].hold : Infinity;
  const hOut = prog(t, firstMove - 0.05, 0.45, EASE.leave);
  const outroAt = pull ? keys[keys.length - 1].t0 - 0.35 * M : Infinity;
  const renderWords = (text: string, t0: number, fs: number, lines: number, key: string) => {
    const words = parseWords(text);
    const nodes: React.ReactNode[] = [];
    words.forEach((w, i) => {
      if (i > 0) nodes.push(w.line !== words[i - 1].line ? <br key={`b${i}`} /> : " ");
      const q = prog(t, t0 + i * 0.06, 0.75, EASE.arrive);
      nodes.push(
        <span key={i} style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", paddingBottom: "0.12em", marginBottom: "-0.12em" }}>
          <span style={{ display: "inline-block", transform: `translateY(${lerp(112, 0, q)}%)`, color: w.accent ? hl : undefined }}>{w.text}</span>
        </span>,
      );
    });
    return (
      <div
        {...field(key)}
        style={{ font: `700 ${fs}px/1.06 ${F.display}`, letterSpacing: "-0.03em", color: textColor, maxHeight: fs * 1.06 * lines + fs * 0.2, overflow: "hidden", textWrap: "balance" }}
      >
        {nodes}
      </div>
    );
  };
  const kickerAt = (t0: number) => prog(t, t0, 0.6, EASE.arrive);
  const showOutro = t >= outroAt;
  const showIntro = hOut < 1 && !showOutro;

  // —— draw ——
  const shadow = frame === "none" ? undefined : `0 ${46 * u * S}px ${120 * u * S}px rgba(0,0,0,${shadowA}), 0 0 0 ${1.5 * u}px ${theme.edge}`;
  const imgStyle: React.CSSProperties = { position: "absolute", left: 0, top: 0, width: SW, height: SH, maxWidth: "none", objectPosition: "50% 0%" };
  const barH = ch.top * S;
  const dotD = barH * 0.24;
  const url = str(p.url, "app.querra.example/reports/q3-review");
  const activeStop = stops[clamp(ki - 1, 0, Math.max(0, N - 1))];

  return (
    <AbsoluteFill style={{ background: showBg ? resolveColor(p.bgColor, brand, "background") : undefined, overflow: "hidden", ...exitStyle(k, exit, u) }}>
      {showBg && <Stage brand={brand} base={resolveColor(p.bgColor, brand, "background")} u={u} glowY={((devY + dh / 2) / height) * 100} />}

      <AbsoluteFill style={{ transform: devTf, transformOrigin: `${width / 2}px ${devY + dh / 2}px`, opacity: clamp01(eq * 2.2) }}>
        {/* device */}
        <div
          style={{
            position: "absolute",
            left: dev.x,
            top: dev.y,
            width: DW,
            height: DH,
            borderRadius: ch.radius * S,
            overflow: "hidden",
            background: frame === "phone" ? theme.bezel : frame === "browser" || frame === "app" ? theme.bar : "transparent",
            boxShadow: shadow,
          }}
        >
          {(frame === "browser" || frame === "app") && (
            <div style={{ position: "absolute", left: 0, top: 0, width: DW, height: barH, borderBottom: `${Math.max(1, u * S)}px solid ${theme.edge}`, boxSizing: "border-box" }}>
              {[0, 1, 2].map((i) => (
                <div key={i} style={{ position: "absolute", left: barH * 0.42 + i * dotD * 1.75, top: barH / 2 - dotD / 2, width: dotD, height: dotD, borderRadius: "50%", background: theme.dot }} />
              ))}
              {frame === "browser" ? (
                <div
                  {...field("url")}
                  style={{
                    position: "absolute",
                    left: DW * 0.27,
                    width: DW * 0.46,
                    top: barH * 0.2,
                    height: barH * 0.6,
                    borderRadius: barH,
                    background: theme.pill,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: barH * 0.14,
                    font: `500 ${barH * 0.3}px ${F.body}`,
                    color: theme.pillText,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                  }}
                >
                  <svg width={barH * 0.24} height={barH * 0.28} viewBox="0 0 12 14" style={{ flex: "none" }}>
                    <rect x="1" y="6" width="10" height="7.5" rx="2" fill={theme.pillText} />
                    <path d="M3.4 6V4.3a2.6 2.6 0 015.2 0V6" fill="none" stroke={theme.pillText} strokeWidth="1.6" />
                  </svg>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{url}</span>
                </div>
              ) : (
                <div
                  {...field("url")}
                  style={{
                    position: "absolute",
                    left: DW * 0.2,
                    width: DW * 0.6,
                    top: 0,
                    height: barH,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    font: `600 ${barH * 0.32}px ${F.body}`,
                    color: theme.pillText,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                  }}
                >
                  {url}
                </div>
              )}
            </div>
          )}
          <div style={{ position: "absolute", left: ch.side * S, top: ch.top * S, width: SW, height: SH, borderRadius: scrRadius, overflow: "hidden", background: "#0B0B0C" }}>
            <AssetImg
              src={p.screenshot}
              fieldKey="screenshot"
              fit="cover"
              emptyLabel="Add a screenshot"
              style={{ ...imgStyle, filter: blur > 0.05 ? `blur(${blur}px)` : undefined }}
            />
          </div>
          {frame === "phone" && (
            <>
              <div style={{ position: "absolute", left: DW / 2 - SW * 0.15, top: ch.top * S + SW * 0.028, width: SW * 0.3, height: SW * 0.085, borderRadius: SW, background: "#000" }} />
              <div style={{ position: "absolute", inset: 0, borderRadius: ch.radius * S, boxShadow: `inset 0 0 0 ${Math.max(1, 2 * u * S)}px ${theme.bezelEdge}` }} />
            </>
          )}
        </div>

        {/* sharp focus region over the blurred screenshot */}
        {blur > 0.05 && src && (
          <div style={{ position: "absolute", left: scr.x, top: scr.y, width: SW, height: SH, borderRadius: scrRadius, overflow: "hidden" }}>
            <div
              style={{
                position: "absolute",
                inset: 0,
                clipPath: `inset(${fr.y - scr.y}px ${scr.x + SW - fr.x - fr.w}px ${scr.y + SH - fr.y - fr.h}px ${fr.x - scr.x}px round ${rF}px)`,
              }}
            >
              <AssetImg src={p.screenshot} fit="cover" style={imgStyle} />
            </div>
          </div>
        )}

        {/* dim the device except the focus */}
        {dim > 0.005 && (
          <svg style={{ position: "absolute", left: 0, top: 0, width, height, overflow: "visible", pointerEvents: "none" }}>
            <path d={`${rr(dev.x, dev.y, DW, DH, ch.radius * S)} ${rr(fr.x, fr.y, fr.w, fr.h, rF)}`} fillRule="evenodd" fill={alpha(brand.background, dim)} />
          </svg>
        )}
      </AbsoluteFill>

      {/* focus outline */}
      {onK > 0.01 && activeStop && (
        <div
          {...field(`s${activeStop.n}X`)}
          style={{
            position: "absolute",
            left: fr.x - 7 * u,
            top: fr.y - 7 * u,
            width: fr.w + 14 * u,
            height: fr.h + 14 * u,
            boxSizing: "border-box",
            borderRadius: rF + 7 * u,
            border: `${4 * u}px solid ${hl}`,
            opacity: onK,
            boxShadow: bool(p.glow, true) ? `0 0 0 ${7 * u}px ${alpha(hl, 0.16)}, 0 0 ${48 * u}px ${alpha(hl, 0.55)}` : undefined,
          }}
        />
      )}

      {/* cursor clicks */}
      {stops.map((s, j) => {
        if (!s.click) return null;
        const key = keys[j + 1];
        const ta = key.t0;
        const kk = clamp(key.hold / 1.6, 0.4, 1);
        const c0 = ta + 0.1 * kk;
        const press = ta + 0.75 * kk;
        const leaveAt = key.t0 + key.hold;
        const vis = prog(t, c0 - 0.05, 0.2, EASE.linear) * (1 - prog(t, leaveAt - 0.05, 0.25, EASE.leave));
        if (vis <= 0) return null;
        const glide = prog(t, c0, 0.6 * kk, EASE.arrive);
        const pt = P(scrX + s.cx * sw, scrY + s.cy * sh);
        const x = pt.x + (1 - glide) * 110 * u;
        const y = pt.y + (1 - glide) * 150 * u;
        const pressS = 1 - 0.16 * Math.sin(Math.PI * clamp01((t - press) / 0.22));
        const rq = prog(t, press, 0.75, EASE.arrive);
        return (
          <React.Fragment key={s.n}>
            {t > press && rq < 1 && (
              <div
                style={{
                  position: "absolute",
                  left: pt.x - lerp(10, 70, rq) * u,
                  top: pt.y - lerp(10, 70, rq) * u,
                  width: lerp(20, 140, rq) * u,
                  height: lerp(20, 140, rq) * u,
                  borderRadius: "50%",
                  border: `${4 * u}px solid ${alpha(hl, 1 - rq)}`,
                  background: alpha(hl, 0.22 * (1 - rq)),
                }}
              />
            )}
            <svg
              {...field(`s${s.n}Click`)}
              width={40 * u}
              height={52 * u}
              viewBox="0 0 24 31"
              style={{
                position: "absolute",
                left: x - 2 * u,
                top: y - 2 * u,
                opacity: vis,
                overflow: "visible",
                transform: `scale(${pressS})`,
                transformOrigin: "0 0",
                filter: `drop-shadow(0 ${6 * u}px ${10 * u}px rgba(0,0,0,0.45))`,
              }}
            >
              <path d="M1.5 1.5V24.5L7.6 18.8L11.6 28L16 26.1L12 17.1H20.4Z" fill="#FFFFFF" stroke="#0B0B0C" strokeWidth="1.7" strokeLinejoin="round" />
            </svg>
          </React.Fragment>
        );
      })}

      {/* callout cards */}
      {stops.map((s, j) => {
        const key = keys[j + 1];
        const ta = key.t0;
        const lastHold = j === N - 1 && !pull;
        const cin = prog(t, ta - 0.25, 0.6, EASE.arrive);
        const cout = lastHold ? 0 : prog(t, ta + key.hold, 0.3, EASE.leave);
        if (cin <= 0 || cout >= 1) return null;
        const tq = prog(t, ta - 0.12, 0.65, EASE.arrive);
        const dq = prog(t, ta + 0.08, 0.6, EASE.arrive);
        const fill = clamp01((t - ta) / Math.max(0.1, key.hold));
        const off = (1 - cin) * 44 * u - cout * 20 * u;
        const dir = s.side === "start" ? -1 : 1;
        return (
          <div
            key={s.n}
            style={{
              position: "absolute",
              left: s.card.x,
              top: s.card.y,
              width: cardW,
              boxSizing: "border-box",
              padding: pad,
              borderRadius: brand.radius * u,
              background: alpha(brand.surface, 0.96),
              border: `${1.5 * u}px solid ${alpha(brand.text, 0.1)}`,
              boxShadow: `0 ${30 * u}px ${80 * u}px rgba(0,0,0,${shadowA * 0.9})`,
              opacity: clamp01(cin * 1.6) * (1 - cout),
              transform: landscape ? `translateX(${dir * off}px)` : `translateY(${dir * off}px)`,
            }}
          >
            {counter && (
              <div style={{ display: "flex", alignItems: "center", gap: 16 * u, height: 26 * u, marginBottom: 20 * u }}>
                <span style={{ font: `700 ${22 * u * ts}px ${F.mono}`, color: hl, letterSpacing: "0.12em", whiteSpace: "nowrap" }}>
                  {pad2(j + 1)} / {pad2(N)}
                </span>
                <div style={{ display: "flex", gap: 6 * u, flex: 1 }}>
                  {stops.map((_, i) => (
                    <div key={i} style={{ flex: 1, maxWidth: 46 * u, height: 4 * u, borderRadius: 2 * u, background: alpha(brand.text, 0.16), overflow: "hidden" }}>
                      <div style={{ width: `${(i < j ? 1 : i === j ? fill : 0) * 100}%`, height: "100%", background: hl }} />
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div style={{ overflow: "hidden", paddingBottom: s.T.fs * 0.24, marginBottom: -s.T.fs * 0.2 }}>
              <div
                {...field(`s${s.n}Title`)}
                style={{
                  font: `700 ${s.T.fs}px/1.08 ${F.display}`,
                  letterSpacing: "-0.02em",
                  color: textColor,
                  transform: `translateY(${lerp(110, 0, tq)}%)`,
                  ...clampLines(2),
                }}
              >
                {s.title}
              </div>
            </div>
            {s.text && (
              <div
                {...field(`s${s.n}Text`)}
                style={{
                  marginTop: 10 * u,
                  font: `400 ${s.D.fs}px/1.38 ${F.body}`,
                  color: brand.muted,
                  opacity: dq,
                  transform: `translateY(${lerp(14, 0, dq) * u}px)`,
                  ...clampLines(3),
                }}
              >
                {s.text}
              </div>
            )}
          </div>
        );
      })}

      {/* headline (overview) and closing line (pull-back) */}
      {(showIntro || showOutro) && (headline || kicker) && (
        <div
          style={{
            position: "absolute",
            left: (width - headW) / 2,
            width: headW,
            top: headTop,
            textAlign: "center",
            opacity: showOutro ? 1 : 1 - hOut,
            transform: showOutro ? undefined : `translateY(${-36 * u * hOut}px)`,
          }}
        >
          {kicker && (
            <div
              {...field("kicker")}
              style={{
                font: `600 ${kFs}px ${F.mono}`,
                letterSpacing: "0.22em",
                textTransform: "uppercase",
                color: hl,
                marginBottom: 18 * u,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                opacity: kickerAt(showOutro ? outroAt : 0.1),
                transform: `translateY(${lerp(16, 0, kickerAt(showOutro ? outroAt : 0.1)) * u}px)`,
              }}
            >
              {kicker}
            </div>
          )}
          {showOutro
            ? closing && renderWords(closing, outroAt + 0.08, H2.fs, H2.lines, outroText ? "outro" : "headline")
            : headline && renderWords(headline, 0.22, H1.fs, H1.lines, "headline")}
        </div>
      )}

      {sizeUnknown && (
        <div
          {...field("aspect")}
          style={{
            position: "absolute",
            left: sx0,
            right: safe.right,
            top: sy0,
            padding: 20 * u,
            borderRadius: 16 * u,
            background: "rgba(0,0,0,0.75)",
            border: `${3 * u}px dashed rgba(255,255,255,0.4)`,
            color: "#fff",
            font: `600 ${28 * u}px ${F.body}`,
            textAlign: "center",
          }}
        >
          Screenshot size unknown: choose “Screenshot shape”
        </div>
      )}
    </AbsoluteFill>
  );
};

// —— schema ——————————————————————————————————————————————————————————————————

const stopFields = (): PropField[] =>
  STOP_DEFAULTS.flatMap((d, i) => {
    const n = i + 1;
    const g = `Stop ${n}`;
    const pct = (key: string, label: string, v: number): PropField => ({ type: "slider", key, label, default: v, min: 0, max: 100, step: 0.5, unit: "%", group: g });
    return [
      { type: "text", key: `s${n}Title`, label: "Title (empty = stop skipped)", default: d.title, group: g },
      { type: "textarea", key: `s${n}Text`, label: "Description", default: d.text, group: g },
      pct(`s${n}X`, "Focus left", d.x),
      pct(`s${n}Y`, "Focus top", d.y),
      pct(`s${n}W`, "Focus width", d.w),
      pct(`s${n}H`, "Focus height", d.h),
      { type: "boolean", key: `s${n}Click`, label: "Cursor click", default: d.click, group: g },
      pct(`s${n}ClickX`, "Click point X", d.cx),
      pct(`s${n}ClickY`, "Click point Y", d.cy),
    ] as PropField[];
  });

export const screenshotTourCard: AldsCardDef = {
  id: "alds-callout-screenshot-tour",
  name: "Screenshot Feature Tour",
  category: "ALDS · Feature callout",
  durationInFrames: DUR,
  width: 1080,
  height: 1920,
  component: ScreenshotTour,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary:
    "Your website or app screenshot in a browser, app or phone frame; the camera flies to up to four feature regions, dims the rest, outlines the focus, clicks, and pairs each stop with a readable callout card.",
  alds: {
    category: "callout",
    tags: ["screenshot", "saas", "app", "website", "ai tool", "feature tour", "ui", "zoom", "camera", "walkthrough"],
    formats: ["9:16", "4:5", "16:9", "1:1"],
  },
  schema: [
    { type: "text", key: "kicker", label: "Kicker", default: "QUERRA · AI ANALYTICS", group: "Content" },
    { type: "textarea", key: "headline", label: "Headline (*word* = accent, new line = break)", default: "Ask your data *anything.*", group: "Content" },
    { type: "textarea", key: "outro", label: "Closing line (empty = headline)", default: "Answers your whole team *can trust.*", group: "Content" },
    { type: "image", key: "screenshot", label: "Screenshot", default: SHOT, group: "Screenshot" },
    {
      type: "select",
      key: "aspect",
      label: "Screenshot shape",
      default: "auto",
      options: [
        { value: "auto", label: "Auto (read from the image)" },
        { value: "16:10", label: "16:10 (crop from top)" },
        { value: "16:9", label: "16:9 (crop from top)" },
        { value: "3:2", label: "3:2 (crop from top)" },
        { value: "4:3", label: "4:3 (crop from top)" },
        { value: "1:1", label: "1:1 (crop from top)" },
        { value: "4:5", label: "4:5 (crop from top)" },
        { value: "9:16", label: "9:16 (crop from top)" },
        { value: "9:19.5", label: "Phone 9:19.5 (crop from top)" },
      ],
      group: "Screenshot",
    },
    {
      type: "select",
      key: "frame",
      label: "Frame",
      default: "browser",
      options: [
        { value: "browser", label: "Browser window" },
        { value: "app", label: "App window" },
        { value: "card", label: "Rounded card" },
        { value: "phone", label: "Phone" },
        { value: "none", label: "None (as is)" },
      ],
      group: "Screenshot",
    },
    {
      type: "select",
      key: "frameTheme",
      label: "Frame colour",
      default: "dark",
      options: [
        { value: "dark", label: "Dark" },
        { value: "light", label: "Light" },
      ],
      group: "Screenshot",
    },
    { type: "text", key: "url", label: "Address / window title", default: "app.querra.example/reports/q3-review", group: "Screenshot" },
    { type: "slider", key: "size", label: "Overview size", default: 1, min: 0.6, max: 1.15, step: 0.01, unit: "×", group: "Screenshot" },
    ...stopFields(),
    { type: "slider", key: "zoom", label: "Zoom strength", default: 0.85, min: 0, max: 1, step: 0.05, group: "Camera" },
    { type: "slider", key: "maxZoom", label: "Max zoom", default: 2.6, min: 1, max: 4, step: 0.1, unit: "×", group: "Camera" },
    { type: "slider", key: "drift", label: "Slow push while holding", default: 0.03, min: 0, max: 0.1, step: 0.005, unit: "×", group: "Camera" },
    { type: "boolean", key: "pullBack", label: "Pull back to overview at the end", default: true, group: "Camera" },
    { type: "slider", key: "dim", label: "Dim outside focus", default: 0.6, min: 0, max: 0.9, step: 0.05, group: "Highlight" },
    { type: "slider", key: "blur", label: "Blur outside focus", default: 4, min: 0, max: 16, step: 0.5, unit: "px", group: "Highlight" },
    { type: "boolean", key: "glow", label: "Outline glow", default: true, group: "Highlight" },
    { type: "brandColor", key: "hlColor", label: "Outline / cursor / accent", default: "accent", group: "Highlight" },
    {
      type: "select",
      key: "cardPos",
      label: "Callout position",
      default: "auto",
      options: [
        { value: "auto", label: "Auto (away from the focus)" },
        { value: "start", label: "Top (left in 16:9)" },
        { value: "end", label: "Bottom (right in 16:9)" },
      ],
      group: "Callout",
    },
    { type: "boolean", key: "counter", label: "Step counter", default: true, group: "Callout" },
    { type: "slider", key: "textSize", label: "Text size", default: 1, min: 0.8, max: 1.3, step: 0.02, unit: "×", group: "Callout" },
    { type: "brandColor", key: "textColor", label: "Title colour", default: "text", group: "Callout" },
    ...backgroundFields(true),
    ...animationFields({ delay: 1.6, inDur: 0.9, ease: "move", stagger: null }).flatMap((f): PropField[] => {
      if (f.key === "delay") return [{ ...f, label: "Overview before the tour", min: 0.2, max: 5 } as PropField];
      if (f.key === "inDur") return [{ ...f, label: "Camera move length", min: 0.3, max: 2.5 } as PropField];
      if (f.key === "ease")
        return [
          { ...f, label: "Camera easing" } as PropField,
          {
            type: "select",
            key: "entrance",
            label: "Screenshot entrance",
            default: "tilt",
            options: [
              { value: "tilt", label: "Tilt up" },
              { value: "rise", label: "Rise" },
              { value: "zoom", label: "Settle (scale down)" },
            ],
            group: "Animation",
          },
        ];
      return [f];
    }),
  ],
};
