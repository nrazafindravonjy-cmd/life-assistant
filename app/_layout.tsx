import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold } from '@expo-google-fonts/figtree';
import { useFonts } from 'expo-font';
import * as SecureStore from 'expo-secure-store';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, useColorScheme } from 'react-native';
import { initDb } from '../lib/db';
import { getDbKey, hasPin } from '../lib/security';
import { palettes, ThemeCtx, ThemeMode } from '../lib/theme';
import { LockScreen } from '../ui/LockScreen';
import { refreshWidgets } from '../widgets/handler';

SplashScreen.preventAutoHideAsync();

const RELOCK_AFTER_MS = 60_000;

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold });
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
      if (s === 'background') { leftAt.current = Date.now(); if (Platform.OS === 'android') refreshWidgets(); }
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
    <ThemeCtx.Provider value={{ p, dark: scheme === 'dark', mode, setMode }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {lock !== 'open' ? (
        <LockScreen mode={lock} onDone={() => setLock('open')} />
      ) : (
        <SQLiteProvider databaseName="life.db" onInit={(db) => initDb(db, dbKey)}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: p.bg }, animation: 'fade' }} />
        </SQLiteProvider>
      )}
    </ThemeCtx.Provider>
  );
}
