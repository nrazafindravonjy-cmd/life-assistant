import { Text, TextProps } from 'react-native';
import { fonts, useTheme } from '../lib/theme';

type V = 'hero' | 'title' | 'h2' | 'body' | 'medium' | 'semibold' | 'label' | 'number';
const styles: Record<V, { fontFamily: string; fontSize: number; lineHeight?: number; letterSpacing?: number }> = {
  hero: { fontFamily: fonts.black, fontSize: 34, lineHeight: 39, letterSpacing: -0.9 },
  title: { fontFamily: fonts.black, fontSize: 30, lineHeight: 34, letterSpacing: -0.8 },
  h2: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 24, letterSpacing: -0.3 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  medium: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21 },
  semibold: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21 },
  label: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 17 },
  number: { fontFamily: fonts.black, fontSize: 28, lineHeight: 32, letterSpacing: -0.8 },
};

export function T({ v = 'body', color, soft, style, ...rest }: TextProps & { v?: V; color?: string; soft?: boolean }) {
  const { p } = useTheme();
  return <Text {...rest} style={[styles[v], { color: color ?? (soft ? p.inkSoft : p.ink) }, style]} />;
}
