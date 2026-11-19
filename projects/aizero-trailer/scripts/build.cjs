// Build the 9:16 film: picture, soundtracks, master, mux.
// Usage: node scripts/build.cjs [picture] [audio] [master]   (no argument = all three)
//
//   picture  renders the frames once, without sound, as limited-range BT.709 (what
//            phones and social apps expect)                -> out/work/picture-9x16.mp4
//   audio    renders the two soundtracks as WAV           -> out/work/audio-music.wav, audio-nomusic.wav
//   master   each soundtrack to -14 LUFS with a 4x-oversampled limiter, so the encoded
//            file stays at or below -1 dBTP, then joins each to the picture
//                                                         -> out/aizero-trailer-9x16.mp4
//                                                            out/aizero-trailer-9x16-nomusic.mp4
//                                                            out/aizero-trailer-9x16-preview-720p.mp4
//
// Both versions come from the same timeline, so the picture and the timing of every
// effect are identical; each is mastered to -14 LUFS on its own. Needs ffmpeg, and the
// audio files from scripts/fetch-audio.cjs.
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

// ---- delivery encoding: what phones, TikTok, Reels and Facebook all play ----
const COLOUR = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv'];
const VIDEO_1080 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-profile:v', 'high', '-level:v', '4.1', '-pix_fmt', 'yuv420p', '-g', '60', '-keyint_min', '30', '-maxrate', '10M', '-bufsize', '20M', '-fps_mode', 'cfr', '-r', '30', ...COLOUR];
const VIDEO_720 = ['-vf', 'scale=720:1280:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-profile:v', 'high', '-level:v', '3.1', '-pix_fmt', 'yuv420p', '-g', '60', '-keyint_min', '30', '-maxrate', '4M', '-bufsize', '8M', '-fps_mode', 'cfr', '-r', '30', ...COLOUR];
// AAC-LC at 192 kb/s. (ffmpeg's own AAC encoder at 160 kb/s overshot this mix's peaks by
// 4 dB, a likely click; at 192 kb/s it stays within 0.4 dB. 320 kb/s is more than phones need.)
const AUDIO = ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2'];
const CEILING_DB = -1;

const encodeVideo = (input, output, settings) => {
  console.log('encode', path.relative(root, output));
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-map', '0:v:0', ...settings, '-an', '-movflags', '+faststart+write_colr', output], { cwd: root, stdio: 'inherit' });
};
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

  // Gain, then a limiter run at four times the sample rate so that it catches the peaks
  // between samples too (true peak), then back to 48 kHz. The AAC encoder adds a little
  // overshoot of its own, so loudness and true peak are measured on an encoded file and
  // the gain and the ceiling are corrected until both are in range.
  const chain = (gain, ceiling) =>
    `volume=${gain.toFixed(2)}dB,aresample=192000:resampler=soxr,` +
    `alimiter=limit=${Math.pow(10, ceiling / 20).toFixed(4)}:level=false:attack=1:release=50,` +
    'aresample=48000:resampler=soxr';
  const encode = (audio, filter, file) =>
    run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', audio, '-af', filter, ...AUDIO, file]);

  // Each version is mastered on its own: the gain and the ceiling are corrected on an
  // encoded probe until it reads -14 LUFS (within 0.2) with a true peak at or under -1 dBTP.
  const master = (audio, label) => {
    const before = loudness(audio);
    const probe = path.join(work, `master-probe-${label}.m4a`);
    let gain = TARGET_LUFS - before.I;
    let ceiling = CEILING_DB - 0.3;
    let after = null;
    for (let pass = 1; pass <= 8; pass++) {
      encode(audio, chain(gain, ceiling), probe);
      after = loudness(probe);
      console.log(`${label} pass ${pass}: gain ${gain.toFixed(2)} dB, ceiling ${ceiling.toFixed(2)} dBFS  ->  ${after.I.toFixed(2)} LUFS, true peak ${after.peak.toFixed(2)} dBTP`);
      const loudOk = Math.abs(after.I - TARGET_LUFS) <= 0.2;
      const peakOk = after.peak <= CEILING_DB - 0.05;
      if (loudOk && peakOk) break;
      if (!peakOk) ceiling -= after.peak - (CEILING_DB - 0.2);
      if (!loudOk) gain += TARGET_LUFS - after.I;
    }
    fs.rmSync(probe, { force: true });
    return { before, gain, ceiling, probe: after };
  };

  // The delivered picture is encoded once more, for phones: H.264 High at level 4.1 (the
  // render's own file is level 4.0 with bitrate peaks above what that level allows, which
  // phone players can stall on), the bitrate capped, a keyframe every 2 seconds so playback
  // starts and seeks quickly, constant 30 fps, BT.709 limited range tagged in the stream
  // and in the MP4's colr box.
  const delivery = path.join(work, 'picture-delivery.mp4');
  encodeVideo(picture, delivery, VIDEO_1080);
  const join = (audio, m, name) => {
    const file = path.join(out, name);
    run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', delivery, '-i', audio, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-af', chain(m.gain, m.ceiling), ...AUDIO, '-movflags', '+faststart+write_colr', '-shortest', file]);
    const l = loudness(file);
    console.log(`${name}: ${l.I.toFixed(1)} LUFS, true peak ${l.peak.toFixed(1)} dBTP`);
    return { ...l, gainDb: +m.gain.toFixed(2), limiterCeilingDbfs: +m.ceiling.toFixed(2), beforeMastering: m.before };
  };
  const final = join(music, master(music, 'music'), 'aizero-trailer-9x16.mp4');
  const finalNoMusic = join(nomusic, master(nomusic, 'effects-only'), 'aizero-trailer-9x16-nomusic.mp4');
  // a light copy for watching on a phone over a slow connection (720 x 1280, level 3.1)
  const preview = path.join(work, 'picture-preview.mp4');
  encodeVideo(picture, preview, VIDEO_720);
  run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', preview, '-i', path.join(out, 'aizero-trailer-9x16.mp4'), '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart+write_colr', '-shortest', path.join(out, 'aizero-trailer-9x16-preview-720p.mp4')]);
  console.log('aizero-trailer-9x16-preview-720p.mp4: made');
  fs.writeFileSync(
    path.join(work, 'master.json'),
    JSON.stringify({ date: new Date().toISOString().slice(0, 10), targetLufs: TARGET_LUFS, ceilingDbtp: CEILING_DB, music: final, effectsOnly: finalNoMusic }, null, 1) + '\n',
  );
}
