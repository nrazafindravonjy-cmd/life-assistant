import { router } from 'expo-router';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { modules } from '../../lib/modules';
import { tiles } from '../../lib/theme';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

export default function More() {
  return (
    <Screen>
      <T v="hero">Everything</T>
      {modules.map((m) => (
        <Glass key={m.id} onPress={() => router.push({ pathname: '/module/[id]', params: { id: m.id } })} style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Svg width={48} height={48}>
            <Defs><LinearGradient id={m.id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={tiles[m.id][0]} /><Stop offset="1" stopColor={tiles[m.id][1]} /></LinearGradient></Defs>
            <Rect width={48} height={48} rx={14} fill={`url(#${m.id})`} />
          </Svg>
          <View style={{ flex: 1 }}>
            <T v="semibold">{m.name}</T>
            <T v="label" soft>{m.blurb}</T>
          </View>
        </Glass>
      ))}
      <Glass onPress={() => router.push('/settings')} style={{ padding: 18 }}>
        <T v="semibold">Settings</T>
        <T v="label" soft>Theme, fingerprint, privacy</T>
      </Glass>
    </Screen>
  );
}
