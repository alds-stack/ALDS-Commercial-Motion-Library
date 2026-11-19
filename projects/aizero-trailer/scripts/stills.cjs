// Render single frames for checking, into out/qa/.
// Usage: node scripts/stills.cjs <composition> <frame> [<frame> ...] [--scale=0.5]
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const comp = args.shift();
const scale = (args.find((a) => a.startsWith('--scale=')) || '--scale=1').split('=')[1];
const frames = args.filter((a) => /^\d+$/.test(a));
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'out', 'qa');
fs.mkdirSync(out, { recursive: true });
// the cloud image ships a headless shell; use it when it is there
const shell = '/opt/pw-browsers/chromium_headless_shell';
const browser = fs.existsSync(shell) ? [`--browser-executable=${shell}`] : [];

for (const f of frames) {
  const file = path.join(out, `${comp}-f${String(f).padStart(4, '0')}.jpg`);
  execFileSync('npx', ['remotion', 'still', 'src/index.ts', comp, file, `--frame=${f}`, `--scale=${scale}`, '--log=error', ...browser], { cwd: root, stdio: 'inherit' });
  console.log('saved', path.relative(root, file));
}
