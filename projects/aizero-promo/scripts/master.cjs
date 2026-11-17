// Loudness-master a rendered MP4 for social platforms: gain to the target integrated
// loudness, then a look-ahead brickwall limiter so true peak stays under the ceiling.
// Video stream is copied untouched; only the audio is re-encoded (AAC 256k, 48 kHz).
//   node scripts/master.cjs <in.mp4> <out.mp4> [targetLUFS=-14] [ceilingDBTP=-1]
// Two passes: the limiter shaves a little loudness, so pass 2 corrects the gain.
// Needs ffmpeg on PATH.
const { spawnSync } = require('child_process');

const [input, output, I = '-14', TP = '-1'] = process.argv.slice(2);
if (!input || !output) {
  console.error('usage: node scripts/master.cjs <in.mp4> <out.mp4> [targetLUFS] [ceilingDBTP]');
  process.exit(2);
}
const target = Number(I);
const ceiling = Number(TP);
// limiter works on sample peaks; leave ~0.7 dB for inter-sample peaks + AAC overshoot
const limit = Math.pow(10, (ceiling - 0.7) / 20).toFixed(4);

const ff = (args) => {
  const r = spawnSync('ffmpeg', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) { console.error(r.stderr); process.exit(1); }
  return r.stderr;
};
const measure = (file) => {
  const log = ff(['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const s = log.slice(log.lastIndexOf('Summary:'));
  return { I: Number(/I:\s+(-?[\d.]+)/.exec(s)[1]), TP: Number(/Peak:\s+(-?[\d.]+)/.exec(s)[1]) };
};
const render = (gainDb) => ff([
  '-y', '-hide_banner', '-nostats', '-i', input, '-c:v', 'copy',
  '-af', `volume=${gainDb.toFixed(2)}dB,alimiter=limit=${limit}:attack=5:release=80:level=disabled`,
  '-ar', '48000', '-c:a', 'aac', '-b:a', '256k', output,
]);

const before = measure(input);
let gain = target - before.I;
render(gain);
let after = measure(output);
gain += target - after.I; // correct the loudness the limiter took
render(gain);
after = measure(output);
console.log(`in:  ${before.I} LUFS, true peak ${before.TP} dBTP`);
console.log(`out: ${after.I} LUFS, true peak ${after.TP} dBTP (gain ${gain.toFixed(2)} dB, limiter ceiling ${(ceiling - 0.7).toFixed(1)} dBFS)`);
if (after.TP > ceiling) console.warn(`warning: true peak ${after.TP} dBTP is above the ${ceiling} dBTP ceiling`);
