// Download the film's sound effects from Mixkit into public/audio/sfx/.
// They are not committed: see public/audio/ATTRIBUTION.md for the licence.
// Usage: node scripts/fetch-audio.cjs
const fs = require('fs');
const path = require('path');

const IDS = [2299, 563, 772, 1492, 1143, 1486, 546];
const OUT = path.resolve(__dirname, '../public/audio/sfx');
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const id of IDS) {
    const file = path.join(OUT, `mixkit-${id}.mp3`);
    if (fs.existsSync(file) && fs.statSync(file).size > 1000) {
      console.log('have', path.basename(file));
      continue;
    }
    const res = await fetch(`https://assets.mixkit.co/active_storage/sfx/${id}/${id}-preview.mp3`, { headers: { 'user-agent': UA } });
    const type = res.headers.get('content-type') || '';
    if (!res.ok || !type.startsWith('audio/')) throw new Error(`mixkit ${id}: HTTP ${res.status} ${type}`);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    console.log('saved', path.basename(file));
  }
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
