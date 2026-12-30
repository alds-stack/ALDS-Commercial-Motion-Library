// ALDS Phase 3B.1C: the Scenes library (a sub-tab of the ALDS library, next to Presets and Commercials).
//
// A scene is a whole shot: several presets, their timing and their sound, used as one block. That is why it
// has a tab of its own and is not mixed into the presets (single motions), the commercials (whole projects) or
// the references (links). Every row is built from a scene file (scene-library.ts, sceneEntries): a scene file
// that is put into alds/scenes/ gets its row with no code written for it.
//
// The picture of a row is a still rendered from the scene (alds/scripts/render-scene-stills.mjs), not a running
// preview: a list of scenes must not start one WebGL scene per row. A scene plays only in the preview, one at a time.
import React, { useMemo, useState } from "react";
import { useT } from "../i18n";
import { useStore } from "../store";
import { commercialLength, sceneEntries, sceneFits, type SceneEntry } from "./scene-library";
import { addSceneHere, SCENE_MIME, useSceneUi } from "./scene-ui";

const Still: React.FC<{ entry: SceneEntry; label: string }> = ({ entry, label }) => {
  const [missing, setMissing] = useState(false);
  if (missing || !entry.id) return <span className="scene-still none">{label}</span>;
  return <img className="scene-still" src={`/${entry.thumbnail}`} alt="" loading="lazy" draggable={false} onError={() => setMissing(true)} />;
};

const Entry: React.FC<{ entry: SceneEntry }> = ({ entry }) => {
  const t = useT();
  const project = useStore((s) => s.project);
  const playhead = useStore((s) => s.playhead);
  const previewItem = useStore((s) => s.previewItem);
  const setPreview = useStore((s) => s.setPreview);
  const busy = useSceneUi((s) => s.busy);
  const broken = entry.problems.length > 0;
  const fit = broken ? { ok: false, reasons: [] } : sceneFits(project, entry.id);
  const usable = !broken && fit.ok;
  const end = commercialLength(project).frames;
  const secs = (frames: number) => (frames / (project.fps || 30)).toFixed(2);
  const watching = previewItem?.kind === "scene" && previewItem.sceneId === entry.id;
  const sound = entry.sounds === 0 ? t("alds.library.sound.none") : t(entry.retimable ? "alds.library.sound.retimable" : "alds.library.sound.fixed", { n: entry.sounds });
  return (
    <article
      className={`scene-entry${usable ? "" : " unusable"}${watching ? " watching" : ""}`}
      data-scene-entry={entry.id}
      data-scene-entry-usable={usable ? "yes" : "no"}
      draggable={usable}
      onDragStart={(e) => {
        e.dataTransfer.setData(SCENE_MIME, JSON.stringify({ sceneId: entry.id }));
        e.dataTransfer.effectAllowed = "copy";
        useSceneUi.getState().setDragging({ sceneId: entry.id, duration: entry.durationInFrames });
      }}
      onDragEnd={() => useSceneUi.getState().setDragging(null)}
    >
      {/* the picture and what the scene is; then what to do with it; then the rest of what its file says */}
      <div className="scene-entry-top">
        <button className="scene-still-button" disabled={broken} title={t("alds.library.preview.title")} aria-label={`${t("alds.library.preview")}: ${entry.name}`} data-scene-preview={entry.id} onClick={() => setPreview({ kind: "scene", sceneId: entry.id })}>
          <Still entry={entry} label={t("alds.library.noStill")} />
        </button>
        <div className="scene-entry-body">
          <h3 className="scene-entry-name">{entry.name}</h3>
          {!broken && (
            <p className="scene-entry-length" data-scene-fact="length">
              {t("alds.library.facts", { seconds: entry.seconds.toFixed(1), frames: entry.durationInFrames, width: entry.width, height: entry.height, fps: entry.fps })}
            </p>
          )}
          {entry.summary && (
            <p className="scene-entry-summary" title={entry.summary}>
              {entry.summary}
            </p>
          )}
        </div>
      </div>
      {broken && (
        <div className="scene-note bad" role="alert" data-scene-entry-problem="broken">
          {t("alds.library.broken")}
          <ul>
            {entry.problems.slice(0, 4).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {!broken && !fit.ok && (
        <div className="scene-note warn" role="status" data-scene-entry-problem="unfit">
          <b>{t("alds.library.unfit")}</b> {fit.reasons.join(" ")}
          <button className="mini scene-picture-only" data-scene-new-compatible onClick={() => useSceneUi.getState().setNewOpen(true)}>
            {t("alds.library.unfit.new")}
          </button>
        </div>
      )}
      <div className="scene-entry-actions">
        <button className="btn primary" disabled={!usable || busy} title={t("alds.library.add.end.title", { seconds: secs(end) })} data-scene-add="end" onClick={() => void addSceneHere(entry.id, "end")}>
          {t("alds.library.add.end")}
        </button>
        <button className="btn" disabled={!usable || busy} title={t("alds.library.add.playhead.title", { seconds: secs(playhead) })} data-scene-add="playhead" onClick={() => void addSceneHere(entry.id, "playhead")}>
          {t("alds.library.add.playhead")}
        </button>
      </div>
      {!broken && (
        <ul className="scene-entry-facts">
          {entry.groups.length > 0 && <li data-scene-fact="change">{t("alds.library.change", { groups: entry.groups.join(", ") })}</li>}
          <li data-scene-fact="sound">{sound}</li>
          {entry.fillsFrame && <li data-scene-fact="fills">{t("alds.library.fills")}</li>}
        </ul>
      )}
    </article>
  );
};

/** More scenes than fit on a screen without looking: only then is a search field worth its row. */
const SEARCH_FROM = 7;

export const ScenesPanel: React.FC = () => {
  const t = useT();
  const entries = useMemo(sceneEntries, []);
  const [q, setQ] = useState("");
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = words.length ? entries.filter((e) => words.every((w) => `${e.name} ${e.summary} ${e.groups.join(" ")} ${e.id}`.toLowerCase().includes(w))) : entries;
  return (
    <div className="scene-library" data-scene-library>
      <p className="dim alds-note">{t("alds.library.note")}</p>
      {entries.length >= SEARCH_FROM && <input className="alds-search" type="search" placeholder={t("alds.library.search")} aria-label={t("alds.library.search")} value={q} onChange={(e) => setQ(e.target.value)} />}
      {shown.map((entry) => (
        <Entry key={entry.id || entry.name} entry={entry} />
      ))}
      {!entries.length && <p className="dim alds-note">{t("alds.library.empty")}</p>}
      {entries.length > 0 && !shown.length && <p className="dim alds-note">{t("alds.library.none")}</p>}
    </div>
  );
};
