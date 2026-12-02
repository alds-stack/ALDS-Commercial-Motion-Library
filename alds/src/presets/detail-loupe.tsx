import React from "react";
import { AbsoluteFill } from "remotion";
import type { AldsCardDef } from "../types";
import { ALDS_FPS, EASE, easeOf, exitOut, exitStyle, lerp, prog, sp } from "../motion";
import { useFrameBox } from "../layout";
import { alpha, resolveColor } from "../brand";
import { AssetImg, Stage, field, fonts, num, str, useBrand, useSeconds } from "../ui";
import { animationFields } from "../schema";

/**
 * Detail Loupe — a focus ring pops on one point of the product, a leader line draws to a
 * magnifier that opens with a heavy spring and shows that point enlarged, while a stat counts
 * up beside it. Same image, same box, so the magnified view always matches the product.
 */
const DUR = 135;

export const DetailLoupe: React.FC<Record<string, unknown>> = (p) => {
  const brand = useBrand(p.brand);
  const box = useFrameBox();
  const t = useSeconds();
  const { u, width, height, safe, portrait } = box;
  const F = fonts(brand);

  const endSec = num(p.duration, DUR) / ALDS_FPS;
  const exit = str(p.exit, "fade");
  const k = exitOut(t, endSec, num(p.exitDur, 0.4), exit);
  const ring = resolveColor(p.ringColor, brand, "accent");
  const delay = num(p.delay, 0.45);
  const inDur = num(p.inDur, 0.7);
  const ease = easeOf(p.ease);

  const pw = (portrait ? width * 0.7 : Math.min(width * 0.38, height * 0.66)) * num(p.size, 1);
  const ph = pw * 1.1;
  const pcx = portrait ? width * 0.5 : width * 0.36;
  const pcy = (portrait ? height * 0.575 : height * 0.55) + (num(p.posY, 0) / 100) * height;
  const px = pcx - pw / 2;
  const py = pcy - ph / 2;
  const fxp = num(p.focusX, 50) / 100;
  const fyp = num(p.focusY, 64) / 100;
  const fx = px + fxp * pw;
  const fy = py + fyp * ph;

  const D = (portrait ? width * 0.46 : height * 0.5) * num(p.loupeSize, 1);
  const lcx = portrait ? width * 0.64 : width * 0.68;
  const lcy = portrait ? safe.top + D / 2 + 30 * u : height * 0.42;
  const zoom = num(p.zoom, 2.6) * lerp(1, 1.06, prog(t, delay + 0.6, endSec, EASE.linear));

  const enter = prog(t, 0, 0.6, EASE.arrive);
  const pop = sp(t * ALDS_FPS, delay, "pop");
  const pulse = prog(t, delay, 0.7, EASE.arrive);
  const line = prog(t, delay + 0.15, 0.35, EASE.arrive);
  const open = sp(t * ALDS_FPS, delay + 0.35, "heavy");
  // Leader: focus → loupe edge (point on the circle facing the focus)
  const ang = Math.atan2(fy - lcy, fx - lcx);
  const ex = lcx + Math.cos(ang) * (D / 2);
  const ey = lcy + Math.sin(ang) * (D / 2);

  const stat = num(p.statValue, 12);
  const shown = Math.round(stat * prog(t, delay + 0.45, 0.9, EASE.arrive));
  const lq = prog(t, delay + 0.5, inDur, ease);
  const dq = prog(t, delay + 0.8, 0.6, EASE.arrive);
  const textLeft = safe.left;
  const textW = portrait ? lcx - D / 2 - safe.left - 30 * u : width * 0.4;
  const textTop = portrait ? lcy - 120 * u : height * 0.62;

  return (
    <AbsoluteFill style={{ background: brand.background, overflow: "hidden", ...exitStyle(k, exit, u) }}>
      <Stage brand={brand} u={u} glowY={(pcy / height) * 100} />
      <AssetImg
        src={p.product}
        fieldKey="product"
        emptyLabel="Add a product image"
        style={{ position: "absolute", left: px, top: py, width: pw, height: ph, opacity: enter, transform: `translateY(${lerp(30 * u, 0, enter)}px)` }}
      />
      {/* focus point */}
      <div style={{ position: "absolute", left: fx, top: fy }}>
        <div
          style={{
            position: "absolute",
            left: -36 * u,
            top: -36 * u,
            width: 72 * u,
            height: 72 * u,
            borderRadius: "50%",
            border: `${4 * u}px solid ${ring}`,
            transform: `scale(${pop})`,
            boxShadow: `0 0 0 ${lerp(0, 40, pulse) * u}px ${alpha(ring, 0.35 * (1 - pulse))}`,
          }}
        />
      </div>
      <svg style={{ position: "absolute", inset: 0, width, height, overflow: "visible" }}>
        {line > 0 && (
          <line x1={fx} y1={fy} x2={lerp(fx, ex, line)} y2={lerp(fy, ey, line)} stroke={ring} strokeWidth={3 * u} strokeLinecap="round" />
        )}
      </svg>
      {/* loupe */}
      <div
        {...field("zoom")}
        style={{
          position: "absolute",
          left: lcx - D / 2,
          top: lcy - D / 2,
          width: D,
          height: D,
          borderRadius: "50%",
          overflow: "hidden",
          background: brand.surface,
          border: `${6 * u}px solid ${ring}`,
          boxShadow: `0 ${30 * u}px ${80 * u}px rgba(0,0,0,0.5)`,
          transform: `scale(${open})`,
        }}
      >
        <AssetImg
          src={p.product}
          style={{
            position: "absolute",
            width: pw * zoom,
            height: ph * zoom,
            left: D / 2 - fxp * pw * zoom,
            top: D / 2 - fyp * ph * zoom,
            maxWidth: "none",
          }}
        />
        <div style={{ position: "absolute", inset: 0, borderRadius: "50%", boxShadow: `inset 0 0 ${50 * u}px rgba(0,0,0,0.45)` }} />
      </div>
      {/* copy */}
      <div style={{ position: "absolute", left: textLeft, top: textTop, width: textW }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10 * u, opacity: Math.min(1, pop) }}>
          <span {...field("statValue")} style={{ font: `700 ${120 * u}px/1 ${F.display}`, color: ring, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.04em" }}>
            {shown}
          </span>
          <span {...field("statUnit")} style={{ font: `600 ${30 * u}px ${F.mono}`, color: brand.muted, letterSpacing: "0.1em" }}>
            {str(p.statUnit, "SPI")}
          </span>
        </div>
        <div style={{ overflow: "hidden", marginTop: 12 * u }}>
          <div {...field("label")} style={{ font: `700 ${46 * u}px/1.1 ${F.display}`, color: brand.text, letterSpacing: "-0.02em", transform: `translateY(${lerp(110, 0, lq)}%)` }}>
            {str(p.label, "Hand-stitched seams")}
          </div>
        </div>
        <div {...field("detail")} style={{ marginTop: 14 * u, font: `400 ${30 * u}px/1.35 ${F.body}`, color: brand.muted, opacity: dq }}>
          {str(p.detail, "Twelve stitches per inch in waxed thread.")}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const detailLoupeCard: AldsCardDef = {
  id: "alds-callout-loupe",
  name: "Detail Loupe",
  category: "ALDS · Feature callout",
  durationInFrames: DUR,
  width: 1080,
  height: 1920,
  component: DetailLoupe,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary: "A focus ring pops on one detail, a leader line draws to a magnifier showing it enlarged, and a stat counts up beside it.",
  alds: {
    category: "callout",
    tags: ["detail", "zoom", "magnifier", "loupe", "leader line", "stat", "quality"],
    formats: ["9:16", "4:5", "16:9", "1:1"],
  },
  schema: [
    { type: "number", key: "statValue", label: "Stat value", default: 12, min: 0, step: 1, group: "Content" },
    { type: "text", key: "statUnit", label: "Stat unit", default: "SPI", group: "Content" },
    { type: "text", key: "label", label: "Label", default: "Hand-stitched seams", group: "Content" },
    { type: "textarea", key: "detail", label: "Detail", default: "Twelve stitches per inch in waxed thread.", group: "Content" },
    { type: "image", key: "product", label: "Product image", default: "alds/products/tote.svg", group: "Media" },
    { type: "slider", key: "focusX", label: "Detail point X", default: 50, min: 0, max: 100, step: 1, unit: "%", group: "Media" },
    { type: "slider", key: "focusY", label: "Detail point Y", default: 64, min: 0, max: 100, step: 1, unit: "%", group: "Media" },
    { type: "slider", key: "zoom", label: "Magnification", default: 2.6, min: 1.5, max: 6, step: 0.1, unit: "×", group: "Media" },
    { type: "brandColor", key: "ringColor", label: "Ring / line colour", default: "accent", group: "Style" },
    { type: "slider", key: "loupeSize", label: "Loupe size", default: 1, min: 0.6, max: 1.3, step: 0.02, unit: "×", group: "Layout" },
    { type: "slider", key: "posY", label: "Product position", default: 0, min: -20, max: 20, step: 1, unit: "%", group: "Layout" },
    { type: "slider", key: "size", label: "Product size", default: 1, min: 0.5, max: 1.3, step: 0.02, unit: "×", group: "Layout" },
    ...animationFields({ delay: 0.45, inDur: 0.7, stagger: null }),
  ],
};
