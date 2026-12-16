import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatAriary, today } from '../lib/db';
import { modules } from '../lib/modules';
import { fonts, gradients, useTheme } from '../lib/theme';
import { Stamp } from '../ui/Stamp';
import { T } from '../ui/Text';

type Task = { id: string; title: string; done: number };
type Stats = { habitsDone: number; habitsTotal: number; spent: number; mood: number | null };

function greeting(h: number) {
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function Today() {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const insets = useSafeAreaInsets();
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
    const t = Date.now();
    await db.runAsync('INSERT INTO tasks (id, title, due_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', Crypto.randomUUID(), title, day, t, t);
    setDraft('');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    load();
  }

  async function toggle(task: Task) {
    Haptics.selectionAsync();
    await db.runAsync('UPDATE tasks SET done = ?, updated_at = ? WHERE id = ?', task.done ? 0 : 1, Date.now(), task.id);
    load();
  }

  const open = tasks.filter((t) => !t.done).length;
  const dateLabel = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40, gap: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4 }}>
        <T v="mono" color={p.inkSoft}>THE LIFE ASSISTANT · {day}</T>
        <Pressable onPress={() => router.push('/settings')} hitSlop={12}><T v="mono">SETTINGS</T></Pressable>
      </View>

      <Stamp gradient={gradients.today} style={{ height: 200 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="mono" color="#fff">LA.SYS 000400</T>
          <T v="bold" color="#fff">今日</T>
        </View>
        <View style={{ flex: 1 }} />
        <T v="display" color="#fff">{greeting(now.getHours())}</T>
        <T v="body" color="#ffffffcc">{dateLabel}</T>
      </Stamp>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Stamp color={p.dark} style={{ flex: 1, height: 150 }}>
          <T v="title" color={p.onDark}>Tasks</T>
          <View style={{ flex: 1 }} />
          <T v="numeral" color={p.onDark}>{open}</T>
          <T v="mono" color={p.onDark}>OPEN TODAY</T>
        </Stamp>
        <Stamp color={p.paper} style={{ flex: 1, height: 150 }}>
          <T v="title">Habits</T>
          <View style={{ flex: 1 }} />
          <T v="numeral">{stats.habitsDone}<T v="title" color={p.inkSoft}>/{stats.habitsTotal}</T></T>
          <T v="mono">DONE TODAY</T>
        </Stamp>
      </View>

      <Stamp color={p.paper}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
          <T v="title">Today’s list</T>
          <T v="mono" color={p.inkSoft}>LA.SYS 000410</T>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
          <TextInput
            value={draft} onChangeText={setDraft} onSubmitEditing={addTask} returnKeyType="done"
            placeholder="Add a task for today…" placeholderTextColor={p.inkSoft}
            style={{ flex: 1, fontFamily: fonts.body, fontSize: 14, color: p.ink, borderBottomWidth: 1, borderColor: p.line, paddingVertical: 8 }}
          />
          <Pressable onPress={addTask} style={{ backgroundColor: p.dark, paddingHorizontal: 16, justifyContent: 'center' }}>
            <T v="mono" color={p.onDark}>ADD</T>
          </Pressable>
        </View>
        {tasks.length === 0 && <T v="body" color={p.inkSoft}>Nothing planned. Enjoy the calm.</T>}
        {tasks.map((t) => (
          <Pressable key={t.id} onPress={() => toggle(t)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
            <View style={{ width: 18, height: 18, borderWidth: 1.5, borderColor: p.ink, backgroundColor: t.done ? p.ink : 'transparent' }} />
            <T v="body" style={{ flex: 1, textDecorationLine: t.done ? 'line-through' : 'none', opacity: t.done ? 0.5 : 1 }}>{t.title}</T>
          </Pressable>
        ))}
      </Stamp>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Stamp color={p.paper} style={{ flex: 1, height: 140 }}>
          <T v="title">Spent</T>
          <View style={{ flex: 1 }} />
          <T v="title" style={{ fontSize: 22 }}>{formatAriary(stats.spent)}</T>
          <T v="mono">TODAY · MGA</T>
        </Stamp>
        <Stamp color={p.dark} style={{ flex: 1, height: 140 }}>
          <T v="title" color={p.onDark}>Mood</T>
          <View style={{ flex: 1 }} />
          <T v="numeral" color={p.onDark}>{stats.mood ?? '–'}</T>
          <T v="mono" color={p.onDark}>OUT OF 5</T>
        </Stamp>
      </View>

      <T v="mono" color={p.inkSoft} style={{ marginTop: 10, paddingHorizontal: 4 }}>MODULES</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
        {modules.map((m, i) => {
          const dark = i % 4 === 1 || i % 4 === 2;
          return (
            <Stamp key={m.id} color={dark ? p.dark : p.paper} style={{ width: '48.5%', height: 170 }} padding={14}
              onPress={() => router.push({ pathname: '/module/[id]', params: { id: m.id } })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View style={{ width: 26, height: 26 }}>
                  <Stamp gradient={gradients[m.id]} style={{ width: 26, height: 26 }} padding={0} />
                </View>
                <T v="bold" color={dark ? p.onDark : p.ink}>{m.kanji}</T>
              </View>
              <View style={{ flex: 1 }} />
              <T v="title" color={dark ? p.onDark : p.ink} style={{ fontSize: 17 }}>{m.name}</T>
              <T v="mono" color={dark ? p.onDark : p.inkSoft} style={{ marginTop: 6 }}>LA.SYS {m.code}</T>
            </Stamp>
          );
        })}
      </View>
    </ScrollView>
  );
}
