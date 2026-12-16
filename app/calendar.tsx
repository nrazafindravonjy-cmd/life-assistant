import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { addDays, dayLabel, diffDays, parseDay } from '../lib/dates';
import { nowMs, today } from '../lib/db';
import { dayStart, fmtTime, Occurrence, occurrences, refreshReminders, saveEvent } from '../lib/events';
import { Task, toggleDone } from '../lib/tasks';
import { useTheme } from '../lib/theme';
import { Chip } from '../ui/Chip';
import { Glass } from '../ui/Glass';
import { Screen } from '../ui/Screen';
import { TaskRow } from '../ui/TaskRow';
import { T } from '../ui/Text';

type Mode = 'month' | 'week' | 'day' | 'agenda';
const HOUR = 56;
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const mondayOf = (day: string) => addDays(day, -((parseDay(day).getDay() + 6) % 7));
const monthTitle = (day: string) => parseDay(day).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

function range(mode: Mode, sel: string): [string, number] {
  if (mode === 'day') return [sel, 1];
  if (mode === 'week') return [mondayOf(sel), 7];
  if (mode === 'agenda') return [sel, 30];
  const first = parseDay(sel); first.setDate(1);
  return [mondayOf(today(first)), 42];
}

/** Assigns side-by-side columns to overlapping timed events. */
function layout(events: Occurrence[]) {
  const cols: number[] = [];
  const placed = events.map((e) => {
    let c = 0;
    while (cols[c] !== undefined && cols[c] > e.start) c++;
    cols[c] = e.end;
    return { e, c };
  });
  return placed.map(({ e, c }) => ({ e, c, n: Math.max(1, ...placed.filter((x) => x.e.start < e.end && x.e.end > e.start).map((x) => x.c + 1)) }));
}

export default function Calendar() {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [mode, setMode] = useState<Mode>('month');
  const [sel, setSel] = useState(today());
  const [occ, setOcc] = useState<Occurrence[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [now, setNow] = useState(0);
  const [first, days] = range(mode, sel);

  const load = useCallback(async () => {
    const from = dayStart(first), to = dayStart(addDays(first, days));
    const [o, t] = await Promise.all([
      occurrences(db, from, to),
      db.getAllAsync<Task>(`SELECT t.*, p.name AS project_name FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
        WHERE t.deleted_at IS NULL AND t.parent_id IS NULL AND t.due_date >= ? AND t.due_date < ? ORDER BY t.done, t.priority DESC`, first, addDays(first, days)),
    ]);
    setOcc(o); setTasks(t); setNow(nowMs());
    refreshReminders(db);
  }, [db, first, days]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const byDay = useMemo(() => {
    const m = new Map<string, { ev: Occurrence[]; tasks: Task[] }>();
    const get = (d: string) => m.get(d) ?? (m.set(d, { ev: [], tasks: [] }), m.get(d)!);
    for (const o of occ) {
      // multi-day events appear on every day they cover
      for (let d = today(new Date(o.start)); dayStart(d) < o.end; d = addDays(d, 1)) { get(d).ev.push(o); if (o.all_day && dayStart(addDays(d, 1)) >= o.end) break; }
    }
    for (const t of tasks) get(t.due_date!).tasks.push(t);
    return m;
  }, [occ, tasks]);

  const step = (n: number) => {
    Haptics.selectionAsync();
    if (mode === 'month') { const d = parseDay(sel); d.setDate(1); d.setMonth(d.getMonth() + n); setSel(today(d)); }
    else setSel(addDays(sel, n * (mode === 'week' ? 7 : mode === 'day' ? 1 : 30)));
  };
  const toggle = async (t: Task) => { await toggleDone(db, t); load(); };
  const newEvent = (day = sel, hour?: number) => router.push({ pathname: '/event/[id]', params: { id: 'new', day, hour: hour?.toString() ?? '' } });
  const openEvent = (o: Occurrence) => router.push({ pathname: '/event/[id]', params: { id: o.id } });

  /** Time-blocking: books the next free hour of the day (from 8:00, or now) for a task. */
  async function block(t: Task) {
    const day = t.due_date!, base = dayStart(day);
    const timed = (byDay.get(day)?.ev ?? []).filter((e) => !e.all_day);
    let h = Math.max(8, day === today() ? new Date().getHours() + 1 : 8);
    while (h < 23 && timed.some((e) => e.start < base + (h + 1) * 3_600_000 && e.end > base + h * 3_600_000)) h++;
    await saveEvent(db, null, { title: t.title, notes: null, location: null, color: '#2F5D7C', start_at: base + h * 3_600_000, end_at: base + (h + 1) * 3_600_000, all_day: 0, recurrence: null, reminder_min: 10, task_id: t.id });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    load();
  }

  const eventPill = (o: Occurrence) => (
    <Pressable key={`${o.id}${o.start}`} onPress={() => openEvent(o)} style={{ flexDirection: 'row', gap: 10, paddingVertical: 10, alignItems: 'center' }}>
      <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: o.color ?? p.accent }} />
      <View style={{ flex: 1 }}>
        <T v="medium">{o.title}</T>
        <T v="label" soft>{o.all_day ? 'All day' : `${fmtTime(o.start)} – ${fmtTime(o.end)}`}{o.recurrence ? '  ·  ↻' : ''}{o.location ? `  ·  ${o.location}` : ''}</T>
      </View>
    </Pressable>
  );

  const dayList = (day: string, showEmpty = true) => {
    const d = byDay.get(day);
    if (!d && !showEmpty) return null;
    return (
      <Glass key={day} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T v="semibold" color={day === today() ? p.accent : p.ink}>{dayLabel(day)}{diffDays(day, today()) > 1 || diffDays(day, today()) < -1 ? '' : `, ${parseDay(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`}</T>
          <Pressable onPress={() => newEvent(day)} hitSlop={10} accessibilityLabel="Add event"><T v="semibold" color={p.accent}>+</T></Pressable>
        </View>
        {!d && <T v="label" soft style={{ paddingVertical: 8 }}>Free day.</T>}
        {d?.ev.map(eventPill)}
        {d?.tasks.map((t, i) => <TaskRow key={t.id} task={t} onToggle={toggle} hideDate last={i === d.tasks.length - 1} />)}
      </Glass>
    );
  };

  function renderMonth() {
    return (
      <Glass style={{ padding: 12 }}>
        <View style={{ flexDirection: 'row' }}>{WD.map((w) => <T key={w} v="label" soft style={{ flex: 1, textAlign: 'center', marginBottom: 6 }}>{w}</T>)}</View>
        {Array.from({ length: 6 }, (_, r) => (
          <View key={r} style={{ flexDirection: 'row' }}>
            {Array.from({ length: 7 }, (_, c) => {
              const d = addDays(first, r * 7 + c);
              const inMonth = parseDay(d).getMonth() === parseDay(sel).getMonth();
              const on = d === sel, isToday = d === today();
              const info = byDay.get(d);
              const dots = [...(info?.ev ?? []).slice(0, 3).map((e) => e.color ?? p.accent), ...(info?.tasks.length ? [p.inkSoft] : [])].slice(0, 3);
              return (
                <Pressable key={c} onPress={() => setSel(d)} onLongPress={() => newEvent(d)} accessibilityLabel={d}
                  style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: on ? p.ink : 'transparent' }}>
                  <T v="semibold" color={on ? p.bg : isToday ? p.accent : inMonth ? p.ink : p.inkSoft} style={{ opacity: inMonth ? 1 : 0.5 }}>{parseDay(d).getDate()}</T>
                  <View style={{ flexDirection: 'row', gap: 3, height: 5, marginTop: 3 }}>
                    {dots.map((col, i) => <View key={i} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: on ? p.bg : col }} />)}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </Glass>
    );
  }

  function renderDay() {
    const d = byDay.get(sel);
    const timed = layout((d?.ev ?? []).filter((e) => !e.all_day));
    const allDay = (d?.ev ?? []).filter((e) => e.all_day);
    const base = dayStart(sel);
    const nowTop = ((now - base) / 3_600_000) * HOUR;
    return (
      <>
        {(allDay.length > 0 || (d?.tasks.length ?? 0) > 0) && (
          <Glass style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
            {allDay.map(eventPill)}
            {d?.tasks.map((t) => (
              <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}><TaskRow task={t} onToggle={toggle} hideDate last /></View>
                {!t.done && <Pressable onPress={() => block(t)} style={{ paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 18, backgroundColor: p.glass }}><T v="label">Block time</T></Pressable>}
              </View>
            ))}
          </Glass>
        )}
        <Glass style={{ paddingVertical: 8 }}>
          <View style={{ height: HOUR * 24, marginLeft: 52, marginRight: 8 }}>
            {Array.from({ length: 24 }, (_, h) => (
              <Pressable key={h} onPress={() => newEvent(sel, h)} style={{ position: 'absolute', top: h * HOUR, left: -52, right: 0, height: HOUR, flexDirection: 'row' }}>
                <T v="label" soft style={{ width: 44, textAlign: 'right', marginTop: -7 }}>{h ? `${String(h).padStart(2, '0')}:00` : ''}</T>
                <View style={{ flex: 1, marginLeft: 8, borderTopWidth: 1, borderColor: p.line }} />
              </Pressable>
            ))}
            {timed.map(({ e, c, n }) => {
              const top = Math.max(0, ((e.start - base) / 3_600_000) * HOUR);
              const h = Math.max(24, Math.min(HOUR * 24, ((e.end - base) / 3_600_000) * HOUR) - top - 2);
              return (
                <Pressable key={`${e.id}${e.start}`} onPress={() => openEvent(e)}
                  style={{ position: 'absolute', top, height: h, left: `${(c / n) * 100}%`, width: `${100 / n}%`, padding: 2 }}>
                  <View style={{ flex: 1, borderRadius: 10, padding: 8, backgroundColor: e.color ?? p.accent, overflow: 'hidden' }}>
                    <T v="label" color="#fff" style={{ fontFamily: 'Figtree_700Bold' }} numberOfLines={2}>{e.title}</T>
                    {h > 40 && <T v="label" color="#ffffffcc">{fmtTime(e.start)} – {fmtTime(e.end)}</T>}
                  </View>
                </Pressable>
              );
            })}
            {sel === today() && <View style={{ position: 'absolute', top: nowTop, left: 0, right: 0, height: 2, backgroundColor: '#B4432E' }} />}
          </View>
        </Glass>
      </>
    );
  }

  const title = mode === 'month' ? monthTitle(sel) : mode === 'day' ? dayLabel(sel) : mode === 'week'
    ? `${parseDay(first).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${parseDay(addDays(first, 6)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
    : 'Next 30 days';

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Back</T></Pressable>
        <Pressable onPress={() => newEvent()} style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: p.ink, justifyContent: 'center' }}><T v="semibold" color={p.bg}>+ Event</T></Pressable>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T v="title" style={{ flex: 1 }} numberOfLines={1} adjustsFontSizeToFit>{title}</T>
        <Pressable onPress={() => step(-1)} accessibilityLabel="Previous" style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: p.glass }}><T v="semibold">‹</T></Pressable>
        <Pressable onPress={() => step(1)} accessibilityLabel="Next" style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: p.glass }}><T v="semibold">›</T></Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {(['month', 'week', 'day', 'agenda'] as Mode[]).map((m) => <Chip key={m} label={m[0].toUpperCase() + m.slice(1)} on={mode === m} onPress={() => setMode(m)} />)}
        {sel !== today() && <Chip label="Today" onPress={() => setSel(today())} />}
      </ScrollView>

      {mode === 'month' && <>{renderMonth()}{dayList(sel)}</>}
      {mode === 'week' && Array.from({ length: 7 }, (_, i) => dayList(addDays(first, i)))}
      {mode === 'day' && renderDay()}
      {mode === 'agenda' && (
        <>
          {Array.from({ length: 30 }, (_, i) => dayList(addDays(first, i), false))}
          {occ.length === 0 && tasks.length === 0 && <Glass style={{ padding: 20 }}><T v="semibold">Nothing planned for 30 days.</T></Glass>}
        </>
      )}
    </Screen>
  );
}
