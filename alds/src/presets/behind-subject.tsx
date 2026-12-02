import React from "react";
import { AbsoluteFill } from "remotion";
import type { AldsCardDef } from "../types";
import { ALDS_FPS, EASE, easeOf, exitOut, exitStyle, lerp, prog } from "../motion";
import { useFrameBox } from "../layout";
import { alpha, isLocalAsset, resolveColor } from "../brand";
import { AssetImg, bool, field, fonts, num, str, useBrand, useSeconds } from "../ui";
import { animationFields } from "../schema";

/**
 * Behind-Subject Type — a giant word sits between a background plate and a foreground layer,
 * so the product appears to stand in front of the type. V1 never segments anything: the
 * foreground is a user-supplied transparent cutout aligned to the plate, or an alpha mask the
 * preset applies to the plate. Without either, the word simply sits on top of the plate.
 * Layering idea from upstream opening/text-as-mask (type and product sharing one image).
 */
const DUR = 120;

export const BehindSubjectType: React.FC<Record<string, unknown>> = (p) => {
  const brand = useBrand(p.brand);
  const box = useFrameBox();
  const t = useSeconds();
  const { u, width, height, safe } = box;
  const F = fonts(brand);

  const word = str(p.text, "CARRY");
  const letters = [...word];
  const size = num(p.size, 1);
  const fit = (str(p.fit, "cover") === "contain" ? "contain" : "cover") as "cover" | "contain";
  const delay = num(p.delay, 0.2);
  const inDur = num(p.inDur, 0.9);
  const stagger = num(p.stagger, 0.05);
  const ease = easeOf(p.ease);
  const style = str(p.entrance, "rise");
  const endSec = num(p.duration, DUR) / ALDS_FPS;
  const exit = str(p.exit, "fade");
  const k = exitOut(t, endSec, num(p.exitDur, 0.4), exit);

  // Camera: slow push-in + rise across the clip; plate and foreground share one transform.
  const push = num(p.push, 0.08);
  const cam = prog(t, 0, endSec, EASE.move);
  const camT = `translateY(${lerp(0, -28 * u, cam)}px) scale(${1 + push * cam})`;

  const fs = Math.min(560 * u, (width * 0.94) / (Math.max(3, letters.length) * 0.62)) * size;
  const textY = (num(p.textY, 36) / 100) * height;
  const textColor = resolveColor(p.textColor, brand, "accent");
  const outline = bool(p.outline, false);

  const fg = p.foreground;
  const mask = p.mask;
  const hasFg = isLocalAsset(fg);
  const hasMask = !hasFg && isLocalAsset(mask);

  const kp = prog(t, delay + inDur * 0.6, 0.6, EASE.arrive);
  const layer: React.CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%" };

  return (
    <AbsoluteFill style={{ background: brand.background, overflow: "hidden", ...exitStyle(k, exit, u) }}>
      <AbsoluteFill style={{ transform: camT, transformOrigin: "50% 70%" }}>
        <AssetImg src={p.plate} fit={fit} fieldKey="plate" style={layer} emptyLabel="Add a background plate" />
      </AbsoluteFill>

      <div
        {...field("text")}
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: textY,
          transform: "translateY(-50%)",
          textAlign: "center",
          whiteSpace: "nowrap",
          font: `800 ${fs}px/0.86 ${F.display}`,
          letterSpacing: "-0.02em",
          textTransform: str(p.case, "upper") === "upper" ? "uppercase" : "none",
          color: outline ? "transparent" : textColor,
          WebkitTextStroke: outline ? `${Math.max(2, 4 * u)}px ${textColor}` : undefined,
        }}
      >
        {letters.map((ch, i) => {
          const q = prog(t, delay + i * stagger, inDur, ease);
          let s: React.CSSProperties;
          if (style === "track") s = { opacity: q, filter: `blur(${lerp(16, 0, q) * u}px)`, marginRight: `${lerp(0.35, 0, q)}em` };
          else if (style === "scale") s = { opacity: Math.min(1, q * 1.6), transform: `scale(${lerp(1.5, 1, q)})` };
          else s = { transform: `translateY(${lerp(0.9, 0, q)}em)`, opacity: Math.min(1, q * 3) };
          return (
            <span key={i} style={{ display: "inline-block", whiteSpace: "pre", ...s }}>
              {ch}
            </span>
          );
        })}
      </div>

      {(hasFg || hasMask) && (
        <AbsoluteFill style={{ transform: camT, transformOrigin: "50% 70%" }}>
          <AssetImg src={hasFg ? fg : p.plate} maskSrc={hasMask ? mask : undefined} fit={fit} fieldKey={hasFg ? "foreground" : "mask"} style={layer} />
        </AbsoluteFill>
      )}

      {(str(p.kicker, "") || str(p.caption, "")) && (
        <div
          style={{
            position: "absolute",
            left: safe.left,
            right: safe.right,
            top: safe.top + 12 * u,
            display: "flex",
            justifyContent: "center",
            opacity: kp,
            transform: `translateY(${lerp(-20 * u, 0, kp)}px)`,
          }}
        >
          <div style={{ padding: `${18 * u}px ${34 * u}px`, borderRadius: 999, background: alpha(brand.background, 0.78), textAlign: "center" }}>
            <div {...field("kicker")} style={{ font: `600 ${24 * u}px ${F.mono}`, letterSpacing: "0.24em", textTransform: "uppercase", color: resolveColor(p.textColor, brand, "accent") }}>
              {str(p.kicker, "")}
            </div>
            <div {...field("caption")} style={{ marginTop: 8 * u, font: `500 ${34 * u}px/1.3 ${F.body}`, color: resolveColor(p.captionColor, brand, "text") }}>
              {str(p.caption, "")}
            </div>
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

export const behindSubjectCard: AldsCardDef = {
  id: "alds-type-behind-subject",
  name: "Behind-Subject Type",
  category: "ALDS · Typography",
  durationInFrames: DUR,
  width: 1080,
  height: 1920,
  component: BehindSubjectType,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary:
    "A giant word animates between your background plate and a transparent foreground cutout (or an alpha mask). No automatic segmentation: you supply the cutout or mask.",
  alds: {
    category: "typography",
    tags: ["behind subject", "depth", "cutout", "alpha", "mask", "magazine", "hero word"],
    basedOn: ["opening/text-as-mask"],
    formats: ["9:16", "4:5", "16:9", "1:1"],
  },
  schema: [
    { type: "text", key: "text", label: "Word", default: "CARRY", group: "Content" },
    { type: "text", key: "kicker", label: "Kicker", default: "THE EVERYDAY TOTE", group: "Content" },
    { type: "text", key: "caption", label: "Caption", default: "Waxed canvas · 18 L · lifetime stitching", group: "Content" },
    { type: "image", key: "plate", label: "Background plate", default: "alds/products/tote-plate.svg", group: "Media" },
    { type: "image", key: "foreground", label: "Foreground cutout (transparent PNG/SVG)", default: "alds/products/tote-cutout.svg", group: "Media" },
    { type: "image", key: "mask", label: "…or alpha mask (used when no cutout)", default: "", group: "Media" },
    {
      type: "select",
      key: "fit",
      label: "Image fit",
      default: "cover",
      options: [
        { value: "cover", label: "Fill frame (crop)" },
        { value: "contain", label: "Fit inside" },
      ],
      group: "Media",
    },
    { type: "brandColor", key: "textColor", label: "Word colour", default: "accent", group: "Style" },
    { type: "brandColor", key: "captionColor", label: "Caption colour", default: "text", group: "Style" },
    { type: "boolean", key: "outline", label: "Outline word", default: false, group: "Style" },
    {
      type: "select",
      key: "case",
      label: "Case",
      default: "upper",
      options: [
        { value: "upper", label: "UPPERCASE" },
        { value: "asis", label: "As typed" },
      ],
      group: "Style",
    },
    { type: "slider", key: "textY", label: "Word position", default: 36, min: 5, max: 90, step: 1, unit: "%", group: "Layout" },
    { type: "slider", key: "size", label: "Word size", default: 1, min: 0.4, max: 1.6, step: 0.02, unit: "×", group: "Layout" },
    { type: "slider", key: "push", label: "Camera push-in", default: 0.08, min: 0, max: 0.3, step: 0.01, unit: "×", group: "Layout" },
    {
      type: "select",
      key: "entrance",
      label: "Entrance",
      default: "rise",
      options: [
        { value: "rise", label: "Letters rise" },
        { value: "track", label: "Tracking blur" },
        { value: "scale", label: "Scale down" },
      ],
      group: "Animation",
    },
    ...animationFields({ delay: 0.2, inDur: 0.9, stagger: 0.05 }),
  ],
};
