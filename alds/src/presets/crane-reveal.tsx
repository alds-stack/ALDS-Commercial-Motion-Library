import React from "react";
import { AbsoluteFill } from "remotion";
import type { AldsCardDef } from "../types";
import { ALDS_FPS, EASE, easeOf, exitOut, exitStyle, lerp, prog, sp } from "../motion";
import { byShape, useFrameBox, textInsets } from "../layout";
import { alpha, resolveColor } from "../brand";
import { AssetImg, Stage, field, fonts, num, str, useBrand, useSeconds } from "../ui";
import { animationFields } from "../schema";

/**
 * Crane Reveal — opens tight on one product detail (framed and labelled), then the camera
 * cranes back on one asymmetric curve until the whole product sits on the stage while a stat
 * counts up in sync. Ported from upstream opening/crane-rise-reveal: a single progress drives
 * both scale and aim point (translate = centre − aim × scale), bezier(0.2,0,0.25,1),
 * a short "breath" push before lift-off, background parallax at 0.35.
 */
const DUR = 150;

export const CraneReveal: React.FC<Record<string, unknown>> = (p) => {
  const brand = useBrand(p.brand);
  const box = useFrameBox();
  const t = useSeconds();
  const { u, width, height, safe } = box;
  const F = fonts(brand);

  const endSec = num(p.duration, DUR) / ALDS_FPS;
  const exit = str(p.exit, "fade");
  const k = exitOut(t, endSec, num(p.exitDur, 0.4), exit);
  const accent = resolveColor(p.accentColor, brand, "accent");

  // Product box in frame coordinates (camera = 1)
  const pw = byShape(box, width * 0.74, width * 0.34, width * 0.56) * num(p.size, 1);
  const ph = pw * 1.1;
  const cx = width / 2;
  const cy = byShape(box, height * 0.47, height * 0.52, height * 0.5) + (num(p.posY, 0) / 100) * height;
  const px = cx - pw / 2;
  const py = cy - ph / 2;

  // Camera
  const z0 = num(p.startZoom, 2.8);
  const hold = num(p.delay, 0.8);
  const pull = num(p.inDur, 2.4);
  const q = prog(t, hold, pull, easeOf(p.ease === undefined ? "crane" : p.ease));
  const breath = 1 + 0.015 * prog(t, 0, hold, EASE.move) * (1 - q);
  const s = lerp(z0, 1, q) * breath;
  const fx = px + (num(p.focusX, 50) / 100) * pw;
  const fy = py + (num(p.focusY, 62) / 100) * ph;
  const ax = lerp(fx, cx, q);
  const ay = lerp(fy, cy, q);
  // Keep the aimed point at frame centre while zoomed in, then land the product at its own centre.
  const tx = lerp(width / 2, cx, q) - ax * s;
  const ty = lerp(height / 2, cy, q) - ay * s;
  const camera = `translate(${tx}px, ${ty}px) scale(${s})`;

  // Detail framing during the close-up hold (brackets close in, label types on)
  const closeK = 1 - prog(t, hold, 0.35, EASE.leave);
  const br = sp(t * ALDS_FPS, 0.15, "frame");
  const bSize = 120 * u * lerp(1.6, 1, br);
  const label = str(p.detailLabel, "HAND-STITCHED");
  const typed = Math.floor(Math.max(0, (t - 0.35) / 0.03));

  // Stat counts with the camera
  const statTarget = num(p.statValue, 18);
  const statShown = Math.round(statTarget * prog(t, hold, pull, EASE.arrive));
  const headQ = prog(t, hold + pull * 0.45, 0.8, EASE.arrive);
  const statQ = prog(t, hold + pull * 0.55, 0.6, EASE.arrive);
  const shadowK = lerp(0.4, 1, q);

  return (
    <AbsoluteFill style={{ background: brand.background, overflow: "hidden", ...exitStyle(k, exit, u) }}>
      {/* parallax stage: moves at 0.35 of the camera */}
      <AbsoluteFill style={{ transform: `scale(${1 + (s - 1) * 0.35})` }}>
        <Stage brand={brand} u={u} glowY={(cy / height) * 100} grain={0} />
      </AbsoluteFill>

      <AbsoluteFill style={{ transform: camera, transformOrigin: "0 0" }}>
        <div
          style={{
            position: "absolute",
            left: cx - pw * 0.55,
            top: py + ph - 30 * u,
            width: pw * 1.1,
            height: 70 * u,
            borderRadius: "50%",
            background: `radial-gradient(closest-side, rgba(0,0,0,${0.6 * shadowK}), transparent)`,
            filter: `blur(${8 * u}px)`,
          }}
        />
        <AssetImg src={p.product} fieldKey="product" style={{ position: "absolute", left: px, top: py, width: pw, height: ph }} emptyLabel="Add a product image" />
      </AbsoluteFill>

      {/* close-up framing (screen space, centred on the aimed detail) */}
      {closeK > 0 && (
        <div style={{ position: "absolute", left: width / 2, top: height / 2, opacity: closeK }}>
          {[0, 1, 2, 3].map((i) => {
            const sx = i % 2 ? 1 : -1;
            const sy = i > 1 ? 1 : -1;
            const arm = 34 * u;
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: sx * bSize - (sx > 0 ? arm : 0),
                  top: sy * bSize - (sy > 0 ? arm : 0),
                  width: arm,
                  height: arm,
                  borderColor: accent,
                  borderStyle: "solid",
                  borderWidth: 0,
                  [sy < 0 ? "borderTopWidth" : "borderBottomWidth"]: 5 * u,
                  [sx < 0 ? "borderLeftWidth" : "borderRightWidth"]: 5 * u,
                }}
              />
            );
          })}
          <div
            {...field("detailLabel")}
            style={{
              position: "absolute",
              left: -bSize,
              top: bSize + 26 * u,
              padding: `${10 * u}px ${18 * u}px`,
              background: accent,
              color: brand.accentText,
              font: `700 ${28 * u}px ${F.mono}`,
              letterSpacing: "0.12em",
              whiteSpace: "nowrap",
              borderRadius: 6 * u,
              opacity: t > 0.35 ? 1 : 0,
            }}
          >
            {label.slice(0, typed)}
            <span style={{ opacity: typed < label.length || Math.floor(t * 2.4 * 2) % 2 ? 1 : 0 }}>▍</span>
          </div>
        </div>
      )}

      {/* headline above, stat chip below */}
      <div style={{ position: "absolute", ...textInsets(safe, "center"), top: safe.top + 10 * u, textAlign: "center", overflow: "hidden" }}>
        <div
          {...field("headline")}
          style={{
            font: `700 ${76 * u}px/1.05 ${F.display}`,
            letterSpacing: "-0.03em",
            color: resolveColor(p.textColor, brand, "text"),
            transform: `translateY(${lerp(110, 0, headQ)}%)`,
            paddingBottom: 10 * u,
          }}
        >
          {str(p.headline, "Built for the long haul.")}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: Math.min(py + ph + 50 * u, height - safe.bottom - 150 * u),
          transform: `translate(-50%, ${lerp(30 * u, 0, statQ)}px)`,
          opacity: statQ,
          display: "flex",
          alignItems: "baseline",
          gap: 18 * u,
          padding: `${18 * u}px ${34 * u}px`,
          borderRadius: brand.radius * u,
          background: alpha(brand.surface, 0.85),
          border: `${2 * u}px solid ${alpha(brand.text, 0.08)}`,
          whiteSpace: "nowrap",
        }}
      >
        <span {...field("statValue")} style={{ font: `700 ${88 * u}px/1 ${F.display}`, color: accent, fontVariantNumeric: "tabular-nums" }}>
          {statShown}
          {str(p.statSuffix, " L")}
        </span>
        <span {...field("statLabel")} style={{ font: `500 ${30 * u}px ${F.body}`, color: brand.muted }}>
          {str(p.statLabel, "of carry, one hand")}
        </span>
      </div>
    </AbsoluteFill>
  );
};

export const craneRevealCard: AldsCardDef = {
  id: "alds-reveal-crane",
  name: "Crane Reveal",
  category: "ALDS · Product reveal",
  durationInFrames: DUR,
  width: 1080,
  height: 1920,
  component: CraneReveal,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary: "Opens on a framed, labelled close-up of one detail, then cranes back to the whole product while a stat counts up with the camera.",
  alds: {
    category: "reveal",
    tags: ["product", "detail", "camera pull", "crane", "stat", "counter"],
    basedOn: ["opening/crane-rise-reveal"],
    formats: ["9:16", "4:5", "16:9", "1:1"],
  },
  schema: [
    { type: "text", key: "headline", label: "Headline", default: "Built for the long haul.", group: "Content" },
    { type: "text", key: "detailLabel", label: "Close-up label", default: "HAND-STITCHED", group: "Content" },
    { type: "number", key: "statValue", label: "Stat value", default: 18, min: 0, step: 1, group: "Content" },
    { type: "text", key: "statSuffix", label: "Stat suffix", default: " L", group: "Content" },
    { type: "text", key: "statLabel", label: "Stat label", default: "of carry, one hand", group: "Content" },
    { type: "image", key: "product", label: "Product image", default: "alds/products/tote.svg", group: "Media" },
    { type: "slider", key: "focusX", label: "Close-up point X", default: 50, min: 0, max: 100, step: 1, unit: "%", group: "Media" },
    { type: "slider", key: "focusY", label: "Close-up point Y", default: 62, min: 0, max: 100, step: 1, unit: "%", group: "Media" },
    { type: "brandColor", key: "accentColor", label: "Accent", default: "accent", group: "Style" },
    { type: "brandColor", key: "textColor", label: "Headline colour", default: "text", group: "Style" },
    { type: "slider", key: "startZoom", label: "Close-up zoom", default: 2.8, min: 1.5, max: 5, step: 0.1, unit: "×", group: "Layout" },
    { type: "slider", key: "posY", label: "Vertical position", default: 0, min: -20, max: 20, step: 1, unit: "%", group: "Layout" },
    { type: "slider", key: "size", label: "Product size", default: 1, min: 0.5, max: 1.4, step: 0.02, unit: "×", group: "Layout" },
    ...animationFields({ delay: 0.8, inDur: 2.4, ease: "crane", stagger: null }).map((f) =>
      f.key === "delay" ? { ...f, label: "Close-up hold" } : f.key === "inDur" ? { ...f, label: "Crane pull length", max: 5 } : f,
    ),
  ],
};
