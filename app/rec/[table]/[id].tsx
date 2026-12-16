import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Image, Linking, Pressable, ScrollView, View } from 'react-native';
import { dayLabel } from '../../../lib/dates';
import { today } from '../../../lib/db';
import { ar, parseAmount } from '../../../lib/finance';
import { keepPhoto, removePhoto } from '../../../lib/journal';
import { addAssetLog, assetLogs, collections, deleteAssetLog, deleteRow, FieldSpec, generatePassword, getRow, Row, saveRow } from '../../../lib/life';
import { useTheme } from '../../../lib/theme';
import { Chip } from '../../../ui/Chip';
import { DayField, Field, Input, Pick } from '../../../ui/Field';
import { Glass } from '../../../ui/Glass';
import { Screen } from '../../../ui/Screen';
import { T } from '../../../ui/Text';

type Log = Awaited<ReturnType<typeof assetLogs>>[number];

export default function RecordScreen() {
  const { table, id } = useLocalSearchParams<{ table: string; id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const c = collections[table];
  const isNew = id === 'new';
  const [r, setR] = useState<Partial<Row>>({});
  const [show, setShow] = useState(false);
  const [logs, setLogs] = useState<Log[]>([]);
  const [lg, setLg] = useState({ what: '', cost: '', odo: '', next: null as string | null });

  const load = useCallback(async () => {
    if (isNew) return;
    const x = await getRow(db, table, id);
    if (!x) return router.back();
    setR(x);
    if (table === 'assets') setLogs(await assetLogs(db, id));
  }, [db, table, id, isNew]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const set = (k: string, v: string | number | null) => setR((o) => ({ ...o, [k]: v }));
  const field = (f: FieldSpec) => {
    const v = r[f.key];
    switch (f.type) {
      case 'choice': return <Pick options={(f.options ?? []).map((o) => ({ value: o as string | null, label: o }))} value={(v as string) ?? null} onChange={(x) => set(f.key, x)} />;
      case 'date': return <DayField value={(v as string) ?? null} onChange={(x) => set(f.key, x)} clearable />;
      case 'rating': return <View style={{ flexDirection: 'row', gap: 6 }}>{[1, 2, 3, 4, 5].map((n) => <Pressable key={n} onPress={() => set(f.key, v === n ? null : n)} hitSlop={6} accessibilityLabel={`${n} stars`}><T v="title" color={Number(v) >= n ? p.accent : p.line}>★</T></Pressable>)}</View>;
      case 'money': return <Input value={v ? String(v) : ''} onChangeText={(x) => set(f.key, parseAmount(x) || null)} keyboardType="number-pad" placeholder="0 Ar" />;
      case 'number': return <Input value={v ? String(v) : ''} onChangeText={(x) => set(f.key, x ? Number(x) : null)} keyboardType="decimal-pad" />;
      case 'multiline': return <Input value={(v as string) ?? ''} onChangeText={(x) => set(f.key, x)} multiline placeholder={f.placeholder} style={{ minHeight: 70, textAlignVertical: 'top' }} />;
      case 'secret': return (
        <View style={{ gap: 8 }}>
          <Input value={(v as string) ?? ''} onChangeText={(x) => set(f.key, x)} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label={show ? 'Hide' : 'Show'} onPress={() => setShow(!show)} />
            <Chip label="Copy" onPress={async () => { if (v) { await Clipboard.setStringAsync(String(v)); Alert.alert('Copied', 'Clear your clipboard after pasting.'); } }} />
            <Chip label="Generate" onPress={() => { set(f.key, generatePassword()); setShow(true); }} />
          </View>
        </View>
      );
      case 'photos': {
        const ph = JSON.parse((v as string) ?? '[]') as string[];
        const add = async (camera: boolean) => {
          if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return;
          const res = camera ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsMultipleSelection: true });
          if (res.canceled) return;
          const kept = await Promise.all(res.assets.map((a) => keepPhoto(a.uri)));
          set(f.key, JSON.stringify([...ph, ...kept]));
        };
        return (
          <View style={{ gap: 8 }}>
            <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
              {ph.map((u) => <Pressable key={u} onLongPress={() => { removePhoto(u); set(f.key, JSON.stringify(ph.filter((x) => x !== u))); }}><Image source={{ uri: u }} style={{ width: 120, height: 160, borderRadius: 12 }} /></Pressable>)}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 8 }}><Chip label="Scan with camera" onPress={() => add(true)} /><Chip label="From gallery" onPress={() => add(false)} /></View>
          </View>
        );
      }
      default: return <Input value={(v as string) ?? ''} onChangeText={(x) => set(f.key, x)} placeholder={f.placeholder} autoCapitalize={f.key === 'url' || f.key === 'username' ? 'none' : 'sentences'} />;
    }
  };

  async function save() {
    const first = c.fields[0].key;
    if (!String(r[first] ?? '').trim()) return Alert.alert(`${c.fields[0].label} is needed`);
    await saveRow(db, c, { ...r, id: isNew ? undefined : id });
    router.back();
  }

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">Cancel</T></Pressable>
        {!isNew && <Pressable onPress={() => Alert.alert(`Delete this ${c.single}?`, '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteRow(db, c, r as Row); router.back(); } }])} hitSlop={12}><T v="semibold" color="#B4432E">Delete</T></Pressable>}
      </View>
      <T v="hero">{isNew ? `New ${c.single}` : c.title(r as Row)}</T>
      {!isNew && table === 'people' && r.phone ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="Call" onPress={() => Linking.openURL(`tel:${r.phone}`)} /><Chip label="Message" onPress={() => Linking.openURL(`sms:${r.phone}`)} />
          <Chip label="Talked today" onPress={async () => { const x = { ...r, last_contact: today() }; await saveRow(db, c, x); setR(x); }} />
        </View>
      ) : null}
      <Glass style={{ padding: 16, gap: 16 }}>
        {c.fields.map((f) => <Field key={f.key} label={f.label}>{field(f)}</Field>)}
      </Glass>
      <Glass onPress={save} style={{ padding: 16, alignItems: 'center', backgroundColor: p.accent, borderColor: p.accent }}><T v="semibold" color={p.onAccent}>Save</T></Glass>
      {table === 'assets' && !isNew && (
        <Glass style={{ padding: 16, gap: 10 }}>
          <T v="semibold">{r.kind === 'vehicle' ? 'Service & fuel log' : 'Repairs & maintenance'}</T>
          <Input value={lg.what} onChangeText={(what) => setLg({ ...lg, what })} placeholder={r.kind === 'vehicle' ? 'Oil change, fuel, tyres…' : 'What was done'} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Input value={lg.cost} onChangeText={(cost) => setLg({ ...lg, cost })} keyboardType="number-pad" placeholder="Cost Ar" /></View>
            {r.kind === 'vehicle' && <View style={{ flex: 1 }}><Input value={lg.odo} onChangeText={(odo) => setLg({ ...lg, odo })} keyboardType="number-pad" placeholder="Odometer km" /></View>}
          </View>
          <Field label="Next due (reminder)"><DayField value={lg.next} onChange={(next) => setLg({ ...lg, next })} clearable /></Field>
          <Chip label="Add entry" on onPress={async () => {
            if (!lg.what.trim()) return;
            await addAssetLog(db, id, lg.what.trim(), parseAmount(lg.cost) || null, parseAmount(lg.odo) || null, lg.next, String(r.name));
            setLg({ what: '', cost: '', odo: '', next: null }); load();
          }} />
          {logs.map((l) => (
            <Pressable key={l.id} onLongPress={async () => { await deleteAssetLog(db, l.id); load(); }} style={{ paddingVertical: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="medium">{l.what}</T><T v="semibold">{l.cost ? ar(l.cost) : ''}</T></View>
              <T v="label" soft>{dayLabel(l.day)}{l.odometer ? ` · ${l.odometer.toLocaleString('fr-FR')} km` : ''}{l.next_day ? ` · next ${dayLabel(l.next_day)}` : ''}</T>
            </Pressable>
          ))}
          {logs.length > 0 && <T v="label" soft>Total spent {ar(logs.reduce((a, l) => a + (l.cost ?? 0), 0))}</T>}
        </Glass>
      )}
    </Screen>
  );
}
