import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { bioAvailable, bioEnabled, bioUnlock, checkPin, setBioEnabled, setPin } from '../lib/security';
import { fonts, useTheme } from '../lib/theme';
import { T } from './Text';
import { Waves } from './Waves';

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

  const title = mode === 'unlock' ? 'Breathe in.' : first ? 'Once more.' : 'Choose a PIN.';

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
    if (k === 'del') return setPinValue((s) => s.slice(0, -1));
    if (k === 'bio') return bioUnlock().then((ok) => ok && onDone());
    // New PINs are exactly 4 digits; unlocking still accepts an older longer PIN.
    const next = (pin + k).slice(0, mode === 'setup' ? 4 : 8);
    setPinValue(next);
    if (mode === 'unlock' && next.length >= 4) checkPin(next).then((ok) => ok && onDone());
  }

  const left = mode === 'unlock' && bio ? 'bio' : '';
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', left, '0', 'del'];

  const icon = (k: string) =>
    k === 'del' ? (
      <Svg width={26} height={20} viewBox="0 0 26 20" fill="none" stroke={p.ink} strokeWidth={1.8}><Path d="M8 1h16v18H8L1 10z" /><Path d="M12 6l8 8M20 6l-8 8" /></Svg>
    ) : k === 'bio' ? (
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={p.ink} strokeWidth={1.8}><Circle cx={12} cy={12} r={9} /><Circle cx={12} cy={12} r={4} /></Svg>
    ) : (
      <T style={{ fontFamily: fonts.bold, fontSize: 26 }}>{k}</T>
    );

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <Waves />
      <View style={{ flex: 1, paddingHorizontal: 28, paddingTop: 110, alignItems: 'center', gap: 22 }}>
        <T v="label" soft>The Life Assistant</T>
        <T v="hero" style={{ fontSize: 42, lineHeight: 48 }}>{title}</T>
        <View style={{ flexDirection: 'row', gap: 14, height: 14 }}>
          {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
            <View key={i} style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: p.ink, backgroundColor: i < pin.length ? p.ink : 'transparent' }} />
          ))}
        </View>
        <T v="label" color="#9B2C2C" style={{ minHeight: 16 }}>{error}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 18, width: '100%' }}>
          {keys.map((k, i) =>
            k === '' ? <View key={i} style={{ width: '30%', height: 72 }} /> : (
              <Pressable key={i} onPress={() => press(k)} onLongPress={() => k === 'del' && setPinValue('')}
                accessibilityLabel={k === 'del' ? 'Delete' : k === 'bio' ? 'Fingerprint' : k}
                style={({ pressed }) => ({ width: '30%', height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: p.glass, borderWidth: 1, borderColor: p.glassBorder, opacity: pressed ? 0.6 : 1 })}>
                {icon(k)}
              </Pressable>
            ))}
        </View>
      </View>
      {mode === 'setup' && (
        <Pressable onPress={() => pin.length === 4 && submit(pin)} disabled={pin.length < 4} accessibilityRole="button"
          style={({ pressed }) => ({ marginHorizontal: 28, marginBottom: 40, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: p.ink, opacity: pin.length < 4 ? 0.3 : pressed ? 0.8 : 1 })}>
          <T v="semibold" color={p.bg}>{first ? 'Confirm' : 'Validate'}</T>
        </Pressable>
      )}
    </View>
  );
}
