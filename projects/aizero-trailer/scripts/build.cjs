// Build the 9:16 film: picture, soundtracks, master, mux.
// Usage: node scripts/build.cjs [picture] [audio] [master]   (no argument = all three)
//
//   picture  renders the frames once, without sound, as limited-range BT.709 (what
//            phones and social apps expect)                -> out/work/picture-9x16.mp4
//   audio    renders the two soundtracks as WAV           -> out/work/audio-music.wav, audio-nomusic.wav
//   master   one gain for both soundtracks so the version with music sits at -14 LUFS,
//            a true-peak limiter at -1 dBTP, then joins each to the picture
//                                                         -> out/aizero-trailer-9x16.mp4
//                                                            out/aizero-trailer-9x16-nomusic.mp4
//
// The effects-only version gets the same gain as the music version, so the effects are
// identical in both. Needs ffmpeg, and the audio files from scripts/fetch-audio.cjs.
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'out');
const work = path.join(out, 'work');
fs.mkdirSync(work, { recursive: true });

const shell = '/opt/pw-browsers/chromium_headless_shell'; // the cloud image ships a headless shell
const browser = fs.existsSync(shell) ? [`--browser-executable=${shell}`] : [];
const steps = process.argv.slice(2).length ? process.argv.slice(2) : ['picture', 'audio', 'master'];

const TARGET_LUFS = -14;
const CEILING_DB = -1;

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28, ...opts });
const render = (comp, file, extra) => {
  console.log('render', comp, '->', path.relative(root, file));
  execFileSync('npx', ['remotion', 'render', 'src/index.ts', comp, file, '--concurrency=2', '--log=error', ...browser, ...extra], { cwd: root, stdio: 'inherit' });
};

/** Integrated loudness (LUFS) and true peak (dBTP) of a file, read with ffmpeg's ebur128 (it reports on stderr). */
const loudness = (file, filter = '') => {
  const af = `${filter}${filter ? ',' : ''}ebur128=peak=true`;
  const res = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', af, '-f', 'null', '-'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  const text = String(res.stderr || '');
  const summary = text.slice(text.lastIndexOf('Summary:'));
  const I = Number((summary.match(/I:\s+(-?[\d.]+) LUFS/) || [])[1]);
  const peak = Number((summary.match(/Peak:\s+(-?[\d.]+) dBFS/) || [])[1]);
  if (!Number.isFinite(I)) throw new Error('could not read loudness of ' + file);
  return { I, peak };
};

if (steps.includes('picture')) {
  render('TrailerPictureVertical', path.join(work, 'picture-9x16.mp4'), ['--codec=h264', '--crf=16', '--pixel-format=yuv420p', '--color-space=bt709', '--muted']);
}

if (steps.includes('audio')) {
  render('TrailerVertical', path.join(work, 'audio-music.wav'), ['--codec=wav']);
  render('TrailerVerticalNoMusic', path.join(work, 'audio-nomusic.wav'), ['--codec=wav']);
}

if (steps.includes('master')) {
  const picture = path.join(work, 'picture-9x16.mp4');
  const music = path.join(work, 'audio-music.wav');
  const nomusic = path.join(work, 'audio-nomusic.wav');
  for (const f of [picture, music, nomusic]) if (!fs.existsSync(f)) throw new Error('missing ' + path.relative(root, f) + ' (run the earlier steps first)');

  const before = loudness(music);
  // the limiter takes a little loudness off, so aim, measure, and correct once
  const limit = Math.pow(10, CEILING_DB / 20).toFixed(4);
  const chain = (gain) => `volume=${gain.toFixed(2)}dB,alimiter=limit=${limit}:level=false:attack=5:release=60`;
  let gain = TARGET_LUFS - before.I;
  let after = loudness(music, chain(gain));
  gain += TARGET_LUFS - after.I;
  after = loudness(music, chain(gain));
  console.log(`music version: ${before.I.toFixed(1)} LUFS, peak ${before.peak.toFixed(1)} dBFS  ->  gain ${gain.toFixed(2)} dB  ->  ${after.I.toFixed(1)} LUFS, true peak ${after.peak.toFixed(1)} dBTP`);

  const join = (audio, name) => {
    const file = path.join(out, name);
    run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', picture, '-i', audio, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-af', chain(gain), '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-movflags', '+faststart', '-shortest', file]);
    const l = loudness(file);
    console.log(`${name}: ${l.I.toFixed(1)} LUFS, true peak ${l.peak.toFixed(1)} dBTP`);
  };
  join(music, 'aizero-trailer-9x16.mp4');
  join(nomusic, 'aizero-trailer-9x16-nomusic.mp4');
  fs.writeFileSync(path.join(work, 'master.json'), JSON.stringify({ date: new Date().toISOString().slice(0, 10), targetLufs: TARGET_LUFS, ceilingDb: CEILING_DB, gainDb: +gain.toFixed(2), before, after }, null, 1) + '\n');
}
