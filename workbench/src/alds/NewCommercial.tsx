// ALDS Phase 3B.1C: starting a new, empty commercial.
//
// With nothing to lose in the current project (no clip, no scene, no brand settings) the button starts one at
// once. Otherwise it asks first, in a dialog that is there to protect the work: it says what the project
// holds, offers to save it as a file before anything is replaced, and Cancel (or Escape) leaves everything as
// it was. Starting is one undo step, so Undo also brings the previous project back. Nothing on disk is touched:
// uploaded artwork, sounds and earlier exports stay where they are.
//
// EmptyCommercial is what an empty project shows in place of a black frame: what to do first, and a way there.
import React, { useEffect, useRef, useState } from "react";
import { useT } from "../i18n";
import { hasWork, useStore } from "../store";
import type { ProjectData } from "../types";
import { startNewCommercial } from "./scene-library";
import { useSceneUi } from "./scene-ui";

/** Saves the project (the source: scenes as references) as a file, and returns the file's name. */
export const downloadProjectJson = (project: ProjectData): string => {
  const name = `${project.name || "workbench-project"}.json`;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], { type: "application/json" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
  return name;
};

/** The top bar's button. */
export const NewCommercialButton: React.FC = () => {
  const t = useT();
  return (
    <button
      className="btn"
      title={t("alds.new.title")}
      data-new-commercial
      onClick={() => {
        if (hasWork(useStore.getState().project)) useSceneUi.getState().setNewOpen(true);
        else startNewCommercial();
      }}
    >
      {t("alds.new")}
    </button>
  );
};

/** The question, shown while there is work the new commercial would replace. Mounted once, in App. */
export const NewCommercialDialog: React.FC = () => {
  const t = useT();
  const open = useSceneUi((s) => s.newOpen);
  const setOpen = useSceneUi((s) => s.setNewOpen);
  const project = useStore((s) => s.project);
  const ref = useRef<HTMLDialogElement>(null);
  const [saved, setSaved] = useState<string | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      setSaved(null);
      el.showModal();
    } else if (!open && el.open) el.close();
  }, [open]);
  const clips = project.tracks.reduce((n, track) => n + track.clips.length, 0);
  const scenes = project.scenes?.length ?? 0;
  return (
    // Escape and a click on Cancel both end here: the dialog closes and nothing else happens
    <dialog ref={ref} className="alds-dialog" data-new-commercial-dialog aria-labelledby="alds-new-heading" onClose={() => setOpen(false)}>
      <h2 id="alds-new-heading">{t("alds.new.heading")}</h2>
      <p>{t("alds.new.body", { name: project.name })}</p>
      <p data-new-commercial-holds>
        {t("alds.new.holds", { scenes, clips })}
        {project.brand && Object.keys(project.brand).length > 0 ? ` ${t("alds.new.brand")}` : ""}
      </p>
      <p className="dim">
        {t("alds.new.keep")} {t("alds.new.files")}
      </p>
      <div className="alds-dialog-save">
        <button className="btn" data-new-commercial-export onClick={() => setSaved(downloadProjectJson(useStore.getState().project))}>
          {t("alds.new.export")}
        </button>
        {saved && (
          <span className="dim" role="status" data-new-commercial-exported>
            {t("alds.new.exported", { file: saved })}
          </span>
        )}
      </div>
      <div className="alds-dialog-actions">
        <button className="btn" data-new-commercial-cancel autoFocus onClick={() => setOpen(false)}>
          {t("alds.new.cancel")}
        </button>
        <button
          className="btn primary"
          data-new-commercial-confirm
          onClick={() => {
            startNewCommercial();
            setOpen(false);
          }}
        >
          {t("alds.new.confirm")}
        </button>
      </div>
    </dialog>
  );
};

/** Over the preview of a project with nothing in it. */
export const EmptyCommercial: React.FC = () => {
  const t = useT();
  return (
    <div className="alds-empty" data-empty-commercial>
      <h2>{t("alds.empty.heading")}</h2>
      <p>{t("alds.empty.body")}</p>
      <button className="btn primary" data-empty-browse onClick={() => useSceneUi.getState().askLibrary()}>
        {t("alds.empty.browse")}
      </button>
      <p className="dim">{t("alds.empty.other")}</p>
    </div>
  );
};
