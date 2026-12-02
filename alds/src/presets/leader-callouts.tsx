import React from "react";
import { AbsoluteFill } from "remotion";
import type { AldsCardDef, PropField } from "../types";
import { ALDS_FPS, EASE, exitOut, exitStyle, lerp, prog, sp } from "../motion";
import { useFrameBox, textInsets } from "../layout";
import { alpha, resolveColor } from "../brand";
import { AssetImg, Stage, bool, field, fonts, num, str, useBrand, useSeconds } from "../ui";
import { animationFields } from "../schema";

/**
 * Leader-Line Callouts — a scan line passes over the product; each anchor fires when the line
 * crosses it (cause before effect), its brackets spring shut, a leader line draws out to a label
 * that types on. Ported from upstream effects/scanline-annotate-focus: trigger frame derived from
 * the anchor position, minimum spacing between triggers, bracket spring (damping 15,
 * stiffness 210), label lag after the framing settles. Up to four callouts, all editable.
 */
const DUR = 165;
const DEFAULTS = [
  { label: "Laptop sleeve", detail: "Padded, fits 16-inch", x: 50, y: 40 },
  { label: "Brass rivets", detail: "Rated to 25 kg", x: 34, y: 33 },
  { label: "Waxed leather base", detail: "Stands up in the rain", x: 46, y: 93 },
  { label: "Front pocket", detail: "Phone, keys, cards", x: 56, y: 66 },
];

type Callout = { label: string; detail: string; x: number; y: number };

export const LeaderCallouts: React.FC<Record<string, unknown>> = (p) => {
  const brand = useBrand(p.brand);
  const box = useFrameBox();
  const t = useSeconds();
  const { u, width, height, safe, portrait } = box;
  const F = fonts(brand);

  const endSec = num(p.duration, DUR) / ALDS_FPS;
  const exit = str(p.exit, "fade");
  const k = exitOut(t, endSec, num(p.exitDur, 0.4), exit);
  const lineColor = resolveColor(p.lineColor, brand, "accent");
  const delay = num(p.delay, 0.5);
  const scanDur = num(p.inDur, 1.8);
  const minGap = num(p.stagger, 0.18);
  const count = Math.max(1, Math.min(4, Math.round(Number(str(p.count, "3")))));

  // Product: right of centre in portrait (labels in a left column), centred otherwise.
  // portrait: product right of centre so the label column gets ~a third of the width
  const pw = (portrait ? width * 0.54 : Math.min(width * 0.36, height * 0.62)) * num(p.size, 1);
  const ph = pw * 1.1;
  const pcx = portrait ? width * 0.665 : width / 2;
  const pcy = (portrait ? height * 0.5 : height * 0.52) + (num(p.posY, 0) / 100) * height;
  const px = pcx - pw / 2;
  const py = pcy - ph / 2;

  const callouts: (Callout & { i: number; ax: number; ay: number; side: "left" | "right" })[] = [];
  for (let i = 0; i < count; i++) {
    const d = DEFAULTS[i];
    const c = {
      label: str(p[`c${i + 1}Label`], d.label),
      detail: str(p[`c${i + 1}Detail`], d.detail),
      x: num(p[`c${i + 1}X`], d.x),
      y: num(p[`c${i + 1}Y`], d.y),
    };
    const ax = px + (c.x / 100) * pw;
    const ay = py + (c.y / 100) * ph;
    const side: "left" | "right" = portrait ? "left" : ax < pcx ? "left" : "right";
    callouts.push({ ...c, i, ax, ay, side });
  }

  // Trigger time = when the scan line crosses each anchor, with a minimum gap (sorted by y).
  const scan = bool(p.scan, true);
  const byY = [...callouts].sort((a, b) => a.ay - b.ay);
  const fire = new Map<number, number>();
  let prev = -Infinity;
  for (const c of byY) {
    const raw = scan ? delay + ((c.ay - py) / ph) * scanDur : delay + c.i * 0.4;
    const ft = Math.max(raw, prev + minGap);
    fire.set(c.i, ft);
    prev = ft;
  }

  // Label rows: anchor height, pushed apart so blocks never overlap.
  const rowH = 150 * u;
  const rows = new Map<number, number>();
  for (const side of ["left", "right"] as const) {
    let last = -Infinity;
    for (const c of byY.filter((c) => c.side === side)) {
      const y = Math.max(c.ay, last + rowH);
      rows.set(c.i, y);
      last = y;
    }
  }
  const colInner = { left: px - 24 * u, right: px + pw + 24 * u };
  const scanY = py + prog(t, delay, scanDur, EASE.linear) * ph;
  const scanOn = scan && t > delay && t < delay + scanDur + 0.15;

  const titleQ = prog(t, 0.05, 0.7, EASE.arrive);
  const enter = prog(t, 0, 0.6, EASE.arrive);

  return (
    <AbsoluteFill style={{ background: brand.background, overflow: "hidden", ...exitStyle(k, exit, u) }}>
      <Stage brand={brand} u={u} glowY={(pcy / height) * 100} />
      <div style={{ position: "absolute", ...textInsets(safe, "left"), top: safe.top + 6 * u, overflow: "hidden" }}>
        <div
          {...field("title")}
          style={{
            font: `700 ${68 * u}px/1.06 ${F.display}`,
            letterSpacing: "-0.03em",
            color: resolveColor(p.textColor, brand, "text"),
            textAlign: portrait ? "left" : "center",
            transform: `translateY(${lerp(110, 0, titleQ)}%)`,
            paddingBottom: 8 * u,
          }}
        >
          {str(p.title, "Every detail, on purpose.")}
        </div>
      </div>

      <AssetImg
        src={p.product}
        fieldKey="product"
        emptyLabel="Add a product image"
        style={{
          position: "absolute",
          left: px,
          top: py,
          width: pw,
          height: ph,
          opacity: enter,
          transform: `scale(${lerp(0.94, 1, enter)})`,
        }}
      />

      {scanOn && (
        <div style={{ position: "absolute", left: px - 30 * u, width: pw + 60 * u, top: scanY - 1.5 * u }}>
          <div style={{ height: 3 * u, background: lineColor, boxShadow: `0 0 ${18 * u}px ${lineColor}` }} />
          <div style={{ height: 120 * u, marginTop: -123 * u, background: `linear-gradient(0deg, ${alpha(lineColor, 0.18)}, transparent)` }} />
        </div>
      )}

      <svg style={{ position: "absolute", inset: 0, width, height, overflow: "visible", pointerEvents: "none" }}>
        {callouts.map((c) => {
          const ft = fire.get(c.i)!;
          const draw = prog(t, ft + 0.08, 0.38, EASE.arrive);
          if (draw <= 0) return null;
          const ry = rows.get(c.i)!;
          const ex = c.side === "left" ? colInner.left : colInner.right;
          const d = `M ${c.ax} ${c.ay} L ${ex} ${ry} L ${c.side === "left" ? ex - 26 * u : ex + 26 * u} ${ry}`;
          return <path key={c.i} d={d} fill="none" stroke={lineColor} strokeWidth={3 * u} pathLength={1} strokeDasharray={`${draw} 1`} strokeLinecap="round" />;
        })}
      </svg>

      {callouts.map((c) => {
        const ft = fire.get(c.i)!;
        if (t < ft) return null;
        const pop = sp(t * ALDS_FPS, ft, "pop");
        const br = sp(t * ALDS_FPS, ft, "frame");
        const ring = prog(t, ft, 0.6, EASE.arrive);
        const bs = lerp(70, 26, br) * u;
        const ry = rows.get(c.i)!;
        const typed = Math.floor(Math.max(0, (t - ft - 0.25) / 0.028));
        const dq = prog(t, ft + 0.45, 0.5, EASE.arrive);
        const left = c.side === "left";
        return (
          <React.Fragment key={c.i}>
            <div style={{ position: "absolute", left: c.ax, top: c.ay, width: 0, height: 0 }}>
              <div
                style={{
                  position: "absolute",
                  left: -bs,
                  top: -bs,
                  width: bs * 2,
                  height: bs * 2,
                  borderRadius: "50%",
                  border: `${3 * u}px solid ${alpha(lineColor, 1 - ring)}`,
                  transform: `scale(${lerp(0.4, 1.6, ring)})`,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: -11 * u,
                  top: -11 * u,
                  width: 22 * u,
                  height: 22 * u,
                  borderRadius: "50%",
                  background: lineColor,
                  border: `${4 * u}px solid ${brand.background}`,
                  transform: `scale(${pop})`,
                }}
              />
            </div>
            <div
              style={{
                position: "absolute",
                top: ry - 24 * u,
                ...(left ? { right: width - colInner.left + 38 * u, textAlign: "right" as const } : { left: colInner.right + 38 * u }),
                maxWidth: left ? colInner.left - safe.left - 38 * u : width - safe.right - colInner.right - 38 * u,
              }}
            >
              <div {...field(`c${c.i + 1}Label`)} style={{ font: `700 ${40 * u}px/1.1 ${F.display}`, color: brand.text, letterSpacing: "-0.015em" }}>
                {c.label.slice(0, typed)}
                {typed < c.label.length && <span style={{ color: lineColor }}>▍</span>}
              </div>
              <div {...field(`c${c.i + 1}Detail`)} style={{ marginTop: 8 * u, font: `400 ${29 * u}px/1.3 ${F.body}`, color: brand.muted, opacity: dq }}>
                {c.detail}
              </div>
            </div>
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

const calloutFields = (): PropField[] =>
  DEFAULTS.flatMap((d, i) => {
    const g = `Callout ${i + 1}`;
    const n = i + 1;
    return [
      { type: "text", key: `c${n}Label`, label: "Label", default: d.label, group: g },
      { type: "text", key: `c${n}Detail`, label: "Detail", default: d.detail, group: g },
      { type: "slider", key: `c${n}X`, label: "Anchor X", default: d.x, min: 0, max: 100, step: 1, unit: "%", group: g },
      { type: "slider", key: `c${n}Y`, label: "Anchor Y", default: d.y, min: 0, max: 100, step: 1, unit: "%", group: g },
    ] as PropField[];
  });

export const leaderCalloutsCard: AldsCardDef = {
  id: "alds-callout-leaders",
  name: "Leader-Line Callouts",
  category: "ALDS · Feature callout",
  durationInFrames: DUR,
  width: 1080,
  height: 1920,
  component: LeaderCallouts,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary: "A scan line crosses the product; each anchor fires as it is crossed, brackets snap shut and a leader line draws out to a typed label.",
  alds: {
    category: "callout",
    tags: ["features", "leader lines", "labels", "annotation", "scan", "specs"],
    basedOn: ["effects/scanline-annotate-focus"],
    formats: ["9:16", "16:9", "1:1"],
  },
  schema: [
    { type: "text", key: "title", label: "Title", default: "Every detail, on purpose.", group: "Content" },
    {
      type: "select",
      key: "count",
      label: "Number of callouts",
      default: "3",
      options: [
        { value: "1", label: "1" },
        { value: "2", label: "2" },
        { value: "3", label: "3" },
        { value: "4", label: "4" },
      ],
      group: "Content",
    },
    { type: "image", key: "product", label: "Product image", default: "alds/products/tote.svg", group: "Media" },
    ...calloutFields(),
    { type: "brandColor", key: "lineColor", label: "Line / scan colour", default: "accent", group: "Style" },
    { type: "brandColor", key: "textColor", label: "Title colour", default: "text", group: "Style" },
    { type: "boolean", key: "scan", label: "Scan line triggers callouts", default: true, group: "Style" },
    { type: "slider", key: "posY", label: "Vertical position", default: 0, min: -20, max: 20, step: 1, unit: "%", group: "Layout" },
    { type: "slider", key: "size", label: "Product size", default: 1, min: 0.5, max: 1.4, step: 0.02, unit: "×", group: "Layout" },
    ...animationFields({ delay: 0.5, inDur: 1.8, stagger: 0.18 })
      .filter((f) => f.key !== "ease")
      .map((f) =>
        f.key === "inDur" ? { ...f, label: "Scan length" } : f.key === "stagger" ? { ...f, label: "Min. gap between callouts" } : f,
      ),
  ],
};
