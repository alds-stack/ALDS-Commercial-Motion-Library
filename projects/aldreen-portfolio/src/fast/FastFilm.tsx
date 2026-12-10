// The fast cut, 9:16, 24 fps, 22 s. Built from moving clips of the films, cut on the
// beat of the music (beats.ts). Two hooks on the same body: props.hook 'A' or 'B'.
import React from 'react';
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from 'remotion';
import { AS, useSiteFonts } from '../brand';
import { Grain, Vignette } from '../lib/Polish';
import { AT, fb } from './beats';
import { Body } from './Body';
import { EndCard } from './EndCard';
import { Hook, type HookKind } from './Hook';
import { Studio } from './Studio';
import { Title } from './Title';

export type FastProps = { hook: HookKind; bgm: boolean };

export const FastFilm: React.FC<FastProps> = ({ hook, bgm }) => {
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
      {bgm && <Audio src={staticFile('audio/bed.wav')} />}
    </AbsoluteFill>
  );
};
