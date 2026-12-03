// ALDS brand profile editor: default (alds/config/brand.json) + per-client overrides, saved in
// this browser and with the project; reset per field or entirely.
import React, { useRef, useState } from "react";
import { useStore } from "../store";
import { useT } from "../i18n";
import { BRAND_COLOR_KEYS, BRAND_COLOR_LABELS, DEFAULT_BRAND, FONT_FAMILIES, brandOverrides, resolveBrand, type BrandKit } from "@alds/src/index";
import { EXAMPLE_PROFILES, deleteProfile, loadSavedProfiles, parseProfileFile, saveProfile, type BrandProfile } from "./profiles";
import { ImagePicker } from "./controls";

const TEXT_KEYS: { key: keyof BrandKit; label: string }[] = [
  { key: "name", label: "Brand name" },
  { key: "tagline", label: "Tagline" },
  { key: "cta", label: "Default CTA" },
  { key: "url", label: "URL" },
  { key: "handle", label: "Handle" },
];

export const BrandPanel: React.FC = () => {
  const t = useT();
  const project = useStore((s) => s.project);
  const setBrand = useStore((s) => s.setBrand);
  const commit = useStore((s) => s.commit);
  const [saved, setSaved] = useState<BrandProfile[]>(() => loadSavedProfiles());
  const fileRef = useRef<HTMLInputElement>(null);
  const lastBegin = useRef(0);

  const brand = resolveBrand(project.brand as Partial<BrandKit>);
  const overrides = brandOverrides(brand);
  const profileName = project.brandProfile;
  const isSaved = !!profileName && saved.some((p) => p.name === profileName);
  const begin = () => {
    const now = Date.now();
    if (now - lastBegin.current > 800) commit();
    lastBegin.current = now;
  };
  const set = (key: keyof BrandKit, value: unknown) => {
    const next = brandOverrides({ ...brand, [key]: value });
    setBrand(next as Record<string, unknown>, profileName);
  };
  const apply = (p: BrandProfile | null) => {
    commit();
    setBrand(p ? (p.overrides as Record<string, unknown>) : undefined, p?.name);
  };
  const overridden = (k: keyof BrandKit) => k in overrides;
  const ResetBtn: React.FC<{ k: keyof BrandKit }> = ({ k }) =>
    overridden(k) ? (
      <button
        className="mini"
        title={t("alds.brand.resetField")}
        onClick={(e) => {
          e.preventDefault();
          begin();
          set(k, DEFAULT_BRAND[k]);
        }}
      >
        ↺
      </button>
    ) : null;

  const all = [...EXAMPLE_PROFILES, ...saved];
  return (
    <div className="alds-brand">
      <label className="prop-row">
        <span className="prop-label">{t("alds.brand.profile")}</span>
        <span className="prop-ctl">
          <select
            value={profileName && all.some((p) => p.name === profileName) ? profileName : Object.keys(overrides).length ? "__custom" : "__default"}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "__default") apply(null);
              else if (v !== "__custom") apply(all.find((p) => p.name === v) ?? null);
            }}
          >
            <option value="__default">{t("alds.brand.default")}</option>
            {Object.keys(overrides).length > 0 && !all.some((p) => p.name === profileName) && <option value="__custom">{profileName || t("alds.brand.unsaved")}</option>}
            <optgroup label={t("alds.brand.examples")}>
              {EXAMPLE_PROFILES.map((p) => (
                <option key={p.name} value={p.name}>{p.name}</option>
              ))}
            </optgroup>
            {saved.length > 0 && (
              <optgroup label={t("alds.brand.saved")}>
                {saved.map((p) => (
                  <option key={p.name} value={p.name}>{p.name}</option>
                ))}
              </optgroup>
            )}
          </select>
        </span>
      </label>
      <div className="dim alds-note">{t("alds.brand.overrides", { n: Object.keys(overrides).length })}</div>

      <div className="sec-title">{t("alds.brand.identity")}</div>
      {TEXT_KEYS.map(({ key, label }) => (
        <label className="prop-row" key={key}>
          <span className="prop-label">{label}</span>
          <span className="prop-ctl ctl-row">
            <input type="text" value={String(brand[key])} onFocus={begin} onChange={(e) => set(key, e.target.value)} />
            <ResetBtn k={key} />
          </span>
        </label>
      ))}
      <div className="prop-row">
        <span className="prop-label">Logo</span>
        <span className="prop-ctl ctl-row">
          <ImagePicker value={brand.logo} onBegin={begin} onChange={(v) => set("logo", v)} />
          <ResetBtn k="logo" />
        </span>
      </div>

      <div className="sec-title">{t("alds.brand.colors")}</div>
      {BRAND_COLOR_KEYS.map((k) => (
        <label className="prop-row" key={k}>
          <span className="prop-label">{BRAND_COLOR_LABELS[k]}</span>
          <span className="prop-ctl ctl-row">
            <input type="color" value={brand[k]} onFocus={begin} onChange={(e) => set(k, e.target.value)} />
            <input
              type="text"
              className="color-text"
              value={brand[k]}
              onFocus={begin}
              onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && set(k, e.target.value)}
            />
            <ResetBtn k={k} />
          </span>
        </label>
      ))}

      <div className="sec-title">{t("alds.brand.type")}</div>
      {(["displayFont", "bodyFont", "monoFont"] as const).map((k) => (
        <label className="prop-row" key={k}>
          <span className="prop-label">{k === "displayFont" ? "Display" : k === "bodyFont" ? "Body" : "Labels (mono)"}</span>
          <span className="prop-ctl ctl-row">
            <select value={brand[k]} onFocus={begin} onChange={(e) => set(k, e.target.value)} style={{ fontFamily: `"${brand[k]}"` }}>
              {FONT_FAMILIES.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
            <ResetBtn k={k} />
          </span>
        </label>
      ))}
      <label className="prop-row">
        <span className="prop-label">{t("alds.brand.radius")}</span>
        <span className="prop-ctl ctl-row">
          <input type="range" min={0} max={60} step={1} value={brand.radius} onPointerDown={begin} onChange={(e) => set("radius", Number(e.target.value))} />
          <span className="slider-val">{brand.radius}px</span>
          <ResetBtn k="radius" />
        </span>
      </label>
      <label className="prop-row">
        <span className="prop-label">{t("alds.brand.grain")}</span>
        <span className="prop-ctl ctl-row">
          <input type="range" min={0} max={0.2} step={0.01} value={brand.grain} onPointerDown={begin} onChange={(e) => set("grain", Number(e.target.value))} />
          <span className="slider-val">{brand.grain.toFixed(2)}</span>
          <ResetBtn k="grain" />
        </span>
      </label>

      <div className="alds-actions">
        <button
          className="btn"
          onClick={() => {
            const name = window.prompt(t("alds.brand.saveAsPrompt"), profileName && !EXAMPLE_PROFILES.some((p) => p.name === profileName) ? profileName : brand.name);
            if (!name?.trim()) return;
            saveProfile(name.trim(), overrides);
            setSaved(loadSavedProfiles());
            setBrand(overrides as Record<string, unknown>, name.trim());
          }}
        >
          {isSaved ? t("alds.brand.update") : t("alds.brand.saveAs")}
        </button>
        <button className="btn" disabled={!Object.keys(overrides).length} onClick={() => window.confirm(t("alds.brand.resetConfirm")) && apply(null)}>
          {t("alds.brand.reset")}
        </button>
        {isSaved && (
          <button
            className="btn danger"
            onClick={() => {
              if (!window.confirm(t("alds.brand.deleteConfirm", { name: profileName! }))) return;
              deleteProfile(profileName!);
              setSaved(loadSavedProfiles());
              setBrand(overrides as Record<string, unknown>, undefined);
            }}
          >
            {t("alds.brand.delete")}
          </button>
        )}
        <button
          className="btn"
          onClick={() => {
            const blob = new Blob([JSON.stringify({ name: profileName || brand.name, overrides }, null, 2)], { type: "application/json" });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = `${(profileName || brand.name).replace(/[^\w-]+/g, "-")}.brand.json`;
            a.click();
            URL.revokeObjectURL(a.href);
          }}
        >
          {t("alds.brand.export")}
        </button>
        <button className="btn" onClick={() => fileRef.current?.click()}>
          {t("alds.brand.import")}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            f.text().then((text) => {
              try {
                const p = parseProfileFile(text, f.name.replace(/\.brand\.json$|\.json$/, ""));
                saveProfile(p.name, p.overrides);
                setSaved(loadSavedProfiles());
                apply(p);
              } catch {
                window.alert(t("alds.brand.importInvalid"));
              }
            });
          }}
        />
      </div>
      <div className="dim alds-note">{t("alds.brand.localNote")}</div>
    </div>
  );
};
