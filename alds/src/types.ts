import type React from "react";

/**
 * Structural copies of the Workbench card contract (workbench/src/cards/types.ts).
 * ALDS keeps its own copy so `alds/src` never imports Workbench internals; the Workbench
 * registry accepts these objects as-is because the shapes are identical.
 */
export type PropField = (
  | { type: "text"; key: string; label: string; default: string }
  | { type: "textarea"; key: string; label: string; default: string }
  | { type: "number"; key: string; label: string; default: number; min?: number; max?: number; step?: number; unit?: string }
  | { type: "slider"; key: string; label: string; default: number; min: number; max: number; step: number; unit?: string }
  | { type: "color"; key: string; label: string; default: string }
  | { type: "select"; key: string; label: string; default: string; options: { value: string; label: string }[] }
  | { type: "boolean"; key: string; label: string; default: boolean }
  /** Local image path (relative to the Workbench public/ folder). Remote URLs are rejected. */
  | { type: "image"; key: string; label: string; default: string }
  /** Brand token ("accent", "text", …) or a literal #rrggbb override. */
  | { type: "brandColor"; key: string; label: string; default: string }
) & { group?: string };

export type AldsCategory = "typography" | "reveal" | "callout" | "cta" | "endcard" | "transition" | "effect" | "background";

/** Technical status labels from the ALDS brief. `render-verified` is never declared here:
 *  it is read from alds/catalog/verification.json, written only by scripts/verify-presets.mjs. */
export type AldsStatus = "recipe" | "preview" | "editable" | "render-verified";

export interface AldsMeta {
  category: AldsCategory;
  tags: string[];
  /** Upstream video-shotcraft recipe this preset ports, e.g. "opening/spotlight-hero-card". */
  basedOn?: string[];
  /** Frame formats the layout is designed for. "4:5" is listed only where a Linux render check at
   *  default content found no 4:5-specific layout problem (alds/docs/FORMATS.md). */
  formats: ("9:16" | "4:5" | "16:9" | "1:1")[];
  /** Transparent background (overlay / transition presets). */
  overlay?: boolean;
  /** Draws with WebGL (Three.js). Renders of a project that contains it follow the WebGL render policy:
   *  one browser tab by default and no overlapping render jobs (workbench/scripts/render-slots.mjs). */
  webgl?: boolean;
}

export interface AldsCardDef {
  id: string;
  name: string;
  nameEn?: string;
  category: string;
  durationInFrames: number;
  /** Frame the library thumbnail rests on. Set it when the default (45% of the preset) shows an empty moment. */
  posterFrame?: number;
  width?: number;
  height?: number;
  component: React.ComponentType<Record<string, unknown>>;
  schema: PropField[];
  accent?: string;
  durationProp?: string;
  summary?: string;
  summaryEn?: string;
  alds: AldsMeta;
}
