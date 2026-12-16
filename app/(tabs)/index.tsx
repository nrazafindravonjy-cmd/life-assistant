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
import { modules, openModule } from '../../lib/modules';
import { fonts, tiles, useTheme } from '../../lib/theme';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

type Stats = { habitsDone: number; habitsTotal: number; spent: number; mood: number | null };
const moods = ['', 'Awful', 'Low', 'Okay', 'Good', 'Great'];
let backgroundDone = false;

const greeting = (h: number) => (h < 5 ? 'Good night,' : h < 12 ? 'Good morning,' : h < 18 ? 'Good afternoon,' : 'Good evening,');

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

  const toggle = async (t: Task) => { await toggleDone(db, t); load(); };

  const open = tasks.length;
  const pct = open + doneToday ? Math.round((doneToday / (open + doneToday)) * 100) : 0;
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
          <T v="label" soft>{open} tasks left · {events.length} events · {stats.habitsDone} of {stats.habitsTotal} habits</T>
        </View>
      </Glass>

      <Glass onPress={() => router.push('/calendar')} style={{ paddingHorizontal: 18, paddingVertical: 14, gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T v="h2">Schedule</T>
          <T v="label" soft>Open calendar ›</T>
        </View>
        {events.length === 0 && <T soft>No events today.</T>}
        {events.slice(0, 4).map((e) => (
          <View key={`${e.id}${e.start}`} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 4 }}>
            <View style={{ width: 4, height: 30, borderRadius: 2, backgroundColor: e.color ?? p.accent }} />
            <T v="label" soft style={{ width: 44 }}>{e.all_day ? 'All day' : fmtTime(e.start)}</T>
            <T v="medium" style={{ flex: 1 }} numberOfLines={1}>{e.title}</T>
          </View>
        ))}
      </Glass>

      <Glass style={{ paddingHorizontal: 18, paddingTop: 18, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
          <T v="h2">Today</T>
          <T v="label" soft>{open} open</T>
        </View>
        <QuickAdd defaults={{ due_date: day }} onAdded={load} placeholder="Add something…" />
        {tasks.length === 0 && <T soft style={{ paddingVertical: 12 }}>Nothing planned. Enjoy the calm.</T>}
        {tasks.map((t, i) => <TaskRow key={t.id} task={t} onToggle={toggle} last={i === tasks.length - 1} />)}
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
          <Pressable key={m.id} onPress={() => openModule(m.id, router.push)} style={{ width: 136 }}>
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
