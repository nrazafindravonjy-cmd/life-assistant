import * as Haptics from 'expo-haptics';
import { Pressable, ScrollView, View } from 'react-native';
import { useTheme } from '../lib/theme';
import { T } from './Text';

/** One shared track for switching views: grouped, same shape everywhere, only the active part is filled. */
export function Segmented<K extends string>({ value, options, onChange }: { value: K; options: readonly (readonly [K, string])[]; onChange: (k: K) => void }) {
  const { p } = useTheme();
  const items = options.map(([k, label]) => (
    <Pressable key={k} onPress={() => { if (k !== value) { Haptics.selectionAsync(); onChange(k); } }} accessibilityRole="tab" accessibilityState={{ selected: k === value }}
      style={{ flexGrow: 1, minHeight: 38, paddingHorizontal: 14, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: k === value ? p.ink : 'transparent' }}>
      <T v="semibold" style={{ fontSize: 14 }} color={k === value ? p.bg : p.inkSoft}>{label}</T>
    </Pressable>
  ));
  const track = { flexDirection: 'row' as const, padding: 3, borderRadius: 22, backgroundColor: p.glass, borderWidth: 1, borderColor: p.glassBorder };
  if (options.length <= 4) return <View style={track}>{items}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={[track, { minWidth: '100%' }]}>{items}</ScrollView>
  );
}
