import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { bioAvailable, bioEnabled, bioUnlock, checkPin, setBioEnabled, setPin } from '../lib/security';
import { gradients, useTheme } from '../lib/theme';
import { Stamp } from './Stamp';
import { T } from './Text';

type Props = { mode: 'setup' | 'unlock'; onDone: () => void };

export function LockScreen({ mode, onDone }: Props) {
  const { p } = useTheme();
  const [pin, setPinValue] = useState('');
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [bio, setBio] = useState(false);

  useEffect(() => {
    if (mode !== 'unlock') return;
    (async () => {
      const on = (await bioEnabled()) && (await bioAvailable());
      setBio(on);
      if (on && (await bioUnlock())) onDone();
    })();
  }, [mode]);

  const title = mode === 'unlock' ? 'Welcome back' : first ? 'Confirm your PIN' : 'Create a PIN';

  async function submit(value: string) {
    if (mode === 'unlock') {
      if (await checkPin(value)) return onDone();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError('Wrong PIN');
      return setPinValue('');
    }
    if (!first) { setFirst(value); return setPinValue(''); }
    if (first !== value) { setError('PINs do not match'); setFirst(null); return setPinValue(''); }
    await setPin(value);
    if (await bioAvailable()) await setBioEnabled(true);
    onDone();
  }

  function press(k: string) {
    Haptics.selectionAsync();
    setError('');
    if (k === '<') return setPinValue((s) => s.slice(0, -1));
    if (k === 'ok') return pin.length >= 4 && submit(pin);
    const next = (pin + k).slice(0, 8);
    setPinValue(next);
    if (mode === 'unlock' && next.length >= 4) checkPin(next).then((ok) => ok && onDone());
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', mode === 'unlock' && bio ? 'bio' : '<', '0', 'ok'];

  return (
    <View style={{ flex: 1, backgroundColor: p.bg, padding: 24, paddingTop: 80, gap: 20 }}>
      <Stamp gradient={gradients.today} style={{ height: 170 }}>
        <T v="mono" color="#fff">LA.SYS 000001 · SECURE</T>
        <View style={{ flex: 1 }} />
        <T v="display" color="#fff">{title}</T>
      </Stamp>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 14, height: 24, alignItems: 'center' }}>
        {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
          <View key={i} style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: p.ink, backgroundColor: i < pin.length ? p.ink : 'transparent' }} />
        ))}
      </View>
      <T v="mono" color={p.accent} style={{ textAlign: 'center', minHeight: 14 }}>{error.toUpperCase()}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
        {keys.map((k) => (
          <Pressable
            key={k}
            onPress={() => (k === 'bio' ? bioUnlock().then((ok) => ok && onDone()) : press(k))}
            onLongPress={() => k === '<' && setPinValue('')}
            style={({ pressed }) => ({ width: '31%', height: 64, alignItems: 'center', justifyContent: 'center', borderRadius: 4, backgroundColor: pressed ? p.line : p.paper })}
          >
            <T v={k.length === 1 ? 'title' : 'mono'}>{k === '<' ? '⌫' : k === 'bio' ? 'FINGERPRINT' : k === 'ok' ? 'OK' : k}</T>
          </Pressable>
        ))}
      </View>
      {mode === 'setup' && <T v="body" color={p.inkSoft} style={{ textAlign: 'center' }}>4 to 8 digits. Your data is encrypted on this phone.</T>}
    </View>
  );
}
