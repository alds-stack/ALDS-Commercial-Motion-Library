import React from "react";
import { AbsoluteFill } from "remotion";
import type { AldsCardDef, PropField } from "../types";
import { ALDS_FPS, EASE, EASE_OPTIONS, clamp01, easeOf, exitOut, exitStyle, lerp, prog } from "../motion";
import { byShape, textInsets, useFrameBox } from "../layout";
import { alpha, resolveColor, type BrandColorKey } from "../brand";
import { AssetImg, Grain, bool, field, fonts, num, parseWords, str, useBrand, useSeconds, type Word } from "../ui";
import { animationFields } from "../schema";

/**
 * Dual-Layer Reveal — two independently framed image layers and one reveal between them.
 * Layer A is the base ("before" / background plate), layer B the top ("after" / a second shot /
 * a transparent product cutout). Each layer has its own fit, focal point, scale, tint and depth
 * motion. Four reveals: a linear wipe (any direction, optional tilt, soft edge, divider + handle),
 * an iris from a point, a split (A parts like doors along the same axis) and a lift (B rises over A
 * while A falls out of focus: foreground/background separation). Wipe, iris and split can stop
 * part-way ("hold") for a before/after comparison, optionally sweeping past and settling back.
 * Typography sits in front of both layers or between them. All reveal timing is a share of the
 * clip, so a longer or shorter clip keeps the same rhythm.
 */
const DUR = 150;
const DEMO = "alds/demo/dual-layer";
const HEADLINE = "Ten minutes to\n*box-fresh.*";

const STYLES = ["wipe", "iris", "split", "lift"] as const;
type Style = (typeof STYLES)[number];
/** CSS gradient angle of the reveal's travel direction (0deg = towards the top). */
const DIRECTIONS: Record<string, number> = { rtl: 270, ltr: 90, btt: 0, ttb: 180, diagUp: 60, diagDown: 120 };
const DIRECTION_KEYS = Object.keys(DIRECTIONS);
const AUTO_EASE: Record<Style, string> = { wipe: "move", iris: "arrive", split: "move", lift: "lift" };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const pick = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);
const smooth = (a: number, b: number, x: number) => {
  const q = clamp01((x - a) / (b - a));
  return q * q * (3 - 2 * q);
};

// ---------- headline fitting ----------
/** Conservative glyph widths (em). The browser does the real wrapping; this only picks a size that
 *  needs no more than `maxLines`, and errs wide so the real text never needs more lines than planned. */
const charEm = (ch: string) => {
  if (/[A-Z]/.test(ch)) return /[MW]/.test(ch) ? 0.94 : /[IJ]/.test(ch) ? 0.36 : 0.72;
  if (/[a-z]/.test(ch)) return /[mw]/.test(ch) ? 0.86 : /[ijlt]/.test(ch) ? 0.32 : 0.58;
  if (/[0-9]/.test(ch)) return 0.64;
  if (/\s/.test(ch)) return 0.3;
  return 0.46;
};
const FONT_WIDTH: Record<string, number> = { Anton: 0.82, Montserrat: 1.12, "Playfair Display": 1.04 };
const wordEm = (w: string) => [...w].reduce((s, ch) => s + charEm(ch), 0);
const countLines = (words: Word[], maxEm: number) => {
  const explicit = Math.max(1, ...words.map((w) => w.line + 1));
  let lines = 0;
  for (let li = 0; li < explicit; li++) {
    const ws = words.filter((w) => w.line === li);
    if (!ws.length) continue;
    let cur = 0;
    lines++;
    for (const w of ws) {
      const e = wordEm(w.text);
      if (cur > 0 && cur + 0.3 + e > maxEm) {
        lines++;
        cur = e;
      } else cur += (cur > 0 ? 0.3 : 0) + e;
    }
  }
  return lines;
};
/** Largest size ≤ base that fits `maxLines`; at the minimum size, words are dropped from the end ("…"). */
const fitHeadline = (src: Word[], widthPx: number, base: number, min: number, maxLines: number, k: number) => {
  if (!src.length) return { fs: base, words: src, lines: 0 };
  let fs = base;
  for (let i = 0; i < 40; i++) {
    const maxEm = widthPx / (fs * k);
    const longest = Math.max(0, ...src.map((w) => wordEm(w.text)));
    const n = countLines(src, maxEm);
    if ((n <= maxLines && longest <= maxEm) || fs <= min) {
      if (n <= maxLines) return { fs, words: src, lines: Math.max(1, n) };
      const kept = [...src];
      while (kept.length > 1) {
        kept.pop();
        const last = kept[kept.length - 1];
        const trial = [...kept.slice(0, -1), { ...last, text: `${last.text}…` }];
        if (countLines(trial, maxEm) <= maxLines) return { fs, words: trial, lines: maxLines };
      }
      return { fs, words: kept, lines: 1 };
    }
    fs = Math.max(min, fs * 0.93);
  }
  return { fs, words: src, lines: maxLines };
};

// ---------- layers ----------
type LayerSpec = {
  src: unknown;
  key: "imageA" | "imageB";
  label: string;
  fit: "cover" | "contain";
  fx: number;
  fy: number;
  zoom: number;
  tint: string;
  tintAmt: number;
};

const readLayer = (p: Record<string, unknown>, s: "A" | "B", tintDefault: BrandColorKey, brandTint: (v: unknown, d: BrandColorKey) => string): LayerSpec => ({
  src: p[`image${s}`],
  key: `image${s}` as LayerSpec["key"],
  label: s === "A" ? "Add layer A (base / before)" : "Add layer B (top / after)",
  fit: pick(p[`fit${s}`], ["cover", "contain"] as const, "cover"),
  fx: clamp(num(p[`focus${s}X`], 50), 0, 100) / 100,
  fy: clamp(num(p[`focus${s}Y`], 36), 0, 100) / 100,
  zoom: clamp(num(p[`zoom${s}`], 1), 0.3, 3),
  tint: brandTint(p[`tint${s}`], tintDefault),
  tintAmt: clamp(num(p[`tintAmt${s}`], 0), 0, 0.9),
});

const tintId = (L: LayerSpec) => `alds-dlr-${L.key}-${L.tint.replace(/[^0-9a-z]/gi, "")}-${Math.round(L.tintAmt * 100)}`;

/** Colour tint that follows the image's own alpha, so a transparent cutout is tinted, not its box. */
const TintFilter: React.FC<{ L: LayerSpec }> = ({ L }) =>
  L.tintAmt > 0 ? (
    <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
      <filter id={tintId(L)} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
        <feFlood floodColor={L.tint} floodOpacity={L.tintAmt} result="flood" />
        <feComposite in="flood" in2="SourceAlpha" operator="in" result="tint" />
        <feMerge>
          <feMergeNode in="SourceGraphic" />
          <feMergeNode in="tint" />
        </feMerge>
      </filter>
    </svg>
  ) : null;

/** One layer, framed: fit + focal point (object-position) + scale around that point. Scale is
 *  applied to the box, not as a transform, so vector and large images stay sharp. */
const LayerImg: React.FC<{ L: LayerSpec; W: number; H: number }> = ({ L, W, H }) => {
  const w = W * L.zoom;
  const h = H * L.zoom;
  return (
    <AssetImg
      src={L.src}
      fit={L.fit}
      fieldKey={L.key}
      emptyLabel={L.label}
      style={{
        position: "absolute",
        left: (W - w) * L.fx,
        top: (H - h) * L.fy,
        width: w,
        height: h,
        maxWidth: "none",
        objectPosition: `${L.fx * 100}% ${L.fy * 100}%`,
        filter: L.tintAmt > 0 ? `url(#${tintId(L)})` : undefined,
      }}
    />
  );
};

export const DualLayerReveal: React.FC<Record<string, unknown>> = (p) => {
  const brand = useBrand(p.brand);
  const box = useFrameBox();
  const t = useSeconds();
  const { u, width: W, height: H, safe, landscape } = box;
  const F = fonts(brand);
  const color = (v: unknown, d: BrandColorKey) => resolveColor(v, brand, d);

  const endSec = Math.max(0.5, num(p.duration, DUR) / ALDS_FPS);
  const exit = str(p.exit, "fade");
  const exitDur = clamp(num(p.exitDur, 0.4), 0, 1.5);
  const k = exitOut(t, endSec, exitDur, exit);

  // ---- reveal timeline (share of the clip) ----
  const style = pick(p.style, STYLES, "wipe");
  const rStart = (clamp(num(p.revealStart, 16), 0, 90) / 100) * endSec;
  const rLen = Math.max(0.2, Math.min((clamp(num(p.revealLen, 36), 3, 90) / 100) * endSec, endSec - exitDur - rStart));
  const easeName = str(p.revealEase, "auto");
  const rEase = easeOf(easeName === "auto" ? AUTO_EASE[style] : easeName);
  // the stop applies to the wipe (the before/after slider); iris, split and lift always finish
  const hold = style === "wipe" ? clamp(num(p.holdAt, 50), 5, 100) / 100 : 1;
  const sweep = bool(p.sweep, true) && hold < 0.995;
  const q = clamp01((t - rStart) / rLen);
  let pr: number;
  if (sweep) {
    // past the hold point, then settle back onto it (the before/after "show both" beat)
    const peak = Math.min(1, hold + Math.max(0.12, (1 - hold) * 0.45));
    const cut = 0.62;
    pr = q < cut ? peak * rEase(q / cut) : lerp(peak, hold, EASE.move((q - cut) / (1 - cut)));
  } else pr = hold * rEase(q);
  const rq = clamp01(rEase(q)); // monotonic reveal progress for depth motion

  // ---- direction geometry ----
  const dirKey = pick(p.direction, DIRECTION_KEYS, "rtl");
  const angle = DIRECTIONS[dirKey] + clamp(num(p.tilt, 0), -30, 30);
  const rad = (angle * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const ex = -dy;
  const ey = dx;
  const Lg = Math.abs(W * dx) + Math.abs(H * dy); // CSS gradient-line length for this angle
  const Le = Math.abs(W * ex) + Math.abs(H * ey); // frame extent along the edge
  const cx = W / 2;
  const cy = H / 2;
  const soft = clamp(num(p.softness, 0), 0, 300) * u;

  // ---- layers ----
  const A = readLayer(p, "A", "background", color);
  const B = readLayer(p, "B", "accent", color);
  const push = clamp(num(p.push, 0.05), 0, 0.3);
  const depthA = clamp(num(p.depthA, 0), 0, 1);
  const depthB = clamp(num(p.depthB, 0), 0, 1);
  const cam = 1 + push * clamp01(t / endSec);
  const moveA = `translate(${dx * 60 * u * depthA * rq}px, ${dy * 60 * u * depthA * rq}px) scale(${1 + 0.08 * depthA * rq})`;
  const moveB = `translate(${-dx * 80 * u * depthB * (1 - rq)}px, ${-dy * 80 * u * depthB * (1 - rq)}px) scale(${1 + 0.1 * depthB * (1 - rq)})`;
  const originA = `${A.fx * 100}% ${A.fy * 100}%`;
  const originB = `${B.fx * 100}% ${B.fy * 100}%`;

  // lift: B travels in along the direction with an overshooting rise; A falls out of focus behind it
  const lq = rEase(q);
  const liftDist = 0.3 * Lg;
  const liftShadow = clamp(num(p.liftShadow, 0.6), 0, 1);
  const depthBlur = clamp(num(p.depthBlur, 10), 0, 30) * u;
  const liftB =
    style === "lift"
      ? `translate(${-dx * liftDist * (1 - lq)}px, ${-dy * liftDist * (1 - lq)}px) scale(${lerp(0.86, 1, lq)})`
      : "";

  // ---- masks ----
  const pos = lerp(-soft / 2, Lg + soft / 2, pr); // edge position along the gradient line
  const wipeMask = `linear-gradient(${angle}deg, #000 ${pos - soft / 2}px, transparent ${pos + soft / 2 + 1}px)`;
  const ox = (clamp(num(p.originX, 50), 0, 100) / 100) * W;
  const oy = (clamp(num(p.originY, 33), 0, 100) / 100) * H;
  const maxR = Math.max(Math.hypot(ox, oy), Math.hypot(W - ox, oy), Math.hypot(ox, H - oy), Math.hypot(W - ox, H - oy));
  const irisR = lerp(0, maxR + soft, pr);
  const irisMask = `radial-gradient(circle at ${ox}px ${oy}px, #000 ${Math.max(0, irisR - soft)}px, transparent ${irisR + 1}px)`;
  const mask = style === "wipe" ? wipeMask : style === "iris" ? irisMask : undefined;

  // ---- divider ----
  const divOn = bool(p.divider, true) && style !== "lift";
  const divColor = color(p.dividerColor, "text");
  const divW = clamp(num(p.dividerWidth, 4), 1, 16) * u;
  const divOp = smooth(0, 0.04, pr) * (1 - smooth(0.965, 1, pr));
  const edgeX = cx + dx * (pos - Lg / 2);
  const edgeY = cy + dy * (pos - Lg / 2);
  const hOff = (clamp(num(p.handlePos, 33), 5, 95) / 100 - 0.5) * Le;
  // measured from the top of the divider (from the left when the divider is horizontal)
  const eSign = ey > 1e-6 || (Math.abs(ey) <= 1e-6 && ex > 0) ? 1 : -1;
  const hx = edgeX + ex * eSign * hOff;
  const hy = edgeY + ey * eSign * hOff;
  const D = W + H;

  // ---- text ----
  const align = pick(p.align, ["center", "left"] as const, "center");
  const textPos = pick(p.textPos, ["bottom", "top", "center"] as const, "bottom");
  const between = str(p.textDepth, "front") === "between";
  const size = clamp(num(p.size, 1), 0.6, 1.5);
  const ins = textInsets(safe, align);
  const avail = W - ins.left - ins.right;
  const boxW = landscape ? Math.min(avail, W * 0.56) : avail;
  const boxLeft = align === "center" ? (W - boxW) / 2 : ins.left;
  const kicker = str(p.kicker, "FOAMWELL · SNEAKER FOAM").trim();
  const sub = str(p.sub, "Lifts mud, salt and scuffs from knit, leather and suede.").trim();
  const head = fitHeadline(
    parseWords(str(p.headline, HEADLINE)),
    boxW,
    byShape(box, 100 * u, 84 * u, 92 * u) * size,
    44 * u * size,
    3,
    FONT_WIDTH[brand.displayFont] ?? 1,
  );
  const kfs = 26 * u * size;
  const sfs = byShape(box, 36 * u, 32 * u, 34 * u) * size;
  const subLines = sub ? Math.min(2, Math.ceil((wordEm(sub) * 0.92 * sfs) / boxW)) : 0;
  const blockH = (kicker ? kfs * 1.3 + 26 * u * size : 0) + head.lines * 1.06 * head.fs + (sub ? 24 * u * size + subLines * 1.35 * sfs : 0);
  const nudge = (clamp(num(p.textNudge, 0), -20, 20) / 100) * H;
  const zoneTop = safe.top + 16 * u;
  const zoneBottom = H - safe.bottom - 8 * u;
  // the nudge moves the block within the safe area, never into the top or bottom UI zone
  const textTop = clamp(
    (textPos === "top" ? zoneTop : textPos === "bottom" ? zoneBottom - blockH : (zoneTop + zoneBottom) / 2 - blockH / 2) + nudge,
    zoneTop,
    Math.max(zoneTop, zoneBottom - blockH),
  );
  const textBottom = textTop + blockH;
  // the divider fades out before it reaches the copy, so the type sits on a clean field
  const hasText = blockH > 0 && !between;
  const f0 = 170 * u;
  const f1 = 50 * u;
  const divMask = !hasText
    ? undefined
    : textPos === "bottom"
      ? `linear-gradient(180deg, #000 ${textTop - f0}px, transparent ${textTop - f1}px)`
      : textPos === "top"
        ? `linear-gradient(180deg, transparent ${textBottom + f1}px, #000 ${textBottom + f0}px)`
        : `linear-gradient(180deg, #000 ${textTop - f0}px, transparent ${textTop - f1}px, transparent ${textBottom + f1}px, #000 ${textBottom + f0}px)`;

  const delay = clamp(num(p.delay, 0.25), 0, 3);
  const inDur = clamp(num(p.inDur, 0.8), 0.15, 2.5);
  const stagger = clamp(num(p.stagger, 0.07), 0, 0.5);
  const tEase = easeOf(p.ease);
  const textColor = color(p.textColor, "text");
  const accentColor = color(p.accentColor, "accent");
  const kq = prog(t, delay, 0.6, EASE.arrive);
  const wordsAt = delay + 0.12;
  const lastWord = wordsAt + Math.max(0, head.words.length - 1) * stagger;
  const sq = prog(t, lastWord + inDur * 0.5, 0.6, EASE.arrive);
  const scrim = clamp(num(p.scrim, 0.55), 0, 1);
  const scrimQ = prog(t, delay - 0.1, 0.7, EASE.arrive);
  const bg = color(p.bgColor, "background");

  // ---- labels ----
  const labelsOn = bool(p.labels, true);
  const labelA = str(p.labelA, "BEFORE").trim();
  const labelB = str(p.labelB, "AFTER").trim();
  const pillFs = 24 * u;
  const pillH = pillFs * 1.2 + 26 * u;
  const lin = prog(t, delay + 0.1, 0.5, EASE.arrive);
  const opA = lin * (1 - smooth(0.82, 0.98, pr));
  const opB = lin * smooth(0.06, 0.24, pr);
  const horizontal = style === "iris" || style === "lift" || style === "split" || Math.abs(dx) >= Math.abs(dy);
  const rowY = textPos === "top" ? Math.max(textBottom + 30 * u, H - safe.bottom - pillH - 20 * u) : safe.top + 20 * u;
  type Spot = { x: number; y: number; side: "left" | "right" };
  let spotA: Spot;
  let spotB: Spot;
  if (horizontal) {
    const bLeft = style === "wipe" ? dx > 0 : false;
    spotA = { x: bLeft ? safe.right : safe.left, y: rowY, side: bLeft ? "right" : "left" };
    spotB = { x: bLeft ? safe.left : safe.right, y: rowY, side: bLeft ? "left" : "right" };
  } else {
    const upper = textPos === "top" ? textBottom + 30 * u : safe.top + 20 * u;
    const lower = textPos === "bottom" ? textTop - pillH - 34 * u : H - safe.bottom - pillH - 20 * u;
    const bBottom = dy < 0; // travelling up: B enters from the bottom
    spotA = { x: safe.left, y: bBottom ? upper : lower, side: "left" };
    spotB = { x: safe.left, y: bBottom ? lower : upper, side: "left" };
  }

  // ---- pieces ----
  const layerA = (
    <AbsoluteFill style={{ transform: `scale(${cam})`, transformOrigin: originA }}>
      <AbsoluteFill style={{ transform: moveA, transformOrigin: originA }}>
        <LayerImg L={A} W={W} H={H} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
  const layerB = (
    <AbsoluteFill style={{ transform: `scale(${cam})`, transformOrigin: originB }}>
      <AbsoluteFill style={{ transform: moveB, transformOrigin: originB }}>
        <LayerImg L={B} W={W} H={H} />
      </AbsoluteFill>
    </AbsoluteFill>
  );

  const scrimEl =
    scrim > 0 && (kicker || sub || head.words.length > 0) ? (
      <AbsoluteFill style={{ opacity: scrimQ, pointerEvents: "none" }}>
        {textPos === "bottom" && (
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: textTop - 280 * u,
              bottom: 0,
              background: `linear-gradient(180deg, ${alpha(bg, 0)} 0%, ${alpha(bg, 0.6 * scrim)} 42%, ${alpha(bg, 0.92 * scrim)} 100%)`,
            }}
          />
        )}
        {textPos === "top" && (
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              height: textBottom + 280 * u,
              background: `linear-gradient(0deg, ${alpha(bg, 0)} 0%, ${alpha(bg, 0.6 * scrim)} 42%, ${alpha(bg, 0.92 * scrim)} 100%)`,
            }}
          />
        )}
        {textPos === "center" && (
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: textTop - 200 * u,
              height: blockH + 400 * u,
              background: `linear-gradient(180deg, ${alpha(bg, 0)} 0%, ${alpha(bg, 0.75 * scrim)} 35%, ${alpha(bg, 0.75 * scrim)} 65%, ${alpha(bg, 0)} 100%)`,
            }}
          />
        )}
      </AbsoluteFill>
    ) : null;

  const textEl = (
    <div style={{ position: "absolute", left: boxLeft, width: boxW, top: textTop, textAlign: align }}>
      {kicker && (
        <div
          {...field("kicker")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 14 * u * size,
            maxWidth: boxW,
            font: `600 ${kfs}px/1.3 ${F.mono}`,
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: color(p.kickerColor, "accent"),
            marginBottom: 26 * u * size,
            opacity: kq,
            transform: `translateY(${lerp(18 * u, 0, kq)}px)`,
          }}
        >
          <span style={{ flex: "none", width: 40 * u * size * kq, height: 4 * u, borderRadius: 2 * u, background: accentColor }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{kicker}</span>
        </div>
      )}
      <div
        {...field("headline")}
        style={{
          font: `700 ${head.fs}px/1.06 ${F.display}`,
          letterSpacing: "-0.03em",
          color: textColor,
          overflowWrap: "anywhere",
          textWrap: "balance",
          maxHeight: head.fs * (1.06 * 3 + 0.2),
          overflow: "hidden",
          textShadow: `0 ${2 * u}px ${24 * u}px ${alpha(bg, 0.35)}`,
        }}
      >
        {head.words.map((w, i) => {
          const wq = prog(t, wordsAt + i * stagger, inDur, tEase);
          const br = i > 0 && w.line !== head.words[i - 1].line;
          return (
            <React.Fragment key={i}>
              {br ? <br /> : i > 0 ? " " : null}
              <span style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", padding: "0.06em 0.05em 0.14em", margin: "-0.06em -0.05em -0.14em" }}>
                <span style={{ display: "inline-block", transform: `translateY(${lerp(112, 0, wq)}%)`, color: w.accent ? accentColor : textColor }}>{w.text}</span>
              </span>
            </React.Fragment>
          );
        })}
      </div>
      {sub && (
        <div
          {...field("sub")}
          style={{
            marginTop: 24 * u * size,
            font: `400 ${sfs}px/1.35 ${F.body}`,
            color: alpha(textColor, 0.82),
            textWrap: "balance",
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            opacity: sq,
            transform: `translateY(${lerp(18 * u, 0, sq)}px)`,
          }}
        >
          {sub}
        </div>
      )}
    </div>
  );
  const textLayer = (
    <AbsoluteFill>
      {scrimEl}
      {textEl}
    </AbsoluteFill>
  );

  // split: A parts in two halves along the seam (through the frame centre, across the direction)
  const gap = pr * (Lg / 2 + 40 * u);
  const seamDeg = (Math.atan2(ey, ex) * 180) / Math.PI;
  const half = (s: -1 | 1) => {
    const pts = [
      [cx + ex * D, cy + ey * D],
      [cx - ex * D, cy - ey * D],
      [cx - ex * D + s * dx * D, cy - ey * D + s * dy * D],
      [cx + ex * D + s * dx * D, cy + ey * D + s * dy * D],
    ];
    // A is the base plate: its empty (letterbox) area is the backdrop colour, never layer B
    return (
      <AbsoluteFill
        key={s}
        style={{ background: bg, clipPath: `polygon(${pts.map(([x, y]) => `${x}px ${y}px`).join(",")})`, transform: `translate(${s * dx * gap}px, ${s * dy * gap}px)` }}
      >
        {layerA}
        <div
          style={{
            position: "absolute",
            left: cx - D,
            top: cy - 90 * u,
            width: 2 * D,
            height: 180 * u,
            transform: `rotate(${seamDeg}deg)`,
            background: `linear-gradient(180deg, transparent, ${alpha("#000000", 0.45 * smooth(0, 0.08, pr))} 50%, transparent)`,
          }}
        />
      </AbsoluteFill>
    );
  };
  // the two inner edges, drawn in frame space so they fade out before the copy like the wipe divider
  const seamLines =
    divOn && pr > 0 ? (
      <AbsoluteFill style={{ WebkitMaskImage: divMask, maskImage: divMask, opacity: smooth(0, 0.03, pr) * (1 - smooth(0.97, 1, pr)) }}>
        {([-1, 1] as const).map((s) => (
          <div
            key={s}
            style={{
              position: "absolute",
              left: cx - D + s * dx * (gap + divW / 2),
              top: cy - divW / 2 + s * dy * (gap + divW / 2),
              width: 2 * D,
              height: divW,
              transform: `rotate(${seamDeg}deg)`,
              background: divColor,
            }}
          />
        ))}
      </AbsoluteFill>
    ) : null;

  const pill = (text: string, s: Spot, key: "labelA" | "labelB", op: number, hi: boolean) =>
    text && op > 0.001 ? (
      <div
        {...field(key)}
        style={{
          position: "absolute",
          top: s.y,
          [s.side]: s.x,
          maxWidth: W * 0.4,
          padding: `${13 * u}px ${26 * u}px`,
          borderRadius: 999,
          background: hi ? color(p.labelColor, "accent") : alpha(bg, 0.62),
          border: hi ? "none" : `${2 * u}px solid ${alpha(brand.text, 0.28)}`,
          color: hi ? brand.accentText : brand.text,
          font: `600 ${pillFs}px/1.2 ${F.mono}`,
          letterSpacing: "0.2em",
          textTransform: "uppercase",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          opacity: op,
          transform: `translateY(${lerp(-14 * u, 0, op)}px)`,
          boxShadow: `0 ${8 * u}px ${24 * u}px rgba(0,0,0,0.3)`,
        }}
      >
        {text}
      </div>
    ) : null;

  return (
    <AbsoluteFill style={{ background: bg, overflow: "hidden", ...exitStyle(k, exit, u) }}>
      <TintFilter L={A} />
      <TintFilter L={B} />

      {style === "split" ? (
        <>
          {layerB}
          {between && textLayer}
          {half(-1)}
          {half(1)}
          {seamLines}
        </>
      ) : (
        <>
          <AbsoluteFill style={style === "lift" && depthBlur > 0 ? { filter: `blur(${depthBlur * rq}px)`, transform: `scale(${1 + 0.04 * rq})` } : undefined}>
            {layerA}
          </AbsoluteFill>
          {between && textLayer}
          <AbsoluteFill
            style={{
              WebkitMaskImage: mask,
              maskImage: mask,
              opacity: style === "lift" ? clamp01(q * 4) : 1,
              transform: liftB || undefined,
              transformOrigin: originB,
              filter: style === "lift" && liftShadow > 0 ? `drop-shadow(0 ${40 * u}px ${50 * u}px ${alpha("#000000", 0.6 * liftShadow)})` : undefined,
            }}
          >
            {layerB}
          </AbsoluteFill>
        </>
      )}

      {divOn && style !== "split" && divOp > 0 && (
        <AbsoluteFill style={{ WebkitMaskImage: divMask, maskImage: divMask, opacity: divOp }}>
        <svg width={W} height={H} style={{ position: "absolute", inset: 0, overflow: "visible", filter: `drop-shadow(0 0 ${10 * u}px rgba(0,0,0,0.45))` }}>
          {style === "wipe" && (
            <>
              <line x1={edgeX - ex * D} y1={edgeY - ey * D} x2={edgeX + ex * D} y2={edgeY + ey * D} stroke={divColor} strokeWidth={divW} />
              {bool(p.handle, true) && (
                <g {...field("holdAt")} transform={`translate(${hx} ${hy}) rotate(${angle - 90})`}>
                  <circle r={36 * u} fill={divColor} />
                  <path
                    d={`M${-8 * u} ${-11 * u} L${-17 * u} 0 L${-8 * u} ${11 * u} M${8 * u} ${-11 * u} L${17 * u} 0 L${8 * u} ${11 * u}`}
                    fill="none"
                    stroke={bg}
                    strokeWidth={4.5 * u}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              )}
            </>
          )}
          {style === "iris" && <circle cx={ox} cy={oy} r={Math.max(0, irisR - soft / 2)} fill="none" stroke={divColor} strokeWidth={divW} />}
        </svg>
        </AbsoluteFill>
      )}

      {!between && textLayer}

      {labelsOn && (
        <>
          {pill(labelA, spotA, "labelA", opA, false)}
          {pill(labelB, spotB, "labelB", opB, true)}
        </>
      )}
      <Grain amount={brand.grain} />
    </AbsoluteFill>
  );
};

const layerFields = (s: "A" | "B", o: { image: string; fy: number; tint: string }): PropField[] => {
  const g = s === "A" ? "Layer A (base)" : "Layer B (top)";
  return [
    { type: "image", key: `image${s}`, label: s === "A" ? "Image A (before / background)" : "Image B (after / foreground cutout)", default: o.image, group: g },
    {
      type: "select",
      key: `fit${s}`,
      label: "Fit",
      default: "cover",
      options: [
        { value: "cover", label: "Fill frame (crop)" },
        { value: "contain", label: "Fit inside (no crop)" },
      ],
      group: g,
    },
    { type: "slider", key: `focus${s}X`, label: "Focus / position X", default: 50, min: 0, max: 100, step: 1, unit: "%", group: g },
    { type: "slider", key: `focus${s}Y`, label: "Focus / position Y", default: o.fy, min: 0, max: 100, step: 1, unit: "%", group: g },
    { type: "slider", key: `zoom${s}`, label: "Scale", default: 1, min: 0.3, max: 3, step: 0.01, unit: "×", group: g },
    { type: "brandColor", key: `tint${s}`, label: "Tint colour", default: o.tint, group: g },
    { type: "slider", key: `tintAmt${s}`, label: "Tint / dim amount", default: 0, min: 0, max: 0.9, step: 0.01, group: g },
    { type: "slider", key: `depth${s}`, label: s === "A" ? "Depth motion (recedes during reveal)" : "Depth motion (arrives during reveal)", default: 0, min: 0, max: 1, step: 0.05, group: g },
  ];
};

export const dualLayerRevealCard: AldsCardDef = {
  id: "alds-reveal-dual-layer",
  name: "Dual-Layer Reveal",
  category: "ALDS · Product reveal",
  durationInFrames: DUR,
  width: 1080,
  height: 1920,
  component: DualLayerReveal,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary:
    "Two independently framed image layers and one controlled reveal: wipe (any direction, soft edge, divider + handle), iris, split or a depth lift for a product cutout. Stops part-way for before/after; type in front of or between the layers.",
  alds: {
    category: "reveal",
    tags: ["before after", "comparison", "wipe", "iris", "split", "cutout", "depth", "parallax", "layers", "image reveal"],
    formats: ["9:16", "4:5", "1:1"],
  },
  schema: [
    { type: "text", key: "kicker", label: "Kicker", default: "FOAMWELL · SNEAKER FOAM", group: "Content" },
    { type: "textarea", key: "headline", label: "Headline (*accent*, new line = break)", default: HEADLINE, group: "Content" },
    { type: "textarea", key: "sub", label: "Supporting line (max 2 lines)", default: "Lifts mud, salt and scuffs from knit, leather and suede.", group: "Content" },
    { type: "text", key: "labelA", label: "Label on layer A", default: "BEFORE", group: "Content" },
    { type: "text", key: "labelB", label: "Label on layer B", default: "AFTER", group: "Content" },
    ...layerFields("A", { image: `${DEMO}/sneaker-before.svg`, fy: 36, tint: "background" }),
    ...layerFields("B", { image: `${DEMO}/sneaker-after.svg`, fy: 36, tint: "accent" }),
    {
      type: "select",
      key: "style",
      label: "Reveal",
      default: "wipe",
      options: [
        { value: "wipe", label: "Wipe (before/after slider)" },
        { value: "iris", label: "Iris (circle from a point)" },
        { value: "split", label: "Split (A parts to show B)" },
        { value: "lift", label: "Lift (B rises over A, depth)" },
      ],
      group: "Reveal",
    },
    {
      type: "select",
      key: "direction",
      label: "Direction (wipe, split seam, lift travel)",
      default: "rtl",
      options: [
        { value: "rtl", label: "Right → left" },
        { value: "ltr", label: "Left → right" },
        { value: "btt", label: "Bottom → top" },
        { value: "ttb", label: "Top → bottom" },
        { value: "diagUp", label: "Diagonal ↗" },
        { value: "diagDown", label: "Diagonal ↘" },
      ],
      group: "Reveal",
    },
    { type: "slider", key: "tilt", label: "Edge tilt", default: 0, min: -30, max: 30, step: 1, unit: "°", group: "Reveal" },
    { type: "slider", key: "revealStart", label: "Reveal starts at (share of clip)", default: 16, min: 0, max: 90, step: 1, unit: "%", group: "Reveal" },
    { type: "slider", key: "revealLen", label: "Reveal length (share of clip)", default: 36, min: 3, max: 90, step: 1, unit: "%", group: "Reveal" },
    {
      type: "select",
      key: "revealEase",
      label: "Reveal easing",
      default: "auto",
      options: [{ value: "auto", label: "Auto (suits the reveal)" }, ...EASE_OPTIONS],
      group: "Reveal",
    },
    { type: "slider", key: "holdAt", label: "Wipe stops at (100 = full reveal)", default: 50, min: 5, max: 100, step: 1, unit: "%", group: "Reveal" },
    { type: "boolean", key: "sweep", label: "Wipe sweeps past, then settles on the stop", default: true, group: "Reveal" },
    { type: "slider", key: "softness", label: "Edge softness (wipe, iris)", default: 0, min: 0, max: 300, step: 2, unit: "px", group: "Reveal" },
    { type: "slider", key: "originX", label: "Iris centre X", default: 50, min: 0, max: 100, step: 1, unit: "%", group: "Reveal" },
    { type: "slider", key: "originY", label: "Iris centre Y", default: 33, min: 0, max: 100, step: 1, unit: "%", group: "Reveal" },
    { type: "slider", key: "push", label: "Camera push-in (both layers)", default: 0.05, min: 0, max: 0.3, step: 0.01, unit: "×", group: "Reveal" },
    { type: "slider", key: "depthBlur", label: "Lift: background blur", default: 10, min: 0, max: 30, step: 1, unit: "px", group: "Reveal" },
    { type: "slider", key: "liftShadow", label: "Lift: shadow under layer B", default: 0.6, min: 0, max: 1, step: 0.05, group: "Reveal" },
    { type: "boolean", key: "divider", label: "Divider line", default: true, group: "Divider & labels" },
    { type: "brandColor", key: "dividerColor", label: "Divider colour", default: "text", group: "Divider & labels" },
    { type: "slider", key: "dividerWidth", label: "Divider width", default: 4, min: 1, max: 16, step: 1, unit: "px", group: "Divider & labels" },
    { type: "boolean", key: "handle", label: "Handle on the wipe divider", default: true, group: "Divider & labels" },
    { type: "slider", key: "handlePos", label: "Handle position along the divider", default: 33, min: 5, max: 95, step: 1, unit: "%", group: "Divider & labels" },
    { type: "boolean", key: "labels", label: "Layer labels", default: true, group: "Divider & labels" },
    { type: "brandColor", key: "labelColor", label: "Layer B label colour", default: "accent", group: "Divider & labels" },
    {
      type: "select",
      key: "textDepth",
      label: "Text depth",
      default: "front",
      options: [
        { value: "front", label: "In front of both layers" },
        { value: "between", label: "Between the layers (top layer passes in front)" },
      ],
      group: "Text",
    },
    {
      type: "select",
      key: "textPos",
      label: "Text position",
      default: "bottom",
      options: [
        { value: "bottom", label: "Bottom of the safe area" },
        { value: "top", label: "Top of the safe area" },
        { value: "center", label: "Centre" },
      ],
      group: "Text",
    },
    {
      type: "select",
      key: "align",
      label: "Alignment",
      default: "center",
      options: [
        { value: "center", label: "Center" },
        { value: "left", label: "Left" },
      ],
      group: "Text",
    },
    { type: "slider", key: "size", label: "Text size", default: 1, min: 0.6, max: 1.5, step: 0.02, unit: "×", group: "Text" },
    { type: "slider", key: "textNudge", label: "Text nudge (vertical)", default: 0, min: -20, max: 20, step: 1, unit: "%", group: "Text" },
    { type: "slider", key: "scrim", label: "Text backdrop (scrim)", default: 0.55, min: 0, max: 1, step: 0.05, group: "Text" },
    { type: "brandColor", key: "textColor", label: "Text colour", default: "text", group: "Text" },
    { type: "brandColor", key: "accentColor", label: "Accent colour (*words*)", default: "accent", group: "Text" },
    { type: "brandColor", key: "kickerColor", label: "Kicker colour", default: "accent", group: "Text" },
    { type: "brandColor", key: "bgColor", label: "Backdrop (letterbox + scrim)", default: "background", group: "Style" },
    ...animationFields({ delay: 0.25, inDur: 0.8, stagger: 0.07, exitDur: 0.4 }),
  ],
};
