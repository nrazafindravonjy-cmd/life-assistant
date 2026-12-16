import { createContext, useContext } from 'react';

export type Palette = {
  bg: string; paper: string; ink: string; inkSoft: string;
  dark: string; onDark: string; line: string; accent: string;
};

export const palettes: Record<'light' | 'dark', Palette> = {
  light: { bg: '#E9E4D6', paper: '#F7F1DF', ink: '#121212', inkSoft: '#5B574C', dark: '#111111', onDark: '#F7F1DF', line: '#D8CFB6', accent: '#E2552C' },
  dark: { bg: '#0B0B0C', paper: '#1A1917', ink: '#F2ECDA', inkSoft: '#A29D8E', dark: '#F2ECDA', onDark: '#111111', line: '#2C2A26', accent: '#FF7A45' },
};

export const fonts = {
  display: 'Unbounded_700Bold',
  displayLight: 'Unbounded_300Light',
  body: 'Manrope_500Medium',
  bodyBold: 'Manrope_700Bold',
  mono: 'JetBrainsMono_500Medium',
};

// Generated gradients used instead of photos, one per module.
export const gradients: Record<string, [string, string, string]> = {
  today: ['#FF8A3D', '#F64C72', '#5B2A86'],
  tasks: ['#1B3B6F', '#3E7CB1', '#A7D3F2'],
  calendar: ['#0F5132', '#38A169', '#E9F5A1'],
  notes: ['#2B1E3F', '#7B4FA0', '#F2B5D4'],
  habits: ['#FFB347', '#FF6F3C', '#8F1D2C'],
  journal: ['#14213D', '#E63946', '#F1C27D'],
  finance: ['#003D2E', '#00A676', '#F5E663'],
  health: ['#3D0C11', '#D62246', '#FFC1CF'],
  self: ['#0B132B', '#5BC0BE', '#F7F7FF'],
  lists: ['#5F0F40', '#FB8B24', '#FFE8A3'],
  ai: ['#090979', '#7F00FF', '#00D4FF'],
};

export type ThemeMode = 'system' | 'light' | 'dark';
export const ThemeCtx = createContext<{ p: Palette; mode: ThemeMode; setMode: (m: ThemeMode) => void }>({
  p: palettes.light, mode: 'system', setMode: () => {},
});
export const useTheme = () => useContext(ThemeCtx);
