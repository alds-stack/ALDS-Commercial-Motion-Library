import { Composition } from 'remotion';
import './aifl/brand'; // site tokens + font loader (components wait on it via useSiteFonts)
import { AIFL_TOTAL } from './aifl/Main';
import { ThemedFilm } from './themes/ThemedFilm';

const defaultProps = { theme: 'ink-press', bgm: true, music: 'cat-walk' as const };

export const Root: React.FC = () => {
  return (
    <>
      {/* 16:9 master */}
      <Composition
        id="AiflPromo"
        component={ThemedFilm}
        defaultProps={defaultProps}
        durationInFrames={AIFL_TOTAL}
        fps={30}
        width={1920}
        height={1080}
      />
      {/* 9:16 for TikTok / Reels / Shorts: same timeline, scenes reframe via useFormat() */}
      <Composition
        id="AiflPromoVertical"
        component={ThemedFilm}
        defaultProps={defaultProps}
        durationInFrames={AIFL_TOTAL}
        fps={30}
        width={1080}
        height={1920}
      />
    </>
  );
};
