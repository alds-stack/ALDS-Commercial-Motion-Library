import { sceneDefaults, useVisualTheme } from '../themes/visual-theme';
import { AbsoluteFill, interpolate, useCurrentFrame, Easing } from 'remotion';
import { DigitRoll } from './DigitRoll';
import { AZ, DARK_GRID, FONT, useFormat, useSiteFonts } from './brand';

/** Context-level defaults (copy size / palette), editable per clip in the
 * workbench; the motion timing stays fixed. AIZERO hero look: dark grid,
 * Bebas Neue uppercase, accent words in the site's teal. */
export const TITLE_CARD_DEFAULTS = {
  fontSize: 132,
  ink: AZ.text,
  accent: AZ.accent,
  muted: AZ.muted,
  paper: AZ.bg,
};

/**
 * Title card: dark grid field (the site hero), statement set word by word,
 * `*accent*` words in teal, a teal bar growing beneath.
 */
export const PaperTitleCard: React.FC<{
  duration: number;
  words: { text: string; accent?: boolean }[];
  sub?: string;
  subDigits?: string;
  fontSize?: number;
  ink?: string;
  accent?: string;
  muted?: string;
  paper?: string;
}> = (props) => {
  useSiteFonts();
  const theme = useVisualTheme();
  const {duration, words, sub, subDigits, ...style} = props;
  const {fontSize: fontSizeProp, ink, accent, muted, paper} = {...sceneDefaults(theme, 'title-card', TITLE_CARD_DEFAULTS), ...style};
  const { V } = useFormat();
  const fontSize = V ? Math.min(fontSizeProp, 116) : fontSizeProp;
  const frame = useCurrentFrame();
  const fadeOut = interpolate(frame, [duration - 8, duration], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const underline = interpolate(frame, [16, 34], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.3, 0, 0.2, 1),
  });
  const subT = interpolate(frame, [10, 22], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        ...DARK_GRID,
        backgroundColor: paper,
        justifyContent: 'center',
        alignItems: 'center',
        opacity: fadeOut,
      }}
    >
      {/* faint teal bloom behind the words, like the hero's lit centre */}
      <AbsoluteFill style={{ background: 'radial-gradient(1000px 620px at 50% 46%, rgba(32,214,199,0.07), transparent 70%)' }} />
      <div style={{ textAlign: 'center', maxWidth: V ? 960 : 1560, position: 'relative', ...(V ? { marginTop: -120 } : {}) }}>
        <div
          style={{
            fontFamily: FONT.display, fontSize, fontWeight: 400, lineHeight: 1.02,
            color: ink, letterSpacing: '0.005em', textTransform: 'uppercase',
            display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: '0.22em',
          }}
        >
          {words.map((w, i) => {
            // `/` breaks the line and takes no beat in the word-by-word stagger
            if (w.text === '/') return <span key={i} style={{ flexBasis: '100%', height: 0 }} />;
            const beat = words.slice(0, i).filter((x) => x.text !== '/').length;
            const delay = 4 + beat * 4;
            const t = interpolate(frame, [delay, delay + 9], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
              easing: Easing.bezier(0.2, 0.75, 0.3, 1),
            });
            return (
              <span
                key={i}
                style={{
                  opacity: t,
                  transform: `scale(${1.28 - 0.28 * t})`,
                  filter: `blur(${(1 - t) * 7}px)`,
                  display: 'inline-block',
                  color: w.accent ? accent : undefined,
                }}
              >
                {w.text}
              </span>
            );
          })}
        </div>
        <div
          style={{
            height: 6, width: 220, margin: '40px auto 0', borderRadius: 3,
            background: accent, transform: `scaleX(${underline})`,
          }}
        />
        {sub ? (
          <div style={{ fontFamily: FONT.sans, fontWeight: 600, fontSize: 34, letterSpacing: '0.14em', color: muted, marginTop: 34, opacity: subT, textTransform: 'uppercase', display: 'flex', justifyContent: 'center', alignItems: 'baseline', gap: '0.5em' }}>
            {subDigits ? <DigitRoll value={subDigits} delay={12} fontSize={34} color={accent} /> : null}
            <span>{sub}</span>
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
