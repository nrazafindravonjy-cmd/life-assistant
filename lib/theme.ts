import { createContext, useContext } from 'react';

export type Palette = {
  bg: string; ink: string; inkSoft: string; accent: string; onAccent: string;
  glass: string; glassBorder: string; line: string; waves: string[]; sky: [string, string, string];
};

export const palettes: Record<'light' | 'dark', Palette> = {
  light: {
    bg: '#EEF2F5', ink: '#141414', inkSoft: '#55575E', accent: '#2F5D7C', onAccent: '#FFFFFF',
    glass: 'rgba(255,255,255,0.62)', glassBorder: 'rgba(255,255,255,0.9)', line: 'rgba(20,20,20,0.07)',
    waves: ['#B7CADB', '#C9D8E4', '#D2DFE9', '#BFD1E0', '#AFC4D6'], sky: ['#DCE6EE', '#EEF2F5', '#E3EBF1'],
  },
  dark: {
    bg: '#0E1A24', ink: '#F2F5F8', inkSoft: '#9AA8B5', accent: '#8FB8D6', onAccent: '#0E1A24',
    glass: 'rgba(255,255,255,0.07)', glassBorder: 'rgba(255,255,255,0.12)', line: 'rgba(255,255,255,0.08)',
    waves: ['#1E3446', '#17293A', '#1A2E40', '#203A50', '#26445C'], sky: ['#13222F', '#0E1A24', '#112130'],
  },
};

export const fonts = {
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semibold: 'Figtree_600SemiBold',
  bold: 'Figtree_700Bold',
  black: 'Figtree_800ExtraBold',
};

/** Soft ocean tones for module tiles. */
export const tiles: Record<string, [string, string]> = {
  tasks: ['#7FA0B8', '#C9D8E4'], calendar: ['#9FB8CC', '#DCE6EE'], notes: ['#5F86A3', '#B7CADB'],
  habits: ['#AFC4D6', '#E3EBF1'], journal: ['#8AA7BE', '#D2DFE9'], finance: ['#6E93AE', '#C9D8E4'],
  health: ['#9DB5C9', '#E3EBF1'], self: ['#557C99', '#AFC4D6'], lists: ['#B7CADB', '#EEF2F5'], ai: ['#3F6A89', '#9FB8CC'],
};

export type ThemeMode = 'system' | 'light' | 'dark';
export const ThemeCtx = createContext<{ p: Palette; dark: boolean; mode: ThemeMode; setMode: (m: ThemeMode) => void }>({
  p: palettes.light, dark: false, mode: 'system', setMode: () => {},
});
export const useTheme = () => useContext(ThemeCtx);
