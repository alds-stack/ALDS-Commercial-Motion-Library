// ALDS Phase 2A: external motion references (alds/catalog/external-references.json).
// Link-only research material, kept apart from the preset catalog (bridge.ts): a reference is never a
// card, so it cannot be previewed, dragged onto the timeline, edited or rendered. Nothing here loads
// third-party media; the panel shows text and plain links that open only when clicked.
import data from "@alds/catalog/external-references.json";

export type RefCategory =
  | "product-ad"
  | "brand-commercial"
  | "kinetic-type"
  | "product-presentation"
  | "saas-commercial"
  | "ugc-overlay"
  | "feature-demo"
  | "explainer"
  | "transition"
  | "procedural-bg"
  | "logo"
  | "particles";

/** How an ALDS preset relates to the reference (none of them means "built"). */
export type RefStatus = "pilot-candidate" | "covered" | "deferred" | "reference-only" | "out-of-scope";

export interface ExternalReference {
  id: string;
  slug: string;
  title: string;
  creator: { handle: string; url: string };
  links: { post: string; remake: string | null };
  categories: RefCategory[];
  techniques: string[];
  applications: string[];
  sourceTech: string[];
  sourceCategory: string;
  /** what the source list publishes; the prompt itself is never copied */
  prompt: "full" | "partial";
  reconstruction: RefStatus;
  informs: string | null;
  coveredBy: string[];
  limitations: string[];
  added: string;
  note: string;
}

interface RefCatalog {
  source: { list: string; listLicense: string; listLicenseScope: string; commit: string; retrieved: string; gallery: string; entriesInSource: number };
  categories: { id: RefCategory; label: string }[];
  pilots: { id: string; label: string }[];
  items: ExternalReference[];
}

const CAT = data as RefCatalog;
export const REF_SOURCE = CAT.source;
export const REF_CATEGORIES = CAT.categories;
export const REF_PILOTS = CAT.pilots;
export const REFERENCES: ExternalReference[] = CAT.items;

export const REF_STATUS: Record<RefStatus, { label: string; title: string }> = {
  "pilot-candidate": { label: "Pilot candidate", title: "Informs one of the approved pilot presets. Not built yet: needs separate approval." },
  covered: { label: "Covered", title: "The technique is already available through the ALDS presets listed on the card." },
  deferred: { label: "Deferred", title: "Informs a deferred expansion candidate (Shader Brand Backdrop, 3D Logo Sting)." },
  "reference-only": { label: "Reference only", title: "Inspiration for pacing, structure or style. No reconstruction planned." },
  "out-of-scope": { label: "Out of scope", title: "Depends on something outside this stack or policy (interaction, WebGPU, simulation, AI models, arbitrary 3D reconstruction)." },
};

/** Licensing and stack limitations, shown as flags on each card. */
export const REF_LIMITATION: Record<string, string> = {
  "third-party-brand": "Features a real company's brand, product or UI: do not reuse its marks or interface.",
  "real-footage": "Relies on the creator's own photos or clips.",
  gsap: "Original uses GSAP. An ALDS rebuild would use Remotion interpolate/spring (no GSAP).",
  interactive: "Built as an interactive page; a fixed-frame ad needs a frame-driven rewrite.",
  webgpu: "Uses WebGPU / WGSL, which is not part of the Remotion render path here.",
  "ai-imagery": "Uses AI-generated images.",
  "ai-model": "Depends on separate AI models (depth, segmentation).",
  "code-audio": "Soundtrack synthesised in code; ALDS ships no music.",
  "partial-prompt": "Only part of the prompt, or just the post text, is published.",
};

export const REF_STATUSES = Object.keys(REF_STATUS) as RefStatus[];

export interface RefFilter {
  query?: string;
  category?: string;
  status?: string;
  pilot?: string;
  prompt?: string;
}

/** Text search over title, creator, note, techniques, applications and tags; every other filter is
 *  "all" or an exact value. */
export const searchReferences = (items: ExternalReference[], f: RefFilter = {}) => {
  const q = (f.query ?? "").trim().toLowerCase();
  const on = (v: string | undefined) => v && v !== "all";
  return items.filter(
    (r) =>
      (!on(f.category) || r.categories.includes(f.category as RefCategory)) &&
      (!on(f.status) || r.reconstruction === f.status) &&
      (!on(f.pilot) || r.informs === f.pilot) &&
      (!on(f.prompt) || r.prompt === f.prompt) &&
      (!q ||
        [r.title, r.creator.handle, r.note, r.sourceCategory, ...r.techniques, ...r.applications, ...r.categories, ...r.sourceTech]
          .join(" ")
          .toLowerCase()
          .includes(q)),
  );
};
