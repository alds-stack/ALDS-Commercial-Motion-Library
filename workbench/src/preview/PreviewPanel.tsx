import React, { useEffect, useMemo, useState } from "react";
import { Player } from "@remotion/player";
import { MainComposition } from "./Composition";
import { playerRef, seekTo, togglePlay } from "../playerRef";
import { projectDuration, shownProject, useStore } from "../store";
import { sceneView } from "../alds/scenes";
import { SceneActionNotice, SceneStageNotice, SceneWarnings } from "../alds/SceneNotices";
// ALDS Phase 3B.1C: a scene watched before it is added; what an empty commercial shows; the real length of the film
import { ScenePreview } from "../alds/ScenePreview";
import { EmptyCommercial } from "../alds/NewCommercial";
import { commercialLength } from "../alds/scene-library";
import type { PreviewItem } from "../store";
import { fmtFrames } from "../time";
import { CARDS } from "../cards/registry";
import { cardFps, cardSize } from "../cards/types";
import { cardName, t, useLocale, useT } from "../i18n";
// ALDS: brand-aware previews + on-canvas editing / safe-zone overlay
import { cardProps } from "../alds/bridge";
import { CanvasEditor } from "../alds/CanvasEditor";

/** 素材库点击预览：占据画面区，循环播放；主工程 Player 保持挂载（display:none） */
const ItemPreview: React.FC<{ item: Exclude<NonNullable<PreviewItem>, { kind: "scene" }>; onClose: () => void }> = ({
  item,
  onClose,
}) => {
  const themeId = useStore(s => s.project.themeId);
  const themeColors = useStore(s => s.project.themeColors);
  const brand = useStore(s => s.project.brand);
  const t = useT();
  let body: React.ReactNode = null;
  let title = "";
  if (item.kind === "card") {
    const card = CARDS[item.cardId];
    title = card ? cardName(card) : item.cardId;
    if (card && card.kind !== "audio") {
      const { width, height } = cardSize(card);
      body = (
        <Player
          component={card.component}
          inputProps={cardProps(card, { themeId, themeColors, brand })}
          durationInFrames={Math.max(2, card.durationInFrames)}
          compositionWidth={width}
          compositionHeight={height}
          fps={cardFps(card)}
          autoPlay
          loop
          controls={false}
          clickToPlay
          numberOfSharedAudioTags={32}
          style={{ width: "100%", height: "100%" }}
          acknowledgeRemotionLicense
        />
      );
    } else {
      body = <div className="preview-audio">{t("prev.audioCard")}</div>;
    }
  } else {
    title = item.label;
    if (item.kind === "video")
      body = <video className="preview-media" src={`/${item.file}`} controls autoPlay loop />;
    else if (item.kind === "image")
      body = <img className="preview-media" src={`/${item.file}`} />;
    else
      body = (
        <div className="preview-audio">
          🔊 {item.label}
          <audio src={`/${item.file}`} controls autoPlay />
        </div>
      );
  }
  return (
    <>
      <div className="preview-stage">{body}</div>
      <div className="transport">
        <span className="preview-tag">{t("prev.tag")}</span>
        <b>{title}</b>
        <span className="dim">{t("prev.dragHint")}</span>
        <button className="btn" style={{ marginLeft: "auto" }} onClick={onClose}>
          {t("prev.back")}
        </button>
      </div>
    </>
  );
};

/** 走带控制：唯一订阅 playhead 的预览端组件——播放中每帧只重渲染它，
 *  不能让 frameupdate 波及包含 <Player> 的父组件。 */
const Transport: React.FC<{
  duration: number;
  /** ALDS: the frames of content; `duration` has room after them */
  content: number;
  fps: number;
  loop: boolean;
  setLoop: (b: boolean) => void;
  sizeLabel: string;
  canvasEdit: boolean;
  setCanvasEdit: (b: boolean) => void;
  safeZones: boolean;
  setSafeZones: (b: boolean) => void;
}> = ({ duration, content, fps, loop, setLoop, sizeLabel, canvasEdit, setCanvasEdit, safeZones, setSafeZones }) => {
  const playhead = useStore((s) => s.playhead);
  const playing = useStore((s) => s.playing);
  const setPlayhead = useStore((s) => s.setPlayhead);
  const setPlaying = useStore((s) => s.setPlaying);

  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    const onFrame = (e: { detail: { frame: number } }) => setPlayhead(e.detail.frame);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    p.addEventListener("frameupdate", onFrame);
    p.addEventListener("play", onPlay);
    p.addEventListener("pause", onPause);
    return () => {
      p.removeEventListener("frameupdate", onFrame);
      p.removeEventListener("play", onPlay);
      p.removeEventListener("pause", onPause);
    };
  }, [setPlayhead, setPlaying]);

  return (
    <div className="transport">
      <button className="btn" title={t("prev.toStart")} onClick={() => seekTo(0)}>
        ⏮
      </button>
      <button className="btn btn-play" title={t("prev.playPause")} onClick={togglePlay}>
        {playing ? "⏸" : "▶"}
      </button>
      <span className="timecode">
        {/* ALDS Phase 3B.1C: the time after the slash is the commercial's own length, not the padded preview */}
        {fmtFrames(playhead, fps)}{" "}
        <span className="dim" data-transport-length={content} data-player-length={duration} title={t("alds.tl.length.title", { frames: content, seconds: (content / fps).toFixed(2), preview: (duration / fps).toFixed(2) })}>
          / {fmtFrames(content > 0 ? content : duration, fps)}
        </span>
      </span>
      <label className="loop-toggle">
        <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
        {t("prev.loop")}
      </label>
      <label className="loop-toggle" title={t("alds.canvasEdit.title")}>
        <input type="checkbox" checked={canvasEdit} onChange={(e) => setCanvasEdit(e.target.checked)} />
        {t("alds.canvasEdit")}
      </label>
      <label className="loop-toggle" title={t("alds.safe.toggleTitle")}>
        <input type="checkbox" checked={safeZones} onChange={(e) => setSafeZones(e.target.checked)} />
        {t("alds.safe.toggle")}
      </label>
      <span className="dim" style={{ marginLeft: "auto" }}>
        {sizeLabel}
      </span>
    </div>
  );
};

export const PreviewPanel: React.FC = () => {
  useLocale((s) => s.locale); // 语言切换时连带走带条一起重渲染
  // ALDS Phase 3B.1B: what is on screen: a scene edit that is being tried, else the project (store.ts, shownProject)
  const project = useStore(shownProject);
  const previewItem = useStore((s) => s.previewItem);
  const setPreview = useStore((s) => s.setPreview);
  const [loop, setLoop] = useState(true);
  const [canvasEdit, setCanvasEdit] = useState(true);
  const [safeZones, setSafeZones] = useState(() => project.height > project.width);

  // ALDS Phase 3B.1A: what is drawn and timed is the resolved project: the same object for as long as the
  // source project is the same object. An ordinary project is its own resolved project.
  const view = sceneView(project);
  const duration = projectDuration(view.project);
  const inputProps = useMemo(() => ({ project: view.project }), [view]);
  // ALDS Phase 3B.1C: the length of the content (what is exported), which is not the length the player runs for
  const content = commercialLength(project);

  return (
    <div className="preview-panel">
      {previewItem?.kind === "scene" ? (
        <ScenePreview key={previewItem.sceneId} sceneId={previewItem.sceneId} onClose={() => setPreview(null)} />
      ) : (
        previewItem && <ItemPreview item={previewItem} onClose={() => setPreview(null)} />
      )}
      <div className="preview-stage" style={previewItem ? { display: "none" } : undefined}>
        <Player
          ref={playerRef}
          component={MainComposition}
          inputProps={inputProps}
          durationInFrames={duration}
          compositionWidth={project.width}
          compositionHeight={project.height}
          fps={project.fps}
          loop={loop}
          controls={false}
          clickToPlay
          numberOfSharedAudioTags={32}
          style={{ width: "100%", height: "100%" }}
          acknowledgeRemotionLicense
        />
        {!previewItem && <CanvasEditor enabled={canvasEdit} safeZones={safeZones} />}
        {!previewItem && <SceneStageNotice view={view} />}
        {!previewItem && content.frames === 0 && <EmptyCommercial />}
      </div>
      <SceneActionNotice />
      {!previewItem && <SceneWarnings view={view} />}
      {!previewItem && (
        <Transport
          canvasEdit={canvasEdit}
          setCanvasEdit={setCanvasEdit}
          safeZones={safeZones}
          setSafeZones={setSafeZones}
          duration={duration}
          content={content.frames}
          fps={project.fps}
          loop={loop}
          setLoop={setLoop}
          sizeLabel={`${project.width}×${project.height} · ${project.fps}fps`}
        />
      )}
    </div>
  );
};
