// Shot 3: the About page, a real capture. It lands on the portrait, then tilts down to
// the name, the role and the lead line, which are the lines this shot is timed for.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AS, H } from '../brand';
import layout from '../layout.json';
import type { View } from '../lib/cam';
import { K0, Plate } from '../lib/Plate';
import { EASE, SpeedBlur, mix, ramp, velocity } from '../lib/Polish';

const L = layout.about;
const TOP_Y = 112; // the title and the portrait
const LINES_Y = L.name.y - 128; // the name about a sixth of the way down the frame
const TILT_AT = 30;
const TILT_LEN = 20;

const yAt = (t: number) => mix(TOP_Y, LINES_Y, ramp(t, TILT_AT, TILT_LEN, EASE.smooth)) + 5 * ramp(t, TILT_AT + TILT_LEN, 140, EASE.linear);

/** `t` counts from the frame the dive lands; it is negative while the page is still inside the screen. */
export const About: React.FC<{ t: number }> = ({ t }) => {
  const view: View = { x: 0, y: yAt(t), w: 430 };
  const vy = -velocity(yAt, t) * K0;
  const focus = ramp(t, TILT_AT + 4, TILT_LEN, EASE.smooth);
  // the page goes on below the lead line; that part is dimmed so the three timed lines lead
  const dimFrom = (L.lead.y + L.lead.h - LINES_Y + 14) * K0;
  return (
    <AbsoluteFill style={{ background: AS.bg, overflow: 'hidden' }}>
      <SpeedBlur vx={0} vy={vy} amount={0.3} max={26}>
        <Plate src="textures/about.jpg" cssHeight={L.h} view={view} />
      </SpeedBlur>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: dimFrom,
          height: H - dimFrom,
          opacity: focus,
          background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.62) 16%, rgba(0,0,0,0.78) 100%)',
        }}
      />
    </AbsoluteFill>
  );
};
