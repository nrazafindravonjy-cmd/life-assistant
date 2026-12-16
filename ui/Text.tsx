import { Text, TextProps } from 'react-native';
import { fonts, useTheme } from '../lib/theme';

type V = 'hero' | 'title' | 'h2' | 'body' | 'medium' | 'semibold' | 'label' | 'number';
const styles: Record<V, { fontFamily: string; fontSize: number; lineHeight?: number; letterSpacing?: number }> = {
  hero: { fontFamily: fonts.black, fontSize: 38, lineHeight: 42, letterSpacing: -1 },
  title: { fontFamily: fonts.black, fontSize: 30, lineHeight: 34, letterSpacing: -0.8 },
  h2: { fontFamily: fonts.black, fontSize: 24, lineHeight: 28, letterSpacing: -0.6 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  medium: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21 },
  semibold: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21 },
  label: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  number: { fontFamily: fonts.black, fontSize: 28, lineHeight: 32, letterSpacing: -0.8 },
};

export function T({ v = 'body', color, soft, style, ...rest }: TextProps & { v?: V; color?: string; soft?: boolean }) {
  const { p } = useTheme();
  return <Text {...rest} style={[styles[v], { color: color ?? (soft ? p.inkSoft : p.ink) }, style]} />;
}
