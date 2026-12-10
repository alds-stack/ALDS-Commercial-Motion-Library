// The fast cut's clock. Music first: every cut sits on the beat grid measured from the
// track (scripts/media.cjs has the numbers). Positions are written in beats and turned
// into frames only here, so rounding never accumulates.
export const FPS = 24; // the films are 24 fps; the cut keeps their cadence
export const BEAT_S = 0.4615578; // 129.99 BPM
export const BEAT_F = BEAT_S * FPS; // 11.077 frames

/** Frame of a beat position. */
export const fb = (beat: number) => Math.round(beat * BEAT_F);

// Sections, in beats. The music steps up at beat 8, drops out for one bar at beat 40
// and comes back at beat 44, and the picture is built on those three moments.
export const AT = {
  hook: 0,
  black: 7.5, // half a beat of black before the step
  title: 8, // the step: ALDS
  body: 11,
  site: 34,
  end: 40, // the bar where the music drops out
  hit: 44, // the music comes back: the address
  total: 48,
} as const;

export const TOTAL = fb(AT.total); // 532 frames, 22.2 s
