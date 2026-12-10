// Capture the real page pieces the film uses, from the owner's public site, and
// download the film stills the site serves. Phone layout (430 px wide), because the
// film is 9:16. No form input, no personal data beyond what the pages show publicly.
// Usage: node scripts/capture.cjs   (needs playwright)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const SITE = 'https://aldreensoriano.com';
const TEX = path.resolve(__dirname, '../public/textures');
const STILLS = path.resolve(__dirname, '../public/stills');
const LAYOUT = path.resolve(__dirname, '../src/layout.json');

// The 14 films on the site on the capture date, by the id the site uses in its paths.
const FILMS = [
  'pistachio-cream-commercial', 'ginger-calamansi-refreshment', 'shark-wandvac-product-demo',
  'five-steps-to-crunch', 'empty-lot-to-finished-home', 'bare-room-to-bedroom',
  'coffee-in-your-body', 'the-shortest-war', 'the-night-the-wall-opened', 'sleep-and-your-brain', 'what-if-lightning-strikes-you',
  'orange-cat-storm-rescue', 'the-kite-maker',
  'excuse-me-the-talking-bottle',
];

const W = 430;
const DPR = 4;
const PREP_CSS = `
  *, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }
  nav.mobile-tabbar, a.skip-link { visibility: hidden !important; }
  *:focus, *:focus-visible { outline: none !important; box-shadow: none !important; }
`;

const r1 = (n) => +n.toFixed(2);
const box = (b) => ({ x: r1(b.x), y: r1(b.y), w: r1(b.width), h: r1(b.height) });

async function open(browser, hash, height) {
  const p = await browser.newPage({ viewport: { width: W, height }, deviceScaleFactor: DPR, isMobile: true, hasTouch: true });
  await p.goto(`${SITE}/${hash}`, { waitUntil: 'networkidle', timeout: 60000 });
  await p.evaluate(async () => {
    await document.fonts.ready;
    const loaded = Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))));
    await Promise.race([loaded, new Promise((r) => setTimeout(r, 5000))]);
  });
  await p.addStyleTag({ content: PREP_CSS });
  // opening a section by its address puts the keyboard focus on its heading; drop it so no focus ring is captured
  await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await p.waitForTimeout(1500);
  return p;
}

// Corners of an element as drawn (its CSS transform included), clockwise from top left, in CSS px.
const quad = (p, sel) =>
  p.evaluate((sel) => {
    const el = document.querySelector(sel);
    const at = (l, t) => {
      const m = document.createElement('i');
      m.style.cssText = `position:absolute;${l};${t};width:0;height:0;`;
      el.appendChild(m);
      const b = m.getBoundingClientRect();
      m.remove();
      return [+b.x.toFixed(2), +b.y.toFixed(2)];
    };
    return [at('left:0', 'top:0'), at('right:0', 'top:0'), at('right:0', 'bottom:0'), at('left:0', 'bottom:0')];
  }, sel);

const rect = (p, sel) => p.evaluate((sel) => { const b = document.querySelector(sel).getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }, sel).then(box);

const jpg = (p, file, clip) => p.screenshot({ path: path.join(TEX, file), type: 'jpeg', quality: 94, ...(clip ? { clip } : {}) }).then(() => console.log('saved', file));

(async () => {
  fs.mkdirSync(TEX, { recursive: true });
  fs.mkdirSync(STILLS, { recursive: true });
  const layout = { capturedAt: new Date().toISOString().slice(0, 10), cssWidth: W, dpr: DPR };

  // ---- film stills: the poster the site serves for each film, at the film's own size ----
  layout.stills = {};
  for (const id of FILMS) {
    const res = await fetch(`${SITE}/media/selected-work/${id}/poster.webp`);
    if (!res.ok) throw new Error(`still ${id}: HTTP ${res.status}`);
    fs.writeFileSync(path.join(STILLS, `${id}.webp`), Buffer.from(await res.arrayBuffer()));
  }
  console.log('saved', FILMS.length, 'stills');

  const browser = await chromium.launch();

  // ---- home: the studio banner and the title under it (one 9:16 screen) ----
  let p = await open(browser, '', 764);
  await jpg(p, 'home.jpg');
  layout.home = {
    h: 764,
    banner: await rect(p, '.compact-banner'),
    heroTile: await quad(p, '.studio-tile--hero'),
    heroTileBox: await rect(p, '.studio-tile--hero'),
    profile: await quad(p, 'a.compact-profile'),
    profileBox: await rect(p, 'a.compact-profile'),
    title: await rect(p, '#studio-title'),
    role: await rect(p, '.compact-role'),
  };
  layout.home.heroTileImg = await p.evaluate(() => {
    const t = document.querySelector('.studio-tile--hero');
    const i = t.querySelector('img');
    const cs = getComputedStyle(t);
    return { img: i ? (i.currentSrc || i.src) : null, bg: cs.backgroundImage.slice(0, 120), fit: i ? getComputedStyle(i).objectFit : null, transform: cs.transform, radius: cs.borderRadius };
  });
  await p.close();

  // ---- the page background alone (grid and contour lines), for the film's own cards ----
  p = await open(browser, '', 764);
  await p.addStyleTag({ content: 'main, header.mobile-header { visibility: hidden !important; }' });
  await p.waitForTimeout(400);
  await jpg(p, 'background.jpg');
  await p.close();

  // ---- about: one tall capture, so the camera can tilt from the portrait to the lines under it ----
  p = await open(browser, '#about', 1340);
  await p.waitForTimeout(800);
  await jpg(p, 'about.jpg');
  layout.about = {
    h: 1340,
    title: await rect(p, '.about-title'),
    portrait: await rect(p, '.about-portrait'),
    name: await rect(p, '.about-name'),
    role: await rect(p, '.about-role'),
    lead: await rect(p, '.about-lead'),
  };
  await p.close();

  // ---- process: the header, then each step tab (idle and selected) and each step panel ----
  p = await open(browser, '#process', 1340);
  await p.waitForTimeout(800);
  await jpg(p, 'process.jpg');
  // the same screen without the step tabs and the step panel: the film draws those itself, from the captures below
  const hide = await p.addStyleTag({ content: '.process-tab, .process-panels { visibility: hidden !important; }' });
  await p.waitForTimeout(300);
  await jpg(p, 'process-empty.jpg');
  await hide.evaluate((el) => el.remove());
  await p.waitForTimeout(300);
  const tabsBox = await rect(p, '.process-tabs');
  layout.process = {
    h: 1340,
    header: await rect(p, '.process-header'),
    tabs: tabsBox,
    panels: await rect(p, '.process-panels'),
    tab: [],
    panel: [],
  };
  // tab positions along the rail, relative to the rail's own left edge at scroll 0
  await p.evaluate(() => { document.querySelector('.process-tabs').scrollLeft = 0; });
  for (let n = 1; n <= 7; n++) {
    const b = await p.evaluate((n) => {
      const rail = document.querySelector('.process-tabs');
      const t = document.querySelector(`#process-tab-0${n}`);
      const rb = rail.getBoundingClientRect();
      const tb = t.getBoundingClientRect();
      return { x: tb.x - rb.x + rail.scrollLeft, y: tb.y - rb.y, width: tb.width, height: tb.height };
    }, n);
    layout.process.tab.push(box(b));
  }
  const tabShot = async (n, file) => {
    const el = await p.$(`#process-tab-0${n}`);
    await el.scrollIntoViewIfNeeded();
    await p.waitForTimeout(200);
    await el.screenshot({ path: path.join(TEX, file), type: 'jpeg', quality: 94 });
  };
  for (let n = 1; n <= 7; n++) {
    // select a different step first, so this one is drawn idle
    await p.click(`#process-tab-0${n === 1 ? 2 : 1}`);
    await p.waitForTimeout(250);
    await tabShot(n, `tab-${n}-idle.jpg`);
    await p.click(`#process-tab-0${n}`);
    await p.waitForTimeout(350);
    await tabShot(n, `tab-${n}-on.jpg`);
    const panels = await p.$('.process-panels');
    await panels.scrollIntoViewIfNeeded();
    await p.waitForTimeout(200);
    await panels.screenshot({ path: path.join(TEX, `panel-${n}.jpg`), type: 'jpeg', quality: 94 });
    layout.process.panel.push(await rect(p, '.process-panels'));
  }
  console.log('saved 14 tabs, 7 panels');
  await p.close();

  await browser.close();
  fs.writeFileSync(LAYOUT, JSON.stringify(layout, null, 2) + '\n');
  console.log('wrote', path.relative(process.cwd(), LAYOUT));
})().catch((e) => { console.error(e); process.exit(1); });
