// The copy deck: every word the film adds, as it stood on aldreensoriano.com on the
// capture date (BRIEF.md, section 5). Film titles, types and labels are the site's.
export type Film = { id: string; title: string[]; type: string; label: string; meta: string; category: string };

/** Featured commercial work, in the site's order. */
export const FEATURED: Film[] = [
  {
    id: 'pistachio-cream-commercial',
    title: ['PISTACHIO CREAM', 'COMMERCIAL'],
    type: 'FACELESS FOOD COMMERCIAL',
    label: 'SELF-INITIATED CONCEPT · UNBRANDED PRODUCT',
    meta: '9:16 / 27 SEC',
    category: 'BRAND & PRODUCT COMMERCIALS',
  },
  {
    id: 'ginger-calamansi-refreshment',
    title: ['GINGER & CALAMANSI', 'REFRESHMENT'],
    type: 'AI PRESENTER VIDEO',
    label: 'SELF-INITIATED CONCEPT · AI-GENERATED PRESENTER',
    meta: '9:16 / 25 SEC',
    category: 'UGC & PRESENTER VIDEOS',
  },
  {
    id: 'shark-wandvac-product-demo',
    title: ['SHARK WANDVAC', 'PRODUCT DEMONSTRATION'],
    type: 'AI PRODUCT DEMONSTRATION',
    label: 'SPEC AD · NOT AFFILIATED WITH SHARK',
    meta: '9:16 / 19 SEC',
    category: 'BRAND & PRODUCT COMMERCIALS',
  },
];

/** The creative range: the site's four supporting categories and the films in each. */
export const RANGE: { name: string[]; count: string; films: string[] }[] = [
  { name: ['TRANSFORMATIONS'], count: '03 FILMS', films: ['five-steps-to-crunch', 'empty-lot-to-finished-home', 'bare-room-to-bedroom'] },
  {
    name: ['VISUAL', 'EXPLAINERS'],
    count: '05 FILMS',
    films: ['coffee-in-your-body', 'the-shortest-war', 'sleep-and-your-brain', 'the-night-the-wall-opened', 'what-if-lightning-strikes-you'],
  },
  { name: ['CREATIVE', 'STORYTELLING'], count: '02 FILMS', films: ['orange-cat-storm-rescue', 'the-kite-maker'] },
  { name: ['CREATIVE', 'CONTENT'], count: '01 FILM', films: ['excuse-me-the-talking-bottle'] },
];

/** The three stills of the cold open. The last one is the still on the studio's main screen. */
export const COLD_OPEN = ['the-kite-maker', 'ginger-calamansi-refreshment', 'pistachio-cream-commercial'] as const;

export const TOTAL_FILMS = 14;

export const END = {
  wordmark: 'ALDS',
  role: 'AI COMMERCIAL VIDEO SPECIALIST',
  line: 'For brand and product video projects',
  url: 'ALDREENSORIANO.COM',
} as const;

export const still = (id: string) => `stills/${id}.webp`;
