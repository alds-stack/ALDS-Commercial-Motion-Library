// ALDS Phase 2B — DISPOSABLE WebGL feasibility probe card. Not a production preset.
//
// Registered as a compatibility card (workbench/src/cards/registry.ts): saved projects and exports can
// use it, but it never appears in the library, the ALDS preset catalog or Remotion Studio's list. Open
// it by importing alds/experiments/webgl-feasibility/probe-project.json (Library → Import project).
// Three.js is loaded on demand, so the Workbench bundle only grows by this small wrapper.
import React, { useEffect, useState } from "react";
import { cancelRender, continueRender, delayRender } from "remotion";
import type { AldsCardDef } from "../../src/types";
import type { ProbeProps } from "./LabelWrapProbe";

export const WEBGL_PROBE_ID = "x-alds-webgl-probe";

const LazyProbe: React.FC<Record<string, unknown>> = (props) => {
  const [Probe, setProbe] = useState<React.FC<ProbeProps> | null>(null);
  const [handle] = useState(() => delayRender("ALDS WebGL probe: loading the Three.js chunk"));
  useEffect(() => {
    import("./LabelWrapProbe")
      .then((m) => setProbe(() => m.LabelWrapProbe))
      .catch((e) => cancelRender(e));
  }, []);
  // Release this hold only after the probe has mounted: its own hold (label loading) is created while it
  // renders, so there is no moment without a hold in which a frame could be captured.
  useEffect(() => {
    if (Probe) continueRender(handle);
  }, [Probe, handle]);
  return Probe ? <Probe {...(props as ProbeProps)} /> : null;
};

export const webglProbeCard: Omit<AldsCardDef, "alds"> = {
  id: WEBGL_PROBE_ID,
  name: "WebGL feasibility probe (experiment, not a preset)",
  category: "experiment",
  durationInFrames: 90,
  width: 1080,
  height: 1920,
  component: LazyProbe,
  schema: [
    { type: "image", key: "label", label: "Label artwork (2.05 : 1)", default: "experiments/label-probe.svg" },
    { type: "slider", key: "turns", label: "Turns", default: 0.75, min: 0, max: 2, step: 0.05 },
    { type: "color", key: "capColor", label: "Lid / rim colour", default: "#C9CED3" },
    { type: "boolean", key: "msaa", label: "Multisample antialiasing (MSAA)", default: true },
  ],
  summary: "Phase 2B disposable WebGL feasibility probe: label-wrapped can in Three.js. Not a production preset.",
};
