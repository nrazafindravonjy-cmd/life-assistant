import * as Crypto from 'expo-crypto';
import { createDownloadResumable, deleteAsync, documentDirectory, getInfoAsync, makeDirectoryAsync } from 'expo-file-system/legacy';
import type { SQLiteDatabase } from 'expo-sqlite';
import { initLlama, type LlamaContext } from 'llama.rn';
import { addDays, dayLabel } from './dates';
import { nowMs, today } from './db';
import { dayStart, fmtTime, occurrences } from './events';
import { ar, ensureSetup, listAccounts, listCategories, listDebts, listSubs, monthSummary, saveTx } from './finance';
import { todayProgress } from './habits';
import { addMetric, getSetting, setSetting } from './health';
import { collections, listRows, nextBirthday } from './life';
import { createNote, updateNote } from './notes';
import { createProject, createTask, listProjects, parseQuickAdd, projectColors } from './tasks';

// Models ---------------------------------------------------------------------
export type Model = { id: string; name: string; size: string; bytes: number; url: string; file: string; about: string };
export const models: Model[] = [
  { id: 'qwen05', name: 'Fast', size: '0.5 GB', bytes: 491_400_032, file: 'qwen2.5-0.5b-instruct-q4_k_m.gguf', about: 'Qwen 2.5 0.5B. Quick answers, simple questions.',
    url: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf' },
  { id: 'qwen15', name: 'Balanced', size: '1.1 GB', bytes: 1_117_320_736, file: 'qwen2.5-1.5b-instruct-q4_k_m.gguf', about: 'Qwen 2.5 1.5B. Good mix of speed and quality.',
    url: 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf' },
  { id: 'llama3b', name: 'Smart', size: '2.0 GB', bytes: 2_019_377_696, file: 'Llama-3.2-3B-Instruct-Q4_K_M.gguf', about: 'Llama 3.2 3B. Best answers, slower.',
    url: 'https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/main/Llama-3.2-3B-Instruct-Q4_K_M.gguf' },
];
const dir = `${documentDirectory}models/`;
export const modelPath = (m: Model) => `${dir}${m.file}`;
export async function isDownloaded(m: Model) {
  const i = await getInfoAsync(modelPath(m));
  return i.exists && !i.isDirectory && (i.size ?? 0) >= m.bytes * 0.99;
}
export async function download(m: Model, onProgress: (f: number) => void) {
  await makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  const task = createDownloadResumable(m.url, modelPath(m), {}, (p) => onProgress(p.totalBytesWritten / (p.totalBytesExpectedToWrite || m.bytes)));
  return { task, done: task.downloadAsync() };
}
export async function removeModel(m: Model) {
  if (ctx?.id === m.id) { await ctx.c.release(); ctx = null; }
  await deleteAsync(modelPath(m), { idempotent: true });
}
export const activeModelId = async (db: SQLiteDatabase) => (await getSetting(db, 'ai.model')) ?? 'qwen15';
export const setActiveModel = (db: SQLiteDatabase, id: string) => setSetting(db, 'ai.model', id);

let ctx: { id: string; c: LlamaContext } | null = null;
async function context(m: Model) {
  if (ctx?.id === m.id) return ctx.c;
  if (ctx) await ctx.c.release();
  ctx = { id: m.id, c: await initLlama({ model: modelPath(m), n_ctx: 4096, n_gpu_layers: 0, use_mlock: false }) };
  return ctx.c;
}
const stopWords = ['</s>', '<|end|>', '<|eot_id|>', '<|end_of_text|>', '<|im_end|>', '<|endoftext|>'];

// What the assistant knows -------------------------------------------------------
/** A compact plain-text snapshot of the user's life, rebuilt for each question. */
export async function lifeContext(db: SQLiteDatabase) {
  await ensureSetup(db);
  const d = today(), ym = d.slice(0, 7);
  const [tasks, overdue, occ, hp, sum, cats, accts, subs, debts, mood, goals, people, weight, sleep] = await Promise.all([
    db.getAllAsync<{ title: string; due_date: string | null; priority: number }>(`SELECT title, due_date, priority FROM tasks WHERE deleted_at IS NULL AND done = 0 AND parent_id IS NULL AND (due_date IS NULL OR due_date <= ?) ORDER BY due_date IS NULL, due_date, priority DESC LIMIT 25`, addDays(d, 7)),
    db.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM tasks WHERE deleted_at IS NULL AND done = 0 AND due_date < ?', d),
    occurrences(db, dayStart(d), dayStart(addDays(d, 3))),
    todayProgress(db), monthSummary(db, ym), listCategories(db), listAccounts(db), listSubs(db), listDebts(db),
    db.getAllAsync<{ day: string; mood: number | null; energy: number | null }>('SELECT day, mood, energy FROM journal WHERE deleted_at IS NULL AND day >= ? ORDER BY day DESC', addDays(d, -7)),
    db.getAllAsync<{ title: string; deadline: string | null }>("SELECT title, deadline FROM goals WHERE deleted_at IS NULL AND status = 'active'"),
    listRows(db, collections.people),
    db.getFirstAsync<{ value: number; day: string }>("SELECT value, day FROM metrics WHERE kind = 'weight' AND deleted_at IS NULL ORDER BY at DESC"),
    db.getAllAsync<{ bed: number; wake: number }>('SELECT bed, wake FROM sleep WHERE deleted_at IS NULL ORDER BY wake DESC LIMIT 7'),
  ]);
  const L: string[] = [];
  L.push(`Today is ${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}. Currency is Malagasy Ariary (Ar).`);
  L.push(`Open tasks (due within a week or undated): ${tasks.map((t) => `${t.title}${t.due_date ? ` [${dayLabel(t.due_date)}]` : ''}${t.priority ? ` !${t.priority}` : ''}`).join('; ') || 'none'}. Overdue: ${overdue?.n ?? 0}.`);
  L.push(`Calendar next 3 days: ${occ.map((o) => `${dayLabel(o.day)} ${o.all_day ? 'all day' : fmtTime(o.start)} ${o.title}`).join('; ') || 'nothing'}.`);
  L.push(`Habits today: ${hp.done} of ${hp.total} done.`);
  const byCat = cats.filter((c) => c.kind === 'expense').map((c) => ({ c, s: sum.byCat.get(c.id) ?? 0 })).filter((x) => x.s || x.c.budget);
  L.push(`This month: income ${ar(sum.income)}, spending ${ar(sum.expense)}. By category: ${byCat.map((x) => `${x.c.name} ${ar(x.s)}${x.c.budget ? ` of ${ar(x.c.budget)} budget` : ''}`).join('; ') || 'none'}.`);
  L.push(`Accounts: ${accts.map((a) => `${a.name} ${ar(a.balance)}`).join('; ')}.`);
  const nextSubs = subs.filter((s) => s.active).slice(0, 6);
  if (nextSubs.length) L.push(`Subscriptions: ${nextSubs.map((s) => `${s.name} ${ar(s.amount)} next ${dayLabel(s.next_day)}`).join('; ')}.`);
  const openDebts = debts.filter((x) => !x.settled);
  if (openDebts.length) L.push(`Debts: ${openDebts.map((x) => (x.direction === 'owe' ? `I owe ${x.person} ${ar(x.amount - x.paid)}` : `${x.person} owes me ${ar(x.amount - x.paid)}`)).join('; ')}.`);
  if (mood.length) L.push(`Mood last 7 days (1-5): ${mood.filter((m) => m.mood).map((m) => `${dayLabel(m.day)} ${m.mood}`).join(', ')}.`);
  if (goals.length) L.push(`Active goals: ${goals.map((g) => g.title + (g.deadline ? ` (by ${g.deadline})` : '')).join('; ')}.`);
  const bdays = people.filter((x) => x.birthday && nextBirthday(String(x.birthday)) <= 30);
  if (bdays.length) L.push(`Birthdays soon: ${bdays.map((x) => `${x.name} in ${nextBirthday(String(x.birthday))} days`).join('; ')}.`);
  if (weight) L.push(`Latest weight ${weight.value} kg (${dayLabel(weight.day)}).`);
  if (sleep.length) L.push(`Average sleep last ${sleep.length} nights: ${(sleep.reduce((a, s) => a + (s.wake - s.bed), 0) / sleep.length / 3_600_000).toFixed(1)} h.`);
  return L.join('\n');
}

// Commands that work instantly, with or without a model ---------------------------
const num = (s: string) => Number(s.replace(/[\s.,](?=\d{3}\b)/g, '').replace(/k$/i, '000').replace(',', '.'));
export async function runCommand(db: SQLiteDatabase, text: string): Promise<string | null> {
  const s = text.trim();
  let m = s.match(/^(?:add\s+)?(?:a\s+)?(?:task|todo|to do)[:\s]+(.+)$/i) ?? s.match(/^remind me to\s+(.+)$/i);
  if (m) {
    const parsed = parseQuickAdd(m[1], await listProjects(db));
    if (parsed.projectName) parsed.project_id = await createProject(db, parsed.projectName, projectColors[0]);
    await createTask(db, { ...Object.fromEntries(Object.entries(parsed).filter(([, v]) => v !== undefined)), title: parsed.title });
    return `Added task “${parsed.title}”${parsed.due_date ? ` for ${dayLabel(parsed.due_date)}` : ''}.`;
  }
  m = s.match(/^(?:i\s+)?(spent|paid|bought|earned|received|got paid)\s+([\d\s.,]+k?)\s*(?:ar|ariary)?\s*(?:on|for|at)?\s*(.*)$/i);
  if (m) {
    await ensureSetup(db);
    const amount = Math.round(num(m[2].trim()));
    if (!amount) return null;
    const kind = /earn|receiv|got paid/i.test(m[1]) ? 'income' : 'expense';
    const rest = m[3].trim(), cats = (await listCategories(db)).filter((c) => c.kind === kind);
    const cat = cats.find((c) => rest.toLowerCase().includes(c.name.toLowerCase().split(' ')[0])) ?? null;
    const acct = (await listAccounts(db))[0];
    await saveTx(db, { amount, kind, category_id: cat?.id ?? null, account_id: acct?.id ?? null, to_account_id: null, payee: null, note: rest || null, day: today() });
    return `Recorded ${kind === 'income' ? 'income' : 'spending'} of ${ar(amount)}${cat ? ` in ${cat.name}` : ''}${acct ? ` (${acct.name})` : ''}.`;
  }
  m = s.match(/^(?:take a\s+)?note[:\s]+(.+)$/i);
  if (m) {
    const id = await createNote(db);
    await updateNote(db, id, { body: m[1] });
    return 'Saved to Notes.';
  }
  m = s.match(/^(?:i\s+)?(?:drank|log)\s+(\d+)\s*(ml|glass(?:es)?|l)\s*(?:of water)?$/i);
  if (m) {
    const ml = /glass/i.test(m[2]) ? Number(m[1]) * 250 : /^l$/i.test(m[2]) ? Number(m[1]) * 1000 : Number(m[1]);
    await addMetric(db, 'water', ml);
    return `Logged ${ml} ml of water.`;
  }
  m = s.match(/^(?:i\s+)?weigh(?:t)?\s+(?:is\s+)?([\d.,]+)\s*kg?$/i);
  if (m) { await addMetric(db, 'weight', Number(m[1].replace(',', '.'))); return `Logged weight ${m[1]} kg.`; }
  return null;
}

// Chat history ------------------------------------------------------------------
export type Msg = { id: string; role: 'user' | 'assistant'; content: string; created_at: number };
export const history = (db: SQLiteDatabase) => db.getAllAsync<Msg>('SELECT * FROM ai_messages ORDER BY created_at DESC LIMIT 100').then((r) => r.reverse());
export const addMsg = async (db: SQLiteDatabase, role: Msg['role'], content: string) => {
  const m = { id: Crypto.randomUUID(), role, content, created_at: nowMs() };
  await db.runAsync('INSERT INTO ai_messages (id, role, content, created_at) VALUES (?, ?, ?, ?)', m.id, role, content, m.created_at);
  return m;
};
export const clearHistory = (db: SQLiteDatabase) => db.runAsync('DELETE FROM ai_messages');

export async function ask(db: SQLiteDatabase, m: Model, past: Msg[], question: string, onToken: (t: string) => void) {
  const [c, life] = await Promise.all([context(m), lifeContext(db)]);
  const system = `You are The Life Assistant, a calm, warm and practical personal assistant that runs privately on the user's phone. Answer in the user's language, briefly and concretely. Use the facts below about the user's life when relevant; never invent tasks, events or numbers that are not listed. If you do not know, say so. To add things, the user can say e.g. "task call mum tomorrow", "spent 5000 on food", "note …".\n\nFACTS:\n${life}`;
  const recent = past.slice(-8).map((x) => ({ role: x.role, content: x.content }));
  const r = await c.completion({ messages: [{ role: 'system', content: system }, ...recent, { role: 'user', content: question }], n_predict: 512, temperature: 0.6, stop: stopWords },
    (d) => onToken(d.token));
  return r.text.trim();
}
export const stopAsking = async () => { if (ctx) await ctx.c.stopCompletion(); };
