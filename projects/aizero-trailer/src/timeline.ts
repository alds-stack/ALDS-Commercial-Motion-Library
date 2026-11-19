// The film's clock. The music runs at 120 beats a minute, so one beat is exactly
// 15 frames at 30 fps. The title lands on the track's beat 4, which is frame 33.
// Every cut is on a beat (BRIEF.md, section 9).
export const FPS = 30;
export const BEAT = 15;
export const TITLE_BEAT = 4;
export const TITLE_FRAME = 33;

/** Film frame of a beat of the music. */
export const beatF = (beat: number) => TITLE_FRAME + (beat - TITLE_BEAT) * BEAT;

/** The list shot starts this many frames early: the wind-up and the six-frame crash end on beat 58. */
export const CRASH_LEAD = 12;

const span = (fromBeat: number | null, toBeat: number) => {
  const from = fromBeat === null ? 0 : beatF(fromBeat);
  return { from, duration: beatF(toBeat) - from };
};

export const SHOTS = {
  open: span(null, 13), // 0–168      cold open and title
  affiTitle: span(13, 20), // 168–273  AFFI ZERO type zoom
  affiSteps: span(20, 40), // 273–573  dive onto the steps (to beat 32), then the language card
  angleTitle: span(40, 53), // 573–768 ANGLE ZERO letters and burst
  angleCards: { from: beatF(53), duration: beatF(58) - CRASH_LEAD - beatF(53) }, // 768–831 the cards step twice
  list: { from: beatF(58) - CRASH_LEAD, duration: beatF(70) - beatF(58) + CRASH_LEAD }, // 831–1023 crash zoom landing on beat 58, then the list
  kitTitle: span(70, 76), // 1023–1113 FACELESS VIDEO KIT
  panels: span(76, 87), // 1113–1278   four panels
  steps: span(87, 108), // 1278–1593   five-step rail, freeze on Verify
  end: span(108, 124), // 1593–1833    end card
} as const;

export const TOTAL = beatF(124); // 1833 frames, 61.1 s

// moments inside shots that other files need
export const WINDOW_AT = beatF(32); // step 2's row starts growing into the language card
export const SWEEP_AT = beatF(40); // the sweeping shape hides this cut
export const FREEZE_AT = beatF(97); // the rail stops dead
export const THAW_AT = beatF(104); // the music drops out and the rail moves on
export const URL_AT = beatF(116); // the URL has formed
