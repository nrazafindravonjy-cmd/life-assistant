import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import {
  Account, accountKinds, ar, Category, deleteAccount, deleteCategory, finColors, listAccounts, listCategories, parseAmount, saveAccount, saveCategory,
} from '../lib/finance';
import { useTheme } from '../lib/theme';
import { Chip } from '../ui/Chip';
import { Field, Input, Pick } from '../ui/Field';
import { Glass } from '../ui/Glass';
import { Screen } from '../ui/Screen';
import { T } from '../ui/Text';

type EditA = { id?: string; name: string; kind: string; color: string; opening: string; archived: number };
type EditC = { id?: string; name: string; kind: Category['kind']; color: string; budget: string };

export default function FinanceSetup() {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [accts, setAccts] = useState<Account[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [ea, setEa] = useState<EditA | null>(null);
  const [ec, setEc] = useState<EditC | null>(null);
  const load = useCallback(async () => { const [a, c] = await Promise.all([listAccounts(db, true), listCategories(db)]); setAccts(a); setCats(c); }, [db]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const swatches = (v: string, set: (c: string) => void) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {finColors.map((c) => <Pressable key={c} onPress={() => set(c)} accessibilityLabel={`Colour ${c}`} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: v === c ? 3 : 0, borderColor: p.ink }} />)}
    </View>
  );

  const acctForm = ea && (
    <Glass style={{ padding: 16, gap: 14 }}>
      <Field label="Account name"><Input value={ea.name} onChangeText={(name) => setEa({ ...ea, name })} placeholder="e.g. BOA, MVola, Wallet" autoFocus /></Field>
      <Field label="Type"><Pick options={accountKinds.map((k) => ({ value: k, label: k }))} value={ea.kind} onChange={(kind) => setEa({ ...ea, kind })} /></Field>
      <Field label="Starting balance (Ar)"><Input value={ea.opening} onChangeText={(opening) => setEa({ ...ea, opening })} keyboardType="number-pad" placeholder="0" /></Field>
      {swatches(ea.color, (color) => setEa({ ...ea, color }))}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip label="Save" on onPress={async () => { if (!ea.name.trim()) return; await saveAccount(db, { ...ea, name: ea.name.trim(), opening: parseAmount(ea.opening) }); setEa(null); load(); }} />
        <Chip label="Cancel" onPress={() => setEa(null)} />
        {ea.id && <Chip label={ea.archived ? 'Unarchive' : 'Archive'} onPress={async () => { await saveAccount(db, { ...ea, opening: parseAmount(ea.opening), archived: ea.archived ? 0 : 1 }); setEa(null); load(); }} />}
        {ea.id && <Chip label="Delete" onPress={() => Alert.alert('Delete account?', 'Its transactions are kept but no longer counted in a balance.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteAccount(db, ea.id!); setEa(null); load(); } }])} />}
      </View>
    </Glass>
  );

  const catForm = ec && (
    <Glass style={{ padding: 16, gap: 14 }}>
      <Field label="Category name"><Input value={ec.name} onChangeText={(name) => setEc({ ...ec, name })} autoFocus /></Field>
      {ec.kind === 'expense' && <Field label="Monthly budget (Ar)"><Input value={ec.budget} onChangeText={(budget) => setEc({ ...ec, budget })} keyboardType="number-pad" placeholder="No budget" /></Field>}
      {swatches(ec.color, (color) => setEc({ ...ec, color }))}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Save" on onPress={async () => { if (!ec.name.trim()) return; await saveCategory(db, { ...ec, name: ec.name.trim(), budget: parseAmount(ec.budget) || null }); setEc(null); load(); }} />
        <Chip label="Cancel" onPress={() => setEc(null)} />
        {ec.id && <Chip label="Delete" onPress={async () => { await deleteCategory(db, ec.id!); setEc(null); load(); }} />}
      </View>
    </Glass>
  );

  const catList = (kind: Category['kind']) => (
    <Glass style={{ padding: 16, gap: 2 }}>
      <T v="semibold" style={{ marginBottom: 6 }}>{kind === 'expense' ? 'Spending categories' : 'Income categories'}</T>
      {cats.filter((c) => c.kind === kind).map((c) => (
        <Pressable key={c.id} onPress={() => setEc({ id: c.id, name: c.name, kind, color: c.color ?? finColors[0], budget: c.budget ? String(c.budget) : '' })}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.color ?? p.accent }} />
          <T style={{ flex: 1 }}>{c.name}</T>
          {c.budget ? <T v="label" soft>{ar(c.budget)} / month</T> : null}
        </Pressable>
      ))}
      <Pressable onPress={() => setEc({ name: '', kind, color: finColors[0], budget: '' })} style={{ minHeight: 40, justifyContent: 'center' }}><T v="semibold" color={p.accent}>+ Add category</T></Pressable>
    </Glass>
  );

  return (
    <Screen tabs={false}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Money</T></Pressable>
      <T v="hero">Accounts & budgets</T>
      <Glass style={{ padding: 16, gap: 2 }}>
        <T v="semibold" style={{ marginBottom: 6 }}>Accounts</T>
        {accts.map((a) => (
          <Pressable key={a.id} onPress={() => setEa({ id: a.id, name: a.name, kind: a.kind, color: a.color ?? finColors[0], opening: String(a.opening), archived: a.archived })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, opacity: a.archived ? 0.45 : 1 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: a.color ?? p.accent }} />
            <T style={{ flex: 1 }}>{a.name} <T v="label" soft>{a.kind}{a.archived ? ' · archived' : ''}</T></T>
            <T v="semibold">{ar(a.balance)}</T>
          </Pressable>
        ))}
        <Pressable onPress={() => setEa({ name: '', kind: 'bank', color: finColors[0], opening: '', archived: 0 })} style={{ minHeight: 40, justifyContent: 'center' }}><T v="semibold" color={p.accent}>+ Add account</T></Pressable>
      </Glass>
      {acctForm}
      {catForm}
      {catList('expense')}
      {catList('income')}
    </Screen>
  );
}
