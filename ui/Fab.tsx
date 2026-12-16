import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../lib/theme';

/** The screen's one primary action, in the thumb zone (bottom right), the only filled accent on screen. */
export function Fab({ onPress, label, tabs = false }: { onPress: () => void; label: string; tabs?: boolean }) {
  const { p } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', right: 20, bottom: insets.bottom + (tabs ? 96 : 24) }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
        style={({ pressed }) => ({ width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: p.accent,
          shadowColor: '#1B3A50', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
        <Svg width={24} height={24} viewBox="0 0 24 24" stroke={p.onAccent} strokeWidth={2.4} strokeLinecap="round"><Path d="M12 5v14M5 12h14" /></Svg>
      </Pressable>
    </View>
  );
}
