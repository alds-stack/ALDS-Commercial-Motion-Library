// ALDS Phase 3B.1B: the inspector of a scene instance. Its settings are changed here, not in a project file.
//
// No control is written for a scene. The groups, labels, kinds, ranges, steps and units come from the scene
// file (scenes.ts, sceneControls); this file knows four kinds of control: text, number, color, image.
//
// A value is tried before it is kept (scenes.ts, tryParameters, which asks the scene engine):
//   · while a control is being used the value is only shown (the store's sceneDraft): the preview follows,
//     nothing is saved, and the playhead stays where it is;
//   · when the control is let go the value becomes the project's, as one undo step; a control that ends where
//     it began makes none;
//   · a value the scene cannot draw, or one the shipped sound cannot follow, is not shown and not kept. The
//     reason is written under the control. For a timing that needs new sound the picture can be previewed on
//     request: that marks the sound as still to be made, which stops the export of a film with sound.
//
// The sound is told as five statements that are not the same thing (alds/scenes/lib/scene-report.mjs):
// where the files come from, where the clips sit, whether the inside of each file still fits the picture,
// how the files were mixed, and whether anyone listened. None of them is inferred from another.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { judgeInstance, sceneInstance, shippedSoundFits, snapToStep, withoutParameters, withParameters, withSound, withStart } from "@alds/scenes/lib/scene-edit.mjs";
import type { EditJudgement, EditKind, ParameterCompatibility, SceneParameter } from "@alds/scenes/lib/scene-edit.mjs";
import { RENDER_WITH_NEW_SOUND } from "@alds/scenes/lib/scene-report.mjs";
import { ImagePicker, uploadImage } from "./controls";
import { checkPicture, replaceArtwork } from "./scene-artwork";
import { compatibility, compatibilityKey, knownCompatibility, sceneBlocks, sceneControls, sceneDefinition, sceneView, tryParameters } from "./scenes";
import { useT } from "../i18n";
import { shownProject, useStore } from "../store";
import type { ProjectData } from "../types";

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="prop-row scene-fact">
    <span className="prop-label">{label}</span>
    <span className="scene-value">{children}</span>
  </div>
);

const signed = (n: number) => (n > 0 ? `+${n}` : String(n).replace("-", "−"));
const capital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const HEX = /^#[0-9a-f]{6}$/i;
/** "#abc", "abc123" or "#ABC123" as "#AABBCC"; null when it is not a color. */
const asHex = (text: string): string | null => {
  const raw = text.trim().replace(/^#?/, "#");
  const full = /^#[0-9a-f]{3}$/i.test(raw) ? `#${[...raw.slice(1)].map((c) => c + c).join("")}` : raw;
  return HEX.test(full) ? full.toUpperCase() : null;
};
const withUnit = (p: SceneParameter, value: unknown) => (p.type === "number" && p.unit ? `${String(value)} ${p.unit}` : String(value));

/** What is written under a control: a value that was not used and why, or a warning about one that was. */
interface Note {
  parameter: string;
  tone: "warn" | "sound" | "bad";
  /** the value that was tried and not applied, in words; absent for a warning about a value that was applied */
  refused?: string;
  lines: string[];
  /** set when the value can be shown as a picture whose sound is still to be made */
  pictureOnly?: { value: unknown };
}

/** The edits of one inspector: try while a control is in use, keep when it is let go. */
interface Edit {
  tryValue: (p: SceneParameter, value: unknown) => void;
  finish: () => void;
  set: (p: SceneParameter, value: unknown) => void;
  cancel: () => void;
  say: (note: Note | null) => void;
}

/** Calls `handler` when the browser reports that a slider or a color field was let go (its native "change"). */
const useLetGo = (handler: () => void) => {
  const ref = useRef<HTMLInputElement>(null);
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const done = () => latest.current();
    el.addEventListener("change", done);
    return () => el.removeEventListener("change", done);
  }, []);
  return ref;
};

/** Which values of a slider can be used, worked out after the frame is drawn so the panel never waits for it. */
const useCompatibility = (project: ProjectData, id: string, parameterId: string | null): ParameterCompatibility | null => {
  const key = parameterId === null ? null : compatibilityKey(project, id, parameterId);
  const [known, setKnown] = useState<{ key: string; value: ParameterCompatibility } | null>(() => {
    const value = key === null ? undefined : knownCompatibility(key);
    return key !== null && value ? { key, value } : null;
  });
  useEffect(() => {
    if (key === null || parameterId === null) return;
    const ready = knownCompatibility(key);
    if (ready) return void setKnown({ key, value: ready });
    const timer = setTimeout(() => setKnown({ key, value: compatibility(project, id, parameterId) }), 0);
    return () => clearTimeout(timer);
    // the key says everything the answer depends on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return known?.value ?? null;
};

/** The strip under a slider: one stretch per run of values that come to the same thing. Not drawn when every value fits. */
const Zones: React.FC<{ compat: ParameterCompatibility | null; label: (kind: EditKind) => string }> = ({ compat, label }) => {
  if (!compat || compat.kinds.every((k) => k === "ok" || k === "picture-only")) return null;
  const runs: { kind: EditKind; from: number; to: number; count: number }[] = [];
  compat.kinds.forEach((kind, i) => {
    const last = runs[runs.length - 1];
    if (last && last.kind === kind) {
      last.to = compat.values[i];
      last.count++;
    } else runs.push({ kind, from: compat.values[i], to: compat.values[i], count: 1 });
  });
  return (
    <div className="scene-zones" data-scene-zones={compat.parameter} aria-hidden>
      {runs.map((r, i) => (
        <i key={i} className={`zone ${r.kind}`} data-zone={r.kind} data-zone-from={r.from} data-zone-to={r.to} style={{ flexGrow: r.count }} title={`${r.from === r.to ? r.from : `${r.from} – ${r.to}`}: ${label(r.kind)}`} />
      ))}
    </div>
  );
};

const NumberControl: React.FC<{ p: SceneParameter; value: number; edit: Edit; compat: ParameterCompatibility | null; zoneLabel: (kind: EditKind) => string; badNumber: (text: string) => string }> = ({
  p,
  value,
  edit,
  compat,
  zoneLabel,
  badNumber,
}) => {
  const [typed, setTyped] = useState<string | null>(null);
  const range = p as SceneParameter & { min: number; max: number };
  const slider = useLetGo(edit.finish);
  const keep = () => {
    if (typed === null) return;
    const text = typed;
    setTyped(null);
    if (text.trim() === String(value)) return;
    const n = Number(text);
    if (text.trim() === "" || !Number.isFinite(n)) return edit.say({ parameter: p.id, tone: "bad", lines: [badNumber(text)] });
    // inside the range a typed number goes to the nearest step, like the slider; outside it the scene says so
    edit.set(p, n >= range.min && n <= range.max ? snapToStep(range, n) : n);
  };
  return (
    <>
      <span className="ctl-row scene-number">
        <input
          ref={slider}
          type="range"
          min={range.min}
          max={range.max}
          step={p.step}
          value={value}
          aria-label={p.label}
          data-scene-control={p.id}
          onChange={(e) => edit.tryValue(p, snapToStep(range, Number(e.target.value)))}
          onBlur={edit.finish}
        />
        <input
          type="number"
          min={range.min}
          max={range.max}
          step={p.step}
          value={typed ?? String(value)}
          aria-label={p.label}
          data-scene-number={p.id}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={keep}
          onKeyDown={(e) => {
            if (e.key === "Enter") keep();
            else if (e.key === "Escape") setTyped(null);
          }}
        />
        {p.unit && <span className="unit">{p.unit}</span>}
      </span>
      <Zones compat={compat} label={zoneLabel} />
    </>
  );
};

/** Typing is shown as it goes and kept when the field is left, Enter is pressed, or the typing has paused. */
const TextControl: React.FC<{ p: SceneParameter; value: string; edit: Edit }> = ({ p, value, edit }) => {
  const pause = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pause.current), []);
  const typing = (text: string) => {
    edit.tryValue(p, text);
    clearTimeout(pause.current);
    pause.current = setTimeout(edit.finish, 1200);
  };
  const done = () => {
    clearTimeout(pause.current);
    edit.finish();
  };
  const stop = () => {
    clearTimeout(pause.current);
    edit.cancel();
  };
  const common = {
    value,
    "aria-label": p.label,
    "data-scene-control": p.id,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => typing(e.target.value),
    onBlur: done,
  };
  if (p.multiline)
    return (
      <textarea
        rows={3}
        {...common}
        onKeyDown={(e) => {
          if (e.key === "Escape") stop();
          else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) done();
        }}
      />
    );
  return (
    <input
      type="text"
      {...common}
      onKeyDown={(e) => {
        if (e.key === "Escape") stop();
        else if (e.key === "Enter") done();
      }}
    />
  );
};

const ColorControl: React.FC<{ p: SceneParameter; value: string; edit: Edit; hint: string; badHex: (text: string) => string }> = ({ p, value, edit, hint, badHex }) => {
  const [typed, setTyped] = useState<string | null>(null);
  const picker = useLetGo(edit.finish);
  const keep = () => {
    if (typed === null) return;
    const text = typed;
    setTyped(null);
    if (text.trim() === value) return;
    const hex = asHex(text);
    if (!hex) return edit.say({ parameter: p.id, tone: "bad", lines: [badHex(text)] });
    edit.set(p, hex);
  };
  return (
    <span className="ctl-row">
      <input ref={picker} type="color" value={asHex(value)?.toLowerCase() ?? "#000000"} aria-label={p.label} data-scene-control={p.id} onChange={(e) => edit.tryValue(p, e.target.value.toUpperCase())} onBlur={edit.finish} />
      <input
        type="text"
        className="color-text"
        value={typed ?? value}
        spellCheck={false}
        maxLength={9}
        title={hint}
        aria-label={`${p.label} (#RRGGBB)`}
        data-scene-hex={p.id}
        onChange={(e) => setTyped(e.target.value)}
        onBlur={keep}
        onKeyDown={(e) => {
          if (e.key === "Enter") keep();
          else if (e.key === "Escape") setTyped(null);
        }}
      />
    </span>
  );
};

/** The start of the instance as a frame and as a time; either can be typed. */
const StartControl: React.FC<{ id: string; start: number; fps: number; edit: Edit }> = ({ id, start, fps, edit }) => {
  const t = useT();
  const [typed, setTyped] = useState<{ field: "frame" | "time"; text: string } | null>(null);
  const keep = () => {
    if (!typed) return;
    const { field, text } = typed;
    setTyped(null);
    const n = Number(text);
    if (text.trim() === "" || !Number.isFinite(n)) return edit.say({ parameter: "@start", tone: "bad", lines: [t("alds.scene.edit.number.bad", { value: text })] });
    const frame = Math.round(field === "frame" ? n : n * fps);
    const s = useStore.getState();
    s.commitScene(withStart(s.project, id, frame));
    edit.say(frame < 0 ? { parameter: "@start", tone: "warn", lines: [t("alds.scene.edit.start.held")] } : null);
  };
  const field = (which: "frame" | "time", shown: string, step: number, unit: string, label: string) => (
    <div className="prop-row">
      <span className="prop-label">{label}</span>
      <span className="ctl-row">
        <input
          type="number"
          min={0}
          step={step}
          value={typed?.field === which ? typed.text : shown}
          aria-label={label}
          data-scene-start={which}
          onChange={(e) => setTyped({ field: which, text: e.target.value })}
          onBlur={keep}
          onKeyDown={(e) => {
            if (e.key === "Enter") keep();
            else if (e.key === "Escape") setTyped(null);
          }}
        />
        <span className="unit">{unit}</span>
      </span>
    </div>
  );
  return (
    <>
      {field("frame", String(start), 1, "f", t("alds.scene.edit.startFrame"))}
      {field("time", (start / fps).toFixed(2), Number((1 / fps).toFixed(4)), t("alds.scene.edit.seconds"), t("alds.scene.edit.startTime"))}
    </>
  );
};

const NoteBox: React.FC<{ note: Note; onPictureOnly: (value: unknown) => void }> = ({ note, onPictureOnly }) => {
  const t = useT();
  return (
    <div className={`scene-note ${note.tone}`} role={note.tone === "warn" ? "status" : "alert"} data-scene-note={note.parameter} data-scene-note-kind={note.tone}>
      {note.refused !== undefined && <b>{t("alds.scene.edit.notApplied", { value: note.refused })} </b>}
      {note.lines.join(" ")}
      {note.pictureOnly && (
        <button className="mini scene-picture-only" title={t("alds.scene.edit.pictureOnly.title")} data-scene-picture-only={note.parameter} onClick={() => onPictureOnly(note.pictureOnly!.value)}>
          {t("alds.scene.edit.pictureOnly")}
        </button>
      )}
    </div>
  );
};

const noteFor = (p: SceneParameter, value: unknown, judgement: EditJudgement, usable: boolean): Note | null => {
  if (judgement.kind === "ok" || judgement.kind === "picture-only") return null;
  if (usable) return { parameter: p.id, tone: "warn", lines: judgement.reasons };
  const shown = withUnit(p, value === undefined ? p.default : value);
  if (judgement.kind === "needs-sound") return { parameter: p.id, tone: "sound", refused: shown, lines: judgement.reasons, pictureOnly: judgement.canMakeSound ? { value } : undefined };
  return { parameter: p.id, tone: "bad", refused: shown, lines: judgement.reasons };
};

/** One setting of the scene: its control, its reset, and what there is to say about the last value tried. */
const Setting: React.FC<{ id: string; p: SceneParameter; value: unknown; changed: boolean; project: ProjectData; edit: Edit; note: Note | null; onPictureOnly: (p: SceneParameter, value: unknown) => void }> = ({
  id,
  p,
  value,
  changed,
  project,
  edit,
  note,
  onPictureOnly,
}) => {
  const t = useT();
  const compat = useCompatibility(project, id, p.type === "number" ? p.id : null);
  let control: React.ReactNode;
  if (p.type === "number")
    control = (
      <NumberControl
        p={p}
        value={Number(value)}
        edit={edit}
        compat={compat}
        zoneLabel={(kind) => t(`alds.scene.edit.zone.${kind}` as "alds.scene.edit.zone.ok")}
        badNumber={(text) => t("alds.scene.edit.number.bad", { value: text })}
      />
    );
  else if (p.type === "color") control = <ColorControl p={p} value={String(value)} edit={edit} hint={t("alds.scene.edit.hex")} badHex={(text) => t("alds.scene.edit.hex.bad", { value: text })} />;
  else if (p.type === "image")
    control = (
      <ImagePicker
        value={String(value)}
        original={String(p.default)}
        onChange={() => undefined}
        onBegin={() => undefined}
        onPick={async (source) => {
          // the instance and the setting are fixed here, when the picture is chosen: not read again when it arrives
          const result = await replaceArtwork(id, p.id, source, { upload: uploadImage, check: checkPicture });
          return result.applied || result.superseded ? null : result.reason;
        }}
      />
    );
  else control = <TextControl p={p} value={String(value)} edit={edit} />;
  return (
    <div className={`scene-setting${changed ? " changed" : ""}`} data-scene-setting={p.id} data-scene-setting-type={p.type} data-scene-setting-changed={changed ? "yes" : "no"}>
      <div className="scene-setting-head">
        <span className="scene-setting-label" title={changed ? t("alds.scene.edit.changed") : undefined}>
          {changed && <i className="scene-dot" aria-hidden />}
          {p.label ?? p.id}
        </span>
        {changed && (
          <button className="mini scene-reset" title={t("alds.scene.edit.reset.title", { value: withUnit(p, p.default) })} data-scene-reset={p.id} onClick={() => edit.set(p, undefined)}>
            ↺ {t("alds.scene.edit.reset")}
          </button>
        )}
      </div>
      {control}
      {p.help && <p className="alds-note dim">{p.help}</p>}
      {p.type === "image" && String(value).startsWith("uploads/") && <p className="alds-note dim">{t("alds.scene.edit.artwork.note")}</p>}
      {note && <NoteBox note={note} onPictureOnly={(v) => onPictureOnly(p, v)} />}
    </div>
  );
};

export const SceneInspector: React.FC<{ id: string }> = ({ id }) => {
  const t = useT();
  const project = useStore((s) => s.project);
  const shown = useStore(shownProject);
  const removeScene = useStore((s) => s.removeScene);
  const [note, setNote] = useState<Note | null>(null);
  useEffect(() => setNote(null), [id]);
  // a value still being typed when the panel goes away (another scene is picked, the scene is deselected) is kept
  useEffect(() => () => void useStore.getState().commitScene(), [id]);

  const edit = useMemo<Edit>(() => {
    const tryValue = (p: SceneParameter, value: unknown) => {
      const s = useStore.getState();
      const tried = tryParameters(s.project, id, { [p.id]: value });
      if (tried.usable) s.previewScene(tried.next);
      // a warning that was true before this change is said by the box at the top, not under the control just touched
      setNote(tried.news ? noteFor(p, value, tried.judgement, tried.usable) : null);
    };
    const finish = () => void useStore.getState().commitScene();
    return {
      tryValue,
      finish,
      set: (p, value) => {
        tryValue(p, value);
        finish();
      },
      cancel: () => {
        useStore.getState().cancelScenePreview();
        setNote(null);
      },
      say: setNote,
    };
  }, [id]);

  const view = sceneView(shown);
  const block = sceneBlocks(view).find((b) => b.id === id);
  const written = sceneInstance(shown, id);
  if (!block || !written) {
    return (
      <div className="inspector">
        <div className="panel-title">{t("alds.scene.insp.scene")}</div>
        <div className="inspector-empty dim">{t("alds.scene.insp.gone")}</div>
      </div>
    );
  }
  const n = view.instances.findIndex((i) => i.id === id);
  const instance = n >= 0 ? view.instances[n] : null;
  const sound = n >= 0 ? view.sound[n] : null;
  const fps = project.fps;
  const def = sceneDefinition(block.scene) as { summary?: string; eventLabels?: Record<string, string> } | undefined;
  const groups = sceneControls(block.scene);
  const own = (written.parameters ?? {}) as Record<string, unknown>;
  const valueOf = (p: SceneParameter) => (instance ? instance.parameters[p.id] : (p.id in own) ? own[p.id] : p.default);
  const cueSettings = Object.entries(written.cues ?? {});
  const events = instance ? Object.entries(instance.events).sort((a, b) => a[1].frame - b[1].frame) : [];
  const problems = view.errors.filter((e) => !e.instance || e.instance === id);
  const hasSliders = groups.some((g) => g.parameters.some((p) => p.type === "number"));
  const toBeMade = written.sound === "regenerate";
  const fitsShipped = toBeMade && shippedSoundFits(shown, id, sceneDefinition);
  const { sound: _asked, ...withShippedSound } = written;
  const whyNot = toBeMade && !fitsShipped ? judgeInstance(withShippedSound, sceneDefinition).reasons.filter((line) => line !== "This timing needs regenerated audio.") : [];

  const pictureOnly = (p: SceneParameter, value: unknown) => {
    const s = useStore.getState();
    s.commitScene(withSound(withParameters(s.project, id, { [p.id]: value }, sceneDefinition), id, "regenerate"));
    setNote(null);
  };
  const resetAll = () => {
    const s = useStore.getState();
    s.commitScene(withoutParameters(s.project, id));
    setNote(null);
  };
  const useShipped = () => {
    const s = useStore.getState();
    s.commitScene(withSound(s.project, id, "cues"));
    setNote(null);
  };

  return (
    <div className="inspector scene-inspector" data-scene-inspector={id}>
      <div className="panel-title">
        {block.name}
        <span className="dim" style={{ marginLeft: 8, fontWeight: 400 }}>
          {block.id}
        </span>
      </div>
      <div className="inspector-scroll">
        <p className="alds-note dim">{t("alds.scene.insp.locked")}</p>
        {!view.ok && (
          <div className="scene-problem" role="alert">
            {t("alds.scene.unresolved")}
            <ul>
              {problems.map((e, i) => (
                <li key={i}>{e.message}</li>
              ))}
            </ul>
          </div>
        )}
        {sound && sound.headline !== "none" && (
          <div className="scene-problem warn" data-scene-warning={sound.headline}>
            {t(`alds.scene.warn.${sound.headline}`, { id: `"${block.id}"`, n: sound.timing.approximate.length })}
          </div>
        )}

        <section data-scene-placement>
          <div className="sec-title">{t("alds.scene.edit.placement")}</div>
          <StartControl id={id} start={block.start} fps={fps} edit={edit} />
          {block.duration > 0 && <Row label={t("alds.scene.insp.length")}>{t("alds.scene.insp.frames", { n: block.duration, s: (block.duration / fps).toFixed(2) })}</Row>}
          {note?.parameter === "@start" && <NoteBox note={note} onPictureOnly={() => undefined} />}
          <div className="scene-actions">
            <button className="btn danger" title={t("alds.scene.edit.remove.title")} data-scene-remove onClick={() => removeScene(id)}>
              {t("alds.scene.edit.remove")}
            </button>
            <button
              className="btn"
              disabled={Object.keys(own).length === 0}
              title={Object.keys(own).length === 0 ? t("alds.scene.edit.resetAll.none") : t("alds.scene.edit.resetAll.title")}
              data-scene-reset-all
              onClick={resetAll}
            >
              {t("alds.scene.edit.resetAll")}
            </button>
          </div>
        </section>

        {hasSliders && sound && sound.clips > 0 && (
          <p className="scene-legend dim" data-scene-legend>
            {t("alds.scene.edit.legend")}:
            {(["ok", "approximate", "needs-sound", "invalid"] as const).map((kind) => (
              <span key={kind}>
                <i className={`zone ${kind}`} /> {t(`alds.scene.edit.zone.${kind}`)}
              </span>
            ))}
          </p>
        )}

        {groups.map((group) => (
          <section key={group.name} data-scene-group={group.name}>
            <div className="sec-title">{group.name}</div>
            {group.parameters.map((p) => (
              <Setting key={p.id} id={id} p={p} value={valueOf(p)} changed={(p.id in own)} project={project} edit={edit} note={note?.parameter === p.id ? note : null} onPictureOnly={pictureOnly} />
            ))}
          </section>
        ))}

        {sound && (
          <section data-scene-sound={sound.source} data-scene-group="Sound status">
            <div className="sec-title">{t("alds.scene.edit.soundStatus")}</div>
            {toBeMade && (
              <div className="scene-problem warn" data-scene-sound-choice={fitsShipped ? "fits" : "does-not-fit"}>
                {t("alds.scene.warn.regenerate", { id: `"${block.id}"` })}
                {fitsShipped ? (
                  <p>{t("alds.scene.edit.sound.fits")}</p>
                ) : (
                  <>
                    <p>{t("alds.scene.edit.sound.notFits")}</p>
                    <ul>
                      {whyNot.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </>
                )}
                <button className="btn" disabled={!fitsShipped} data-scene-use-shipped onClick={useShipped}>
                  {t("alds.scene.edit.sound.useShipped")}
                </button>
                <p>{t("alds.scene.regenerate.how")}</p>
                <code className="scene-command">{RENDER_WITH_NEW_SOUND}</code>
              </div>
            )}
            {sound.clips === 0 && sound.source === "shipped" ? (
              <p className="alds-note dim">{t("alds.scene.sound.none")}</p>
            ) : (
              <dl className="scene-sound">
                <dt>{t("alds.scene.sound.source")}</dt>
                <dd>{t(`alds.scene.sound.source.${sound.source}`)}</dd>
                {sound.source !== "to-be-made" && (
                  <>
                    <dt>{t("alds.scene.sound.placement")}</dt>
                    <dd>
                      {sound.placement.moved.length === 0
                        ? t("alds.scene.sound.placement.same", { n: sound.clips })
                        : t("alds.scene.sound.placement.moved", { moved: sound.placement.moved.length, n: sound.clips, same: sound.placement.unchanged.length })}
                      {sound.placement.moved.length > 0 && (
                        <ul>
                          {sound.placement.moved.map((m) => (
                            <li key={m.cue}>{t("alds.scene.sound.placement.item", { label: m.label, from: m.from, to: m.to, delta: signed(m.delta) })}</li>
                          ))}
                        </ul>
                      )}
                    </dd>
                    <dt>{t("alds.scene.sound.timing")}</dt>
                    <dd>
                      {t("alds.scene.sound.timing.matching", { n: sound.timing.matching.length + sound.timing.regenerated.length, total: sound.clips })}
                      {sound.timing.approximate.length > 0 && (
                        <>
                          {" "}
                          {t("alds.scene.sound.timing.approximate", { n: sound.timing.approximate.length })}
                          <ul>
                            {sound.timing.approximate.map((a) => (
                              <li key={a.cue}>
                                <b>{a.label}</b>: {a.notes.join(" ")}
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </dd>
                    <dt>{t("alds.scene.sound.mix")}</dt>
                    <dd>{t(`alds.scene.sound.mix.${sound.mix}`)}</dd>
                  </>
                )}
                <dt>{t("alds.scene.sound.approval")}</dt>
                <dd>
                  {sound.approval.approved > 0
                    ? t("alds.scene.sound.approval.some", { approved: sound.approval.approved, total: sound.approval.approved + sound.approval.measured + sound.approval.authored })
                    : t("alds.scene.sound.approval.none", { measured: sound.approval.measured, authored: sound.approval.authored })}
                </dd>
              </dl>
            )}
            {cueSettings.length > 0 && (
              <p className="alds-note dim" data-scene-cue-settings>
                {cueSettings.map(([cue, value]) => `${cue}: ${JSON.stringify(value)}`).join(" · ")}
              </p>
            )}
          </section>
        )}

        <details className="scene-details" data-scene-details>
          <summary className="sec-title">{t("alds.scene.edit.details")}</summary>
          <Row label={t("alds.scene.insp.scene")}>{block.scene}</Row>
          <Row label={t("alds.scene.insp.version")}>{block.version ?? "?"}</Row>
          <Row label={t("alds.scene.insp.instance")}>{block.id}</Row>
          {def?.summary && <p className="alds-note dim">{def.summary}</p>}
          {events.length > 0 && <div className="sub-title">{t("alds.scene.insp.events")}</div>}
          {events.map(([name, e]) => (
            <Row key={name} label={capital(def?.eventLabels?.[name] ?? name)}>
              {t("alds.scene.insp.event", { frame: e.frame, timeline: e.timelineFrame })}
            </Row>
          ))}
        </details>
      </div>
    </div>
  );
};
