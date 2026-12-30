import React, { useEffect, useState } from "react";
import { cancelRender, continueRender, delayRender, getRemotionEnvironment } from "remotion";
import type { AldsCardDef, PropField } from "../types";
import { EASE_OPTIONS } from "../motion";
import { animationFields } from "../schema";
import { zoomFields } from "../camera";

/**
 * Label-Wrap Pack Shot — a procedural 3D pack shot for simple cylindrical packaging (cans, slim cans,
 * straight-sided tins / jars and tall tubs). The creator's own label artwork is wrapped round the body;
 * shape, size, colours, finish, lighting, rotation and camera are controls. No model import, no
 * image-to-3D, no bottle shapes.
 *
 * This file is only the card: the Three.js scene (./label-wrap-scene.tsx) is loaded on demand, so the
 * Workbench page and the other presets never load Three.js. Same pattern as the Phase 2B probe
 * (alds/experiments/webgl-feasibility/card.tsx).
 */
export const LABEL_WRAP_DUR = 150;

export const SHAPE_OPTIONS = [
  { value: "can", label: "Standard can 330 ml (66 × 120 mm)" },
  { value: "slim", label: "Slim can (58 × 141 mm)" },
  { value: "tin", label: "Tin / jar with lid (84 × 103 mm)" },
  { value: "tub", label: "Tall tub / tube with lid (76 × 183 mm)" },
];
export const FIT_OPTIONS = [
  { value: "auto", label: "Auto (wrap when the art matches the band, else keep proportions)" },
  { value: "stretch", label: "Wrap all the way round (stretch to the band)" },
  { value: "contain", label: "Keep proportions, centred on the body colour" },
];
export const FINISH_OPTIONS = [
  { value: "satin", label: "Satin metal (aluminium)" },
  { value: "gloss", label: "Gloss print" },
  { value: "matte", label: "Matte paper" },
];
export const ENTRANCE_OPTIONS = [
  { value: "rise", label: "Rise into place" },
  { value: "fade", label: "Fade in" },
  { value: "scale", label: "Scale up" },
  { value: "none", label: "None (already in place)" },
];
export const CAMERA_OPTIONS = [
  { value: "eye", label: "Eye level" },
  { value: "above", label: "Slightly above" },
  { value: "high", label: "High (shows the lid)" },
  { value: "low", label: "Low hero angle" },
];
const g = { media: "Media", pack: "Packaging", scene: "Scene", motion: "Motion", camera: "Camera", text: "Text" };

/** Exported so the scene coerces and clamps every prop against the same defaults and ranges. */
export const LABEL_WRAP_SCHEMA: PropField[] = [
  { type: "image", key: "label", label: "Label artwork (wrap-around, ≈ 2.05 : 1 for the 330 ml can)", default: "alds/demo/label-wrap/sparkling-yuzu-can.svg", group: g.media },
  { type: "select", key: "labelFit", label: "Label fit", default: "auto", options: FIT_OPTIONS, group: g.media },

  { type: "select", key: "shape", label: "Packaging shape", default: "can", options: SHAPE_OPTIONS, group: g.pack },
  { type: "slider", key: "diameter", label: "Diameter (× preset)", default: 1, min: 0.8, max: 1.25, step: 0.01, unit: "×", group: g.pack },
  { type: "slider", key: "bodyHeight", label: "Height (× preset)", default: 1, min: 0.8, max: 1.25, step: 0.01, unit: "×", group: g.pack },
  { type: "slider", key: "coverage", label: "Label coverage of the body", default: 100, min: 50, max: 100, step: 1, unit: "%", group: g.pack },
  { type: "color", key: "bodyColor", label: "Body colour (behind and around the label)", default: "#F5F1E4", group: g.pack },
  { type: "color", key: "lidColor", label: "Lid / rim colour", default: "#C9CED3", group: g.pack },
  { type: "select", key: "finish", label: "Finish", default: "satin", options: FINISH_OPTIONS, group: g.pack },

  { type: "boolean", key: "showBg", label: "Draw background (off = transparent export)", default: true, group: g.scene },
  { type: "brandColor", key: "bgColor", label: "Background", default: "background", group: g.scene },
  { type: "brandColor", key: "glowColor", label: "Background glow", default: "accent", group: g.scene },
  { type: "slider", key: "glow", label: "Glow strength", default: 0.2, min: 0, max: 0.6, step: 0.01, group: g.scene },
  { type: "boolean", key: "shadow", label: "Contact shadow", default: true, group: g.scene },
  { type: "slider", key: "keyLight", label: "Key light", default: 1, min: 0.3, max: 2, step: 0.05, unit: "×", group: g.scene },
  {
    type: "select",
    key: "lightSide",
    label: "Key light side",
    default: "left",
    options: [
      { value: "left", label: "Left" },
      { value: "right", label: "Right" },
    ],
    group: g.scene,
  },
  { type: "brandColor", key: "rimColor", label: "Rim light colour", default: "accent", group: g.scene },
  { type: "slider", key: "rimLight", label: "Rim light", default: 1, min: 0, max: 2, step: 0.05, unit: "×", group: g.scene },

  { type: "slider", key: "turns", label: "Spin (turns before it lands)", default: 1, min: -1.5, max: 1.5, step: 0.05, group: g.motion },
  { type: "slider", key: "restAngle", label: "Resting angle (0° = label front)", default: -8, min: -180, max: 180, step: 1, unit: "°", group: g.motion },
  { type: "slider", key: "spinDur", label: "Spin length", default: 2.8, min: 0.5, max: 6, step: 0.1, unit: "s", group: g.motion },
  { type: "select", key: "spinEase", label: "Spin easing", default: "crane", options: EASE_OPTIONS, group: g.motion },
  { type: "slider", key: "drift", label: "Idle turn after landing", default: 3, min: 0, max: 15, step: 0.5, unit: "°/s", group: g.motion },
  { type: "select", key: "entrance", label: "Entrance", default: "rise", options: ENTRANCE_OPTIONS, group: g.motion },
  { type: "slider", key: "float", label: "Float / bob", default: 0.4, min: 0, max: 1, step: 0.05, group: g.motion },
  { type: "slider", key: "tilt", label: "Tilt (lean)", default: 0, min: -15, max: 15, step: 0.5, unit: "°", group: g.motion },

  { type: "slider", key: "size", label: "Product size in frame", default: 1, min: 0.6, max: 1.25, step: 0.01, unit: "×", group: g.camera },
  { type: "slider", key: "posY", label: "Vertical position", default: 0, min: -15, max: 15, step: 0.5, unit: "%", group: g.camera },
  { type: "slider", key: "dolly", label: "Dolly-in", default: 0.08, min: 0, max: 0.3, step: 0.01, unit: "×", group: g.camera },
  { type: "select", key: "camAngle", label: "Camera angle", default: "above", options: CAMERA_OPTIONS, group: g.camera },
  // added after Phase 2C: the camera moves in to the package and back out (default off)
  ...zoomFields(g.camera, { amount: 1.4 }),

  { type: "boolean", key: "showText", label: "Show text", default: true, group: g.text },
  {
    type: "select",
    key: "textPos",
    label: "Text position (portrait / square)",
    default: "bottom",
    options: [
      { value: "bottom", label: "Below the product" },
      { value: "top", label: "Above the product" },
    ],
    group: g.text,
  },
  { type: "text", key: "kicker", label: "Kicker", default: "NEW · LIGHTLY SPARKLING", group: g.text },
  { type: "text", key: "name", label: "Product name", default: "Wavelet Yuzu & Lime", group: g.text },
  { type: "text", key: "sub", label: "Detail / price line", default: "Zero sugar · 330 ml · $2.49", group: g.text },
  { type: "brandColor", key: "textColor", label: "Name colour", default: "text", group: g.text },
  { type: "brandColor", key: "kickerColor", label: "Kicker colour", default: "accent", group: g.text },

  ...animationFields({ delay: 0, inDur: 1, ease: "arrive", stagger: null, exitDur: 0.4 }),
];

/** Three.js loads on demand. The hold is released only after the scene has mounted: the scene creates
 *  its own holds (label artwork, fonts, the WebGL canvas) while it renders, so there is no moment
 *  without a hold in which Remotion could capture a frame. */
const LazyLabelWrap: React.FC<Record<string, unknown>> = (props) => {
  const [Scene, setScene] = useState<React.FC<Record<string, unknown>> | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [handle] = useState(() => delayRender("ALDS Label-Wrap Pack Shot: loading the Three.js scene"));
  useEffect(() => {
    let live = true;
    import("./label-wrap-scene")
      .then((m) => {
        if (live) setScene(() => m.LabelWrapScene);
      })
      .catch((e) => {
        const msg = `ALDS: Label-Wrap Pack Shot could not load its 3D scene (${e instanceof Error ? e.message : String(e)}). Reload the Workbench and export again.`;
        if (getRemotionEnvironment().isRendering) cancelRender(new Error(msg));
        else if (live) {
          setFailed(msg);
          continueRender(handle);
        }
      });
    return () => {
      live = false;
    };
  }, [handle]);
  useEffect(() => {
    if (Scene) continueRender(handle);
  }, [Scene, handle]);
  if (failed)
    return (
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", padding: 80, color: "#ffb340", font: "600 34px sans-serif", textAlign: "center" }}>
        {failed}
      </div>
    );
  return Scene ? <Scene {...props} /> : null;
};

export const labelWrapCard: AldsCardDef = {
  id: "alds-pack-label-wrap",
  name: "Label-Wrap Pack Shot",
  category: "ALDS · Product reveal",
  durationInFrames: LABEL_WRAP_DUR,
  width: 1080,
  height: 1920,
  component: LazyLabelWrap,
  durationProp: "duration",
  accent: "#2BAEB0",
  summary:
    "3D pack shot for cans, tins and tubs: your label artwork wrapped round the package, studio light with an accent rim, a controlled spin that lands on the front, contact shadow and clean type. Background off exports with transparency.",
  alds: {
    category: "reveal",
    tags: ["product", "packaging", "3d", "can", "label", "pack shot", "webgl"],
    formats: ["9:16", "4:5", "16:9", "1:1"],
    webgl: true,
  },
  schema: LABEL_WRAP_SCHEMA,
};
