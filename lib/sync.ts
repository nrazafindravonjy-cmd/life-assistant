import { Buffer } from 'buffer';
import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';
import type { SQLiteDatabase } from 'expo-sqlite';
import TcpSocket from 'react-native-tcp-socket';
import { nowMs } from './db';
import { getSetting, setSetting } from './health';
import { webApp } from './webui';

export const PORT = 8787;
type Val = string | number | null;
type Rows = Record<string, Record<string, Val>[]>;

// Which tables travel between devices --------------------------------------------
const LOCAL_ONLY = new Set(['settings', 'ai_messages']);
type TableInfo = { name: string; pk: string[]; cols: string[] };
let tableCache: TableInfo[] | null = null;
/** Every table that has an updated_at column syncs; rows are matched by primary key. */
export async function syncTables(db: SQLiteDatabase) {
  if (tableCache) return tableCache;
  const names = (await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")).map((t) => t.name);
  const out: TableInfo[] = [];
  for (const name of names) {
    if (LOCAL_ONLY.has(name)) continue;
    const info = await db.getAllAsync<{ name: string; pk: number }>(`PRAGMA table_info("${name}")`);
    const cols = info.map((c) => c.name);
    if (!cols.includes('updated_at')) continue;
    out.push({ name, cols, pk: info.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name) });
  }
  tableCache = out;
  return out;
}

export async function changesSince(db: SQLiteDatabase, since: number) {
  const rows: Rows = {};
  for (const t of await syncTables(db)) {
    const r = await db.getAllAsync<Record<string, Val>>(`SELECT * FROM "${t.name}" WHERE updated_at > ?`, since);
    if (r.length) rows[t.name] = r;
  }
  return rows;
}

/** Last write wins: an incoming row replaces the local one only if it is newer. */
export async function merge(db: SQLiteDatabase, rows: Rows) {
  const tables = new Map((await syncTables(db)).map((t) => [t.name, t]));
  let n = 0;
  await db.withTransactionAsync(async () => {
    for (const [name, list] of Object.entries(rows)) {
      const t = tables.get(name);
      if (!t) continue;
      for (const row of list) {
        const where = t.pk.map((k) => `"${k}" = ?`).join(' AND ');
        const cur = await db.getFirstAsync<{ updated_at: number }>(`SELECT updated_at FROM "${name}" WHERE ${where}`, ...t.pk.map((k) => row[k]));
        if (cur && cur.updated_at >= Number(row.updated_at)) continue;
        const cols = t.cols.filter((c) => c in row);
        await db.runAsync(`INSERT OR REPLACE INTO "${name}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => row[c]));
        n++;
      }
    }
  });
  return n;
}

// Pairing ---------------------------------------------------------------------
export async function deviceName(db: SQLiteDatabase) {
  return (await getSetting(db, 'sync.name')) ?? 'My phone';
}
const tokens = new Set<string>();
let pairCode = '';
export const currentCode = () => pairCode;
const newCode = () => String(100000 + (Crypto.getRandomBytes(4).reduce((a, b) => a * 256 + b, 0) % 900000));

// HTTP server ------------------------------------------------------------------
type Req = { method: string; path: string; query: URLSearchParams; headers: Record<string, string>; body: string };
type Res = { status: number; type: string; body: string };
let server: ReturnType<typeof TcpSocket.createServer> | null = null;
export const isRunning = () => !!server;
export async function address() { return `http://${await Network.getIpAddressAsync()}:${PORT}`; }

function parse(buf: Buffer): Req | null {
  const end = buf.indexOf('\r\n\r\n');
  if (end < 0) return null;
  const head = buf.toString('utf8', 0, end).split('\r\n');
  const [method, target] = head[0].split(' ');
  const headers: Record<string, string> = {};
  for (const h of head.slice(1)) { const i = h.indexOf(':'); if (i > 0) headers[h.slice(0, i).trim().toLowerCase()] = h.slice(i + 1).trim(); }
  const len = Number(headers['content-length'] ?? 0);
  if (buf.length < end + 4 + len) return null;
  const u = new URL(target, 'http://x');
  return { method, path: u.pathname, query: u.searchParams, headers, body: buf.toString('utf8', end + 4, end + 4 + len) };
}
const json = (o: unknown, status = 200): Res => ({ status, type: 'application/json; charset=utf-8', body: JSON.stringify(o) });

async function route(db: SQLiteDatabase, r: Req): Promise<Res> {
  if (r.method === 'GET' && r.path === '/') return { status: 200, type: 'text/html; charset=utf-8', body: webApp };
  if (r.method === 'POST' && r.path === '/api/pair') {
    const { code } = JSON.parse(r.body || '{}');
    if (!pairCode || code !== pairCode) return json({ error: 'Wrong code' }, 403);
    const token = Buffer.from(Crypto.getRandomBytes(24)).toString('hex');
    tokens.add(token);
    pairCode = newCode(); // one code, one device
    return json({ token, name: await deviceName(db) });
  }
  if (!tokens.has(r.headers['x-token'] ?? '')) return json({ error: 'Not paired' }, 401);
  if (r.path === '/api/changes') return json({ now: nowMs(), rows: await changesSince(db, Number(r.query.get('since') ?? 0)) });
  if (r.path === '/api/push' && r.method === 'POST') return json({ merged: await merge(db, JSON.parse(r.body).rows ?? {}) });
  if (r.path === '/api/tables') return json((await syncTables(db)).map((t) => ({ name: t.name, cols: t.cols })));
  if (r.path === '/api/rows') {
    const t = (await syncTables(db)).find((x) => x.name === r.query.get('table'));
    if (!t) return json({ error: 'Unknown table' }, 404);
    return json(await db.getAllAsync(`SELECT * FROM "${t.name}" WHERE ${t.cols.includes('deleted_at') ? 'deleted_at IS NULL' : '1'} ORDER BY updated_at DESC LIMIT 2000`));
  }
  if (r.path === '/api/save' && r.method === 'POST') {
    const { table, row } = JSON.parse(r.body) as { table: string; row: Record<string, Val> };
    const t = (await syncTables(db)).find((x) => x.name === table);
    if (!t) return json({ error: 'Unknown table' }, 404);
    const now = nowMs();
    const full: Record<string, Val> = { ...row, updated_at: now };
    if (t.cols.includes('id') && !full.id) full.id = Crypto.randomUUID();
    if (t.cols.includes('created_at') && !full.created_at) full.created_at = now;
    const where = t.pk.map((k) => `"${k}" = ?`).join(' AND ');
    const old = await db.getFirstAsync<Record<string, Val>>(`SELECT * FROM "${table}" WHERE ${where}`, ...t.pk.map((k) => full[k]));
    const merged = { ...(old ?? {}), ...full };
    const cols = t.cols.filter((c) => c in merged);
    await db.runAsync(`INSERT OR REPLACE INTO "${table}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => merged[c]));
    return json(merged);
  }
  return json({ error: 'Not found' }, 404);
}

/** Serves the PC web app and the sync API on the local Wi-Fi network. */
export function startServer(db: SQLiteDatabase, onChange?: () => void) {
  if (server) return pairCode;
  pairCode = newCode();
  server = TcpSocket.createServer((socket) => {
    let buf = Buffer.alloc(0);
    socket.on('data', async (d) => {
      buf = Buffer.concat([buf, typeof d === 'string' ? Buffer.from(d) : Buffer.from(d as Uint8Array)]);
      const req = parse(buf);
      if (!req) return;
      buf = Buffer.alloc(0);
      let res: Res;
      try { res = await route(db, req); } catch (e) { res = json({ error: String(e) }, 500); }
      if (req.method === 'POST') onChange?.();
      const body = Buffer.from(res.body, 'utf8');
      socket.write(Buffer.concat([Buffer.from(`HTTP/1.1 ${res.status} OK\r\nContent-Type: ${res.type}\r\nContent-Length: ${body.length}\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n`), body]));
      socket.end();
    });
    socket.on('error', () => {});
  }).listen({ port: PORT, host: '0.0.0.0' });
  server.on('error', () => { server = null; });
  return pairCode;
}
export function stopServer() {
  server?.close(); server = null; tokens.clear(); pairCode = '';
}

// Client: sync with another phone running the server ---------------------------------
export type Peer = { url: string; token: string; name: string; pulled: number; pushed: number };
export async function peers(db: SQLiteDatabase): Promise<Peer[]> { return JSON.parse((await getSetting(db, 'sync.peers')) ?? '[]'); }
const savePeers = (db: SQLiteDatabase, p: Peer[]) => setSetting(db, 'sync.peers', JSON.stringify(p));
async function call(url: string, path: string, token: string | null, body?: unknown) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 30_000);
  try {
    const r = await fetch(url + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Token': token } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
    return j;
  } finally { clearTimeout(t); }
}
export async function pair(db: SQLiteDatabase, ip: string, code: string) {
  const url = ip.startsWith('http') ? ip.replace(/\/$/, '') : `http://${ip}${ip.includes(':') ? '' : `:${PORT}`}`;
  const { token, name } = await call(url, '/api/pair', null, { code: code.trim() });
  const list = (await peers(db)).filter((x) => x.url !== url);
  await savePeers(db, [...list, { url, token, name, pulled: 0, pushed: 0 }]);
}
export async function forget(db: SQLiteDatabase, url: string) { await savePeers(db, (await peers(db)).filter((x) => x.url !== url)); }
/** Pulls the other phone's changes, then pushes ours. Returns rows received and sent. */
export async function syncWith(db: SQLiteDatabase, peer: Peer) {
  const startedAt = nowMs();
  const { now, rows } = await call(peer.url, `/api/changes?since=${peer.pulled}`, peer.token);
  const got = await merge(db, rows);
  const mine = await changesSince(db, peer.pushed);
  const sent = Object.values(mine).reduce((a, l) => a + l.length, 0);
  if (sent) await call(peer.url, '/api/push', peer.token, { rows: mine });
  const list = await peers(db);
  await savePeers(db, list.map((x) => (x.url === peer.url ? { ...x, pulled: now, pushed: startedAt } : x)));
  return { got, sent };
}
export async function syncAll(db: SQLiteDatabase) {
  const out: { name: string; ok: boolean; msg: string }[] = [];
  for (const p of await peers(db)) {
    try { const r = await syncWith(db, p); out.push({ name: p.name, ok: true, msg: `received ${r.got}, sent ${r.sent}` }); }
    catch (e) { out.push({ name: p.name, ok: false, msg: String(e instanceof Error ? e.message : e) }); }
  }
  return out;
}
