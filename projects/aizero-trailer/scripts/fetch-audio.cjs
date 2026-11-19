// Download the film's music and sound effects from Mixkit into public/audio/, and cut
// the music excerpt the film plays. Nothing here is committed: see
// public/audio/ATTRIBUTION.md for the licences.
// Usage: node scripts/fetch-audio.cjs   (needs ffmpeg for the excerpt)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// "Epical Drums 02" (Mixkit 677), 120.00 BPM. Its beat 4 is at 6.015 s in the source
// and is the film's frame 33 (1.1 s), so the film's frame 0 is 4.915 s into the source.
// MUSIC_LEAD moves the cut later by the render pipeline's audio delay (measured on a
// rendered file: see ATTRIBUTION.md), so beats land on their frames in the output.
const MUSIC_ID = 677;
const MUSIC_FILM_ZERO = 4.915;
const MUSIC_LEAD = 0.0;
const MUSIC_SECONDS = 63;
// The film opens on effects alone. The music comes in with the title: the hit of beat 4
// starts 1.092 s into the film, so the excerpt is silent until 1.0833 s and fully open
// 6 ms later.
const MUSIC_ENTER = 1.0833;
const MUSIC_ENTER_FADE = 0.006;

const IDS = [2299, 563, 772, 1492, 1143, 1486, 546, 1430, 2998, 1119, 1387, 1465, 1490, 168, 1489, 2608, 2637, 1464, 1471, 1448];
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

  const musicDir = path.resolve(__dirname, '../public/audio/music');
  fs.mkdirSync(musicDir, { recursive: true });
  const track = path.join(musicDir, `mixkit-${MUSIC_ID}.mp3`);
  if (!(fs.existsSync(track) && fs.statSync(track).size > 100000)) {
    const res = await fetch(`https://assets.mixkit.co/music/${MUSIC_ID}/${MUSIC_ID}.mp3`, { headers: { 'user-agent': UA } });
    const type = res.headers.get('content-type') || '';
    if (!res.ok || !type.startsWith('audio/')) throw new Error(`mixkit music ${MUSIC_ID}: HTTP ${res.status} ${type}`);
    fs.writeFileSync(track, Buffer.from(await res.arrayBuffer()));
    console.log('saved', path.basename(track));
  } else {
    console.log('have', path.basename(track));
  }
  const bed = path.join(musicDir, 'bed.wav');
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(MUSIC_FILM_ZERO + MUSIC_LEAD), '-t', String(MUSIC_SECONDS), '-i', track, '-af', `afade=t=in:st=${MUSIC_ENTER}:d=${MUSIC_ENTER_FADE}`, '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', bed]);
  console.log('cut', path.basename(bed), `from ${(MUSIC_FILM_ZERO + MUSIC_LEAD).toFixed(3)} s`);

  // Pitched copies of two effects, so repeated sounds are not identical. asetrate plays the
  // file faster or slower, like tape: pitch and length change together (Remotion's own
  // playbackRate keeps the pitch). Derived from Mixkit files, so not committed either.
  const VARIANTS = { 1119: [1.07, 1.14], 2299: [0.86, 0.94, 1.04, 1.1] };
  const varDir = path.join(OUT, 'var');
  fs.mkdirSync(varDir, { recursive: true });
  for (const [id, factors] of Object.entries(VARIANTS)) {
    const src = path.join(OUT, `mixkit-${id}.mp3`);
    const rate = Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate', '-of', 'default=nw=1:nk=1', src]).toString().trim());
    for (const f of factors) {
      const out = path.join(varDir, `mixkit-${id}-p${Math.round(f * 100)}.wav`);
      execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-af', `asetrate=${Math.round(rate * f)},aresample=48000`, '-c:a', 'pcm_s16le', out]);
      console.log('made', path.relative(OUT, out));
    }
  }
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
