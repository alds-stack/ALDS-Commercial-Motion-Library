import type { PropField } from "./types";
import { EASE_OPTIONS, EXIT_OPTIONS } from "./motion";

/** Shared field builders so every preset exposes timing / easing / layout the same way. */

export const animationFields = (o: {
  delay?: number;
  inDur?: number;
  ease?: string;
  stagger?: number | null;
  exitDur?: number;
}): PropField[] => {
  const g = "Animation";
  const out: PropField[] = [
    { type: "slider", key: "delay", label: "Start delay", default: o.delay ?? 0, min: 0, max: 3, step: 0.05, unit: "s", group: g },
    { type: "slider", key: "inDur", label: "Entrance length", default: o.inDur ?? 0.8, min: 0.15, max: 2.5, step: 0.05, unit: "s", group: g },
    { type: "select", key: "ease", label: "Easing", default: o.ease ?? "arrive", options: EASE_OPTIONS, group: g },
  ];
  if (o.stagger !== null)
    out.push({ type: "slider", key: "stagger", label: "Stagger", default: o.stagger ?? 0.09, min: 0, max: 0.5, step: 0.01, unit: "s", group: g });
  out.push(
    { type: "select", key: "exit", label: "Exit", default: "fade", options: EXIT_OPTIONS, group: g },
    { type: "slider", key: "exitDur", label: "Exit length", default: o.exitDur ?? 0.4, min: 0, max: 1.5, step: 0.05, unit: "s", group: g },
  );
  return out;
};

export const layoutFields = (o: { posY?: number; size?: number; align?: boolean } = {}): PropField[] => {
  const g = "Layout";
  const out: PropField[] = [
    { type: "slider", key: "posY", label: "Vertical position", default: o.posY ?? 0, min: -40, max: 40, step: 1, unit: "%", group: g },
    { type: "slider", key: "size", label: "Size", default: o.size ?? 1, min: 0.5, max: 1.6, step: 0.02, unit: "×", group: g },
  ];
  if (o.align)
    out.push({
      type: "select",
      key: "align",
      label: "Alignment",
      default: "left",
      options: [
        { value: "left", label: "Left" },
        { value: "center", label: "Center" },
      ],
      group: g,
    });
  return out;
};

export const backgroundFields = (on = true): PropField[] => [
  { type: "boolean", key: "showBg", label: "Draw background", default: on, group: "Style" },
  { type: "brandColor", key: "bgColor", label: "Background", default: "background", group: "Style" },
];
