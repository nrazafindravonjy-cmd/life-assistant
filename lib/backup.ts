import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import type { SQLiteDatabase } from 'expo-sqlite';
import { today } from './db';
import { getSetting, setSetting } from './health';

const PW = 'la.backup.pw';
const WEEK = 7 * 86_400_000;
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const pathOf = (f: File) => decodeURIComponent(f.uri.replace(/^file:\/\//, ''));
const localDir = () => { const d = new Directory(Paths.document, 'backups'); if (!d.exists) d.create({ idempotent: true, intermediates: true }); return d; };

export const hasBackupPassword = async () => !!(await SecureStore.getItemAsync(PW));
export const setBackupPassword = (pw: string) => SecureStore.setItemAsync(PW, pw);
export const backupFolder = (db: SQLiteDatabase) => getSetting(db, 'backup.folder');
export async function pickBackupFolder(db: SQLiteDatabase) {
  const d = await Directory.pickDirectoryAsync();
  await setSetting(db, 'backup.folder', d.uri);
  return d.uri;
}
export async function backupStatus(db: SQLiteDatabase) {
  const [last, auto, folder] = await Promise.all([getSetting(db, 'backup.last'), getSetting(db, 'backup.auto'), getSetting(db, 'backup.folder')]);
  const local = localDir().list().filter((f): f is File => f instanceof File).map((f) => ({ name: f.name, size: f.size ?? 0, uri: f.uri })).sort((a, b) => b.name.localeCompare(a.name));
  return { last: last ? Number(last) : null, auto: auto !== '0', folder, local };
}
export const setAutoBackup = (db: SQLiteDatabase, on: boolean) => setSetting(db, 'backup.auto', on ? '1' : '0');

/**
 * Writes a full copy of the database, encrypted with the backup password (not the device key),
 * so it can be opened on a new phone. Keeps the last 4 copies on the phone and, if a folder was
 * chosen (e.g. a Google Drive or SD-card folder), also copies it there.
 */
export async function backupNow(db: SQLiteDatabase) {
  const pw = await SecureStore.getItemAsync(PW);
  if (!pw) throw new Error('Set a backup password first.');
  const dir = localDir();
  const name = `life-assistant-${today()}-${Date.now() % 100000}.labak`;
  const f = new File(dir, name);
  await db.execAsync(`ATTACH DATABASE ${q(pathOf(f))} AS bk KEY ${q(pw)}; SELECT sqlcipher_export('bk'); DETACH DATABASE bk;`);
  const old = dir.list().filter((x): x is File => x instanceof File).sort((a, b) => b.name.localeCompare(a.name)).slice(4);
  for (const o of old) o.delete();
  let copied = false;
  const folder = await getSetting(db, 'backup.folder');
  if (folder) {
    try {
      const out = new Directory(folder).createFile(name, 'application/octet-stream');
      await out.write(await f.bytes());
      copied = true;
    } catch { copied = false; }
  }
  await setSetting(db, 'backup.last', String(Date.now()));
  return { name, size: f.size ?? 0, copied };
}

/** Runs from the Today screen: a backup at most once a week when automatic backups are on. */
export async function maybeAutoBackup(db: SQLiteDatabase) {
  const s = await backupStatus(db);
  if (!s.auto || !(await hasBackupPassword())) return null;
  if (s.last && Date.now() - s.last < WEEK) return null;
  return backupNow(db).catch(() => null);
}

/** Replaces all data with the content of a backup file. Columns are matched by name, so older backups load too. */
export async function restore(db: SQLiteDatabase, uri: string, pw: string) {
  const tmp = new File(Paths.cache, 'restore.labak');
  if (tmp.exists) tmp.delete();
  await new File(uri).copy(tmp);
  await db.execAsync(`ATTACH DATABASE ${q(pathOf(tmp))} AS rs KEY ${q(pw)};`);
  try {
    try { await db.getFirstAsync('SELECT COUNT(*) FROM rs.sqlite_master'); } catch { throw new Error('Wrong password or not a backup file.'); }
    const tables = await db.getAllAsync<{ name: string }>("SELECT name FROM main.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
    const theirs = new Set((await db.getAllAsync<{ name: string }>("SELECT name FROM rs.sqlite_master WHERE type = 'table'")).map((t) => t.name));
    await db.withTransactionAsync(async () => {
      for (const { name } of tables) {
        if (!theirs.has(name)) continue;
        const mine = (await db.getAllAsync<{ name: string }>(`PRAGMA main.table_info(${q(name)})`)).map((c) => c.name);
        const them = new Set((await db.getAllAsync<{ name: string }>(`PRAGMA rs.table_info(${q(name)})`)).map((c) => c.name));
        const cols = mine.filter((c) => them.has(c)).map((c) => `"${c}"`).join(', ');
        await db.execAsync(`DELETE FROM main."${name}"; INSERT INTO main."${name}" (${cols}) SELECT ${cols} FROM rs."${name}";`);
      }
    });
  } finally {
    await db.execAsync('DETACH DATABASE rs;').catch(() => {});
    tmp.delete();
  }
}
export async function pickAndRestore(db: SQLiteDatabase, pw: string) {
  const r = await File.pickFileAsync();
  if (r.canceled) return false;
  await restore(db, r.result.uri, pw);
  return true;
}
