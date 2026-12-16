import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { bioAvailable, bioEnabled, setBioEnabled } from '../lib/security';
import { ThemeMode, useTheme } from '../lib/theme';
import { Stamp } from '../ui/Stamp';
import { T } from '../ui/Text';

export default function Settings() {
  const { p, mode, setMode } = useTheme();
  const insets = useSafeAreaInsets();
  const [bio, setBio] = useState(false);
  const [canBio, setCanBio] = useState(false);

  useEffect(() => { bioEnabled().then(setBio); bioAvailable().then(setCanBio); }, []);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, gap: 14 }}>
      <Pressable onPress={() => router.back()} hitSlop={12}><T v="mono">← TODAY</T></Pressable>
      <T v="display">Settings</T>
      <Stamp color={p.paper}>
        <T v="title" style={{ marginBottom: 12 }}>Theme</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['system', 'light', 'dark'] as ThemeMode[]).map((m) => (
            <Pressable key={m} onPress={() => setMode(m)}
              style={{ flex: 1, paddingVertical: 12, alignItems: 'center', backgroundColor: mode === m ? p.dark : 'transparent', borderWidth: 1, borderColor: p.dark }}>
              <T v="mono" color={mode === m ? p.onDark : p.ink}>{m.toUpperCase()}</T>
            </Pressable>
          ))}
        </View>
      </Stamp>
      <Stamp color={p.paper}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <T v="title">Fingerprint</T>
            <T v="body" color={p.inkSoft}>{canBio ? 'Unlock with your fingerprint.' : 'No fingerprint enrolled on this phone.'}</T>
          </View>
          <Switch disabled={!canBio} value={bio} onValueChange={(v) => { setBio(v); setBioEnabled(v); }} />
        </View>
      </Stamp>
      <Stamp color={p.dark}>
        <T v="title" color={p.onDark}>Privacy</T>
        <T v="body" color={p.onDark} style={{ marginTop: 6 }}>All data stays on this phone in an encrypted database (SQLCipher, 256-bit key in the Android Keystore).</T>
      </Stamp>
    </ScrollView>
  );
}
