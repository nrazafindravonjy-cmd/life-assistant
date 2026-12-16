import { Text, TextProps } from 'react-native';
import { fonts, useTheme } from '../lib/theme';

type V = 'display' | 'title' | 'body' | 'bold' | 'mono' | 'numeral';
const sizes: Record<V, { fontFamily: string; fontSize: number; lineHeight?: number; letterSpacing?: number }> = {
  display: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, letterSpacing: -1 },
  title: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, letterSpacing: -0.5 },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  bold: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 20 },
  mono: { fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1 },
  numeral: { fontFamily: fonts.displayLight, fontSize: 52, lineHeight: 58, letterSpacing: -3 },
};

export function T({ v = 'body', color, style, ...rest }: TextProps & { v?: V; color?: string }) {
  const { p } = useTheme();
  return <Text {...rest} style={[sizes[v], { color: color ?? p.ink }, style]} />;
}
