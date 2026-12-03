import { useEffect, useState } from "react";
import { cancelRender, continueRender, delayRender, getRemotionEnvironment, staticFile } from "remotion";

/**
 * Bundled OFL fonts (alds/public/fonts, see LICENSES.md there). Loaded through the FontFace
 * API behind delayRender, so neither the Workbench preview nor a CLI render ever paints a
 * fallback face. Paths are relative to the Workbench public/ folder (alds/ is linked in by
 * workbench/scripts/gen-index.mjs).
 */
export const FONT_FILES: { family: string; file: string; weight: string; style?: string }[] = [
  { family: "Inter", file: "Inter-Variable.woff2", weight: "100 900" },
  { family: "Space Grotesk", file: "SpaceGrotesk-Variable.woff2", weight: "300 700" },
  { family: "Playfair Display", file: "PlayfairDisplay-Variable.woff2", weight: "400 900" },
  { family: "Playfair Display", file: "PlayfairDisplay-Italic-Variable.woff2", weight: "400 900", style: "italic" },
  { family: "Anton", file: "Anton-Regular.woff2", weight: "400" },
  { family: "JetBrains Mono", file: "JetBrainsMono-Variable.woff2", weight: "100 800" },
  { family: "Montserrat", file: "Montserrat-Variable.woff2", weight: "100 900" },
];

export const FONT_FAMILIES = [...new Set(FONT_FILES.map((f) => f.family))];

const FALLBACK: Record<string, string> = {
  "Playfair Display": "Georgia, 'Times New Roman', serif",
  "JetBrains Mono": "ui-monospace, Menlo, monospace",
};

/** CSS font-family stack for a bundled family name (unknown names fall back to system sans). */
export const fontStack = (family: string | undefined) =>
  `"${family || "Inter"}", ${FALLBACK[family ?? ""] ?? "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif"}`;

const ATTEMPTS = 3;
const ATTEMPT_TIMEOUT_MS = 10000;
/** How long a render waits for a bundled font, or for an image it holds a frame for (mask images). */
export const ASSET_TIMEOUT_MS = (ATTEMPTS + 1) * ATTEMPT_TIMEOUT_MS;

/** One FontFace load raced against a timeout. A stalled fetch is retried with a fresh FontFace and a
 *  cache-busting query (re-calling load() on a stalled face would return the same pending promise). */
const loadOnce = (f: (typeof FONT_FILES)[number], attempt: number) => {
  const url = staticFile(`alds/fonts/${f.file}`) + (attempt ? `?retry=${attempt}` : "");
  const face = new FontFace(f.family, `url(${url}) format("woff2")`, { weight: f.weight, style: f.style ?? "normal" });
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    face.load().then(() => face),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`timed out after ${ATTEMPT_TIMEOUT_MS} ms`)), ATTEMPT_TIMEOUT_MS);
    }),
  ]).finally(() => clearTimeout(timer));
};

const loadWithRetry = async (f: (typeof FONT_FILES)[number]) => {
  let last: unknown;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    try {
      document.fonts.add(await loadOnce(f, attempt));
      return;
    } catch (err) {
      last = err;
    }
  }
  throw new Error(`ALDS font ${f.family} ${f.style ?? "normal"} failed to load: ${last}`);
};

let fontsPromise: Promise<void> | null = null;
let fontsReady = false;
/** Starts loading every bundled face once per page (browser only). */
export const loadAldsFonts = () => {
  if (typeof document === "undefined" || typeof FontFace === "undefined") return Promise.resolve();
  fontsPromise ??= Promise.all(FONT_FILES.map(loadWithRetry)).then(() => {
    fontsReady = true;
  });
  return fontsPromise;
};

/**
 * Hold the current frame until the bundled fonts are ready. The delayRender handle is created
 * inside the component, never at module scope: the Remotion bundle evaluates a second copy of its
 * delay-render module (a dependency ships its own entry), which resets the global handle list and
 * would orphan a module-level handle until its timeout cancels a long render.
 * A render that cannot load a font is cancelled (no export in a fallback face); the live preview
 * falls back and logs a warning.
 */
export const useAldsFonts = () => {
  const [handle] = useState(() => (fontsReady || typeof document === "undefined" ? null : delayRender("ALDS fonts", { timeoutInMilliseconds: ASSET_TIMEOUT_MS })));
  useEffect(() => {
    if (handle === null) return;
    loadAldsFonts()
      .then(() => continueRender(handle))
      .catch((err) => {
        if (getRemotionEnvironment().isRendering) cancelRender(err);
        else {
          console.warn(String(err));
          continueRender(handle);
        }
      });
  }, [handle]);
};
