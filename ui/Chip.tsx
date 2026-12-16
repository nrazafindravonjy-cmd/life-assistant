import { Pressable } from 'react-native';
import { useTheme } from '../lib/theme';
import { T } from './Text';

export function Chip({ label, on, onPress, color }: { label: string; on?: boolean; onPress?: () => void; color?: string }) {
  const { p } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }}
      style={({ pressed }) => ({
        minHeight: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center', flexDirection: 'row', alignItems: 'center',
        backgroundColor: on ? color ?? p.ink : p.glass, borderWidth: 1, borderColor: on ? color ?? p.ink : p.glassBorder, opacity: pressed ? 0.7 : 1,
      })}>
      <T v="medium" style={{ fontSize: 13 }} color={on ? p.bg : p.ink}>{label}</T>
    </Pressable>
  );
}
