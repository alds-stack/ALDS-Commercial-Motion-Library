// The film, 9:16. Shots sit on the beat grid in timeline.ts; the moves that carry
// one shot into the next live in src/cuts/ (or inside the shots, where a zoom
// belongs to the shot itself). BRIEF.md, sections 8 and 9.
import React from 'react';
import { AbsoluteFill, Freeze, Sequence, useCurrentFrame } from 'remotion';
import { AZ, SAFE_V } from './brand';
import { Finish } from './lib/Stage';
import { SHOTS, SWEEP_AT } from './timeline';
import { OpenBumper } from './shots/OpenBumper';
import { AffiTitle } from './shots/AffiTitle';
import { AffiDivePortal } from './shots/AffiDivePortal';
import { AngleTitle } from './shots/AngleTitle';
import { AngleSteps } from './shots/AngleSteps';
import { ListShot } from './shots/ListShot';
import { KitTitle } from './shots/KitTitle';
import { Panels, PANELS_DURATION } from './shots/Panels';
import { Steps } from './shots/Steps';
import { EndCard } from './shots/EndCard';
import { SweepShape, sweepShove } from './cuts/Sweep';
import { Whip } from './cuts/Whip';
import { DOORS_FROM, DOORS_GAP_AT, DOORS_SETTLED, Doors, DoorsSeamGlow, doorsUnderScale } from './cuts/Doors';
import { spinIn, spinOut } from './cuts/Spin';
import { FilmAudio } from './audio';

const end = (s: { from: number; duration: number }) => s.from + s.duration;

export const FilmPicture: React.FC = () => {
  const frame = useCurrentFrame();
  const shove = sweepShove(frame);
  const stepsStyle: React.CSSProperties =
    frame < DOORS_SETTLED ? { transform: `scale(${doorsUnderScale(frame).toFixed(5)})`, transformOrigin: `${SAFE_V.cx}px ${SAFE_V.cy}px` } : spinOut(frame);

  return (
    // the light stage shows behind the letters while they settle from the sweep; black everywhere else
    <AbsoluteFill style={{ background: frame >= SWEEP_AT && frame < SWEEP_AT + 16 ? AZ.lightBg : '#000000' }}>
      {/* 1 and 2. The push-through between them is the exit of the first and the entrance of the second. */}
      <Sequence from={SHOTS.open.from} durationInFrames={SHOTS.open.duration}>
        <OpenBumper />
      </Sequence>
      <Sequence from={SHOTS.affiTitle.from} durationInFrames={SHOTS.affiTitle.duration}>
        <AffiTitle />
      </Sequence>

      {/* 3 and 4 (one take), then 5a. The sweep hides the cut between them. */}
      <AbsoluteFill style={{ transform: shove ? `translateX(${shove.toFixed(2)}px)` : undefined }}>
        <Sequence from={SHOTS.affiSteps.from} durationInFrames={SHOTS.affiSteps.duration}>
          <AffiDivePortal />
        </Sequence>
        <Sequence from={SHOTS.angleTitle.from} durationInFrames={SHOTS.angleTitle.duration}>
          <AngleTitle />
        </Sequence>
      </AbsoluteFill>
      <SweepShape frame={frame} />

      {/* 5b: the cards step twice. It starts and ends on the same picture as its neighbours. */}
      <Sequence from={SHOTS.angleCards.from} durationInFrames={SHOTS.angleCards.duration}>
        <AngleSteps />
      </Sequence>

      {/* 6 and 7, joined by the whip pan */}
      {frame >= SHOTS.list.from && frame < end(SHOTS.kitTitle) && (
        <>
          <Whip
            frame={frame}
            outgoing={
              <Sequence from={SHOTS.list.from} durationInFrames={SHOTS.list.duration}>
                <ListShot />
              </Sequence>
            }
            incoming={
              <Sequence from={SHOTS.kitTitle.from} durationInFrames={SHOTS.kitTitle.duration}>
                <KitTitle finish={false} />
              </Sequence>
            }
          />
          {frame >= SHOTS.kitTitle.from && <Finish />}
        </>
      )}

      {/* 8, hard cut in. From DOORS_FROM its last frame is drawn as two doors instead. */}
      <Sequence from={SHOTS.panels.from} durationInFrames={DOORS_FROM - SHOTS.panels.from}>
        <Panels />
      </Sequence>

      {/* 9: behind the doors at first, and turning into the spin at the end */}
      <AbsoluteFill style={stepsStyle}>
        {frame >= DOORS_GAP_AT && frame < SHOTS.steps.from && (
          <Freeze frame={0}>
            <Steps />
          </Freeze>
        )}
        <Sequence from={SHOTS.steps.from} durationInFrames={SHOTS.steps.duration}>
          <Steps />
        </Sequence>
      </AbsoluteFill>
      <DoorsSeamGlow frame={frame} />
      <Doors
        frame={frame}
        poster={
          <Freeze frame={PANELS_DURATION - 1}>
            <Panels />
          </Freeze>
        }
      />

      {/* 10: the end card turns out of the spin */}
      <AbsoluteFill style={spinIn(frame)}>
        <Sequence from={SHOTS.end.from} durationInFrames={SHOTS.end.duration}>
          <EndCard />
        </Sequence>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** The film with its sound. `music={false}` gives the effects-only version. */
export const Film: React.FC<{ music?: boolean }> = ({ music = true }) => (
  <AbsoluteFill style={{ background: '#000000' }}>
    <FilmAudio music={music} />
    <FilmPicture />
  </AbsoluteFill>
);
