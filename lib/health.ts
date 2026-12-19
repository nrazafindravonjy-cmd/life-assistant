import * as Crypto from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { addDays } from './dates';
import { nowMs, today } from './db';
import { ensureNotifications } from './notify';

export type Metric = { id: string; kind: string; value: number; value2: number | null; day: string; at: number; note: string | null };
export type Sleep = { id: string; day: string; bed: number; wake: number; quality: number | null; note: string | null };
export type Meal = { id: string; day: string; meal: string; name: string; kcal: number | null; protein: number | null; note: string | null };
export type SetRow = { exercise: string; reps: number; weight: number };
export type Workout = { id: string; day: string; type: string; minutes: number | null; distance: number | null; kcal: number | null; intensity: number | null; sets: string | null; note: string | null };
export type Med = { id: string; name: string; dose: string | null; times: string; schedule: string; stock: number | null; notif_ids: string | null; active: number; note: string | null };

export const metricKinds: Record<string, { label: string; unit: string; two?: string; step?: number }> = {
  weight: { label: 'Weight', unit: 'kg' },
  bodyfat: { label: 'Body fat', unit: '%' },
  waist: { label: 'Waist', unit: 'cm' },
  bp: { label: 'Blood pressure', unit: 'mmHg', two: 'Diastolic' },
  hr: { label: 'Resting heart rate', unit: 'bpm' },
  glucose: { label: 'Blood sugar', unit: 'mg/dL' },
  steps: { label: 'Steps', unit: 'steps' },
  temp: { label: 'Temperature', unit: '°C' },
};
export const meals = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
export const workoutTypes = ['Walk', 'Run', 'Gym', 'Cycling', 'Football', 'Basketball', 'Swim', 'Yoga', 'Home workout', 'Dance', 'Hike', 'Other'];

// Settings (height, goals) live in the generic settings table.
export async function getSetting(db: SQLiteDatabase, key: string) {
  return (await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key))?.value ?? null;
}
export const setSetting = (db: SQLiteDatabase, key: string, value: string) =>
  db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
export async function healthGoals(db: SQLiteDatabase) {
  const [h, w, k, s, g] = await Promise.all(['health.height', 'health.water', 'health.kcal', 'health.sleep', 'health.weightGoal'].map((x) => getSetting(db, x)));
  return { height: h ? Number(h) : null, water: w ? Number(w) : 2000, kcal: k ? Number(k) : 2200, sleep: s ? Number(s) : 8, weightGoal: g ? Number(g) : null };
}
export function bmi(weight: number, heightCm: number) {
  const v = weight / (heightCm / 100) ** 2;
  const label = v < 18.5 ? 'Underweight' : v < 25 ? 'Healthy range' : v < 30 ? 'Overweight' : 'Obese';
  return { v, label };
}
/** Blood pressure categories from the 2017 ACC/AHA guideline. */
export function bpLabel(sys: number, dia: number) {
  if (sys > 180 || dia > 120) return 'Hypertensive crisis — seek care';
  if (sys >= 140 || dia >= 90) return 'High, stage 2';
  if (sys >= 130 || dia >= 80) return 'High, stage 1';
  if (sys >= 120) return 'Elevated';
  return 'Normal';
}

const ins = async (db: SQLiteDatabase, sql: string, ...args: (string | number | null)[]) => {
  const id = Crypto.randomUUID(), t = nowMs();
  await db.runAsync(sql, id, ...args, t, t);
  return id;
};
const soft = (db: SQLiteDatabase, table: string, id: string) => db.runAsync(`UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ?`, nowMs(), nowMs(), id);

// Metrics & water ------------------------------------------------------------
export const addMetric = (db: SQLiteDatabase, kind: string, value: number, value2: number | null = null, day = today(), note: string | null = null) =>
  ins(db, 'INSERT INTO metrics (id, kind, value, value2, day, at, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', kind, value, value2, day, nowMs(), note);
export const deleteMetric = (db: SQLiteDatabase, id: string) => soft(db, 'metrics', id);
export const metricHistory = (db: SQLiteDatabase, kind: string, days = 365) =>
  db.getAllAsync<Metric>('SELECT * FROM metrics WHERE kind = ? AND deleted_at IS NULL AND day >= ? ORDER BY day DESC, at DESC', kind, addDays(today(), -days));
export const latestMetrics = (db: SQLiteDatabase) => db.getAllAsync<Metric>(
  `SELECT * FROM metrics m WHERE deleted_at IS NULL AND kind != 'water' AND at = (SELECT MAX(at) FROM metrics WHERE kind = m.kind AND deleted_at IS NULL)`);
export async function waterOn(db: SQLiteDatabase, day = today()) {
  return (await db.getFirstAsync<{ s: number }>(`SELECT COALESCE(SUM(value), 0) s FROM metrics WHERE kind = 'water' AND day = ? AND deleted_at IS NULL`, day))?.s ?? 0;
}
export async function undoWater(db: SQLiteDatabase, day = today()) {
  const last = await db.getFirstAsync<{ id: string }>(`SELECT id FROM metrics WHERE kind = 'water' AND day = ? AND deleted_at IS NULL ORDER BY at DESC`, day);
  if (last) await deleteMetric(db, last.id);
}

// Sleep ----------------------------------------------------------------------
export const addSleep = (db: SQLiteDatabase, bed: number, wake: number, quality: number | null, note: string | null = null) =>
  ins(db, 'INSERT INTO sleep (id, day, bed, wake, quality, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', today(new Date(wake)), bed, wake, quality, note);
export const deleteSleep = (db: SQLiteDatabase, id: string) => soft(db, 'sleep', id);
export const sleepHistory = (db: SQLiteDatabase, days = 60) =>
  db.getAllAsync<Sleep>('SELECT * FROM sleep WHERE deleted_at IS NULL AND day >= ? ORDER BY day DESC', addDays(today(), -days));
export const hours = (s: Pick<Sleep, 'bed' | 'wake'>) => Math.max(0, (s.wake - s.bed) / 3_600_000);

// Food -----------------------------------------------------------------------
export const addMeal = (db: SQLiteDatabase, m: Omit<Meal, 'id'>) =>
  ins(db, 'INSERT INTO meals (id, day, meal, name, kcal, protein, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', m.day, m.meal, m.name, m.kcal, m.protein, m.note);
export const deleteMeal = (db: SQLiteDatabase, id: string) => soft(db, 'meals', id);
export const mealsOn = (db: SQLiteDatabase, day = today()) => db.getAllAsync<Meal>('SELECT * FROM meals WHERE day = ? AND deleted_at IS NULL ORDER BY created_at', day);
/** Foods eaten before, most frequent first, so they can be re-added in one tap. */
export const frequentFoods = (db: SQLiteDatabase) => db.getAllAsync<{ name: string; kcal: number | null; protein: number | null; n: number }>(
  'SELECT name, kcal, protein, COUNT(*) n FROM meals WHERE deleted_at IS NULL GROUP BY lower(name) ORDER BY n DESC, MAX(created_at) DESC LIMIT 12');

// Workouts -------------------------------------------------------------------
export const listWorkouts = (db: SQLiteDatabase, days = 90) =>
  db.getAllAsync<Workout>('SELECT * FROM workouts WHERE deleted_at IS NULL AND day >= ? ORDER BY day DESC, created_at DESC', addDays(today(), -days));
export const getWorkout = (db: SQLiteDatabase, id: string) => db.getFirstAsync<Workout>('SELECT * FROM workouts WHERE id = ? AND deleted_at IS NULL', id);
export async function saveWorkout(db: SQLiteDatabase, w: Omit<Workout, 'id'> & { id?: string }) {
  if (!w.id) return ins(db, 'INSERT INTO workouts (id, day, type, minutes, distance, kcal, intensity, sets, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    w.day, w.type, w.minutes, w.distance, w.kcal, w.intensity, w.sets, w.note);
  await db.runAsync('UPDATE workouts SET day = ?, type = ?, minutes = ?, distance = ?, kcal = ?, intensity = ?, sets = ?, note = ?, updated_at = ? WHERE id = ?',
    w.day, w.type, w.minutes, w.distance, w.kcal, w.intensity, w.sets, w.note, nowMs(), w.id);
  return w.id;
}
export const deleteWorkout = (db: SQLiteDatabase, id: string) => soft(db, 'workouts', id);
/** Best weight per exercise, for personal records. */
export function records(ws: Workout[]) {
  const best = new Map<string, SetRow & { day: string }>();
  for (const w of ws) for (const s of JSON.parse(w.sets ?? '[]') as SetRow[]) {
    const b = best.get(s.exercise.toLowerCase());
    if (s.exercise && (!b || s.weight > b.weight || (s.weight === b.weight && s.reps > b.reps))) best.set(s.exercise.toLowerCase(), { ...s, day: w.day });
  }
  return [...best.values()].sort((a, b) => a.exercise.localeCompare(b.exercise));
}

// Medication -----------------------------------------------------------------
export const listMeds = (db: SQLiteDatabase) => db.getAllAsync<Med>('SELECT * FROM meds WHERE deleted_at IS NULL ORDER BY active DESC, name');
export const getMed = (db: SQLiteDatabase, id: string) => db.getFirstAsync<Med>('SELECT * FROM meds WHERE id = ? AND deleted_at IS NULL', id);
export const medTimes = (m: Pick<Med, 'times'>) => (JSON.parse(m.times) as string[]).sort();
async function rescheduleMed(db: SQLiteDatabase, id: string) {
  const m = await getMed(db, id);
  const old = JSON.parse((await db.getFirstAsync<{ n: string | null }>('SELECT notif_ids n FROM meds WHERE id = ?', id))?.n ?? '[]') as string[];
  for (const n of old) await Notifications.cancelScheduledNotificationAsync(n).catch(() => {});
  const ids: string[] = [];
  if (m && m.active && (await ensureNotifications())) {
    for (const t of medTimes(m)) {
      const [hour, minute] = t.split(':').map(Number);
      for (let i = 0; i < 7; i++) {
        if (m.schedule[i] !== '1') continue;
        ids.push(await Notifications.scheduleNotificationAsync({
          content: { title: `Take ${m.name}`, body: m.dose ?? 'Medication reminder' },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: ((i + 1) % 7) + 1, hour, minute, channelId: 'reminders' },
        }));
      }
    }
  }
  await db.runAsync('UPDATE meds SET notif_ids = ? WHERE id = ?', JSON.stringify(ids), id);
}
export async function saveMed(db: SQLiteDatabase, m: Omit<Med, 'id' | 'notif_ids'> & { id?: string }) {
  let id = m.id;
  if (!id) id = await ins(db, 'INSERT INTO meds (id, name, dose, times, schedule, stock, active, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', m.name, m.dose, m.times, m.schedule, m.stock, m.active, m.note);
  else await db.runAsync('UPDATE meds SET name = ?, dose = ?, times = ?, schedule = ?, stock = ?, active = ?, note = ?, updated_at = ? WHERE id = ?', m.name, m.dose, m.times, m.schedule, m.stock, m.active, m.note, nowMs(), id);
  await rescheduleMed(db, id);
  return id;
}
export async function deleteMed(db: SQLiteDatabase, id: string) {
  await db.runAsync('UPDATE meds SET active = 0, updated_at = CAST((julianday() - 2440587.5) * 86400000 AS INTEGER) WHERE id = ?', id);
  await rescheduleMed(db, id);
  await soft(db, 'meds', id);
}
export const medLogs = (db: SQLiteDatabase, from: string, to = today()) =>
  db.getAllAsync<{ med_id: string; day: string; slot: string }>('SELECT med_id, day, slot FROM med_logs WHERE day BETWEEN ? AND ? AND deleted_at IS NULL', from, to);
/** Ticks or unticks one dose; stock goes down or back up by one. */
export async function toggleDose(db: SQLiteDatabase, m: Med, slot: string, day = today()) {
  // Soft delete and revive, so unticking a dose also reaches synced phones.
  const now = nowMs();
  const r = await db.runAsync('UPDATE med_logs SET deleted_at = ?, updated_at = ? WHERE med_id = ? AND day = ? AND slot = ? AND deleted_at IS NULL', now, now, m.id, day, slot);
  if (r.changes) { if (m.stock !== null) await db.runAsync("UPDATE meds SET stock = stock + 1, updated_at = CAST((julianday() - 2440587.5) * 86400000 AS INTEGER) WHERE id = ?", m.id); return false; }
  await db.runAsync(
    'INSERT INTO med_logs (id, med_id, day, slot, taken_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(med_id, day, slot) DO UPDATE SET deleted_at = NULL, taken_at = excluded.taken_at, updated_at = excluded.updated_at',
    Crypto.randomUUID(), m.id, day, slot, now, now, now,
  );
  if (m.stock !== null) await db.runAsync('UPDATE meds SET stock = MAX(0, stock - 1), updated_at = CAST((julianday() - 2440587.5) * 86400000 AS INTEGER) WHERE id = ?', m.id);
  return true;
}
/** Days of medication left at the current number of daily doses. */
export function daysLeft(m: Med) {
  if (m.stock === null) return null;
  const perWeek = medTimes(m).length * [...m.schedule].filter((c) => c === '1').length;
  return perWeek ? Math.floor(m.stock / (perWeek / 7)) : null;
}
