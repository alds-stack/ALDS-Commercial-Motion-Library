import React from "react";
import { AbsoluteFill } from "remotion";
import type { AldsCardDef } from "../types";
import { ALDS_FPS, EASE, easeOf, exitOut, exitStyle, lerp, prog, sp } from "../motion";
import { useFrameBox, textInsets } from "../layout";
import { alpha, resolveColor } from "../brand";
import { AssetImg, Stage, bool, field, fonts, num, str, useBrand, useSeconds } from "../ui";
import { animationFields } from "../schema";

/**
 * Offer + CTA — headline, product settles, the old price is struck through, the new price lands
 * with a slight overshoot, a discount badge stamps on, then the call-to-action button rises and
 * is tapped (press + ripple) before idling with a soft glow. Each beat waits for the previous
 * one to settle so the eye reads them in order.
 */
const DUR = 150;

export const OfferCta: React.FC<Record<string, unknown>> = (p) => {
  const brand = useBrand(p.brand);
  const box = useFrameBox();
  const t = useSeconds();
  const { u, width, height, safe, portrait } = box;
  const F = fonts(brand);

  const endSec = num(p.duration, DUR) / ALDS_FPS;
  const exit = str(p.exit, "fade");
  const k = exitOut(t, endSec, num(p.exitDur, 0.4), exit);
  const d0 = num(p.delay, 0.1);
  const inDur = num(p.inDur, 0.7);
  const ease = easeOf(p.ease === undefined ? "land" : p.ease);
  const btnColor = resolveColor(p.buttonColor, brand, "accent");
  const btnText = resolveColor(p.buttonTextColor, brand, "accentText");
  const textColor = resolveColor(p.textColor, brand, "text");

  const contentW = width - safe.left - safe.right;
  const pw = (portrait ? width * 0.62 : height * 0.55) * num(p.size, 1);
  const pcx = portrait ? width / 2 : width * 0.3;
  const pcy = (portrait ? height * 0.37 : height * 0.5) + (num(p.posY, 0) / 100) * height;
  const priceTop = portrait ? pcy + pw * 0.5 : height * 0.3;
  const colLeft = portrait ? safe.left : width * 0.52;
  const colW = portrait ? contentW : width * 0.4;

  const head = prog(t, d0, inDur, EASE.arrive);
  const prod = sp(t * ALDS_FPS, d0 + 0.2, "settle");
  const oldQ = prog(t, d0 + 0.8, 0.4, EASE.arrive);
  const strike = prog(t, d0 + 1.1, 0.3, EASE.move);
  const newQ = prog(t, d0 + 1.35, inDur, ease);
  const badge = sp(t * ALDS_FPS, d0 + 1.55, "pop");
  const btn = sp(t * ALDS_FPS, d0 + 1.9, "settle");
  const fine = prog(t, d0 + 2.3, 0.6, EASE.arrive);

  // Tap: a finger dot glides to the button, presses, ripple expands.
  const tapAt = d0 + num(p.tapAt, 2.6);
  const showTap = bool(p.tap, true);
  const glide = prog(t, tapAt - 0.55, 0.5, EASE.move);
  const press = t > tapAt && t < tapAt + 0.12 ? 0.94 : lerp(0.94, 1, sp(t * ALDS_FPS, tapAt + 0.12, "pop"));
  const ripple = prog(t, tapAt, 0.7, EASE.arrive);
  const glow = t > tapAt + 0.4 ? 0.5 + 0.5 * Math.sin((t - tapAt) * Math.PI * 1.6) : 0;

  const btnH = 132 * u;
  const btnW = portrait ? contentW : colW;
  const btnTop = portrait ? Math.min(priceTop + 300 * u, height - safe.bottom - btnH - 70 * u) : height * 0.62;
  const cta = str(p.cta, "") || brand.cta;

  return (
    <AbsoluteFill style={{ background: brand.background, overflow: "hidden", ...exitStyle(k, exit, u) }}>
      <Stage brand={brand} u={u} glowY={(pcy / height) * 100} glowStrength={0.28} />
      <div style={{ position: "absolute", ...textInsets(safe, portrait ? "center" : "left"), top: safe.top - 20 * u, overflow: "hidden", textAlign: portrait ? "center" : "left" }}>
        <div {...field("headline")} style={{ font: `700 ${72 * u}px/1.05 ${F.display}`, letterSpacing: "-0.03em", color: textColor, transform: `translateY(${lerp(110, 0, head)}%)`, paddingBottom: 8 * u }}>
          {str(p.headline, "Launch week only.")}
        </div>
      </div>

      <div style={{ position: "absolute", left: pcx - pw / 2, top: pcy - pw / 2, width: pw, height: pw, transform: `translateY(${lerp(80 * u, 0, prod)}px) scale(${lerp(0.9, 1, prod)})`, opacity: Math.min(1, prod * 1.5) }}>
        <AssetImg src={p.product} fieldKey="product" style={{ width: "100%", height: "100%" }} emptyLabel="Add a product image" />
        {str(p.badge, "-25%") && (
          <div
            {...field("badge")}
            style={{
              position: "absolute",
              right: -40 * u,
              top: -30 * u,
              width: 190 * u,
              height: 190 * u,
              borderRadius: "50%",
              background: textColor,
              color: brand.background,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              font: `800 ${56 * u}px ${F.display}`,
              letterSpacing: "-0.03em",
              transform: `scale(${badge}) rotate(${lerp(-24, -10, badge)}deg)`,
              boxShadow: `0 ${18 * u}px ${40 * u}px rgba(0,0,0,0.35)`,
            }}
          >
            {str(p.badge, "-25%")}
          </div>
        )}
      </div>

      <div style={{ position: "absolute", left: colLeft, width: colW, top: priceTop, display: "flex", alignItems: "baseline", justifyContent: portrait ? "center" : "flex-start", gap: 36 * u }}>
        <span {...field("oldPrice")} style={{ position: "relative", font: `500 ${64 * u}px ${F.body}`, color: brand.muted, opacity: oldQ }}>
          {str(p.oldPrice, "$79")}
          <span style={{ position: "absolute", left: -6 * u, right: -6 * u, top: "52%", height: 6 * u, background: btnColor, transform: `scaleX(${strike})`, transformOrigin: "0 50%", borderRadius: 3 * u }} />
        </span>
        <span
          {...field("newPrice")}
          style={{
            display: "inline-block",
            font: `800 ${150 * u}px/1 ${F.display}`,
            letterSpacing: "-0.05em",
            color: textColor,
            opacity: Math.min(1, newQ * 2),
            transform: `translateY(${lerp(-40 * u, 0, newQ)}px) scale(${lerp(1.25, 1, newQ)})`,
            transformOrigin: "50% 100%",
          }}
        >
          {str(p.newPrice, "$59")}
        </span>
      </div>

      <div
        {...field("cta")}
        style={{
          position: "absolute",
          left: portrait ? safe.left : colLeft,
          width: btnW,
          top: btnTop,
          height: btnH,
          borderRadius: btnH / 2,
          background: btnColor,
          color: btnText,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 20 * u,
          font: `700 ${48 * u}px ${F.display}`,
          letterSpacing: "-0.01em",
          opacity: Math.min(1, btn * 1.4),
          transform: `translateY(${lerp(60 * u, 0, btn)}px) scale(${press})`,
          boxShadow: `0 0 ${lerp(20, 60, glow) * u}px ${alpha(btnColor, 0.35 + 0.25 * glow)}`,
          overflow: "hidden",
        }}
      >
        {ripple > 0 && ripple < 1 && showTap && (
          <span style={{ position: "absolute", left: "50%", top: "50%", width: btnW * 1.2 * ripple, height: btnW * 1.2 * ripple, marginLeft: (-btnW * 0.6) * ripple, marginTop: (-btnW * 0.6) * ripple, borderRadius: "50%", background: alpha(brand.text, 0.25 * (1 - ripple)) }} />
        )}
        <span style={{ position: "relative" }}>{cta}</span>
        <span style={{ position: "relative", fontFamily: F.body }}>→</span>
      </div>

      {showTap && t > tapAt - 0.6 && t < tapAt + 0.8 && (
        <div
          style={{
            position: "absolute",
            left: lerp(width * 0.86, (portrait ? safe.left : colLeft) + btnW * 0.62, glide),
            top: lerp(height * 0.86, btnTop + btnH * 0.6, glide),
            width: 64 * u,
            height: 64 * u,
            marginLeft: -32 * u,
            marginTop: -32 * u,
            borderRadius: "50%",
            background: alpha(brand.text, 0.85),
            border: `${4 * u}px solid ${alpha(brand.background, 0.5)}`,
            transform: `scale(${t > tapAt && t < tapAt + 0.12 ? 0.8 : 1})`,
            opacity: Math.min(prog(t, tapAt - 0.6, 0.15, EASE.arrive), 1 - prog(t, tapAt + 0.4, 0.4, EASE.leave)),
          }}
        />
      )}

      <div
        {...field("fineprint")}
        style={{
          position: "absolute",
          left: portrait ? safe.left : colLeft,
          width: btnW,
          top: btnTop + btnH + 26 * u,
          textAlign: "center",
          font: `400 ${26 * u}px/1.35 ${F.body}`,
          color: brand.muted,
          opacity: fine,
        }}
      >
        {str(p.fineprint, "Ends Sunday at midnight. While stock lasts.")}
      </div>
    </AbsoluteFill>
  );
};

export const offerCtaCard: AldsCardDef = {
  id: "alds-cta-offer",
  name: "Offer + CTA",
  category: "ALDS · CTA / offer",
  durationInFrames: DUR,
  width: 1080,
  height: 1920,
  component: OfferCta,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary: "Old price struck through, new price lands, a badge stamps on, then the CTA button is tapped and keeps a soft glow.",
  alds: {
    category: "cta",
    tags: ["offer", "price", "discount", "badge", "button", "tap", "sale", "cta"],
    formats: ["9:16", "16:9", "1:1"],
  },
  schema: [
    { type: "text", key: "headline", label: "Headline", default: "Launch week only.", group: "Content" },
    { type: "text", key: "oldPrice", label: "Old price", default: "$79", group: "Content" },
    { type: "text", key: "newPrice", label: "New price", default: "$59", group: "Content" },
    { type: "text", key: "badge", label: "Badge (empty = none)", default: "-25%", group: "Content" },
    { type: "text", key: "cta", label: "Button text (empty = brand CTA)", default: "", group: "Content" },
    { type: "textarea", key: "fineprint", label: "Fine print", default: "Ends Sunday at midnight. While stock lasts.", group: "Content" },
    { type: "image", key: "product", label: "Product image", default: "alds/products/power-puck.svg", group: "Media" },
    { type: "brandColor", key: "buttonColor", label: "Button colour", default: "accent", group: "Style" },
    { type: "brandColor", key: "buttonTextColor", label: "Button text", default: "accentText", group: "Style" },
    { type: "brandColor", key: "textColor", label: "Text colour", default: "text", group: "Style" },
    { type: "boolean", key: "tap", label: "Show tap on the button", default: true, group: "Style" },
    { type: "slider", key: "posY", label: "Product position", default: 0, min: -15, max: 15, step: 1, unit: "%", group: "Layout" },
    { type: "slider", key: "size", label: "Product size", default: 1, min: 0.5, max: 1.4, step: 0.02, unit: "×", group: "Layout" },
    { type: "slider", key: "tapAt", label: "Tap at", default: 2.6, min: 1.5, max: 6, step: 0.05, unit: "s", group: "Animation" },
    ...animationFields({ delay: 0.1, inDur: 0.7, ease: "land", stagger: null }),
  ],
};
