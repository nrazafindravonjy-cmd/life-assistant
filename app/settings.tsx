import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { bioAvailable, bioEnabled, setBioEnabled } from '../lib/security';
import { ThemeMode, useTheme } from '../lib/theme';
import { Glass } from '../ui/Glass';
import { Screen } from '../ui/Screen';
import { T } from '../ui/Text';

export default function Settings() {
  const { p, mode, setMode } = useTheme();
  const [bio, setBio] = useState(false);
  const [canBio, setCanBio] = useState(false);

  useEffect(() => { bioEnabled().then(setBio); bioAvailable().then(setCanBio); }, []);

  return (
    <Screen tabs={false}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Back</T></Pressable>
      <T v="hero">Settings</T>
      <Glass style={{ padding: 18, gap: 12 }}>
        <T v="semibold">Theme</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['system', 'light', 'dark'] as ThemeMode[]).map((m) => (
            <Pressable key={m} onPress={() => setMode(m)}
              style={{ flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === m ? p.ink : p.glass }}>
              <T v="medium" color={mode === m ? p.bg : p.ink}>{m[0].toUpperCase() + m.slice(1)}</T>
            </Pressable>
          ))}
        </View>
      </Glass>
      <Glass style={{ padding: 18, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <T v="semibold">Fingerprint</T>
          <T v="label" soft>{canBio ? 'Unlock with your fingerprint.' : 'No fingerprint enrolled on this phone.'}</T>
        </View>
        <Switch disabled={!canBio} value={bio} trackColor={{ true: p.accent }} onValueChange={(v) => { setBio(v); setBioEnabled(v); }} />
      </Glass>
      <Glass style={{ padding: 18, gap: 6 }}>
        <T v="semibold">Privacy</T>
        <T v="label" soft>All data stays on this phone in an encrypted database (SQLCipher, 256-bit key kept in the Android Keystore).</T>
      </Glass>
    </Screen>
  );
}
