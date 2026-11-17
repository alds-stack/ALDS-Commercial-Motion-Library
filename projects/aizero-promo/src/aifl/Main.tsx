import { useVisualTheme, themePaint, themeAsset } from '../themes/visual-theme';
import { AbsoluteFill, Audio, Sequence, interpolate } from 'remotion';
import { SceneOpen } from './live/SceneOpen';
import { SceneFlyIn } from './live/SceneFlyIn';
import { SceneDetail } from './live/SceneDetail';
import { ScenePapers } from './live/ScenePapers';
import { SceneWbr } from './live/SceneWbr';
import { PaperTitleCard } from './PaperTitleCard';
import { SceneOutroLive } from './live/SceneOutroLive';
import { FlashCut } from './FlashCut';
import { Caption } from './Caption';
import { useFormat } from './brand';

// ~36.2s @ 30fps — AIZERO promo on the Ink Press structure (10 shots). Both
// wordmark moments (brand open, outro sign-off) hold a full second once fully on.
export const AIFL_SHOTS = {
  morning: { from: 0, duration: 220 },  // 0–7.3s  AIZERO open → pricing → Affi Zero hero card
  card1: { from: 220, duration: 55 },   // 7.3–9.2s "Plan your next product video."
  table: { from: 275, duration: 190 },  // 9.2–15.5s start-here cards deal → Workflow route → click
  macro: { from: 465, duration: 100 },  // 15.5–18.8s workflow step tabs embed
  card2: { from: 565, duration: 55 },   // 18.8–20.7s "Plan an angle, then prepare a faceless video."
  chart: { from: 620, duration: 105 },  // 20.7–24.2s free-bundle download options stack
  cardWbr: { from: 725, duration: 50 }, // 24.2–25.8s "Ikaw ang pipili ng scenes at language."
  wbr: { from: 775, duration: 110 },    // 25.8–29.5s Affi Zero section writes itself
  card3: { from: 885, duration: 55 },   // 29.5–31.3s "Start with the free bundle."
  outro: { from: 940, duration: 145 },  // 31.3–36.2s group photo + AIZERO sign-off (+1s hold)
} as const; // sum = 1085

export const AIFL_TOTAL = 1085;

// title-card copy (all lines are the site's own copy): space-separated words,
// `*word*` = teal accent, a lone `/` = line break (the site's two-line heading:
// line 1 white, line 2 teal). Single source for the render and the workbench manifest.
export const TITLE_CARDS = {
  card1: { text: 'Plan your next / *product* *video.*' },
  card2: { text: 'Plan an angle, then / *prepare* *a* *faceless* *video.*', vText: 'Plan an angle, then / *prepare* *a* / *faceless* *video.*', sub: 'free tools in one download', subDigits: '2' },
  cardWbr: { text: 'Ikaw ang pipili ng / *scenes* *at* *language.*' },
  card3: { text: 'Start with / *the* *free* *bundle.*' },
} as const;

export const parseWords = (text: string): { text: string; accent?: boolean }[] =>
  text
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const m = w.match(/^\*(.+)\*$/);
      return m ? { text: m[1], accent: true } : { text: w };
    });

// flash cuts straddle these hard cuts (from = cut − 5, 10f long)
export const FLASH_CUTS = [AIFL_SHOTS.table.from, AIFL_SHOTS.macro.from, AIFL_SHOTS.chart.from, AIFL_SHOTS.wbr.from];

// Measured file envelopes (frames from file start to the loudest 33ms window):
// click 5, impact 16, pop 1, riser 22, sparkle 43 (onset 36), swoosh-quick 8,
// snap 3, transition-soft 13, whoosh-big 21, whoosh-fast 21. Pins below put the
// PEAK on the visual action: from = action − peak − 1 (output offset).
// keyboard plays only under the write-in; the riser is cut (with a fade) at the
// impact so the hit reads.
export const sfxDuration = (s: { from: number; src: string }) =>
  s.src === 'keyboard.mp3' ? 32 : s.src === 'riser-cine.mp3' ? 36 : 90;
export const sfxFade = (s: { src: string }) => (s.src === 'riser-cine.mp3' ? 8 : 0);

// bottom-strip narration over the live shots (absolute frames; outro stays clean)
// `v`: optional 9:16 text with a hand-placed line break (`\n`), used where the
// automatic wrap would start a line with a separator
export const CAPTIONS: { from: number; duration: number; text: string; v?: string }[] = [
  { from: 90, duration: 40, text: 'Free bundle · ₱999 · ₱1,499' },
  // (the hero-card annotation lives inside SceneOpen as a 3D floating note)
  { from: 318, duration: 44, text: 'Free tools · Workflow · Resources', v: 'Free tools · Workflow\nResources' },
  { from: 395, duration: 55, text: 'For TikTok Shop and Shopee affiliate posts' },
  { from: 477, duration: 68, text: 'From product research to posting' },
  { from: 662, duration: 48, text: 'Angle Zero + Faceless Video Kit' },
  { from: 833, duration: 47, text: 'English, Tagalog or Taglish dialogue' }, // as step 2 lands
];

// ---- music bed -------------------------------------------------------------
// "Cat Walk" by Arulo (Mixkit Stock Music Free License), 130.0 BPM, beat grid
// t0 = 0.7245 s, T = 0.46158 s (least-squares fit, residual 16.7 ms). The excerpt
// is pre-cut to public/audio/bgm/cat-walk-aizero.wav so the film and the
// workbench play identical audio: source start 6.3284 s puts the kick entry
// (beat 32, 15.495 s) on the cut into the deal shot (frame 275), plus the
// measured 1.28f output offset (cut at 6.3711 s). Result: cuts 220/275/565/
// 620/775/885/940 within 1.5f of a beat, outro start on a bar downbeat, the
// wordmark impact (982) 0.8f from beat 83. 0.3 s fade-in, 1.6 s fade-out baked in.
//
// Alternative: "Tonight" by Michael Ramir C. (Mixkit), hip hop, 104.99 BPM, grid
// residual 9 ms RMS; dense and loud from 2 s in (excerpt alone -6.5 LUFS). Source
// start 18.628 s (+1.28f offset -> cut at 18.6707 s) puts a strong kick on the
// wordmark impact (0.04f) and a drum hit on the cut into the deal shot; the music
// dips under the outro assembly and lifts 9 dB on the impact. Ducks baked in under
// the hero rise (-5 dB), the "See the steps" click and the impact (-6 dB) so those
// actions read over the beat. Volume matches Cat Walk's bed (~-19.4 LUFS).
export const BGM_TRACKS = {
  'cat-walk': { src: 'audio/bgm/cat-walk-aizero.wav', volume: 0.45, label: 'Cat Walk · Arulo (Mixkit)' },
  tonight: { src: 'audio/bgm/tonight-aizero.wav', volume: 0.226, label: 'Tonight · Michael Ramir C. (Mixkit)' },
} as const;
export type MusicId = keyof typeof BGM_TRACKS;
export const BGM = BGM_TRACKS['cat-walk']; // default (workbench manifest uses this one)

// Sound design pinned to animation beats (absolute frames). Template audio
// (see public/audio/ATTRIBUTION.md): whooshes on camera moves, impacts on
// landings, a riser into the finale, sparkle on the reveal.
export const SFX: { from: number; src: string; volume: number }[] = [
  { from: 12, src: 'transition-soft.mp3', volume: 0.4 }, // lockup lands (~25)
  { from: 62, src: 'whoosh-fast.mp3', volume: 0.45 }, // peak 84: brand → pricing
  { from: 112, src: 'whoosh-big.mp3', volume: 0.5 }, // peak 134: push-in + card rise
  { from: 106, src: 'sparkle.mp3', volume: 0.35 }, // onset 142: beam lap 1
  { from: 208, src: 'transition-snap.mp3', volume: 0.5 }, // peak 211: reseat touchdown
  { from: 220, src: 'swoosh-quick.mp3', volume: 0.4 }, // title card 1
  { from: 277, src: 'transition-soft.mp3', volume: 0.4 }, // pile close-up
  { from: 298, src: 'whoosh-big.mp3', volume: 0.5 }, // peak 320: pull-back + first deals
  { from: 304, src: 'whoosh-fast.mp3', volume: 0.34 }, // peak 326: last deal
  { from: 374, src: 'whoosh-big.mp3', volume: 0.5 }, // peak 396: swoosh up to the tabs
  { from: 415, src: 'whoosh-fast.mp3', volume: 0.32 }, // peak 437: other routes step back
  { from: 445, src: 'click-camera.mp3', volume: 0.6 }, // peak 451: click "See the steps"
  { from: 449, src: 'swoosh-quick.mp3', volume: 0.35 }, // peak 457: push-in
  { from: 475, src: 'transition-soft.mp3', volume: 0.45 }, // workflow tabs embed
  { from: 565, src: 'swoosh-quick.mp3', volume: 0.4 }, // title card 2
  { from: 623, src: 'transition-soft.mp3', volume: 0.45 }, // options stack
  { from: 678, src: 'click-camera.mp3', volume: 0.8 }, // peak 684: last option seats
  { from: 725, src: 'swoosh-quick.mp3', volume: 0.4 }, // title card 3
  { from: 779, src: 'transition-soft.mp3', volume: 0.4 },
  { from: 781, src: 'keyboard.mp3', volume: 0.34 }, // under the write-in (781–812)
  { from: 828, src: 'pop.mp3', volume: 0.68 }, // steps land 829 / 837 / 845 (over the full groove)
  { from: 836, src: 'pop.mp3', volume: 0.63 },
  { from: 844, src: 'pop.mp3', volume: 0.58 },
  { from: 885, src: 'swoosh-quick.mp3', volume: 0.4 }, // title card 4
  { from: 945, src: 'riser-cine.mp3', volume: 0.42 }, // under the assembly, cut at 981
  { from: 966, src: 'impact-cine.mp3', volume: 0.62 }, // peak 982: wordmark stamps
  { from: 962, src: 'sparkle.mp3', volume: 0.8 }, // onset 998: rule draws
];

/** inputProps: `bgm` (default true) — false renders the effects-only version from
 * the same timeline (`--props=props-nobgm.json`); `music` picks the track
 * (default 'cat-walk'; `--props=props-tonight.json` for Tonight). */
export const AiflMain: React.FC<{ bgm?: boolean; music?: MusicId }> = ({ bgm = true, music = 'cat-walk' }) => {
  const track = BGM_TRACKS[music] ?? BGM;
  const { V } = useFormat();
  const tt = (c: { text: string; vText?: string }) => parseWords(V && c.vText ? c.vText : c.text);
  const theme = useVisualTheme();
  const paint = (css: string) => themePaint(theme, css);
  const asset = (src: string) => themeAsset(theme, src);

  return (
    <AbsoluteFill style={{ backgroundColor: paint('#050505') }}>
      {/* beat-pinned promo sound effects (no music bed — SFX only) */}
      {bgm ? (
        <Sequence from={0} durationInFrames={AIFL_TOTAL}>
          <Audio src={asset(track.src)} volume={track.volume} />
        </Sequence>
      ) : null}
      {SFX.map((s, i) => (
        <Sequence
          key={`sfx-${i}`}
          from={s.from}
          durationInFrames={sfxDuration(s)}
        >
          <Audio
            src={asset(`audio/${s.src}`)}
            volume={sfxFade(s) ? (f) => interpolate(f, [sfxDuration(s) - sfxFade(s), sfxDuration(s)], [s.volume, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : s.volume}
          />
        </Sequence>
      ))}
      <Sequence from={AIFL_SHOTS.morning.from} durationInFrames={AIFL_SHOTS.morning.duration}>
        <SceneOpen />
      </Sequence>
      <Sequence from={AIFL_SHOTS.card1.from} durationInFrames={AIFL_SHOTS.card1.duration}>
        <PaperTitleCard
          duration={AIFL_SHOTS.card1.duration}
          words={tt(TITLE_CARDS.card1)}
        />
      </Sequence>
      <Sequence from={AIFL_SHOTS.table.from} durationInFrames={AIFL_SHOTS.table.duration}>
        <SceneFlyIn />
      </Sequence>
      <Sequence from={AIFL_SHOTS.macro.from} durationInFrames={AIFL_SHOTS.macro.duration}>
        <SceneDetail />
      </Sequence>
      <Sequence from={AIFL_SHOTS.card2.from} durationInFrames={AIFL_SHOTS.card2.duration}>
        <PaperTitleCard
          duration={AIFL_SHOTS.card2.duration}
          words={tt(TITLE_CARDS.card2)}
          sub={TITLE_CARDS.card2.sub}
          subDigits={TITLE_CARDS.card2.subDigits}
        />
      </Sequence>
      <Sequence from={AIFL_SHOTS.chart.from} durationInFrames={AIFL_SHOTS.chart.duration}>
        <ScenePapers />
      </Sequence>
      <Sequence from={AIFL_SHOTS.cardWbr.from} durationInFrames={AIFL_SHOTS.cardWbr.duration}>
        <PaperTitleCard
          duration={AIFL_SHOTS.cardWbr.duration}
          words={tt(TITLE_CARDS.cardWbr)}
        />
      </Sequence>
      <Sequence from={AIFL_SHOTS.wbr.from} durationInFrames={AIFL_SHOTS.wbr.duration}>
        <SceneWbr />
      </Sequence>
      <Sequence from={AIFL_SHOTS.card3.from} durationInFrames={AIFL_SHOTS.card3.duration}>
        <PaperTitleCard
          duration={AIFL_SHOTS.card3.duration}
          words={tt(TITLE_CARDS.card3)}
        />
      </Sequence>
      <Sequence from={AIFL_SHOTS.outro.from} durationInFrames={AIFL_SHOTS.outro.duration}>
        <SceneOutroLive />
      </Sequence>
      {/* narration captions over the live shots (under the flash cuts) */}
      {CAPTIONS.map((c) => (
        <Sequence key={c.from} from={c.from} durationInFrames={c.duration}>
          <Caption text={V && c.v ? c.v : c.text} duration={c.duration} />
        </Sequence>
      ))}
      {/* flash cuts straddling scene changes */}
      {FLASH_CUTS.map((cut) => (
        <Sequence key={cut} from={cut - 5} durationInFrames={10}>
          <FlashCut duration={10} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
