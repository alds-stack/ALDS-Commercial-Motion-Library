// ALDS Phase 3B.1A: the scene rows of the timeline, below the project's own tracks (which draw on top of
// scenes). One block per scene instance, on as few rows as their overlaps allow.
//
// A block is locked. It is not a clip: the store has no clip or track for it, so dragging, trimming, Split,
// Duplicate, Delete, the keyboard shortcuts and the track buttons have nothing to act on. A click selects the
// instance, which the inspector then shows read-only. A card dropped on a scene row is not taken.
import React from "react";
import { useT } from "../i18n";
import { useStore } from "../store";
import type { SceneBlock } from "./scenes";

/** Width of a block whose length is not known (a project whose scenes cannot be resolved). */
const UNKNOWN_W = 170;

export const SceneRows: React.FC<{ blocks: SceneBlock[]; contentW: number; headerW: number }> = ({ blocks, contentW, headerW }) => {
  const t = useT();
  const ppf = useStore((s) => s.pxPerFrame);
  const selected = useStore((s) => s.selectedSceneId);
  const selectScene = useStore((s) => s.selectScene);
  const select = useStore((s) => s.select);
  if (!blocks.length) return null;
  const lanes = Math.max(...blocks.map((b) => b.lane)) + 1;
  return (
    <>
      {Array.from({ length: lanes }, (_, lane) => (
        <div className="tl-row scene-row" key={`scene-row-${lane}`}>
          <div className="tl-track-head" style={{ width: headerW }} title={t("alds.scene.row.title")}>
            <span className="scene-lock" aria-hidden>
              🔒
            </span>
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
                  className={`clip scene-block${selected === b.id ? " selected" : ""}${b.state === "error" ? " unusable" : ""}`}
                  data-scene-instance={b.id}
                  data-scene-state={b.state}
                  style={{ left: b.start * ppf, width: b.duration > 0 ? Math.max(12, b.duration * ppf) : UNKNOWN_W }}
                  title={t("alds.scene.block.title", { name: b.name, scene: b.scene, version: b.version ?? "?", id: b.id, start: b.start, duration: b.duration > 0 ? b.duration : "?" })}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    selectScene(b.id);
                  }}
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
          </div>
        </div>
      ))}
    </>
  );
};
