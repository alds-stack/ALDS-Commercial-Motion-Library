import React from "react";
import type { AldsCardDef } from "../types";
import { useFrameBox } from "../layout";
import { resolveColor } from "../brand";
import { Stage, bool, num, useBrand } from "../ui";

/** Brand stage: base colour, soft glow, drifting dot grid, vignette and film grain. Never dead-still. */
export const StageBackground: React.FC<Record<string, unknown>> = (p) => {
  const brand = useBrand(p.brand);
  const { u } = useFrameBox();
  const grain = num(p.grain, -1);
  return (
    <Stage
      brand={brand}
      u={u}
      base={resolveColor(p.base, brand, "background")}
      glow={resolveColor(p.glow, brand, "accent")}
      glowStrength={num(p.glowStrength, 0.22)}
      glowY={num(p.glowY, 42)}
      grid={bool(p.grid, true)}
      grain={grain < 0 ? brand.grain : grain}
    />
  );
};

export const stageBackgroundCard: AldsCardDef = {
  id: "alds-bg-stage",
  name: "Brand Stage",
  category: "ALDS · Background",
  durationInFrames: 300,
  width: 1080,
  height: 1920,
  component: StageBackground,
  accent: "#2BAEB0",
  summary: "Brand background with a soft accent glow, drifting dot grid, vignette and grain. Put it on the bottom track under overlays.",
  alds: { category: "background", tags: ["background", "stage", "grain", "glow", "texture"], formats: ["9:16", "4:5", "16:9", "1:1"] },
  schema: [
    { type: "brandColor", key: "base", label: "Base", default: "background", group: "Style" },
    { type: "brandColor", key: "glow", label: "Glow", default: "accent", group: "Style" },
    { type: "slider", key: "glowStrength", label: "Glow strength", default: 0.22, min: 0, max: 0.8, step: 0.01, group: "Style" },
    { type: "slider", key: "glowY", label: "Glow height", default: 42, min: 0, max: 100, step: 1, unit: "%", group: "Style" },
    { type: "boolean", key: "grid", label: "Dot grid", default: true, group: "Style" },
    { type: "slider", key: "grain", label: "Grain (-1 = brand)", default: -1, min: -1, max: 0.2, step: 0.01, group: "Style" },
  ],
};
