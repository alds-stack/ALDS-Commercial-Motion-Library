import type React from 'react';
import { useEffect, useState } from 'react';
import { continueRender, delayRender, staticFile, useVideoConfig } from 'remotion';

/**
 * AIZERO design tokens, read from aizero.pages.dev (site.css custom properties
 * and computed styles). Every colour, font and grid in the film comes from here.
 */
export const AZ = {
  bg: '#050505',
  text: '#f7f7f5',
  muted: '#b2bdb8',
  accent: '#20d6c7',
  soft: '#8af3e8',
  darkGrid: 'rgba(97,153,135,0.14)',
  lightBg: '#f7f7f5',
  ink: '#111614',
  lightMuted: '#505b55',
  lightAccent: '#08796d',
  lightGrid: 'rgba(57,103,82,0.1)',
} as const;

export const FONT = {
  display: '"Bebas Neue", Montserrat, sans-serif', // titles, uppercase
  sans: 'Inter, Montserrat, sans-serif', // captions and lines
  heavy: 'Montserrat, sans-serif', // giant letters in the Angle Zero shot
} as const;

/** The site's 64px grid. `ox` centres the columns for the frame width (28 for 1080, 32 for 1920). */
export const gridBg = (bg: string, line: string, ox = 28, oy = 0): React.CSSProperties => ({
  backgroundColor: bg,
  backgroundImage: `linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(${line} 1px, transparent 1px)`,
  backgroundSize: '64px 64px',
  backgroundPosition: `${ox}px ${oy}px`,
});

// 9:16 is the main format. TikTok covers about the top 150 px, the bottom 420 px
// and a column on the right, so key content stays inside y 200–1340.
export const SAFE_V = { top: 200, bottom: 1340, cx: 540, cy: 770 } as const;

export const useFormat = () => {
  const { width, height } = useVideoConfig();
  return { W: width, H: height, V: height > width };
};

// ---- the site's own fonts (all SIL OFL), self-hosted in public/fonts ----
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
    ).then(() => undefined);
  }
  return fontsReady;
};

/** Holds the render until the fonts are in, so no frame is drawn with a fallback face. */
export const useSiteFonts = (): boolean => {
  const [handle] = useState(() => delayRender('aizero fonts', { timeoutInMilliseconds: 60000 }));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    loadSiteFonts()
      .then(() => {
        if (live) setReady(true);
      })
      .finally(() => continueRender(handle));
    return () => {
      live = false;
    };
  }, [handle]);
  return ready;
};
