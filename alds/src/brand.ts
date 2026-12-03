import defaults from "../config/brand.json";
import { FONT_FAMILIES } from "./fonts";

/** Brand profile every ALDS preset reads (injected by the Workbench as the `brand` prop). */
export interface BrandKit {
  name: string;
  tagline: string;
  cta: string;
  url: string;
  handle: string;
  /** Local image path relative to the Workbench public/ folder. */
  logo: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  /** Text drawn on top of the accent colour (buttons, badges). */
  accentText: string;
  displayFont: string;
  bodyFont: string;
  monoFont: string;
  /** Corner radius in px at 1080 wide. */
  radius: number;
  /** Film-grain overlay strength 0–0.2. */
  grain: number;
}

export const BRAND_KEYS = [
  "name", "tagline", "cta", "url", "handle", "logo",
  "background", "surface", "text", "muted", "accent", "accentText",
  "displayFont", "bodyFont", "monoFont", "radius", "grain",
] as const satisfies readonly (keyof BrandKit)[];

export const BRAND_COLOR_KEYS = ["background", "surface", "text", "muted", "accent", "accentText"] as const;
export type BrandColorKey = (typeof BRAND_COLOR_KEYS)[number];
export const BRAND_FONT_KEYS = ["displayFont", "bodyFont", "monoFont"] as const;

const HEX = /^#[0-9a-f]{6}$/i;

/** The ALDS default profile from alds/config/brand.json (near-black, white, teal #2BAEB0). */
export const DEFAULT_BRAND: BrandKit = Object.freeze(
  Object.fromEntries(BRAND_KEYS.map((k) => [k, (defaults as Record<string, unknown>)[k]])) as unknown as BrandKit,
);

/** A local asset path: a forward-slash path relative to the Workbench public/ folder, such as
 *  `uploads/logo-1a2b3c4d.png`. Remote URLs are refused on purpose (client media stays on the machine;
 *  renders never fetch from third-party servers). Also refused: a leading `/` or `\` (the editor would
 *  request `//host/...`), any backslash, a `public/` prefix, drive letters and URL schemes, Vite's
 *  `@fs/` prefix, `.`/`..`/empty segments and control characters. Spaces and non-English names are fine. */
export const isLocalAsset = (p: unknown): p is string => {
  if (typeof p !== "string" || p.length === 0 || p.length > 1024) return false;
  if (/[\\\u0000-\u001f\u007f]/.test(p)) return false;
  if (p.startsWith("/") || p.startsWith("@") || p.startsWith("public/")) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(p)) return false; // URL schemes and drive letters (C:)
  return p.split("/").every((seg) => seg !== "" && seg !== "." && seg !== "..");
};

/** Merge overrides onto the default profile, dropping invalid values field by field. */
export const resolveBrand = (overrides?: Partial<BrandKit> | null): BrandKit => {
  const out: Record<string, unknown> = { ...DEFAULT_BRAND };
  if (!overrides || typeof overrides !== "object") return out as unknown as BrandKit;
  for (const k of BRAND_KEYS) {
    const v = (overrides as Record<string, unknown>)[k];
    if (v === undefined || v === null) continue;
    if ((BRAND_COLOR_KEYS as readonly string[]).includes(k)) {
      if (typeof v === "string" && HEX.test(v)) out[k] = v;
    } else if ((BRAND_FONT_KEYS as readonly string[]).includes(k)) {
      if (typeof v === "string" && FONT_FAMILIES.includes(v)) out[k] = v;
    } else if (k === "logo") {
      if (v === "" || isLocalAsset(v)) out[k] = v;
    } else if (k === "radius" || k === "grain") {
      const n = Number(v);
      if (Number.isFinite(n)) out[k] = k === "grain" ? Math.max(0, Math.min(0.2, n)) : Math.max(0, Math.min(80, n));
    } else if (typeof v === "string") {
      out[k] = v.slice(0, 200);
    }
  }
  return out as unknown as BrandKit;
};

/** The per-client override set: only fields that differ from the ALDS default. */
export const brandOverrides = (brand: Partial<BrandKit>): Partial<BrandKit> => {
  const full = resolveBrand(brand);
  const diff: Record<string, unknown> = {};
  for (const k of BRAND_KEYS) if (full[k] !== DEFAULT_BRAND[k]) diff[k] = full[k];
  return diff as Partial<BrandKit>;
};

/** brandColor field value → CSS colour. Accepts a token name ("accent") or a literal #rrggbb. */
export const resolveColor = (value: unknown, brand: BrandKit, fallback: BrandColorKey = "text"): string => {
  if (typeof value === "string") {
    if (HEX.test(value)) return value;
    if ((BRAND_COLOR_KEYS as readonly string[]).includes(value)) return brand[value as BrandColorKey];
  }
  return brand[fallback];
};

/** #rrggbb + alpha → rgba() */
export const alpha = (hex: string, a: number) => {
  const h = HEX.test(hex) ? hex.slice(1) : "000000";
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
};

export const BRAND_COLOR_LABELS: Record<BrandColorKey, string> = {
  background: "Background",
  surface: "Surface",
  text: "Text",
  muted: "Muted text",
  accent: "Accent",
  accentText: "Text on accent",
};
