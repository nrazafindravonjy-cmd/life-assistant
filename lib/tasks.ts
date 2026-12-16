import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { addDays, nextOccurrence, parseDay, parseRule } from './dates';
import { nowMs, today } from './db';
import { cancelReminder, scheduleReminder } from './notify';

export type Status = 'todo' | 'doing' | 'done';
export type Task = {
  id: string; title: string; notes: string | null; done: number; status: Status; priority: number;
  due_date: string | null; project_id: string | null; parent_id: string | null; recurrence: string | null;
  reminder_at: number | null; notif_id: string | null; completed_at: number | null; sort: number;
  project_name?: string | null; sub_total?: number; sub_done?: number; tags?: string | null;
};
export type Project = { id: string; name: string; color: string | null; open?: number };
export type Tag = { id: string; name: string };

export const priorityColors = ['transparent', '#2F5D7C', '#B7791F', '#B4432E'];
export const priorityNames = ['None', 'Low', 'Medium', 'High'];
export const projectColors = ['#2F5D7C', '#5F86A3', '#4F7A63', '#B7791F', '#B4432E', '#6B5B95', '#141414'];

const SELECT = `
  SELECT t.*, p.name AS project_name,
    (SELECT COUNT(*) FROM tasks s WHERE s.parent_id = t.id AND s.deleted_at IS NULL) AS sub_total,
    (SELECT COUNT(*) FROM tasks s WHERE s.parent_id = t.id AND s.deleted_at IS NULL AND s.done = 1) AS sub_done,
    (SELECT GROUP_CONCAT(g.name, ' ') FROM task_tags tt JOIN tags g ON g.id = tt.tag_id
       WHERE tt.task_id = t.id AND tt.deleted_at IS NULL) AS tags
  FROM tasks t LEFT JOIN projects p ON p.id = t.project_id AND p.deleted_at IS NULL
  WHERE t.deleted_at IS NULL`;
const ORDER = ' ORDER BY t.done, t.due_date IS NULL, t.due_date, t.priority DESC, t.sort, t.created_at';

export type View = 'today' | 'upcoming' | 'inbox' | 'all' | 'done';

export function listTasks(db: SQLiteDatabase, view: View, search = '') {
  const d = today();
  const q = search.trim() ? ` AND (t.title LIKE ? OR t.notes LIKE ?)` : '';
  const qa = search.trim() ? [`%${search.trim()}%`, `%${search.trim()}%`] : [];
  const top = ' AND t.parent_id IS NULL';
  switch (view) {
    case 'today': return db.getAllAsync<Task>(`${SELECT}${top} AND t.done = 0 AND t.due_date <= ?${q}${ORDER}`, d, ...qa);
    case 'upcoming': return db.getAllAsync<Task>(`${SELECT}${top} AND t.done = 0 AND t.due_date > ?${q}${ORDER}`, d, ...qa);
    case 'inbox': return db.getAllAsync<Task>(`${SELECT}${top} AND t.done = 0 AND t.project_id IS NULL${q}${ORDER}`, ...qa);
    case 'all': return db.getAllAsync<Task>(`${SELECT}${top} AND t.done = 0${q}${ORDER}`, ...qa);
    case 'done': return db.getAllAsync<Task>(`${SELECT}${top} AND t.done = 1${q} ORDER BY t.completed_at DESC LIMIT 200`, ...qa);
  }
}

export const projectTasks = (db: SQLiteDatabase, projectId: string) =>
  db.getAllAsync<Task>(`${SELECT} AND t.parent_id IS NULL AND t.project_id = ?${ORDER}`, projectId);
export const subtasks = (db: SQLiteDatabase, parentId: string) =>
  db.getAllAsync<Task>(`${SELECT} AND t.parent_id = ? ORDER BY t.sort, t.created_at`, parentId);
export const getTask = (db: SQLiteDatabase, id: string) => db.getFirstAsync<Task>(`${SELECT} AND t.id = ?`, id);

export const listProjects = (db: SQLiteDatabase) =>
  db.getAllAsync<Project>(`SELECT p.id, p.name, p.color,
    (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.done = 0 AND t.parent_id IS NULL) AS open
    FROM projects p WHERE p.deleted_at IS NULL AND p.archived = 0 ORDER BY p.sort, p.created_at`);
export const listTags = (db: SQLiteDatabase) => db.getAllAsync<Tag>('SELECT id, name FROM tags WHERE deleted_at IS NULL ORDER BY name');
export const taskTagIds = async (db: SQLiteDatabase, taskId: string) =>
  (await db.getAllAsync<{ tag_id: string }>('SELECT tag_id FROM task_tags WHERE task_id = ? AND deleted_at IS NULL', taskId)).map((r) => r.tag_id);

export async function createProject(db: SQLiteDatabase, name: string, color: string) {
  const id = Crypto.randomUUID(), t = nowMs();
  await db.runAsync('INSERT INTO projects (id, name, color, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', id, name, color, t, t, t);
  return id;
}
export const updateProject = (db: SQLiteDatabase, id: string, name: string, color: string) =>
  db.runAsync('UPDATE projects SET name = ?, color = ?, updated_at = ? WHERE id = ?', name, color, nowMs(), id);
export async function deleteProject(db: SQLiteDatabase, id: string) {
  const t = nowMs();
  await db.runAsync('UPDATE projects SET deleted_at = ?, updated_at = ? WHERE id = ?', t, t, id);
  await db.runAsync('UPDATE tasks SET project_id = NULL, updated_at = ? WHERE project_id = ?', t, id);
}

export async function ensureTag(db: SQLiteDatabase, name: string) {
  const n = name.trim().toLowerCase();
  const found = await db.getFirstAsync<{ id: string; deleted_at: number | null }>('SELECT id, deleted_at FROM tags WHERE name = ?', n);
  if (found) {
    if (found.deleted_at) await db.runAsync('UPDATE tags SET deleted_at = NULL, updated_at = ? WHERE id = ?', nowMs(), found.id);
    return found.id;
  }
  const id = Crypto.randomUUID(), t = nowMs();
  await db.runAsync('INSERT INTO tags (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)', id, n, t, t);
  return id;
}

export async function setTaskTags(db: SQLiteDatabase, taskId: string, tagIds: string[]) {
  const t = nowMs();
  await db.runAsync('UPDATE task_tags SET deleted_at = ?, updated_at = ? WHERE task_id = ?', t, t, taskId);
  for (const tag of tagIds)
    await db.runAsync(`INSERT INTO task_tags (task_id, tag_id, created_at, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(task_id, tag_id) DO UPDATE SET deleted_at = NULL, updated_at = excluded.updated_at`, taskId, tag, t, t);
}

export type NewTask = Partial<Pick<Task, 'title' | 'notes' | 'priority' | 'due_date' | 'project_id' | 'parent_id' | 'recurrence' | 'status'>> & { title: string; tags?: string[] };

export async function createTask(db: SQLiteDatabase, n: NewTask) {
  const id = Crypto.randomUUID(), t = nowMs();
  await db.runAsync(
    `INSERT INTO tasks (id, title, notes, priority, due_date, project_id, parent_id, recurrence, status, sort, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, n.title, n.notes ?? null, n.priority ?? 0, n.due_date ?? null, n.project_id ?? null, n.parent_id ?? null,
    n.recurrence ?? null, n.status ?? 'todo', t, t, t);
  if (n.tags?.length) await setTaskTags(db, id, await Promise.all(n.tags.map((x) => ensureTag(db, x))));
  return id;
}

type Patch = Partial<Pick<Task, 'title' | 'notes' | 'priority' | 'due_date' | 'project_id' | 'recurrence' | 'status' | 'reminder_at' | 'notif_id'>>;
export async function updateTask(db: SQLiteDatabase, id: string, patch: Patch) {
  const keys = Object.keys(patch) as (keyof Patch)[];
  if (!keys.length) return;
  await db.runAsync(`UPDATE tasks SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    ...keys.map((k) => patch[k] ?? null), nowMs(), id);
}

/** Sets (or clears) the reminder and (re)schedules its notification. */
export async function setReminder(db: SQLiteDatabase, task: Task, at: number | null) {
  await cancelReminder(task.notif_id);
  const notif = at ? await scheduleReminder(task.title, task.project_name ?? 'Reminder', at) : null;
  await updateTask(db, task.id, { reminder_at: at, notif_id: notif });
}

/**
 * Completes a task. A recurring task instead moves to its next occurrence
 * (its reminder moves by the same number of days) and its subtasks reopen.
 */
export async function toggleDone(db: SQLiteDatabase, task: Task) {
  const t = nowMs();
  const rule = parseRule(task.recurrence);
  if (!task.done && rule) {
    const from = task.due_date ?? today();
    const next = nextOccurrence(from, rule);
    await db.runAsync('UPDATE tasks SET due_date = ?, status = ?, updated_at = ? WHERE id = ?', next, 'todo', t, task.id);
    await db.runAsync('UPDATE tasks SET done = 0, status = ?, completed_at = NULL, updated_at = ? WHERE parent_id = ?', 'todo', t, task.id);
    if (task.reminder_at) {
      const shift = parseDay(next).getTime() - parseDay(from).getTime();
      await setReminder(db, { ...task, due_date: next }, task.reminder_at + shift);
    }
    return 'rescheduled' as const;
  }
  const done = task.done ? 0 : 1;
  await db.runAsync('UPDATE tasks SET done = ?, status = ?, completed_at = ?, updated_at = ? WHERE id = ?',
    done, done ? 'done' : 'todo', done ? t : null, t, task.id);
  if (done) await cancelReminder(task.notif_id);
  return done ? ('done' as const) : ('reopened' as const);
}

export async function setStatus(db: SQLiteDatabase, task: Task, status: Status) {
  if ((status === 'done') !== !!task.done) return toggleDone(db, { ...task, recurrence: status === 'done' ? task.recurrence : null });
  await updateTask(db, task.id, { status });
}

export async function deleteTask(db: SQLiteDatabase, task: Task) {
  const t = nowMs();
  await cancelReminder(task.notif_id);
  await db.runAsync('UPDATE tasks SET deleted_at = ?, updated_at = ? WHERE id = ? OR parent_id = ?', t, t, task.id, task.id);
}

export const restoreTask = (db: SQLiteDatabase, id: string) =>
  db.runAsync('UPDATE tasks SET deleted_at = NULL, updated_at = ? WHERE id = ? OR parent_id = ?', nowMs(), id, id);

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/**
 * Quick-add syntax: "Pay rent tomorrow !3 #home @money every month".
 * !1–!3 priority · #project · @tag · today / tomorrow / monday… / in 3 days · every day|weekday|week|month|year.
 */
export function parseQuickAdd(input: string, projects: Project[]) {
  let s = ` ${input} `;
  const out: NewTask & { projectName?: string } = { title: '' };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = s.match(re);
    if (m) { fn(m); s = s.replace(m[0], ' '); }
  };
  take(/\s!([1-3])\s/, (m) => (out.priority = Number(m[1])));
  take(/\severy\s+(?:(\d+)\s+)?(day|weekday|week|month|year)s?\s/i, (m) => {
    out.recurrence = `${m[2].toLowerCase()}:${m[1] ?? 1}`;
    out.due_date ??= today();
  });
  take(/\s(today|tod)\s/i, () => (out.due_date = today()));
  take(/\s(tomorrow|tmr)\s/i, () => (out.due_date = addDays(today(), 1)));
  take(/\sin\s+(\d+)\s+days?\s/i, (m) => (out.due_date = addDays(today(), Number(m[1]))));
  take(new RegExp(`\\s(${WEEKDAYS.join('|')})\\s`, 'i'), (m) => {
    const target = WEEKDAYS.indexOf(m[1].toLowerCase());
    const diff = (target - new Date().getDay() + 7) % 7 || 7;
    out.due_date = addDays(today(), diff);
  });
  take(/\s#(\S+)\s/, (m) => {
    const p = projects.find((x) => x.name.toLowerCase().replace(/\s+/g, '') === m[1].toLowerCase());
    if (p) out.project_id = p.id; else out.projectName = m[1];
  });
  const tags: string[] = [];
  let m: RegExpMatchArray | null;
  while ((m = s.match(/\s@(\S+)\s/))) { tags.push(m[1]); s = s.replace(m[0], ' '); }
  if (tags.length) out.tags = tags;
  out.title = s.replace(/\s+/g, ' ').trim();
  return out;
}
