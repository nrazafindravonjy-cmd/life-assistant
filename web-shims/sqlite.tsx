// Browser stand-in for expo-sqlite: sql.js (pure JS build) kept in localStorage.
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
// @ts-expect-error untyped UMD build
import initSqlJs from 'sql.js/dist/sql-asm.js';

type Params = unknown[];
const flat = (p: unknown[]): Params => (p.length === 1 && Array.isArray(p[0]) ? (p[0] as Params) : p.length === 1 && p[0] && typeof p[0] === 'object' ? (p[0] as never) : p);
const toB64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export class SQLiteDatabase {
  private timer: ReturnType<typeof setTimeout> | null = null;
  constructor(private raw: any, private name: string) {}
  private save() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { try { localStorage.setItem('la.web.db.' + this.name, toB64(this.raw.export())); } catch {} }, 400);
  }
  private rows(sql: string, p: Params) {
    const st = this.raw.prepare(sql);
    try { st.bind(p as never); const out: any[] = []; while (st.step()) out.push(st.getAsObject()); return out; } finally { st.free(); }
  }
  async execAsync(sql: string) {
    try { this.raw.exec(sql); } catch (e) { if (!/sqlcipher|key/i.test(String(e))) throw e; }
    this.save();
  }
  async runAsync(sql: string, ...p: unknown[]) {
    this.rows(sql, flat(p));
    const id = this.raw.exec('SELECT last_insert_rowid()')[0]?.values[0][0] ?? 0;
    this.save();
    return { lastInsertRowId: Number(id), changes: this.raw.getRowsModified() };
  }
  async getAllAsync<T>(sql: string, ...p: unknown[]): Promise<T[]> {
    if (/^\s*pragma\s+key/i.test(sql)) return [];
    return this.rows(sql, flat(p));
  }
  async getFirstAsync<T>(sql: string, ...p: unknown[]): Promise<T | null> { return ((await this.getAllAsync<T>(sql, ...p))[0] ?? null); }
  async withTransactionAsync(fn: () => Promise<void>) {
    this.raw.exec('BEGIN');
    try { await fn(); this.raw.exec('COMMIT'); } catch (e) { this.raw.exec('ROLLBACK'); throw e; }
    this.save();
  }
  async closeAsync() {}
}

let SQL: Promise<any> | null = null;
export async function openDatabaseAsync(name: string) {
  SQL ??= initSqlJs();
  const lib = await SQL;
  let saved: string | null = null; try { saved = localStorage.getItem('la.web.db.' + name); } catch {}
  return new SQLiteDatabase(new lib.Database(saved ? fromB64(saved) : undefined), name);
}

const Ctx = createContext<SQLiteDatabase | null>(null);
export function SQLiteProvider({ databaseName, onInit, children }: { databaseName: string; onInit?: (db: SQLiteDatabase) => Promise<void>; children: ReactNode }) {
  const [db, setDb] = useState<SQLiteDatabase | null>(null);
  useEffect(() => {
    openDatabaseAsync(databaseName).then(async (d) => { await onInit?.(d); setDb(d); });
  }, [databaseName]); // eslint-disable-line react-hooks/exhaustive-deps
  return db ? <Ctx.Provider value={db}>{children}</Ctx.Provider> : null;
}
export const useSQLiteContext = () => useContext(Ctx)!;
