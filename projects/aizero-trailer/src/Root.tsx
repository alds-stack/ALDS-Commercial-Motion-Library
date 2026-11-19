import React from 'react';
import { AbsoluteFill, Composition } from 'remotion';
import { Film, FilmPicture } from './Film';
import { TOTAL } from './timeline';
import { OpenBumper, OPEN_DURATION } from './shots/OpenBumper';
import { AffiTitle, AFFI_TITLE_DURATION } from './shots/AffiTitle';
import { AffiDivePortal, AFFI_DIVE_DURATION, LANGUAGE_DURATION } from './shots/AffiDivePortal';
import { AngleCardsScene } from './shots/AngleCards';
import { AngleTitle, ANGLE_TITLE_DURATION } from './shots/AngleTitle';
import { AngleSteps, ANGLE_STEPS_DURATION } from './shots/AngleSteps';
import { ListShot, LIST_DURATION } from './shots/ListShot';
import { KitTitle, KIT_TITLE_DURATION } from './shots/KitTitle';
import { Panels, PANELS_DURATION } from './shots/Panels';
import { Steps, STEPS_DURATION } from './shots/Steps';
import { EndCard, END_DURATION } from './shots/EndCard';

const V = { fps: 30, width: 1080, height: 1920 } as const;

// the three-card scene on its own: Problem-first centred
const AngleCardsPreview: React.FC = () => (
  <AbsoluteFill style={{ background: '#050505' }}>
    <AngleCardsScene pos={0} />
  </AbsoluteFill>
);

export const Root: React.FC = () => (
  <>
    {/* the film: with music and effects, with effects only, and picture only (for checking frames) */}
    <Composition id="TrailerVertical" component={Film} defaultProps={{ music: true }} durationInFrames={TOTAL} {...V} />
    <Composition id="TrailerVerticalNoMusic" component={Film} defaultProps={{ music: false }} durationInFrames={TOTAL} {...V} />
    <Composition id="TrailerPictureVertical" component={FilmPicture} durationInFrames={TOTAL} {...V} />
    {/* one composition per shot, for checking single frames while a shot is being built */}
    <Composition id="ShotOpen" component={OpenBumper} durationInFrames={OPEN_DURATION} {...V} />
    <Composition id="ShotAffiTitle" component={AffiTitle} durationInFrames={AFFI_TITLE_DURATION} {...V} />
    <Composition id="ShotAffiSteps" component={AffiDivePortal} durationInFrames={AFFI_DIVE_DURATION + LANGUAGE_DURATION} {...V} />
    <Composition id="AngleCardsPreview" component={AngleCardsPreview} durationInFrames={30} {...V} />
    <Composition id="ShotAngleTitle" component={AngleTitle} durationInFrames={ANGLE_TITLE_DURATION} {...V} />
    <Composition id="ShotAngleSteps" component={AngleSteps} durationInFrames={ANGLE_STEPS_DURATION} {...V} />
    <Composition id="ShotList" component={ListShot} durationInFrames={LIST_DURATION} {...V} />
    <Composition id="ShotKitTitle" component={KitTitle} durationInFrames={KIT_TITLE_DURATION} {...V} />
    <Composition id="ShotPanels" component={Panels} durationInFrames={PANELS_DURATION} {...V} />
    <Composition id="ShotSteps" component={Steps} durationInFrames={STEPS_DURATION} {...V} />
    <Composition id="ShotEnd" component={EndCard} durationInFrames={END_DURATION} {...V} />
  </>
);
