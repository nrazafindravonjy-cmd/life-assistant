import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Switch, View } from 'react-native';
import { backupNow, backupStatus, hasBackupPassword, pickAndRestore, pickBackupFolder, setAutoBackup, setBackupPassword } from '../lib/backup';
import { dayLabel, timeLabel } from '../lib/dates';
import { today } from '../lib/db';
import { setSetting } from '../lib/health';
import { bioAvailable, bioEnabled, setBioEnabled } from '../lib/security';
import { address, currentCode, deviceName, forget, isRunning, pair, Peer, peers, startServer, stopServer, syncAll } from '../lib/sync';
import { ThemeMode, useTheme } from '../lib/theme';
import { Chip } from '../ui/Chip';
import { Field, Input } from '../ui/Field';
import { Glass } from '../ui/Glass';
import { Screen } from '../ui/Screen';
import { T } from '../ui/Text';

type Status = Awaited<ReturnType<typeof backupStatus>>;

export default function Settings() {
  const db = useSQLiteContext();
  const { p, mode, setMode } = useTheme();
  const [bio, setBio] = useState(false);
  const [canBio, setCanBio] = useState(false);
  const [bk, setBk] = useState<Status | null>(null);
  const [hasPw, setHasPw] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [serving, setServing] = useState(isRunning());
  const [url, setUrl] = useState('');
  const [code, setCode] = useState(currentCode());
  const [name, setName] = useState('');
  const [list, setList] = useState<Peer[]>([]);
  const [ip, setIp] = useState('');
  const [pcode, setPcode] = useState('');
  const [rpw, setRpw] = useState('');

  useEffect(() => { bioEnabled().then(setBio); bioAvailable().then(setCanBio); }, []);
  const load = useCallback(async () => {
    const [s, h, n, pl, a] = await Promise.all([backupStatus(db), hasBackupPassword(), deviceName(db), peers(db), address().catch(() => '')]);
    setBk(s); setHasPw(h); setName(n); setList(pl); setUrl(a);
  }, [db]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label);
    try { await fn(); } catch (e) { Alert.alert(label, e instanceof Error ? e.message : String(e)); } finally { setBusy(null); load(); }
  };

  const backupCard = bk && (
    <Glass style={{ padding: 18, gap: 12 }}>
      <T v="semibold">Backups</T>
      <T v="label" soft>Encrypted with a backup password, so you can restore on a new phone. Save it somewhere safe: without it a backup cannot be opened. Photos are not included.</T>
      {!hasPw ? (
        <>
          <Input value={pw} onChangeText={setPw} secureTextEntry placeholder="Backup password (8+ characters)" />
          <Input value={pw2} onChangeText={setPw2} secureTextEntry placeholder="Repeat password" />
          <Chip label="Set password" on onPress={async () => {
            if (pw.length < 8) return Alert.alert('Use at least 8 characters.');
            if (pw !== pw2) return Alert.alert('The passwords do not match.');
            await setBackupPassword(pw); setPw(''); setPw2(''); load();
          }} />
        </>
      ) : (
        <>
          <T>{bk.last ? `Last backup ${dayLabel(today(new Date(bk.last)))} at ${timeLabel(bk.last)}` : 'No backup yet'}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}><T v="medium">Weekly automatic backup</T><T v="label" soft>Runs when you open the app, once every 7 days.</T></View>
            <Switch value={bk.auto} trackColor={{ true: p.accent }} onValueChange={async (v) => { await setAutoBackup(db, v); load(); }} />
          </View>
          <T v="label" soft>{bk.folder ? 'Also copied to the folder you chose.' : 'Copies stay on this phone only. Choose a folder (for example one synced by Google Drive) to keep a copy elsewhere.'}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label={busy === 'Backup' ? 'Backing up…' : 'Back up now'} on onPress={() => run('Backup', async () => {
              const r = await backupNow(db);
              Alert.alert('Backup done', `${r.name} (${Math.round(r.size / 1024)} KB)${bk.folder ? (r.copied ? '\nCopied to your folder.' : '\nCould not copy to your folder; choose it again.') : ''}`);
            })} />
            <Chip label={bk.folder ? 'Change folder' : 'Choose folder'} onPress={() => run('Folder', () => pickBackupFolder(db))} />
            <Chip label="Change password" onPress={() => setHasPw(false)} />
          </View>
          {bk.local.length > 0 && <T v="label" soft>On this phone: {bk.local.map((f) => f.name.replace('life-assistant-', '').replace('.labak', '')).join(', ')}</T>}
        </>
      )}
      <Field label="Restore from a backup file">
        <Input value={rpw} onChangeText={setRpw} secureTextEntry placeholder="Password of that backup" />
        <Chip label={busy === 'Restore' ? 'Restoring…' : 'Pick file and restore'} onPress={() => {
          if (!rpw) return Alert.alert('Enter the backup password first.');
          Alert.alert('Replace all data?', 'Everything in the app is replaced by the backup content.', [{ text: 'Cancel', style: 'cancel' },
            { text: 'Restore', style: 'destructive', onPress: () => run('Restore', async () => { if (await pickAndRestore(db, rpw)) { setRpw(''); Alert.alert('Restored', 'Your data was restored.'); } }) }]);
        }} />
      </Field>
    </Glass>
  );

  const pcCard = (
    <Glass style={{ padding: 18, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}><T v="semibold">PC access & phone sync</T><T v="label" soft>Lets your PC browser and your other phones reach this phone over the same Wi-Fi.</T></View>
        <Switch value={serving} trackColor={{ true: p.accent }} onValueChange={async (v) => {
          if (v) { setCode(startServer(db)); setUrl(await address()); } else { stopServer(); setCode(''); }
          setServing(v);
        }} />
      </View>
      {serving && (
        <>
          <T v="label" soft>On your PC, open this address in a browser:</T>
          <T v="h2" selectable color={p.accent}>{url}</T>
          <T v="label" soft>Pairing code (one device per code):</T>
          <T v="hero" selectable style={{ letterSpacing: 6 }}>{code || currentCode()}</T>
          <Chip label="Refresh code" onPress={() => setCode(currentCode())} />
          <T v="label" soft>Keep the app open while you use it. Traffic stays on your Wi-Fi; use it only on a network you trust.</T>
        </>
      )}
    </Glass>
  );

  const syncCard = (
    <Glass style={{ padding: 18, gap: 10 }}>
      <T v="semibold">Sync with my other phones</T>
      <T v="label" soft>On the other phone, turn on “PC access & phone sync”, then enter its address and code here. The newest change wins.</T>
      <Field label="This phone's name"><Input value={name} onChangeText={setName} onEndEditing={() => setSetting(db, 'sync.name', name.trim() || 'My phone')} /></Field>
      {list.map((x) => (
        <View key={x.url} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
          <View style={{ flex: 1 }}><T v="medium">{x.name}</T><T v="label" soft>{x.url}{x.pulled ? ` · last ${dayLabel(today(new Date(x.pulled)))} ${timeLabel(x.pulled)}` : ''}</T></View>
          <Pressable onPress={() => Alert.alert('Forget this phone?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Forget', style: 'destructive', onPress: async () => { await forget(db, x.url); load(); } }])} hitSlop={8}><T soft>×</T></Pressable>
        </View>
      ))}
      {list.length > 0 && <Chip label={busy === 'Sync' ? 'Syncing…' : 'Sync now'} on onPress={() => run('Sync', async () => {
        const r = await syncAll(db);
        Alert.alert('Sync', r.map((x) => `${x.name}: ${x.ok ? x.msg : `failed — ${x.msg}`}`).join('\n'));
      })} />}
      <Input value={ip} onChangeText={setIp} placeholder="Other phone address, e.g. 192.168.1.23" autoCapitalize="none" keyboardType="url" />
      <Input value={pcode} onChangeText={setPcode} placeholder="Its 6-digit code" keyboardType="number-pad" />
      <Chip label={busy === 'Pair' ? 'Connecting…' : 'Add phone'} onPress={() => run('Pair', async () => { await pair(db, ip.trim(), pcode); setIp(''); setPcode(''); })} />
      {busy && <ActivityIndicator color={p.accent} />}
    </Glass>
  );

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
      {backupCard}
      {pcCard}
      {syncCard}
      <Glass style={{ padding: 18, gap: 6 }}>
        <T v="semibold">Privacy</T>
        <T v="label" soft>All data stays on this phone in an encrypted database (SQLCipher, 256-bit key kept in the Android Keystore). Nothing is sent to the internet; the AI runs on the phone.</T>
      </Glass>
    </Screen>
  );
}
