// Shot 7. A title card: FACELESS VIDEO KIT and its line. It has no entrance of its own:
// the whip pan (src/cuts/Whip.tsx) carries it in and brakes on it, then it holds dead
// still for 64 frames (42 characters) until the hard cut into the four panels.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AZ, FONT, SAFE_V, useSiteFonts } from '../brand';
import { DarkStage, Finish, Streak } from '../lib/Stage';
import { SHOTS } from '../timeline';

export const KIT_TITLE_DURATION = SHOTS.kitTitle.duration; // 90

const TITLE_SIZE = 236;
const TITLE_TOP = SAFE_V.cy - 262; // the title, the streak and the line, centred on the safe area as a group
export const KIT_STAGE_HAZE = { x: SAFE_V.cx, y: SAFE_V.cy, w: 1500, h: 900, o: 0.9 } as const;

/** `stage` and `finish` are off when the whip pan draws its own stage and finish around the card. */
export const KitTitle: React.FC<{ stage?: boolean; finish?: boolean }> = ({ stage = true, finish = true }) => {
  useSiteFonts();
  return (
    <AbsoluteFill style={{ background: stage ? AZ.bg : undefined }}>
      {stage && <DarkStage haze={KIT_STAGE_HAZE} />}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: TITLE_TOP,
          textAlign: 'center',
          fontFamily: FONT.display,
          fontSize: TITLE_SIZE,
          lineHeight: 0.9,
          letterSpacing: '0.012em',
          color: AZ.text,
          whiteSpace: 'nowrap',
        }}
      >
        FACELESS
        <br />
        <span style={{ color: AZ.accent }}>VIDEO KIT</span>
      </div>
      <Streak y={TITLE_TOP + TITLE_SIZE * 1.8 + 24} opacity={0.9} />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: TITLE_TOP + TITLE_SIZE * 1.8 + 62,
          textAlign: 'center',
          fontFamily: FONT.sans,
          fontWeight: 500,
          fontSize: 60,
          color: AZ.muted,
        }}
      >
        Free. Hands-only videos.
      </div>
      {finish && <Finish />}
    </AbsoluteFill>
  );
};
