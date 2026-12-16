import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { dayLabel } from '../../lib/dates';
import { today } from '../../lib/db';
import { addDebtPayment, ar, Debt, debtPayments, deleteDebt, deleteDebtPayment, getDebt, parseAmount, saveDebt } from '../../lib/finance';
import { useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { DayField, Field, Input, Pick } from '../../ui/Field';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

export default function DebtScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const isNew = id === 'new';
  const [d, setD] = useState({ person: '', direction: 'owe' as Debt['direction'], amountText: '', day: today(), due_day: null as string | null, note: '' });
  const [orig, setOrig] = useState<Debt | null>(null);
  const [pays, setPays] = useState<{ id: string; amount: number; day: string }[]>([]);
  const [pay, setPay] = useState('');

  const load = useCallback(async () => {
    if (isNew) return;
    const x = await getDebt(db, id);
    if (!x) return router.back();
    setOrig(x); setD({ person: x.person, direction: x.direction, amountText: String(x.amount), day: x.day, due_day: x.due_day, note: x.note ?? '' });
    setPays(await debtPayments(db, id));
  }, [db, id, isNew]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function save() {
    const amount = parseAmount(d.amountText);
    if (!d.person.trim() || !amount) return Alert.alert('Person and amount are needed');
    await saveDebt(db, { id: isNew ? undefined : id, person: d.person.trim(), direction: d.direction, amount, day: d.day, due_day: d.due_day, note: d.note.trim() || null, settled: orig?.settled });
    router.back();
  }
  const left = orig ? orig.amount - orig.paid : 0;

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">Cancel</T></Pressable>
        {orig && <Pressable onPress={() => Alert.alert('Delete this record?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteDebt(db, orig); router.back(); } }])} hitSlop={12}><T v="semibold" color="#B4432E">Delete</T></Pressable>}
      </View>
      <T v="hero">{isNew ? 'New debt or loan' : d.direction === 'owe' ? `You owe ${d.person}` : `${d.person} owes you`}</T>
      {orig && (
        <Glass style={{ padding: 16, gap: 10 }}>
          <T v="number" color={orig.settled ? p.inkSoft : d.direction === 'owe' ? '#B4432E' : '#4F7A63'}>{orig.settled ? 'Settled' : ar(left)}</T>
          <T v="label" soft>{ar(orig.paid)} repaid of {ar(orig.amount)}</T>
          {!orig.settled && (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={{ flex: 1 }}><Input value={pay} onChangeText={setPay} keyboardType="number-pad" placeholder={`Repayment, e.g. ${left}`} accessibilityLabel="Repayment amount" /></View>
              <Chip label="Add" on onPress={async () => { const n = parseAmount(pay); if (!n) return; await addDebtPayment(db, orig, n); setPay(''); load(); }} />
              <Chip label="All" onPress={async () => { await addDebtPayment(db, orig, left); load(); }} />
            </View>
          )}
          {pays.map((x) => (
            <Pressable key={x.id} onLongPress={async () => { await deleteDebtPayment(db, x.id); load(); }} style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 32, alignItems: 'center' }}>
              <T>{dayLabel(x.day)}</T><T v="semibold">{ar(x.amount)}</T>
            </Pressable>
          ))}
          {pays.length > 0 && <T v="label" soft>Long press a repayment to remove it.</T>}
        </Glass>
      )}
      <Glass style={{ padding: 16, gap: 16 }}>
        <Field label="Direction"><Pick options={[{ value: 'owe' as const, label: 'I owe them' }, { value: 'owed' as const, label: 'They owe me' }]} value={d.direction} onChange={(direction) => setD({ ...d, direction })} /></Field>
        <Field label="Person"><Input value={d.person} onChangeText={(person) => setD({ ...d, person })} placeholder="Name" /></Field>
        <Field label="Amount (Ar)"><Input value={d.amountText} onChangeText={(amountText) => setD({ ...d, amountText })} keyboardType="number-pad" placeholder="0" /></Field>
        <Field label="Date borrowed"><DayField value={d.day} onChange={(x) => x && setD({ ...d, day: x })} /></Field>
        <Field label="Due date (reminder at 9:00)"><DayField value={d.due_day} onChange={(due_day) => setD({ ...d, due_day })} clearable /></Field>
        <Field label="Note"><Input value={d.note} onChangeText={(note) => setD({ ...d, note })} placeholder="What it was for" /></Field>
      </Glass>
      <Glass onPress={save} style={{ padding: 16, alignItems: 'center', backgroundColor: p.accent, borderColor: p.accent }}><T v="semibold" color={p.onAccent}>Save</T></Glass>
    </Screen>
  );
}
