import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { addDays, dayLabel, parseDay } from '../lib/dates';
import { today } from '../lib/db';
import { createGoal, goalProgress, Habit, isScheduled, listGoals, listHabits, logsBetween, scheduleLabel, setCount, stats } from '../lib/habits';
import { fonts, useTheme } from '../lib/theme';
import { Chip } from '../ui/Chip';
import { Glass } from '../ui/Glass';
import { Screen } from '../ui/Screen';
import { T } from '../ui/Text';

type GoalRow = Awaited<ReturnType<typeof listGoals>>[number];

export default function Habits() {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [tab, setTab] = useState<'habits' | 'goals'>('habits');
  const [habits, setHabits] = useState<Habit[]>([]);
  const [logs, setLogs] = useState<Map<string, number>>(new Map());
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [day, setDay] = useState(today());
  const [newGoal, setNewGoal] = useState('');

  const load = useCallback(async () => {
    const [h, l, g] = await Promise.all([listHabits(db), logsBetween(db, addDays(today(), -400), today()), listGoals(db)]);
    setHabits(h); setLogs(l); setGoals(g);
  }, [db]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const count = (h: Habit, d = day) => logs.get(`${h.id}|${d}`) ?? 0;
  async function tap(h: Habit, delta = 1) {
    const c = count(h);
    const next = h.target === 1 ? (c ? 0 : 1) : Math.max(0, c + delta);
    Haptics.impactAsync(next >= h.target && c < h.target ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
    await setCount(db, h.id, day, next);
    load();
  }
  const addGoal = async () => {
    if (!newGoal.trim()) return;
    const id = await createGoal(db, newGoal.trim());
    setNewGoal('');
    router.push({ pathname: '/goal/[id]', params: { id } });
  };

  const due = habits.filter((h) => isScheduled(h, day));
  const rest = habits.filter((h) => !isScheduled(h, day));
  const doneN = due.filter((h) => count(h) >= h.target).length;
  const week = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6));

  const habitRow = (h: Habit) => {
    const c = count(h), ok = c >= h.target, s = stats(h, logs), col = h.color ?? p.accent;
    return (
      <Glass key={h.id} onPress={() => router.push({ pathname: '/habit/[id]', params: { id: h.id } })} style={{ padding: 14, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable onPress={() => tap(h)} onLongPress={() => h.target > 1 && tap(h, -1)} accessibilityRole="checkbox" accessibilityState={{ checked: ok }}
            accessibilityLabel={`${h.name}, ${c} of ${h.target}`} hitSlop={6}
            style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: col, backgroundColor: ok ? col : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            <T v="semibold" color={ok ? '#fff' : col}>{ok ? '✓' : h.target > 1 ? `${c}/${h.target}` : ''}</T>
          </Pressable>
          <View style={{ flex: 1 }}>
            <T v="semibold">{h.name}</T>
            <T v="label" soft>{s.current ? `🔥 ${s.current} day streak` : 'Start a streak'} · {s.rate30}% this month</T>
          </View>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 }}>
          {week.map((d) => {
            const v = count(h, d), sched = isScheduled(h, d);
            return (
              <View key={d} style={{ alignItems: 'center', gap: 4 }}>
                <T v="label" soft style={{ fontSize: 10 }}>{parseDay(d).toLocaleDateString('en-GB', { weekday: 'narrow' })}</T>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: v >= h.target ? col : v ? `${col}66` : 'transparent', borderWidth: sched ? 1.5 : 0, borderColor: col, opacity: sched ? 1 : 0.3 }} />
              </View>
            );
          })}
        </View>
      </Glass>
    );
  };

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Back</T></Pressable>
        {tab === 'habits' && <Pressable onPress={() => router.push({ pathname: '/habit/[id]', params: { id: 'new' } })} style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: p.ink, justifyContent: 'center' }}><T v="semibold" color={p.bg}>+ Habit</T></Pressable>}
      </View>
      <T v="hero">Habits & Goals</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Habits" on={tab === 'habits'} onPress={() => setTab('habits')} />
        <Chip label="Goals" on={tab === 'goals'} onPress={() => setTab('goals')} />
      </View>

      {tab === 'habits' ? (
        <>
          <Glass style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable onPress={() => setDay(addDays(day, -1))} accessibilityLabel="Previous day" style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: p.glass }}><T v="semibold">‹</T></Pressable>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <T v="semibold">{dayLabel(day)}</T>
              <T v="label" soft>{doneN} of {due.length} done</T>
            </View>
            <Pressable onPress={() => day < today() && setDay(addDays(day, 1))} accessibilityLabel="Next day" style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: p.glass, opacity: day < today() ? 1 : 0.3 }}><T v="semibold">›</T></Pressable>
          </Glass>
          {habits.length === 0 && <Glass style={{ padding: 20 }}><T v="semibold">No habits yet.</T><T v="label" soft>Small daily actions: drink water, read, walk, meditate…</T></Glass>}
          {due.map(habitRow)}
          {rest.length > 0 && <T v="label" soft>Not scheduled {day === today() ? 'today' : 'this day'}</T>}
          {rest.map((h) => (
            <Glass key={h.id} onPress={() => router.push({ pathname: '/habit/[id]', params: { id: h.id } })} style={{ padding: 14, opacity: 0.7 }}>
              <T v="medium">{h.name}</T><T v="label" soft>{scheduleLabel(h.schedule)}</T>
            </Glass>
          ))}
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput value={newGoal} onChangeText={setNewGoal} onSubmitEditing={addGoal} placeholder="A new goal…" placeholderTextColor={p.inkSoft} accessibilityLabel="New goal"
              style={{ flex: 1, height: 46, borderRadius: 16, paddingHorizontal: 14, backgroundColor: p.glass, borderWidth: 1, borderColor: p.glassBorder, fontFamily: fonts.regular, fontSize: 15, color: p.ink }} />
            <Pressable onPress={addGoal} accessibilityLabel="Add goal" style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: p.ink, alignItems: 'center', justifyContent: 'center' }}><T v="semibold" color={p.bg}>+</T></Pressable>
          </View>
          {goals.length === 0 && <Glass style={{ padding: 20 }}><T v="semibold">No goals yet.</T><T v="label" soft>Set a direction, then break it into milestones.</T></Glass>}
          {goals.map((g) => {
            const pct = goalProgress(g);
            return (
              <Glass key={g.id} onPress={() => router.push({ pathname: '/goal/[id]', params: { id: g.id } })} style={{ padding: 16, gap: 10, opacity: g.status === 'active' ? 1 : 0.6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                  <T v="semibold" style={{ flex: 1 }}>{g.title}</T>
                  <T v="semibold" color={g.color ?? p.accent}>{pct}%</T>
                </View>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: p.line, overflow: 'hidden' }}>
                  <View style={{ width: `${pct}%`, height: 8, backgroundColor: g.color ?? p.accent }} />
                </View>
                <T v="label" soft>{[g.area, g.deadline ? `by ${dayLabel(g.deadline)}` : '', `${g.ms_done}/${g.ms_total} milestones`, g.status !== 'active' ? g.status : ''].filter(Boolean).join(' · ')}</T>
              </Glass>
            );
          })}
        </>
      )}
    </Screen>
  );
}
