// ALDS Phase 3B.1C: watching a scene before it is added.
//
// The scene is shown on its own, at its own settings, in the place of the project's preview. It is drawn from
// a project that exists only here: one instance of the scene and nothing else, resolved by the same engine as
// everything else. The editor's project, its undo history and its playhead are not involved, so closing the
// preview shows the project exactly as it was (the project's own player stays mounted, hidden and paused).
//
// It opens on the scene's still frame and does not start by itself: no sound plays until Play is pressed.
// Only one scene is ever previewed, so at most one of these is running.
import React, { useEffect, useMemo } from "react";
import { Player } from "@remotion/player";
import { useT } from "../i18n";
import { playerRef } from "../playerRef";
import { MainComposition } from "../preview/Composition";
import { useStore } from "../store";
import type { ProjectData } from "../types";
import { listSceneErrors, sceneDefinition, sceneView } from "./scenes";
import { commercialLength, sceneEntry, sceneFits } from "./scene-library";
import { addSceneHere, useSceneUi } from "./scene-ui";

export const ScenePreview: React.FC<{ sceneId: string; onClose: () => void }> = ({ sceneId, onClose }) => {
  const t = useT();
  const project = useStore((s) => s.project);
  const playhead = useStore((s) => s.playhead);
  const busy = useSceneUi((s) => s.busy);
  const def = sceneDefinition(sceneId) as { version?: number; posterFrame?: number } | undefined;
  const entry = useMemo(() => sceneEntry(def), [def]);
  const alone = useMemo<ProjectData>(
    () => ({ name: entry.name, fps: entry.fps || 30, width: entry.width || 1080, height: entry.height || 1920, background: "#0B0B0C", tracks: [], scenes: [{ id: "preview", scene: sceneId, sceneVersion: def?.version, start: 0 }] }),
    [def, entry, sceneId],
  );
  const view = sceneView(alone);
  const inputProps = useMemo(() => ({ project: view.project }), [view]);
  // the project's own player is hidden while this is open: it must not go on playing (and sounding) behind it
  useEffect(() => playerRef.current?.pause(), []);
  const fit = sceneFits(project, sceneId);
  const secs = (frames: number) => (frames / (project.fps || 30)).toFixed(2);
  const end = commercialLength(project).frames;
  return (
    <>
      <div className="preview-stage" data-scene-previewing={sceneId}>
        {view.ok && entry.problems.length === 0 ? (
          <Player
            component={MainComposition}
            inputProps={inputProps}
            durationInFrames={Math.max(2, entry.durationInFrames)}
            compositionWidth={alone.width}
            compositionHeight={alone.height}
            fps={alone.fps}
            initialFrame={Math.min(Math.max(0, def?.posterFrame ?? 0), Math.max(0, entry.durationInFrames - 1))}
            loop
            controls
            clickToPlay
            numberOfSharedAudioTags={32}
            style={{ width: "100%", height: "100%" }}
            acknowledgeRemotionLicense
          />
        ) : (
          <div className="alds-scene-stop" role="alert">
            <b>{t("alds.library.broken")}</b>
            <pre>{entry.problems.length ? entry.problems.join("\n") : listSceneErrors(view.errors)}</pre>
          </div>
        )}
      </div>
      <div className="transport scene-preview-bar">
        <span className="preview-tag">{t("alds.library.preview.tag")}</span>
        <b>{entry.name}</b>
        <span className="dim scene-preview-note">{fit.ok ? t("alds.library.preview.note") : fit.reasons.join(" ")}</span>
        <span className="scene-preview-actions">
          <button className="btn primary" disabled={!fit.ok || busy} title={t("alds.library.add.end.title", { seconds: secs(end) })} data-scene-preview-add="end" onClick={() => void addSceneHere(sceneId, "end")}>
            {t("alds.library.add.end")}
          </button>
          <button className="btn" disabled={!fit.ok || busy} title={t("alds.library.add.playhead.title", { seconds: secs(playhead) })} data-scene-preview-add="playhead" onClick={() => void addSceneHere(sceneId, "playhead")}>
            {t("alds.library.add.playhead")}
          </button>
          <button className="btn" data-scene-preview-close onClick={onClose}>
            {t("alds.library.preview.back")}
          </button>
        </span>
      </div>
    </>
  );
};
