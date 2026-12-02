import React, { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Img, cancelRender, continueRender, delayRender, getRemotionEnvironment, staticFile, useCurrentFrame } from "remotion";
import { ALDS_FPS } from "./motion";
import { alpha, isLocalAsset, resolveBrand, type BrandKit } from "./brand";
import { ASSET_TIMEOUT_MS, loadAldsFonts, fontStack, useAldsFonts } from "./fonts";

// Start fetching early (no delayRender at module scope; see useAldsFonts).
void loadAldsFonts().catch(() => undefined);

/** Seconds since the clip started (presets are authored at ALDS_FPS). */
export const useSeconds = () => useCurrentFrame() / ALDS_FPS;

/** The injected brand prop, merged onto the ALDS default profile. */
export const useBrand = (raw: unknown): BrandKit => {
  useAldsFonts();
  return useMemo(() => resolveBrand(raw as Partial<BrandKit>), [raw]);
};

/** Marks an element as the on-canvas handle for a schema field (Workbench click-to-edit). */
export const field = (key: string) => ({ "data-alds-field": key });

export const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
export const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
export const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

export const fonts = (b: BrandKit) => ({
  display: fontStack(b.displayFont),
  body: fontStack(b.bodyFont),
  mono: fontStack(b.monoFont),
});

/** `*word*` marks the accent span (the one idea the line is about). */
export type Word = { text: string; accent: boolean; line: number };
export const parseWords = (src: string): Word[] => {
  const out: Word[] = [];
  src.split("\n").forEach((line, li) => {
    let accent = false;
    let buf = "";
    let bufAccent = false;
    const flush = () => {
      for (const w of buf.split(/\s+/).filter(Boolean)) out.push({ text: w, accent: bufAccent, line: li });
      buf = "";
    };
    for (const ch of line) {
      if (ch === "*") {
        flush();
        accent = !accent;
        bufAccent = accent;
        continue;
      }
      if (/\s/.test(ch)) {
        flush();
        bufAccent = accent;
        continue;
      }
      if (!buf) bufAccent = accent;
      buf += ch;
    }
    flush();
  });
  return out;
};
export const plain = (src: string) => src.replace(/\*/g, "");

const emptySlot = (label: string, style: React.CSSProperties | undefined, attrs: Record<string, string>) => (
  <div
    {...attrs}
    style={{
      ...style,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      textAlign: "center",
      padding: 24,
      border: "3px dashed rgba(255,255,255,0.28)",
      borderRadius: 24,
      color: "rgba(255,255,255,0.6)",
      font: `600 32px ${fontStack("Inter")}`,
      letterSpacing: "0.03em",
      wordBreak: "break-all",
    }}
  >
    {label}
  </div>
);

/** Load and decode an image in the page (browser only). */
const decodeImage = (url: string) => {
  const img = new Image();
  img.src = url;
  return img.decode();
};

/**
 * R4: release a frame hold once the mask image has decoded. Remotion waits for its own <Img> and for
 * explicit delayRender() calls, not for CSS images, so a `mask-image` could otherwise be captured
 * before it arrived. A mask that cannot load cancels the render (it is never released into a frame).
 */
export const waitForMask = async (src: string, handle: number, load: (url: string) => Promise<unknown> = decodeImage) => {
  try {
    await load(staticFile(src));
  } catch (err) {
    const error = new Error(`ALDS: mask image "${src}" could not be loaded (${err instanceof Error ? err.message : String(err)}). Choose another mask or clear the field.`);
    if (getRemotionEnvironment().isRendering) cancelRender(error);
    throw error;
  }
  continueRender(handle);
};

/** Hold the frame while a mask image loads. Returns true when the mask failed in the live preview. */
const useMaskHold = (maskSrc: unknown) => {
  const mask = isLocalAsset(maskSrc) ? maskSrc : null;
  const [hold] = useState(() =>
    mask && typeof document !== "undefined" ? { src: mask, handle: delayRender(`ALDS mask ${mask}`, { timeoutInMilliseconds: ASSET_TIMEOUT_MS }) } : null,
  );
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!hold) return;
    waitForMask(hold.src, hold.handle).catch((err) => {
      // a render was cancelled inside waitForMask and is never released; the live preview shows a
      // "Missing mask" slot instead of holding the player
      if (getRemotionEnvironment().isRendering) return;
      console.warn(String(err));
      setFailed(hold.src);
      continueRender(hold.handle);
    });
  }, [hold]);
  return failed !== null && failed === mask;
};

/**
 * Local image (relative to the Workbench public/ folder).
 * Live preview: an empty field, a non-local value or a missing file shows a labelled slot (an editing
 * guide). Render: each of these stops the export with a message naming the field, so neither a
 * placeholder nor a blank slot can reach an exported file. Optional images (End Card product,
 * Behind-Subject mask) are skipped by their presets before they get here.
 */
export const AssetImg: React.FC<{
  src: unknown;
  fit?: "contain" | "cover";
  style?: React.CSSProperties;
  emptyLabel?: string;
  fieldKey?: string;
  maskSrc?: unknown;
}> = ({ src, fit = "contain", style, emptyLabel = "Add image", fieldKey, maskSrc }) => {
  const [broken, setBroken] = useState<string | null>(null);
  const maskFailed = useMaskHold(maskSrc);
  const attrs: Record<string, string> = fieldKey ? field(fieldKey) : {};
  const rendering = getRemotionEnvironment().isRendering;
  if (!isLocalAsset(src)) {
    if (rendering) {
      // R10: never draw the editor slot into an export
      const name = `"${fieldKey ?? "image"}"`;
      cancelRender(
        new Error(
          src
            ? `ALDS: image field ${name} is set to ${JSON.stringify(String(src).slice(0, 120))}, which is not a local image. Upload it in the Workbench (Inspector → Upload) and export again.`
            : `ALDS: image field ${name} is empty (${emptyLabel}). Choose or upload an image in the Inspector, then export again.`,
        ),
      );
    }
    return emptySlot(src ? "Use a local image (upload it in the Workbench)" : emptyLabel, style, attrs);
  }
  if (broken === src) return emptySlot(`Missing image: ${src}`, style, attrs);
  if (maskFailed) return emptySlot(`Missing mask: ${String(maskSrc)}`, style, attrs);
  const mask = isLocalAsset(maskSrc) ? `url("${staticFile(maskSrc)}")` : undefined;
  return (
    <Img
      {...attrs}
      src={staticFile(src)}
      onError={rendering ? undefined : () => setBroken(src)}
      style={{
        objectFit: fit,
        ...(mask
          ? {
              WebkitMaskImage: mask,
              maskImage: mask,
              WebkitMaskSize: fit,
              maskSize: fit,
              WebkitMaskPosition: "center",
              maskPosition: "center",
              WebkitMaskRepeat: "no-repeat",
              maskRepeat: "no-repeat",
            }
          : null),
        ...style,
      }}
    />
  );
};

/** Film grain: SVG turbulence reseeded on twos. Deterministic per frame. */
export const Grain: React.FC<{ amount: number }> = ({ amount }) => {
  const frame = useCurrentFrame();
  if (amount <= 0) return null;
  const seed = Math.floor(frame / 2) % 97;
  const id = `alds-grain-${seed}`;
  return (
    <AbsoluteFill style={{ pointerEvents: "none", opacity: amount, mixBlendMode: "overlay" }}>
      <svg width="100%" height="100%" preserveAspectRatio="none">
        <filter id={id}>
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={seed} stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${id})`} />
      </svg>
    </AbsoluteFill>
  );
};

/** Near-black stage: soft accent glow, drifting dot grid, vignette, grain. */
export const Stage: React.FC<{
  brand: BrandKit;
  base?: string;
  glow?: string;
  glowStrength?: number;
  glowY?: number;
  grid?: boolean;
  grain?: number;
  u: number;
}> = ({ brand, base, glow, glowStrength = 0.22, glowY = 42, grid = true, grain, u }) => {
  const t = useSeconds();
  const bg = base ?? brand.background;
  const g = glow ?? brand.accent;
  const drift = t * 6 * u;
  return (
    <AbsoluteFill style={{ background: bg, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(70% 45% at 50% ${glowY}%, ${alpha(g, glowStrength)}, transparent 70%)`,
        }}
      />
      {grid && (
        <AbsoluteFill
          style={{
            backgroundImage: `radial-gradient(${alpha(brand.text, 0.09)} ${1.6 * u}px, transparent ${1.8 * u}px)`,
            backgroundSize: `${36 * u}px ${36 * u}px`,
            backgroundPosition: `${drift}px ${drift * 0.6}px`,
            maskImage: "radial-gradient(80% 60% at 50% 45%, black, transparent 85%)",
            WebkitMaskImage: "radial-gradient(80% 60% at 50% 45%, black, transparent 85%)",
          }}
        />
      )}
      <AbsoluteFill style={{ background: "radial-gradient(120% 90% at 50% 45%, transparent 55%, rgba(0,0,0,0.55))" }} />
      <Grain amount={grain ?? brand.grain} />
    </AbsoluteFill>
  );
};

/** Brand mark: the profile logo, or the brand name set in the display face when no logo is set. */
export const BrandLogo: React.FC<{ brand: BrandKit; src?: unknown; height: number; style?: React.CSSProperties; fieldKey?: string }> = ({
  brand,
  src,
  height,
  style,
  fieldKey,
}) => {
  const path = isLocalAsset(src) ? src : brand.logo;
  if (isLocalAsset(path)) {
    return <AssetImg src={path} fieldKey={fieldKey} style={{ height, width: "auto", ...style }} />;
  }
  return (
    <div
      {...(fieldKey ? field(fieldKey) : {})}
      style={{ font: `700 ${height * 0.6}px ${fontStack(brand.displayFont)}`, color: brand.text, letterSpacing: "-0.02em", ...style }}
    >
      {brand.name}
    </div>
  );
};
