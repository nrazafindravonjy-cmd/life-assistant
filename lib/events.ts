import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { nextOccurrence, parseDay, parseRule } from './dates';
import { nowMs, today } from './db';
import { cancelReminder, scheduleReminder } from './notify';

export type Event = {
  id: string; title: string; notes: string | null; location: string | null; color: string | null;
  start_at: number; end_at: number; all_day: number; recurrence: string | null; reminder_min: number | null;
  notif_id: string | null; notif_at: number | null; task_id: string | null;
};
/** One concrete occurrence of an event (recurring events expand to many). */
export type Occurrence = Event & { start: number; end: number; day: string };

export const eventColors = ['#2F5D7C', '#5F86A3', '#4F7A63', '#B7791F', '#B4432E', '#6B5B95'];
export const reminderOptions: [number | null, string][] = [[null, 'None'], [0, 'At start'], [10, '10 min'], [30, '30 min'], [60, '1 hour'], [1440, '1 day']];

const DAY = 86_400_000;
const startOfDay = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** Shift a timestamp to the same wall-clock time on another day (DST-safe). */
function onDay(ms: number, day: string) {
  const src = new Date(ms), d = parseDay(day);
  d.setHours(src.getHours(), src.getMinutes(), 0, 0);
  return d.getTime();
}

function expand(ev: Event, from: number, to: number): Occurrence[] {
  const rule = parseRule(ev.recurrence);
  const len = ev.end_at - ev.start_at;
  const out: Occurrence[] = [];
  let day = today(new Date(ev.start_at));
  for (let i = 0; i < 2000; i++) {
    const start = onDay(ev.start_at, day), end = start + len;
    if (start >= to) break;
    if (end > from || (ev.all_day && start >= startOfDay(from))) out.push({ ...ev, start, end, day });
    if (!rule) break;
    day = nextOccurrence(day, rule);
  }
  return out;
}

/** All occurrences overlapping [from, to), sorted (all-day first, then by start). */
export async function occurrences(db: SQLiteDatabase, from: number, to: number) {
  const rows = await db.getAllAsync<Event>(
    'SELECT * FROM events WHERE deleted_at IS NULL AND start_at < ? AND (recurrence IS NOT NULL OR end_at > ?)', to, from);
  return rows.flatMap((e) => expand(e, from, to)).sort((a, b) => b.all_day - a.all_day || a.start - b.start);
}

export const getEvent = (db: SQLiteDatabase, id: string) => db.getFirstAsync<Event>('SELECT * FROM events WHERE id = ? AND deleted_at IS NULL', id);

export type EventInput = Omit<Event, 'id' | 'notif_id' | 'notif_at'>;

export async function saveEvent(db: SQLiteDatabase, id: string | null, e: EventInput) {
  const t = nowMs();
  if (!id) {
    id = Crypto.randomUUID();
    await db.runAsync(
      `INSERT INTO events (id, title, notes, location, color, start_at, end_at, all_day, recurrence, reminder_min, task_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, e.title, e.notes, e.location, e.color, e.start_at, e.end_at, e.all_day, e.recurrence, e.reminder_min, e.task_id, t, t);
  } else {
    await db.runAsync(
      `UPDATE events SET title = ?, notes = ?, location = ?, color = ?, start_at = ?, end_at = ?, all_day = ?, recurrence = ?,
       reminder_min = ?, task_id = ?, updated_at = ? WHERE id = ?`,
      e.title, e.notes, e.location, e.color, e.start_at, e.end_at, e.all_day, e.recurrence, e.reminder_min, e.task_id, t, id);
  }
  const ev = await getEvent(db, id);
  if (ev) await scheduleNext(db, ev, true);
  return id;
}

export async function deleteEvent(db: SQLiteDatabase, ev: Event) {
  await cancelReminder(ev.notif_id);
  const t = nowMs();
  await db.runAsync('UPDATE events SET deleted_at = ?, updated_at = ? WHERE id = ?', t, t, ev.id);
}

/**
 * Keeps exactly one pending notification per event: the next occurrence's reminder.
 * Called after saving and whenever the calendar opens, so recurring events roll forward.
 */
async function scheduleNext(db: SQLiteDatabase, ev: Event, force = false) {
  const now = nowMs();
  if (ev.reminder_min === null) {
    if (ev.notif_id) { await cancelReminder(ev.notif_id); await db.runAsync('UPDATE events SET notif_id = NULL, notif_at = NULL WHERE id = ?', ev.id); }
    return;
  }
  if (!force && ev.notif_at && ev.notif_at > now) return;
  const lead = ev.reminder_min * 60_000;
  const next = expand(ev, now + lead, now + 400 * DAY).find((o) => (ev.all_day ? onDay(o.start, o.day) + 9 * 3_600_000 : o.start) - lead > now);
  await cancelReminder(ev.notif_id);
  if (!next) { await db.runAsync('UPDATE events SET notif_id = NULL, notif_at = NULL WHERE id = ?', ev.id); return; }
  const fireAt = (ev.all_day ? next.start + 9 * 3_600_000 : next.start) - lead;
  const when = ev.all_day ? 'All day' : new Date(next.start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const id = await scheduleReminder(ev.title, `${when}${ev.location ? ` · ${ev.location}` : ''}`, fireAt);
  await db.runAsync('UPDATE events SET notif_id = ?, notif_at = ? WHERE id = ?', id, id ? fireAt : null, ev.id);
}

export async function refreshReminders(db: SQLiteDatabase) {
  const rows = await db.getAllAsync<Event>('SELECT * FROM events WHERE deleted_at IS NULL AND reminder_min IS NOT NULL AND (notif_at IS NULL OR notif_at <= ?)', nowMs());
  for (const ev of rows) await scheduleNext(db, ev);
}

export const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const dayStart = (day: string) => parseDay(day).getTime();
export { DAY };
