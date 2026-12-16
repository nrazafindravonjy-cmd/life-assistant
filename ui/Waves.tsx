import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../lib/theme';

/** Calm ocean background: misty sky gradient with layered waves at the top and bottom. */
export function Waves() {
  const { p } = useTheme();
  const { width: w, height: h } = useWindowDimensions();
  const sx = w / 390;
  const wave = (y: number, amp: number, phase: number, top: boolean) => {
    const a = amp * sx;
    const d = `M0 ${y} C${70 * sx + phase} ${y - a} ${130 * sx + phase} ${y + a} ${200 * sx} ${y} S${330 * sx} ${y - a} ${w} ${y}`;
    return top ? `${d} V0 H0Z` : `${d} V${h} H0Z`;
  };
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={w} height={h}>
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={p.sky[0]} />
            <Stop offset="0.45" stopColor={p.sky[1]} />
            <Stop offset="1" stopColor={p.sky[2]} />
          </LinearGradient>
        </Defs>
        <Rect width={w} height={h} fill="url(#sky)" />
        <Path d={wave(170, 30, 0, true)} fill={p.waves[1]} opacity={0.7} />
        <Path d={wave(120, 25, 10, true)} fill={p.waves[0]} opacity={0.55} />
        <Path d={wave(h - 194, 30, 0, false)} fill={p.waves[2]} opacity={0.8} />
        <Path d={wave(h - 129, 25, 15, false)} fill={p.waves[3]} opacity={0.7} />
        <Path d={wave(h - 64, 20, 5, false)} fill={p.waves[4]} opacity={0.6} />
      </Svg>
    </View>
  );
}
