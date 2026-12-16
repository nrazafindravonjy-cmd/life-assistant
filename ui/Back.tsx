import { router } from 'expo-router';
import { Pressable } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../lib/theme';

/** Standard back control: one 44 dp round target, same place on every screen. */
export function Back({ onPress }: { onPress?: () => void }) {
  const { p } = useTheme();
  return (
    <Pressable onPress={onPress ?? (() => router.back())} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: p.glass, borderWidth: 1, borderColor: p.glassBorder, opacity: pressed ? 0.6 : 1 })}>
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={p.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><Path d="M15 5l-7 7 7 7" /></Svg>
    </Pressable>
  );
}
