// ALDS Phase 3B.1A/3B.1B: the scene rows of the timeline, below the project's own tracks (which draw on top of
// scenes). One block per scene instance, on as few rows as their overlaps allow (rows are given by time, not
// by the order of the project file).
//
// A block is one use of a scene. It is moved as a whole: dragging it changes the start of the instance in the
// source project, and its layers and sounds follow because they are resolved from that. Nothing of a scene is
// a clip of the project, so trimming, Split, Duplicate and the track buttons still have nothing to act on.
//
// A drag is tried, not written (the store's sceneDraft): the timeline, the preview and the length of the film
// follow the pointer; the project changes once, when the block is let go, as one undo step. Escape during a
// drag puts the block back. A block lands on a whole frame, never before frame 0, and is pulled to the start
// of the timeline, the playhead, and the start or end of another scene or clip when it comes within a few pixels.
//
// The pointer is followed on the window, not on the block: a block that stops or starts overlapping another one
// changes rows in mid-drag, which makes it a new element, and a drag tied to the old element would end there.
import React, { useEffect, useRef, useState } from "react";
import { snapEdges, snapStart, withStart } from "@alds/scenes/lib/scene-edit.mjs";
import { useT } from "../i18n";
import { useStore } from "../store";
import { sceneView, type SceneBlock } from "./scenes";

/** Width of a block whose length is not known (a project whose scenes cannot be resolved). */
const UNKNOWN_W = 170;
/** How close (in pixels) a block's edge has to come to a boundary to be pulled onto it; the clips' own figure. */
const SNAP_PX = 6;
/** A press that moves less than this is a click, not a drag. */
const DRAG_PX = 3;

interface Drag {
  id: string;
  pointerId: number;
  x0: number;
  start0: number;
  duration: number;
  edges: number[];
  moved: boolean;
}

export const SceneRows: React.FC<{ blocks: SceneBlock[]; contentW: number; headerW: number }> = ({ blocks, contentW, headerW }) => {
  const t = useT();
  const ppf = useStore((s) => s.pxPerFrame);
  const fps = useStore((s) => s.project.fps);
  const selected = useStore((s) => s.selectedSceneId);
  const selectScene = useStore((s) => s.selectScene);
  const select = useStore((s) => s.select);
  const drag = useRef<Drag | null>(null);
  const listening = useRef<(() => void) | null>(null);
  const [moving, setMoving] = useState<{ id: string; start: number; snapped: boolean } | null>(null);

  const stop = (keep: boolean) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    listening.current?.();
    listening.current = null;
    setMoving(null);
    const s = useStore.getState();
    if (keep && d.moved) s.commitScene();
    else s.cancelScenePreview();
  };
  // Escape puts the block back. Listened for on the window: the block itself does not hold the keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !drag.current) return;
      e.preventDefault();
      stop(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      stop(false); // the timeline went away in mid-drag: nothing is kept, and the window is let go
    };
  }, []);

  if (!blocks.length) return null;
  const lanes = Math.max(...blocks.map((b) => b.lane)) + 1;

  const begin = (e: React.PointerEvent<HTMLDivElement>, b: SceneBlock) => {
    e.stopPropagation();
    selectScene(b.id);
    if (e.button !== 0 || b.state === "error" || b.duration <= 0) return;
    const s = useStore.getState();
    // the boundaries are those of the project as it is when the drag begins
    stop(false); // a drag that never heard its pointer come up
    drag.current = { id: b.id, pointerId: e.pointerId, x0: e.clientX, start0: b.start, duration: b.duration, edges: snapEdges(s.project, sceneView(s.project).instances, b.id, s.playhead), moved: false };
    const pointerId = e.pointerId;
    const up = (ev: PointerEvent) => ev.pointerId === pointerId && stop(true);
    const cancel = (ev: PointerEvent) => ev.pointerId === pointerId && stop(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    listening.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const dx = e.clientX - d.x0;
    if (!d.moved && Math.abs(dx) < DRAG_PX) return;
    d.moved = true;
    const s = useStore.getState();
    const landed = snapStart(d.start0 + dx / s.pxPerFrame, d.duration, e.altKey ? [] : d.edges, SNAP_PX / s.pxPerFrame);
    s.previewScene(withStart(s.project, d.id, landed.start));
    setMoving({ id: d.id, start: landed.start, snapped: landed.snappedTo !== null });
  };

  return (
    <>
      {Array.from({ length: lanes }, (_, lane) => (
        <div className="tl-row scene-row" key={`scene-row-${lane}`}>
          <div className="tl-track-head" style={{ width: headerW }} title={t("alds.scene.row.title")}>
            <span className="track-name">
              {t("alds.scene.row")}
              {lanes > 1 ? ` ${lane + 1}` : ""}
            </span>
          </div>
          <div className="tl-lane scene-lane" style={{ width: contentW }} onPointerDown={() => select(null)}>
            {blocks
              .filter((b) => b.lane === lane)
              .map((b) => (
                <div
                  key={b.id}
                  className={`clip scene-block${selected === b.id ? " selected" : ""}${b.state === "error" ? " unusable" : ""}${moving?.id === b.id ? " moving" : ""}`}
                  data-scene-instance={b.id}
                  data-scene-state={b.state}
                  data-scene-start={b.start}
                  data-scene-lane={b.lane}
                  style={{ left: b.start * ppf, width: b.duration > 0 ? Math.max(12, b.duration * ppf) : UNKNOWN_W }}
                  title={moving ? undefined : t("alds.scene.block.title", { name: b.name, scene: b.scene, version: b.version ?? "?", id: b.id, start: b.start, duration: b.duration > 0 ? b.duration : "?" })}
                  onPointerDown={(e) => begin(e, b)}
                >
                  <div className="clip-label">
                    <span className="clip-name">{b.name}</span>
                    <span className="clip-meta">
                      <span className="scene-instance">{b.id}</span>
                      <em className="badge">▸{b.start}</em>
                      {b.duration > 0 && <em className="badge">{b.duration}f</em>}
                      {b.state !== "ok" && <em className={`badge ${b.state === "error" ? "bad" : "warn"}`}>⚠ {t(`alds.scene.state.${b.state}`)}</em>}
                    </span>
                  </div>
                </div>
              ))}
            {moving && blocks.some((b) => b.lane === lane && b.id === moving.id) && (
              <div className={`scene-drag-readout${moving.snapped ? " snapped" : ""}`} style={{ left: moving.start * ppf }} data-scene-drag-readout={moving.start} role="status">
                {t("alds.scene.drag.readout", { frame: moving.start, seconds: (moving.start / fps).toFixed(2) })} · {t("alds.scene.drag.cancel")}
              </div>
            )}
          </div>
        </div>
      ))}
    </>
  );
};
