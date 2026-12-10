// Fetch what the fast cut plays and nothing else: the 13 films it uses, as the owner's
// site serves them (the Shark spec ad is left out of this cut), and the music excerpt cut from this library's own candidate track.
// Both land in public/ and are git-ignored (about 180 MB of video).
// Usage: node scripts/media.cjs   (needs curl and ffmpeg)
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const MEDIA = 'https://media.aldreensoriano.com/upload-batch';
const FILMS_DIR = path.resolve(__dirname, '../public/films');
const AUDIO_DIR = path.resolve(__dirname, '../public/audio');

// film id -> file name on the media host, read from the site's bundle on 2026-12-10
const FILMS = {
  'bare-room-to-bedroom': 'bare-room-to-bedroom-web-1080x1920-24p-v1-deac9d9e2c30',
  'coffee-in-your-body': 'coffee-in-your-body-web-1080x1920-24p-v1-0d842a05de62',
  'empty-lot-to-finished-home': 'empty-lot-to-finished-home-web-1080x1920-24p-v1-3e126a0d5644',
  'excuse-me-the-talking-bottle': 'excuse-me-the-talking-bottle-web-720x1280-24p-v1-54b83d0b660f',
  'five-steps-to-crunch': 'five-steps-to-crunch-web-1080x1920-24p-v1-334315e9a0be',
  'ginger-calamansi-refreshment': 'ginger-calamansi-refreshment-web-720x1280-24p-v2-02589dadbbeb',
  'orange-cat-storm-rescue': 'orange-cat-storm-rescue-web-720x1280-24p-v1-b757f04d3f59',
  'pistachio-cream-commercial': 'pistachio-cream-commercial-web-1080x1920-24p-v1-f5ef1d9f233c',
  'sleep-and-your-brain': 'sleep-and-your-brain-web-1080x1920-24p-v1-5a54616df6aa',
  'the-kite-maker': 'the-kite-maker-web-1080x1920-24p-v1-8a6e117572c1',
  'the-night-the-wall-opened': 'the-night-the-wall-opened-web-1280x720-24p-v1-a16e42da6627',
  'the-shortest-war': 'the-shortest-war-web-1080x1920-30p-v1-0351b90be08d',
  'what-if-lightning-strikes-you': 'what-if-lightning-strikes-you-web-1080x1920-30p-v1-76e8bbdc0155',
};

// ---- music: "Cat Walk" by Arulo, from assets/audio/bgm (licence note: assets/audio/ATTRIBUTION.md) ----
// Beat grid measured with librosa (least-squares fit over 247 beats, worst residual 9 ms):
const BEAT_S = 0.4615578; // 129.99 BPM
const BEAT0_S = 0.7084994; // track time of beat 0
const START_BEAT = 54; // the excerpt starts two bars before the energy step at beat 62
const BEATS = 48;
// The encoded film's audio comes out a little late (AAC priming); the excerpt starts
// this much further into the track to cancel it. Measured on the rendered file, see BRIEF.md.
const OUTPUT_OFFSET_S = Number(process.env.BED_OFFSET_S ?? 0.043);
const GAIN_DB = -3; // the excerpt measures -11.1 LUFS; this brings it to about -14
const FADE_OUT_BEATS = 1.75;

fs.mkdirSync(FILMS_DIR, { recursive: true });
fs.mkdirSync(AUDIO_DIR, { recursive: true });

if (!process.argv.includes('--audio-only')) {
  for (const [id, file] of Object.entries(FILMS)) {
    const out = path.join(FILMS_DIR, `${id}.mp4`);
    if (fs.existsSync(out) && fs.statSync(out).size > 1e6) continue;
    console.log('fetch', id);
    execFileSync('curl', ['-sS', '-L', '--fail', '--retry', '3', '-o', out, `${MEDIA}/${file}.mp4`], { stdio: 'inherit' });
  }
}

const src = path.resolve(__dirname, '../../../assets/audio/bgm/cat-walk.mp3');
const start = BEAT0_S + START_BEAT * BEAT_S + OUTPUT_OFFSET_S;
const len = BEATS * BEAT_S;
const fadeLen = FADE_OUT_BEATS * BEAT_S;
const bed = path.join(AUDIO_DIR, 'bed.wav');
execFileSync('ffmpeg', [
  '-v', 'error', '-y', '-ss', start.toFixed(4), '-t', len.toFixed(4), '-i', src,
  '-af', `volume=${GAIN_DB}dB,afade=t=in:st=0:d=0.012,afade=t=out:st=${(len - fadeLen).toFixed(4)}:d=${fadeLen.toFixed(4)}`,
  '-ar', '48000', '-c:a', 'pcm_s16le', bed,
]);
console.log(`bed.wav: track ${start.toFixed(3)}s + ${len.toFixed(3)}s`);
