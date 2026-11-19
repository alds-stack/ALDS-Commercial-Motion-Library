// Motion test: the first shots and the cuts between them, 9:16.
// It exists so the zooms and transitions can be judged in motion before the rest
// of the film is built. Sound effects only, no music yet.
import React from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile } from 'remotion';
import { OpenBumper, OPEN_DURATION } from './shots/OpenBumper';
import { AffiTitle, AFFI_TITLE_DURATION } from './shots/AffiTitle';
import { AffiDivePortal, AFFI_DIVE_DURATION, LANGUAGE_DURATION } from './shots/AffiDivePortal';

export const MOTION_TEST_SHOTS = {
  open: { from: 0, duration: OPEN_DURATION },
  affiTitle: { from: OPEN_DURATION, duration: AFFI_TITLE_DURATION },
  affiDive: { from: OPEN_DURATION + AFFI_TITLE_DURATION, duration: AFFI_DIVE_DURATION + LANGUAGE_DURATION },
} as const;

export const MOTION_TEST_TOTAL = OPEN_DURATION + AFFI_TITLE_DURATION + AFFI_DIVE_DURATION + LANGUAGE_DURATION;

// ---- sound effects, pinned to the picture ----
// Sources and licence: public/audio/ATTRIBUTION.md. `peak` is where each file is
// loudest, in frames from its start (measured). An effect is placed so its peak
// lands on the action: from = action - peak - 1 (the 1 is the encoder's audio delay).
const T2 = MOTION_TEST_SHOTS.affiTitle.from; // 165
const T3 = MOTION_TEST_SHOTS.affiDive.from; // 271
const PEAK = { hit: 2, deep: 5, zoom: 15, whoosh: 32, dive: 16, tunnel: 31, drum: 2 } as const;
const FILE = {
  hit: 'audio/sfx/mixkit-2299.mp3',
  deep: 'audio/sfx/mixkit-563.mp3',
  zoom: 'audio/sfx/mixkit-772.mp3',
  whoosh: 'audio/sfx/mixkit-1492.mp3',
  dive: 'audio/sfx/mixkit-1143.mp3',
  tunnel: 'audio/sfx/mixkit-1486.mp3',
  drum: 'audio/sfx/mixkit-546.mp3',
} as const;
type Cue = { at: number; sfx: keyof typeof FILE; volume: number; dur: number; fade?: number; note: string };
const at = (action: number, sfx: keyof typeof FILE) => Math.max(0, action - PEAK[sfx] - 1);
const CUTS_END = 25;

export const MOTION_TEST_SFX: Cue[] = [
  // the three cold-open cuts; all three are faded out by frame 25 so the black beat (27-32) is silent
  { at: 0, sfx: 'hit', volume: 0.55, dur: CUTS_END, fade: 3, note: 'cut 1' },
  { at: at(9, 'hit'), sfx: 'hit', volume: 0.62, dur: CUTS_END - at(9, 'hit'), fade: 3, note: 'cut 2' },
  { at: at(18, 'hit'), sfx: 'hit', volume: 0.7, dur: CUTS_END - at(18, 'hit'), fade: 3, note: 'cut 3' },
  { at: 33, sfx: 'deep', volume: 0.8, dur: 120, fade: 24, note: 'title comes up out of the black' },
  { at: at(T2 + 3, 'zoom'), sfx: 'zoom', volume: 0.8, dur: 37, note: 'push-through; AFFI lands big' },
  { at: at(T2 + 32, 'hit'), sfx: 'hit', volume: 0.45, dur: 34, note: 'ZERO is pushed into place' },
  { at: at(T3, 'whoosh'), sfx: 'whoosh', volume: 0.6, dur: 41, note: 'push-through into the dive' },
  { at: at(T3 + 49, 'dive'), sfx: 'dive', volume: 0.75, dur: 118, fade: 30, note: 'the dive, landing on the cushion' },
  { at: at(T3 + 158, 'hit'), sfx: 'hit', volume: 0.28, dur: 30, note: 'step 2 lifts' },
  { at: at(T3 + 193, 'tunnel'), sfx: 'tunnel', volume: 0.6, dur: 78, fade: 22, note: 'the row grows into the window' },
  { at: at(T3 + 216, 'hit'), sfx: 'hit', volume: 0.55, dur: 34, note: 'ENGLISH.' },
  { at: at(T3 + 228, 'hit'), sfx: 'hit', volume: 0.7, dur: 34, note: 'TAGALOG.' },
  { at: at(T3 + 240, 'drum'), sfx: 'drum', volume: 0.8, dur: MOTION_TEST_TOTAL - at(T3 + 240, 'drum'), fade: 26, note: 'TAGLISH.' },
];

export const MotionTest: React.FC = () => (
  <AbsoluteFill style={{ background: '#000000' }}>
    {MOTION_TEST_SFX.map((c, i) => (
      <Sequence key={`sfx-${i}`} from={c.at} durationInFrames={c.dur}>
        <Audio
          src={staticFile(FILE[c.sfx])}
          volume={c.fade ? (f) => interpolate(f, [c.dur - (c.fade ?? 0), c.dur], [c.volume, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : c.volume}
        />
      </Sequence>
    ))}
    <Sequence from={MOTION_TEST_SHOTS.open.from} durationInFrames={MOTION_TEST_SHOTS.open.duration}>
      <OpenBumper />
    </Sequence>
    <Sequence from={MOTION_TEST_SHOTS.affiTitle.from} durationInFrames={MOTION_TEST_SHOTS.affiTitle.duration}>
      <AffiTitle />
    </Sequence>
    <Sequence from={MOTION_TEST_SHOTS.affiDive.from} durationInFrames={MOTION_TEST_SHOTS.affiDive.duration}>
      <AffiDivePortal />
    </Sequence>
  </AbsoluteFill>
);
