// ALDS Commercial workspace (library tab): searchable preset catalog with technical status labels,
// brand profile editor, and the demo commercials.
import React, { useMemo, useState } from "react";
import { openAldsCommercial, openAldsProject, useStore } from "../store";
import { CARDS } from "../cards/registry";
import { cardFps } from "../cards/types";
import { setDragPayload } from "../dnd";
import { useT } from "../i18n";
import type { ProjectData } from "../types";
import { uid } from "../types";
import { CATALOG, searchCatalog, type AldsStatus, type CatalogItem } from "./bridge";
import { BrandPanel } from "./BrandPanel";
// Phase 2A: link-only external references, a separate sub-tab so they are never mistaken for presets
import { ReferencesPanel } from "./ReferencesPanel";
// Phase 3B.1C: reusable scenes, a sub-tab of their own: a scene is a whole shot, not a preset and not a project
import { ScenesPanel } from "./ScenesPanel";
import { LazyCardLoop } from "../panels/LibraryPanel";
import { ALDS_COMMERCIALS, ALDS_PROJECTS, commercialEnd } from "@alds/src/index";

const CATEGORIES = ["all", "typography", "reveal", "callout", "cta", "endcard", "transition", "effect", "background"] as const;
const STATUSES: ("all" | AldsStatus)[] = ["all", "render-verified", "editable", "preview", "recipe"];
const STATUS_SHORT: Record<AldsStatus, string> = { recipe: "Recipe", preview: "Preview", editable: "Editable", "render-verified": "Render-verified" };

export const StatusBadges: React.FC<{ statuses: AldsStatus[] }> = ({ statuses }) => {
  const t = useT();
  return (
    <span className="alds-badges">
      {statuses.map((s) => (
        <span key={s} className={`alds-badge s-${s}`} title={t(`alds.status.${s}.title` as "alds.status.recipe.title")}>
          {STATUS_SHORT[s]}
        </span>
      ))}
    </span>
  );
};

const Presets: React.FC = () => {
  const t = useT();
  const setPreview = useStore((s) => s.setPreview);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const items = useMemo(() => searchCatalog(CATALOG, q, cat, status), [q, cat, status]);
  const ours = items.filter((i) => i.source === "alds");
  const theirs = items.filter((i) => i.source === "upstream");
  const counts = {
    alds: CATALOG.filter((i) => i.source === "alds").length,
    verified: CATALOG.filter((i) => i.statuses.includes("render-verified")).length,
  };

  const Cell: React.FC<{ it: CatalogItem }> = ({ it }) => {
    const card = CARDS[it.cardId];
    if (!card) return null;
    const tip = [it.summary, it.basedOn?.length ? `${t("alds.basedOn")}: ${it.basedOn.join(", ")}` : "", it.recipe ? `${t("alds.recipe")}: ${it.recipe}` : "", it.verifiedAt ? `${t("alds.verifiedAt")}: ${it.verifiedAt.slice(0, 10)}` : "", t("lib.cellHint")]
      .filter(Boolean)
      .join("\n");
    return (
      <div className={`lib-cell alds-cell ${it.source === "alds" ? "portrait" : ""}`} draggable onDragStart={(e) => setDragPayload(e, { cardId: card.id })} onClick={() => setPreview({ kind: "card", cardId: card.id })} title={`${it.name}\n${tip}`}>
        <LazyCardLoop card={card} />
        <div className="lib-cell-name">{it.name}</div>
        <div className="lib-cell-meta dim">
          {(card.durationInFrames / cardFps(card)).toFixed(1)}s · {t(`alds.cat.${it.category}` as "alds.cat.all")} · {it.formats.join(" ")}
        </div>
        <StatusBadges statuses={it.statuses} />
      </div>
    );
  };

  return (
    <>
      <input className="alds-search" type="search" placeholder={t("alds.search")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("alds.search")} />
      <div className="alds-chips" role="group" aria-label={t("alds.filter.category")}>
        {CATEGORIES.map((c) => (
          <button key={c} className={`alds-chip${cat === c ? " on" : ""}`} aria-pressed={cat === c} onClick={() => setCat(c)}>
            {t(`alds.cat.${c}` as "alds.cat.all")}
          </button>
        ))}
      </div>
      <label className="alds-status-filter">
        <span className="dim">{t("alds.filter.status")}</span>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s === "all" ? t("alds.cat.all") : STATUS_SHORT[s]}
            </option>
          ))}
        </select>
      </label>
      <div className="dim alds-note">{t("alds.counts", { n: counts.alds, v: counts.verified })}</div>
      {ours.length > 0 && (
        <>
          <div className="lib-cat">{t("alds.section.presets", { n: ours.length })}</div>
          <div className="lib-grid">{ours.map((it) => <Cell key={it.cardId} it={it} />)}</div>
        </>
      )}
      {theirs.length > 0 && (
        <>
          <div className="lib-cat">{t("alds.section.upstream", { n: theirs.length })}</div>
          <div className="dim alds-note">{t("alds.upstreamNote")}</div>
          <div className="lib-grid">{theirs.map((it) => <Cell key={it.cardId} it={it} />)}</div>
        </>
      )}
      {!items.length && <div className="dim alds-note">{t("alds.empty")}</div>}
    </>
  );
};

/** A blank vertical project with the brand stage on the bottom track. */
const blankProject = (brand: ProjectData["brand"], brandProfile?: string): ProjectData => ({
  name: "ALDS commercial · 9:16",
  fps: 30,
  width: 1080,
  height: 1920,
  background: "#0B0B0C",
  brand,
  brandProfile,
  tracks: [
    { id: uid("track"), name: "Transitions", clips: [] },
    { id: uid("track"), name: "Shots", clips: [] },
    {
      id: uid("track"),
      name: "Background",
      clips: [{ id: uid("clip"), cardId: "alds-bg-stage", start: 0, duration: 450, inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0, props: {} }],
    },
  ],
});

const Commercials: React.FC = () => {
  const t = useT();
  const project = useStore((s) => s.project);
  const setProject = useStore((s) => s.setProject);
  return (
    <>
      <div className="dim alds-note">{t("alds.commercials.note")}</div>
      {ALDS_COMMERCIALS.map((c) => {
        const p = c.build();
        const secs = commercialEnd(p) / p.fps;
        return (
          <div key={c.id} className="alds-commercial">
            <div className="alds-commercial-head">
              <b>{c.name}</b>
              <span className="dim">
                {p.width}×{p.height} · {secs.toFixed(1)}s
              </span>
            </div>
            <div className="dim">{c.summary}</div>
            <div className="dim">{t("alds.commercials.brand")}: {c.client}</div>
            <div className="alds-actions">
              <button className="btn primary" onClick={() => openAldsCommercial(c.id)}>
                {t("alds.commercials.open")}
              </button>
              <code className="alds-code" title={t("alds.commercials.cli")}>node alds/scripts/render-commercials.mjs {c.id}</code>
            </div>
          </div>
        );
      })}
      <div className="lib-cat">{t("alds.projects.title")}</div>
      <div className="dim alds-note">{t("alds.projects.note")}</div>
      {ALDS_PROJECTS.map((x) => {
        const p = x.project;
        const sounds = p.tracks.reduce((n, tr) => n + tr.clips.filter((c) => c.cardId === "audio-clip").length, 0);
        return (
          <div key={x.id} className="alds-commercial">
            <div className="alds-commercial-head">
              <b>{x.name}</b>
              <span className="dim">
                {p.width}×{p.height} · {(commercialEnd(p) / p.fps).toFixed(1)}s
              </span>
            </div>
            <div className="dim">{x.summary}</div>
            <div className="dim">{t("alds.projects.sounds", { n: sounds })}</div>
            <div className="alds-actions">
              <button className="btn primary" onClick={() => openAldsProject(x.id)}>
                {t("alds.commercials.open")}
              </button>
              <code className="alds-code" title={t("alds.projects.cli")}>node alds/scripts/render-project.mjs {x.file}</code>
            </div>
          </div>
        );
      })}
      <button className="btn wide" onClick={() => window.confirm(t("alds.commercials.blankConfirm")) && setProject(blankProject(project.brand, project.brandProfile))}>
        {t("alds.commercials.blank")}
      </button>
    </>
  );
};

export type AldsSub = "presets" | "scenes" | "brand" | "commercials" | "references";

/** The sub-tab is owned by LibraryPanel so its footer hint can follow it (references are not previewable). */
export const AldsPanel: React.FC<{ sub: AldsSub; onSub: (s: AldsSub) => void }> = ({ sub, onSub: setSub }) => {
  const t = useT();
  return (
    <div className="alds-panel">
      <div className="alds-sub" role="tablist">
        {(["presets", "scenes", "brand", "commercials", "references"] as const).map((s) => (
          <button key={s} role="tab" aria-selected={sub === s} className={`alds-subtab${sub === s ? " on" : ""}`} data-alds-sub={s} onClick={() => setSub(s)}>
            {t(`alds.sub.${s}` as "alds.sub.presets")}
          </button>
        ))}
      </div>
      {sub === "presets" && <Presets />}
      {sub === "scenes" && <ScenesPanel />}
      {sub === "brand" && <BrandPanel />}
      {sub === "commercials" && <Commercials />}
      {sub === "references" && <ReferencesPanel />}
    </div>
  );
};
