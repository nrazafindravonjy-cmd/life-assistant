import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Image, Pressable, TextInput, View } from 'react-native';
import { bioAvailable, bioUnlock, checkPin } from '../../lib/security';
import { collections, createDeck, createList, createRecipe, List, listDecks, listLists, listRecipes, listRows, Recipe, Row } from '../../lib/life';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

type Deck = Awaited<ReturnType<typeof listDecks>>[number];

export default function CollectionScreen() {
  const { table } = useLocalSearchParams<{ table: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const c = collections[table];
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [lists, setLists] = useState<List[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [decks, setDecks] = useState<Deck[]>([]);
  const [newName, setNewName] = useState('');
  const [unlocked, setUnlocked] = useState(!c?.locked);
  const [pin, setPin] = useState('');

  const load = useCallback(async () => {
    if (table === 'lists') setLists(await listLists(db));
    else if (table === 'recipes') setRecipes(await listRecipes(db, q));
    else if (table === 'decks') setDecks(await listDecks(db));
    else if (c && unlocked) setRows(await listRows(db, c, q));
  }, [db, table, q, c, unlocked]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useFocusEffect(useCallback(() => {
    if (c?.locked && !unlocked) bioAvailable().then((ok) => ok && bioUnlock().then((r) => r && setUnlocked(true)));
  }, [c, unlocked]));

  const title = table === 'lists' ? 'Lists' : table === 'recipes' ? 'Recipes' : table === 'decks' ? 'Flashcards' : c?.name ?? '';
  const search = (
    <Glass style={{ paddingHorizontal: 14 }} radius={18}>
      <TextInput value={q} onChangeText={setQ} placeholder="Search" placeholderTextColor={p.inkSoft} accessibilityLabel="Search" style={{ height: 44, fontFamily: fonts.regular, color: p.ink }} />
    </Glass>
  );
  const addRow = (placeholder: string, onAdd: (name: string) => void) => (
    <Glass style={{ paddingHorizontal: 14 }} radius={18}>
      <TextInput value={newName} onChangeText={setNewName} onSubmitEditing={() => { if (newName.trim()) { onAdd(newName.trim()); setNewName(''); } }}
        placeholder={placeholder} placeholderTextColor={p.inkSoft} accessibilityLabel={placeholder} style={{ height: 48, fontFamily: fonts.medium, color: p.ink }} />
    </Glass>
  );

  let body = null;
  if (table === 'lists') body = (
    <>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="+ Shopping list" onPress={async () => router.push({ pathname: '/list/[id]', params: { id: await createList(db, 'Shopping', 'shopping') } })} />
        <Chip label="+ Packing list" onPress={async () => router.push({ pathname: '/list/[id]', params: { id: await createList(db, 'Trip packing', 'packing') } })} />
      </View>
      {addRow('+ New checklist, then Enter', async (n) => router.push({ pathname: '/list/[id]', params: { id: await createList(db, n, 'check') } }))}
      {lists.map((l) => (
        <Glass key={l.id} onPress={() => router.push({ pathname: '/list/[id]', params: { id: l.id } })} style={{ padding: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="h2">{l.name}</T><T v="label" soft>{l.open} left · {l.kind}</T>
        </Glass>
      ))}
    </>
  );
  else if (table === 'recipes') body = (
    <>
      {search}
      <Chip label="+ New recipe" on onPress={async () => router.push({ pathname: '/recipe/[id]', params: { id: await createRecipe(db) } })} />
      {recipes.map((r) => (
        <Glass key={r.id} onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: r.id } })} style={{ padding: 12, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          {r.photo ? <Image source={{ uri: r.photo }} style={{ width: 56, height: 56, borderRadius: 14 }} /> : <View style={{ width: 56, height: 56, borderRadius: 14, backgroundColor: p.line }} />}
          <View style={{ flex: 1 }}><T v="h2">{r.favorite ? '★ ' : ''}{r.name}</T><T v="label" soft>{[r.minutes && `${r.minutes} min`, r.servings && `${r.servings} servings`, r.tags].filter(Boolean).join(' · ')}</T></View>
        </Glass>
      ))}
    </>
  );
  else if (table === 'decks') body = (
    <>
      {addRow('+ New deck, then Enter', async (n) => router.push({ pathname: '/deck/[id]', params: { id: await createDeck(db, n) } }))}
      {decks.map((d) => (
        <Glass key={d.id} onPress={() => router.push({ pathname: '/deck/[id]', params: { id: d.id } })} style={{ padding: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="h2">{d.name}</T><T v="label" color={d.due ? p.accent : p.inkSoft}>{d.due} due · {d.total} cards</T>
        </Glass>
      ))}
    </>
  );
  else if (c && !unlocked) body = (
    <Glass style={{ padding: 16, gap: 10 }}>
      <T>Enter your app PIN to open the vault.</T>
      <TextInput value={pin} onChangeText={async (v) => { setPin(v); if (v.length >= 4 && (await checkPin(v))) setUnlocked(true); }} secureTextEntry keyboardType="number-pad" autoFocus
        accessibilityLabel="PIN" style={{ height: 48, fontFamily: fonts.bold, fontSize: 22, letterSpacing: 8, color: p.ink, borderBottomWidth: 1, borderColor: p.line }} />
    </Glass>
  );
  else if (c) {
    const opts = c.filterKey ? c.fields.find((f) => f.key === c.filterKey)?.options ?? [] : [];
    const shown = filter ? rows.filter((r) => String(r[c.filterKey!]).toLowerCase() === filter.toLowerCase()) : rows;
    body = (
      <>
        {search}
        {opts.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="All" on={!filter} onPress={() => setFilter('')} />
            {opts.map((o) => <Chip key={o} label={o} on={filter === o} onPress={() => setFilter(o)} />)}
          </View>
        )}
        <Chip label={`+ New ${c.single}`} on onPress={() => router.push({ pathname: '/rec/[table]/[id]', params: { table, id: 'new' } })} />
        {shown.map((r) => (
          <Glass key={r.id} onPress={() => router.push({ pathname: '/rec/[table]/[id]', params: { table, id: r.id } })} style={{ padding: 16, gap: 2 }}>
            <T v="h2">{c.title(r)}</T>{c.subtitle(r) ? <T v="label" soft>{c.subtitle(r)}</T> : null}
          </Glass>
        ))}
        {shown.length === 0 && <T soft>Nothing here yet.</T>}
      </>
    );
  }

  return (
    <Screen tabs={false}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Lists & Life</T></Pressable>
      <T v="hero">{title}</T>
      {body}
    </Screen>
  );
}
