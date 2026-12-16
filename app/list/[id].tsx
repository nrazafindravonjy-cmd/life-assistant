import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, Share, TextInput, View } from 'react-native';
import { ar, parseAmount } from '../../lib/finance';
import { addItem, clearDone, deleteItem, deleteList, getList, guessSection, List, ListItem, listItems, renameList, sections, splitQty, uncheckAll, updateItem } from '../../lib/life';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

export default function ListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [list, setList] = useState<List | null>(null);
  const [name, setName] = useState('');
  const [items, setItems] = useState<ListItem[]>([]);
  const [text, setText] = useState('');
  const [edit, setEdit] = useState<ListItem | null>(null);

  const load = useCallback(async () => {
    const l = await getList(db, id);
    if (!l) return router.back();
    setList(l); setName(l.name); setItems(await listItems(db, id));
  }, [db, id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  if (!list) return <Screen tabs={false}><View /></Screen>;

  const shop = list.kind === 'shopping';
  const add = async () => {
    for (const line of text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean)) {
      const { qty, text: t } = splitQty(line);
      await addItem(db, id, t, qty, shop ? guessSection(t) : null);
    }
    setText(''); load();
  };
  const open = items.filter((i) => !i.done), done = items.filter((i) => i.done);
  const groups = shop ? sections.map((s) => [s, open.filter((i) => (i.section ?? 'Other') === s)] as const).filter(([, l]) => l.length) : [['', open] as const];
  const total = items.reduce((a, i) => a + (i.price ?? 0), 0);

  const row = (i: ListItem) => (
    <View key={i.id}>
      <Pressable onPress={async () => { Haptics.selectionAsync(); await updateItem(db, i.id, { done: i.done ? 0 : 1 }); load(); }} onLongPress={() => setEdit(edit?.id === i.id ? null : i)}
        accessibilityRole="checkbox" accessibilityState={{ checked: !!i.done }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
        <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.6, borderColor: i.done ? p.accent : p.inkSoft, backgroundColor: i.done ? p.accent : 'transparent' }} />
        <T style={{ flex: 1, textDecorationLine: i.done ? 'line-through' : 'none', opacity: i.done ? 0.5 : 1 }}>{i.text}</T>
        {i.qty ? <T v="label" soft>{i.qty}</T> : null}
        {i.price ? <T v="label">{ar(i.price)}</T> : null}
      </Pressable>
      {edit?.id === i.id && (
        <View style={{ gap: 8, paddingBottom: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput defaultValue={i.qty ?? ''} onEndEditing={async (e) => { await updateItem(db, i.id, { qty: e.nativeEvent.text || null }); load(); }} placeholder="Qty" placeholderTextColor={p.inkSoft}
              style={{ flex: 1, height: 40, fontFamily: fonts.regular, color: p.ink, borderBottomWidth: 1, borderColor: p.line }} />
            <TextInput defaultValue={i.price ? String(i.price) : ''} onEndEditing={async (e) => { await updateItem(db, i.id, { price: parseAmount(e.nativeEvent.text) || null }); load(); }} placeholder="Price Ar" keyboardType="number-pad" placeholderTextColor={p.inkSoft}
              style={{ flex: 1, height: 40, fontFamily: fonts.regular, color: p.ink, borderBottomWidth: 1, borderColor: p.line }} />
          </View>
          {shop && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{sections.map((s) => <Chip key={s} label={s} on={i.section === s} onPress={async () => { await updateItem(db, i.id, { section: s }); load(); }} />)}</View>}
          <Chip label="Delete item" onPress={async () => { await deleteItem(db, i.id); setEdit(null); load(); }} />
        </View>
      )}
    </View>
  );

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Lists</T></Pressable>
        <Pressable onPress={() => Alert.alert('Delete list?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteList(db, id); router.back(); } }])} hitSlop={12}><T v="semibold" color="#B4432E">Delete</T></Pressable>
      </View>
      <TextInput value={name} onChangeText={setName} onEndEditing={() => name.trim() && renameList(db, id, name.trim())} accessibilityLabel="List name"
        style={{ fontFamily: fonts.black, fontSize: 30, color: p.ink, padding: 0 }} />
      <T v="label" soft>{open.length} left{total ? ` · ${ar(total)} estimated` : ''} · long press an item to edit</T>
      <Glass style={{ paddingHorizontal: 14 }} radius={18}>
        <TextInput value={text} onChangeText={setText} onSubmitEditing={add} blurOnSubmit={false} placeholder={shop ? 'Add: "2 kg rice, eggs x12, bread"' : 'Add item'}
          placeholderTextColor={p.inkSoft} accessibilityLabel="New item" style={{ height: 48, fontFamily: fonts.medium, color: p.ink }} />
      </Glass>
      {groups.map(([s, l]) => (
        <Glass key={s || 'all'} style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
          {s ? <T v="label" soft style={{ marginTop: 6 }}>{s.toUpperCase()}</T> : null}
          {l.map(row)}
          {!s && l.length === 0 && <T soft style={{ paddingVertical: 10 }}>All done.</T>}
        </Glass>
      ))}
      {done.length > 0 && (
        <Glass style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
          <T v="label" soft style={{ marginTop: 6 }}>DONE · {done.length}</T>
          {done.map(row)}
        </Glass>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label="Clear done" onPress={async () => { await clearDone(db, id); load(); }} />
        <Chip label="Uncheck all" onPress={async () => { await uncheckAll(db, id); load(); }} />
        <Chip label="Share" onPress={() => Share.share({ message: `${list.name}\n${open.map((i) => `• ${i.qty ? `${i.qty} ` : ''}${i.text}`).join('\n')}` })} />
      </View>
    </Screen>
  );
}
