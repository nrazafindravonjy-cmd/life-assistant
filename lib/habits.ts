import * as Crypto from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { addDays, parseDay } from './dates';
import { nowMs, today } from './db';
import { ensureNotifications } from './notify';

export type Habit = {
  id: string; name: string; color: string | null; schedule: string; target: number; unit: string | null;
  reminder: string | null; notif_ids: string | null; goal_id: string | null; archived: number;
};
export type Goal = { id: string; title: string; why: string | null; area: string | null; deadline: string | null; status: 'active' | 'done' | 'dropped'; color: string | null };
export type Milestone = { id: string; goal_id: string; title: string; done: number; due_date: string | null };

export const habitColors = ['#2F5D7C', '#4F7A63', '#B7791F', '#B4432E', '#6B5B95', '#5F86A3'];
export const areas = ['Health', 'Career', 'Money', 'Relationships', 'Learning', 'Mind', 'Fun', 'Home'];
export const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** schedule is 7 chars, Monday first: "1111100" = weekdays. */
export const isScheduled = (h: Pick<Habit, 'schedule'>, day: string) => h.schedule[(parseDay(day).getDay() + 6) % 7] === '1';
export function scheduleLabel(s: string) {
  if (s === '1111111') return 'Every day';
  if (s === '1111100') return 'Weekdays';
  if (s === '0000011') return 'Weekends';
  return WEEK.filter((_, i) => s[i] === '1').join(' ');
}

export const listHabits = (db: SQLiteDatabase, archived = false) =>
  db.getAllAsync<Habit>('SELECT * FROM habits WHERE deleted_at IS NULL AND archived = ? ORDER BY sort, created_at', archived ? 1 : 0);
export const getHabit = (db: SQLiteDatabase, id: string) => db.getFirstAsync<Habit>('SELECT * FROM habits WHERE id = ? AND deleted_at IS NULL', id);

/** day -> count, for the habits and days asked. */
export async function logsBetween(db: SQLiteDatabase, from: string, to: string, habitId?: string) {
  const rows = await db.getAllAsync<{ habit_id: string; day: string; count: number }>(
    `SELECT habit_id, day, count FROM habit_logs WHERE deleted_at IS NULL AND day >= ? AND day <= ?${habitId ? ' AND habit_id = ?' : ''}`,
    from, to, ...(habitId ? [habitId] : []));
  const m = new Map<string, number>();
  for (const r of rows) m.set(`${r.habit_id}|${r.day}`, r.count);
  return m;
}

export async function setCount(db: SQLiteDatabase, habitId: string, day: string, count: number) {
  const t = nowMs();
  if (count <= 0) return db.runAsync('UPDATE habit_logs SET deleted_at = ?, updated_at = ?, count = 0 WHERE habit_id = ? AND day = ?', t, t, habitId, day);
  await db.runAsync(`INSERT INTO habit_logs (id, habit_id, day, count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(habit_id, day) DO UPDATE SET count = excluded.count, deleted_at = NULL, updated_at = excluded.updated_at`,
    Crypto.randomUUID(), habitId, day, count, t, t);
}

export type Stats = { current: number; best: number; rate30: number; total: number };
/** Streaks count only scheduled days; today does not break a streak until it is over. */
export function stats(h: Habit, logs: Map<string, number>, days = 365): Stats {
  const d0 = today();
  const done = (d: string) => (logs.get(`${h.id}|${d}`) ?? 0) >= h.target;
  let current = 0, best = 0, run = 0, total = 0, sched30 = 0, done30 = 0, counting = true;
  for (let i = 0; i < days; i++) {
    const d = addDays(d0, -i);
    if (!isScheduled(h, d)) continue;
    const ok = done(d);
    if (ok) total++;
    if (i < 30 && !(i === 0 && !ok)) { sched30++; if (ok) done30++; }
    if (ok) { run++; best = Math.max(best, run); if (counting) current = run; }
    else if (i > 0) { counting = false; run = 0; }
  }
  return { current, best, rate30: sched30 ? Math.round((done30 / sched30) * 100) : 0, total };
}

export type HabitInput = Pick<Habit, 'name' | 'color' | 'schedule' | 'target' | 'unit' | 'reminder' | 'goal_id'>;
export async function saveHabit(db: SQLiteDatabase, id: string | null, h: HabitInput) {
  const t = nowMs();
  if (!id) {
    id = Crypto.randomUUID();
    await db.runAsync('INSERT INTO habits (id, name, color, schedule, target, unit, reminder, goal_id, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, h.name, h.color, h.schedule, h.target, h.unit, h.reminder, h.goal_id, t, t, t);
  } else {
    await db.runAsync('UPDATE habits SET name = ?, color = ?, schedule = ?, target = ?, unit = ?, reminder = ?, goal_id = ?, updated_at = ? WHERE id = ?',
      h.name, h.color, h.schedule, h.target, h.unit, h.reminder, h.goal_id, t, id);
  }
  await rescheduleHabit(db, id);
  return id;
}

/** One weekly repeating notification per scheduled weekday at the reminder time. */
export async function rescheduleHabit(db: SQLiteDatabase, id: string) {
  const h = await getHabit(db, id);
  if (!h) return;
  for (const n of JSON.parse(h.notif_ids ?? '[]') as string[]) await Notifications.cancelScheduledNotificationAsync(n).catch(() => {});
  const ids: string[] = [];
  if (h.reminder && !h.archived && (await ensureNotifications())) {
    const [hour, minute] = h.reminder.split(':').map(Number);
    for (let i = 0; i < 7; i++) {
      if (h.schedule[i] !== '1') continue;
      ids.push(await Notifications.scheduleNotificationAsync({
        content: { title: h.name, body: h.target > 1 ? `Goal: ${h.target} ${h.unit ?? ''}`.trim() : 'Time for your habit' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: ((i + 1) % 7) + 1, hour, minute, channelId: 'reminders' },
      }));
    }
  }
  await db.runAsync('UPDATE habits SET notif_ids = ? WHERE id = ?', JSON.stringify(ids), id);
}

export async function archiveHabit(db: SQLiteDatabase, id: string, archived: boolean) {
  await db.runAsync('UPDATE habits SET archived = ?, updated_at = ? WHERE id = ?', archived ? 1 : 0, nowMs(), id);
  await rescheduleHabit(db, id);
}
export async function deleteHabit(db: SQLiteDatabase, id: string) {
  await db.runAsync('UPDATE habits SET archived = 1, updated_at = CAST((julianday() - 2440587.5) * 86400000 AS INTEGER) WHERE id = ?', id);
  await rescheduleHabit(db, id);
  const t = nowMs();
  await db.runAsync('UPDATE habits SET deleted_at = ?, updated_at = ? WHERE id = ?', t, t, id);
}

/** How many of today's scheduled habits are complete. */
export async function todayProgress(db: SQLiteDatabase) {
  const d = today();
  const hs = (await listHabits(db)).filter((h) => isScheduled(h, d));
  const logs = await logsBetween(db, d, d);
  return { done: hs.filter((h) => (logs.get(`${h.id}|${d}`) ?? 0) >= h.target).length, total: hs.length };
}

/* ───────── Goals ───────── */

export const listGoals = (db: SQLiteDatabase) =>
  db.getAllAsync<Goal & { ms_total: number; ms_done: number; t_total: number; t_done: number }>(`SELECT g.*,
    (SELECT COUNT(*) FROM milestones m WHERE m.goal_id = g.id AND m.deleted_at IS NULL) ms_total,
    (SELECT COUNT(*) FROM milestones m WHERE m.goal_id = g.id AND m.deleted_at IS NULL AND m.done = 1) ms_done,
    (SELECT COUNT(*) FROM tasks t WHERE t.goal_id = g.id AND t.deleted_at IS NULL) t_total,
    (SELECT COUNT(*) FROM tasks t WHERE t.goal_id = g.id AND t.deleted_at IS NULL AND t.done = 1) t_done
    FROM goals g WHERE g.deleted_at IS NULL ORDER BY g.status = 'active' DESC, g.deadline IS NULL, g.deadline, g.created_at`);
export const getGoal = (db: SQLiteDatabase, id: string) => db.getFirstAsync<Goal>('SELECT * FROM goals WHERE id = ? AND deleted_at IS NULL', id);
export const milestones = (db: SQLiteDatabase, goalId: string) =>
  db.getAllAsync<Milestone>('SELECT * FROM milestones WHERE goal_id = ? AND deleted_at IS NULL ORDER BY done, sort, created_at', goalId);

export async function createGoal(db: SQLiteDatabase, title: string) {
  const id = Crypto.randomUUID(), t = nowMs();
  await db.runAsync('INSERT INTO goals (id, title, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', id, title, habitColors[0], t, t);
  return id;
}
type GoalPatch = Partial<Omit<Goal, 'id'>>;
export async function updateGoal(db: SQLiteDatabase, id: string, patch: GoalPatch) {
  const k = Object.keys(patch) as (keyof GoalPatch)[];
  if (k.length) await db.runAsync(`UPDATE goals SET ${k.map((x) => `${x} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...k.map((x) => patch[x] ?? null), nowMs(), id);
}
export async function deleteGoal(db: SQLiteDatabase, id: string) {
  const t = nowMs();
  await db.runAsync('UPDATE goals SET deleted_at = ?, updated_at = ? WHERE id = ?', t, t, id);
  await db.runAsync('UPDATE habits SET goal_id = NULL, updated_at = CAST((julianday() - 2440587.5) * 86400000 AS INTEGER) WHERE goal_id = ?', id);
  await db.runAsync('UPDATE tasks SET goal_id = NULL, updated_at = CAST((julianday() - 2440587.5) * 86400000 AS INTEGER) WHERE goal_id = ?', id);
}
export async function addMilestone(db: SQLiteDatabase, goalId: string, title: string, due: string | null = null) {
  const t = nowMs();
  await db.runAsync('INSERT INTO milestones (id, goal_id, title, due_date, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', Crypto.randomUUID(), goalId, title, due, t, t, t);
}
export const toggleMilestone = (db: SQLiteDatabase, m: Milestone) =>
  db.runAsync('UPDATE milestones SET done = ?, updated_at = ? WHERE id = ?', m.done ? 0 : 1, nowMs(), m.id);
export const deleteMilestone = (db: SQLiteDatabase, id: string) =>
  db.runAsync('UPDATE milestones SET deleted_at = ?, updated_at = ? WHERE id = ?', nowMs(), nowMs(), id);

export const goalProgress = (g: { ms_total: number; ms_done: number; t_total: number; t_done: number; status: string }) =>
  g.status === 'done' ? 100 : g.ms_total + g.t_total ? Math.round(((g.ms_done + g.t_done) / (g.ms_total + g.t_total)) * 100) : 0;
