import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { nowMs } from './db';
import { cancelReminder, scheduleReminder } from './notify';

/* ───────────── Quick notes (Keep-like) ───────────── */

export type Item = { id: string; text: string; done: boolean };
export type Note = {
  id: string; title: string; body: string; items: string | null; color: string | null; pinned: number; archived: number;
  labels: string; reminder_at: number | null; notif_id: string | null; updated_at: number;
};
/** Soft card tints that stay readable in both themes (text stays dark on them). */
export const noteColors = [null, '#DCE6EE', '#D9E8DC', '#F3E3D3', '#F3DCD4', '#E2DCF2', '#EFE7C8'];
export const uid = () => Crypto.randomUUID();
export const parseItems = (n: Pick<Note, 'items'>): Item[] => (n.items ? JSON.parse(n.items) : []);

export function listNotes(db: SQLiteDatabase, opts: { archived?: boolean; label?: string; search?: string }) {
  const where = ['deleted_at IS NULL', `archived = ${opts.archived ? 1 : 0}`];
  const args: string[] = [];
  if (opts.label) { where.push(`(' ' || labels || ' ') LIKE ?`); args.push(`% ${opts.label} %`); }
  if (opts.search?.trim()) { where.push('(title LIKE ? OR body LIKE ? OR items LIKE ?)'); const q = `%${opts.search.trim()}%`; args.push(q, q, q); }
  return db.getAllAsync<Note>(`SELECT * FROM notes WHERE ${where.join(' AND ')} ORDER BY pinned DESC, updated_at DESC`, ...args);
}
export async function allLabels(db: SQLiteDatabase) {
  const rows = await db.getAllAsync<{ labels: string }>(`SELECT labels FROM notes WHERE deleted_at IS NULL AND labels != ''`);
  return [...new Set(rows.flatMap((r) => r.labels.split(' ').filter(Boolean)))].sort();
}
export const getNote = (db: SQLiteDatabase, id: string) => db.getFirstAsync<Note>('SELECT * FROM notes WHERE id = ? AND deleted_at IS NULL', id);

export async function createNote(db: SQLiteDatabase, checklist = false, label = '') {
  const id = uid(), t = nowMs();
  await db.runAsync('INSERT INTO notes (id, items, labels, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', id, checklist ? '[]' : null, label, t, t);
  return id;
}
type NotePatch = Partial<Pick<Note, 'title' | 'body' | 'items' | 'color' | 'pinned' | 'archived' | 'labels' | 'reminder_at' | 'notif_id'>>;
export async function updateNote(db: SQLiteDatabase, id: string, patch: NotePatch) {
  const k = Object.keys(patch) as (keyof NotePatch)[];
  if (k.length) await db.runAsync(`UPDATE notes SET ${k.map((x) => `${x} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...k.map((x) => patch[x] ?? null), nowMs(), id);
}
export async function setNoteReminder(db: SQLiteDatabase, n: Note, at: number | null) {
  await cancelReminder(n.notif_id);
  const nid = at ? await scheduleReminder(n.title || 'Note', n.body.slice(0, 120) || 'Reminder', at) : null;
  await updateNote(db, n.id, { reminder_at: at, notif_id: nid });
}
export async function deleteNote(db: SQLiteDatabase, n: Note) {
  await cancelReminder(n.notif_id);
  await db.runAsync('UPDATE notes SET deleted_at = ?, updated_at = ? WHERE id = ?', nowMs(), nowMs(), n.id);
}
/** Deletes notes left completely empty (e.g. "new note" then back). */
export const purgeEmptyNotes = (db: SQLiteDatabase) =>
  db.runAsync(`DELETE FROM notes WHERE title = '' AND body = '' AND (items IS NULL OR items = '[]') AND labels = '' AND reminder_at IS NULL`);

/* ───────────── Pages & databases (Notion-like) ───────────── */

export type BlockType = 'text' | 'h1' | 'h2' | 'h3' | 'bullet' | 'number' | 'todo' | 'toggle' | 'quote' | 'code' | 'divider' | 'callout';
export type Block = { id: string; type: BlockType; text: string; checked?: boolean; body?: string; open?: boolean };
export const blockTypes: [BlockType, string][] = [
  ['text', 'Text'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3'], ['bullet', 'Bullet'], ['number', 'Numbered'],
  ['todo', 'To-do'], ['toggle', 'Toggle'], ['quote', 'Quote'], ['callout', 'Callout'], ['code', 'Code'], ['divider', 'Divider'],
];

export type PropType = 'text' | 'number' | 'select' | 'multi' | 'checkbox' | 'date' | 'url';
export type Option = { id: string; name: string; color: string };
export type Prop = { id: string; name: string; type: PropType; options?: Option[] };
export type ViewKind = 'table' | 'board' | 'list' | 'gallery' | 'calendar';
export type Schema = {
  props: Prop[]; view: ViewKind; groupBy?: string; sortBy?: string; sortDir?: 'asc' | 'desc';
  filter?: { prop: string; value: string } | null;
};
export type Page = {
  id: string; parent_id: string | null; kind: 'page' | 'database'; title: string; blocks: string; schema: string | null;
  props: string; favorite: number; updated_at: number; children?: number;
};
export const propTypes: [PropType, string][] = [['text', 'Text'], ['number', 'Number'], ['select', 'Select'], ['multi', 'Multi-select'], ['checkbox', 'Checkbox'], ['date', 'Date'], ['url', 'Link']];
export const optionColors = ['#DCE6EE', '#D9E8DC', '#F3E3D3', '#F3DCD4', '#E2DCF2', '#EFE7C8', '#E5E5E5'];

export const parseBlocks = (p: Pick<Page, 'blocks'>): Block[] => JSON.parse(p.blocks || '[]');
export const parseSchema = (p: Pick<Page, 'schema'>): Schema => (p.schema ? JSON.parse(p.schema) : { props: [], view: 'table' });
export const parseProps = (p: Pick<Page, 'props'>): Record<string, unknown> => JSON.parse(p.props || '{}');

const CHILDREN = `(SELECT COUNT(*) FROM pages c WHERE c.parent_id = p.id AND c.deleted_at IS NULL) AS children`;
export const getPage = (db: SQLiteDatabase, id: string) => db.getFirstAsync<Page>(`SELECT p.*, ${CHILDREN} FROM pages p WHERE p.id = ? AND p.deleted_at IS NULL`, id);
export const childPages = (db: SQLiteDatabase, parent: string | null, search = '') =>
  search.trim()
    ? db.getAllAsync<Page>(`SELECT p.*, ${CHILDREN} FROM pages p WHERE p.deleted_at IS NULL AND (p.title LIKE ? OR p.blocks LIKE ?) ORDER BY p.updated_at DESC LIMIT 100`, `%${search}%`, `%${search}%`)
    : db.getAllAsync<Page>(`SELECT p.*, ${CHILDREN} FROM pages p WHERE p.deleted_at IS NULL AND p.parent_id ${parent ? '= ?' : 'IS NULL'} ORDER BY p.favorite DESC, p.sort, p.created_at`, ...(parent ? [parent] : []));
export const favoritePages = (db: SQLiteDatabase) => db.getAllAsync<Page>(`SELECT p.*, ${CHILDREN} FROM pages p WHERE p.deleted_at IS NULL AND p.favorite = 1 ORDER BY p.title`);

/** Path from the root to this page, for breadcrumbs. */
export async function breadcrumbs(db: SQLiteDatabase, id: string) {
  const out: Page[] = [];
  let cur = await getPage(db, id);
  for (let i = 0; cur?.parent_id && i < 20; i++) { cur = await getPage(db, cur.parent_id); if (cur) out.unshift(cur); }
  return out;
}

export async function createPage(db: SQLiteDatabase, parent: string | null, init: Partial<Pick<Page, 'kind' | 'title' | 'blocks' | 'schema' | 'props'>> = {}) {
  const id = uid(), t = nowMs();
  await db.runAsync('INSERT INTO pages (id, parent_id, kind, title, blocks, schema, props, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id, parent, init.kind ?? 'page', init.title ?? '', init.blocks ?? '[]', init.schema ?? null, init.props ?? '{}', t, t, t);
  return id;
}
type PagePatch = Partial<Pick<Page, 'title' | 'blocks' | 'schema' | 'props' | 'favorite' | 'parent_id'>>;
export async function updatePage(db: SQLiteDatabase, id: string, patch: PagePatch) {
  const k = Object.keys(patch) as (keyof PagePatch)[];
  if (k.length) await db.runAsync(`UPDATE pages SET ${k.map((x) => `${x} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...k.map((x) => patch[x] ?? null), nowMs(), id);
}
/** Soft-deletes a page and everything nested under it. */
export async function deletePage(db: SQLiteDatabase, id: string) {
  const t = nowMs();
  await db.runAsync(`WITH RECURSIVE sub(id) AS (SELECT ? UNION ALL SELECT p.id FROM pages p JOIN sub ON p.parent_id = sub.id)
    UPDATE pages SET deleted_at = ?, updated_at = ? WHERE id IN (SELECT id FROM sub)`, id, t, t);
}

const b = (type: BlockType, text = '', extra: Partial<Block> = {}): Block => ({ id: uid(), type, text, ...extra });
export const templates: { id: string; name: string; blurb: string; make: () => { title: string; blocks: Block[] } }[] = [
  { id: 'blank', name: 'Blank page', blurb: 'Start from nothing.', make: () => ({ title: '', blocks: [b('text')] }) },
  { id: 'meeting', name: 'Meeting notes', blurb: 'Agenda, notes, action items.', make: () => ({ title: 'Meeting — ', blocks: [b('callout', 'Date · Attendees'), b('h2', 'Agenda'), b('bullet'), b('h2', 'Notes'), b('text'), b('h2', 'Action items'), b('todo')] }) },
  { id: 'project', name: 'Project brief', blurb: 'Goal, scope, milestones, risks.', make: () => ({ title: 'Project — ', blocks: [b('h2', 'Goal'), b('text'), b('h2', 'Scope'), b('bullet'), b('h2', 'Milestones'), b('todo'), b('h2', 'Risks'), b('bullet')] }) },
  { id: 'weekly', name: 'Weekly review', blurb: 'Wins, lessons, next week.', make: () => ({ title: 'Week review', blocks: [b('h2', 'Wins'), b('bullet'), b('h2', 'What I learned'), b('bullet'), b('h2', 'Next week'), b('todo')] }) },
  { id: 'study', name: 'Study notes', blurb: 'Key ideas, questions, summary.', make: () => ({ title: '', blocks: [b('h2', 'Key ideas'), b('bullet'), b('h2', 'Questions'), b('toggle', 'Question', { body: 'Answer' }), b('h2', 'Summary'), b('quote')] }) },
];
const opt = (name: string, i: number): Option => ({ id: uid(), name, color: optionColors[i % optionColors.length] });
export const databaseTemplates: { id: string; name: string; blurb: string; make: () => Schema }[] = [
  { id: 'empty', name: 'Empty database', blurb: 'Your own columns.', make: () => ({ props: [{ id: uid(), name: 'Tags', type: 'multi', options: [] }], view: 'table' }) },
  { id: 'reading', name: 'Reading list', blurb: 'Books with status and rating.', make: () => { const st: Prop = { id: uid(), name: 'Status', type: 'select', options: ['To read', 'Reading', 'Finished'].map(opt) }; return { props: [st, { id: uid(), name: 'Author', type: 'text' }, { id: uid(), name: 'Rating', type: 'number' }, { id: uid(), name: 'Finished on', type: 'date' }], view: 'board', groupBy: st.id }; } },
  { id: 'projects', name: 'Projects tracker', blurb: 'Status, priority and deadline.', make: () => { const st: Prop = { id: uid(), name: 'Status', type: 'select', options: ['Idea', 'Active', 'Paused', 'Done'].map(opt) }; return { props: [st, { id: uid(), name: 'Priority', type: 'select', options: ['Low', 'Medium', 'High'].map(opt) }, { id: uid(), name: 'Deadline', type: 'date' }, { id: uid(), name: 'Done', type: 'checkbox' }], view: 'board', groupBy: st.id }; } },
  { id: 'ideas', name: 'Ideas', blurb: 'Capture and tag ideas.', make: () => ({ props: [{ id: uid(), name: 'Tags', type: 'multi', options: ['Business', 'Personal', 'Creative'].map(opt) }, { id: uid(), name: 'Link', type: 'url' }], view: 'gallery' }) },
];

/** Value of a property as display text. */
export function propText(prop: Prop, v: unknown): string {
  if (v === undefined || v === null || v === '') return '';
  if (prop.type === 'checkbox') return v ? '✓' : '';
  if (prop.type === 'select') return prop.options?.find((o) => o.id === v)?.name ?? '';
  if (prop.type === 'multi') return (v as string[]).map((id) => prop.options?.find((o) => o.id === id)?.name).filter(Boolean).join(', ');
  return String(v);
}
