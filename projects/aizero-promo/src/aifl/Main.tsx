import { useVisualTheme, themePaint, themeAsset } from '../themes/visual-theme';
import { AbsoluteFill, Audio, Sequence } from 'remotion';
import { SceneOpen } from './live/SceneOpen';
import { SceneFlyIn } from './live/SceneFlyIn';
import { SceneDetail } from './live/SceneDetail';
import { ScenePapers } from './live/ScenePapers';
import { SceneWbr } from './live/SceneWbr';
import { PaperTitleCard } from './PaperTitleCard';
import { SceneOutroLive } from './live/SceneOutroLive';
import { FlashCut } from './FlashCut';
import { Caption } from './Caption';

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
  card2: { text: 'Plan an angle, then / *prepare* *a* *faceless* *video.*', sub: 'free tools in one download', subDigits: '2' },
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

// keyboard only plays under the Affi Zero write-in (44f); everything else plays out
export const sfxDuration = (s: { from: number; src: string }) =>
  s.src === 'keyboard.mp3' ? 44 : 90;

// bottom-strip narration over the live shots (absolute frames; outro stays clean)
export const CAPTIONS = [
  { from: 90, duration: 40, text: 'Free bundle · ₱999 · ₱1,499' },
  // (the hero-card annotation lives inside SceneOpen as a 3D floating note)
  { from: 318, duration: 44, text: 'Free tools · Workflow · Resources' },
  { from: 395, duration: 55, text: 'Follow the workflow' },
  { from: 477, duration: 68, text: 'From product research to posting' },
  { from: 633, duration: 72, text: 'Angle Zero + Faceless Video Kit' },
  { from: 789, duration: 78, text: 'English, Tagalog or Taglish dialogue' },
] as const;

// Sound design pinned to animation beats (absolute frames). Template audio
// (see public/audio/ATTRIBUTION.md): whooshes on camera moves, impacts on
// landings, a riser into the finale, sparkle on the reveal.
export const SFX: { from: number; src: string; volume: number }[] = [
  // brand open: soft transition as the lockup lands, whoosh into the pricing section
  { from: 12, src: 'transition-soft.mp3', volume: 0.4 },
  { from: 78, src: 'whoosh-fast.mp3', volume: 0.45 },
  // hero card: whoosh up on the pop, sparkle on the beam, snap on the reseat
  { from: 127, src: 'whoosh-big.mp3', volume: 0.5 },
  { from: 141, src: 'sparkle.mp3', volume: 0.35 },
  { from: 204, src: 'transition-snap.mp3', volume: 0.5 },
  { from: 220, src: 'swoosh-quick.mp3', volume: 0.4 }, // title card 1
  // deal shot: soft transition into the pile close-up, a whoosh per departing
  // card (local 36 / 42 / 48), then the swoosh up to the route tabs
  { from: 277, src: 'transition-soft.mp3', volume: 0.4 },
  { from: 308, src: 'whoosh-big.mp3', volume: 0.5 }, // pull-back + first deal
  { from: 317, src: 'whoosh-fast.mp3', volume: 0.4 },
  { from: 323, src: 'whoosh-fast.mp3', volume: 0.32 },
  { from: 388, src: 'whoosh-big.mp3', volume: 0.5 }, // swoosh up to the tabs
  { from: 435, src: 'whoosh-fast.mp3', volume: 0.36 }, // other routes step back
  { from: 451, src: 'click-camera.mp3', volume: 0.6 }, // click "See the steps"
  { from: 455, src: 'swoosh-quick.mp3', volume: 0.35 }, // push-in
  // workflow tabs embed under one transition sweep
  { from: 475, src: 'transition-soft.mp3', volume: 0.45 },
  { from: 565, src: 'swoosh-quick.mp3', volume: 0.4 }, // title card 2
  // download options stack: soft transition, click as the last one seats
  { from: 623, src: 'transition-soft.mp3', volume: 0.45 },
  { from: 684, src: 'click-camera.mp3', volume: 0.45 },
  { from: 725, src: 'swoosh-quick.mp3', volume: 0.4 }, // title card 3
  // Affi Zero section writes itself over typing, then a pop per landing step
  { from: 779, src: 'transition-soft.mp3', volume: 0.4 },
  { from: 781, src: 'keyboard.mp3', volume: 0.34 },
  { from: 832, src: 'pop.mp3', volume: 0.4 },
  { from: 840, src: 'pop.mp3', volume: 0.36 },
  { from: 848, src: 'pop.mp3', volume: 0.32 },
  { from: 885, src: 'swoosh-quick.mp3', volume: 0.4 }, // title card 4
  // outro: riser under the assembly, impact as the wordmark stamps, sparkle on the rule
  { from: 945, src: 'riser-cine.mp3', volume: 0.5 },
  { from: 980, src: 'impact-cine.mp3', volume: 0.55 },
  { from: 1005, src: 'sparkle.mp3', volume: 0.3 },
];

export const AiflMain: React.FC = () => {
  const theme = useVisualTheme();
  const paint = (css: string) => themePaint(theme, css);
  const asset = (src: string) => themeAsset(theme, src);

  return (
    <AbsoluteFill style={{ backgroundColor: paint('#050505') }}>
      {/* beat-pinned promo sound effects (no music bed — SFX only) */}
      {SFX.map((s, i) => (
        <Sequence
          key={`sfx-${i}`}
          from={s.from}
          durationInFrames={sfxDuration(s)}
        >
          <Audio src={asset(`audio/${s.src}`)} volume={s.volume} />
        </Sequence>
      ))}
      <Sequence from={AIFL_SHOTS.morning.from} durationInFrames={AIFL_SHOTS.morning.duration}>
        <SceneOpen />
      </Sequence>
      <Sequence from={AIFL_SHOTS.card1.from} durationInFrames={AIFL_SHOTS.card1.duration}>
        <PaperTitleCard
          duration={AIFL_SHOTS.card1.duration}
          words={parseWords(TITLE_CARDS.card1.text)}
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
          words={parseWords(TITLE_CARDS.card2.text)}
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
          words={parseWords(TITLE_CARDS.cardWbr.text)}
        />
      </Sequence>
      <Sequence from={AIFL_SHOTS.wbr.from} durationInFrames={AIFL_SHOTS.wbr.duration}>
        <SceneWbr />
      </Sequence>
      <Sequence from={AIFL_SHOTS.card3.from} durationInFrames={AIFL_SHOTS.card3.duration}>
        <PaperTitleCard
          duration={AIFL_SHOTS.card3.duration}
          words={parseWords(TITLE_CARDS.card3.text)}
        />
      </Sequence>
      <Sequence from={AIFL_SHOTS.outro.from} durationInFrames={AIFL_SHOTS.outro.duration}>
        <SceneOutroLive />
      </Sequence>
      {/* narration captions over the live shots (under the flash cuts) */}
      {CAPTIONS.map((c) => (
        <Sequence key={c.from} from={c.from} durationInFrames={c.duration}>
          <Caption text={c.text} duration={c.duration} />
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
