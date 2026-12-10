import { useEffect, useState } from 'react';
import { continueRender, delayRender, staticFile } from 'remotion';

/**
 * Design tokens read from aldreensoriano.com (computed styles, phone layout).
 * Every colour and font in the film comes from here.
 */
export const AS = {
  bg: '#000000',
  text: '#ffffff',
  muted: '#999999',
  soft: '#aaaaaa',
  accent: '#2baeb0',
  line: 'rgba(255,255,255,0.16)',
} as const;

export const FONT = {
  display: 'Montserrat, sans-serif', // headings: weight 800, uppercase
  sans: 'Inter, sans-serif', // lines and labels
} as const;

export const W = 1080;
export const H = 1920;

// TikTok and Reels cover about the top 150 px, the bottom 420 px and a column on the
// right, so text that has to be read stays inside y 200–1340 and left of x 930.
export const SAFE = { top: 200, bottom: 1340, left: 64, right: 930, cx: 540, cy: 770 } as const;

// ---- the site's own fonts (both SIL OFL), self-hosted in public/fonts ----
const FACES: [string, string, string][] = [
  ['Inter', 'fonts/Inter-Variable.woff2', '100 900'],
  ['Montserrat', 'fonts/Montserrat-Variable.woff2', '100 900'],
];
let fontsReady: Promise<void> | null = null;
const loadSiteFonts = (): Promise<void> => {
  if (!fontsReady) {
    fontsReady = Promise.all(
      FACES.map(([family, file, weight]) => {
        const face = new FontFace(family, `url(${staticFile(file)}) format('woff2')`, { weight });
        (document.fonts as unknown as { add: (f: FontFace) => void }).add(face);
        return face.load();
      }),
    ).then(() => undefined);
  }
  return fontsReady;
};

/** Holds the render until the fonts are in, so no frame is drawn with a fallback face. */
export const useSiteFonts = (): boolean => {
  const [handle] = useState(() => delayRender('site fonts', { timeoutInMilliseconds: 60000 }));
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
