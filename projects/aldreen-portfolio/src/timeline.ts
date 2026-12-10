// The film's clock: 30 fps on a 120 BPM grid, so one beat is 15 frames and music can
// be laid under the cut later with every cut on a beat (BRIEF.md, section 7).
export const FPS = 30;
export const BEAT = 15;
const b = (beat: number) => beat * BEAT;
const span = (from: number, to: number) => ({ from: b(from), duration: b(to) - b(from) });

export const SHOTS = {
  open: span(0, 14), //     0–210    cold open, pull back into the studio, dive into the About screen
  about: span(14, 28), //   210–420  portrait, then name, role and the lead line
  featured: span(28, 45), // 420–675 three featured films
  range: span(45, 57), //   675–855  creative range, four categories
  process: span(57, 67), // 855–1005 seven steps
  end: span(67, 75), //     1005–1125 end card
} as const;

export const TOTAL = b(75); // 1125 frames, 37.5 s

// ---- moments inside the open ----
export const COLD_CUTS = [0, b(2), b(4)] as const; // the three stills
export const PULL_FROM = b(6); // 90: the pull back out of the screen starts
export const PULL_LAND = b(8); // 120: the studio is in frame
export const COUNT_AT = b(9); // 135: "14 FILMS"
export const DIVE_FROM = b(12); // 180: the dive towards the About screen
export const DIVE_LAND = b(14); // 210: the About page fills the frame (= SHOTS.about.from)

// ---- transitions between shots (frames, in film time) ----
export const PUSH_LEN = 12; // about -> featured: the next frame of the strip pushes up
export const WHIP_LEN = 10; // featured -> range: whip pan
export const FOCUS_OUT = 6; // range -> process: focus pull, out then in
export const FOCUS_IN = 9;
export const SWEEP_LEN = 14; // process -> end: light sweep
