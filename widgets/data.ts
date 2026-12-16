import * as SecureStore from 'expo-secure-store';
import { openDatabaseAsync } from 'expo-sqlite';
import { today } from '../lib/db';
import { occurrences } from '../lib/events';

export type WidgetData = {
  date: string; tasks: { title: string; overdue: boolean }[]; open: number;
  events: { time: string; title: string }[]; habitsDone: number; habitsTotal: number; spent: number;
};

/** Reads today's snapshot straight from the encrypted database (works while the app is closed). */
export async function widgetData(): Promise<WidgetData | null> {
  const key = await SecureStore.getItemAsync('la.db.key');
  if (!key) return null;
  const db = await openDatabaseAsync('life.db', { useNewConnection: true });
  try {
    await db.execAsync(`PRAGMA key = "x'${key}'";`);
    const d = today();
    const tasks = await db.getAllAsync<{ title: string; due_date: string }>(
      `SELECT title, due_date FROM tasks WHERE deleted_at IS NULL AND done = 0 AND parent_id IS NULL AND due_date <= ? ORDER BY due_date, priority DESC LIMIT 5`, d);
    const open = (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM tasks WHERE deleted_at IS NULL AND done = 0 AND parent_id IS NULL AND due_date <= ?', d))?.n ?? 0;
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const now = Date.now();
    const occ = (await occurrences(db, start.getTime(), start.getTime() + 86_400_000)).filter((e) => e.all_day || e.end >= now).slice(0, 3);
    const dow = (new Date().getDay() + 6) % 7;
    const habits = await db.getAllAsync<{ target: number; c: number | null }>(
      `SELECT h.target, (SELECT count FROM habit_logs WHERE habit_id = h.id AND day = ?) c FROM habits h WHERE h.deleted_at IS NULL AND h.archived = 0 AND substr(h.schedule, ?, 1) = '1'`, d, dow + 1);
    const spent = (await db.getFirstAsync<{ s: number }>(`SELECT COALESCE(SUM(amount), 0) s FROM transactions WHERE deleted_at IS NULL AND kind = 'expense' AND day = ?`, d))?.s ?? 0;
    return {
      date: new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
      tasks: tasks.map((t) => ({ title: t.title, overdue: t.due_date < d })), open,
      events: occ.map((e) => ({ title: e.title, time: e.all_day ? 'All day' : new Date(e.start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) })),
      habitsDone: habits.filter((h) => (h.c ?? 0) >= h.target).length, habitsTotal: habits.length, spent,
    };
  } finally {
    await db.closeAsync();
  }
}
