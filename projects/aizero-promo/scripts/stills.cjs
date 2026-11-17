// QA stills: bundle once, render the listed frames.
// Usage: node scripts/stills.cjs <outDir> <scale> <frame> [frame...]
const path = require('path');
const { bundle } = require('@remotion/bundler');
const { renderStill, selectComposition } = require('@remotion/renderer');

const HS = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';

(async () => {
  const [outDir, scaleArg, ...frames] = process.argv.slice(2);
  const scale = Number(scaleArg || 0.5);
  const serveUrl = await bundle({ entryPoint: path.resolve(__dirname, '../src/index.ts') });
  const composition = await selectComposition({ serveUrl, id: process.env.COMP || 'AiflPromo', inputProps: { theme: 'ink-press' }, browserExecutable: HS });
  for (const f of frames.map(Number)) {
    const output = path.resolve(outDir, `f${String(f).padStart(4, '0')}.png`);
    await renderStill({ serveUrl, composition, frame: f, output, scale, browserExecutable: HS, inputProps: { theme: 'ink-press' }, overwrite: true });
    process.stdout.write(`${f} `);
  }
  console.log('done');
})().catch((e) => { console.error(e); process.exit(1); });
