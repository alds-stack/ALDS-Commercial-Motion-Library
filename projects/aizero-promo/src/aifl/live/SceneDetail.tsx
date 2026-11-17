import { useVisualTheme, sceneDefaults } from '../../themes/visual-theme';
import React from 'react';
import { Img, interpolate, staticFile, useCurrentFrame, Easing } from 'remotion';
import { PageCam, CamKey } from './PageCam';
import layout from '../live-layout.json';
import { AZ, gridBg, useFormat, useSiteFonts } from '../brand';

const L = layout.workflow;
const PAGE_H = L.pageH;
const tabs = L.tabs;

// The deal shot ends on the click into "Follow the workflow"; this shot opens
// on the section that link scrolls to (the flash cut covers the seam). The
// base texture has the step tabs removed; they drop in and stay.
const DETAIL_CAM: CamKey[] = [
  { frame: 0, cx: 960, cy: 500, zoom: 1.25 },
  { frame: 75, cx: 960, cy: 580, zoom: 1.15 }, // 75 ≤ duration 100
];
// 9:16: the five tabs don't fit legibly side by side, so the camera follows them
// as they land (tab k lands at 24 + 9k), then pulls back to the whole section.
// (cy 712 keeps the view below the section above; heading, tabs and panel all in frame)
const V_DETAIL_CAM: CamKey[] = [
  { frame: 0, cx: 560, cy: 712, zoom: 1.45 },
  { frame: 26, cx: 600, cy: 712, zoom: 1.45 },
  { frame: 60, cx: 1330, cy: 712, zoom: 1.45 },
  { frame: 86, cx: 760, cy: 700, zoom: 1.25 }, // settle on step 01 (active) and its panel
  { frame: 100, cx: 760, cy: 700, zoom: 1.25 },
];
// workflow grid rows sit at 186 + 64k in this region (the section starts 186px down)
const WORKFLOW_PLANE = gridBg(AZ.bg, AZ.darkGrid, 58);

const FLY_EASE = Easing.bezier(0.3, 0, 0.25, 1);

/** Context-level defaults, editable per clip in the workbench. */
export const SCENE_DETAIL_DEFAULTS = {
  accent: AZ.accent, // embed seam colour
};
type SceneDetailProps = Partial<typeof SCENE_DETAIL_DEFAULTS>;

/** Open on the AIZERO workflow section, then ease down while the five step
 * tabs (Product → Post) fly in from the air and embed into their slots. */
export const SceneDetail: React.FC<SceneDetailProps> = (props) => {
  useSiteFonts();
  const theme = useVisualTheme();
  const { accent } = { ...sceneDefaults(theme, 'macro', SCENE_DETAIL_DEFAULTS), ...props };
  const df = useCurrentFrame();
  const { V } = useFormat();

  return (
    <PageCam src="textures/live/workflow-empty.png" pageH={PAGE_H} keys={V ? V_DETAIL_CAM : DETAIL_CAM} ease={Easing.bezier(0.33, 0, 0.15, 1)} bg={AZ.bg} plane={WORKFLOW_PLANE}>
      {/* 9:16 pull-back reaches above the section: cover the angle-carousel remnants
          (page y < 180) with the workflow's own grid so it simply continues upward */}
      {V ? <div style={{ position: 'absolute', left: -3008, top: -2816, width: 9024, height: 2996, ...WORKFLOW_PLANE }} /> : null}
      {/* Cue table 12+i*9: last tab lands 12+36+12=60, seam done 68 ≤ 70. */}
      {tabs.map((r, i) => {
        const cue = 12 + i * 9;
        const land = cue + 12;
        if (df < cue) return null;

        const p = interpolate(df, [cue, cue + 12], [0, 1], {
          extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: FLY_EASE,
        });
        const appear = interpolate(df, [cue, cue + 3], [0, 1], {
          extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
        });
        // 1.06 -> 0.995 during flight, then press-bounce back to 1
        const scale =
          df < land
            ? 1.06 - 0.065 * p
            : interpolate(df, [land, land + 4], [0.995, 1], {
                extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.quad),
              });
        const air = 1 - p;

        // embed flash: 2px teal seam at the tab's bottom edge, expanding from the centre
        let seam: React.ReactNode = null;
        if (df >= land && df < land + 8) {
          const spread = interpolate(df, [land, land + 5], [0, 1], {
            extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic),
          });
          const seamOpacity = interpolate(df, [land, land + 2, land + 8], [1, 1, 0], {
            extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
          });
          const seamW = r.w * spread;
          seam = (
            <div
              style={{
                position: 'absolute', left: r.x + (r.w - seamW) / 2, top: r.y + r.h - 2,
                width: seamW, height: 2, background: accent,
                boxShadow: '0 0 8px rgba(32,214,199,0.55)',
                opacity: seamOpacity, zIndex: 4, pointerEvents: 'none',
              }}
            />
          );
        }

        return (
          <React.Fragment key={r.file}>
            <div
              style={{
                position: 'absolute', left: r.x, top: r.y, width: r.w, height: r.h,
                borderRadius: r.r,
                opacity: appear,
                transform: `perspective(900px) translateY(${-120 * air}px) rotateX(${16 * air}deg) scale(${scale})`,
                boxShadow: `0 ${30 * air}px ${60 * air}px rgba(0,0,0,${0.5 * air}), 0 ${8 * air}px ${16 * air}px rgba(0,0,0,${0.3 * air})`,
                zIndex: 3, pointerEvents: 'none',
              }}
            >
              <Img src={staticFile(`textures/live/${r.file}`)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
            </div>
            {seam}
          </React.Fragment>
        );
      })}
    </PageCam>
  );
};
