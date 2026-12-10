// The sound effects, as one table. Every cue is pinned to the frame where the picture
// does the thing the sound belongs to (a cut, a landing, a camera move), and each file
// is started early by the time its own attack takes, so the loudest instant lands on
// that frame. Files are CC0 from Freesound: public/audio/sfx/FREESOUND-CREDITS.md.
import React from 'react';
import { Audio, Sequence, interpolate, staticFile } from 'remotion';
import { AT, FPS, fb } from './beats';
import { BODY_GROUP_FROM, LAND_GROUP } from './Body';
import { hookCuts, type HookKind } from './Hook';
import { COUNT_AT, PULL_FROM } from './Studio';

// The rendered sound comes out 43 ms behind the picture on this pipeline (measured on
// the first fast-cut render, Remotion 4.0.484 to AAC 48 kHz in MP4; BRIEF section 11).
const OUTPUT_OFFSET_S = 0.043;

// file, and where in it the attack is (seconds, measured from the 10 ms loudness curve)
const SOUND = {
  shutterA: { src: 'fs-270435.mp3', peak: 0.08 }, // Canon 5D shutter
  shutterB: { src: 'fs-337231.mp3', peak: 0.04 }, // Pentax ME shutter
  riser: { src: 'fs-669964.mp3', peak: 2.73 }, // white-noise build, gone 0.3 s after its peak
  impact: { src: 'fs-812738.mp3', peak: 0.105 }, // low cinematic impact, 1.4 s tail
  stab: { src: 'fs-736850.mp3', peak: 0.025 }, // low hit with reverb
  swish: { src: 'fs-877976.mp3', peak: 0.11 }, // short bright swish
  whoosh: { src: 'fs-427823.mp3', peak: 0.205 }, // bamboo whoosh, more body
  swoosh: { src: 'fs-444640.mp3', peak: 0.12 }, // broad, half a second long
  reverse: { src: 'fs-774635.mp3', peak: 2.88 }, // reversed cymbal, peaks at its last sample
  reverseLow: { src: 'fs-674292.mp3', peak: 2.66 }, // reversed crash, lower
  sparkle: { src: 'fs-880771.mp3', peak: 0.03 }, // air and small bells
} as const;

type Cue = {
  /** the frame the attack lands on */
  at: number;
  sound: keyof typeof SOUND;
  volume: number;
  /** skip this much of the start of the file (seconds), fading in over four frames */
  skip?: number;
  /** stop after this many frames, fading out over the last four */
  len?: number;
};

const cues = (hook: HookKind): Cue[] => {
  const list: Cue[] = [];

  // hook: a shutter on every cut (one frame of film per count). Two cameras take turns;
  // in the quarter-beat burst the shutters step down so the riser takes over.
  const cuts = hookCuts(hook);
  const burstFrom = cuts.findIndex((c) => c.beats <= 0.25);
  cuts.forEach((c, i) => {
    const inBurst = burstFrom >= 0 && i >= burstFrom && c.beats <= 0.25;
    const volume = inBurst ? Math.max(0.16, 0.3 - 0.03 * (i - burstFrom)) : c.beats >= 0.75 ? 0.4 : 0.34;
    list.push({ at: c.from, sound: i % 2 === 0 ? 'shutterA' : 'shutterB', volume });
  });
  // the riser tops out where the picture goes dark, and is gone by the title
  list.push({ at: fb(AT.black), sound: 'riser', volume: 0.5 });

  // title: the one heavy impact of the film
  list.push({ at: fb(AT.title), sound: 'impact', volume: 0.44 });

  // body: one whoosh per whip between categories, two samples taking turns
  BODY_GROUP_FROM.forEach((from, g) => {
    if (g === LAND_GROUP) return;
    list.push({ at: from, sound: g % 2 === 0 ? 'whoosh' : 'swish', volume: g === 0 ? 0.42 : 0.5 });
  });
  // the landing: the last second of a reversed cymbal pulls into it, then a low hit
  const land = BODY_GROUP_FROM[LAND_GROUP];
  list.push({ at: land, sound: 'reverse', volume: 0.42, skip: 1.85 });
  list.push({ at: land, sound: 'stab', volume: 0.6 });

  // studio: the camera pulls back (a long swoosh), then a shutter as the count lands
  const site = fb(AT.site);
  list.push({ at: site + PULL_FROM + 5, sound: 'swoosh', volume: 0.3, len: 20 });
  list.push({ at: site + COUNT_AT, sound: 'shutterA', volume: 0.4 });

  // end card: a quiet swish as the letters rise; a reversed crash through the bar where
  // the music drops out; a hit and a sparkle as the address lands with the music
  const end = fb(AT.end);
  const hit = fb(AT.hit);
  list.push({ at: end + 3, sound: 'swish', volume: 0.3 });
  list.push({ at: hit, sound: 'reverseLow', volume: 0.4, skip: 0.9 });
  list.push({ at: hit, sound: 'stab', volume: 0.62 });
  list.push({ at: hit + 1, sound: 'sparkle', volume: 0.75 });
  return list;
};

export const SFX_COUNT = (hook: HookKind) => cues(hook).length;

export const Sfx: React.FC<{ hook: HookKind }> = ({ hook }) => (
  <>
    {cues(hook).map((c, i) => {
      const s = SOUND[c.sound];
      const skipF = Math.round((c.skip ?? 0) * FPS);
      // start = where the attack should land, less the attack's own delay, less the output offset
      let from = Math.round(c.at - (s.peak - (c.skip ?? 0)) * FPS - OUTPUT_OFFSET_S * FPS);
      let trim = skipF;
      if (from < 0) {
        trim -= from;
        from = 0;
      }
      const fadeIn = c.skip ? 4 : 0;
      const len = c.len;
      const volume = (f: number) => {
        let v = c.volume;
        if (fadeIn) v *= interpolate(f, [0, fadeIn], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
        if (len) v *= interpolate(f, [len - 4, len], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
        return v;
      };
      return (
        <Sequence key={i} from={from} durationInFrames={len} layout="none">
          <Audio src={staticFile(`audio/sfx/${s.src}`)} trimBefore={trim || undefined} volume={volume} />
        </Sequence>
      );
    })}
  </>
);
