// ALDS integration point: how ALDS presets receive the project brand, how fixed-size cards fit a
// different frame, and the commercial catalog (ALDS presets + curated upstream demos) with
// technical status labels. Kept in one module so the upstream Workbench files only gain a few
// clearly marked calls.
import type { CardDef } from "../cards/types";
import { cardSize } from "../cards/types";
import type { ClipData, ProjectData } from "../types";
import { MANIFEST } from "../cards/projectCards";
import { themedProps } from "../theme";
import { CARDS } from "../cards/registry";
import { resolveBrand, type BrandKit } from "@alds/src/index";
import verification from "@alds/catalog/verification.json";
import upstream from "@alds/catalog/upstream-curated.json";

export type AldsStatus = "recipe" | "preview" | "editable" | "render-verified";
export type CatalogCategory = "typography" | "reveal" | "callout" | "cta" | "endcard" | "transition" | "effect" | "background";

const NO_BRAND: Record<string, unknown> = {};

/** Card props as the preview, thumbnails and export all see them: theme + clip overrides, plus the
 *  project brand for ALDS presets. */
export const cardProps = (card: CardDef, project: Pick<ProjectData, "themeId" | "themeColors" | "brand">, overrides: Record<string, unknown> = {}) => {
  const props = themedProps(MANIFEST, card, project.themeId, overrides, project.themeColors) as Record<string, unknown>;
  if (card.alds) props.brand = project.brand ?? NO_BRAND;
  return props;
};

export const projectBrand = (project: Pick<ProjectData, "brand">): BrandKit => resolveBrand(project.brand as Partial<BrandKit>);

/** A card designed for a fixed canvas that differs from the project frame needs fitting
 *  (ALDS presets lay themselves out for any frame; media cards fill the frame themselves). */
export const needsFit = (card: CardDef, project: Pick<ProjectData, "width" | "height">) => {
  if (card.alds || card.kind === "audio" || card.timing === "realtime") return false;
  const { width, height } = cardSize(card);
  return width !== project.width || height !== project.height;
};

export const fitBox = (card: CardDef, project: Pick<ProjectData, "width" | "height">, fit: Exclude<ClipData["fit"], "original" | undefined> = "contain") => {
  const { width: cw, height: ch } = cardSize(card);
  const sx = project.width / cw;
  const sy = project.height / ch;
  if (fit === "stretch") return { cw, ch, transform: `scale(${sx}, ${sy})`, left: 0, top: 0 };
  const s = fit === "cover" ? Math.max(sx, sy) : Math.min(sx, sy);
  return { cw, ch, transform: `scale(${s})`, left: (project.width - cw * s) / 2, top: (project.height - ch * s) / 2 };
};

/** The fit box the composition draws a clip in, or null to draw the card exactly as before the ALDS
 *  workspace. Upstream cards keep their original rendering unless a fit mode was picked in the
 *  inspector (R1: existing projects render unchanged). */
export const clipFitBox = (card: CardDef, project: Pick<ProjectData, "width" | "height">, fit: ClipData["fit"]) =>
  fit && fit !== "original" && needsFit(card, project) ? fitBox(card, project, fit) : null;

/** The user-facing part of an ALDS stop message (missing image, missing mask) in a failed export's
 *  error line, or null for any other error. Shown as text in the top bar. */
export const aldsExportError = (line: string | undefined): string | null => {
  const i = line ? line.indexOf("ALDS: ") : -1;
  return i < 0 ? null : line!.slice(i + 6).trim() || null;
};

// —— catalog ——
export interface CatalogItem {
  cardId: string;
  name: string;
  category: CatalogCategory;
  statuses: AldsStatus[];
  source: "alds" | "upstream";
  tags: string[];
  summary?: string;
  basedOn?: string[];
  recipe?: string;
  formats: string[];
  verifiedAt?: string;
}

const VERIFIED = (verification as { presets: Record<string, { checkedAt?: string }> }).presets ?? {};

const aldsItems = (): CatalogItem[] =>
  Object.values(CARDS)
    .filter((c) => c.alds)
    .map((c) => ({
      cardId: c.id,
      name: c.name,
      category: c.alds!.category,
      statuses: ["preview", "editable", ...(VERIFIED[c.id] ? (["render-verified"] as const) : [])],
      source: "alds",
      tags: c.alds!.tags,
      summary: c.summary,
      basedOn: c.alds!.basedOn,
      formats: c.alds!.formats,
      verifiedAt: VERIFIED[c.id]?.checkedAt,
    }));

type UpstreamEntry = { cardId: string; category: CatalogCategory; recipe: string; note: string };
/** Curated upstream demos (alds/catalog/upstream-curated.json): runnable in the viewer but
 *  1920×1080, constant-driven (no content fields), so status stays recipe + preview. */
const upstreamItems = (): CatalogItem[] =>
  (upstream as { items: UpstreamEntry[] }).items
    .filter((u) => CARDS[u.cardId])
    .map((u) => ({
      cardId: u.cardId,
      name: CARDS[u.cardId].nameEn ?? CARDS[u.cardId].name,
      category: u.category,
      statuses: ["recipe", "preview"],
      source: "upstream",
      tags: [u.recipe.split("/")[1] ?? u.recipe, u.category],
      summary: u.note,
      recipe: `references/shots/${u.recipe}.md`,
      formats: ["16:9"],
    }));

export const CATALOG: CatalogItem[] = [...aldsItems(), ...upstreamItems()];

export const searchCatalog = (items: CatalogItem[], query: string, category: string, status: string) => {
  const q = query.trim().toLowerCase();
  return items.filter(
    (it) =>
      (category === "all" || it.category === category) &&
      (status === "all" || it.statuses.includes(status as AldsStatus)) &&
      (!q || [it.name, it.summary ?? "", it.category, ...it.tags, ...(it.basedOn ?? [])].join(" ").toLowerCase().includes(q)),
  );
};
