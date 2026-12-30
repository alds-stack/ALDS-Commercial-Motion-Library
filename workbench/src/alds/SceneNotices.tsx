// ALDS Phase 3B.1A: what the editor says about scenes without being asked.
//
//   SceneStageNotice  over the preview: a project whose scenes cannot be resolved (nothing of it is drawn),
//                     or a picture whose sound is still to be made ("Picture only").
//   SceneWarnings     under the preview: one line per scene whose sound needs attention, with a way to the detail.
//   StartupNotice     under the top bar: the project saved in this browser could not be opened. Its text is
//                     offered as a download; while it is the only copy, nothing is saved over it (store.ts).
import React from "react";
import { useT } from "../i18n";
import { resumeSaving, useStore, type StartupFailure } from "../store";
import { listSceneErrors, type SceneView } from "./scenes";
import { useSceneUi } from "./scene-ui";

export const SceneStageNotice: React.FC<{ view: SceneView }> = ({ view }) => {
  const t = useT();
  if (!view.hasScenes) return null;
  if (!view.ok)
    return (
      <div className="alds-scene-stop" role="alert" data-scene-unresolved>
        <b>{t("alds.scene.unresolved")}</b>
        <pre>{listSceneErrors(view.errors)}</pre>
        {t("alds.scene.unresolved.fix")}
      </div>
    );
  if (view.pendingSound.length)
    return (
      <div className="alds-scene-tag" data-scene-picture-only>
        {t("alds.scene.pictureOnly", { list: view.pendingSound.map((id) => `"${id}"`).join(", ") })}
      </div>
    );
  return null;
};

export const SceneWarnings: React.FC<{ view: SceneView }> = ({ view }) => {
  const t = useT();
  const selectScene = useStore((s) => s.selectScene);
  const lines = view.sound.filter((s) => s.headline !== "none");
  if (!lines.length) return null;
  // Phase 3B.1C: a scene a person named is called by that name; one without a name keeps its id, which is unique
  const nameOf = (id: string) => view.instances.find((i) => i.id === id)?.name ?? id;
  return (
    <div className="alds-scene-warnings" role="status">
      {lines.map((s) => (
        <div key={s.instance} className="alds-scene-warning" data-scene-warning={s.headline}>
          <span>⚠ {t(`alds.scene.warn.${s.headline}` as "alds.scene.warn.mix", { id: `"${nameOf(s.instance)}"`, n: s.timing.approximate.length })}</span>
          <button className="mini" onClick={() => selectScene(s.instance)}>
            {t("alds.scene.warn.details")}
          </button>
        </div>
      ))}
    </div>
  );
};

const download = (text: string, name: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
};

export const StartupNotice: React.FC<{ failure: StartupFailure; onClose: () => void }> = ({ failure, onClose }) => {
  const t = useT();
  const why =
    failure.problem === "scenes"
      ? t("alds.start.unopened.scenes")
      : failure.problem === "not-a-project"
        ? t("alds.start.unopened.not-a-project")
        : t(`alds.start.unopened.${failure.problem}` as "alds.start.unopened.no-frame", { detail: failure.detail });
  return (
    <div className="alds-start-notice" role="alert" data-start-notice={failure.problem}>
      <b>{t("alds.start.unopened")}</b> {why}
      {failure.problem === "scenes" && <pre>{failure.detail}</pre>}
      <p>{failure.copyKept ? t("alds.start.unopened.kept") : t("alds.start.unopened.notKept")}</p>
      <div className="alds-start-actions">
        <button
          className="btn primary"
          onClick={() => {
            download(failure.raw, "saved-project-not-opened.json");
            resumeSaving(); // the person has the text: saving the current project can no longer lose it
            if (!failure.copyKept) onClose();
          }}
        >
          {t("alds.start.unopened.download")}
        </button>
        {failure.copyKept ? (
          <button className="btn" onClick={onClose}>
            {t("alds.start.unopened.dismiss")}
          </button>
        ) : (
          <button
            className="btn"
            onClick={() => {
              if (!window.confirm(t("alds.start.unopened.discardConfirm"))) return;
              resumeSaving();
              onClose();
            }}
          >
            {t("alds.start.unopened.discard")}
          </button>
        )}
      </div>
    </div>
  );
};

/**
 * What the export server said about the sound of the scenes in a finished export ("Picture only: …", "6 of its
 * 7 sound effects use approximate timing…"). Shown under the top bar, like an export error: between the bar's
 * buttons it was squeezed to nothing, and this is the one line that speaks about the exported file itself.
 */
export function SceneExportNote({ text }: { text: string }) {
  const t = useT();
  const [open, setOpen] = React.useState(true);
  if (!open) return null;
  return (
    <div className="alds-export-scenes" role="status" data-export-scenes>
      <span>{text}</span>
      <button className="mini" onClick={() => setOpen(false)} title={t("alds.start.unopened.dismiss")} aria-label={t("alds.start.unopened.dismiss")}>
        ×
      </button>
    </div>
  );
}

/**
 * Phase 3B.1C: under the preview, what the last "add" or "duplicate" did: where the scene went, which scene it
 * shares frames with and which of the two is hidden there, or why nothing was added. It goes away when it is
 * dismissed and when the project is no longer the one it was said about (an edit, Undo).
 */
export const SceneActionNotice: React.FC = () => {
  const t = useT();
  const notice = useSceneUi((s) => s.notice);
  const say = useSceneUi((s) => s.say);
  const project = useStore((s) => s.project);
  if (!notice || !notice.lines.length || (notice.tone !== "bad" && notice.project !== project)) return null;
  return (
    <div className={`alds-scene-action ${notice.tone}`} role={notice.tone === "bad" ? "alert" : "status"} data-scene-action={notice.tone}>
      <div>
        {notice.lines.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
      <button className="mini" onClick={() => say(null)}>
        {t("alds.library.notice.close")}
      </button>
    </div>
  );
};
