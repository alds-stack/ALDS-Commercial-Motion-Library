import { useEffect, useState } from 'react';
import { continueRender, delayRender, staticFile, useVideoConfig } from 'remotion';

/**
 * AIZERO design tokens, read from aizero.pages.dev (site.css custom properties
 * and computed styles, 2026-11-17). Every colour, font and grid in the film
 * comes from here, so the promo stays in the product's own visual language.
 */
export const AZ = {
  // dark sections (hero, workflow, final CTA, footer)
  bg: '#050505', // html background
  surface: '#111414', // --az-surface
  text: '#f7f7f5', // --az-text
  muted: '#b2bdb8', // --az-muted
  accent: '#20d6c7', // --az-accent (teal: CTA buttons, hero line 2)
  accentSoft: '#8af3e8', // --az-accent-soft
  darkGrid: 'rgba(97,153,135,0.14)', // hero grid line
  // light sections (affi-zero, pricing, start-here, resources)
  lightBg: '#f7f7f5',
  lightInk: '#111614', // h2 / card titles on light
  lightMuted: '#505b55', // .start-tabs a
  lightAccent: '#08796d', // h2 <em> on light
  lightGrid: 'rgba(57,103,82,0.1)',
  // shadow tint (near-black green, matches the dark surfaces)
  shadowRgb: '5,15,12',
} as const;

// Montserrat is second in every stack: Inter / Bebas Neue have no ₱ glyph, and
// the site itself sets prices in Montserrat.
export const FONT = {
  display: '"Bebas Neue", Montserrat, sans-serif', // section headings, uppercase
  sans: 'Inter, Montserrat, sans-serif', // body, captions, kickers
  brand: 'Montserrat, sans-serif', // AIZERO wordmark (800), card titles
} as const;

/** The site's 64px section grid. Lines sit at x = 32 + 64k (centred background)
 * and y = 64k from each section top. `oy` shifts the rows (pricing starts at +1). */
export const gridBg = (bg: string, line: string, oy = 0) => ({
  backgroundColor: bg,
  backgroundImage: `linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(${line} 1px, transparent 1px)`,
  backgroundSize: '64px 64px, 64px 64px',
  backgroundPosition: `32px ${oy}px, 32px ${oy}px`,
});
export const DARK_GRID = gridBg(AZ.bg, AZ.darkGrid);
export const LIGHT_GRID = gridBg(AZ.lightBg, AZ.lightGrid);

// ---- output format ----------------------------------------------------------
// The film renders as 16:9 (AiflPromo, 1920×1080) and 9:16 (AiflPromoVertical,
// 1080×1920). Scenes pick camera keys / overlay layouts with `V`.
// TikTok's own UI covers roughly the top 150 px, the bottom ~420 px (caption,
// handle, sound) and a right-hand icon column; vertical layouts keep key content
// inside y ≈ 200–1340 and captions just above the bottom UI.
export const useFormat = () => {
  const { width, height } = useVideoConfig();
  return { W: width, H: height, V: height > width };
};
export const V_CAPTION_BOTTOM = 470; // caption pill's bottom edge sits at y = 1450

// ---- self-hosted site fonts (all SIL OFL) ----
// One shared load per page; every text-bearing component holds a delayRender
// until it resolves (the documented component-level pattern), so no frame is
// captured with fallback fonts — in the film render and in workbench exports.
const FACES: [string, string, string][] = [
  ['Bebas Neue', 'fonts/bebas-neue-regular.woff2', '400'],
  ['Inter', 'fonts/inter-latin-variable.woff2', '300 800'],
  ['Montserrat', 'fonts/montserrat-variable.woff2', '100 900'],
];
let fontsReady: Promise<void> | null = null;
export const loadSiteFonts = (): Promise<void> => {
  if (!fontsReady) {
    fontsReady = Promise.all(
      FACES.map(([family, file, weight]) => {
        const face = new FontFace(family, `url(${staticFile(file)}) format('woff2')`, { weight });
        document.fonts.add(face);
        return face.load();
      }),
    )
      .then(() => undefined)
      .catch((err) => console.error('font load failed', err));
  }
  return fontsReady;
};
export const useSiteFonts = () => {
  const [handle] = useState(() => delayRender('aizero fonts', { timeoutInMilliseconds: 60000, retries: 1 }));
  useEffect(() => {
    let live = true;
    loadSiteFonts().then(() => { if (live) continueRender(handle); });
    return () => { live = false; continueRender(handle); };
  }, [handle]);
};
