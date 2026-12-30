import React, { useEffect, useRef, useState } from "react";
import { projectDuration, shownProject, useStore } from "../store";
import { Ruler } from "./Ruler";
import { ClipView } from "./ClipView";
import { DRAG_MIME, readDragPayload } from "../dnd";
import { useT, useTx } from "../i18n";
// ALDS Phase 3B.1A: the project in the store is the source; scenes are drawn from what they resolve to
import { sceneBlocks, sceneView } from "../alds/scenes";
import { SceneRows } from "../alds/SceneTimeline";
// ALDS Phase 3B.1C: a scene dropped from the library, a scene duplicated, the real length of the commercial
import { snapEdges, snapStart } from "@alds/scenes/lib/scene-edit.mjs";
import { commercialLength, sceneOverlaps } from "../alds/scene-library";
import { addSceneHere, duplicateSceneHere, SCENE_MIME, useSceneUi } from "../alds/scene-ui";

const HEADER_W = 140;

/** 播放头竖线：唯一订阅 playhead 的时间轨组件——播放中每帧只动它 */
const PlayheadLine: React.FC = () => {
  const playhead = useStore((s) => s.playhead);
  const ppf = useStore((s) => s.pxPerFrame);
  return (
    <div className="playhead" style={{ left: HEADER_W + playhead * ppf }}>
      <div className="playhead-cap" />
    </div>
  );
};

export const Timeline: React.FC = () => {
  const t = useT();
  const tx = useTx();
  // ALDS Phase 3B.1B: with a scene edit being tried (a block in mid-drag), the timeline shows that
  const project = useStore(shownProject);
  const ppf = useStore((s) => s.pxPerFrame);
  const selectedClipId = useStore((s) => s.selectedClipId);
  // ALDS Phase 3B.1B: the Delete button also takes out a selected scene (as the Delete key does)
  const selectedSceneId = useStore((s) => s.selectedSceneId);
  const removeScene = useStore((s) => s.removeScene);
  const setZoom = useStore((s) => s.setZoom);
  const select = useStore((s) => s.select);
  const addTrack = useStore((s) => s.addTrack);
  const removeTrack = useStore((s) => s.removeTrack);
  const toggleTrackHidden = useStore((s) => s.toggleTrackHidden);
  const moveTrack = useStore((s) => s.moveTrack);
  const splitClip = useStore((s) => s.splitClip);
  const duplicateClip = useStore((s) => s.duplicateClip);
  const removeClip = useStore((s) => s.removeClip);
  const addClip = useStore((s) => s.addClip);

  // ALDS: the length is that of the resolved project. Measured on the source, a project made of scenes is 0 frames long.
  const view = sceneView(project);
  const duration = projectDuration(view.project);
  const contentW = Math.ceil(duration * ppf) + 240;
  const laneRefs = useRef(new Map<string, HTMLDivElement>());
  const scrollerRef = useRef<HTMLDivElement>(null);

  // ALDS Phase 3B.1C: the commercial's own length (what is exported); `duration` above has room after it
  const content = commercialLength(project);
  const seconds = (frames: number) => (frames / project.fps).toFixed(2);
  const blocks = sceneBlocks(view);
  const overlapping = new Set(blocks.filter((b) => sceneOverlaps(view, b.id).length > 0).map((b) => b.id));
  // a scene dragged from the Scenes library: where it would start if it were let go here
  const draggedScene = useSceneUi((s) => s.dragging);
  const [sceneDrop, setSceneDrop] = useState<{ frame: number; snapped: boolean } | null>(null);
  useEffect(() => {
    if (!draggedScene) setSceneDrop(null);
  }, [draggedScene]);
  const dropFrame = (e: React.DragEvent<HTMLDivElement>) => {
    const s = useStore.getState();
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left - HEADER_W;
    const edges = snapEdges(s.project, sceneView(s.project).instances, "", s.playhead);
    const landed = snapStart(x / s.pxPerFrame, draggedScene?.duration ?? 1, e.altKey ? [] : edges, 6 / s.pxPerFrame);
    return { frame: landed.start, snapped: landed.snappedTo !== null };
  };
  // the block that was just added or duplicated is brought into view
  const reveal = useSceneUi((s) => s.reveal);
  useEffect(() => {
    const sc = scrollerRef.current;
    if (!reveal || !sc) return;
    const el = [...sc.querySelectorAll<HTMLElement>("[data-scene-instance]")].find((b) => b.dataset.sceneInstance === reveal.id);
    if (!el) return;
    const s = sc.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    if (b.left < s.left + HEADER_W + 8 || b.right > s.right - 8) sc.scrollLeft += b.left - (s.left + HEADER_W + 24);
    if (b.bottom > s.bottom) sc.scrollTop += b.bottom - s.bottom + 6;
    else if (b.top < s.top + 26) sc.scrollTop -= s.top + 26 - b.top;
  }, [reveal]);

  const trackIdAt = (clientY: number): string | null => {
    for (const [id, el] of laneRefs.current) {
      const r = el.getBoundingClientRect();
      if (clientY >= r.top && clientY <= r.bottom) return id;
    }
    return null;
  };

  const fit = () => {
    const w = scrollerRef.current?.clientWidth;
    if (w) setZoom((w - HEADER_W - 80) / duration);
  };

  // —— 轨道拖拽排序：按住轨道头上下拖，蓝线标出插入位，松手落位（一步撤销）——
  const rowRefs = useRef(new Map<string, HTMLDivElement>());
  /** 拖动中：被拖轨道 id + 目标插入位（原数组下标，0..tracks.length） */
  const [trackDrag, setTrackDrag] = useState<{ id: string; to: number } | null>(null);

  const onTrackHeadDown = (trackId: string) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button")) return; // 👁 / ✕ 照常点击
    e.preventDefault();
    const startY = e.clientY;
    const from = useStore.getState().project.tracks.findIndex((t) => t.id === trackId);
    if (from < 0) return;
    let to = from;
    let dragging = false;
    const onMove = (ev: PointerEvent) => {
      if (!dragging) {
        if (Math.abs(ev.clientY - startY) < 4) return; // 抖动阈值：点一下不算拖
        dragging = true;
        setTrackDrag({ id: trackId, to });
      }
      // 插入位 = 中线在指针上方的轨道数
      let idx = 0;
      for (const t of useStore.getState().project.tracks) {
        const el = rowRefs.current.get(t.id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (ev.clientY > r.top + r.height / 2) idx++;
      }
      // 指针贴近时间轨上下边时自动滚动，轨道多时能拖到看不见的位置
      const sc = scrollerRef.current;
      if (sc) {
        const r = sc.getBoundingClientRect();
        if (ev.clientY < r.top + 40) sc.scrollTop -= 10;
        else if (ev.clientY > r.bottom - 30) sc.scrollTop += 10;
      }
      if (idx !== to) {
        to = idx;
        setTrackDrag({ id: trackId, to: idx });
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      setTrackDrag(null);
      if (dragging) moveTrack(trackId, to); // 原位落下时 store 内部忽略
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
  };

  /** 插入线在 tl-content 内的 top；落回原位时不画 */
  const dropLineTop = (): number | null => {
    if (!trackDrag) return null;
    const tracks = project.tracks;
    const from = tracks.findIndex((t) => t.id === trackDrag.id);
    if (trackDrag.to === from || trackDrag.to === from + 1) return null;
    if (trackDrag.to < tracks.length) {
      const el = rowRefs.current.get(tracks[trackDrag.to].id);
      return el ? el.offsetTop : null;
    }
    const last = tracks.length ? rowRefs.current.get(tracks[tracks.length - 1].id) : null;
    return last ? last.offsetTop + last.offsetHeight : null;
  };
  const dropTop = dropLineTop();

  return (
    <div className={`timeline${trackDrag ? " track-dragging" : ""}`}>
      <div className="tl-toolbar">
        <button
          className="btn"
          disabled={!selectedClipId}
          title={t("tl.split.title")}
          onClick={() =>
            selectedClipId && splitClip(selectedClipId, useStore.getState().playhead)
          }
        >
          {t("tl.split")}
        </button>
        {/* ALDS Phase 3B.1C: Duplicate also acts on the selected scene; a clip is duplicated as before */}
        <button
          className="btn"
          disabled={!selectedClipId && !selectedSceneId}
          title={selectedSceneId && !selectedClipId ? t("alds.tl.dup.scene.title") : t("tl.dup.title")}
          data-tl-duplicate
          onClick={() => (selectedClipId ? duplicateClip(selectedClipId) : selectedSceneId && void duplicateSceneHere(selectedSceneId))}
        >
          {t("tl.dup")}
        </button>
        <button
          className="btn"
          disabled={!selectedClipId && !selectedSceneId}
          title={selectedSceneId && !selectedClipId ? t("alds.scene.edit.remove.title") : t("tl.del.title")}
          onClick={() => (selectedClipId ? removeClip(selectedClipId) : selectedSceneId && removeScene(selectedSceneId))}
        >
          {t("tl.del")}
        </button>
        <span className="tl-sep" />
        <button className="btn" onClick={addTrack} title={t("tl.addTrack.title")}>
          {t("tl.addTrack")}
        </button>
        {/* ALDS Phase 3B.1C: the length that is exported, apart from the length the editor shows */}
        <span className="tl-length" data-commercial-length={content.frames} title={t("alds.tl.length.title", { frames: content.frames, seconds: seconds(content.frames), preview: seconds(duration) })}>
          {content.frames > 0 ? t("alds.tl.length", { seconds: seconds(content.frames), frames: content.frames }) : t("alds.tl.length.empty")}
          <span className="dim"> · {t("alds.tl.length.preview", { seconds: seconds(duration) })}</span>
        </span>
        <span style={{ marginLeft: "auto" }} />
        <button className="btn" onClick={fit} title={t("tl.fit.title")}>
          {t("tl.fit")}
        </button>
        <span className="dim">{t("tl.zoom")}</span>
        <input
          type="range"
          min={0.3}
          max={8}
          step={0.1}
          value={ppf}
          onChange={(e) => setZoom(Number(e.target.value))}
          style={{ width: 120 }}
        />
      </div>

      <div className="tl-scroller" ref={scrollerRef}>
        <div
          className="tl-content"
          style={{ width: contentW + HEADER_W }}
          // ALDS Phase 3B.1C: a scene from the library can be dropped anywhere on the timeline; it starts where it is dropped
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes(SCENE_MIME)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
            const sc = scrollerRef.current;
            if (sc) {
              const r = sc.getBoundingClientRect();
              if (e.clientX > r.right - 44) sc.scrollLeft += 14;
              else if (e.clientX < r.left + HEADER_W + 44) sc.scrollLeft -= 14;
            }
            const next = dropFrame(e);
            setSceneDrop((was) => (was && was.frame === next.frame && was.snapped === next.snapped ? was : next));
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSceneDrop(null);
          }}
          onDrop={(e) => {
            const raw = e.dataTransfer.getData(SCENE_MIME);
            if (!raw) return;
            e.preventDefault();
            const at = dropFrame(e);
            setSceneDrop(null);
            useSceneUi.getState().setDragging(null);
            try {
              const { sceneId } = JSON.parse(raw) as { sceneId?: unknown };
              if (typeof sceneId === "string") void addSceneHere(sceneId, { frame: at.frame });
            } catch {
              /* not a scene from this library: nothing is added */
            }
          }}
        >
          <div className="tl-ruler-row">
            <div className="tl-corner" style={{ width: HEADER_W }} />
            <Ruler durationFrames={duration} contentW={contentW} />
            {/* ALDS Phase 3B.1C: where the commercial ends, named in the ruler (it stays in view when the tracks scroll) */}
            {content.frames > 0 && (
              <span className="tl-end-label" style={{ left: HEADER_W + content.frames * ppf }} data-content-end-label>
                {t("alds.tl.end", { seconds: seconds(content.frames) })}
              </span>
            )}
          </div>

          {project.tracks.map((track) => (
            <div
              className={`tl-row${trackDrag?.id === track.id ? " dragging" : ""}`}
              key={track.id}
              ref={(el) => {
                if (el) rowRefs.current.set(track.id, el);
                else rowRefs.current.delete(track.id);
              }}
            >
              <div
                className="tl-track-head"
                style={{ width: HEADER_W }}
                title={t("tl.reorder.title")}
                onPointerDown={onTrackHeadDown(track.id)}
              >
                <span className="track-grip" aria-hidden>
                  ⋮⋮
                </span>
                <span className="track-name" title={tx(track.name)}>
                  {tx(track.name)}
                </span>
                <span className="track-actions">
                  <button
                    className="mini"
                    title={track.hidden ? t("tl.showTrack") : t("tl.hideTrack")}
                    onClick={() => toggleTrackHidden(track.id)}
                  >
                    {track.hidden ? "🚫" : "👁"}
                  </button>
                  <button
                    className="mini"
                    title={t("tl.deleteTrack")}
                    onClick={() => {
                      if (
                        track.clips.length === 0 ||
                        window.confirm(t("tl.deleteTrack.confirm", { name: tx(track.name), n: track.clips.length }))
                      )
                        removeTrack(track.id);
                    }}
                  >
                    ✕
                  </button>
                </span>
              </div>
              <div
                className={`tl-lane${track.hidden ? " hidden-track" : ""}`}
                ref={(el) => {
                  if (el) laneRefs.current.set(track.id, el);
                  else laneRefs.current.delete(track.id);
                }}
                style={{ width: contentW }}
                onPointerDown={() => select(null)}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes(DRAG_MIME)) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "copy";
                  }
                }}
                onDrop={(e) => {
                  const payload = readDragPayload(e);
                  if (!payload) return;
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  const frame = Math.max(0, Math.round((e.clientX - rect.left) / ppf));
                  addClip(payload.cardId, track.id, frame, {
                    props: payload.props,
                    label: payload.label,
                    duration: payload.duration,
                  });
                }}
              >
                {track.clips.map((clip) => (
                  <ClipView key={clip.id} clip={clip} trackId={track.id} trackIdAt={trackIdAt} />
                ))}
              </div>
            </div>
          ))}

          {/* ALDS: scene instances, one locked block each, below the tracks that draw on top of them */}
          <SceneRows blocks={blocks} contentW={contentW} headerW={HEADER_W} showEmpty={content.frames === 0 || draggedScene !== null} overlapping={overlapping} scroller={scrollerRef} />

          {/* ALDS Phase 3B.1C: where the commercial ends; what is to the right of it is room in the editor, not film */}
          {content.frames > 0 && (
            <div className="tl-end" style={{ left: HEADER_W + content.frames * ppf }} data-content-end={content.frames} />
          )}
          {sceneDrop && draggedScene && (
            <div className={`scene-drop-ghost${sceneDrop.snapped ? " snapped" : ""}`} style={{ left: HEADER_W + sceneDrop.frame * ppf, width: Math.max(12, draggedScene.duration * ppf) }} data-scene-drop={sceneDrop.frame}>
              <span>{t("alds.scene.drop", { seconds: seconds(sceneDrop.frame), frame: sceneDrop.frame })}</span>
            </div>
          )}

          {dropTop !== null && <div className="track-drop-line" style={{ top: dropTop - 1 }} />}
          <PlayheadLine />
        </div>
      </div>
    </div>
  );
};
