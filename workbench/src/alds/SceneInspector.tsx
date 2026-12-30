// ALDS Phase 3B.1A: what the inspector shows for a scene instance. Read-only: the instance's settings are in
// the project file, the scene's layers and sounds in the scene file. Editing them here is a later phase.
//
// The sound is told as five statements that are not the same thing (alds/scenes/lib/scene-report.mjs):
// where the files come from, where the clips sit, whether the inside of each file still fits the picture,
// how the files were mixed, and whether anyone listened. None of them is inferred from another.
import React from "react";
import { RENDER_WITH_NEW_SOUND } from "@alds/scenes/lib/scene-report.mjs";
import { sceneBlocks, sceneDefinition, sceneView } from "./scenes";
import { useT } from "../i18n";
import { useStore } from "../store";

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="prop-row scene-fact">
    <span className="prop-label">{label}</span>
    <span className="scene-value">{children}</span>
  </div>
);

const signed = (n: number) => (n > 0 ? `+${n}` : String(n).replace("-", "−"));
const shown = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));

export const SceneInspector: React.FC<{ id: string }> = ({ id }) => {
  const t = useT();
  const project = useStore((s) => s.project);
  const view = sceneView(project);
  const block = sceneBlocks(view).find((b) => b.id === id);
  const written = project.scenes?.find((i) => i.id === id);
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
  const own = Object.entries(written.parameters ?? {});
  const cueSettings = Object.entries(written.cues ?? {});
  const summary = (sceneDefinition(block.scene) as { summary?: string } | undefined)?.summary;
  const events = instance ? Object.entries(instance.events).sort((a, b) => a[1].frame - b[1].frame) : [];
  const problems = view.errors.filter((e) => !e.instance || e.instance === id);

  return (
    <div className="inspector scene-inspector" data-scene-inspector={id}>
      <div className="panel-title">
        🔒 {block.name}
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
            {sound.headline === "regenerate" && (
              <>
                <br />
                {t("alds.scene.regenerate.how")}
                <code className="scene-command">{RENDER_WITH_NEW_SOUND}</code>
              </>
            )}
          </div>
        )}

        <section>
          <div className="sec-title">{t("alds.scene.insp.scene")}</div>
          <Row label={t("alds.scene.insp.scene")}>{block.scene}</Row>
          <Row label={t("alds.scene.insp.version")}>{block.version ?? "?"}</Row>
          {summary && <p className="alds-note dim">{summary}</p>}
        </section>

        <section>
          <div className="sec-title">{t("alds.scene.insp.instance")}</div>
          <Row label={t("alds.scene.insp.instance")}>{block.id}</Row>
          <Row label={t("alds.scene.insp.start")}>{t("alds.scene.insp.frame", { n: block.start })}</Row>
          {block.duration > 0 && <Row label={t("alds.scene.insp.length")}>{t("alds.scene.insp.frames", { n: block.duration, s: (block.duration / fps).toFixed(2) })}</Row>}
        </section>

        {events.length > 0 && (
          <section>
            <div className="sec-title">{t("alds.scene.insp.events")}</div>
            {events.map(([name, e]) => (
              <Row key={name} label={name}>
                {t("alds.scene.insp.event", { frame: e.frame, timeline: e.timelineFrame })}
              </Row>
            ))}
          </section>
        )}

        <section>
          <div className="sec-title">{t("alds.scene.insp.settings")}</div>
          {own.length === 0 && cueSettings.length === 0 && !written.sound && <p className="alds-note dim">{t("alds.scene.insp.defaults")}</p>}
          {own.map(([key, value]) => (
            <Row key={key} label={key}>
              {typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) && <i className="scene-swatch" style={{ background: value }} />}
              {shown(value)}
            </Row>
          ))}
          {written.sound && <Row label="sound">{written.sound}</Row>}
          {cueSettings.map(([cue, value]) => (
            <Row key={cue} label={`cues.${cue}`}>
              {shown(value)}
            </Row>
          ))}
        </section>

        {sound && (
          <section data-scene-sound={sound.source}>
            <div className="sec-title">{t("alds.scene.insp.sound")}</div>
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
          </section>
        )}
      </div>
    </div>
  );
};
