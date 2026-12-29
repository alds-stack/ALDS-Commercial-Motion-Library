import type { AldsCardDef } from "./types";
import { kineticHeadlineCard } from "./presets/kinetic-headline";
import { behindSubjectCard } from "./presets/behind-subject";
import { spotlightRevealCard } from "./presets/spotlight-reveal";
import { craneRevealCard } from "./presets/crane-reveal";
import { leaderCalloutsCard } from "./presets/leader-callouts";
import { detailLoupeCard } from "./presets/detail-loupe";
import { offerCtaCard } from "./presets/offer-cta";
import { endLockupCard } from "./presets/end-lockup";
import { bandWipeCard, irisCard } from "./presets/transitions";
import { stageBackgroundCard } from "./presets/stage-background";
// Phase 2C pilots
import { dualLayerRevealCard } from "./presets/dual-layer-reveal";
import { screenshotTourCard } from "./presets/screenshot-tour";
import { labelWrapCard } from "./presets/label-wrap";
// Added after Phase 2C: a background and an effect layer
import { waterDripCard } from "./presets/water-drip";
import { impactFxCard } from "./presets/impact-fx";

export type { AldsCardDef, AldsCategory, AldsStatus, PropField } from "./types";
export { DEFAULT_BRAND, resolveBrand, brandOverrides, isLocalAsset, resolveColor, BRAND_KEYS, BRAND_COLOR_KEYS, BRAND_COLOR_LABELS } from "./brand";
export type { BrandKit } from "./brand";
export { FONT_FAMILIES } from "./fonts";
export { safeInsets } from "./layout";
export { ALDS_COMMERCIALS, commercialEnd } from "./commercials/index";
export type { Commercial, CommercialProject } from "./commercials/index";
export { ALDS_PROJECTS } from "./projects";
export type { AldsProjectFile } from "./projects";

/** Curated ALDS presets, in catalog order. */
export const ALDS_CARDS: AldsCardDef[] = [
  kineticHeadlineCard,
  behindSubjectCard,
  spotlightRevealCard,
  craneRevealCard,
  leaderCalloutsCard,
  detailLoupeCard,
  offerCtaCard,
  endLockupCard,
  bandWipeCard,
  irisCard,
  stageBackgroundCard,
  // Phase 2C pilots
  dualLayerRevealCard,
  screenshotTourCard,
  labelWrapCard,
  waterDripCard,
  impactFxCard,
];
