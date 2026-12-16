import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { modules } from '../lib/modules';
import { Glass } from './Glass';
import { Screen } from './Screen';
import { T } from './Text';

export function ComingSoon({ id, back = false }: { id: string; back?: boolean }) {
  const m = modules.find((x) => x.id === id) ?? modules[0];
  return (
    <Screen tabs={!back}>
      {back && <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Back</T></Pressable>}
      <T v="hero">{m.name}</T>
      <Glass style={{ padding: 20, gap: 8 }}>
        <T v="medium">{m.blurb}</T>
        <T v="label" soft>Coming in the next update.</T>
      </Glass>
    </Screen>
  );
}
