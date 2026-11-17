// Capture aizero.pages.dev into the Ink Press texture set (2x pages, transparent
// element slices, 4x hero card, layout.json in region-local CSS px).
// Usage: node scripts/capture-aizero.cjs   (run from the project root; needs playwright)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL = 'https://aizero.pages.dev/';
const OUT = path.resolve(__dirname, '../public/textures/live');
const LAYOUT = path.resolve(__dirname, '../src/aifl/live-layout.json');
const W = 1920;

// page regions (full-page CSS y ranges) — one texture each
const REGIONS = {
  hero: [0, 1080],
  affizero: [1080, 1770],
  pricing: [1728, 2940],
  starthere: [2940, 3950],
  workflow: [5100, 6135],
  getstarted: [6859, 7938],
};

const FREEZE_CSS = `
  *, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }
  .reveal { opacity: 1 !important; transform: none !important; }
`;
const HIDE_HEADER = `header.animated-top-dock-wrapper { visibility: hidden !important; }`;
const TRANSPARENT = `html, body, section, main, footer, .light-section, [class*="az-theme"], .final-cta-panel-wrap { background: transparent !important; background-image: none !important; }`;

async function open(dpr, extraCss = '') {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: W, height: 1080 }, deviceScaleFactor: dpr });
  await p.goto(URL, { waitUntil: 'networkidle' });
  // walk the page so lazy images / reveal observers fire
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 700) { await p.evaluate((yy) => window.scrollTo(0, yy), y); await p.waitForTimeout(120); }
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.addStyleTag({ content: FREEZE_CSS + extraCss });
  await p.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))); });
  await p.waitForTimeout(500);
  return { b, p };
}

const shotRegion = (p, name, file) => {
  const [y0, y1] = REGIONS[name];
  return p.screenshot({ path: path.join(OUT, file), fullPage: true, clip: { x: 0, y: y0, width: W, height: y1 - y0 } });
};

// selectors for every element we animate
const SEL = {
  pricingCards: '#pricing article.affi-offer',
  affiH2: '#affi-zero h2',
  affiP: '#affi-zero .intro-layout > div > p',
  affiLi: '#affi-zero ol.benefit-list > li',
  affiOl: '#affi-zero ol.benefit-list',
  startCards: '#start-here a.start-card',
  workflowTabs: '#workflow .workflow-tab',
  workflowPanel: '#workflow [role=tabpanel]',
  toolOptions: '#get-started label.tool-option',
  downloadBtn: '#get-started button.az-button--primary',
  affiBtn: '#pricing article.affi-offer--featured a.affi-button',
  nav: 'header.animated-top-dock-wrapper nav',
};

async function boxes(p) {
  return p.evaluate((SEL) => {
    const bb = (e) => { const r = e.getBoundingClientRect(); return { x: +r.left.toFixed(2), y: +(r.top + scrollY).toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2), r: parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0 }; };
    const out = {};
    for (const [k, s] of Object.entries(SEL)) out[k] = [...document.querySelectorAll(s)].map(bb);
    // start-here tab links + "See the steps" pill inside card 2
    const tabs = [...document.querySelectorAll('#start-here a[href^="#"]')].filter((a) => !a.classList.contains('start-card') && a.getBoundingClientRect().width < 120);
    out.startTabs = tabs.map(bb);
    out.startTabRow = [bb(tabs[0].parentElement)];
    const card2 = document.querySelectorAll('#start-here a.start-card')[1];
    const pill = [...card2.querySelectorAll('*')].find((e) => e.children.length === 0 && e.textContent.trim() === 'See the steps');
    out.seeSteps = [bb(pill.closest('span,div,p') || pill)];
    // h2 line 2 (<em>) to split the heading into two written lines
    out.affiEm = [bb(document.querySelector('#affi-zero h2 em'))];
    const em = getComputedStyle(document.querySelector('#affi-zero h2 em'));
    const sec = getComputedStyle(document.querySelector('#affi-zero'));
    const hero = getComputedStyle(document.querySelector('#home'));
    out.tokens = { lightBg: sec.backgroundColor, lightGrid: sec.backgroundImage, lightGridSize: sec.backgroundSize, lightEm: em.color, heroGrid: hero.backgroundImage, heroGridSize: hero.backgroundSize, heroBg: getComputedStyle(document.documentElement).backgroundColor };
    return out;
  }, SEL);
}

// element slices with transparent surroundings (section paint removed)
async function slices(p, dpr, list) {
  await p.addStyleTag({ content: TRANSPARENT });
  for (const [sel, idx, file] of list) {
    const el = (await p.$$(sel))[idx];
    await el.screenshot({ path: path.join(OUT, file), omitBackground: true });
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));

  // ---- 2x pass: full textures + geometry ----
  let { b, p } = await open(2, HIDE_HEADER);
  const B = await boxes(p);
  for (const name of Object.keys(REGIONS)) await shotRegion(p, name, `${name}-full.png`);
  // empty variants (layout preserved via visibility)
  // descendants too: the active workflow tab's dot sets its own visibility
  const hide = async (sels) => p.addStyleTag({ content: sels.map((s) => `${s}, ${s} * { visibility: hidden !important; }`).join('\n') });
  await hide([SEL.startCards]);
  await shotRegion(p, 'starthere', 'starthere-empty.png');
  await hide([SEL.workflowTabs]);
  await shotRegion(p, 'workflow', 'workflow-empty.png');
  await hide([SEL.toolOptions]);
  await shotRegion(p, 'getstarted', 'getstarted-empty.png');
  await hide([SEL.affiH2, SEL.affiP, SEL.affiLi]);
  await shotRegion(p, 'affizero', 'affizero-empty.png');
  await hide([SEL.pricingCards]);
  await shotRegion(p, 'pricing', 'pricing-empty.png');
  await b.close();

  // ---- 2x pass: transparent slices ----
  ({ b, p } = await open(2, HIDE_HEADER));
  // start-here tab row in its two real states (scroll-spy: Free tools / Workflow active)
  const tabRow = await p.$('#start-here a[href="#workflow"]:not(.start-card)');
  await slices(p, 2, [
    ['#pricing article.affi-offer', 0, 'offer-free.png'],
    ['#pricing article.affi-offer', 1, 'offer-affi.png'],
    ['#pricing article.affi-offer', 2, 'offer-coach.png'],
    [SEL.affiBtn, 0, 'btn-affi.png'],
    [SEL.affiH2, 0, 'affi-h2.png'],
    [SEL.affiP, 0, 'affi-p1.png'],
    [SEL.affiP, 1, 'affi-p2.png'],
    [SEL.startCards, 0, 'start1.png'],
    [SEL.startCards, 1, 'start2.png'],
    [SEL.startCards, 2, 'start3.png'],
    [SEL.workflowTabs, 0, 'wtab1.png'],
    [SEL.workflowTabs, 1, 'wtab2.png'],
    [SEL.workflowTabs, 2, 'wtab3.png'],
    [SEL.workflowTabs, 3, 'wtab4.png'],
    [SEL.workflowTabs, 4, 'wtab5.png'],
    [SEL.toolOptions, 0, 'opt1.png'],
    [SEL.toolOptions, 1, 'opt2.png'],
    [SEL.toolOptions, 2, 'opt3.png'],
    [SEL.downloadBtn, 0, 'btn-download.png'],
  ]);
  // numbered steps: the "1." markers sit left of each <li> box, so clip from the <ol> edge
  const ol = B.affiOl[0];
  for (const [i, li] of B.affiLi.entries()) {
    await p.screenshot({ path: path.join(OUT, `affi-li${i + 1}.png`), fullPage: true, omitBackground: true, clip: { x: ol.x, y: li.y, width: ol.w, height: li.h } });
  }
  const rowEl = await tabRow.evaluateHandle((a) => a.parentElement);
  await rowEl.asElement().screenshot({ path: path.join(OUT, 'tabs-free.png'), omitBackground: true });
  // The tabs have no active style, only :hover. Pointer hover does not stick in the
  // frozen capture, so apply the site's own hover declarations verbatim (site.css):
  //   .start-tabs a:hover { color: #08796d }
  //   .start-card:hover .start-card-label { background: #27352d }
  await p.addStyleTag({ content: `.start-tabs a[href="#workflow"] { color: #08796d !important; }` });
  await rowEl.asElement().screenshot({ path: path.join(OUT, 'tabs-workflow.png'), omitBackground: true });
  const card2 = (await p.$$(SEL.startCards))[1];
  await p.addStyleTag({ content: `#start-here a.start-card[href="#workflow"] .start-card-label { background: #27352d !important; }` });
  await card2.screenshot({ path: path.join(OUT, 'start2-hover.png'), omitBackground: true });
  // workflow panel for the outro (step 01 active, as on load)
  await (await p.$(SEL.workflowPanel)).screenshot({ path: path.join(OUT, 'wpanel.png'), omitBackground: true });
  await b.close();

  // ---- nav dock (needs the header visible) ----
  ({ b, p } = await open(2, ''));
  await p.addStyleTag({ content: `header.animated-top-dock-wrapper { background: transparent !important; }` });
  await (await p.$(SEL.nav)).screenshot({ path: path.join(OUT, 'nav.png'), omitBackground: true });
  await b.close();

  // ---- 4x hero card ----
  ({ b, p } = await open(4, HIDE_HEADER + TRANSPARENT));
  await (await p.$('#pricing article.affi-offer--featured')).screenshot({ path: path.join(OUT, 'offer-affi-4x.png'), omitBackground: true });
  await b.close();

  // ---- layout.json (region-local coordinates) ----
  const local = (arr, region) => arr.map((r) => ({ ...r, y: +(r.y - REGIONS[region][0]).toFixed(2) }));
  const pageH = (n) => REGIONS[n][1] - REGIONS[n][0];
  const layout = {
    pageW: W,
    tokens: B.tokens,
    hero: { pageH: pageH('hero') },
    pricing: { pageH: pageH('pricing'), cards: local(B.pricingCards, 'pricing').map((c, i) => ({ ...c, file: ['offer-free.png', 'offer-affi.png', 'offer-coach.png'][i] })), affiBtn: local(B.affiBtn, 'pricing')[0] },
    affizero: {
      pageH: pageH('affizero'),
      h2: local(B.affiH2, 'affizero')[0], em: local(B.affiEm, 'affizero')[0],
      paras: local(B.affiP, 'affizero').map((c, i) => ({ ...c, file: `affi-p${i + 1}.png` })),
      steps: local(B.affiLi, 'affizero').map((c, i) => ({ ...c, x: B.affiOl[0].x, w: B.affiOl[0].w, file: `affi-li${i + 1}.png` })),
    },
    starthere: {
      pageH: pageH('starthere'),
      cards: local(B.startCards, 'starthere').map((c, i) => ({ ...c, file: `start${i + 1}.png` })),
      tabRow: local(B.startTabRow, 'starthere')[0], tabs: local(B.startTabs, 'starthere'),
      seeSteps: local(B.seeSteps, 'starthere')[0],
    },
    workflow: {
      pageH: pageH('workflow'),
      tabs: local(B.workflowTabs, 'workflow').map((c, i) => ({ ...c, file: `wtab${i + 1}.png` })),
      panel: local(B.workflowPanel, 'workflow')[0],
    },
    getstarted: {
      pageH: pageH('getstarted'),
      options: local(B.toolOptions, 'getstarted').map((c, i) => ({ ...c, file: `opt${i + 1}.png` })),
      button: local(B.downloadBtn, 'getstarted')[0],
    },
    nav: B.nav[0],
  };
  fs.writeFileSync(LAYOUT, JSON.stringify(layout, null, 1));
  console.log('wrote', fs.readdirSync(OUT).length, 'textures +', LAYOUT);
})();
