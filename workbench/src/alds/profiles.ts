// ALDS brand profiles: the default comes from alds/config/brand.json; client profiles store only
// their overrides. Example clients ship in alds/config/clients/; the user's own clients are saved
// in this browser's localStorage and can be exported / imported as JSON.
import tessel from "@alds/config/clients/tessel-goods.json";
import kilo from "@alds/config/clients/kilo-labs.json";
import foamwell from "@alds/config/clients/foamwell.json";
import querra from "@alds/config/clients/querra.json";
import wavelet from "@alds/config/clients/wavelet.json";
import { brandOverrides, type BrandKit } from "@alds/src/index";

export interface BrandProfile {
  name: string;
  overrides: Partial<BrandKit>;
  builtin?: boolean;
}

const KEY = "alds-brand-profiles-v1";

export const EXAMPLE_PROFILES: BrandProfile[] = [tessel, kilo, foamwell, querra, wavelet].map((p) => ({
  name: p.name,
  overrides: brandOverrides(p.overrides as Partial<BrandKit>),
  builtin: true,
}));

export const loadSavedProfiles = (): BrandProfile[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((p) => p && typeof p.name === "string" && p.overrides && typeof p.overrides === "object")
      .map((p) => ({ name: String(p.name).slice(0, 60), overrides: brandOverrides(p.overrides) }));
  } catch {
    return [];
  }
};

const write = (list: BrandProfile[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.map(({ name, overrides }) => ({ name, overrides }))));
  } catch {
    /* storage full / private mode: profiles last for this session only */
  }
};

export const saveProfile = (name: string, overrides: Partial<BrandKit>) => {
  const list = loadSavedProfiles().filter((p) => p.name !== name);
  list.push({ name, overrides: brandOverrides(overrides) });
  write(list.sort((a, b) => a.name.localeCompare(b.name)));
};

export const deleteProfile = (name: string) => write(loadSavedProfiles().filter((p) => p.name !== name));

/** Parse an exported profile file ({ name, overrides } or a bare overrides object). */
export const parseProfileFile = (text: string, fallbackName: string): BrandProfile => {
  const data = JSON.parse(text);
  if (!data || typeof data !== "object") throw new Error("not a brand profile");
  const overrides = "overrides" in data ? data.overrides : data;
  const name = typeof data.name === "string" && "overrides" in data ? data.name : fallbackName;
  return { name: name.slice(0, 60), overrides: brandOverrides(overrides) };
};
