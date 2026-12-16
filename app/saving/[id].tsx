import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { dayLabel } from '../../lib/dates';
import { ar, deleteSaving, finColors, listSavings, moveSaving, parseAmount, perMonth, Saving, saveSaving } from '../../lib/finance';
import { useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { DayField, Field, Input } from '../../ui/Field';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

export default function SavingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const isNew = id === 'new';
  const [s, setS] = useState({ name: '', target: '', deadline: null as string | null, color: finColors[0] });
  const [orig, setOrig] = useState<Saving | null>(null);
  const [moves, setMoves] = useState<{ id: string; amount: number; day: string }[]>([]);
  const [amt, setAmt] = useState('');

  const load = useCallback(async () => {
    if (isNew) return;
    const x = (await listSavings(db)).find((v) => v.id === id);
    if (!x) return router.back();
    setOrig(x); setS({ name: x.name, target: String(x.target), deadline: x.deadline, color: x.color ?? finColors[0] });
    setMoves(await db.getAllAsync('SELECT id, amount, day FROM saving_moves WHERE saving_id = ? AND deleted_at IS NULL ORDER BY day DESC, created_at DESC', id));
  }, [db, id, isNew]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const move = async (sign: 1 | -1) => { const n = parseAmount(amt); if (!n) return; await moveSaving(db, id, sign * n); setAmt(''); load(); };
  const pm = orig ? perMonth(orig) : null;

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Money</T></Pressable>
        {orig && <Pressable onPress={() => Alert.alert('Delete savings goal?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteSaving(db, id); router.back(); } }])} hitSlop={12}><T v="semibold" color="#B4432E">Delete</T></Pressable>}
      </View>
      <T v="hero">{isNew ? 'New savings goal' : s.name}</T>
      {orig && (
        <Glass style={{ padding: 16, gap: 10 }}>
          <T v="number" color={s.color}>{Math.min(100, Math.round((orig.saved / orig.target) * 100))}%</T>
          <View style={{ height: 10, borderRadius: 5, backgroundColor: p.line }}><View style={{ width: `${Math.min(1, orig.saved / orig.target) * 100}%`, height: 10, borderRadius: 5, backgroundColor: s.color }} /></View>
          <T v="label" soft>{ar(orig.saved)} of {ar(orig.target)}{pm ? ` · ${ar(pm)} a month to finish by ${dayLabel(orig.deadline!)}` : ''}</T>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <View style={{ flex: 1 }}><Input value={amt} onChangeText={setAmt} keyboardType="number-pad" placeholder="Amount" accessibilityLabel="Amount to add or withdraw" /></View>
            <Chip label="+ Add" on onPress={() => move(1)} />
            <Chip label="− Take" onPress={() => move(-1)} />
          </View>
          {moves.map((m) => <View key={m.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>{dayLabel(m.day)}</T><T v="semibold" color={m.amount < 0 ? '#B4432E' : p.ink}>{ar(m.amount)}</T></View>)}
        </Glass>
      )}
      <Glass style={{ padding: 16, gap: 16 }}>
        <Field label="Goal"><Input value={s.name} onChangeText={(name) => setS({ ...s, name })} placeholder="Emergency fund, laptop, trip…" /></Field>
        <Field label="Target (Ar)"><Input value={s.target} onChangeText={(target) => setS({ ...s, target })} keyboardType="number-pad" placeholder="0" /></Field>
        <Field label="Target date"><DayField value={s.deadline} onChange={(deadline) => setS({ ...s, deadline })} clearable /></Field>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {finColors.map((c) => <Pressable key={c} onPress={() => setS({ ...s, color: c })} accessibilityLabel={`Colour ${c}`} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: s.color === c ? 3 : 0, borderColor: p.ink }} />)}
        </View>
      </Glass>
      <Glass onPress={async () => {
        const target = parseAmount(s.target);
        if (!s.name.trim() || !target) return Alert.alert('Name and target are needed');
        await saveSaving(db, { id: isNew ? undefined : id, name: s.name.trim(), target, deadline: s.deadline, color: s.color });
        if (isNew) router.back(); else load();
      }} style={{ padding: 16, alignItems: 'center', backgroundColor: p.accent, borderColor: p.accent }}><T v="semibold" color={p.onAccent}>Save</T></Glass>
    </Screen>
  );
}
