// Render single frames for checking, into out/qa/.
// Usage: node scripts/stills.cjs <composition> <frame> [<frame> ...] [--scale=0.5]
// One bundle and one browser for the whole list. At most two of these run at a
// time on the machine (a lock in out/), because several shots are built in parallel
// and each run holds a browser.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { bundle } = require('@remotion/bundler');
const { openBrowser, renderStill, selectComposition } = require('@remotion/renderer');

const args = process.argv.slice(2);
const comp = args.shift();
const scale = Number((args.find((a) => a.startsWith('--scale=')) || '--scale=1').split('=')[1]);
const frames = args.filter((a) => /^\d+$/.test(a)).map(Number);
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'out', 'qa');
if (!comp || !frames.length) {
  console.error('usage: node scripts/stills.cjs <composition> <frame> [<frame> ...] [--scale=0.5]');
  process.exit(2);
}
fs.mkdirSync(out, { recursive: true });

// the cloud image ships a headless shell; use it when it is there
const shell = '/opt/pw-browsers/chromium_headless_shell';
const browserExecutable = fs.existsSync(shell) ? shell : undefined;

const SLOTS = 2;
const STALE_MS = 6 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function takeSlot() {
  const started = Date.now();
  for (;;) {
    for (let i = 0; i < SLOTS; i++) {
      const dir = path.join(root, 'out', `.stills-slot-${i}`);
      try {
        fs.mkdirSync(dir);
        return dir;
      } catch (e) {
        try {
          if (Date.now() - fs.statSync(dir).mtimeMs > STALE_MS) fs.rmdirSync(dir);
        } catch (_) {
          /* another run took or freed it */
        }
      }
    }
    if (Date.now() - started > 15 * 60 * 1000) throw new Error('waited 15 minutes for a render slot');
    await sleep(700);
  }
}

(async () => {
  const slot = await takeSlot();
  const release = () => {
    try {
      fs.rmdirSync(slot);
    } catch (_) {
      /* already gone */
    }
  };
  process.on('exit', release);
  process.on('SIGINT', () => process.exit(130));
  process.on('SIGTERM', () => process.exit(143));

  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aizero-stills-'));
  const serveUrl = await bundle({ entryPoint: path.join(root, 'src/index.ts'), outDir, publicDir: path.join(root, 'public') });
  const browser = await openBrowser('chrome', { browserExecutable, chromiumOptions: { gl: 'angle' } });
  try {
    const composition = await selectComposition({ serveUrl, id: comp, puppeteerInstance: browser, browserExecutable, logLevel: 'error' });
    for (const f of frames) {
      if (f >= composition.durationInFrames) {
        console.log(`skipped frame ${f}: ${comp} has ${composition.durationInFrames} frames`);
        continue;
      }
      const file = path.join(out, `${comp}-f${String(f).padStart(4, '0')}.jpg`);
      await renderStill({ composition, serveUrl, output: file, frame: f, scale, imageFormat: 'jpeg', jpegQuality: 88, puppeteerInstance: browser, browserExecutable, chromiumOptions: { gl: 'angle' }, overwrite: true, logLevel: 'error' });
      fs.utimesSync(slot, new Date(), new Date());
      console.log('saved', path.relative(root, file));
    }
  } finally {
    await browser.close({ silent: true }).catch(() => undefined);
    fs.rmSync(outDir, { recursive: true, force: true });
  }
})().then(
  () => process.exit(0),
  (e) => {
    console.error('ERR', e && e.message ? e.message : e);
    process.exit(1);
  },
);
