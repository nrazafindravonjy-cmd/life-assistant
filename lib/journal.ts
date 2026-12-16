import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import { addDays } from './dates';
import { nowMs, today } from './db';

export type Entry = {
  id: string; day: string; mood: number | null; energy: number | null; title: string | null; body: string | null;
  gratitude: string | null; activities: string | null; photos: string | null; prompt: string | null; tags: string | null;
  favorite: number; created_at: number;
};

export const moodLabels = ['', 'Awful', 'Low', 'Okay', 'Good', 'Great'];
export const moodColors = ['transparent', '#B4432E', '#C9853A', '#9AA5AE', '#5F86A3', '#2F5D7C'];
export const energyLabels = ['', 'Drained', 'Tired', 'Steady', 'Active', 'Charged'];
export const activityList = [
  'Work', 'Study', 'Exercise', 'Walk', 'Family', 'Friends', 'Partner', 'Reading', 'Music', 'Cooking', 'Cleaning',
  'Shopping', 'Gaming', 'Movies', 'Nature', 'Prayer', 'Meditation', 'Travel', 'Good sleep', 'Bad sleep', 'Healthy food', 'Junk food', 'Rest', 'Sick',
];
export const prompts = [
  'What made you smile today?', 'What drained your energy, and what restored it?', 'What did you learn today?',
  'What would make tomorrow great?', 'What are you avoiding, and why?', 'Describe a moment you want to remember.',
  'What is one thing you would do differently today?', 'Who helped you recently, and how?', 'What are you proud of this week?',
  'What is worrying you? Write it down, then write one next step.', 'What does your ideal day look like?',
  'Which value did you live by today?', 'What surprised you today?', 'What do you need more of right now?',
  'Write a letter to yourself one year from now.', 'What small win can you celebrate?', 'What did your body tell you today?',
  'What is something you are looking forward to?', 'Where did you spend your attention today?', 'What can you let go of?',
];
export const randomPrompt = (not?: string | null) => {
  const pool = prompts.filter((x) => x !== not);
  return pool[Math.floor(Math.random() * pool.length)];
};

export const arr = (s: string | null): string[] => { try { return s ? JSON.parse(s) : []; } catch { return []; } };

export function listEntries(db: SQLiteDatabase, q = '', favorites = false) {
  const like = `%${q.trim()}%`;
  return db.getAllAsync<Entry>(
    `SELECT * FROM journal WHERE deleted_at IS NULL ${favorites ? 'AND favorite = 1' : ''}
     AND (? = '' OR title LIKE ? OR body LIKE ? OR gratitude LIKE ? OR tags LIKE ? OR activities LIKE ?)
     ORDER BY day DESC, created_at DESC`, q.trim(), like, like, like, like, like);
}
export const entriesBetween = (db: SQLiteDatabase, from: string, to: string) =>
  db.getAllAsync<Entry>('SELECT * FROM journal WHERE deleted_at IS NULL AND day BETWEEN ? AND ? ORDER BY day, created_at', from, to);
export const getEntry = (db: SQLiteDatabase, id: string) => db.getFirstAsync<Entry>('SELECT * FROM journal WHERE id = ? AND deleted_at IS NULL', id);

export async function createEntry(db: SQLiteDatabase, day = today()) {
  const id = Crypto.randomUUID(), t = nowMs();
  await db.runAsync('INSERT INTO journal (id, day, prompt, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', id, day, randomPrompt(), t, t);
  return id;
}
type Patch = Partial<Omit<Entry, 'id' | 'created_at'>>;
export async function updateEntry(db: SQLiteDatabase, id: string, x: Patch) {
  const keys = Object.keys(x) as (keyof Patch)[];
  if (!keys.length) return;
  await db.runAsync(`UPDATE journal SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    ...keys.map((k) => x[k] ?? null), nowMs(), id);
}
export async function deleteEntry(db: SQLiteDatabase, e: Entry) {
  await db.runAsync('UPDATE journal SET deleted_at = ?, updated_at = ? WHERE id = ?', nowMs(), nowMs(), e.id);
  for (const u of arr(e.photos)) { try { new File(u).delete(); } catch {} }
}
/** Empty entries (no mood, no words, no photo) are removed when leaving the editor. */
export async function purgeEmptyEntries(db: SQLiteDatabase) {
  await db.runAsync(`DELETE FROM journal WHERE mood IS NULL AND energy IS NULL AND COALESCE(title,'') = '' AND COALESCE(body,'') = ''
    AND COALESCE(gratitude,'[]') IN ('[]','["","",""]') AND COALESCE(photos,'[]') = '[]' AND COALESCE(activities,'[]') = '[]'`);
}

/** Copies a picked image into the app's private folder so it survives the picker cache being cleared. */
export async function keepPhoto(uri: string) {
  const dir = new Directory(Paths.document, 'journal');
  if (!dir.exists) dir.create({ idempotent: true, intermediates: true });
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase() ?? 'jpg';
  const dest = new File(dir, `${Crypto.randomUUID()}.${ext.length <= 4 ? ext : 'jpg'}`);
  await new File(uri).copy(dest);
  return dest.uri;
}
export const removePhoto = (uri: string) => { try { new File(uri).delete(); } catch {} };

export function streak(days: Set<string>) {
  let d = today(), n = 0;
  if (!days.has(d)) d = addDays(d, -1);
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

export async function insights(db: SQLiteDatabase, span = 30) {
  const from = addDays(today(), -(span - 1));
  const all = await db.getAllAsync<Pick<Entry, 'day' | 'mood' | 'energy' | 'activities'>>(
    'SELECT day, mood, energy, activities FROM journal WHERE deleted_at IS NULL ORDER BY day');
  const days = new Set(all.map((e) => e.day));
  const recent = all.filter((e) => e.day >= from);
  const moods = recent.filter((e) => e.mood).map((e) => e.mood!);
  const energies = recent.filter((e) => e.energy).map((e) => e.energy!);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const dist = [1, 2, 3, 4, 5].map((m) => moods.filter((x) => x === m).length);
  const base = avg(moods);
  const act = new Map<string, number[]>();
  for (const e of recent) if (e.mood) for (const a of arr(e.activities)) act.set(a, [...(act.get(a) ?? []), e.mood]);
  const effects = [...act.entries()].filter(([, v]) => v.length >= 2 && base !== null)
    .map(([a, v]) => ({ activity: a, n: v.length, delta: avg(v)! - base! }))
    .sort((x, y) => y.delta - x.delta);
  const byDay = new Map<string, number[]>();
  for (const e of recent) if (e.mood) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e.mood]);
  const series = Array.from({ length: span }, (_, i) => { const d = addDays(from, i); const v = byDay.get(d); return { day: d, mood: v ? avg(v) : null }; });
  return { total: all.length, streak: streak(days), avgMood: base, avgEnergy: avg(energies), dist, effects, series, daysWritten: [...days].filter((d) => d >= from).length };
}
