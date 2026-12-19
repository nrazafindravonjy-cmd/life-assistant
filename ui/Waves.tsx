import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../lib/theme';

type Phase = { sky: [string, string, string]; orb: string; glow: number };
/** The sky follows the clock: dawn, day, dusk and night each tint the mist a little differently. */
const light: Record<string, Phase> = {
  dawn: { sky: ['#F1E2D6', '#EEF0F2', '#E3EBF1'], orb: '#F6C9A0', glow: 0.55 },
  day: { sky: ['#DCE6EE', '#EEF2F5', '#E3EBF1'], orb: '#FFFFFF', glow: 0.7 },
  dusk: { sky: ['#E6DCE8', '#EFEDF2', '#E3E9F0'], orb: '#EDB9A8', glow: 0.5 },
  night: { sky: ['#D3DCE6', '#E6EBF0', '#DCE3EA'], orb: '#F4F6FA', glow: 0.45 },
};
const dark: Record<string, Phase> = {
  dawn: { sky: ['#2A2630', '#121C26', '#112130'], orb: '#C99A7E', glow: 0.35 },
  day: { sky: ['#17293A', '#0E1A24', '#112130'], orb: '#B9CFE0', glow: 0.3 },
  dusk: { sky: ['#281F2E', '#111A25', '#112130'], orb: '#B98A86', glow: 0.35 },
  night: { sky: ['#0B141D', '#0E1A24', '#0F1D2A'], orb: '#DDE6EF', glow: 0.4 },
};
const phaseOf = (h: number) => (h >= 5 && h < 8 ? 'dawn' : h >= 8 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night');

/** Periodic wave (period = screen width) so two copies tile seamlessly while drifting. */
function wavePath(w: number, h: number, y: number, amp: number, phase: number, top: boolean) {
  const pts: string[] = [];
  for (let x = 0; x <= w * 2; x += 6) pts.push(`${x.toFixed(1)} ${(y + amp * Math.sin((2 * Math.PI * x) / w + phase)).toFixed(1)}`);
  return `M${pts.join(' L')} ${top ? `V0 H0Z` : `V${h} H0Z`}`;
}

export function Waves({ animate = true }: { animate?: boolean }) {
  const { p, dark: isDark } = useTheme();
  const { width: w, height: h } = useWindowDimensions();
  const [now, setNow] = useState(() => new Date());
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 5 * 60_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    if (!animate) return;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return;
      loop = Animated.loop(Animated.timing(drift, { toValue: 1, duration: 60_000, easing: Easing.linear, useNativeDriver: true }));
      loop.start();
    });
    return () => loop?.stop();
  }, [drift, animate]);

  const ph = (isDark ? dark : light)[phaseOf(now.getHours())];
  // Sun or moon: rises on the left, sets on the right, follows a low arc above the top waves.
  const hour = now.getHours() + now.getMinutes() / 60;
  const t = hour >= 6 && hour < 18 ? (hour - 6) / 12 : ((hour + 6) % 24) / 12;
  const ox = w * (0.12 + 0.76 * t), oy = 150 - Math.sin(Math.PI * t) * 90;

  const paths = useMemo(() => [
    wavePath(w, h, 168, 14, 0, true), wavePath(w, h, 122, 10, 1.4, true),
    wavePath(w, h, h - 190, 14, 0.6, false), wavePath(w, h, h - 128, 11, 2.2, false), wavePath(w, h, h - 66, 9, 3.6, false),
  ], [w, h]);
  const slow = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -w] });
  const fast = drift.interpolate({ inputRange: [0, 1], outputRange: [-w, 0] });
  const layer = (d: string, fill: string, opacity: number, x: Animated.AnimatedInterpolation<number>) => (
    <Animated.View style={[StyleSheet.absoluteFill, { width: w * 2, transform: [{ translateX: x }] }]}>
      <Svg width={w * 2} height={h}><Path d={d} fill={fill} opacity={opacity} /></Svg>
    </Animated.View>
  );

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={ph.sky[0]} />
            <Stop offset="0.45" stopColor={ph.sky[1]} />
            <Stop offset="1" stopColor={ph.sky[2]} />
          </LinearGradient>
          <RadialGradient id="orb" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={ph.orb} stopOpacity={ph.glow} />
            <Stop offset="0.35" stopColor={ph.orb} stopOpacity={ph.glow * 0.5} />
            <Stop offset="1" stopColor={ph.orb} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={w} height={h} fill="url(#sky)" />
        <Circle cx={ox} cy={oy} r={90} fill="url(#orb)" />
        <Circle cx={ox} cy={oy} r={16} fill={ph.orb} opacity={ph.glow} />
      </Svg>
      {layer(paths[0], p.waves[1], 0.7, slow)}
      {layer(paths[1], p.waves[0], 0.55, fast)}
      {layer(paths[2], p.waves[2], 0.8, fast)}
      {layer(paths[3], p.waves[3], 0.7, slow)}
      {layer(paths[4], p.waves[4], 0.6, fast)}
    </View>
  );
}

/** Waves for a navigator screen: the drift runs only while the screen is in front, so stacked screens cost nothing. */
export function ScreenWaves() {
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  return <Waves animate={focused} />;
}
