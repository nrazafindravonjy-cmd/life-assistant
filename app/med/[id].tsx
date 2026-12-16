import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Pressable, Switch, View } from 'react-native';
import { WEEK } from '../../lib/habits';
import { deleteMed, getMed, medTimes, saveMed } from '../../lib/health';
import { useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Field, Input } from '../../ui/Field';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

export default function MedScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const isNew = id === 'new';
  const [m, setM] = useState({ name: '', dose: '', times: ['08:00'], schedule: '1111111', stock: '', active: 1, note: '' });

  useEffect(() => {
    if (isNew) return;
    getMed(db, id).then((x) => {
      if (!x) return router.back();
      setM({ name: x.name, dose: x.dose ?? '', times: medTimes(x), schedule: x.schedule, stock: x.stock?.toString() ?? '', active: x.active, note: x.note ?? '' });
    });
  }, [db, id, isNew]);

  const addTime = () => DateTimePickerAndroid.open({
    value: new Date(new Date().setHours(20, 0, 0, 0)), mode: 'time', is24Hour: true,
    onChange: (e, d) => { if (e.type !== 'set' || !d) return; const t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; if (!m.times.includes(t)) setM({ ...m, times: [...m.times, t].sort() }); },
  });
  async function save() {
    if (!m.name.trim()) return Alert.alert('Name is needed');
    const stock = m.stock.trim() ? Math.max(0, Math.round(Number(m.stock)) || 0) : null;
    await saveMed(db, { id: isNew ? undefined : id, name: m.name.trim(), dose: m.dose.trim() || null, times: JSON.stringify(m.times), schedule: m.schedule, stock, active: m.active, note: m.note.trim() || null });
    router.back();
  }

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">Cancel</T></Pressable>
        {!isNew && <Pressable onPress={() => Alert.alert('Delete medication?', 'Its reminders stop.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteMed(db, id); router.back(); } }])} hitSlop={12}><T v="semibold" color="#B4432E">Delete</T></Pressable>}
      </View>
      <T v="hero">{isNew ? 'New medication' : m.name}</T>
      <Glass style={{ padding: 16, gap: 16 }}>
        <Field label="Name"><Input value={m.name} onChangeText={(name) => setM({ ...m, name })} placeholder="Medication or supplement" /></Field>
        <Field label="Dose"><Input value={m.dose} onChangeText={(dose) => setM({ ...m, dose })} placeholder="e.g. 1 tablet, 500 mg" /></Field>
        <Field label="Reminder times">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {m.times.map((t) => <Chip key={t} label={`${t}  ×`} on onPress={() => setM({ ...m, times: m.times.filter((x) => x !== t) })} />)}
            <Chip label="+ Time" onPress={addTime} />
          </View>
        </Field>
        <Field label="Days">
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {WEEK.map((d, i) => <Chip key={d} label={d.slice(0, 2)} on={m.schedule[i] === '1'} onPress={() => setM({ ...m, schedule: m.schedule.slice(0, i) + (m.schedule[i] === '1' ? '0' : '1') + m.schedule.slice(i + 1) })} />)}
          </View>
        </Field>
        <Field label="Pills in stock (optional)"><Input value={m.stock} onChangeText={(stock) => setM({ ...m, stock })} keyboardType="number-pad" placeholder="Counts down when you tick a dose" /></Field>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><T v="semibold">Active</T><Switch value={!!m.active} onValueChange={(v) => setM({ ...m, active: v ? 1 : 0 })} /></View>
        <Field label="Note"><Input value={m.note} onChangeText={(note) => setM({ ...m, note })} placeholder="With food, prescribed by…" /></Field>
      </Glass>
      <Glass onPress={save} style={{ padding: 16, alignItems: 'center', backgroundColor: p.accent, borderColor: p.accent }}><T v="semibold" color={p.onAccent}>Save</T></Glass>
    </Screen>
  );
}
