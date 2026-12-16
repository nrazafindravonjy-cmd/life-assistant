import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { dayLabel } from '../../lib/dates';
import { deleteReview, getReview, Review, reviewKinds, saveReview } from '../../lib/self';
import { useTheme } from '../../lib/theme';
import { Input } from '../../ui/Field';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

export default function ReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [r, setR] = useState<Review | null>(null);
  const [a, setA] = useState<Record<string, string>>({});
  const [rating, setRating] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    getReview(db, id).then((x) => { if (!x) return router.back(); setR(x); setA(JSON.parse(x.answers)); setRating(x.rating); });
  }, [db, id]);
  const persist = (na: Record<string, string>, nr: number | null) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => saveReview(db, id, na, nr), 400);
  };
  if (!r) return <Screen tabs={false}><View /></Screen>;
  const k = reviewKinds[r.kind];

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Self</T></Pressable>
        <Pressable onPress={() => Alert.alert('Delete review?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteReview(db, id); router.back(); } }])} hitSlop={12}><T v="semibold" color="#B4432E">Delete</T></Pressable>
      </View>
      <T v="hero">{k.name}</T>
      <T v="label" soft>{r.kind === 'week' ? `Week of ${dayLabel(r.period)}` : r.period} · saves as you type</T>
      {k.questions.map((q) => (
        <Glass key={q} style={{ padding: 16, gap: 6 }}>
          <T v="semibold">{q}</T>
          <Input value={a[q] ?? ''} onChangeText={(v) => { const n = { ...a, [q]: v }; setA(n); persist(n, rating); }} multiline placeholder="…" style={{ borderBottomWidth: 0, minHeight: 60, textAlignVertical: 'top' }} />
        </Glass>
      ))}
      <Glass style={{ padding: 16, gap: 8 }}>
        <T v="semibold">Overall, this {r.kind} was…{rating ? ` ${rating}/10` : ''}</T>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <Pressable key={n} onPress={() => { setRating(n); persist(a, n); }} accessibilityLabel={`${n} out of 10`}
              style={{ flex: 1, height: 32, borderRadius: 8, backgroundColor: rating && n <= rating ? p.accent : p.line }} />
          ))}
        </View>
      </Glass>
    </Screen>
  );
}
