// The film's sound: the music bed and one table of effects pinned to the picture.
// Sources and licences: public/audio/ATTRIBUTION.md (the files are fetched by
// scripts/fetch-audio.cjs and are not in git).
import React from 'react';
import { Audio, Sequence, interpolate, staticFile } from 'remotion';
import { CARD_STEPS, CRASH_AT, DIVE_LAND_AT, DOORS_AT, FREEZE_AT, LANGUAGE_BEATS, SHOTS, SPIN_AT, SWEEP_AT, THAW_AT, TITLE_FRAME, TOTAL, URL_AT, WINDOW_AT } from './timeline';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// ---- effects ----
// `anchor` is the moment inside each file that is put on the action, in frames from
// the file's start (measured on the files, see ATTRIBUTION.md). For a hit it is the
// attack (where the level first reaches half its peak): that is what the ear takes as
// "the hit". For a whoosh it is the loudest point, which goes on the fastest frame.
// `file` is a Mixkit id (audio/sfx/mixkit-<id>.mp3) or, for a pitched copy made by
// scripts/fetch-audio.cjs, a path under audio/sfx/. A copy pitched by a factor is that much
// shorter, so its anchor is the original's divided by the factor.
export const SFX = {
  hit: { file: 2299, anchor: 2 }, // short bass hit
  hitP86: { file: 'var/mixkit-2299-p86.wav', anchor: 2 }, // the same hit, pitched down 14%
  hitP94: { file: 'var/mixkit-2299-p94.wav', anchor: 2 },
  hitP104: { file: 'var/mixkit-2299-p104.wav', anchor: 2 },
  hitP110: { file: 'var/mixkit-2299-p110.wav', anchor: 2 },
  deep: { file: 563, anchor: 5 }, // drum deep impact (the first 4.7 frames of the file are silent)
  drum: { file: 546, anchor: 1 }, // trailer drum hit
  shutter: { file: 1430, anchor: 4 }, // camera shutter, hard click
  tick: { file: 1119, anchor: 4 }, // check-box click
  tickP107: { file: 'var/mixkit-1119-p107.wav', anchor: 4 },
  tickP114: { file: 'var/mixkit-1119-p114.wav', anchor: 4 },
  keys: { file: 1387, anchor: 0 }, // fast keyboard typing (played from a dense run, see the cue)
  marker: { file: 2998, anchor: 0 }, // marker line
  swish: { file: 1464, anchor: 1 }, // quick swoosh accent
  zoom: { file: 772, anchor: 15 }, // quick zoom impact
  whoosh: { file: 1492, anchor: 32 }, // whoosh, fast transition
  dive: { file: 1143, anchor: 18 }, // whoosh into a deep impact
  tunnel: { file: 1486, anchor: 31 }, // tunnel reverb whoosh
  sweep: { file: 168, anchor: 10 }, // fast air sweep
  vacuum: { file: 1465, anchor: 47 }, // vacuum swoosh that rises to its end
  rush: { file: 2637, anchor: 15 }, // fast air transition sweep
  whip: { file: 1490, anchor: 22 }, // fast whoosh that stops short
  air: { file: 1489, anchor: 21 }, // air whoosh, low
  wind: { file: 1471, anchor: 13 }, // wind swoosh, soft
  airZoom: { file: 2608, anchor: 14 }, // air zoom vacuum
  grain: { file: 1448, anchor: 0 }, // static noise
} as const satisfies Record<string, { file: number | string; anchor: number }>;
type Sfx = keyof typeof SFX;
export const sfxSrc = (s: Sfx) => {
  const f: number | string = SFX[s].file;
  return `audio/sfx/${typeof f === 'number' ? `mixkit-${f}.mp3` : f}`;
};
// Audio delay of the render pipeline, in frames. Measured on the rendered files
// (ATTRIBUTION.md, "Timing"): none.
const DELAY = 0;

type Cue = { at: number; sfx: Sfx; volume: number; dur: number; fadeOut?: number; fadeIn?: number; skip?: number; note: string };
/** A cue whose anchor lands on `action`. */
const on = (action: number, sfx: Sfx, volume: number, dur: number, note: string, extra: Partial<Cue> = {}): Cue => ({
  at: Math.max(0, action - SFX[sfx].anchor - DELAY),
  sfx,
  volume,
  dur,
  note,
  ...extra,
});

const S = SHOTS;
const BLACK_FROM = 25; // the three cold-open hits are gone by here, so the black beat (27–32) is silent

export const CUES: Cue[] = [
  // 1. cold open
  { at: 0, sfx: 'hit', volume: 0.55, dur: BLACK_FROM, fadeOut: 3, skip: 2, note: 'cut 1 (the file is trimmed so the hit is on the first frame)' },
  on(9, 'hit', 0.62, BLACK_FROM - 7, 'cut 2', { fadeOut: 3 }),
  on(18, 'hit', 0.7, BLACK_FROM - 16, 'cut 3', { fadeOut: 3 }),
  on(TITLE_FRAME, 'deep', 0.7, 105, 'title comes up out of the black, with the first beat of the music', { fadeOut: 24 }),
  // 1 → 2 push-through, then the type zoom
  on(S.affiTitle.from + 3, 'zoom', 0.6, 37, 'push-through; AFFI lands big'),
  on(S.affiTitle.from + 23, 'hit', 0.4, 30, 'ZERO is pushed into place (src/shots/AffiTitle.tsx: it slides in from local 18)'),
  // 2 → 3 pull-back, then the dive
  on(S.affiSteps.from, 'whoosh', 0.5, 41, 'pull-back to the high view'),
  on(DIVE_LAND_AT, 'dive', 0.58, 110, 'the dive, landing on beat 20', { fadeOut: 30 }),
  on(WINDOW_AT - 7, 'hit', 0.25, 26, 'step 2 lifts'),
  // 3 → 4 portal
  on(WINDOW_AT + 23, 'tunnel', 0.45, 78, 'the row grows into the window', { fadeOut: 22 }),
  on(LANGUAGE_BEATS[0], 'hit', 0.45, 30, 'ENGLISH.'),
  on(LANGUAGE_BEATS[1], 'hitP104', 0.5, 30, 'TAGALOG.'),
  on(LANGUAGE_BEATS[2], 'drum', 0.5, 70, 'TAGLISH.', { fadeOut: 26 }),
  // 4 → 5a sweep
  on(SWEEP_AT, 'sweep', 0.7, 26, 'the dark shape passes the lens'),
  // 5a letters: the breath, then the burst
  on(S.angleTitle.from + 165, 'vacuum', 0.7, 58, 'the letters breathe in and burst', { fadeOut: 4 }),
  on(S.angleTitle.from + 165, 'deep', 0.65, 85, 'the inside takes over the frame', { fadeOut: 24 }),
  // 5b the cards step
  on(CARD_STEPS[0] + 5, 'swish', 0.3, 12, 'the cards step: Proof-first'),
  on(CARD_STEPS[1] + 5, 'swish', 0.3, 12, 'the cards step: Question-first'),
  // 5b → 6 crash zoom
  on(CRASH_AT, 'rush', 0.7, 24, 'crash zoom'),
  on(CRASH_AT, 'hit', 0.6, 30, 'crash zoom lands'),
  // 6 → 7 whip pan
  on(S.kitTitle.from - 2, 'whip', 0.7, 28, 'whip pan, cut short as it brakes'),
  // 8 four panels
  on(S.panels.from, 'hit', 0.6, 30, 'hard cut into the four panels'),
  // the file is played from 8.87 s, where six even key presses fall in 0.6 s; the first lands with the first letter
  { at: S.panels.from + 2 - DELAY, sfx: 'keys', volume: 1.8, dur: 16, fadeOut: 3, skip: 266, note: 'STARTING IMAGES types on (loud enough to be heard over the music)' },
  // the music is quiet under this shot, so each heavy move in the panels gets a light hit
  // (src/shots/Panels.tsx, stagger table: the drops are in place 3 frames after they start)
  on(S.panels.from + 15, 'hitP94', 0.32, 24, 'SHORT drops in'),
  on(S.panels.from + 30, 'hitP104', 0.32, 24, 'TAGLISH drops in'),
  on(S.panels.from + 45, 'hitP86', 0.42, 28, 'the panel punches in on the 8'),
  on(S.panels.from + 55, 'hitP110', 0.36, 24, 'VOICEOVERS drops in'),
  // 8 → 9 doors
  on(DOORS_AT + 20, 'air', 0.6, 46, 'the poster splits open', { fadeOut: 10 }),
  // 9 rail: flow, dead stop, marker, un-pause
  { at: FREEZE_AT - 31, sfx: 'air', volume: 0.45, dur: 31, fadeOut: 1, note: 'the rail flows, cut dead at the freeze' },
  on(FREEZE_AT, 'shutter', 0.8, 19, 'freeze: shutter'),
  { at: FREEZE_AT + 13 - DELAY, sfx: 'marker', volume: 0.45, dur: 12, fadeOut: 2, note: 'the marker loops the phrase' },
  on(FREEZE_AT + 27, 'tick', 0.36, 10, 'tick: product'),
  on(FREEZE_AT + 33, 'tickP107', 0.4, 10, 'tick: claims, a little higher'),
  on(FREEZE_AT + 39, 'tickP114', 0.44, 10, 'tick: audio, higher again'),
  on(THAW_AT + 11, 'wind', 0.4, 40, 'the rail moves on to POST', { fadeOut: 12 }),
  // 9 → 10 spin zoom
  on(SPIN_AT, 'airZoom', 0.85, 20, 'spin zoom, into the biggest hit of the music'),
  on(SPIN_AT, 'deep', 1.0, 120, 'the end card turns out on the biggest hit', { fadeOut: 40 }),
  // 10 end card: the line breaks into grain and re-forms as the URL
  // src/shots/EndCard.tsx: the title breaks up from local frame 74, the cloud condenses from 102
  { at: S.end.from + 74, sfx: 'grain', volume: 0.32, dur: URL_AT - (S.end.from + 74), fadeIn: 4, fadeOut: 14, skip: 60, note: 'grain, while the line is broken up' },
  on(URL_AT, 'drum', 1.15, 110, 'the URL forms: the loudest hit of the film', { fadeOut: 40 }),
];

// ---- music ----
// bed.wav starts at the film's frame 0 and is silent until just before the title:
// the entrance on the track's beat 4 is cut into the file to the millisecond
// (scripts/fetch-audio.cjs), so the film opens on effects alone. Here the music is
// held about 4 dB lower while the frame is frozen, lifted about 3 dB for the end card,
// and faded over the last 45 frames.
// Headroom: every level in the raw mix is scaled by MIX, so that no sum of hits and
// music can reach full scale before mastering (scripts/build.cjs brings the loudness up).
const MIX = 0.66; // about -3.6 dB: the end card stacks its loudest hits on the lifted finale
const MUSIC_LEVEL = 0.8 * MIX;
const DUCK = 0.63; // about -4 dB
const FINALE = 1.4; // about +3 dB from the end card's first hit: the track's finale is the film's loudest stretch
export const musicVolume = (frame: number) =>
  MUSIC_LEVEL *
  interpolate(frame, [FREEZE_AT, FREEZE_AT + 4, SPIN_AT - 18, SPIN_AT - 6], [1, DUCK, DUCK, 1], clamp) *
  interpolate(frame, [SPIN_AT - 6, SPIN_AT], [1, FINALE], clamp) *
  interpolate(frame, [TOTAL - 45, TOTAL - 1], [1, 0], clamp);

const cueVolume = (c: Cue) => (f: number) =>
  MIX *
  c.volume *
  (c.fadeIn ? interpolate(f, [0, c.fadeIn], [0, 1], clamp) : 1) *
  (c.fadeOut ? interpolate(f, [c.dur - c.fadeOut, c.dur], [1, 0], clamp) : 1);

export const FilmAudio: React.FC<{ music?: boolean }> = ({ music = true }) => (
  <>
    {music && <Audio src={staticFile('audio/music/bed.wav')} volume={musicVolume} />}
    {CUES.map((c, i) => (
      <Sequence key={`${c.sfx}-${c.at}-${i}`} from={c.at} durationInFrames={c.dur} layout="none">
        <Audio src={staticFile(sfxSrc(c.sfx))} volume={cueVolume(c)} trimBefore={c.skip ?? 0} />
      </Sequence>
    ))}
  </>
);
