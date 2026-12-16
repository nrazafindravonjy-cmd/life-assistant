import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { modules } from '../../lib/modules';
import { gradients, useTheme } from '../../lib/theme';
import { Stamp } from '../../ui/Stamp';
import { T } from '../../ui/Text';

export default function ModuleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const m = modules.find((x) => x.id === id) ?? modules[0];
  const { p } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, gap: 14 }}>
      <Pressable onPress={() => router.back()} hitSlop={12}><T v="mono">← TODAY</T></Pressable>
      <Stamp gradient={gradients[m.id]} style={{ height: 260 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="mono" color="#fff">LA.SYS {m.code}</T>
          <T v="bold" color="#fff">{m.kanji}</T>
        </View>
        <View style={{ flex: 1 }} />
        <T v="display" color="#fff">{m.name}</T>
      </Stamp>
      <Stamp color={p.paper}>
        <T v="body">{m.blurb}</T>
        <T v="mono" color={p.accent} style={{ marginTop: 14 }}>IN CONSTRUCTION</T>
      </Stamp>
    </ScrollView>
  );
}
