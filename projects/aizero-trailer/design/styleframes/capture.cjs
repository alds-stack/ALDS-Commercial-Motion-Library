// Pre-check capture for the still frames only (not the final texture set).
// Public marketing page of the user's own site. Every price element is hidden
// before anything is captured; the pricing section and checkout are never read.
// Usage: node capture.cjs   (needs playwright)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL = 'https://aizero.pages.dev/';
const OUT = path.join(__dirname, 'assets');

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
  console.log(`[${width}px] page ready`);
  return p;
}

// boxes of single words inside the visible workflow panel, relative to #workflow
async function wordBoxes(p, words) {
  return p.evaluate((words) => {
    const sec = document.querySelector('#workflow');
    const sr = sec.getBoundingClientRect();
    // the panel the selected tab controls (every panel keeps a box, so "first visible" is wrong)
    const selected = sec.querySelector('.workflow-tab[aria-selected="true"]');
    const panel = document.getElementById(selected.getAttribute('aria-controls'));
    const out = {};
    const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      for (const w of words) {
        const m = new RegExp('\\b' + w + '\\b').exec(node.textContent);
        if (m && !out[w]) {
          const r = document.createRange();
          r.setStart(node, m.index);
          r.setEnd(node, m.index + w.length);
          const b = r.getBoundingClientRect();
          out[w] = { x: +(b.left - sr.left).toFixed(1), y: +(b.top - sr.top).toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) };
        }
      }
    }
    const tabs = [...sec.querySelectorAll('.workflow-tab')].map((t) => { const b = t.getBoundingClientRect(); return { x: +(b.left - sr.left).toFixed(1), y: +(b.top - sr.top).toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; });
    const pb = panel.getBoundingClientRect();
    return { section: { w: +sr.width.toFixed(1), h: +sr.height.toFixed(1) }, words: out, tabs, panel: { x: +(pb.left - sr.left).toFixed(1), y: +(pb.top - sr.top).toFixed(1), w: +pb.width.toFixed(1), h: +pb.height.toFixed(1) } };
  }, words);
}

async function run(browser, tag, width, height, dpr) {
  const p = await open(browser, width, height, dpr);
  // select the Verify step with the page's own tab control, then freeze
  const tabs = await p.$$('#workflow .workflow-tab');
  await tabs[3].scrollIntoViewIfNeeded();
  await tabs[3].click();
  await p.waitForTimeout(700);
  await p.addStyleTag({ content: PREP_CSS });
  await p.waitForTimeout(500);

  const layout = { viewport: { width, height, dpr } };
  for (const [name, sel] of [['hero', '#home'], ['affi', '#affi-zero'], ['carousel', '#featured-product'], ['workflow-verify', '#workflow'], ['getstarted', '#get-started']]) {
    const el = await p.$(sel);
    await el.scrollIntoViewIfNeeded();
    await p.waitForTimeout(250);
    await el.screenshot({ path: path.join(OUT, `${tag}-${name}.png`), timeout: 45000 });
    console.log(`[${tag}] ${name} saved`);
    const b = await el.boundingBox();
    layout[name] = { w: Math.round(b.width), h: Math.round(b.height) };
  }
  layout.workflow = await wordBoxes(p, ['product', 'claims', 'audio']);
  await p.close();
  return layout;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const layout = {
    m: await run(browser, 'm', 540, 1170, 4), // phone layout, used for 9:16
    d: await run(browser, 'd', 1920, 1080, 2), // desktop layout, used for 16:9
  };
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'layout.json'), JSON.stringify(layout, null, 1));
  console.log(JSON.stringify(layout, null, 1));
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
