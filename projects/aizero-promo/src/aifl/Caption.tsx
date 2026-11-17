import { useVisualTheme, sceneDefaults } from '../themes/visual-theme';
import { interpolate, useCurrentFrame } from 'remotion';
import { AZ, FONT, V_CAPTION_BOTTOM, useFormat, useSiteFonts } from './brand';

/** Context-level defaults, editable per clip in the workbench. */
export const CAPTION_DEFAULTS = {
  bottom: 56,
  fontSize: 56,
  color: AZ.text,
  accent: AZ.accent,
};

/** Screen-space narration caption in the site's nav-dock style: a dark pill
 * with Inter 600 (sentence case), led by a teal square. Sized for phone
 * playback (aesthetic rule Q11: captions >= 56px) and readable over both the
 * light and the dark sections. Fades/rises in over 8 frames, out over the last 8. */
export const Caption: React.FC<{
  text: string;
  duration: number;
  bottom?: number;
  fontSize?: number;
  color?: string;
  accent?: string;
}> = (props) => {
  useSiteFonts();
  const theme = useVisualTheme();
  const {text, duration, ...style} = props;
  const {fontSize, color, accent, bottom: bottomProp} = {...sceneDefaults(theme, 'caption', CAPTION_DEFAULTS), ...style};
  const { V } = useFormat();
  const bottom = V ? V_CAPTION_BOTTOM : bottomProp;
  const frame = useCurrentFrame();
  const inT = interpolate(frame, [0, 8], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const outT = interpolate(frame, [duration - 8, duration], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        bottom,
        display: 'flex',
        alignItems: 'center',
        gap: 20,
        padding: '18px 32px 20px 28px',
        borderRadius: 16,
        background: 'rgba(14,14,14,0.92)',
        border: '1px solid rgba(255,255,255,0.09)',
        boxShadow: `0 10px 30px rgba(${AZ.shadowRgb},0.28)`,
        fontFamily: FONT.sans,
        fontWeight: 600,
        fontSize,
        lineHeight: 1,
        letterSpacing: '-0.01em',
        ...(V ? { whiteSpace: 'pre-line', maxWidth: 840, width: 'max-content', textAlign: 'center' as const, lineHeight: 1.15, textWrap: 'balance' as const, display: 'block' } : { whiteSpace: 'nowrap' }),
        color,
        opacity: inT * outT,
        transform: `translate(-50%, ${(1 - inT) * 8}px)`,
        pointerEvents: 'none',
      }}
    >
      <span style={{ width: 13, height: 13, borderRadius: 2, background: accent, display: 'inline-block', flexShrink: 0, ...(V ? { marginRight: 18, verticalAlign: '0.12em' } : {}) }} />
      {V ? text : <span>{text}</span>}
    </div>
  );
};
