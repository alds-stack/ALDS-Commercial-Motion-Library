import { useVisualTheme, sceneDefaults } from '../themes/visual-theme';
import { interpolate, useCurrentFrame } from 'remotion';
import { AZ, FONT, useSiteFonts } from './brand';

/** Context-level defaults, editable per clip in the workbench. */
export const CAPTION_DEFAULTS = {
  bottom: 64,
  fontSize: 20,
  color: AZ.text,
  accent: AZ.accent,
};

/** Screen-space narration caption in the site's nav-dock style: a dark pill
 * with small uppercase Inter, led by a teal square. Readable over both the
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
  const {fontSize, color, accent, bottom} = {...sceneDefaults(theme, 'caption', CAPTION_DEFAULTS), ...style};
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
        gap: 14,
        padding: '13px 22px 13px 20px',
        borderRadius: 11,
        background: 'rgba(14,14,14,0.92)',
        border: '1px solid rgba(255,255,255,0.09)',
        boxShadow: `0 10px 30px rgba(${AZ.shadowRgb},0.28)`,
        fontFamily: FONT.sans,
        fontWeight: 600,
        fontSize,
        lineHeight: 1,
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
        whiteSpace: 'nowrap',
        color,
        opacity: inT * outT,
        transform: `translate(-50%, ${(1 - inT) * 8}px)`,
        pointerEvents: 'none',
      }}
    >
      <span style={{ width: 7, height: 7, borderRadius: 1, background: accent, display: 'inline-block' }} />
      <span>{text}</span>
    </div>
  );
};
