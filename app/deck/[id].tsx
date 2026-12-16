import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { dayLabel } from '../../lib/dates';
import { today } from '../../lib/db';
import { addCard, Card, deckCards, deleteCard, deleteDeck, gradeCard, sm2 } from '../../lib/life';
import { useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Input } from '../../ui/Field';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

export default function DeckScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [name, setName] = useState('');
  const [cards, setCards] = useState<Card[]>([]);
  const [queue, setQueue] = useState<Card[] | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [bulk, setBulk] = useState('');
  const [reviewed, setReviewed] = useState(0);

  const load = useCallback(async () => {
    const d = await db.getFirstAsync<{ name: string }>('SELECT name FROM decks WHERE id = ? AND deleted_at IS NULL', id);
    if (!d) return router.back();
    setName(d.name); setCards(await deckCards(db, id));
  }, [db, id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const due = cards.filter((c) => c.due <= today());
  async function grade(g: number) {
    if (!queue) return;
    const c = queue[0];
    Haptics.selectionAsync();
    await gradeCard(db, c, g);
    setReviewed(reviewed + 1); setFlipped(false);
    // A failed card comes back at the end of this session.
    setQueue(g < 3 ? [...queue.slice(1), { ...c, ...sm2(c, g) }] : queue.slice(1));
  }

  if (queue) {
    const c = queue[0];
    return (
      <Screen tabs={false}>
        <Pressable onPress={() => { setQueue(null); load(); }} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Stop</T></Pressable>
        {!c ? (
          <Glass style={{ padding: 24, gap: 8, alignItems: 'center' }}><T v="title">Session done</T><T soft>{reviewed} reviews. Come back tomorrow for the next ones.</T></Glass>
        ) : (
          <>
            <T v="label" soft>{queue.length} left</T>
            <Glass onPress={() => setFlipped(true)} style={{ padding: 24, minHeight: 280, justifyContent: 'center', gap: 16 }}>
              <T v="title" style={{ textAlign: 'center' }}>{c.front}</T>
              {flipped ? <><View style={{ height: 1, backgroundColor: p.line }} /><T v="h2" style={{ textAlign: 'center' }}>{c.back}</T></> : <T v="label" soft style={{ textAlign: 'center' }}>Tap to show the answer</T>}
            </Glass>
            {flipped && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {([[0, 'Again', '#B4432E'], [3, 'Hard', '#B7791F'], [4, 'Good', p.accent], [5, 'Easy', '#4F7A63']] as const).map(([g, l, col]) => (
                  <Glass key={l} onPress={() => grade(g)} style={{ flex: 1, padding: 14, alignItems: 'center', borderColor: col, borderWidth: 2 }}><T v="semibold" color={col}>{l}</T></Glass>
                ))}
              </View>
            )}
          </>
        )}
      </Screen>
    );
  }

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Flashcards</T></Pressable>
        <Pressable onPress={() => Alert.alert('Delete deck?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteDeck(db, id); router.back(); } }])} hitSlop={12}><T v="semibold" color="#B4432E">Delete</T></Pressable>
      </View>
      <T v="hero">{name}</T>
      <Glass onPress={() => { if (due.length) { setReviewed(0); setFlipped(false); setQueue(due); } }} style={{ padding: 18, backgroundColor: due.length ? p.accent : p.glass, borderColor: due.length ? p.accent : p.glassBorder }}>
        <T v="h2" color={due.length ? p.onAccent : p.ink}>{due.length ? `Study ${due.length} card${due.length > 1 ? 's' : ''}` : 'Nothing due today'}</T>
        <T v="label" color={due.length ? p.onAccent : p.inkSoft}>{cards.length} cards · spaced repetition (SM-2)</T>
      </Glass>
      <Glass style={{ padding: 16, gap: 10 }}>
        <T v="semibold">Add a card</T>
        <Input value={front} onChangeText={setFront} placeholder="Front (question)" />
        <Input value={back} onChangeText={setBack} placeholder="Back (answer)" />
        <Chip label="Add" on onPress={async () => { if (!front.trim() || !back.trim()) return; await addCard(db, id, front.trim(), back.trim()); setFront(''); setBack(''); load(); }} />
        <T v="label" soft>Or paste many, one per line as “front ; back”:</T>
        <Input value={bulk} onChangeText={setBulk} multiline placeholder={'Bonjour ; Hello\nMisaotra ; Thank you'} style={{ minHeight: 60, textAlignVertical: 'top' }} />
        <Chip label="Import lines" onPress={async () => {
          const pairs = bulk.split('\n').map((l) => l.split(/\s*[;\t]\s*/)).filter((x) => x.length >= 2 && x[0] && x[1]);
          for (const [f, b] of pairs) await addCard(db, id, f.trim(), b.trim());
          setBulk(''); load(); Alert.alert('Imported', `${pairs.length} cards added.`);
        }} />
      </Glass>
      <Glass style={{ padding: 16, gap: 2 }}>
        {cards.map((c) => (
          <Pressable key={c.id} onLongPress={async () => { await deleteCard(db, c.id); load(); }} style={{ minHeight: 44, justifyContent: 'center' }}>
            <T v="medium">{c.front}</T><T v="label" soft>{c.back} · next {dayLabel(c.due)}</T>
          </Pressable>
        ))}
        {cards.length > 0 && <T v="label" soft>Long press a card to delete it.</T>}
      </Glass>
    </Screen>
  );
}
