import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Pressable, Switch, View } from 'react-native';
import { dayLabel } from '../../lib/dates';
import { today } from '../../lib/db';
import { Account, ar, Category, deleteSub, getSub, listAccounts, listCategories, parseAmount, paySub, saveSub, Sub } from '../../lib/finance';
import { useTheme } from '../../lib/theme';
import { DayField, Field, Input, Pick } from '../../ui/Field';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

const periods = [['week:1', 'Weekly'], ['month:1', 'Monthly'], ['month:3', 'Every 3 months'], ['month:6', 'Every 6 months'], ['year:1', 'Yearly']] as const;

export default function SubScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const isNew = id === 'new';
  const [s, setS] = useState<Omit<Sub, 'id' | 'notif_id'> & { amountText: string }>({
    name: '', amount: 0, amountText: '', account_id: null, category_id: null, rule: 'month:1', next_day: today(), remind_days: 2, autopay: 0, active: 1, note: null,
  });
  const [orig, setOrig] = useState<Sub | null>(null);
  const [accts, setAccts] = useState<Account[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [history, setHistory] = useState<{ day: string; amount: number }[]>([]);

  useEffect(() => {
    (async () => {
      const [a, c] = await Promise.all([listAccounts(db), listCategories(db)]);
      setAccts(a); setCats(c.filter((x) => x.kind === 'expense'));
      if (isNew) { setS((o) => ({ ...o, account_id: a[0]?.id ?? null, category_id: c.find((x) => x.name === 'Bills')?.id ?? null })); return; }
      const x = await getSub(db, id);
      if (!x) return router.back();
      setOrig(x); setS({ ...x, amountText: String(x.amount) });
      setHistory(await db.getAllAsync('SELECT day, amount FROM transactions WHERE source = ? AND deleted_at IS NULL ORDER BY day DESC LIMIT 24', `sub:${id}`));
    })();
  }, [db, id, isNew]);

  async function save() {
    const amount = parseAmount(s.amountText);
    if (!s.name.trim() || !amount) return Alert.alert('Name and amount are needed');
    await saveSub(db, { ...s, id: isNew ? undefined : id, name: s.name.trim(), amount });
    router.back();
  }

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">Cancel</T></Pressable>
        {orig && <Pressable onPress={() => Alert.alert('Delete subscription?', 'Past payments stay in your transactions.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteSub(db, orig); router.back(); } }])} hitSlop={12}><T v="semibold" color="#B4432E">Delete</T></Pressable>}
      </View>
      <T v="hero">{isNew ? 'New subscription' : s.name}</T>
      {orig && orig.active ? (
        <Glass onPress={async () => { await paySub(db, orig); router.back(); }} style={{ padding: 16, backgroundColor: p.accent, borderColor: p.accent }}>
          <T v="semibold" color={p.onAccent}>Mark {dayLabel(orig.next_day)} as paid · {ar(orig.amount)}</T>
        </Glass>
      ) : null}
      <Glass style={{ padding: 16, gap: 16 }}>
        <Field label="Name"><Input value={s.name} onChangeText={(name) => setS({ ...s, name })} placeholder="Netflix, Jirama, gym, Internet…" /></Field>
        <Field label="Amount (Ar)"><Input value={s.amountText} onChangeText={(amountText) => setS({ ...s, amountText })} keyboardType="number-pad" placeholder="0" /></Field>
        <Field label="Repeats"><Pick options={periods.map(([v, l]) => ({ value: v as string, label: l }))} value={s.rule} onChange={(rule) => setS({ ...s, rule })} /></Field>
        <Field label="Next payment"><DayField value={s.next_day} onChange={(d) => d && setS({ ...s, next_day: d })} /></Field>
        <Field label="Remind me"><Pick options={[0, 1, 2, 3, 7].map((n) => ({ value: String(n), label: n ? `${n} day${n > 1 ? 's' : ''} before` : 'On the day' }))} value={String(s.remind_days)} onChange={(v) => setS({ ...s, remind_days: Number(v) })} /></Field>
        <Field label="Pay from"><Pick options={accts.map((a) => ({ value: a.id as string | null, label: a.name }))} value={s.account_id} onChange={(account_id) => setS({ ...s, account_id })} /></Field>
        <Field label="Category"><Pick options={cats.map((c) => ({ value: c.id as string | null, label: c.name, color: c.color ?? undefined }))} value={s.category_id} onChange={(category_id) => setS({ ...s, category_id })} /></Field>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}><T v="semibold">Record automatically</T><T v="label" soft>Adds the payment on its due date without asking.</T></View>
          <Switch value={!!s.autopay} onValueChange={(v) => setS({ ...s, autopay: v ? 1 : 0 })} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T v="semibold">Active</T>
          <Switch value={!!s.active} onValueChange={(v) => setS({ ...s, active: v ? 1 : 0 })} />
        </View>
        <Field label="Note"><Input value={s.note ?? ''} onChangeText={(note) => setS({ ...s, note })} placeholder="Account number, cancel link…" /></Field>
      </Glass>
      <Glass onPress={save} style={{ padding: 16, alignItems: 'center', backgroundColor: p.accent, borderColor: p.accent }}><T v="semibold" color={p.onAccent}>Save</T></Glass>
      {history.length > 0 && (
        <Glass style={{ padding: 16, gap: 6 }}>
          <T v="semibold">Payment history</T>
          {history.map((h, i) => <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>{dayLabel(h.day)}</T><T v="semibold">{ar(h.amount)}</T></View>)}
          <T v="label" soft>Total paid {ar(history.reduce((a, h) => a + h.amount, 0))}</T>
        </Glass>
      )}
    </Screen>
  );
}
