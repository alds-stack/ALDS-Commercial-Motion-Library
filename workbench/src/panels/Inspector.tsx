import React, { useEffect, useRef } from "react";
import { SceneInspector } from "../alds/SceneInspector";
import type { PropField } from "../cards/types";
import { cardFps, inOffsetFps, sourceLength } from "../cards/types";
import { CARDS } from "../cards/registry";
import { findClip, useStore } from "../store";
import { MANIFEST } from '../cards/projectCards';
import { themedProps } from '../theme';
import { cardName, tx, useT, useTx } from "../i18n";
// ALDS: local image + brand colour controls, brand resolution, fit for fixed-size cards
import { BrandColorPicker, ImagePicker } from "../alds/controls";
import { needsFit, projectBrand } from "../alds/bridge";
import type { BrandKit } from "@alds/src/index";

/** 单个属性控件：按 schema 字段类型渲染 */
const PropControl: React.FC<{
  field: PropField;
  value: unknown;
  onChange: (v: unknown) => void;
  onBegin: () => void;
  brand: BrandKit;
}> = ({ field, value, onChange, onBegin, brand }) => {
  switch (field.type) {
    case "image":
      return <ImagePicker value={String(value ?? "")} onChange={onChange} onBegin={onBegin} />;
    case "brandColor":
      return <BrandColorPicker value={String(value ?? field.default)} brand={brand} onChange={onChange} onBegin={onBegin} />;
    case "text":
      return (
        <input
          type="text"
          value={String(value ?? "")}
          onFocus={onBegin}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "textarea":
      return (
        <textarea
          rows={3}
          value={String(value ?? "")}
          onFocus={onBegin}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "number":
      return (
        <span className="ctl-row">
          <input
            type="number"
            value={Number(value ?? 0)}
            min={field.min}
            max={field.max}
            step={field.step ?? 1}
            onFocus={onBegin}
            onChange={(e) => onChange(Number(e.target.value))}
          />
          {field.unit && <span className="unit">{field.unit}</span>}
        </span>
      );
    case "slider":
      return (
        <span className="ctl-row">
          <input
            type="range"
            value={Number(value ?? field.default)}
            min={field.min}
            max={field.max}
            step={field.step}
            onPointerDown={onBegin}
            onChange={(e) => onChange(Number(e.target.value))}
          />
          <span className="slider-val">
            {Number(value ?? field.default)}
            {field.unit ?? ""}
          </span>
        </span>
      );
    case "color":
      return (
        <span className="ctl-row">
          <input
            type="color"
            value={String(value ?? field.default)}
            onFocus={onBegin}
            onChange={(e) => onChange(e.target.value)}
          />
          <input
            type="text"
            className="color-text"
            value={String(value ?? field.default)}
            onFocus={onBegin}
            onChange={(e) => onChange(e.target.value)}
          />
        </span>
      );
    case "select":
      return (
        <select
          value={String(value ?? field.default)}
          onFocus={onBegin}
          onChange={(e) => onChange(e.target.value)}
        >
          {field.options.map((o) => (
            <option key={o.value} value={o.value}>
              {tx(o.label)}
            </option>
          ))}
        </select>
      );
    case "boolean":
      return (
        <input
          type="checkbox"
          checked={Boolean(value ?? field.default)}
          onChange={(e) => {
            onBegin();
            onChange(e.target.checked);
          }}
        />
      );
  }
};

const Row: React.FC<{ label: string; children: React.ReactNode; focus?: boolean; fieldKey?: string }> = ({ label, children, focus, fieldKey }) => (
  <label className={`prop-row${focus ? " focus" : ""}`} data-field-row={fieldKey}>
    <span className="prop-label">{label}</span>
    <span className="prop-ctl">{children}</span>
  </label>
);

export const Inspector: React.FC = () => {
  const t = useT();
  const tx = useTx();
  const project = useStore((s) => s.project);
  const selectedClipId = useStore((s) => s.selectedClipId);
  const updateClip = useStore((s) => s.updateClip);
  const updateClipProps = useStore((s) => s.updateClipProps);
  const removeClip = useStore((s) => s.removeClip);
  const commit = useStore((s) => s.commit);
  const focusField = useStore((s) => s.focusField);
  const selectedSceneId = useStore((s) => s.selectedSceneId);
  const scrollRef = useRef<HTMLDivElement>(null);

  const hit = selectedClipId ? findClip(project, selectedClipId) : null;
  // ALDS: a field picked on the canvas scrolls into view and flashes
  useEffect(() => {
    if (!focusField || focusField.clipId !== selectedClipId) return;
    const el = scrollRef.current?.querySelector(`[data-field-row="${CSS.escape(focusField.key)}"]`);
    // scroll + highlight only: taking focus here would blur an inline canvas editor
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focusField, selectedClipId]);
  // 连续编辑合并为一步撤销：间隔 >800ms 才压新快照
  const lastBeginRef = useRef(0);

  // ALDS Phase 3B.1A: a scene instance is picked: its read-only panel
  if (!hit && selectedSceneId) return <SceneInspector id={selectedSceneId} />;
  if (!hit) {
    return (
      <div className="inspector">
        <div className="panel-title">{t("insp.title")}</div>
        <div className="inspector-empty dim">
          {t("insp.empty1")}
          <br />
          {t("insp.empty2")}
          <br />
          {t("insp.empty3")}
          <br />
          <br />
          {t("insp.shortcuts1")}
          <br />
          {t("insp.shortcuts2")}
        </div>
      </div>
    );
  }

  const { track, clip } = hit;
  const card = CARDS[clip.cardId];
  const brand = projectBrand(project);
  const fps = project.fps;
  // 卡片编排帧率 ≠ 工程帧率（只有逐帧编排的卡需要提示；媒体卡按墙钟走无此问题）
  const srcFps = card ? cardFps(card) : fps;
  const fpsMismatch = !!card && card.timing !== "realtime" && srcFps !== fps;
  // 裁入点按源帧计（见 inOffsetFps），秒数换算不能一律用工程 fps
  const inFps = inOffsetFps(card, fps);
  // 每次编辑手势开始压一次撤销快照；短时间内的连续输入合并为一步
  const begin = () => {
    const now = Date.now();
    if (now - lastBeginRef.current > 800) commit();
    lastBeginRef.current = now;
  };

  return (
    <div className="inspector">
      <div className="panel-title">
        {card ? cardName(card) : clip.cardId}
        <span className="dim" style={{ marginLeft: 8, fontWeight: 400 }}>
          {tx(track.name)}
        </span>
      </div>

      <div className="inspector-scroll" ref={scrollRef}>
        {card?.alds && (
          <div className="dim alds-note" style={{ padding: "8px 0 0" }}>
            {t("insp.aldsHint")}
            {card.alds.basedOn?.length ? ` ${t("alds.basedOn")}: ${card.alds.basedOn.join(", ")}.` : ""}
          </div>
        )}
        {card && card.schema.length > 0 && (
          <section>
            <div className="sec-title">{t("insp.contentStyle")}</div>
            {card.schema.map((field, i) => (
              <React.Fragment key={field.key}>
                {field.group && field.group !== card.schema[i - 1]?.group && <div className="sub-title">{tx(field.group)}</div>}
                <Row
                  label={tx(field.label)}
                  fieldKey={field.key}
                  focus={!!focusField && focusField.clipId === clip.id && focusField.key === field.key}
                >
                  <PropControl
                    field={field}
                    brand={brand}
                    value={themedProps(MANIFEST, card, project.themeId, clip.props, project.themeColors)[field.key] ?? field.default}
                    onChange={(v) => updateClipProps(clip.id, { [field.key]: v })}
                    onBegin={begin}
                  />
                </Row>
              </React.Fragment>
            ))}
          </section>
        )}

        <section>
          <div className="sec-title">{t("insp.timing")}</div>
          <Row label={t("insp.start")}>
            <span className="ctl-row">
              <input
                type="number"
                value={Number((clip.start / fps).toFixed(2))}
                min={0}
                step={0.1}
                onFocus={begin}
                onChange={(e) =>
                  updateClip(clip.id, { start: Math.max(0, Math.round(Number(e.target.value) * fps)) })
                }
              />
              <span className="unit">s</span>
            </span>
          </Row>
          <Row label={t("insp.duration")}>
            <span className="ctl-row">
              <input
                type="number"
                value={Number((clip.duration / fps).toFixed(2))}
                min={2 / fps}
                step={0.1}
                onFocus={begin}
                onChange={(e) =>
                  updateClip(clip.id, {
                    duration: Math.max(2, Math.round(Number(e.target.value) * fps)),
                  })
                }
              />
              <span className="unit">s</span>
            </span>
          </Row>
          <Row label={t("insp.speed")}>
            <span className="ctl-row">
              <input
                type="range"
                min={0.25}
                max={4}
                step={0.05}
                value={clip.speed}
                onPointerDown={begin}
                onChange={(e) => updateClip(clip.id, { speed: Number(e.target.value) })}
              />
              <span className="slider-val">{clip.speed}×</span>
            </span>
          </Row>
          <Row label="">
            <span className="ctl-row preset-row">
              {[0.5, 1, 1.5, 2].map((v) => (
                <button
                  key={v}
                  className={`mini preset${clip.speed === v ? " on" : ""}`}
                  onClick={() => {
                    begin();
                    updateClip(clip.id, { speed: v });
                  }}
                >
                  {v}×
                </button>
              ))}
            </span>
          </Row>
          <Row label={t("insp.inPoint")}>
            <span className="ctl-row">
              <input
                type="number"
                value={Number((clip.inOffset / inFps).toFixed(2))}
                min={0}
                step={0.1}
                onFocus={begin}
                onChange={(e) =>
                  updateClip(clip.id, {
                    inOffset: Math.max(0, Math.round(Number(e.target.value) * inFps)),
                  })
                }
              />
              <span className="unit">s</span>
            </span>
          </Row>
          {card && (
            <Row label="">
              <button
                className="mini"
                title={t("insp.restore.title")}
                onClick={() => {
                  begin();
                  updateClip(clip.id, {
                    duration: Math.max(
                      2,
                      Math.round((sourceLength(card, fps) - clip.inOffset) / clip.speed),
                    ),
                  });
                }}
              >
                {t("insp.restore")}
              </button>
            </Row>
          )}
          {fpsMismatch && (
            <div className="dim" style={{ fontSize: 11, lineHeight: 1.5, padding: "4px 0 2px" }}>
              {t("insp.fpsMismatch", { src: srcFps, fps, ratio: (srcFps / fps).toFixed(2), inv: (fps / srcFps).toFixed(2) })}
            </div>
          )}
        </section>

        <section>
          <div className="sec-title">{t("insp.layer")}</div>
          {card && needsFit(card, project) && (
            <Row label={t("insp.fit")}>
              <select
                value={clip.fit ?? "original"}
                onFocus={begin}
                onChange={(e) => updateClip(clip.id, { fit: e.target.value as NonNullable<typeof clip.fit> })}
                title={t("insp.fit.title")}
              >
                <option value="original">{t("insp.fit.original")}</option>
                <option value="contain">{t("insp.fit.contain")}</option>
                <option value="cover">{t("insp.fit.cover")}</option>
                <option value="stretch">{t("insp.fit.stretch")}</option>
              </select>
            </Row>
          )}
          <Row label={t("insp.opacity")}>
            <span className="ctl-row">
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={clip.opacity}
                onPointerDown={begin}
                onChange={(e) => updateClip(clip.id, { opacity: Number(e.target.value) })}
              />
              <span className="slider-val">{Math.round(clip.opacity * 100)}%</span>
            </span>
          </Row>
          <Row label={t("insp.scale")}>
            <span className="ctl-row">
              <input
                type="range"
                min={0.2}
                max={3}
                step={0.01}
                value={clip.scale}
                onPointerDown={begin}
                onChange={(e) => updateClip(clip.id, { scale: Number(e.target.value) })}
              />
              <span className="slider-val">{clip.scale.toFixed(2)}</span>
            </span>
          </Row>
          <Row label={t("insp.x")}>
            <span className="ctl-row">
              <input
                type="number"
                value={clip.x}
                step={2}
                onFocus={begin}
                onChange={(e) => updateClip(clip.id, { x: Number(e.target.value) })}
              />
              <span className="unit">px</span>
            </span>
          </Row>
          <Row label={t("insp.y")}>
            <span className="ctl-row">
              <input
                type="number"
                value={clip.y}
                step={2}
                onFocus={begin}
                onChange={(e) => updateClip(clip.id, { y: Number(e.target.value) })}
              />
              <span className="unit">px</span>
            </span>
          </Row>
        </section>

        <section>
          <button className="btn danger" onClick={() => removeClip(clip.id)}>
            {t("insp.deleteClip")}
          </button>
        </section>
      </div>
    </div>
  );
};
