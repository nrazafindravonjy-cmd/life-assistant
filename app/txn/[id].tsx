import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';
import { today } from '../../lib/db';
import { Account, Category, deleteTx, getTx, listAccounts, listCategories, parseAmount, payees, saveTx, Tx } from '../../lib/finance';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { DayField, Field, Input, Pick } from '../../ui/Field';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

export default function TxScreen() {
  const { id, kind: k0 } = useLocalSearchParams<{ id: string; kind?: Tx['kind'] }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const isNew = id === 'new';
  const [kind, setKind] = useState<Tx['kind']>(k0 ?? 'expense');
  const [amount, setAmount] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [acct, setAcct] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [payee, setPayee] = useState('');
  const [note, setNote] = useState('');
  const [day, setDay] = useState(today());
  const [accts, setAccts] = useState<Account[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [known, setKnown] = useState<{ payee: string; category_id: string | null }[]>([]);

  useEffect(() => {
    (async () => {
      const [a, c, pk] = await Promise.all([listAccounts(db), listCategories(db), payees(db)]);
      setAccts(a); setCats(c); setKnown(pk);
      if (!isNew) {
        const t = await getTx(db, id);
        if (!t) return router.back();
        setKind(t.kind); setAmount(String(t.amount)); setCat(t.category_id); setAcct(t.account_id); setTo(t.to_account_id);
        setPayee(t.payee ?? ''); setNote(t.note ?? ''); setDay(t.day);
      } else setAcct(a[0]?.id ?? null);
    })();
  }, [db, id, isNew]);

  const n = parseAmount(amount);
  const shown = cats.filter((c) => c.kind === (kind === 'income' ? 'income' : 'expense'));
  const sugg = payee.trim() ? known.filter((x) => x.payee.toLowerCase().startsWith(payee.trim().toLowerCase()) && x.payee !== payee).slice(0, 4) : [];
  async function save(again = false) {
    if (!n) return Alert.alert('Enter an amount');
    if (kind === 'transfer' && (!acct || !to || acct === to)) return Alert.alert('Pick two different accounts');
    await saveTx(db, { id: isNew ? undefined : id, amount: n, kind, category_id: kind === 'transfer' ? null : cat, account_id: acct, to_account_id: kind === 'transfer' ? to : null,
      payee: payee.trim() || null, note: note.trim() || null, day });
    if (again) { setAmount(''); setPayee(''); setNote(''); setCat(null); } else router.back();
  }

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">Cancel</T></Pressable>
        {!isNew && <Pressable onPress={() => Alert.alert('Delete transaction?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteTx(db, id); router.back(); } }])} hitSlop={12}><T v="semibold" color="#B4432E">Delete</T></Pressable>}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['expense', 'income', 'transfer'] as const).map((x) => <Chip key={x} label={x[0].toUpperCase() + x.slice(1)} on={kind === x} onPress={() => { setKind(x); setCat(null); }} />)}
      </View>
      <Glass style={{ padding: 20, alignItems: 'center', gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <TextInput value={n ? n.toLocaleString('fr-FR').replace(/ | /g, ' ') : ''} onChangeText={setAmount} keyboardType="number-pad" autoFocus={isNew}
            placeholder="0" placeholderTextColor={p.inkSoft} accessibilityLabel="Amount in Ariary"
            style={{ fontFamily: fonts.black, fontSize: 44, color: kind === 'income' ? '#4F7A63' : p.ink, minWidth: 60, textAlign: 'center', padding: 0 }} />
          <T v="h2" soft>Ar</T>
        </View>
      </Glass>
      <Glass style={{ padding: 16, gap: 16 }}>
        {kind !== 'transfer' && (
          <Field label="Category">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {shown.map((c) => <Chip key={c.id} label={c.name} color={c.color ?? undefined} on={cat === c.id} onPress={() => setCat(cat === c.id ? null : c.id)} />)}
            </View>
          </Field>
        )}
        <Field label={kind === 'transfer' ? 'From' : 'Account'}>
          <Pick options={accts.map((a) => ({ value: a.id as string | null, label: a.name }))} value={acct} onChange={setAcct} />
        </Field>
        {kind === 'transfer' && <Field label="To"><Pick options={accts.map((a) => ({ value: a.id as string | null, label: a.name }))} value={to} onChange={setTo} /></Field>}
        <Field label="Date"><DayField value={day} onChange={(d) => d && setDay(d)} /></Field>
        {kind !== 'transfer' && (
          <Field label={kind === 'income' ? 'From whom' : 'Where / who'}>
            <Input value={payee} onChangeText={setPayee} placeholder={kind === 'income' ? 'Employer, client…' : 'Shop, person…'} accessibilityLabel="Payee" />
            {sugg.length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {sugg.map((s) => <Chip key={s.payee} label={s.payee} onPress={() => { setPayee(s.payee); if (!cat && s.category_id) setCat(s.category_id); }} />)}
              </View>
            )}
          </Field>
        )}
        <Field label="Note"><Input value={note} onChangeText={setNote} placeholder="Optional" accessibilityLabel="Note" /></Field>
      </Glass>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Glass onPress={() => save()} style={{ flex: 1, padding: 16, alignItems: 'center', backgroundColor: p.accent, borderColor: p.accent }}><T v="semibold" color={p.onAccent}>Save</T></Glass>
        {isNew && <Glass onPress={() => save(true)} style={{ flex: 1, padding: 16, alignItems: 'center' }}><T v="semibold">Save & add another</T></Glass>}
      </View>
    </Screen>
  );
}
