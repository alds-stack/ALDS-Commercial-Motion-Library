// The fast cut, 9:16, 24 fps, 22 s. Built from moving clips of the films, cut on the
// beat of the music (beats.ts). Two hooks on the same body: props.hook 'A' or 'B'.
// The music (bgm) and the sound effects (sfx) can each be switched off from the props.
import React from 'react';
import { AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { AS, useSiteFonts } from '../brand';
import { Grain, Vignette } from '../lib/Polish';
import { AT, fb } from './beats';
import { BODY_GROUP_FROM, Body, LAND_GROUP } from './Body';
import { EndCard } from './EndCard';
import { Hook, type HookKind } from './Hook';
import { Sfx } from './Sfx';
import { Studio } from './Studio';
import { Title } from './Title';

// The music sits a little lower than in the cut without effects, and dips for a few
// frames under each of the three hits so the hit reads and the mix does not clip.
const BED = 0.9;
const DUCKS: [number, number][] = [
  [fb(AT.title), 0.74],
  [BODY_GROUP_FROM[LAND_GROUP], 0.8],
  [fb(AT.hit), 0.8],
];
const bedVolume = (f: number) => {
  let v = BED;
  for (const [at, low] of DUCKS) {
    if (f >= at - 1 && f < at + 12) v = Math.min(v, interpolate(f, [at - 1, at, at + 4, at + 12], [BED, low, low, BED]));
  }
  return v;
};

export type FastProps = { hook: HookKind; bgm: boolean; sfx?: boolean };

export const FastFilm: React.FC<FastProps> = ({ hook, bgm, sfx = true }) => {
  const frame = useCurrentFrame();
  const fonts = useSiteFonts();
  const title = fb(AT.title);
  const body = fb(AT.body);
  const site = fb(AT.site);
  const end = fb(AT.end);
  const total = fb(AT.total);

  return (
    <AbsoluteFill style={{ background: AS.bg }}>
      {fonts && (
        <>
          {frame < title && <Hook f={frame} kind={hook} />}
          {frame >= title && frame < body && <Title f={frame - title} len={body - title} />}
          {frame >= body && frame < site && <Body f={frame} />}
          {frame >= site && frame < end && <Studio f={frame - site} len={end - site} />}
          {frame >= end && <EndCard f={frame - end} len={total - end} hit={fb(AT.hit) - end} />}
          <Vignette strength={0.3} inner={0.52} color="#000000" cy={0.42} />
          <Grain opacity={0.055} />
        </>
      )}
      {bgm && <Audio src={staticFile('audio/bed.wav')} volume={bedVolume} />}
      {sfx && <Sfx hook={hook} />}
    </AbsoluteFill>
  );
};
