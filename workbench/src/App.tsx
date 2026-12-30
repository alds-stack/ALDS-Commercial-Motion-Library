import React, { useEffect, useRef, useState } from "react";
import { LibraryPanel } from "./panels/LibraryPanel";
import { Inspector } from "./panels/Inspector";
import { PreviewPanel } from "./preview/PreviewPanel";
import { Timeline } from "./timeline/Timeline";
import { resetProject, resolveAldsLink, takeStartupFailure, takeStartupRepairs, useStore, type StartupFailure } from "./store";
import { aldsExportError } from "./alds/bridge";
// ALDS: Import checks a project file before it replaces the current project
import { listRepairedIds } from "./alds/project-file";
import { openProjectText } from "./alds/open-project";
// ALDS Phase 3B.1A: reusable scenes. The store holds the source project; lengths come from what it resolves to.
import { listSceneErrors, sceneView } from "./alds/scenes";
import { SceneExportNote, StartupNotice } from "./alds/SceneNotices";
// ALDS Phase 3B.1B: which keys act on the selected scene, and where they must not
import { duplicateKeyAction, holdsText, sceneKeyAction } from "./alds/scene-keys";
// ALDS Phase 3B.1C: a new, empty commercial; a scene duplicated with Ctrl/Command+D
import { downloadProjectJson, NewCommercialButton, NewCommercialDialog } from "./alds/NewCommercial";
import { duplicateSceneHere } from "./alds/scene-ui";
import { seekTo, togglePlay } from "./playerRef";
import { projectEndFrame } from "./types";
import { applyLocaleToDocument, LOCALES, useLocale, useT, type Locale } from "./i18n";

const isEditable = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable);

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 面板尺寸：可拖拽调整，落 localStorage */
const usePanelSize = (key: string, def: number) => {
  const [v, setV] = useState<number>(() => {
    const s = localStorage.getItem(key);
    return s ? Number(s) : def;
  });
  useEffect(() => {
    localStorage.setItem(key, String(v));
  }, [key, v]);
  return [v, setV] as const;
};

/** 拖拽分隔条：pointerdown 后跟踪位移，交给回调换算尺寸 */
const startSplit = (
  e: React.PointerEvent,
  onMove: (dx: number, dy: number) => void,
) => {
  e.preventDefault();
  const sx = e.clientX;
  const sy = e.clientY;
  const mm = (ev: PointerEvent) => onMove(ev.clientX - sx, ev.clientY - sy);
  const up = () => window.removeEventListener("pointermove", mm);
  window.addEventListener("pointermove", mm);
  window.addEventListener("pointerup", up, { once: true });
};

/** 导出成片：提交当前工程给 dev server 的 Remotion 渲染任务，轮询进度 */
// ALDS: export formats. MP4 is the original path; the alpha formats render with no stage colour
// (hide background tracks first) and the server reports an ffmpeg inspection of the alpha channel.
const EXPORT_FORMATS = ["mp4", "still", "png-seq", "prores"] as const;
type ExportFormat = (typeof EXPORT_FORMATS)[number];

const ExportButton: React.FC = () => {
  const t = useT();
  const [format, setFormat] = useState<ExportFormat>("mp4");
  const [draft, setDraft] = useState(false);
  const [job, setJob] = useState<{
    id: string;
    status: "running" | "done" | "error";
    progress: number;
    lastLine?: string;
    output?: string;
    alpha?: string;
    audio?: string; // ALDS: result of the MP4 audio-start correction
    scenes?: string; // ALDS Phase 3B.1A: what the server says about the sound of the project's scenes
    format?: string;
  } | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const poll = (id: string) => {
    timer.current = window.setInterval(async () => {
      const r = await fetch(`/api/export/${id}`);
      if (!r.ok) return;
      const j = await r.json();
      setJob({ id, ...j });
      if (j.status !== "running") window.clearInterval(timer.current);
    }, 1000);
  };

  const start = async () => {
    const { project, playhead } = useStore.getState();
    // ALDS Phase 3B.1A: the source project is sent (the server resolves its scenes itself); only the frame of a
    // still is worked out here, on the resolved length. A project whose scenes cannot be resolved is not sent.
    const view = sceneView(project);
    if (!view.ok) {
      window.alert(t("alds.scene.unresolved.export", { detail: listSceneErrors(view.errors) }));
      return;
    }
    const frame = Math.max(0, Math.min(playhead, projectEndFrame(view.project) - 1));
    const r = await fetch("/api/export", { method: "POST", body: JSON.stringify({ project, format, frame, scale: draft ? 0.5 : 1 }) });
    const j = await r.json();
    if (!r.ok) {
      window.alert(j.error ?? t("export.startFailed"));
      return;
    }
    setJob({ id: j.id, status: "running", progress: 0 });
    poll(j.id);
  };

  useEffect(() => () => window.clearInterval(timer.current), []);

  const options = (
    <>
      <select className="btn" value={format} onChange={(e) => setFormat(e.target.value as ExportFormat)} title={t("alds.export.formatTitle")} aria-label={t("alds.export.formatTitle")} disabled={job?.status === "running"}>
        {EXPORT_FORMATS.map((f) => (
          <option key={f} value={f}>{t(`alds.export.${f}` as "alds.export.mp4")}</option>
        ))}
      </select>
      <label className="loop-toggle" title={t("alds.export.draftTitle")}>
        <input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} disabled={job?.status === "running"} />
        {t("alds.export.draft")}
      </label>
    </>
  );
  if (job?.status === "running")
    return (
      <>
        {options}
        <button className="btn primary" disabled>
          {t("export.running", { pct: Math.round(job.progress * 100) })}
        </button>
      </>
    );
  if (job?.status === "done")
    return (
      <>
        {options}
        {job.format === "png-seq" ? (
          <span className="alds-export-note" title={job.output}>{t("alds.export.folder", { path: `workbench/${job.output}` })}</span>
        ) : (
          <a className="btn" href={`/api/export/${job.id}/file`} title={`workbench/${job.output}`}>
            {t("alds.export.download")}
          </a>
        )}
        {job.alpha && <span className="alds-export-note" title={job.alpha}>{job.alpha}</span>}
        {job.audio && <span className="alds-export-note" title={job.audio}>{job.audio}</span>}
        {job.scenes && <SceneExportNote key={job.id} text={job.scenes} />}
        <button
          className="btn"
          title={t("export.revealTitle")}
          onClick={() => fetch(`/api/export/${job.id}/reveal`, { method: "POST" })}
        >
          {t("export.done")}
        </button>
        <button className="btn primary" onClick={start}>
          {t("export.again")}
        </button>
      </>
    );
  if (job?.status === "error") {
    // ALDS: a missing image or mask stops the export; say which field instead of only in the tooltip
    const aldsError = aldsExportError(job.lastLine);
    return (
      <>
        {options}
        <button className="btn danger" title={job.lastLine} onClick={start}>
          {t("export.failedRetry")}
        </button>
        {aldsError && <div className="alds-export-error" role="alert">{aldsError}</div>}
      </>
    );
  }
  return (
    <>
      {options}
      <button
        className="btn primary"
        title={t("export.title")}
        onClick={start}
      >
        {t("export.film")}
      </button>
    </>
  );
};

// ALDS: frame presets. 1080×1920 is the commercial default; ALDS presets re-lay themselves out,
// fixed-size cards (the 1920×1080 shot library) get a Fit option in the inspector.
const FORMATS = [
  { id: "9:16", w: 1080, h: 1920 },
  { id: "16:9", w: 1920, h: 1080 },
  { id: "1:1", w: 1080, h: 1080 },
  { id: "4:5", w: 1080, h: 1350 },
];
const FormatSelect: React.FC = () => {
  const t = useT();
  const width = useStore((s) => s.project.width);
  const height = useStore((s) => s.project.height);
  const setFormat = useStore((s) => s.setFormat);
  // ALDS Phase 3B.1A: a scene is used at the frame it was made for
  const locked = useStore((s) => !!s.project.scenes?.length);
  const current = FORMATS.find((f) => f.w === width && f.h === height)?.id ?? "custom";
  return (
    <select
      className="btn"
      value={current}
      disabled={locked}
      title={locked ? t("alds.scene.formatLocked", { w: width, h: height }) : t("alds.format.title")}
      aria-label={t("alds.format.title")}
      onChange={(e) => {
        const f = FORMATS.find((x) => x.id === e.target.value);
        if (f) setFormat(f.w, f.h);
      }}
    >
      {current === "custom" && <option value="custom">{width}×{height}</option>}
      {FORMATS.map((f) => (
        <option key={f.id} value={f.id}>
          {f.id} · {f.w}×{f.h}
        </option>
      ))}
    </select>
  );
};

export const App: React.FC = () => {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const setLocale = useLocale((s) => s.setLocale);
  useEffect(() => applyLocaleToDocument(locale), [locale]);
  // ALDS R2: a `?alds=<id>` link over saved work asks once, after the saved project is on screen
  // ALDS: and a saved project whose clips or tracks shared an id says once which ones got a new id
  useEffect(() => {
    const h = window.setTimeout(() => {
      const repaired = takeStartupRepairs();
      if (repaired.length) window.alert(t("alds.start.repairedIds", { list: listRepairedIds(repaired) }));
      // ALDS Phase 3B.1A: the saved project could not be opened (e.g. its scenes are not in this library)
      const failure = takeStartupFailure();
      if (failure) setUnopened(failure);
      resolveAldsLink();
    }, 0);
    return () => window.clearTimeout(h);
  }, []);
  const [unopened, setUnopened] = useState<StartupFailure | null>(null);
  const project = useStore((s) => s.project);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const updateName = (name: string) =>
    useStore.setState((s) => ({ project: { ...s.project, name } }));
  const fileRef = useRef<HTMLInputElement>(null);
  // ALDS: wider default so the five library tabs and the preset grid fit
  const [libW, setLibW] = usePanelSize("wb-lib-w", 292);
  const [inspW, setInspW] = usePanelSize("wb-insp-w", 300);
  const [tlH, setTlH] = usePanelSize("wb-tl-h", 264);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // ALDS Phase 3B.1B: Undo and Redo also work with a slider or a color field focused (they hold no text
      // of their own to undo); in a field where text is typed the keys stay with the field, as before.
      const undoKey = e.key.toLowerCase() === "z" && (e.metaKey || e.ctrlKey);
      // ALDS Phase 3B.1C: so does Duplicate (Ctrl/Command+D): a slider that was just used must not swallow it
      const dupKey = e.key.toLowerCase() === "d" && (e.metaKey || e.ctrlKey);
      // Ctrl/Command+D always reaches duplicateKeyAction, which leaves the key to a field where words are typed
      if (isEditable(e.target) && !dupKey && !(undoKey && !holdsText(e.target))) return;
      const s = useStore.getState();
      if (e.key === " ") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "Backspace" || e.key === "Delete") {
        // ALDS Phase 3B.1B: the selected scene is removed like a clip, never while a field, list or button has the keyboard
        if (sceneKeyAction(e, s) === "remove-scene") s.removeScene(s.selectedSceneId!);
        else if (s.selectedClipId) s.removeClip(s.selectedClipId);
      } else if (e.key.toLowerCase() === "s" && !e.metaKey && !e.ctrlKey) {
        if (s.selectedClipId) s.splitClip(s.selectedClipId, s.playhead);
      } else if (dupKey) {
        // ALDS Phase 3B.1C: the selected scene is duplicated; a selected clip is duplicated as it always was
        const action = duplicateKeyAction(e, s);
        if (action === null) return;
        e.preventDefault();
        if (action === "duplicate-scene") void duplicateSceneHere(s.selectedSceneId!);
        else if (action === "duplicate-clip") s.duplicateClip(s.selectedClipId!);
      } else if (e.key.toLowerCase() === "z" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const step = (e.shiftKey ? 10 : 1) * (e.key === "ArrowLeft" ? -1 : 1);
        const f = Math.max(0, s.playhead + step);
        seekTo(f);
        s.setPlayhead(f);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ALDS Phase 3B.1C: the same function the "new commercial" question offers before it replaces the project
  const exportJson = () => void downloadProjectJson(project);

  // ALDS: every check is made before the current project is replaced (alds/open-project.ts): a file that fails
  // one changes nothing. Phase 3B.1A: projects with scenes open too, as their source.
  const importJson = (file: File) => {
    file
      .text()
      .then((text) => openProjectText(text))
      .then((result) => result.messages.forEach((message) => window.alert(message)))
      .catch(() => window.alert(t("import.invalid")));
  };

  return (
    <div className="app">
      {unopened && <StartupNotice failure={unopened} onClose={() => setUnopened(null)} />}
      <NewCommercialDialog />
      <header className="topbar">
        <span className="logo">ShotCraft <b>Workbench</b></span>
        <span className="alds-tag" title={t("alds.tag.title")}>ALDS Commercial</span>
        <input
          className="project-name"
          value={project.name}
          onChange={(e) => updateName(e.target.value)}
          spellCheck={false}
          title={project.name}
        />
        {/* ALDS Phase 3B.1B: the actions are one group that moves to a second row, and wraps inside it, when the
            window is too narrow for one row. They used to run off the right edge (from 1,500 px down, and after
            every export from 1,760 px down), which hid Reset demo and the language list. */}
        <div className="topbar-actions">
        <button className="btn" disabled={!canUndo} onClick={undo} title={t("undo.title")}>
          {t("undo")}
        </button>
        <button className="btn" disabled={!canRedo} onClick={redo} title={t("redo.title")}>
          {t("redo")}
        </button>
        <span className="tl-sep" />
        <FormatSelect />
        <ExportButton />
        <NewCommercialButton />
        <button className="btn" onClick={exportJson}>{t("exportJson")}</button>
        <button className="btn" onClick={() => fileRef.current?.click()}>{t("import")}</button>
        <button
          className="btn"
          onClick={() => window.confirm(t("reset.confirm")) && resetProject()}
        >
          {t("reset")}
        </button>
        <span className="tl-sep" />
        <select
          className="btn"
          value={locale}
          onChange={(e) => setLocale(e.target.value as Locale)}
          title={t("lang.title")}
          aria-label={t("lang.title")}
        >
          {LOCALES.map((l) => (
            <option key={l.id} value={l.id}>{l.label}</option>
          ))}
        </select>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importJson(f);
            e.target.value = "";
          }}
        />
      </header>

      <main className="main">
        <div className="panel-wrap" style={{ width: libW }}>
          <LibraryPanel />
        </div>
        <div
          className="splitter v"
          title={t("split.library")}
          onPointerDown={(e) => {
            const start = libW;
            startSplit(e, (dx) => setLibW(clamp(start + dx, 160, 440)));
          }}
        />
        <PreviewPanel />
        <div
          className="splitter v"
          title={t("split.inspector")}
          onPointerDown={(e) => {
            const start = inspW;
            startSplit(e, (dx) => setInspW(clamp(start - dx, 220, 500)));
          }}
        />
        <div className="panel-wrap" style={{ width: inspW }}>
          <Inspector />
        </div>
      </main>

      <div
        className="splitter h"
        title={t("split.timeline")}
        onPointerDown={(e) => {
          const start = tlH;
          startSplit(e, (_dx, dy) => setTlH(clamp(start - dy, 150, 600)));
        }}
      />
      <div className="panel-wrap" style={{ height: tlH }}>
        <Timeline />
      </div>
    </div>
  );
};
