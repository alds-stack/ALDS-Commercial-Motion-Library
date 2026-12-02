import React from "react";
import { AbsoluteFill } from "remotion";
import type { AldsCardDef } from "../types";
import { ALDS_FPS, EASE, clamp01, lerp } from "../motion";
import { useFrameBox } from "../layout";
import { resolveColor } from "../brand";
import { num, str, useBrand, useSeconds } from "../ui";

/**
 * Transitions are transparent overlays: put one on a track above two shots so its midpoint
 * sits on the cut. They scale with the clip length (drag the clip edge to retime), and the
 * frame is fully covered at exactly 50% of the clip.
 */

const BAND_DUR = 24;

export const BandWipe: React.FC<Record<string, unknown>> = (p) => {
  const brand = useBrand(p.brand);
  const { width, height } = useFrameBox();
  const t = useSeconds();
  const x = clamp01(t / (num(p.duration, BAND_DUR) / ALDS_FPS));
  const n = Math.max(1, Math.min(4, Math.round(Number(str(p.bands, "3")))));
  const colors = [resolveColor(p.colorA, brand, "accent"), resolveColor(p.colorB, brand, "surface"), resolveColor(p.colorC, brand, "text"), brand.background].slice(0, n);
  const dir = str(p.direction, "right");
  const skew = num(p.angle, 14);
  const lag = 0.12 / n;
  const horizontal = dir === "right" || dir === "left";
  const sign = dir === "right" || dir === "down" ? 1 : -1;
  // travel far enough that the skewed panel (1.5× frame) is fully off-frame at both ends
  const lean = Math.tan((skew * Math.PI) / 180);
  const travel = horizontal ? width * 1.3 + lean * height * 0.8 : height * 1.3 + lean * width * 0.8;

  return (
    <AbsoluteFill style={{ overflow: "hidden", pointerEvents: "none" }}>
      {colors.map((c, i) => {
        // last band (on top) covers last and leaves first, so every colour shows on both edges
        const enter = EASE.move(clamp01((x - i * lag) / (0.5 - i * lag)));
        const leave = EASE.move(clamp01((x - 0.5 - (n - 1 - i) * lag) / (0.5 - (n - 1 - i) * lag)));
        const pos = x <= 0.5 ? lerp(-1, 0, enter) : lerp(0, 1, leave);
        const off = pos * sign * travel;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: -width * 0.25,
              top: -height * 0.25,
              width: width * 1.5,
              height: height * 1.5,
              background: c,
              transform: `${horizontal ? `translateX(${off}px) skewX(${-skew * sign}deg)` : `translateY(${off}px) skewY(${-skew * sign}deg)`}`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

const IRIS_DUR = 21;

export const IrisPunch: React.FC<Record<string, unknown>> = (p) => {
  const brand = useBrand(p.brand);
  const { width, height, u } = useFrameBox();
  const t = useSeconds();
  const x = clamp01(t / (num(p.duration, IRIS_DUR) / ALDS_FPS));
  const ox = (num(p.originX, 50) / 100) * width;
  const oy = (num(p.originY, 45) / 100) * height;
  const far = Math.hypot(Math.max(ox, width - ox), Math.max(oy, height - oy)) * 1.02;
  const color = resolveColor(p.color, brand, "accent");
  const edge = resolveColor(p.edgeColor, brand, "text");
  const outer = x <= 0.5 ? far * EASE.arrive(clamp01(x / 0.5)) : far + 2;
  const inner = x <= 0.5 ? 0 : far * EASE.move(clamp01((x - 0.5) / 0.5));
  const ring = str(p.edge, "on") === "on" ? 10 * u : 0;
  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        // the inner edge ring exists only once the hole has started opening (no dot at the origin)
        background: `radial-gradient(circle at ${ox}px ${oy}px, transparent ${inner}px, ${ring && inner > 0 ? `${edge} ${inner}px, ${edge} ${inner + ring}px, ${color} ${inner + ring}px, ` : `${color} ${inner}px, `}${color} ${outer}px, ${ring ? `${edge} ${outer}px, ${edge} ${outer + ring}px, ` : ""}transparent ${outer + ring}px)`,
      }}
    />
  );
};

const transitionMeta = (tags: string[]) => ({
  category: "transition" as const,
  tags,
  formats: ["9:16", "4:5", "16:9", "1:1"] as ("9:16" | "4:5" | "16:9" | "1:1")[],
  overlay: true,
});

export const bandWipeCard: AldsCardDef = {
  id: "alds-tr-band-wipe",
  name: "Brand Band Wipe",
  category: "ALDS · Transition",
  durationInFrames: BAND_DUR,
  width: 1080,
  height: 1920,
  component: BandWipe,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary: "Staggered brand-colour bands sweep across and out; fully covered at the clip midpoint. Place the midpoint on the cut.",
  alds: { ...transitionMeta(["wipe", "bands", "cut", "brand colours"]), basedOn: ["transition/wipe-transitions"] },
  schema: [
    {
      type: "select",
      key: "direction",
      label: "Direction",
      default: "right",
      options: [
        { value: "right", label: "Left → right" },
        { value: "left", label: "Right → left" },
        { value: "down", label: "Top → bottom" },
        { value: "up", label: "Bottom → top" },
      ],
      group: "Style",
    },
    {
      type: "select",
      key: "bands",
      label: "Bands",
      default: "3",
      options: [
        { value: "1", label: "1" },
        { value: "2", label: "2" },
        { value: "3", label: "3" },
        { value: "4", label: "4" },
      ],
      group: "Style",
    },
    { type: "slider", key: "angle", label: "Edge angle", default: 14, min: 0, max: 35, step: 1, unit: "°", group: "Style" },
    { type: "brandColor", key: "colorA", label: "Band 1", default: "accent", group: "Style" },
    { type: "brandColor", key: "colorB", label: "Band 2", default: "surface", group: "Style" },
    { type: "brandColor", key: "colorC", label: "Band 3", default: "text", group: "Style" },
  ],
};

export const irisCard: AldsCardDef = {
  id: "alds-tr-iris",
  name: "Iris Punch",
  category: "ALDS · Transition",
  durationInFrames: IRIS_DUR,
  width: 1080,
  height: 1920,
  component: IrisPunch,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary: "A disc of brand colour bursts from a point you choose, then opens from its centre onto the next shot.",
  alds: { ...transitionMeta(["iris", "circle", "punch", "cut"]), basedOn: ["transition/circle-match-iris"] },
  schema: [
    { type: "slider", key: "originX", label: "Origin X", default: 50, min: 0, max: 100, step: 1, unit: "%", group: "Layout" },
    { type: "slider", key: "originY", label: "Origin Y", default: 45, min: 0, max: 100, step: 1, unit: "%", group: "Layout" },
    { type: "brandColor", key: "color", label: "Fill", default: "accent", group: "Style" },
    { type: "brandColor", key: "edgeColor", label: "Edge", default: "text", group: "Style" },
    {
      type: "select",
      key: "edge",
      label: "Edge ring",
      default: "on",
      options: [
        { value: "on", label: "On" },
        { value: "off", label: "Off" },
      ],
      group: "Style",
    },
  ],
};
