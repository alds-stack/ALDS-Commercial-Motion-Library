// Capture the real page pieces the film uses, from the owner's public site.
// Every price element is hidden before anything is captured; the packages
// section and /checkout/ are never read. No form input, no personal data.
// Usage: node scripts/capture.cjs   (needs playwright)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL = 'https://aizero.pages.dev/';
const OUT = path.resolve(__dirname, '../public/textures');
const LAYOUT = path.resolve(__dirname, '../src/layout.json');

const PREP_CSS = `
  *, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }
  .reveal { opacity: 1 !important; transform: none !important; }
  header.animated-top-dock-wrapper { visibility: hidden !important; }
  .hero-price, .hero-actions a.az-button--primary, a[href="#pricing"], #pricing { visibility: hidden !important; }
`;

async function open(browser, width, height, dpr) {
  const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
  await p.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
  const total = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < total; y += 600) {
    await p.evaluate((yy) => window.scrollTo(0, yy), y);
    await p.waitForTimeout(110);
  }
  await p.evaluate(() => window.scrollTo(0, 0));
  // lazy images inside hidden elements never load, so the wait is capped
  await p.evaluate(async () => {
    await document.fonts.ready;
    const loaded = Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))));
    await Promise.race([loaded, new Promise((r) => setTimeout(r, 4000))]);
  });
  await p.addStyleTag({ content: PREP_CSS });
  await p.waitForTimeout(500);
  return p;
}

const round = (b) => ({ x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.w.toFixed(1), h: +b.h.toFixed(1) });

// element boxes relative to their section, in CSS px
async function boxes(p, sectionSel, map) {
  return p.evaluate(({ sectionSel, map }) => {
    const sec = document.querySelector(sectionSel);
    const sr = sec.getBoundingClientRect();
    const rel = (e) => { const b = e.getBoundingClientRect(); return { x: b.left - sr.left, y: b.top - sr.top, w: b.width, h: b.height }; };
    const out = { section: { x: 0, y: 0, w: sr.width, h: sr.height } };
    for (const [k, sel] of Object.entries(map)) out[k] = [...sec.querySelectorAll(sel)].map(rel);
    return out;
  }, { sectionSel, map });
}

async function shot(p, sel, file) {
  const el = await p.$(sel);
  await el.scrollIntoViewIfNeeded();
  await p.waitForTimeout(250);
  await el.screenshot({ path: path.join(OUT, file), timeout: 60000 });
  console.log('saved', file);
}

(async () => {
  fs.mkdirSync(path.join(OUT, 'v'), { recursive: true });
  const browser = await chromium.launch();
  const layout = { capturedAt: new Date().toISOString().slice(0, 10), v: {} };

  // ---- phone layout (9:16 film): 430 px wide ----
  let p = await open(browser, 430, 932, 4);
  await shot(p, '#affi-zero', 'v/affi.png');
  await shot(p, '#workflow', 'v/workflow-01.png');
  const affi = await boxes(p, '#affi-zero', { heading: 'h2', steps: 'ol.benefit-list > li', list: 'ol.benefit-list', stepTitles: 'ol.benefit-list > li h3, ol.benefit-list > li strong' });
  const work = await boxes(p, '#workflow', { tabs: '.workflow-tab', heading: 'h2' });
  layout.v.affi = Object.fromEntries(Object.entries(affi).map(([k, v]) => [k, Array.isArray(v) ? v.map(round) : round(v)]));
  layout.v.workflow = Object.fromEntries(Object.entries(work).map(([k, v]) => [k, Array.isArray(v) ? v.map(round) : round(v)]));
  layout.v.dpr = 4;
  await p.close();

  // the centred angle card, larger (it is shown close up)
  p = await open(browser, 430, 932, 6);
  const card = await p.evaluateHandle(() => [...document.querySelectorAll('#featured-product button.angle-carousel-card')].find((b) => /Proof-first/.test(b.textContent)));
  await card.asElement().scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await card.asElement().screenshot({ path: path.join(OUT, 'v/angle-proof.png'), timeout: 60000 });
  const cb = await card.asElement().boundingBox();
  layout.v.angleProof = { w: +cb.width.toFixed(1), h: +cb.height.toFixed(1), dpr: 6 };
  console.log('saved v/angle-proof.png');
  await p.close();

  await browser.close();
  fs.writeFileSync(LAYOUT, JSON.stringify(layout, null, 1) + '\n');
  console.log(JSON.stringify(layout));
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
