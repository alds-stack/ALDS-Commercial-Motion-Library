// The film's sound: the music bed and one table of effects pinned to the picture.
// Sources and licences: public/audio/ATTRIBUTION.md (the files are fetched by
// scripts/fetch-audio.cjs and are not in git).
import React from 'react';
import { Audio, Sequence, interpolate, staticFile } from 'remotion';
import { CARD_STEPS, CRASH_AT, DIVE_LAND_AT, DOORS_AT, FREEZE_AT, LANGUAGE_BEATS, SHOTS, SPIN_AT, SWEEP_AT, THAW_AT, TITLE_FRAME, TOTAL, URL_AT, WINDOW_AT } from './timeline';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// ---- effects ----
// Every effect is the sound of what happens on screen at that moment: a camera card gets a
// shutter, the doors get a sliding door, the marker gets a pen. No generic hits, booms or
// trailer whooshes: the music carries the beat.
//
// `anchor` is the moment inside each file that is put on the action, in frames from the
// file's start (measured on the files, see ATTRIBUTION.md): the attack for a click or a
// knock, the loudest point for a rush or a slide. `file` is a Mixkit id
// (audio/sfx/mixkit-<id>.mp3) or a path under audio/sfx/ for a copy made by
// scripts/fetch-audio.cjs (pitched, or reversed).
export const SFX = {
  shutterNikon: { file: 1434, anchor: 1 }, // Nikon camera shutter
  mouseClick: { file: 1113, anchor: 0 }, // Mouse click close
  pageTurn: { file: 1104, anchor: 4 }, // Page turn single
  lightSwitch: { file: 2579, anchor: 1 }, // Light switch sound
  electricHum: { file: 3201, anchor: 18 }, // Electric charge hum
  airZoom: { file: 2625, anchor: 14 }, // Fast air zoom
  typewriterHard: { file: 1119, anchor: 4 }, // Hard typewriter click
  typewriterSoft: { file: 1125, anchor: 3 }, // Typewriter soft click
  wind: { file: 1168, anchor: 48 }, // Woosh wind
  jetLanding: { file: 1576, anchor: 78 }, // Landing jet flying whoosh
  paperFall: { file: 386, anchor: 5 }, // Newspaper falling to the floor
  paperLift: { file: 2380, anchor: 13 }, // Paper quick movement
  bigPageTurn: { file: 1105, anchor: 10 }, // Big paper page turn
  knob: { file: 1062, anchor: 3 }, // Clock knob spin
  knobUp1: { file: 'var/mixkit-1062-p106.wav', anchor: 3 }, // the same knob, 6% higher
  knobUp2: { file: 'var/mixkit-1062-p112.wav', anchor: 3 }, // 12% higher
  windPass: { file: 1167, anchor: 39 }, // Swoosh wind passing
  pagesRush: { file: 2386, anchor: 37 }, // Pages of paper moving
  paperSlice: { file: 2384, anchor: 3 }, // Paper quick slice
  cardPlace: { file: 2001, anchor: 0 }, // Poker card placement
  cardFlick: { file: 2002, anchor: 6 }, // Poker card flick
  lensMotor: { file: 1439, anchor: 3 }, // Camera closing lens
  paperSlide: { file: 1530, anchor: 11 }, // Paper slide
  softButton: { file: 2580, anchor: 0 }, // Light button
  swipe: { file: 2627, anchor: 7 }, // Fast swipe zoom
  tapeSwitch: { file: 3096, anchor: 8 }, // Tape switch
  keys: { file: 1387, anchor: 0 }, // Fast keyboard typing (played from a dense run, see the cue)
  micHit: { file: 2181, anchor: 14 }, // Microphone hit
  lensShutter: { file: 1433, anchor: 1 }, // Camera lens shutter
  buttonPush: { file: 1830, anchor: 3 }, // Metal button push
  latch: { file: 2857, anchor: 3 }, // Gear fast lock tap
  slidingDoor: { file: 1523, anchor: 10 }, // Heavy sliding door
  projector: { file: 1442, anchor: 0 }, // Fast movie projector
  shutterHard: { file: 1430, anchor: 4 }, // Camera shutter hard click
  marker: { file: 2998, anchor: 0 }, // Pen marker line
  penTick1: { file: 2367, anchor: 2 }, // Writing with a pen on paper
  penTick2: { file: 3196, anchor: 0 }, // Fast writing
  penTick3: { file: 2369, anchor: 4 }, // Writing scribble on paper
  fastForward: { file: 1096, anchor: 114 }, // Reel to reel fast forward
  swirl: { file: 1493, anchor: 59 }, // Swirling whoosh
  sandOut: { file: 1494, anchor: 8 }, // Sand swish
  sandWind: { file: 2494, anchor: 29 }, // Sand in the desert
  sandIn: { file: 'var/mixkit-1494-rev.wav', anchor: 49 }, // Sand swish, reversed: the grains drawn back
  lockClick: { file: 2854, anchor: 0 }, // Quick lock sound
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
/** A cue whose anchor lands on `action`. `skip` (frames trimmed off the file's start) moves the anchor earlier. */
const on = (action: number, sfx: Sfx, volume: number, dur: number, note: string, extra: Partial<Cue> = {}): Cue => ({
  at: Math.max(0, action - (SFX[sfx].anchor - (extra.skip ?? 0)) - DELAY),
  sfx,
  volume,
  dur,
  note,
  ...extra,
});

const S = SHOTS;
const BLACK_FROM = 25; // everything in the cold open is gone by here, so the black beat (27–32) is silent

export const CUES: Cue[] = [
  // 1. cold open: three cuts, each with the sound of what it shows
  on(0, 'shutterNikon', 0.55, BLACK_FROM, 'cut 1: the Proof-first card with its camera', { skip: 1, fadeOut: 3 }),
  on(9, 'mouseClick', 0.6, BLACK_FROM - 9, 'cut 2: the row of workflow tabs', { fadeOut: 3 }),
  on(18, 'pageTurn', 0.8, BLACK_FROM - 14, 'cut 3: the Affi Zero page', { fadeOut: 3 }),
  // the title: its light comes on with the music's first beat
  on(TITLE_FRAME, 'lightSwitch', 1.2, 12, 'the title lights up', { skip: 1 }),
  on(TITLE_FRAME + 12, 'electricHum', 0.35, 40, 'the glow behind the title comes up', { skip: 6, fadeOut: 14 }),
  // 1 → 2 push-through: the title rushes into the lens
  on(S.affiTitle.from - 2, 'airZoom', 0.55, 30, 'push-through into AFFI ZERO', { fadeOut: 8 }),
  // 2. type zoom: the two words land like type
  on(S.affiTitle.from, 'typewriterHard', 0.6, 10, 'AFFI lands, filling the frame'),
  on(S.affiTitle.from + 23, 'typewriterSoft', 0.7, 8, 'ZERO slides into place'),
  // 2 → 3 pull-back: the camera rises into the air, then dives and lands on the page
  on(S.affiSteps.from, 'wind', 0.35, 80, 'pull-back: rising to the high view', { fadeOut: 20 }),
  on(DIVE_LAND_AT, 'jetLanding', 0.4, 50, 'the dive: coming down to land', { skip: 40, fadeOut: 14 }),
  on(DIVE_LAND_AT, 'paperFall', 0.7, 20, 'the page lands', { fadeOut: 6 }),
  // 3 → 4: step 2's row lifts off the page and opens into the language card
  on(WINDOW_AT - 3, 'paperLift', 0.6, 22, 'step 2 lifts off the page', { fadeOut: 6 }),
  on(WINDOW_AT + 20, 'bigPageTurn', 0.9, 26, 'the row opens into the language card', { fadeOut: 6 }),
  // 4. choosing a language: a selector knob clicks to each one
  on(LANGUAGE_BEATS[0], 'knob', 2.2, 8, 'ENGLISH.', { fadeOut: 2 }),
  on(LANGUAGE_BEATS[1], 'knobUp1', 2.2, 8, 'TAGALOG.', { fadeOut: 2 }),
  on(LANGUAGE_BEATS[2], 'knobUp2', 2.2, 8, 'TAGLISH.', { fadeOut: 2 }),
  // 4 → 5a: a dark shape passes close to the lens
  on(SWEEP_AT, 'windPass', 0.45, 55, 'the sweep passes the lens', { fadeOut: 12 }),
  // 5a. the camera breaks through the paper letters into the cards
  on(S.angleTitle.from + 163, 'pagesRush', 0.8, 40, 'the letters burst', { fadeOut: 4 }),
  on(S.angleTitle.from + 162, 'paperSlice', 1.2, 10, 'through the letter', { fadeOut: 2 }),
  on(S.angleTitle.from + 165, 'cardPlace', 0.7, 12, 'the angle cards take the frame'),
  // 5b. the cards step, twice
  on(CARD_STEPS[0] + 4, 'cardFlick', 1.2, 12, 'Proof-first moves to the centre'),
  on(CARD_STEPS[1] + 4, 'cardFlick', 1.2, 12, 'Question-first moves to the centre'),
  // 5b → 6. crash zoom: the lens drives in; the card slides aside; the rows land one by one
  on(CRASH_AT - 4, 'lensMotor', 0.4, 14, 'crash zoom onto Question-first', { fadeOut: 4 }),
  on(CRASH_AT + 10, 'paperSlide', 0.45, 20, 'the card slides aside', { fadeOut: 5 }),
  ...[0, 1, 2, 3, 4].map((i) => on(S.list.from + 25 + i * 10, 'softButton', 0.4, 8, `list row ${i + 1} lands`)),
  // 6 → 7. whip pan
  on(S.kitTitle.from - 2, 'swipe', 0.55, 24, 'whip pan to the Faceless Video Kit', { fadeOut: 6 }),
  // 8. four panels: a tape deck switches on, then each panel's own sound
  on(S.panels.from, 'tapeSwitch', 0.7, 24, 'hard cut into the four panels', { fadeOut: 6 }),
  { at: S.panels.from + 2 - DELAY, sfx: 'keys', volume: 1.8, dur: 16, fadeOut: 3, skip: 266, note: 'STARTING IMAGES types on' },
  on(S.panels.from + 15, 'micHit', 0.45, 18, 'SHORT drops in (voiceovers)', { fadeOut: 4 }),
  on(S.panels.from + 20, 'lensShutter', 0.5, 8, 'the starting-image slot appears'),
  on(S.panels.from + 30, 'micHit', 0.45, 18, 'TAGLISH drops in', { fadeOut: 4 }),
  on(S.panels.from + 45, 'buttonPush', 1.0, 8, 'the 8 punches in: a stopwatch button'),
  on(S.panels.from + 55, 'micHit', 0.5, 18, 'VOICEOVERS drops in', { fadeOut: 4 }),
  // 8 → 9. the doors unlatch and slide apart
  on(DOORS_AT - 8, 'latch', 0.5, 8, 'the seam opens: a latch'),
  on(DOORS_AT + 6, 'slidingDoor', 1.8, 32, 'the doors slide apart', { fadeOut: 8 }),
  // 9. the rail runs like film and stops dead on the freeze
  { at: FREEZE_AT - 45, sfx: 'projector', volume: 0.9, dur: 45, fadeIn: 8, fadeOut: 1, note: 'the rail runs, cut dead at the freeze' },
  on(FREEZE_AT, 'shutterHard', 0.8, 19, 'freeze: the shutter flash'),
  on(FREEZE_AT + 5, 'pageTurn', 0.8, 12, 'the Verify panel opens', { fadeOut: 3 }),
  { at: FREEZE_AT + 13 - DELAY, sfx: 'marker', volume: 0.45, dur: 12, fadeOut: 2, note: 'the marker loops the phrase' },
  on(FREEZE_AT + 27, 'penTick1', 0.6, 6, 'tick: product', { fadeOut: 2 }),
  on(FREEZE_AT + 33, 'penTick2', 2.0, 6, 'tick: claims', { fadeOut: 2 }),
  on(FREEZE_AT + 39, 'penTick3', 0.6, 6, 'tick: audio', { fadeOut: 2 }),
  // the rail fast-forwards one tab and stops on POST; its panel opens
  on(THAW_AT + 22, 'fastForward', 0.5, 26, 'the rail fast-forwards to POST', { skip: 95, fadeOut: 4 }),
  on(THAW_AT + 28, 'pageTurn', 0.9, 12, 'the Post panel opens, just after the reel stops', { fadeOut: 3 }),
  // 9 → 10. spin zoom
  on(SPIN_AT, 'swirl', 0.7, 24, 'spin zoom into the end card', { skip: 44, fadeOut: 6 }),
  // 10. the line breaks into sand, the sand blows, and is drawn back into the URL
  on(S.end.from + 79, 'sandOut', 1.2, 30, 'the line breaks into grains', { fadeOut: 10 }),
  { at: S.end.from + 79 - DELAY, sfx: 'sandWind', volume: 3.0, dur: 26, fadeIn: 4, fadeOut: 8, skip: 20, note: 'the grains boil' },
  on(URL_AT - 1, 'sandIn', 1.2, 31, 'the grains are drawn back into the URL', { skip: 20, fadeOut: 2 }),
  on(URL_AT, 'lockClick', 0.6, 10, 'the URL locks'),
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
