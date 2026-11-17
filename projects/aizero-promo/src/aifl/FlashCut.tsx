import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';

/** Bright-field cut: a cool white bloom (faint teal cast) over the hard cut.
 * Covers only the 10 frames straddling the seam; never used as decoration. */
export const FlashCut: React.FC<{ duration?: number }> = ({ duration = 10 }) => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [0, duration * 0.4, duration], [0, 0.6, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        opacity: o,
        background: 'radial-gradient(ellipse at 50% 45%, rgba(246,255,253,0.98), rgba(232,252,249,0.6) 55%, transparent 82%)',
      }}
    />
  );
};
