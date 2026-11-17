import { AiflMain, type MusicId } from '../aifl/Main';
import { resolveTheme, VisualThemeProvider } from './visual-theme';

export const ThemedFilm: React.FC<{theme?: string; colors?: Record<string,string>; bgm?: boolean; music?: MusicId}> = ({theme, colors, bgm = true, music = 'cat-walk'}) => {
  const selected = resolveTheme(theme);
  return <VisualThemeProvider theme={selected.id} colors={colors}><AiflMain bgm={bgm} music={music} /></VisualThemeProvider>;
};
