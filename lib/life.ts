import * as Crypto from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { addDays, parseDay } from './dates';
import { nowMs, today } from './db';
import { cancelReminder, ensureNotifications, scheduleReminder } from './notify';

export type Row = Record<string, string | number | null> & { id: string };
const T = () => nowMs();
const soft = (db: SQLiteDatabase, table: string, id: string) => db.runAsync(`UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ?`, T(), T(), id);

// Generic collections (people, media, documents, things, vault) ---------------
export type FieldType = 'text' | 'multiline' | 'number' | 'money' | 'date' | 'choice' | 'rating' | 'secret' | 'photos';
export type FieldSpec = { key: string; label: string; type: FieldType; options?: string[]; placeholder?: string };
export type Collection = {
  table: string; name: string; single: string; blurb: string; fields: FieldSpec[];
  title: (r: Row) => string; subtitle: (r: Row) => string; filterKey?: string; order: string; locked?: boolean;
};
const ageOn = (b: string) => { const d = parseDay(b), n = new Date(); return n.getFullYear() - d.getFullYear() - (n < new Date(n.getFullYear(), d.getMonth(), d.getDate()) ? 1 : 0); };
export function nextBirthday(b: string) {
  const d = parseDay(b), n = parseDay(today());
  let x = new Date(n.getFullYear(), d.getMonth(), d.getDate());
  if (x < n) x = new Date(n.getFullYear() + 1, d.getMonth(), d.getDate());
  return Math.round((x.getTime() - n.getTime()) / 86_400_000);
}

export const collections: Record<string, Collection> = {
  people: {
    table: 'people', name: 'People', single: 'person', blurb: 'Birthdays, gift ideas and keeping in touch.', order: 'name COLLATE NOCASE',
    filterKey: 'relation',
    fields: [
      { key: 'name', label: 'Name', type: 'text' }, { key: 'relation', label: 'Relation', type: 'choice', options: ['Family', 'Friend', 'Partner', 'Colleague', 'Other'] },
      { key: 'birthday', label: 'Birthday (yearly reminder at 9:00)', type: 'date' }, { key: 'phone', label: 'Phone', type: 'text' },
      { key: 'last_contact', label: 'Last contact', type: 'date' }, { key: 'gifts', label: 'Gift ideas', type: 'multiline' }, { key: 'note', label: 'Notes', type: 'multiline' },
    ],
    title: (r) => String(r.name),
    subtitle: (r) => [r.relation, r.birthday && `birthday in ${nextBirthday(String(r.birthday))} days, turns ${ageOn(String(r.birthday)) + 1}`,
      r.last_contact && `last talked ${-Math.round((parseDay(String(r.last_contact)).getTime() - parseDay(today()).getTime()) / 86_400_000)} days ago`].filter(Boolean).join(' · '),
  },
  media: {
    table: 'media', name: 'Books & media', single: 'title', blurb: 'Books, films, series, games, podcasts.', order: "CASE status WHEN 'doing' THEN 0 WHEN 'want' THEN 1 ELSE 2 END, updated_at DESC",
    filterKey: 'kind',
    fields: [
      { key: 'title', label: 'Title', type: 'text' }, { key: 'kind', label: 'Type', type: 'choice', options: ['Book', 'Film', 'Series', 'Game', 'Podcast', 'Course'] },
      { key: 'creator', label: 'Author / director', type: 'text' }, { key: 'status', label: 'Status', type: 'choice', options: ['want', 'doing', 'done', 'dropped'] },
      { key: 'progress', label: 'Progress', type: 'text', placeholder: 'Page 120, S2E4…' }, { key: 'rating', label: 'Rating', type: 'rating' },
      { key: 'finished', label: 'Finished on', type: 'date' }, { key: 'note', label: 'Notes & quotes', type: 'multiline' },
    ],
    title: (r) => String(r.title), subtitle: (r) => [r.kind, r.creator, { want: 'Want to', doing: 'In progress', done: 'Finished', dropped: 'Dropped' }[String(r.status)], r.rating && '★'.repeat(Number(r.rating))].filter(Boolean).join(' · '),
  },
  docs: {
    table: 'docs', name: 'Documents', single: 'document', blurb: 'ID, passport, licence, insurance — photos and expiry alerts.', order: 'expires IS NULL, expires, name',
    fields: [
      { key: 'name', label: 'Name', type: 'text' }, { key: 'kind', label: 'Type', type: 'choice', options: ['ID', 'Passport', 'Licence', 'Insurance', 'Certificate', 'Contract', 'Receipt', 'Other'] },
      { key: 'number', label: 'Number', type: 'text' }, { key: 'expires', label: 'Expires (reminder 30 days before)', type: 'date' },
      { key: 'photos', label: 'Scans', type: 'photos' }, { key: 'note', label: 'Notes', type: 'multiline' },
    ],
    title: (r) => String(r.name), subtitle: (r) => [r.kind, r.expires && (String(r.expires) < today() ? `expired ${r.expires}` : `expires ${r.expires}`)].filter(Boolean).join(' · '),
  },
  assets: {
    table: 'assets', name: 'Things & vehicle', single: 'item', blurb: 'What you own, warranties, and vehicle upkeep.', order: 'kind, name', filterKey: 'kind',
    fields: [
      { key: 'name', label: 'Name', type: 'text' }, { key: 'kind', label: 'Type', type: 'choice', options: ['vehicle', 'electronics', 'furniture', 'appliance', 'item'] },
      { key: 'place', label: 'Where it is', type: 'text' }, { key: 'value', label: 'Value (Ar)', type: 'money' },
      { key: 'bought', label: 'Bought on', type: 'date' }, { key: 'warranty', label: 'Warranty until', type: 'date' }, { key: 'note', label: 'Notes', type: 'multiline' },
    ],
    title: (r) => String(r.name), subtitle: (r) => [r.kind, r.place, r.warranty && `warranty ${String(r.warranty) < today() ? 'ended' : 'until'} ${r.warranty}`].filter(Boolean).join(' · '),
  },
  vault: {
    table: 'vault', name: 'Vault', single: 'login', blurb: 'Passwords and codes, behind your fingerprint.', order: 'name COLLATE NOCASE', locked: true,
    fields: [
      { key: 'name', label: 'Name', type: 'text', placeholder: 'Bank, e-mail, Wi-Fi…' }, { key: 'username', label: 'Username', type: 'text' },
      { key: 'secret', label: 'Password / PIN', type: 'secret' }, { key: 'url', label: 'Website', type: 'text' }, { key: 'note', label: 'Notes', type: 'multiline' },
    ],
    title: (r) => String(r.name), subtitle: (r) => String(r.username ?? ''),
  },
};

export function listRows(db: SQLiteDatabase, c: Collection, q = '') {
  const cols = c.fields.filter((f) => ['text', 'multiline', 'choice'].includes(f.type)).map((f) => f.key);
  const like = `%${q.trim()}%`;
  return db.getAllAsync<Row>(`SELECT * FROM ${c.table} WHERE deleted_at IS NULL AND (? = '' OR ${cols.map((k) => `${k} LIKE ?`).join(' OR ')}) ORDER BY ${c.order}`,
    q.trim(), ...cols.map(() => like));
}
export const getRow = (db: SQLiteDatabase, table: string, id: string) => db.getFirstAsync<Row>(`SELECT * FROM ${table} WHERE id = ? AND deleted_at IS NULL`, id);
export async function saveRow(db: SQLiteDatabase, c: Collection, r: Partial<Row>) {
  const keys = c.fields.map((f) => f.key);
  let id = r.id;
  if (id) await db.runAsync(`UPDATE ${c.table} SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...keys.map((k) => r[k] ?? null), T(), id);
  else {
    id = Crypto.randomUUID();
    await db.runAsync(`INSERT INTO ${c.table} (id, ${keys.join(', ')}, created_at, updated_at) VALUES (?, ${keys.map(() => '?').join(', ')}, ?, ?)`, id, ...keys.map((k) => r[k] ?? (k === 'photos' ? '[]' : k === 'status' ? 'want' : k === 'kind' ? c.fields.find((f) => f.key === 'kind')?.options?.[0] ?? null : null)), T(), T());
  }
  await remind(db, c, id);
  return id;
}
async function remind(db: SQLiteDatabase, c: Collection, id: string) {
  if (c.table !== 'people' && c.table !== 'docs') return;
  const r = await getRow(db, c.table, id);
  if (!r) return;
  await cancelReminder(r.notif_id as string | null);
  let nid: string | null = null;
  if (c.table === 'people' && r.birthday && (await ensureNotifications())) {
    const d = parseDay(String(r.birthday));
    nid = await Notifications.scheduleNotificationAsync({
      content: { title: `${r.name}'s birthday today`, body: r.gifts ? `Gift ideas: ${String(r.gifts).slice(0, 80)}` : 'Send them a message.' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.YEARLY, month: d.getMonth(), day: d.getDate(), hour: 9, minute: 0, channelId: 'reminders' },
    });
  }
  if (c.table === 'docs' && r.expires) {
    const at = parseDay(addDays(String(r.expires), -30)); at.setHours(9, 0, 0, 0);
    nid = await scheduleReminder(`${r.name} expires in 30 days`, `Expiry date ${r.expires}. Time to renew.`, at.getTime());
  }
  await db.runAsync(`UPDATE ${c.table} SET notif_id = ? WHERE id = ?`, nid, id);
}
export async function deleteRow(db: SQLiteDatabase, c: Collection, r: Row) {
  if (r.notif_id) await cancelReminder(String(r.notif_id));
  await soft(db, c.table, r.id);
}
export function generatePassword(len = 16) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?-_';
  const bytes = Crypto.getRandomBytes(len);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

// Asset logs (vehicle service, repairs) ---------------------------------------
export const assetLogs = (db: SQLiteDatabase, id: string) =>
  db.getAllAsync<{ id: string; day: string; what: string; cost: number | null; odometer: number | null; next_day: string | null }>(
    'SELECT * FROM asset_logs WHERE asset_id = ? AND deleted_at IS NULL ORDER BY day DESC', id);
export async function addAssetLog(db: SQLiteDatabase, assetId: string, what: string, cost: number | null, odometer: number | null, nextDay: string | null, assetName: string) {
  await db.runAsync('INSERT INTO asset_logs (id, asset_id, day, what, cost, odometer, next_day, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    Crypto.randomUUID(), assetId, today(), what, cost, odometer, nextDay, T(), T());
  if (nextDay) { const at = parseDay(nextDay); at.setHours(9, 0, 0, 0); await scheduleReminder(`${assetName}: ${what} due`, 'Scheduled maintenance', at.getTime()); }
}
export const deleteAssetLog = (db: SQLiteDatabase, id: string) => soft(db, 'asset_logs', id);

// Lists ----------------------------------------------------------------------
export type List = { id: string; name: string; kind: 'check' | 'shopping' | 'packing'; color: string | null; open: number; total: number };
export type ListItem = { id: string; list_id: string; text: string; qty: string | null; section: string | null; price: number | null; done: number };
export const sections = ['Produce', 'Meat & fish', 'Dairy', 'Bakery', 'Grocery', 'Drinks', 'Household', 'Hygiene', 'Other'];
const guessWords: [string, string[]][] = [
  ['Produce', ['tomato', 'onion', 'garlic', 'carrot', 'potato', 'banana', 'apple', 'lemon', 'salad', 'lettuce', 'brède', 'bredy', 'fruit', 'vegetable', 'ginger', 'avocado', 'mango']],
  ['Meat & fish', ['chicken', 'beef', 'pork', 'fish', 'zebu', 'akoho', 'henakisoa', 'shrimp', 'sausage', 'meat']],
  ['Dairy', ['milk', 'cheese', 'yogurt', 'yaourt', 'butter', 'egg', 'cream']],
  ['Bakery', ['bread', 'mofo', 'baguette', 'cake', 'flour']],
  ['Grocery', ['rice', 'vary', 'pasta', 'oil', 'salt', 'sugar', 'coffee', 'tea', 'beans', 'lentil', 'spice', 'sauce', 'can']],
  ['Drinks', ['water', 'juice', 'soda', 'beer', 'wine', 'coke']],
  ['Household', ['soap', 'detergent', 'bulb', 'battery', 'bag', 'charcoal', 'candle', 'paper towel']],
  ['Hygiene', ['toothpaste', 'shampoo', 'toilet paper', 'deodorant', 'razor', 'brush']],
];
export const guessSection = (t: string) => guessWords.find(([, w]) => w.some((x) => t.toLowerCase().includes(x)))?.[0] ?? 'Other';
export const listLists = (db: SQLiteDatabase) => db.getAllAsync<List>(
  `SELECT l.*, (SELECT COUNT(*) FROM list_items WHERE list_id = l.id AND deleted_at IS NULL AND done = 0) open,
     (SELECT COUNT(*) FROM list_items WHERE list_id = l.id AND deleted_at IS NULL) total FROM lists l WHERE deleted_at IS NULL ORDER BY sort, created_at`);
export const getList = (db: SQLiteDatabase, id: string) => db.getFirstAsync<List>('SELECT *, 0 open, 0 total FROM lists WHERE id = ? AND deleted_at IS NULL', id);
export async function createList(db: SQLiteDatabase, name: string, kind: List['kind']) {
  const id = Crypto.randomUUID();
  await db.runAsync('INSERT INTO lists (id, name, kind, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', id, name, kind, T(), T(), T());
  if (kind === 'packing') for (const t of packing) await addItem(db, id, t, null, null);
  return id;
}
export const renameList = (db: SQLiteDatabase, id: string, name: string) => db.runAsync('UPDATE lists SET name = ?, updated_at = ? WHERE id = ?', name, T(), id);
export const deleteList = (db: SQLiteDatabase, id: string) => soft(db, 'lists', id);
export const listItems = (db: SQLiteDatabase, id: string) =>
  db.getAllAsync<ListItem>('SELECT * FROM list_items WHERE list_id = ? AND deleted_at IS NULL ORDER BY done, section, sort', id);
export const addItem = (db: SQLiteDatabase, listId: string, text: string, qty: string | null, section: string | null) =>
  db.runAsync('INSERT INTO list_items (id, list_id, text, qty, section, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', Crypto.randomUUID(), listId, text, qty, section, T(), T(), T());
export const updateItem = (db: SQLiteDatabase, id: string, x: Partial<Pick<ListItem, 'text' | 'qty' | 'price' | 'done' | 'section'>>) => {
  const k = Object.keys(x) as (keyof typeof x)[];
  return db.runAsync(`UPDATE list_items SET ${k.map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...k.map((c) => x[c] ?? null), T(), id);
};
export const deleteItem = (db: SQLiteDatabase, id: string) => soft(db, 'list_items', id);
export const clearDone = (db: SQLiteDatabase, listId: string) => db.runAsync('UPDATE list_items SET deleted_at = ?, updated_at = CAST((julianday() - 2440587.5) * 86400000 AS INTEGER) WHERE list_id = ? AND done = 1', T(), listId);
export const uncheckAll = (db: SQLiteDatabase, listId: string) => db.runAsync('UPDATE list_items SET done = 0, updated_at = CAST((julianday() - 2440587.5) * 86400000 AS INTEGER) WHERE list_id = ? AND deleted_at IS NULL', listId);
const packing = ['Passport / ID', 'Phone & charger', 'Power bank', 'Cash & cards', 'Medication', 'Toothbrush & toothpaste', 'Clothes', 'Underwear & socks', 'Rain jacket', 'Sunglasses & sunscreen', 'Water bottle', 'Headphones'];
/** Parses "2 kg rice" or "rice x3" into a quantity and a name. */
export function splitQty(s: string) {
  const m = s.match(/^(\d+(?:[.,]\d+)?\s*(?:kg|g|l|ml|pcs|x)?)\s+(.+)$/i) ?? s.match(/^(.+?)\s+x\s?(\d+)$/i);
  if (!m) return { qty: null, text: s.trim() };
  return /^\d/.test(m[1]) ? { qty: m[1].trim(), text: m[2].trim() } : { qty: m[2].trim(), text: m[1].trim() };
}

// Recipes --------------------------------------------------------------------
export type Recipe = { id: string; name: string; servings: number | null; minutes: number | null; ingredients: string; steps: string; tags: string | null; photo: string | null; favorite: number };
export const listRecipes = (db: SQLiteDatabase, q = '') => db.getAllAsync<Recipe>(
  `SELECT * FROM recipes WHERE deleted_at IS NULL AND (? = '' OR name LIKE ? OR ingredients LIKE ? OR tags LIKE ?) ORDER BY favorite DESC, name COLLATE NOCASE`, q.trim(), `%${q}%`, `%${q}%`, `%${q}%`);
export const getRecipe = (db: SQLiteDatabase, id: string) => db.getFirstAsync<Recipe>('SELECT * FROM recipes WHERE id = ? AND deleted_at IS NULL', id);
export async function createRecipe(db: SQLiteDatabase) {
  const id = Crypto.randomUUID();
  await db.runAsync("INSERT INTO recipes (id, name, created_at, updated_at) VALUES (?, 'New recipe', ?, ?)", id, T(), T());
  return id;
}
export const updateRecipe = (db: SQLiteDatabase, id: string, x: Partial<Omit<Recipe, 'id'>>) => {
  const k = Object.keys(x) as (keyof typeof x)[];
  return db.runAsync(`UPDATE recipes SET ${k.map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...k.map((c) => x[c] ?? null), T(), id);
};
export const deleteRecipe = (db: SQLiteDatabase, id: string) => soft(db, 'recipes', id);
/** Scales leading numbers of each ingredient line, e.g. "200 g flour" × 1.5. */
export const scaleLine = (line: string, f: number) => line.replace(/^(\d+(?:[.,]\d+)?)/, (n) => String(+(Number(n.replace(',', '.')) * f).toFixed(2)));
export async function shoppingListId(db: SQLiteDatabase) {
  const l = await db.getFirstAsync<{ id: string }>("SELECT id FROM lists WHERE kind = 'shopping' AND deleted_at IS NULL ORDER BY sort LIMIT 1");
  return l?.id ?? createList(db, 'Shopping', 'shopping');
}

// Flashcards (SM-2 spaced repetition) ------------------------------------------
export type Card = { id: string; deck_id: string; front: string; back: string; ease: number; interval: number; reps: number; due: string };
export const listDecks = (db: SQLiteDatabase) => db.getAllAsync<{ id: string; name: string; total: number; due: number }>(
  `SELECT d.id, d.name, (SELECT COUNT(*) FROM cards WHERE deck_id = d.id AND deleted_at IS NULL) total,
     (SELECT COUNT(*) FROM cards WHERE deck_id = d.id AND deleted_at IS NULL AND due <= ?) due FROM decks d WHERE deleted_at IS NULL ORDER BY name`, today());
export async function createDeck(db: SQLiteDatabase, name: string) {
  const id = Crypto.randomUUID();
  await db.runAsync('INSERT INTO decks (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)', id, name, T(), T());
  return id;
}
export const deleteDeck = (db: SQLiteDatabase, id: string) => soft(db, 'decks', id);
export const deckCards = (db: SQLiteDatabase, id: string) => db.getAllAsync<Card>('SELECT * FROM cards WHERE deck_id = ? AND deleted_at IS NULL ORDER BY created_at', id);
export const addCard = (db: SQLiteDatabase, deck: string, front: string, back: string) =>
  db.runAsync('INSERT INTO cards (id, deck_id, front, back, due, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', Crypto.randomUUID(), deck, front, back, today(), T(), T());
export const deleteCard = (db: SQLiteDatabase, id: string) => soft(db, 'cards', id);
/** SM-2: grade 0 = again, 3 = hard, 4 = good, 5 = easy. */
export function sm2(c: Pick<Card, 'ease' | 'interval' | 'reps'>, grade: number) {
  if (grade < 3) return { ease: Math.max(1.3, c.ease - 0.2), interval: 0, reps: 0 };
  const ease = Math.max(1.3, c.ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)));
  const interval = c.reps === 0 ? 1 : c.reps === 1 ? 6 : Math.round(c.interval * ease);
  return { ease, interval, reps: c.reps + 1 };
}
export async function gradeCard(db: SQLiteDatabase, c: Card, grade: number) {
  const n = sm2(c, grade);
  await db.runAsync('UPDATE cards SET ease = ?, interval = ?, reps = ?, due = ?, updated_at = ? WHERE id = ?', n.ease, n.interval, n.reps, addDays(today(), n.interval), T(), c.id);
}

// Focus timer ----------------------------------------------------------------
export const logFocus = (db: SQLiteDatabase, minutes: number, label: string | null) =>
  db.runAsync('INSERT INTO focus (id, day, minutes, label, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', Crypto.randomUUID(), today(), minutes, label, T(), T());
export const focusStats = (db: SQLiteDatabase) => db.getAllAsync<{ day: string; m: number; n: number }>(
  'SELECT day, SUM(minutes) m, COUNT(*) n FROM focus WHERE deleted_at IS NULL AND day >= ? GROUP BY day ORDER BY day', addDays(today(), -13));
