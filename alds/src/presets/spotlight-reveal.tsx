import React from "react";
import { AbsoluteFill } from "remotion";
import type { AldsCardDef } from "../types";
import { ALDS_FPS, EASE, easeOf, exitOut, exitStyle, lerp, prog } from "../motion";
import { byShape, useFrameBox, textInsets } from "../layout";
import { alpha, resolveColor } from "../brand";
import { AssetImg, Grain, bool, field, fonts, num, str, useBrand, useSeconds } from "../ui";
import { animationFields } from "../schema";

/**
 * Spotlight Reveal — the house lights are down, a pool of light wanders through three stations,
 * locks on the product, the product lifts with an overshoot, hovers, and a light trace laps its
 * base twice while the camera pushes in from a side angle. Choreography ported from upstream
 * opening/spotlight-hero-card (wandering pool → lock pulse → lift bezier(0.2,1.25,0.3,1) →
 * two outline laps, fast then slow), re-laid out for a vertical product frame.
 */
const DUR = 165;

export const SpotlightReveal: React.FC<Record<string, unknown>> = (p) => {
  const brand = useBrand(p.brand);
  const box = useFrameBox();
  const t = useSeconds();
  const { u, width, height, safe } = box;
  const F = fonts(brand);

  const lock = num(p.lockAt, 1.1);
  const endSec = num(p.duration, DUR) / ALDS_FPS;
  const exit = str(p.exit, "fade");
  const k = exitOut(t, endSec, num(p.exitDur, 0.45), exit);
  const ease = easeOf(p.ease === undefined ? "lift" : p.ease);
  const lightColor = resolveColor(p.lightColor, brand, "accent");
  const stage = resolveColor(p.stageColor, brand, "background");

  // Product frame
  const pw = byShape(box, width * 0.66, width * 0.32, width * 0.5) * num(p.size, 1);
  const ph = pw * 1.1;
  const pcx = width / 2;
  const pcy = byShape(box, height * 0.42, height * 0.44, height * 0.42) + (num(p.posY, 0) / 100) * height;

  // Wandering light pool → lock on the product
  const stations = [
    { x: width * 0.18, y: height * 0.18, at: 0 },
    { x: width * 0.74, y: height * 0.3, at: lock * 0.33 },
    { x: width * 0.3, y: height * 0.6, at: lock * 0.68 },
    { x: pcx, y: pcy, at: lock },
  ];
  let lx = stations[0].x;
  let ly = stations[0].y;
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1];
    const b = stations[i];
    const q = prog(t, a.at + 0.07, b.at - a.at - 0.07, EASE.move);
    if (t >= a.at) {
      lx = lerp(a.x, b.x, q);
      ly = lerp(a.y, b.y, q);
    }
  }
  const locked = prog(t, lock, 0.5, EASE.arrive);
  const pulse = Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (t - lock) / 0.3)))) * 0.06;
  const radius = lerp(width * 0.36, Math.max(pw, ph) * 0.62, locked) * (1 + pulse);
  // Lights on: a two-step "breaker" flicker in the first 0.25 s
  const on = t < 0.08 ? 0 : t < 0.13 ? 1 : t < 0.18 ? 0.62 : 1;
  const dark = lerp(0.9, 0.95, locked);

  // Camera: side angle easing to near-frontal while pushing in
  const camQ = prog(t, lock - 0.1, 1.4, EASE.crane);
  const push = num(p.push, 0.12);
  const cam = `perspective(${2200 * u}px) rotateY(${lerp(14, 3, camQ)}deg) scale(${1 + push * camQ})`;

  // Product lift + hover
  const riseAt = lock + 0.15;
  const lift = prog(t, riseAt, num(p.inDur, 0.55), ease);
  const bob = t > riseAt + 0.55 ? Math.sin(((t - riseAt - 0.55) / 1.4) * Math.PI * 2) * 7 * u : 0;
  const py = lerp(46 * u, -34 * u, lift) + bob;
  const shadowK = lerp(0.6, 1.15, lift);

  // Two laps of a light trace around the base: lap 1 fast + bright, lap 2 slower + dimmer
  const lap1 = prog(t, lock + 0.45, 0.45, EASE.move);
  const lap2 = prog(t, lock + 1.0, 0.7, EASE.move);
  const traceOn = bool(p.trace, true);

  // Copy
  const textTop = pcy + ph / 2 + 70 * u;
  const kq = prog(t, lock + 0.55, 0.6, EASE.arrive);
  const nq = prog(t, lock + 0.7, 0.8, EASE.arrive);
  const sq = prog(t, lock + 1.05, 0.6, EASE.arrive);
  const name = str(p.name, "The Everyday Tote");
  // R3: size the one-line name for the centred safe box it is drawn in (narrower in portrait)
  const nameBox = textInsets(safe, "center");
  const nameW = Math.min(width * 0.86, width - nameBox.left - nameBox.right);
  const rx = pw * 0.52;
  const ry = pw * 0.09;
  const baseY = pcy + ph / 2 - 8 * u;

  return (
    <AbsoluteFill style={{ background: stage, overflow: "hidden", ...exitStyle(k, exit, u) }}>
      <AbsoluteFill style={{ transform: cam, transformOrigin: `50% ${(pcy / height) * 100}%` }}>
        {/* floor glow + shadow */}
        <div
          style={{
            position: "absolute",
            left: pcx - rx * 1.4,
            top: baseY - ry * 1.4,
            width: rx * 2.8,
            height: ry * 2.8,
            borderRadius: "50%",
            background: `radial-gradient(closest-side, rgba(0,0,0,${0.55 * shadowK}), transparent)`,
            transform: `scaleX(${shadowK})`,
            filter: `blur(${6 * u}px)`,
          }}
        />
        {traceOn && (
          <svg style={{ position: "absolute", left: 0, top: 0, width, height, overflow: "visible" }}>
            {[{ q: lap1, w: 5, o: 1 }, { q: lap2, w: 3.5, o: 0.6 }].map((l, i) =>
              l.q > 0 && l.q < 1 ? (
                <ellipse
                  key={i}
                  cx={pcx}
                  cy={baseY}
                  rx={rx}
                  ry={ry}
                  fill="none"
                  stroke={lightColor}
                  strokeWidth={l.w * u}
                  strokeLinecap="round"
                  pathLength={1}
                  strokeDasharray="0.18 1"
                  strokeDashoffset={-l.q * 1.18}
                  opacity={l.o}
                  style={{ filter: `drop-shadow(0 0 ${10 * u}px ${lightColor})` }}
                />
              ) : null,
            )}
            {lap2 >= 1 && <ellipse cx={pcx} cy={baseY} rx={rx} ry={ry} fill="none" stroke={alpha(lightColor, 0.28)} strokeWidth={2 * u} />}
          </svg>
        )}
        <div style={{ position: "absolute", left: pcx - pw / 2, top: pcy - ph / 2 + py, width: pw, height: ph }}>
          <AssetImg src={p.product} fieldKey="product" style={{ width: "100%", height: "100%" }} emptyLabel="Add a product image" />
        </div>
      </AbsoluteFill>

      {/* the house lights: dark everywhere except the pool */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle ${radius}px at ${lx}px ${ly}px, transparent 0%, transparent 38%, ${alpha(stage, dark * on)} 100%)`,
        }}
      />
      {on === 0 && <AbsoluteFill style={{ background: stage }} />}
      {/* volumetric beam from a source above-right */}
      {bool(p.beam, true) && (
        <AbsoluteFill style={{ mixBlendMode: "screen", opacity: lerp(0.55, 0.3, locked) * (on ? 1 : 0), filter: `blur(${26 * u}px)` }}>
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `linear-gradient(180deg, ${alpha(lightColor, 0.05)}, ${alpha(lightColor, 0.38)})`,
              clipPath: `polygon(${lx + width * 0.32 - 40 * u}px ${-height * 0.1}px, ${lx + width * 0.32 + 40 * u}px ${-height * 0.1}px, ${lx + radius * 0.55}px ${ly}px, ${lx - radius * 0.55}px ${ly}px)`,
            }}
          />
        </AbsoluteFill>
      )}

      {/* copy: lit text above the house-lights layer */}
      <div style={{ position: "absolute", ...nameBox, top: textTop, textAlign: "center" }}>
        <div
          {...field("kicker")}
          style={{
            font: `600 ${26 * u}px ${F.mono}`,
            letterSpacing: "0.26em",
            textTransform: "uppercase",
            color: lightColor,
            opacity: kq,
            transform: `translateY(${lerp(16 * u, 0, kq)}px)`,
          }}
        >
          {str(p.kicker, "INTRODUCING")}
        </div>
        <div style={{ overflow: "hidden", padding: `${10 * u}px 0 ${14 * u}px` }}>
          <div
            {...field("name")}
            style={{
              font: `700 ${Math.min(96 * u, nameW / Math.max(6, name.length * 0.52))}px/1.05 ${F.display}`,
              letterSpacing: "-0.03em",
              color: resolveColor(p.textColor, brand, "text"),
              transform: `translateY(${lerp(110, 0, nq)}%)`,
            }}
          >
            {name}
          </div>
        </div>
        <div
          {...field("sub")}
          style={{ font: `400 ${36 * u}px/1.35 ${F.body}`, color: brand.muted, opacity: sq, transform: `translateY(${lerp(16 * u, 0, sq)}px)` }}
        >
          {str(p.sub, "Full-grain leather handles · 18 L")}
        </div>
      </div>
      <Grain amount={brand.grain} />
    </AbsoluteFill>
  );
};

export const spotlightRevealCard: AldsCardDef = {
  id: "alds-reveal-spotlight",
  name: "Spotlight Reveal",
  category: "ALDS · Product reveal",
  durationInFrames: DUR,
  width: 1080,
  height: 1920,
  component: SpotlightReveal,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary: "Lights down; a light pool wanders, locks on the product, it lifts and hovers while the camera pushes in from a side angle.",
  alds: {
    category: "reveal",
    tags: ["product", "hero", "spotlight", "camera push", "lift", "premium"],
    basedOn: ["opening/spotlight-hero-card"],
    formats: ["9:16", "16:9", "1:1"],
  },
  schema: [
    { type: "text", key: "kicker", label: "Kicker", default: "INTRODUCING", group: "Content" },
    { type: "text", key: "name", label: "Product name", default: "The Everyday Tote", group: "Content" },
    { type: "text", key: "sub", label: "Detail line", default: "Full-grain leather handles · 18 L", group: "Content" },
    { type: "image", key: "product", label: "Product image (transparent works best)", default: "alds/products/tote.svg", group: "Media" },
    { type: "brandColor", key: "lightColor", label: "Light / trace colour", default: "accent", group: "Style" },
    { type: "brandColor", key: "stageColor", label: "Stage colour", default: "background", group: "Style" },
    { type: "brandColor", key: "textColor", label: "Name colour", default: "text", group: "Style" },
    { type: "boolean", key: "beam", label: "Volumetric beam", default: true, group: "Style" },
    { type: "boolean", key: "trace", label: "Light trace around base", default: true, group: "Style" },
    { type: "slider", key: "posY", label: "Vertical position", default: 0, min: -20, max: 20, step: 1, unit: "%", group: "Layout" },
    { type: "slider", key: "size", label: "Product size", default: 1, min: 0.5, max: 1.4, step: 0.02, unit: "×", group: "Layout" },
    { type: "slider", key: "push", label: "Camera push-in", default: 0.12, min: 0, max: 0.4, step: 0.01, unit: "×", group: "Layout" },
    { type: "slider", key: "lockAt", label: "Light locks at", default: 1.1, min: 0.4, max: 3, step: 0.05, unit: "s", group: "Animation" },
    ...animationFields({ inDur: 0.55, ease: "lift", stagger: null, exitDur: 0.45 }).filter((f) => f.key !== "delay"),
  ],
};
