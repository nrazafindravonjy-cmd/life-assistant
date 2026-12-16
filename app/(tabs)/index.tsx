import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { nowMs, today } from '../../lib/db';
import { modules } from '../../lib/modules';
import { fonts, tiles, useTheme } from '../../lib/theme';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

type Task = { id: string; title: string; done: number };
type Stats = { habitsDone: number; habitsTotal: number; spent: number; mood: number | null };
const moods = ['', 'Low', 'Meh', 'Okay', 'Good', 'Great'];

const greeting = (h: number) => (h < 5 ? 'Good night,' : h < 12 ? 'Good morning,' : h < 18 ? 'Good afternoon,' : 'Good evening,');
const shortAr = (n: number) => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}M Ar` : n >= 1000 ? `${Math.round(n / 1000)}k Ar` : `${n} Ar`);

function Ring({ pct }: { pct: number }) {
  const { p } = useTheme();
  const r = 24, c = 2 * Math.PI * r;
  return (
    <View style={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={56} height={56} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={28} cy={28} r={r} stroke={p.line} strokeWidth={5} fill="none" />
        <Circle cx={28} cy={28} r={r} stroke={p.accent} strokeWidth={5} fill="none" strokeDasharray={`${(c * pct) / 100} ${c}`} strokeLinecap="round" />
      </Svg>
      <T v="label" style={{ fontFamily: fonts.bold }}>{pct}%</T>
    </View>
  );
}

export default function Today() {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<Stats>({ habitsDone: 0, habitsTotal: 0, spent: 0, mood: null });
  const [draft, setDraft] = useState('');
  const day = today();
  const now = new Date();

  const load = useCallback(async () => {
    setTasks(await db.getAllAsync<Task>(
      `SELECT id, title, done FROM tasks WHERE deleted_at IS NULL AND (due_date IS NULL OR due_date <= ?)
       AND (done = 0 OR date(updated_at / 1000, 'unixepoch', 'localtime') = ?) ORDER BY done, priority DESC, created_at`, day, day));
    const h = await db.getFirstAsync<{ t: number; d: number }>(
      `SELECT (SELECT COUNT(*) FROM habits WHERE deleted_at IS NULL) t,
              (SELECT COUNT(*) FROM habit_logs WHERE day = ? AND deleted_at IS NULL) d`, day);
    const s = await db.getFirstAsync<{ s: number }>(
      `SELECT COALESCE(SUM(amount),0) s FROM transactions WHERE day = ? AND kind = 'expense' AND deleted_at IS NULL`, day);
    const m = await db.getFirstAsync<{ mood: number }>(`SELECT mood FROM journal WHERE day = ? AND deleted_at IS NULL`, day);
    setStats({ habitsTotal: h?.t ?? 0, habitsDone: h?.d ?? 0, spent: s?.s ?? 0, mood: m?.mood ?? null });
  }, [db, day]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function addTask() {
    const title = draft.trim();
    if (!title) return;
    const t = nowMs();
    await db.runAsync('INSERT INTO tasks (id, title, due_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', Crypto.randomUUID(), title, day, t, t);
    setDraft('');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    load();
  }

  async function toggle(task: Task) {
    Haptics.selectionAsync();
    await db.runAsync('UPDATE tasks SET done = ?, updated_at = ? WHERE id = ?', task.done ? 0 : 1, nowMs(), task.id);
    load();
  }

  const open = tasks.filter((t) => !t.done).length;
  const pct = tasks.length ? Math.round(((tasks.length - open) / tasks.length) * 100) : 0;
  const dateLabel = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T v="label" soft>{dateLabel}</T>
        <Pressable onPress={() => router.push('/settings')} accessibilityLabel="Settings"
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: p.glass, borderWidth: 1, borderColor: p.glassBorder }}>
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={p.ink} strokeWidth={1.6}>
            <Circle cx={12} cy={12} r={3} />
            <Path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
          </Svg>
        </Pressable>
      </View>

      <T v="hero">{greeting(now.getHours())}{'\n'}take it slow.</T>

      <Glass style={{ padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Ring pct={pct} />
        <View style={{ flex: 1 }}>
          <T v="semibold">Your day at a glance</T>
          <T v="label" soft>{open} tasks left · {stats.habitsDone} of {stats.habitsTotal} habits</T>
        </View>
      </Glass>

      <Glass style={{ paddingHorizontal: 18, paddingTop: 18, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
          <T v="h2">Today</T>
          <T v="label" soft>{open} open</T>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 4 }}>
          <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={addTask} returnKeyType="done"
            placeholder="Add something…" placeholderTextColor={p.inkSoft} accessibilityLabel="New task"
            style={{ flex: 1, height: 44, borderRadius: 14, paddingHorizontal: 14, backgroundColor: p.glass, fontFamily: fonts.regular, fontSize: 15, color: p.ink }} />
          <Pressable onPress={addTask} accessibilityLabel="Add task"
            style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: p.ink, alignItems: 'center', justifyContent: 'center' }}>
            <T color={p.bg} style={{ fontFamily: fonts.bold, fontSize: 22, lineHeight: 26 }}>+</T>
          </Pressable>
        </View>
        {tasks.length === 0 && <T soft style={{ paddingVertical: 12 }}>Nothing planned. Enjoy the calm.</T>}
        {tasks.map((t, i) => (
          <Pressable key={t.id} onPress={() => toggle(t)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: i < tasks.length - 1 ? 1 : 0, borderColor: p.line }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: t.done ? p.accent : p.inkSoft, backgroundColor: t.done ? p.accent : 'transparent' }} />
            <T style={{ flex: 1, textDecorationLine: t.done ? 'line-through' : 'none', opacity: t.done ? 0.5 : 1 }}>{t.title}</T>
          </Pressable>
        ))}
      </Glass>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[
          ['Habits', `${stats.habitsDone}/${stats.habitsTotal}`],
          ['Spent', shortAr(stats.spent)],
          ['Mood', stats.mood ? moods[stats.mood] : '–'],
        ].map(([label, value]) => (
          <Glass key={label} style={{ flex: 1, padding: 14 }}>
            <T v="label" soft>{label}</T>
            <T v="number" numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: 6 }}>{value}</T>
          </Glass>
        ))}
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 6 }}>
        <T v="h2">Jump back in</T>
        <Pressable onPress={() => router.push('/more')} hitSlop={12}><T v="label" soft>See all</T></Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
        {modules.map((m) => (
          <Pressable key={m.id} onPress={() => router.push({ pathname: '/module/[id]', params: { id: m.id } })} style={{ width: 136 }}>
            <Svg width={136} height={136}>
              <Defs><LinearGradient id={`t${m.id}`} x1="0" y1="0" x2="0.6" y2="1"><Stop offset="0" stopColor={tiles[m.id][0]} /><Stop offset="1" stopColor={tiles[m.id][1]} /></LinearGradient></Defs>
              <Rect width={136} height={136} rx={20} fill={`url(#t${m.id})`} />
            </Svg>
            <T v="semibold" style={{ marginTop: 8 }}>{m.name}</T>
          </Pressable>
        ))}
      </ScrollView>
    </Screen>
  );
}
