import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { dayLabel } from '../../lib/dates';
import { bandOf, deleteResult, getTest, Result, results, saveResult } from '../../lib/self';
import { useTheme } from '../../lib/theme';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

/** What a high or low Big Five score tends to mean, in plain words. */
const traitText: Record<string, [string, string]> = {
  Extraversion: ['Reserved, gains energy from quiet and small groups.', 'Outgoing, gains energy from people and activity.'],
  Agreeableness: ['Direct and sceptical, comfortable with conflict.', 'Warm, trusting and cooperative.'],
  Conscientiousness: ['Flexible and spontaneous, less bound by plans.', 'Organised, dependable and goal-driven.'],
  Neuroticism: ['Emotionally steady, calm under pressure.', 'Feels stress and negative emotions strongly.'],
  Intellect: ['Practical, prefers the concrete and familiar.', 'Curious, imaginative, enjoys ideas.'],
};

export default function TestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const t = getTest(id)!;
  const [step, setStep] = useState(-1);
  const [ans, setAns] = useState<number[]>([]);
  const [hist, setHist] = useState<Result[]>([]);
  const [done, setDone] = useState<Record<string, number> | null>(null);
  const load = useCallback(async () => setHist(await results(db, id)), [db, id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function answer(i: number) {
    Haptics.selectionAsync();
    const a = [...ans]; a[step] = i; setAns(a);
    if (step < t.items.length - 1) return setStep(step + 1);
    const s = t.score(a);
    await saveResult(db, t.id, s, a);
    setDone(s); setStep(-2); load();
  }

  const crisis = done && t.crisisItem !== undefined && ans[t.crisisItem] > 0;
  const scoreView = (s: Record<string, number>, prev?: Record<string, number>) => (
    <Glass style={{ padding: 16, gap: 14 }}>
      {Object.entries(s).map(([k, v]) => {
        const [lo, hi] = t.range, pct = (v - lo) / (hi - lo), band = k === t.main ? bandOf(t, v) : null;
        const d = prev?.[k] !== undefined ? v - prev[k] : null;
        return (
          <View key={k} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T v="semibold">{k}</T>
              <T v="semibold" color={p.accent}>{+v.toFixed(1)} <T v="label" soft>/ {hi}{d ? ` · ${d > 0 ? '+' : ''}${+d.toFixed(1)}` : ''}</T></T>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: p.line }}><View style={{ width: `${Math.max(0, Math.min(1, pct)) * 100}%`, height: 8, borderRadius: 4, backgroundColor: p.accent }} /></View>
            {band && <T v="label" soft>{band}</T>}
            {traitText[k] && <T v="label" soft>{pct >= 0.5 ? traitText[k][1] : traitText[k][0]}</T>}
          </View>
        );
      })}
    </Glass>
  );

  if (step >= 0) {
    const it = t.items[step];
    return (
      <Screen tabs={false}>
        <Pressable onPress={() => (step ? setStep(step - 1) : setStep(-1))} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← {step ? 'Previous' : 'Cancel'}</T></Pressable>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: p.line }}><View style={{ width: `${(step / t.items.length) * 100}%`, height: 6, borderRadius: 3, backgroundColor: p.accent }} /></View>
        <T v="label" soft>{step + 1} of {t.items.length} · {t.intro}</T>
        <T v="title">{it.text}</T>
        <View style={{ gap: 10 }}>
          {t.options.map((o, i) => (
            <Glass key={o} onPress={() => answer(i)} style={{ padding: 16, borderColor: ans[step] === i ? p.accent : undefined, borderWidth: ans[step] === i ? 2 : undefined }}>
              <T v="medium">{o}</T>
            </Glass>
          ))}
        </View>
      </Screen>
    );
  }

  return (
    <Screen tabs={false}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Self</T></Pressable>
      <T v="hero">{t.name}</T>
      {done ? (
        <>
          <T v="h2">Your result</T>
          {scoreView(done, hist[1]?.scores)}
          {crisis && (
            <Glass style={{ padding: 16, gap: 6, borderColor: '#B4432E', borderWidth: 2 }}>
              <T v="semibold" color="#B4432E">You mentioned thoughts of being better off dead or of hurting yourself.</T>
              <T>Please talk to someone today: a doctor, a person you trust, or local emergency services. You do not have to handle this alone.</T>
            </Glass>
          )}
          {t.screening && <T v="label" soft>This is a screening tool, not a diagnosis. If your score is moderate or higher, or you are worried, talk to a doctor.</T>}
        </>
      ) : (
        <>
          <Glass style={{ padding: 16, gap: 8 }}>
            <T>{t.about}</T>
            <T v="label" soft>{t.items.length} questions · about {t.minutes} min</T>
            <T v="label" soft>Source: {t.source}</T>
          </Glass>
          <Glass onPress={() => { setAns([]); setStep(0); }} style={{ padding: 16, alignItems: 'center', backgroundColor: p.accent, borderColor: p.accent }}>
            <T v="semibold" color={p.onAccent}>{hist.length ? 'Take it again' : 'Start'}</T>
          </Glass>
          {hist[0] && <><T v="h2">Last result · {dayLabel(hist[0].day)}</T>{scoreView(hist[0].scores, hist[1]?.scores)}</>}
        </>
      )}
      {hist.length > 1 && (
        <Glass style={{ padding: 16, gap: 8 }}>
          <T v="semibold">History</T>
          <View style={{ height: 80, flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
            {[...hist].reverse().slice(-20).map((h) => <View key={h.id} style={{ flex: 1, height: `${Math.max(4, ((h.scores[t.main] - t.range[0]) / (t.range[1] - t.range[0])) * 100)}%`, borderRadius: 4, backgroundColor: p.accent }} />)}
          </View>
          {hist.map((h) => (
            <Pressable key={h.id} onLongPress={() => Alert.alert('Delete this result?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteResult(db, h.id); load(); } }])}
              style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 32, alignItems: 'center' }}>
              <T soft>{dayLabel(h.day)}</T><T v="semibold">{t.main} {+h.scores[t.main].toFixed(1)}</T>
            </Pressable>
          ))}
        </Glass>
      )}
    </Screen>
  );
}
