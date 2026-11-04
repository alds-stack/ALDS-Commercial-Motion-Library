// ALDS inspector controls: a local-only image picker (with upload to workbench/public/uploads)
// and a brand-token colour picker. Used by the clip inspector and the brand panel.
import React, { useEffect, useRef, useState } from "react";
import { MEDIA_ITEMS } from "../mediaManifest";
import { BRAND_COLOR_KEYS, BRAND_COLOR_LABELS, isLocalAsset, resolveColor, type BrandKit } from "@alds/src/index";
import { useT } from "../i18n";

let uploadsCache: string[] | null = null;
const listeners = new Set<(l: string[]) => void>();
const refreshUploads = async () => {
  try {
    const r = await fetch("/api/alds/uploads");
    if (!r.ok) return;
    uploadsCache = (await r.json()).files ?? [];
    listeners.forEach((fn) => fn(uploadsCache!));
  } catch {
    /* no dev server (static build): uploads unavailable */
  }
};

const useUploads = () => {
  const [list, setList] = useState<string[]>(uploadsCache ?? []);
  useEffect(() => {
    listeners.add(setList);
    if (!uploadsCache) void refreshUploads();
    return () => {
      listeners.delete(setList);
    };
  }, []);
  return list;
};

/** POST a file to the local dev server; resolves to its public/ path. */
export const uploadImage = async (file: File): Promise<string> => {
  const r = await fetch(`/api/alds/upload?name=${encodeURIComponent(file.name)}`, {
    method: "POST",
    headers: { "X-ALDS-Upload": "1", "Content-Type": "application/octet-stream" },
    body: file,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.path) throw new Error(j.error ?? `upload failed (${r.status})`);
  await refreshUploads();
  return j.path as string;
};

const IMAGES = MEDIA_ITEMS.filter((m) => m.kind === "image").map((m) => m.file);

export const ImagePicker: React.FC<{ value: string; onChange: (v: string) => void; onBegin: () => void }> = ({ value, onChange, onBegin }) => {
  const t = useT();
  const uploads = useUploads();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const options = [...new Set([...uploads, ...IMAGES.filter((f) => f.startsWith("alds/")), ...IMAGES.filter((f) => !f.startsWith("alds/"))])];
  const local = !value || isLocalAsset(value);
  return (
    <span className="alds-img">
      <span className="alds-img-row">
        <span className="alds-img-thumb">{value && local ? <img src={`/${value}`} alt="" /> : <span className="dim">—</span>}</span>
        <select
          value={options.includes(value) ? value : ""}
          onFocus={onBegin}
          onChange={(e) => onChange(e.target.value)}
          title={t("alds.img.choose")}
        >
          <option value="">{value && !options.includes(value) ? value : t("alds.img.none")}</option>
          {uploads.length > 0 && (
            <optgroup label={t("alds.img.uploads")}>
              {uploads.map((f) => (
                <option key={f} value={f}>{f.replace(/^uploads\//, "")}</option>
              ))}
            </optgroup>
          )}
          <optgroup label={t("alds.img.library")}>
            {options.filter((f) => !uploads.includes(f)).map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </optgroup>
        </select>
      </span>
      <span className="alds-img-row">
        <button
          className="mini"
          disabled={busy}
          onClick={(e) => {
            e.preventDefault();
            fileRef.current?.click();
          }}
        >
          {busy ? t("alds.img.uploading") : t("alds.img.upload")}
        </button>
        {value && (
          <button
            className="mini"
            onClick={(e) => {
              e.preventDefault();
              onBegin();
              onChange("");
            }}
          >
            {t("alds.img.clear")}
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
          style={{ display: "none" }}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setBusy(true);
            setErr(null);
            try {
              const path = await uploadImage(f);
              onBegin();
              onChange(path);
            } catch (x) {
              setErr(x instanceof Error ? x.message : String(x));
            } finally {
              setBusy(false);
            }
          }}
        />
      </span>
      {!local && <span className="alds-warn">{t("alds.img.localOnly")}</span>}
      {err && <span className="alds-warn">{err}</span>}
    </span>
  );
};

export const BrandColorPicker: React.FC<{ value: string; brand: BrandKit; onChange: (v: string) => void; onBegin: () => void }> = ({
  value,
  brand,
  onChange,
  onBegin,
}) => {
  const t = useT();
  const token = (BRAND_COLOR_KEYS as readonly string[]).includes(value);
  const shown = resolveColor(value, brand);
  return (
    <span className="ctl-row">
      <span className="alds-swatch" style={{ background: shown }} />
      <select value={token ? value : "custom"} onFocus={onBegin} onChange={(e) => onChange(e.target.value === "custom" ? shown : e.target.value)}>
        {BRAND_COLOR_KEYS.map((k) => (
          <option key={k} value={k}>
            {t("alds.brandToken")}: {BRAND_COLOR_LABELS[k]}
          </option>
        ))}
        <option value="custom">{t("alds.customColor")}</option>
      </select>
      {!token && <input type="color" value={shown} onFocus={onBegin} onChange={(e) => onChange(e.target.value)} />}
    </span>
  );
};
