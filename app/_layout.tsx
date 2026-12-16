import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono';
import { Manrope_500Medium, Manrope_700Bold } from '@expo-google-fonts/manrope';
import { Unbounded_300Light, Unbounded_700Bold } from '@expo-google-fonts/unbounded';
import { useFonts } from 'expo-font';
import * as SecureStore from 'expo-secure-store';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState, useColorScheme } from 'react-native';
import { initDb } from '../lib/db';
import { getDbKey, hasPin } from '../lib/security';
import { palettes, ThemeCtx, ThemeMode } from '../lib/theme';
import { LockScreen } from '../ui/LockScreen';

SplashScreen.preventAutoHideAsync();

const RELOCK_AFTER_MS = 60_000;

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Unbounded_300Light, Unbounded_700Bold, Manrope_500Medium, Manrope_700Bold, JetBrainsMono_500Medium });
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [lock, setLock] = useState<'loading' | 'setup' | 'unlock' | 'open'>('loading');
  const [dbKey, setDbKey] = useState<string | null>(null);
  const leftAt = useRef(0);

  useEffect(() => {
    (async () => {
      setModeState(((await SecureStore.getItemAsync('la.theme')) as ThemeMode) ?? 'system');
      setDbKey(await getDbKey());
      setLock((await hasPin()) ? 'unlock' : 'setup');
    })();
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') leftAt.current = Date.now();
      if (s === 'active' && leftAt.current && Date.now() - leftAt.current > RELOCK_AFTER_MS) setLock((l) => (l === 'open' ? 'unlock' : l));
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (fontsLoaded && lock !== 'loading') SplashScreen.hideAsync();
  }, [fontsLoaded, lock]);

  const scheme = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;
  const p = palettes[scheme];
  const setMode = (m: ThemeMode) => { setModeState(m); SecureStore.setItemAsync('la.theme', m); };

  if (!fontsLoaded || lock === 'loading' || !dbKey) return null;

  return (
    <ThemeCtx.Provider value={{ p, mode, setMode }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {lock !== 'open' ? (
        <LockScreen mode={lock} onDone={() => setLock('open')} />
      ) : (
        <SQLiteProvider databaseName="life.db" onInit={(db) => initDb(db, dbKey)}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: p.bg }, animation: 'fade_from_bottom' }} />
        </SQLiteProvider>
      )}
    </ThemeCtx.Provider>
  );
}
