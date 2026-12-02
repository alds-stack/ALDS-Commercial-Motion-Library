import React from "react";
import { AbsoluteFill } from "remotion";
import type { AldsCardDef } from "../types";
import { ALDS_FPS, EASE, easeOf, exitOut, exitStyle, lerp, prog } from "../motion";
import { useFrameBox } from "../layout";
import { resolveColor } from "../brand";
import { Stage, bool, field, fonts, num, parseWords, plain, str, useBrand, useSeconds } from "../ui";
import { animationFields, backgroundFields, layoutFields } from "../schema";

/**
 * Kinetic Headline — words rise out of their own masks on a 0.09 s stagger, one accent span
 * gets a marker bar after it lands. Ports the mask-rise / marker-bar timing of upstream
 * typography/type-entrance-moves and opening/spotlight-hero-card's annotation marker.
 */
const DUR = 105;
const TEXT = "Carry *more.*\nWorry less.";

export const KineticHeadline: React.FC<Record<string, unknown>> = (p) => {
  const brand = useBrand(p.brand);
  const box = useFrameBox();
  const t = useSeconds();
  const { u, width, height, safe } = box;
  const F = fonts(brand);

  const text = str(p.text, TEXT);
  const words = parseWords(text);
  const lineCount = Math.max(1, ...words.map((w) => w.line + 1));
  const lines = Array.from({ length: lineCount }, (_, i) => words.filter((w) => w.line === i));
  const longest = Math.max(4, ...plain(text).split("\n").map((l) => l.length));

  const size = num(p.size, 1);
  const align = str(p.align, "left");
  const style = str(p.entrance, "rise");
  const delay = num(p.delay, 0.15);
  const inDur = num(p.inDur, 0.8);
  const stagger = num(p.stagger, 0.09);
  const ease = easeOf(p.ease);
  const endSec = num(p.duration, DUR) / ALDS_FPS;
  const k = exitOut(t, endSec, num(p.exitDur, 0.4), str(p.exit, "fade"));
  const textColor = resolveColor(p.textColor, brand, "text");
  const accentColor = resolveColor(p.accentColor, brand, "accent");
  const marker = bool(p.marker, true);

  const availW = width - safe.left - safe.right;
  const fs = Math.min(196 * u, availW / (longest * 0.5)) * size;
  const wordsStart = delay + 0.15;
  const lastLand = wordsStart + Math.max(0, words.length - 1) * stagger + inDur;
  const centerY = safe.top + (height - safe.top - safe.bottom) / 2 + (num(p.posY, 0) / 100) * height;

  let wi = 0;
  const kicker = str(p.kicker, "NEW · EVERYDAY CARRY");
  const sub = str(p.sub, "Waxed canvas. Leather that ages with you.");
  const kp = prog(t, delay, 0.5, EASE.arrive);
  const sp = prog(t, lastLand - inDur * 0.35, 0.6, EASE.arrive);

  return (
    <AbsoluteFill>
      {bool(p.showBg, true) && <Stage brand={brand} base={resolveColor(p.bgColor, brand, "background")} u={u} glowY={centerY / height * 100} />}
      <AbsoluteFill style={exitStyle(k, str(p.exit, "fade"), u)}>
        <div
          style={{
            position: "absolute",
            left: safe.left,
            right: safe.right,
            top: centerY,
            transform: "translateY(-50%)",
            textAlign: align === "center" ? "center" : "left",
          }}
        >
          {kicker && (
            <div
              {...field("kicker")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 16 * u,
                font: `600 ${26 * u * size}px ${F.mono}`,
                letterSpacing: "0.24em",
                textTransform: "uppercase",
                color: resolveColor("muted", brand),
                marginBottom: 34 * u * size,
                opacity: kp,
                transform: `translateY(${lerp(18 * u, 0, kp)}px)`,
              }}
            >
              <span style={{ width: 44 * u * kp, height: 4 * u, background: accentColor, borderRadius: 2 * u }} />
              {kicker}
            </div>
          )}
          <div {...field("text")} style={{ font: `700 ${fs}px/1.02 ${F.display}`, letterSpacing: "-0.035em", color: textColor }}>
            {lines.map((line, li) => (
              <div key={li} style={{ whiteSpace: "nowrap" }}>
                {line.map((w, i) => {
                  const idx = wi++;
                  const start = wordsStart + idx * stagger;
                  const q = prog(t, start, inDur, ease);
                  const mk = marker && w.accent ? prog(t, start + inDur * 0.55, 0.45, EASE.arrive) : 0;
                  let inner: React.CSSProperties = {};
                  if (style === "rise") inner = { transform: `translateY(${lerp(112, 0, q)}%) rotate(${lerp(7, 0, q)}deg)`, transformOrigin: "0 100%" };
                  else if (style === "slam") inner = { opacity: Math.min(1, q * 2), transform: `scale(${lerp(1.4, 1, q)})`, filter: `blur(${lerp(14, 0, q) * u}px)` };
                  else if (style === "blur") inner = { opacity: q, filter: `blur(${lerp(22, 0, q) * u}px)`, letterSpacing: `${lerp(0.25, 0, q)}em` };
                  else inner = { opacity: q, transform: `translateX(${lerp(-0.6, 0, q)}em)` };
                  return (
                    <span
                      key={i}
                      style={{
                        display: "inline-block",
                        overflow: style === "rise" ? "hidden" : "visible",
                        verticalAlign: "top",
                        padding: "0.04em 0.06em 0.1em",
                        margin: "-0.04em -0.06em -0.1em",
                        marginRight: "0.18em",
                      }}
                    >
                      <span style={{ display: "inline-block", position: "relative", ...inner }}>
                        {mk > 0 && (
                          <span
                            style={{
                              position: "absolute",
                              left: "-0.08em",
                              right: "-0.08em",
                              top: "0.12em",
                              bottom: "0.02em",
                              background: accentColor,
                              transform: `scaleX(${mk})`,
                              transformOrigin: "0 50%",
                              borderRadius: "0.06em",
                            }}
                          />
                        )}
                        <span style={{ position: "relative", color: w.accent ? (mk > 0.5 ? resolveColor("accentText", brand) : accentColor) : textColor }}>
                          {w.text}
                        </span>
                      </span>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          {sub && (
            <div
              {...field("sub")}
              style={{
                marginTop: 40 * u * size,
                font: `400 ${40 * u * size}px/1.35 ${F.body}`,
                color: resolveColor("muted", brand),
                maxWidth: availW * 0.9,
                marginLeft: align === "center" ? "auto" : undefined,
                marginRight: align === "center" ? "auto" : undefined,
                opacity: sp,
                transform: `translateY(${lerp(24 * u, 0, sp)}px)`,
              }}
            >
              {sub}
            </div>
          )}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const kineticHeadlineCard: AldsCardDef = {
  id: "alds-type-headline",
  name: "Kinetic Headline",
  category: "ALDS · Typography",
  durationInFrames: DUR,
  width: 1080,
  height: 1920,
  component: KineticHeadline,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary: "Words rise out of their masks on a 0.09 s stagger; the *accent* span gets a marker bar after it lands.",
  alds: {
    category: "typography",
    tags: ["headline", "hook", "kinetic", "mask", "marker", "title"],
    basedOn: ["typography/type-entrance-moves", "opening/spotlight-hero-card"],
    formats: ["9:16", "4:5", "16:9", "1:1"],
  },
  schema: [
    { type: "text", key: "kicker", label: "Kicker", default: "NEW · EVERYDAY CARRY", group: "Content" },
    { type: "textarea", key: "text", label: "Headline (*accent*, new line = break)", default: TEXT, group: "Content" },
    { type: "textarea", key: "sub", label: "Supporting line", default: "Waxed canvas. Leather that ages with you.", group: "Content" },
    { type: "brandColor", key: "textColor", label: "Text colour", default: "text", group: "Style" },
    { type: "brandColor", key: "accentColor", label: "Accent colour", default: "accent", group: "Style" },
    { type: "boolean", key: "marker", label: "Marker behind accent", default: true, group: "Style" },
    ...backgroundFields(),
    ...layoutFields({ align: true }),
    {
      type: "select",
      key: "entrance",
      label: "Entrance",
      default: "rise",
      options: [
        { value: "rise", label: "Mask rise" },
        { value: "slam", label: "Slam" },
        { value: "blur", label: "Blur in" },
        { value: "slide", label: "Slide" },
      ],
      group: "Animation",
    },
    ...animationFields({ delay: 0.15, inDur: 0.8, stagger: 0.09 }),
  ],
};
