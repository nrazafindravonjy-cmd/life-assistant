import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { addDays, nextOccurrence, parseDay, parseRule } from './dates';
import { nowMs, today } from './db';
import { cancelReminder, scheduleReminder } from './notify';

export type Account = { id: string; name: string; kind: string; color: string | null; opening: number; archived: number; balance: number };
export type Category = { id: string; name: string; kind: 'expense' | 'income'; color: string | null; budget: number | null };
export type Tx = {
  id: string; amount: number; kind: 'expense' | 'income' | 'transfer'; category_id: string | null; account_id: string | null;
  to_account_id: string | null; payee: string | null; note: string | null; day: string; source: string | null;
};
export type Sub = {
  id: string; name: string; amount: number; account_id: string | null; category_id: string | null; rule: string; next_day: string;
  remind_days: number; autopay: number; notif_id: string | null; active: number; note: string | null;
};
export type Debt = {
  id: string; person: string; direction: 'owe' | 'owed'; amount: number; day: string; due_day: string | null;
  note: string | null; notif_id: string | null; settled: number; paid: number;
};
export type Saving = { id: string; name: string; target: number; deadline: string | null; color: string | null; saved: number };

export const accountKinds = ['cash', 'bank', 'mobile money', 'savings', 'card'];
export const finColors = ['#2F5D7C', '#4F7A63', '#B7791F', '#B4432E', '#6B5B95', '#5F86A3', '#8A6E4B', '#3E7C7C', '#9AA5AE'];

/** Ariary has no subunits in daily use, so every amount is a whole number. */
export const ar = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(Math.round(n)).toLocaleString('fr-FR').replace(/ | /g, ' ')} Ar`;
export const shortAr = (n: number) => {
  const a = Math.abs(n), s = n < 0 ? '−' : '';
  return a >= 1_000_000 ? `${s}${+(a / 1_000_000).toFixed(1)}M Ar` : a >= 1000 ? `${s}${Math.round(a / 1000)}k Ar` : `${s}${a} Ar`;
};
export const parseAmount = (s: string) => Math.max(0, Math.round(Number(s.replace(/[^\d]/g, '')) || 0));
export const monthBounds = (ym: string) => {
  const d = parseDay(`${ym}-01`);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return [`${ym}-01`, `${ym}-${String(last).padStart(2, '0')}`] as const;
};
export const shiftMonth = (ym: string, n: number) => {
  const d = parseDay(`${ym}-01`); d.setMonth(d.getMonth() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const defaults: [string, 'expense' | 'income', string][] = [
  ['Food', 'expense', '#4F7A63'], ['Transport', 'expense', '#5F86A3'], ['Housing', 'expense', '#2F5D7C'], ['Bills', 'expense', '#8A6E4B'],
  ['Health', 'expense', '#B4432E'], ['Phone & internet', 'expense', '#3E7C7C'], ['Shopping', 'expense', '#6B5B95'], ['Leisure', 'expense', '#B7791F'],
  ['Family', 'expense', '#9AA5AE'], ['Education', 'expense', '#5F86A3'], ['Gifts & church', 'expense', '#8A6E4B'], ['Other', 'expense', '#9AA5AE'],
  ['Salary', 'income', '#2F5D7C'], ['Side work', 'income', '#4F7A63'], ['Gift received', 'income', '#B7791F'], ['Other income', 'income', '#9AA5AE'],
];
/** First launch of Finance: one cash wallet and a standard set of categories. */
export async function ensureSetup(db: SQLiteDatabase) {
  const c = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM categories');
  if (c?.n) return;
  const t = nowMs();
  await db.withTransactionAsync(async () => {
    for (const [i, [name, kind, color]] of defaults.entries())
      await db.runAsync('INSERT INTO categories (id, name, kind, color, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', Crypto.randomUUID(), name, kind, color, i, t, t);
    await db.runAsync("INSERT INTO accounts (id, name, kind, color, created_at, updated_at) VALUES (?, 'Cash', 'cash', '#4F7A63', ?, ?)", Crypto.randomUUID(), t, t);
  });
}

export const listAccounts = (db: SQLiteDatabase, all = false) => db.getAllAsync<Account>(
  `SELECT a.*, a.opening
     + COALESCE((SELECT SUM(CASE kind WHEN 'income' THEN amount ELSE -amount END) FROM transactions WHERE account_id = a.id AND deleted_at IS NULL), 0)
     + COALESCE((SELECT SUM(amount) FROM transactions WHERE to_account_id = a.id AND kind = 'transfer' AND deleted_at IS NULL), 0) AS balance
   FROM accounts a WHERE a.deleted_at IS NULL ${all ? '' : 'AND a.archived = 0'} ORDER BY a.sort, a.created_at`);
export const listCategories = (db: SQLiteDatabase) =>
  db.getAllAsync<Category>('SELECT * FROM categories WHERE deleted_at IS NULL ORDER BY kind, sort, name');

export async function saveAccount(db: SQLiteDatabase, a: Partial<Account> & { name: string }) {
  const t = nowMs();
  if (a.id) await db.runAsync('UPDATE accounts SET name = ?, kind = ?, color = ?, opening = ?, archived = ?, updated_at = ? WHERE id = ?', a.name, a.kind ?? 'cash', a.color ?? null, a.opening ?? 0, a.archived ?? 0, t, a.id);
  else await db.runAsync('INSERT INTO accounts (id, name, kind, color, opening, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', Crypto.randomUUID(), a.name, a.kind ?? 'cash', a.color ?? null, a.opening ?? 0, t, t, t);
}
export const deleteAccount = (db: SQLiteDatabase, id: string) => db.runAsync('UPDATE accounts SET deleted_at = ?, updated_at = ? WHERE id = ?', nowMs(), nowMs(), id);
export async function saveCategory(db: SQLiteDatabase, c: Partial<Category> & { name: string; kind: Category['kind'] }) {
  const t = nowMs();
  if (c.id) await db.runAsync('UPDATE categories SET name = ?, color = ?, budget = ?, updated_at = ? WHERE id = ?', c.name, c.color ?? null, c.budget ?? null, t, c.id);
  else await db.runAsync('INSERT INTO categories (id, name, kind, color, budget, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', Crypto.randomUUID(), c.name, c.kind, c.color ?? null, c.budget ?? null, t, t, t);
}
export const deleteCategory = (db: SQLiteDatabase, id: string) => db.runAsync('UPDATE categories SET deleted_at = ?, updated_at = ? WHERE id = ?', nowMs(), nowMs(), id);

export function listTx(db: SQLiteDatabase, o: { from?: string; to?: string; q?: string; account?: string; category?: string; limit?: number } = {}) {
  const like = `%${(o.q ?? '').trim()}%`;
  return db.getAllAsync<Tx>(
    `SELECT * FROM transactions WHERE deleted_at IS NULL AND day BETWEEN ? AND ?
       AND (? = '' OR payee LIKE ? OR note LIKE ?)
       AND (? = '' OR account_id = ? OR to_account_id = ?) AND (? = '' OR category_id = ?)
     ORDER BY day DESC, created_at DESC LIMIT ?`,
    o.from ?? '0000-01-01', o.to ?? '9999-12-31', (o.q ?? '').trim(), like, like,
    o.account ?? '', o.account ?? '', o.account ?? '', o.category ?? '', o.category ?? '', o.limit ?? 5000);
}
export const getTx = (db: SQLiteDatabase, id: string) => db.getFirstAsync<Tx>('SELECT * FROM transactions WHERE id = ? AND deleted_at IS NULL', id);
export async function saveTx(db: SQLiteDatabase, x: Omit<Tx, 'id' | 'source'> & { id?: string; source?: string | null }) {
  const t = nowMs();
  if (x.id) {
    await db.runAsync('UPDATE transactions SET amount = ?, kind = ?, category_id = ?, account_id = ?, to_account_id = ?, payee = ?, note = ?, day = ?, updated_at = ? WHERE id = ?',
      x.amount, x.kind, x.category_id, x.account_id, x.to_account_id, x.payee, x.note, x.day, t, x.id);
    return x.id;
  }
  const id = Crypto.randomUUID();
  await db.runAsync(`INSERT INTO transactions (id, amount, kind, category_id, account_id, to_account_id, payee, note, day, source, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, x.amount, x.kind, x.category_id, x.account_id, x.to_account_id, x.payee, x.note, x.day, x.source ?? null, t, t);
  return id;
}
export const deleteTx = (db: SQLiteDatabase, id: string) => db.runAsync('UPDATE transactions SET deleted_at = ?, updated_at = ? WHERE id = ?', nowMs(), nowMs(), id);
export const payees = (db: SQLiteDatabase) =>
  db.getAllAsync<{ payee: string; category_id: string | null }>(`SELECT payee, category_id FROM transactions WHERE payee IS NOT NULL AND payee != '' AND deleted_at IS NULL GROUP BY payee ORDER BY MAX(created_at) DESC LIMIT 50`);

/** Income, spending and per-category totals for one month (transfers excluded). */
export async function monthSummary(db: SQLiteDatabase, ym: string) {
  const [from, to] = monthBounds(ym);
  const rows = await db.getAllAsync<{ category_id: string | null; kind: string; s: number }>(
    `SELECT category_id, kind, SUM(amount) s FROM transactions WHERE deleted_at IS NULL AND kind != 'transfer' AND day BETWEEN ? AND ? GROUP BY category_id, kind`, from, to);
  const income = rows.filter((r) => r.kind === 'income').reduce((a, r) => a + r.s, 0);
  const expense = rows.filter((r) => r.kind === 'expense').reduce((a, r) => a + r.s, 0);
  const byCat = new Map(rows.filter((r) => r.kind === 'expense').map((r) => [r.category_id ?? '', r.s]));
  const inCat = new Map(rows.filter((r) => r.kind === 'income').map((r) => [r.category_id ?? '', r.s]));
  return { income, expense, net: income - expense, byCat, inCat };
}
/** Spending per month for the trend chart. */
export async function trend(db: SQLiteDatabase, months = 6) {
  const ym = today().slice(0, 7);
  const list = Array.from({ length: months }, (_, i) => shiftMonth(ym, i - months + 1));
  const rows = await db.getAllAsync<{ m: string; kind: string; s: number }>(
    `SELECT substr(day, 1, 7) m, kind, SUM(amount) s FROM transactions WHERE deleted_at IS NULL AND kind != 'transfer' AND day >= ? GROUP BY m, kind`, `${list[0]}-01`);
  return list.map((m) => ({ m, income: rows.find((r) => r.m === m && r.kind === 'income')?.s ?? 0, expense: rows.find((r) => r.m === m && r.kind === 'expense')?.s ?? 0 }));
}

// Subscriptions ------------------------------------------------------------
export const listSubs = (db: SQLiteDatabase) => db.getAllAsync<Sub>('SELECT * FROM subscriptions WHERE deleted_at IS NULL ORDER BY active DESC, next_day');
export const getSub = (db: SQLiteDatabase, id: string) => db.getFirstAsync<Sub>('SELECT * FROM subscriptions WHERE id = ? AND deleted_at IS NULL', id);
async function remindSub(db: SQLiteDatabase, s: Sub) {
  await cancelReminder(s.notif_id);
  let nid: string | null = null;
  if (s.active) {
    const at = parseDay(addDays(s.next_day, -s.remind_days)); at.setHours(9, 0, 0, 0);
    nid = await scheduleReminder(`${s.name} renews ${s.remind_days ? `in ${s.remind_days} day${s.remind_days > 1 ? 's' : ''}` : 'today'}`, ar(s.amount), at.getTime());
  }
  await db.runAsync('UPDATE subscriptions SET notif_id = ? WHERE id = ?', nid, s.id);
}
export async function saveSub(db: SQLiteDatabase, s: Omit<Sub, 'id' | 'notif_id'> & { id?: string }) {
  const t = nowMs(), id = s.id ?? Crypto.randomUUID();
  if (s.id) await db.runAsync(`UPDATE subscriptions SET name = ?, amount = ?, account_id = ?, category_id = ?, rule = ?, next_day = ?, remind_days = ?, autopay = ?, active = ?, note = ?, updated_at = ? WHERE id = ?`,
    s.name, s.amount, s.account_id, s.category_id, s.rule, s.next_day, s.remind_days, s.autopay, s.active, s.note, t, id);
  else await db.runAsync(`INSERT INTO subscriptions (id, name, amount, account_id, category_id, rule, next_day, remind_days, autopay, active, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, s.name, s.amount, s.account_id, s.category_id, s.rule, s.next_day, s.remind_days, s.autopay, s.active, s.note, t, t);
  const fresh = await getSub(db, id);
  if (fresh) await remindSub(db, fresh);
  return id;
}
export async function deleteSub(db: SQLiteDatabase, s: Sub) {
  await cancelReminder(s.notif_id);
  await db.runAsync('UPDATE subscriptions SET deleted_at = ?, updated_at = ? WHERE id = ?', nowMs(), nowMs(), s.id);
}
/** Records one payment and moves the subscription to its next renewal date. */
export async function paySub(db: SQLiteDatabase, s: Sub, day = s.next_day) {
  await saveTx(db, { amount: s.amount, kind: 'expense', category_id: s.category_id, account_id: s.account_id, to_account_id: null, payee: s.name, note: 'Subscription', day, source: `sub:${s.id}` });
  const r = parseRule(s.rule) ?? { unit: 'month', every: 1 };
  const next = nextOccurrence(s.next_day, r);
  await db.runAsync('UPDATE subscriptions SET next_day = ?, updated_at = ? WHERE id = ?', next, nowMs(), s.id);
  await remindSub(db, { ...s, next_day: next });
}
/** Autopay subscriptions that are due get recorded when Finance opens. */
export async function runAutopay(db: SQLiteDatabase) {
  const due = await db.getAllAsync<Sub>('SELECT * FROM subscriptions WHERE deleted_at IS NULL AND active = 1 AND autopay = 1 AND next_day <= ?', today());
  for (let s of due) {
    for (let guard = 0; s.next_day <= today() && guard < 36; guard++) {
      await paySub(db, s);
      s = (await getSub(db, s.id))!;
    }
  }
}
/** Monthly cost of all active subscriptions, whatever their period. */
export function monthlyCost(subs: Sub[]) {
  const per: Record<string, number> = { day: 30.44, weekday: 21.7, week: 4.35, month: 1, year: 1 / 12 };
  return subs.filter((s) => s.active).reduce((a, s) => { const r = parseRule(s.rule) ?? { unit: 'month', every: 1 }; return a + (s.amount * per[r.unit]) / r.every; }, 0);
}

// Debts ----------------------------------------------------------------------
export const listDebts = (db: SQLiteDatabase) => db.getAllAsync<Debt>(
  `SELECT d.*, COALESCE((SELECT SUM(amount) FROM debt_payments WHERE debt_id = d.id AND deleted_at IS NULL), 0) paid
   FROM debts d WHERE d.deleted_at IS NULL ORDER BY d.settled, d.due_day IS NULL, d.due_day, d.day DESC`);
export const getDebt = async (db: SQLiteDatabase, id: string) => (await listDebts(db)).find((d) => d.id === id) ?? null;
export const debtPayments = (db: SQLiteDatabase, id: string) =>
  db.getAllAsync<{ id: string; amount: number; day: string; note: string | null }>('SELECT * FROM debt_payments WHERE debt_id = ? AND deleted_at IS NULL ORDER BY day DESC', id);
export async function saveDebt(db: SQLiteDatabase, d: Omit<Debt, 'id' | 'notif_id' | 'paid' | 'settled'> & { id?: string; settled?: number }) {
  const t = nowMs(), id = d.id ?? Crypto.randomUUID();
  const old = d.id ? await getDebt(db, d.id) : null;
  await cancelReminder(old?.notif_id ?? null);
  let nid: string | null = null;
  if (d.due_day && !d.settled) {
    const at = parseDay(d.due_day); at.setHours(9, 0, 0, 0);
    nid = await scheduleReminder(d.direction === 'owe' ? `Pay back ${d.person}` : `${d.person} should pay you back`, `${ar(d.amount)} due today`, at.getTime());
  }
  if (d.id) await db.runAsync('UPDATE debts SET person = ?, direction = ?, amount = ?, day = ?, due_day = ?, note = ?, settled = ?, notif_id = ?, updated_at = ? WHERE id = ?',
    d.person, d.direction, d.amount, d.day, d.due_day, d.note, d.settled ?? 0, nid, t, id);
  else await db.runAsync('INSERT INTO debts (id, person, direction, amount, day, due_day, note, notif_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id, d.person, d.direction, d.amount, d.day, d.due_day, d.note, nid, t, t);
  return id;
}
export async function addDebtPayment(db: SQLiteDatabase, d: Debt, amount: number, day = today()) {
  const t = nowMs();
  await db.runAsync('INSERT INTO debt_payments (id, debt_id, amount, day, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', Crypto.randomUUID(), d.id, amount, day, t, t);
  if (d.paid + amount >= d.amount) { await cancelReminder(d.notif_id); await db.runAsync('UPDATE debts SET settled = 1, notif_id = NULL, updated_at = ? WHERE id = ?', t, d.id); }
}
export const deleteDebtPayment = (db: SQLiteDatabase, id: string) => db.runAsync('UPDATE debt_payments SET deleted_at = ?, updated_at = CAST((julianday() - 2440587.5) * 86400000 AS INTEGER) WHERE id = ?', nowMs(), id);
export async function deleteDebt(db: SQLiteDatabase, d: Debt) {
  await cancelReminder(d.notif_id);
  await db.runAsync('UPDATE debts SET deleted_at = ?, updated_at = ? WHERE id = ?', nowMs(), nowMs(), d.id);
}

// Savings goals --------------------------------------------------------------
export const listSavings = (db: SQLiteDatabase) => db.getAllAsync<Saving>(
  `SELECT s.*, COALESCE((SELECT SUM(amount) FROM saving_moves WHERE saving_id = s.id AND deleted_at IS NULL), 0) saved
   FROM savings s WHERE s.deleted_at IS NULL ORDER BY s.deadline IS NULL, s.deadline, s.created_at`);
export async function saveSaving(db: SQLiteDatabase, s: { id?: string; name: string; target: number; deadline: string | null; color: string | null }) {
  const t = nowMs();
  if (s.id) await db.runAsync('UPDATE savings SET name = ?, target = ?, deadline = ?, color = ?, updated_at = ? WHERE id = ?', s.name, s.target, s.deadline, s.color, t, s.id);
  else await db.runAsync('INSERT INTO savings (id, name, target, deadline, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', Crypto.randomUUID(), s.name, s.target, s.deadline, s.color, t, t);
}
export async function moveSaving(db: SQLiteDatabase, id: string, amount: number) {
  const t = nowMs();
  await db.runAsync('INSERT INTO saving_moves (id, saving_id, amount, day, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', Crypto.randomUUID(), id, amount, today(), t, t);
}
export const deleteSaving = (db: SQLiteDatabase, id: string) => db.runAsync('UPDATE savings SET deleted_at = ?, updated_at = ? WHERE id = ?', nowMs(), nowMs(), id);
/** How much to put aside each month to reach the target on time. */
export function perMonth(s: Saving) {
  if (!s.deadline) return null;
  const left = s.target - s.saved;
  const months = Math.max(1, (parseDay(s.deadline).getFullYear() - new Date().getFullYear()) * 12 + parseDay(s.deadline).getMonth() - new Date().getMonth());
  return left > 0 ? Math.ceil(left / months) : 0;
}
