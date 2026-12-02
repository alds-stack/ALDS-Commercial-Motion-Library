import React from "react";
import { AbsoluteFill } from "remotion";
import type { AldsCardDef } from "../types";
import { ALDS_FPS, EASE, easeOf, exitOut, exitStyle, lerp, prog } from "../motion";
import { useFrameBox, textInsets } from "../layout";
import { alpha, isLocalAsset, resolveColor } from "../brand";
import { AssetImg, BrandLogo, Stage, bool, field, fonts, num, str, useBrand, useSeconds } from "../ui";
import { animationFields } from "../schema";

/**
 * Premium End Card — a large ring collapses onto the logo with a short braking overshoot,
 * the logo makes room, the wordmark letters slide in on a stagger derived from their count,
 * the tagline fades in as one line (a footnote, not a second headline), then the URL pill
 * and handle settle and the card holds. Ported from upstream
 * outro/logo-shrink-wordmark-lockup (scale 5.4 → 1, +6% brake, stagger = window / letters).
 */
const DUR = 150;
const inOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const EndLockup: React.FC<Record<string, unknown>> = (p) => {
  const brand = useBrand(p.brand);
  const box = useFrameBox();
  const t = useSeconds();
  const { u, width, height, safe, landscape } = box;
  const F = fonts(brand);

  const endSec = num(p.duration, DUR) / ALDS_FPS;
  const exit = str(p.exit, "none");
  const k = exitOut(t, endSec, num(p.exitDur, 0.4), exit);
  const ringColor = resolveColor(p.ringColor, brand, "accent");
  const d0 = num(p.delay, 0);
  const inDur = num(p.inDur, 0.8);
  const letterEase = easeOf(p.ease);

  const wordmark = str(p.wordmark, "") || brand.name;
  const tagline = str(p.tagline, "") || brand.tagline;
  const url = str(p.url, "") || brand.url;
  const handle = str(p.handle, "") || brand.handle;
  const letters = [...wordmark];

  // Ring collapse with a brake overshoot, crossfading into the logo.
  const showRing = bool(p.ring, true);
  const c = prog(t, d0 + 0.06, inDur, inOutCubic);
  const brake = t > d0 + inDur * 0.92 && t < d0 + inDur * 1.4 ? Math.sin(Math.PI * ((t - d0 - inDur * 0.92) / (inDur * 0.48))) * 0.06 : 0;
  const scale = (showRing ? lerp(5.4, 1, c) : lerp(1.3, 1, c)) * (1 + brake);
  const logoIn = showRing ? prog(t, d0 + inDur * 0.85, 0.3, EASE.arrive) : prog(t, d0, 0.5, EASE.arrive);
  const ringOut = 1 - prog(t, d0 + inDur * 0.9, 0.35, EASE.leave);

  // Make room, then letters
  const shiftAt = d0 + inDur + 0.2;
  const shift = prog(t, shiftAt, 0.4, EASE.move);
  const letterStart = shiftAt + 0.3;
  const letterGap = Math.min(0.06, 0.4 / Math.max(1, letters.length));
  const tagQ = prog(t, letterStart + letters.length * letterGap + 0.35, 0.55, EASE.arrive);
  const urlQ = prog(t, letterStart + letters.length * letterGap + 0.7, 0.55, EASE.arrive);

  const L = 260 * u * num(p.size, 1);
  // R3: in portrait the centred wordmark is sized for the centred safe box (clear of the action rail)
  const centred = textInsets(safe, "center");
  const wmWidth = landscape ? width * 0.5 : Math.min(width * 0.84, width - centred.left - centred.right);
  const wmSize = Math.min(150 * u, wmWidth / Math.max(4, letters.length * 0.56)) * num(p.size, 1);
  const product = p.product;
  const hasProduct = isLocalAsset(product);
  // with a product shot above, the lockup moves down to keep clear of it
  const cy = safe.top + (height - safe.top - safe.bottom) * (hasProduct && !landscape ? 0.6 : 0.44) + (num(p.posY, 0) / 100) * height;

  // Stack (portrait/square): logo rises; inline (landscape): logo slides left.
  const logoX = landscape ? lerp(0, -(wmSize * letters.length * 0.3 + 30 * u), shift) : 0;
  const logoY = landscape ? 0 : lerp(0, -L * 0.62, shift);

  return (
    <AbsoluteFill style={{ background: brand.background, overflow: "hidden", ...exitStyle(k, exit, u) }}>
      <Stage brand={brand} u={u} glowY={(cy / height) * 100} glowStrength={0.3} />
      {hasProduct && (
        <AssetImg
          src={product}
          fieldKey="product"
          style={{
            position: "absolute",
            left: width / 2 - width * 0.2,
            top: safe.top - 60 * u,
            width: width * 0.4,
            height: width * 0.4,
            opacity: urlQ * 0.95,
            transform: `translateY(${lerp(30 * u, 0, urlQ)}px)`,
          }}
        />
      )}
      <div style={{ position: "absolute", left: width / 2, top: cy }}>
        <div style={{ position: "absolute", transform: `translate(-50%, -50%) translate(${logoX}px, ${logoY}px)` }}>
          {showRing && ringOut > 0 && (
            <div
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: L,
                height: L,
                marginLeft: -L / 2,
                marginTop: -L / 2,
                borderRadius: "50%",
                border: `${10 * u}px solid ${ringColor}`,
                boxShadow: `0 0 ${40 * u}px ${alpha(ringColor, 0.6)}, inset 0 0 ${30 * u}px ${alpha(ringColor, 0.4)}`,
                transform: `scale(${scale})`,
                opacity: ringOut,
              }}
            />
          )}
          <div style={{ width: L, height: L, display: "flex", alignItems: "center", justifyContent: "center", opacity: logoIn, transform: `scale(${(showRing ? 1 + brake : scale) * lerp(0.8, 1, logoIn)})` }}>
            <BrandLogo brand={brand} src={p.logo} height={L * 0.86} fieldKey="logo" />
          </div>
        </div>
        <div
          {...field("wordmark")}
          style={{
            position: "absolute",
            whiteSpace: "nowrap",
            transform: landscape ? `translate(${-wmSize * letters.length * 0.3 + L * 0.36}px, -50%)` : `translate(-50%, ${L * 0.06}px)`,
            font: `700 ${wmSize}px/1 ${F.display}`,
            letterSpacing: "-0.03em",
            color: resolveColor(p.textColor, brand, "text"),
          }}
        >
          {letters.map((ch, i) => {
            const q = prog(t, letterStart + i * letterGap, 0.36, letterEase);
            return (
              <span key={i} style={{ display: "inline-block", whiteSpace: "pre", opacity: q, transform: `translateY(${lerp(0.35, 0, q)}em)` }}>
                {ch}
              </span>
            );
          })}
        </div>
      </div>
      <div style={{ position: "absolute", ...textInsets(safe, "center"), top: cy + (landscape ? L * 0.7 : L * 0.06 + wmSize * 1.35), textAlign: "center" }}>
        <div {...field("tagline")} style={{ font: `500 ${38 * u}px/1.3 ${F.body}`, color: ringColor, letterSpacing: "0.01em", opacity: tagQ, transform: `translateY(${lerp(14 * u, 0, tagQ)}px)` }}>
          {tagline}
        </div>
        <div style={{ marginTop: 56 * u, display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 18 * u, opacity: urlQ, transform: `translateY(${lerp(20 * u, 0, urlQ)}px)` }}>
          <div
            {...field("url")}
            style={{
              padding: `${18 * u}px ${44 * u}px`,
              borderRadius: 999,
              border: `${2 * u}px solid ${alpha(brand.text, 0.22)}`,
              background: alpha(brand.surface, 0.7),
              font: `600 ${36 * u}px ${F.body}`,
              color: brand.text,
              letterSpacing: "0.01em",
            }}
          >
            {url}
          </div>
          <div {...field("handle")} style={{ font: `500 ${28 * u}px ${F.mono}`, color: brand.muted, letterSpacing: "0.06em" }}>
            {handle}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const endLockupCard: AldsCardDef = {
  id: "alds-end-lockup",
  name: "Premium End Card",
  category: "ALDS · End card",
  durationInFrames: DUR,
  width: 1080,
  height: 1920,
  component: EndLockup,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary: "A ring collapses onto the logo with a braking overshoot; wordmark letters slide in, tagline, URL pill and handle settle, then it holds.",
  alds: {
    category: "endcard",
    tags: ["end card", "outro", "logo", "lockup", "wordmark", "url", "brand"],
    basedOn: ["outro/logo-shrink-wordmark-lockup"],
    formats: ["9:16", "4:5", "16:9", "1:1"],
  },
  schema: [
    { type: "text", key: "wordmark", label: "Wordmark (empty = brand name)", default: "", group: "Content" },
    { type: "text", key: "tagline", label: "Tagline (empty = brand tagline)", default: "", group: "Content" },
    { type: "text", key: "url", label: "URL (empty = brand URL)", default: "", group: "Content" },
    { type: "text", key: "handle", label: "Handle (empty = brand handle)", default: "", group: "Content" },
    { type: "image", key: "logo", label: "Logo (empty = brand logo)", default: "", group: "Media" },
    { type: "image", key: "product", label: "Product above lockup (optional)", default: "", group: "Media" },
    { type: "brandColor", key: "ringColor", label: "Ring / tagline colour", default: "accent", group: "Style" },
    { type: "brandColor", key: "textColor", label: "Wordmark colour", default: "text", group: "Style" },
    { type: "boolean", key: "ring", label: "Collapsing ring", default: true, group: "Style" },
    { type: "slider", key: "posY", label: "Vertical position", default: 0, min: -20, max: 20, step: 1, unit: "%", group: "Layout" },
    { type: "slider", key: "size", label: "Size", default: 1, min: 0.6, max: 1.4, step: 0.02, unit: "×", group: "Layout" },
    ...animationFields({ delay: 0, inDur: 0.8, stagger: null }).map((f) =>
      f.key === "inDur" ? { ...f, label: "Ring collapse length" } : f.key === "exit" && f.type === "select" ? { ...f, default: "none" } : f,
    ),
  ],
};
