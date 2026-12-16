import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { collections, List, listDecks, listLists, listRows, nextBirthday, Row } from '../lib/life';
import { addDays } from '../lib/dates';
import { today } from '../lib/db';
import { useTheme } from '../lib/theme';
import { Glass } from '../ui/Glass';
import { Screen } from '../ui/Screen';
import { T } from '../ui/Text';

export default function Life() {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [lists, setLists] = useState<List[]>([]);
  const [due, setDue] = useState(0);
  const [soon, setSoon] = useState<string[]>([]);

  useFocusEffect(useCallback(() => {
    (async () => {
      const [l, d, people, docs] = await Promise.all([listLists(db), listDecks(db), listRows(db, collections.people), listRows(db, collections.docs)]);
      setLists(l); setDue(d.reduce((a, x) => a + x.due, 0));
      const b = people.filter((x: Row) => x.birthday && nextBirthday(String(x.birthday)) <= 14).map((x) => `${x.name}'s birthday in ${nextBirthday(String(x.birthday))} d`);
      const e = docs.filter((x) => x.expires && String(x.expires) <= addDays(today(), 30)).map((x) => `${x.name} ${String(x.expires) < today() ? 'has expired' : `expires ${x.expires}`}`);
      setSoon([...b, ...e]);
    })();
  }, [db]));

  const tiles: [string, string, string, () => void][] = [
    ['Lists', `${lists.length} lists · shopping, packing, to-buy`, '☰', () => router.push('/col/lists')],
    ['Recipes', 'Ingredients, steps, scale and shop', '◐', () => router.push('/col/recipes')],
    ['Flashcards', due ? `${due} cards due today` : 'Spaced repetition', '▤', () => router.push('/col/decks')],
    ['Focus timer', 'Pomodoro sessions and stats', '◷', () => router.push('/focus')],
    ...(['people', 'media', 'docs', 'assets', 'vault'] as const).map((k) => [collections[k].name, collections[k].blurb, k === 'vault' ? '⚿' : '◇', () => router.push({ pathname: '/col/[table]', params: { table: k } })] as [string, string, string, () => void]),
  ];

  return (
    <Screen tabs={false}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Back</T></Pressable>
      <T v="hero">Lists & Life</T>
      {soon.length > 0 && <Glass style={{ padding: 16, gap: 4 }}>{soon.map((s) => <T key={s} v="medium" color={p.accent}>{s}</T>)}</Glass>}
      <View style={{ gap: 10 }}>
        {tiles.map(([name, blurb, icon, go]) => (
          <Glass key={name} onPress={go} style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center' }}><T v="h2" color={p.onAccent}>{icon}</T></View>
            <View style={{ flex: 1 }}><T v="h2">{name}</T><T v="label" soft>{blurb}</T></View>
          </Glass>
        ))}
      </View>
    </Screen>
  );
}
