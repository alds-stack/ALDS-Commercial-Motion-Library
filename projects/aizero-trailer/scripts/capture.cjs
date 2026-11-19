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

  // ---- the three angle cards, each captured while it is the centred card ----
  // (animations stay on here: the carousel needs them to move)
  p = await browser.newPage({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 6 });
  await p.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
  await p.addStyleTag({ content: 'header.animated-top-dock-wrapper { visibility: hidden !important; } .reveal { opacity: 1 !important; transform: none !important; }' });
  await p.evaluate(() => document.querySelector('#featured-product').scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(1200);
  const findCard = (label) => p.evaluateHandle((l) => [...document.querySelectorAll('#featured-product button.angle-carousel-card')].find((b) => b.textContent.includes(l)), label);
  layout.v.angle = { dpr: 6 };
  for (const [key, label] of [['problem', 'Problem-first'], ['proof', 'Proof-first'], ['question', 'Question-first']]) {
    let centred = false;
    for (let tries = 0; tries < 6 && !centred; tries++) {
      const off = await p.evaluate((l) => {
        const el = [...document.querySelectorAll('#featured-product button.angle-carousel-card')].find((b) => b.textContent.includes(l));
        const r = el.getBoundingClientRect();
        return Math.abs(r.left + r.width / 2 - window.innerWidth / 2);
      }, label);
      if (off < 12) {
        centred = true;
        break;
      }
      const next = await p.evaluateHandle(() => [...document.querySelectorAll('#featured-product button')].find((b) => b.querySelector('img[src*="chevron-right"]')));
      await next.asElement().click();
      await p.waitForTimeout(900);
    }
    if (!centred) throw new Error('could not centre the card: ' + label);
    const el = await findCard(label);
    await p.waitForTimeout(400);
    await el.asElement().screenshot({ path: path.join(OUT, 'v/angle-' + key + '.png'), timeout: 60000 });
    const cb = await el.asElement().boundingBox();
    layout.v.angle[key] = { w: +cb.width.toFixed(1), h: +cb.height.toFixed(1) };
    console.log('saved v/angle-' + key + '.png');
  }
  await p.close();

  // ---- workflow: each tab (resting and selected) and each step panel ----
  p = await open(browser, 430, 932, 6);
  const NAMES = ['product', 'plan', 'generate', 'verify', 'post'];
  const tabs = await p.$$('#workflow .workflow-tab');
  layout.v.tabs = [];
  layout.v.panels = {};
  // resting look: tabs 2 to 5 while tab 1 is selected; tab 1 is taken while tab 2 is selected
  for (let i = 1; i < 5; i++) {
    await tabs[i].scrollIntoViewIfNeeded();
    await tabs[i].screenshot({ path: path.join(OUT, 'v/tab-' + NAMES[i] + '.png'), timeout: 60000 });
  }
  for (let i = 0; i < 5; i++) {
    await tabs[i].scrollIntoViewIfNeeded();
    await tabs[i].click();
    await p.waitForTimeout(500);
    if (i === 1) {
      await tabs[0].scrollIntoViewIfNeeded();
      await tabs[0].screenshot({ path: path.join(OUT, 'v/tab-product.png'), timeout: 60000 });
      await tabs[1].scrollIntoViewIfNeeded();
    }
    await tabs[i].screenshot({ path: path.join(OUT, 'v/tab-' + NAMES[i] + '-on.png'), timeout: 60000 });
    const tb = await tabs[i].boundingBox();
    layout.v.tabs.push({ name: NAMES[i], w: +tb.width.toFixed(1), h: +tb.height.toFixed(1) });
    // the visible box is .workflow-panels (border, padding); the article inside it has none
    const panel = await p.$('#workflow .workflow-panels');
    await panel.scrollIntoViewIfNeeded();
    await p.waitForTimeout(200);
    await panel.screenshot({ path: path.join(OUT, 'v/panel-' + NAMES[i] + '.png'), timeout: 60000 });
    const pb = await panel.boundingBox();
    layout.v.panels[NAMES[i]] = { w: +pb.width.toFixed(1), h: +pb.height.toFixed(1) };
    if (NAMES[i] === 'verify') {
      // where the three things to check sit inside the panel, in CSS px
      layout.v.verifyWords = await p.evaluate(() => {
        const el = document.getElementById('workflow-verify');
        const pr = document.querySelector('#workflow .workflow-panels').getBoundingClientRect();
        const out = {};
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node) {
          for (const w of ['product', 'claims', 'audio']) {
            const at = node.textContent.indexOf(' ' + w);
            if (at >= 0 && !out[w]) {
              const r = document.createRange();
              r.setStart(node, at + 1);
              r.setEnd(node, at + 1 + w.length);
              const b = r.getBoundingClientRect();
              out[w] = { x: +(b.left - pr.left).toFixed(1), y: +(b.top - pr.top).toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) };
            }
          }
          node = walker.nextNode();
        }
        return out;
      });
    }
    console.log('saved tab and panel: ' + NAMES[i]);
  }
  layout.v.workflowDpr = 6;
  await p.close();

  await browser.close();
  fs.writeFileSync(LAYOUT, JSON.stringify(layout, null, 1) + '\n');
  console.log(JSON.stringify(layout));
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
