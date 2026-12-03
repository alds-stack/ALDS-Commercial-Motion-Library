// ALDS Phase 2A: external motion references (ALDS tab → References). Text and plain links only:
// no thumbnails, embeds or previews, so no third-party media or code is fetched or run. A link opens
// the creator's post in a new browser tab only when clicked.
import React, { useMemo, useState } from "react";
import { useT } from "../i18n";
import { CARDS } from "../cards/registry";
import { REF_CATEGORIES, REF_LIMITATION, REF_PILOTS, REF_SOURCE, REF_STATUS, REF_STATUSES, REFERENCES, searchReferences, type ExternalReference } from "./references";

const CAT_LABEL = Object.fromEntries(REF_CATEGORIES.map((c) => [c.id, c.label]));
const PILOT_LABEL = Object.fromEntries(REF_PILOTS.map((p) => [p.id, p.label]));

/** An outbound link: new tab, no opener, no referrer. */
const Out: React.FC<{ href: string; title: string; children: React.ReactNode }> = ({ href, title, children }) => (
  <a className="alds-ref-link" href={href} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer" title={title}>
    {children}
  </a>
);

const RefCard: React.FC<{ r: ExternalReference }> = ({ r }) => {
  const t = useT();
  const covered = r.coveredBy.map((id) => CARDS[id]?.name ?? id);
  return (
    <article className="alds-ref" data-ref={r.id}>
      <div className="alds-ref-head">
        <b className="alds-ref-title">{r.title}</b>
      </div>
      <span className="alds-badges">
        <span className="alds-badge s-reference" title={t("alds.ref.badge.title")}>
          {t("alds.ref.badge")}
        </span>
        <span className={`alds-badge r-${r.reconstruction}`} title={REF_STATUS[r.reconstruction].title}>
          {REF_STATUS[r.reconstruction].label}
        </span>
      </span>
      <div className="dim alds-ref-meta">
        {t("alds.ref.by")}{" "}
        <Out href={r.creator.url} title={r.creator.url}>
          @{r.creator.handle}
        </Out>{" "}
        · {r.categories.map((c) => CAT_LABEL[c] ?? c).join(" · ")}
      </div>
      <div className="alds-ref-note">{r.note}</div>
      <div className="dim alds-ref-line">
        <span className="alds-ref-k">{t("alds.ref.techniques")}</span> {r.techniques.join(" · ")}
      </div>
      <div className="dim alds-ref-line">
        <span className="alds-ref-k">{t("alds.ref.uses")}</span> {r.applications.join(" · ")}
      </div>
      {r.informs && (
        <div className="alds-ref-line">
          <span className="alds-ref-k">{t("alds.ref.informs")}</span> {PILOT_LABEL[r.informs] ?? r.informs}
        </div>
      )}
      {covered.length > 0 && (
        <div className="alds-ref-line">
          <span className="alds-ref-k">{t("alds.ref.coveredBy")}</span> {covered.join(", ")}
        </div>
      )}
      {r.limitations.length > 0 && (
        <div className="alds-ref-flags">
          {r.limitations.map((l) => (
            <span key={l} className="alds-ref-flag" title={REF_LIMITATION[l] ?? l}>
              {l}
            </span>
          ))}
        </div>
      )}
      <div className="alds-ref-links">
        <Out href={r.links.post} title={`${t("alds.ref.linkTitle")} ${r.links.post}`}>
          {t("alds.ref.post")} ↗
        </Out>
        {r.links.remake && (
          <Out href={r.links.remake} title={`${t("alds.ref.linkTitle")} ${r.links.remake}`}>
            {t("alds.ref.remake")} ↗
          </Out>
        )}
        <span className="dim">{r.prompt === "full" ? t("alds.ref.prompt.full") : t("alds.ref.prompt.partial")}</span>
      </div>
    </article>
  );
};

/** A filter dropdown. Module level, so a filter change re-renders it instead of remounting it (keeps focus). */
const Select: React.FC<{ label: string; value: string; set: (v: string) => void; options: { value: string; label: string }[] }> = ({ label, value, set, options }) => {
  const t = useT();
  return (
    <label className="alds-status-filter">
      <span className="dim">{label}</span>
      <select value={value} onChange={(e) => set(e.target.value)}>
        <option value="all">{t("alds.cat.all")}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
};

export const ReferencesPanel: React.FC = () => {
  const t = useT();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [status, setStatus] = useState("all");
  const [pilot, setPilot] = useState("all");
  const [prompt, setPrompt] = useState("all");
  const items = useMemo(() => searchReferences(REFERENCES, { query: q, category: cat, status, pilot, prompt }), [q, cat, status, pilot, prompt]);
  const counts = {
    n: REFERENCES.length,
    p: REFERENCES.filter((r) => r.reconstruction === "pilot-candidate").length,
    c: REFERENCES.filter((r) => r.reconstruction === "covered").length,
    commit: REF_SOURCE.commit.slice(0, 7),
  };
  return (
    <div className="alds-refs">
      <div className="alds-note alds-ref-banner">
        {t("alds.ref.note")} {t("alds.ref.policy")}
      </div>
      <input className="alds-search" type="search" placeholder={t("alds.ref.search")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("alds.ref.search")} />
      <div className="alds-chips" role="group" aria-label={t("alds.filter.category")}>
        {[{ id: "all", label: t("alds.cat.all") }, ...REF_CATEGORIES].map((c) => (
          <button key={c.id} className={`alds-chip${cat === c.id ? " on" : ""}`} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      <Select label={t("alds.ref.filter.status")} value={status} set={setStatus} options={REF_STATUSES.map((s) => ({ value: s, label: REF_STATUS[s].label }))} />
      <Select label={t("alds.ref.filter.pilot")} value={pilot} set={setPilot} options={REF_PILOTS.map((p) => ({ value: p.id, label: p.label }))} />
      <Select
        label={t("alds.ref.filter.prompt")}
        value={prompt}
        set={setPrompt}
        options={[
          { value: "full", label: t("alds.ref.prompt.full") },
          { value: "partial", label: t("alds.ref.prompt.partial") },
        ]}
      />
      <div className="dim alds-note">
        {t("alds.ref.counts", counts)} · {t("alds.ref.shown", { n: items.length })}
      </div>
      <div className="alds-ref-list">{items.map((r) => <RefCard key={r.id} r={r} />)}</div>
      {!items.length && <div className="dim alds-note">{t("alds.ref.empty")}</div>}
    </div>
  );
};
