// ALDS on-canvas editing over the live preview (idea studied from huashu-motion's point-to-edit
// studio; re-implemented here for the Remotion Player, no code shared):
//  - hover shows what is under the pointer; click selects that clip and jumps to its field
//  - double-click a text field to type over it in place (Enter / ⌘Enter commits, Esc cancels)
//  - drag moves the element: presets with a "Vertical position" field move along it, anything else
//    (or Shift-drag) moves the whole clip layer (clip X / Y)
//  - optional safe-zone guide (preview only, never rendered)
// Elements opt in with data-alds-field="<schema key>"; every clip wrapper carries data-clip-id.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { playerRef } from "../playerRef";
import { findClip, useStore } from "../store";
import { CARDS } from "../cards/registry";
import { useT } from "../i18n";
import { safeInsets } from "@alds/src/index";
// ALDS Phase 3B.1A: layers a scene draws are locked; pointing at one names and picks its scene
import { sceneBlocks, sceneOfClip, sceneView } from "./scenes";

type Box = { left: number; top: number; width: number; height: number };
type Hit = { clipId: string; key: string | null; el: HTMLElement };

const rootEl = () => playerRef.current?.getContainerNode()?.querySelector<HTMLElement>("[data-wb-root]") ?? null;

const visibleIn = (el: HTMLElement, root: HTMLElement) => {
  let a = 1;
  for (let n: HTMLElement | null = el; n && n !== root; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    a *= Number(cs.opacity);
  }
  return a >= 0.05;
};

const inside = (r: DOMRect, x: number, y: number) => r.width * r.height > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;

/** Smallest visible field under the point (later in DOM wins ties = drawn on top); else the top clip. */
const hitTest = (x: number, y: number): Hit | null => {
  const root = rootEl();
  if (!root) return null;
  let best: { el: HTMLElement; area: number } | null = null;
  for (const el of root.querySelectorAll<HTMLElement>("[data-alds-field]")) {
    const r = el.getBoundingClientRect();
    if (!inside(r, x, y) || !visibleIn(el, root)) continue;
    const area = r.width * r.height;
    if (!best || area <= best.area) best = { el, area };
  }
  if (best) {
    const clipEl = best.el.closest<HTMLElement>("[data-clip-id]");
    if (clipEl) return { clipId: clipEl.dataset.clipId!, key: best.el.dataset.aldsField ?? null, el: best.el };
  }
  const clips = [...root.querySelectorAll<HTMLElement>("[data-clip-id]")].filter((el) => inside(el.getBoundingClientRect(), x, y) && visibleIn(el, root));
  const top = clips[clips.length - 1];
  return top ? { clipId: top.dataset.clipId!, key: null, el: top } : null;
};

export const CanvasEditor: React.FC<{ enabled: boolean; safeZones: boolean }> = ({ enabled, safeZones }) => {
  const t = useT();
  const project = useStore((s) => s.project);
  const playhead = useStore((s) => s.playhead);
  const selectedClipId = useStore((s) => s.selectedClipId);
  const focusField = useStore((s) => s.focusField);
  const overlay = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ box: Box; label: string; clipId: string; key: string | null } | null>(null);
  const [sel, setSel] = useState<{ box: Box; label: string } | null>(null);
  const [frame, setFrame] = useState<Box | null>(null);
  const [editing, setEditing] = useState<{ clipId: string; key: string; box: Box; value: string; multiline: boolean; fontSize: number; numeric: boolean } | null>(null);
  const drag = useRef<{ x: number; y: number; hit: Hit; started: boolean; mode: "posY" | "xy"; base: { x: number; y: number; posY: number } } | null>(null);
  const suppressClick = useRef(false);

  const local = (r: DOMRect | Box & { left: number; top: number }): Box => {
    const o = overlay.current!.getBoundingClientRect();
    return { left: r.left - o.left, top: r.top - o.top, width: r.width, height: r.height };
  };
  const scale = () => {
    const root = rootEl();
    return root ? root.getBoundingClientRect().width / project.width : 1;
  };
  const labelOf = (clipId: string, key: string | null) => {
    const scene = sceneOfClip(project, clipId);
    if (scene) return `🔒 ${sceneBlocks(sceneView(project)).find((b) => b.id === scene)?.name ?? scene} · ${scene}`;
    const hit = findClip(project, clipId);
    const card = hit && CARDS[hit.clip.cardId];
    const field = key && card?.schema.find((f) => f.key === key);
    return `${hit?.clip.label ?? card?.name ?? clipId}${field ? ` · ${field.label}` : ""}`;
  };

  // Re-measure the frame and the selected element on every frame / edit.
  useLayoutEffect(() => {
    const root = rootEl();
    if (!root || !overlay.current) {
      setFrame(null);
      setSel(null);
      return;
    }
    setFrame(local(root.getBoundingClientRect()));
    if (!selectedClipId) return setSel(null);
    const wrap = root.querySelector<HTMLElement>(`[data-clip-id="${CSS.escape(selectedClipId)}"]`);
    if (!wrap) return setSel(null);
    const key = focusField?.clipId === selectedClipId ? focusField.key : null;
    const el = key ? wrap.querySelector<HTMLElement>(`[data-alds-field="${CSS.escape(key)}"]`) : null;
    setSel({ box: local((el ?? wrap).getBoundingClientRect()), label: labelOf(selectedClipId, el ? key : null) });
  }, [playhead, project, selectedClipId, focusField]);

  useEffect(() => {
    const ro = new ResizeObserver(() => {
      const root = rootEl();
      if (root && overlay.current) setFrame(local(root.getBoundingClientRect()));
    });
    if (overlay.current) ro.observe(overlay.current);
    return () => ro.disconnect();
  }, []);

  const select = (h: Hit | null) => {
    const s = useStore.getState();
    if (!h) {
      s.select(null);
      s.setFocusField(null);
      return;
    }
    s.select(h.clipId); // a layer of a scene selects its scene instead (store.ts)
    const own = useStore.getState().selectedClipId === h.clipId;
    s.setFocusField(own && h.key ? { clipId: h.clipId, key: h.key } : null);
  };

  const startEdit = (h: Hit) => {
    const clip = findClip(project, h.clipId)?.clip;
    const card = clip && CARDS[clip.cardId];
    const field = h.key && card?.schema.find((f) => f.key === h.key);
    if (!clip || !field || !["text", "textarea", "number"].includes(field.type)) return false;
    const raw = clip.props[field.key] ?? field.default;
    const cs = getComputedStyle(h.el);
    setEditing({
      clipId: clip.id,
      key: field.key,
      box: local(h.el.getBoundingClientRect()),
      value: String(raw ?? ""),
      multiline: field.type === "textarea",
      fontSize: Math.max(11, Math.min(64, parseFloat(cs.fontSize) * scale())),
      numeric: field.type === "number",
    });
    return true;
  };

  const finishEdit = (save: boolean) => {
    if (!editing) return;
    const s = useStore.getState();
    const clip = findClip(s.project, editing.clipId)?.clip;
    if (save && clip) {
      const v = editing.numeric ? Number(editing.value) : editing.value;
      if (!editing.numeric || Number.isFinite(v)) {
        if (clip.props[editing.key] !== v) {
          s.commit();
          s.updateClipProps(editing.clipId, { [editing.key]: v });
        }
      }
    }
    setEditing(null);
  };

  if (!enabled && !safeZones) return null;
  const insets = safeInsets(project.width, project.height);
  const k = frame ? frame.width / project.width : 1;

  return (
    <div
      ref={overlay}
      className={`alds-canvas${enabled ? " on" : ""}`}
      onPointerMove={(e) => {
        if (!enabled) return;
        const d = drag.current;
        if (d && e.buttons & 1) {
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (!d.started && Math.hypot(dx, dy) < 4) return;
          const s = useStore.getState();
          if (!d.started) {
            d.started = true;
            s.commit();
          }
          const sc = scale();
          const clip = findClip(s.project, d.hit.clipId)?.clip;
          if (!clip) return;
          if (d.mode === "posY") {
            const card = CARDS[clip.cardId];
            const f = card?.schema.find((x) => x.key === "posY");
            const lo = f && "min" in f && f.min !== undefined ? f.min : -40;
            const hi = f && "max" in f && f.max !== undefined ? f.max : 40;
            const v = Math.max(lo, Math.min(hi, d.base.posY + (dy / sc / s.project.height) * 100));
            s.updateClipProps(clip.id, { posY: Math.round(v * 10) / 10 });
          } else {
            s.updateClip(clip.id, { x: Math.round(d.base.x + dx / sc), y: Math.round(d.base.y + dy / sc) });
          }
          setHover(null);
          return;
        }
        const h = hitTest(e.clientX, e.clientY);
        setHover(h ? { box: local(h.el.getBoundingClientRect()), label: labelOf(h.clipId, h.key), clipId: h.clipId, key: h.key } : null);
      }}
      onPointerLeave={() => setHover(null)}
      onPointerDown={(e) => {
        if (!enabled || e.button !== 0 || editing) return;
        const h = hitTest(e.clientX, e.clientY);
        if (!h) return;
        const clip = findClip(project, h.clipId)?.clip;
        // ALDS: no drag starts on a layer that is not a clip of this project (a scene's layer): a drag
        // begins with an undo snapshot, and there is nothing here it could move
        if (!clip) return;
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        const card = CARDS[clip.cardId];
        const hasPosY = !!card?.schema.some((f) => f.key === "posY");
        drag.current = {
          x: e.clientX,
          y: e.clientY,
          hit: h,
          started: false,
          mode: hasPosY && h.key && !e.shiftKey ? "posY" : "xy",
          base: { x: clip.x ?? 0, y: clip.y ?? 0, posY: Number(clip.props.posY ?? (card?.schema.find((f) => f.key === "posY")?.default as number) ?? 0) },
        };
      }}
      onPointerUp={() => {
        if (drag.current?.started) suppressClick.current = true;
        drag.current = null;
      }}
      onClick={(e) => {
        if (!enabled) return;
        if (suppressClick.current) {
          suppressClick.current = false;
          return;
        }
        select(hitTest(e.clientX, e.clientY));
      }}
      onDoubleClick={(e) => {
        if (!enabled) return;
        const h = hitTest(e.clientX, e.clientY);
        if (h) {
          const st = useStore.getState();
          if (st.selectedClipId !== h.clipId || st.focusField?.key !== h.key) select(h);
          startEdit(h);
        }
      }}
    >
      {safeZones && frame && (
        <div className="alds-safe" style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}>
          <div
            className="alds-safe-rect"
            style={{ left: insets.left * k, top: insets.top * k, right: insets.right * k, bottom: insets.bottom * k }}
          >
            <span>{project.height > project.width * 1.2 ? t("alds.safe.vertical") : t("alds.safe.title")}</span>
          </div>
        </div>
      )}
      {enabled && hover && !editing && !(hover.clipId === selectedClipId && hover.key === (focusField?.clipId === selectedClipId ? focusField.key : null)) && (
        <div className="alds-box hover" style={hover.box}>
          <span>{hover.label}</span>
        </div>
      )}
      {enabled && sel && !editing && (
        <div className="alds-box sel" style={sel.box}>
          <span>{sel.label}</span>
        </div>
      )}
      {editing &&
        React.createElement(editing.multiline ? "textarea" : "input", {
          className: "alds-inline",
          autoFocus: true,
          value: editing.value,
          style: { left: editing.box.left - 4, top: editing.box.top - 4, width: Math.max(160, editing.box.width + 8), minHeight: editing.box.height + 8, fontSize: editing.fontSize },
          onChange: (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setEditing({ ...editing, value: ev.target.value }),
          onKeyDown: (ev: React.KeyboardEvent) => {
            ev.stopPropagation();
            if (ev.key === "Escape") finishEdit(false);
            if (ev.key === "Enter" && (!editing.multiline || ev.metaKey || ev.ctrlKey)) {
              ev.preventDefault();
              finishEdit(true);
            }
          },
          onBlur: () => finishEdit(true),
          onPointerDown: (ev: React.PointerEvent) => ev.stopPropagation(),
          onClick: (ev: React.MouseEvent) => ev.stopPropagation(),
          onDoubleClick: (ev: React.MouseEvent) => ev.stopPropagation(),
        })}
    </div>
  );
};
