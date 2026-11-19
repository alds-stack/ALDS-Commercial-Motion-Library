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

// Each effect is the sound of an action on screen; src/audio.tsx says which.
const IDS = [1434, 1113, 1104, 2579, 3201, 2625, 1119, 1125, 1168, 1576, 386, 2380, 1105, 1062, 1167, 2386, 2384, 2001, 2002, 1439, 1530, 2580, 2627, 3096, 1387, 2181, 1433, 1830, 2857, 1523, 1442, 1430, 2998, 2367, 3196, 2369, 1096, 1493, 1494, 2494, 2854];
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

  // Derived copies, made here because the Mixkit files cannot be committed. asetrate plays a
  // file faster, like tape: pitch and length change together (Remotion's own playbackRate
  // keeps the pitch). areverse plays it backwards.
  const varDir = path.join(OUT, 'var');
  fs.mkdirSync(varDir, { recursive: true });
  const derive = (id, name, filter) => {
    const out = path.join(varDir, `mixkit-${id}-${name}.wav`);
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', path.join(OUT, `mixkit-${id}.mp3`), '-af', filter, '-c:a', 'pcm_s16le', out]);
    console.log('made', path.relative(OUT, out));
  };
  const rateOf = (id) => Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate', '-of', 'default=nw=1:nk=1', path.join(OUT, `mixkit-${id}.mp3`)]).toString().trim());
  // the language knob: the second and third clicks a little higher
  for (const f of [1.06, 1.12]) derive(1062, `p${Math.round(f * 100)}`, `asetrate=${Math.round(rateOf(1062) * f)},aresample=48000`);
  // the sand swish backwards: the grains drawn back into the URL
  derive(1494, 'rev', 'areverse,aresample=48000');
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
