import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { groups, modules, openModule } from '../../lib/modules';
import { ModuleGlyph } from '../../ui/ModuleGlyph';
import { tiles, useTheme } from '../../lib/theme';
import { Glass } from '../../ui/Glass';
import { Back } from '../../ui/Back';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

export default function More() {
  const { p } = useTheme();
  return (
    <Screen>
      <Back onPress={() => router.navigate('/')} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T v="hero">Everything</T>
        <Pressable onPress={() => router.push('/settings')} hitSlop={8} accessibilityRole="button"
          style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: p.glass, borderWidth: 1, borderColor: p.glassBorder }}>
          <T v="semibold">Settings</T>
        </Pressable>
      </View>
      {groups.map(([title, ids]) => (
        <View key={title} style={{ gap: 10 }}>
          <T v="label" soft>{title.toUpperCase()}</T>
          <Glass style={{ padding: 6 }}>
            {ids.map((id, i) => {
              const m = modules.find((x) => x.id === id)!;
              return (
                <Pressable key={id} onPress={() => openModule(id, router.push)} accessibilityRole="button"
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, borderRadius: 18, backgroundColor: pressed ? p.line : 'transparent',
                    borderTopWidth: i ? 1 : 0, borderColor: p.line })}>
                  <Svg width={40} height={40}>
                    <Defs><LinearGradient id={id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={tiles[id][0]} /><Stop offset="1" stopColor={tiles[id][1]} /></LinearGradient></Defs>
                    <Rect width={40} height={40} rx={12} fill={`url(#${id})`} />
                    <ModuleGlyph id={id} size={40} />
                  </Svg>
                  <View style={{ flex: 1 }}>
                    <T v="semibold">{m.name}</T>
                    <T v="label" soft numberOfLines={1}>{m.blurb}</T>
                  </View>
                  <T soft>›</T>
                </Pressable>
              );
            })}
          </Glass>
        </View>
      ))}
    </Screen>
  );
}
