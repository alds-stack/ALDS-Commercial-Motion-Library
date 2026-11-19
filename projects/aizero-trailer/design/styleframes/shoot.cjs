// Screenshot every still frame at its real pixel size (JPEG, to keep the repo small),
// then build two contact sheets.
// Usage: node shoot.cjs   (needs playwright; run capture.cjs first)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, 'out');
const layout = JSON.parse(fs.readFileSync(path.join(__dirname, 'assets', 'layout.json'), 'utf8'));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 2000, height: 2000 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(__dirname, 'styleframes.html'));
  await p.evaluate(async (l) => { await document.fonts.ready; window.placeMarks(l); }, layout);
  await p.evaluate(() => Promise.all([...document.querySelectorAll('.frame *')].map((el) => {
    const m = /url\("?([^")]+\.png)"?\)/.exec(getComputedStyle(el).backgroundImage);
    return m ? new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = m[1]; }) : 0;
  })));
  await p.waitForTimeout(600);
  const ids = await p.$$eval('.frame', (els) => els.map((e) => e.id));
  for (const id of ids) {
    await p.locator('#' + id).screenshot({ path: path.join(OUT, id + '.jpg'), type: 'jpeg', quality: 92 });
    console.log('saved', id);
  }

  // contact sheets (frames at reduced size, numbered) for a quick look
  const LABELS = ['Opening title', 'Affi Zero: three steps', 'Angle Zero title', 'Verify: freeze and mark', 'End card'];
  const sheet = async (name, prefix, w, h, cols) => {
    // inline everything: a setContent page may not load file:// resources
    const b64 = (f) => fs.readFileSync(f).toString('base64');
    const cells = LABELS.map((l, i) => `<figure><img src="data:image/jpeg;base64,${b64(path.join(OUT, prefix + (i + 1) + '.jpg'))}" width="${w}" height="${h}"><figcaption><b>${i + 1}</b> ${l}</figcaption></figure>`).join('');
    const html = `<style>
      @font-face { font-family: Inter; src: url('data:font/woff2;base64,${b64(path.join(__dirname, '../../public/fonts/inter-latin-variable.woff2'))}') format('woff2'); font-weight: 300 800; }
      body { margin: 0; background: #151716; font-family: Inter, sans-serif; }
      main { display: grid; grid-template-columns: repeat(${cols}, ${w}px); gap: 28px 24px; padding: 40px; width: max-content; }
      figure { margin: 0; } img { display: block; border-radius: 10px; }
      figcaption { color: #b2bdb8; font-size: 24px; padding-top: 14px; } b { color: #20d6c7; margin-right: 8px; }
    </style><main id="s">${cells}</main>`;
    const sp = await b.newPage({ viewport: { width: 3200, height: 2400 }, deviceScaleFactor: 1 });
    await sp.setContent(html, { waitUntil: 'load' });
    await sp.evaluate(() => document.fonts.ready);
    await sp.locator('#s').screenshot({ path: path.join(OUT, name), type: 'jpeg', quality: 90 });
    await sp.close();
    console.log('saved', name);
  };
  await sheet('sheet-9x16.jpg', 'v', 486, 864, 5);
  await sheet('sheet-16x9.jpg', 'h', 832, 468, 3);
  await b.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
