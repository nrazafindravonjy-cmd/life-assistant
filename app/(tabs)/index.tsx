import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { today } from '../../lib/db';
import { addDays } from '../../lib/dates';
import { dayStart, fmtTime, Occurrence, occurrences } from '../../lib/events';
import { listTasks, Task, toggleDone } from '../../lib/tasks';
import { todayProgress } from '../../lib/habits';
import { shortAr } from '../../lib/finance';
import { maybeAutoBackup } from '../../lib/backup';
import { syncAll } from '../../lib/sync';
import { QuickAdd } from '../../ui/QuickAdd';
import { TaskRow } from '../../ui/TaskRow';
import { byRecent, openModule } from '../../lib/modules';
import { fonts, tiles, useTheme } from '../../lib/theme';
import { ModuleGlyph } from '../../ui/ModuleGlyph';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

type Stats = { habitsDone: number; habitsTotal: number; spent: number; mood: number | null };
let backgroundDone = false;

const greeting = (h: number) => (h < 5 ? 'Good night.' : h < 12 ? 'Good morning.' : h < 18 ? 'Good afternoon.' : 'Good evening.');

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
  const [doneToday, setDoneToday] = useState(0);
  const [events, setEvents] = useState<Occurrence[]>([]);
  const day = today();
  const now = new Date();

  const load = useCallback(async () => {
    setTasks(await listTasks(db, 'today'));
    setEvents(await occurrences(db, dayStart(day), dayStart(addDays(day, 1))));
    const dn = await db.getFirstAsync<{ n: number }>(
      `SELECT COUNT(*) n FROM tasks WHERE deleted_at IS NULL AND parent_id IS NULL AND done = 1 AND date(completed_at / 1000, 'unixepoch', 'localtime') = ?`, day);
    setDoneToday(dn?.n ?? 0);
    const hp = await todayProgress(db);
    const s = await db.getFirstAsync<{ s: number }>(
      `SELECT COALESCE(SUM(amount),0) s FROM transactions WHERE day = ? AND kind = 'expense' AND deleted_at IS NULL`, day);
    const m = await db.getFirstAsync<{ mood: number }>(`SELECT mood FROM journal WHERE day = ? AND deleted_at IS NULL`, day);
    setStats({ habitsTotal: hp.total, habitsDone: hp.done, spent: s?.s ?? 0, mood: m?.mood ?? null });
  }, [db, day]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => {
    if (backgroundDone) return;
    // Once per app launch: weekly backup and a quiet sync with paired phones.
    backgroundDone = true;
    maybeAutoBackup(db).catch(() => {});
    syncAll(db).then((r) => { if (r.some((x) => x.ok)) load(); }).catch(() => {});
  }, [db, load]);

  const toggle = async (t: Task) => {
    await toggleDone(db, t);
    if (!t.done && tasks.length === 1) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    load();
  };

  const open = tasks.length;
  const pct = open + doneToday ? Math.round((doneToday / (open + doneToday)) * 100) : 0;
  const dateLabel = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Screen fill>
      <View style={{ gap: 8 }}>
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

      <T v="hero">{greeting(now.getHours())}</T>
      </View>

      <Glass style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Ring pct={pct} />
        {[
          ['Tasks left', String(open), '/tasks'],
          ['Habits', `${stats.habitsDone}/${stats.habitsTotal}`, '/habits'],
          ['Spent', shortAr(stats.spent), '/money'],
        ].map(([label, value, href]) => (
          <Pressable key={label} onPress={() => router.push(href as never)} style={{ flex: 1 }} accessibilityLabel={`${label} ${value}`}>
            <T v="h2" numberOfLines={1} adjustsFontSizeToFit>{value}</T>
            <T v="label" soft>{label}</T>
          </Pressable>
        ))}
      </Glass>

      {events.length > 0 && (
        <Glass onPress={() => router.push('/calendar')} style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 4 }}>
          {events.slice(0, 3).map((e) => (
            <View key={`${e.id}${e.start}`} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 4 }}>
              <View style={{ width: 3, height: 22, borderRadius: 2, backgroundColor: e.color ?? p.accent }} />
              <T v="label" soft style={{ width: 48 }}>{e.all_day ? 'All day' : fmtTime(e.start)}</T>
              <T v="medium" style={{ flex: 1 }} numberOfLines={1}>{e.title}</T>
            </View>
          ))}
          {events.length > 3 && <T v="label" soft>+ {events.length - 3} more</T>}
        </Glass>
      )}

      <Glass style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 }}>
        <QuickAdd defaults={{ due_date: day }} onAdded={load} placeholder="Add to today…" />
        {open === 0 && (
          <View style={{ paddingVertical: 18, alignItems: 'center', gap: 4 }}>
            <T v="h2">{doneToday ? 'Day complete' : 'A clear day'}</T>
            <T v="label" soft>{doneToday ? `${doneToday} done. Well played.` : 'Nothing planned. Enjoy the calm.'}</T>
          </View>
        )}
        {tasks.slice(0, 5).map((t, i, a) => <TaskRow key={t.id} task={t} onToggle={toggle} last={i === a.length - 1 && open <= 5} />)}
        {open > 5 && (
          <Pressable onPress={() => router.push('/tasks')} style={{ minHeight: 44, justifyContent: 'center' }}>
            <T v="label" color={p.accent}>Show {open - 5} more</T>
          </Pressable>
        )}
      </Glass>

      <View style={{ gap: 12 }}>
      <T v="h2">Jump back in</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
        {byRecent().slice(0, 6).map((m) => (
          <Pressable key={m.id} onPress={() => openModule(m.id, router.push)} style={{ width: 112 }}>
            <Svg width={112} height={112}>
              <Defs><LinearGradient id={`t${m.id}`} x1="0" y1="0" x2="0.6" y2="1"><Stop offset="0" stopColor={tiles[m.id][0]} /><Stop offset="1" stopColor={tiles[m.id][1]} /></LinearGradient></Defs>
              <Rect width={112} height={112} rx={22} fill={`url(#t${m.id})`} />
              <ModuleGlyph id={m.id} size={112} />
            </Svg>
            <T v="medium" style={{ marginTop: 8 }} numberOfLines={1}>{m.name}</T>
          </Pressable>
        ))}
      </ScrollView>
      </View>
    </Screen>
  );
}
