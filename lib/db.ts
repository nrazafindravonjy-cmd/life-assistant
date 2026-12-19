import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Ordered schema migrations. Never edit a shipped entry: append a new one.
 * Every table carries id (UUID), created_at / updated_at (ms) and deleted_at
 * so that Wi-Fi sync can merge changes and propagate deletions later.
 */
const migrations: string[] = [
  `
  CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  CREATE TABLE tasks (
    id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, notes TEXT,
    done INTEGER NOT NULL DEFAULT 0, priority INTEGER NOT NULL DEFAULT 0,
    due_date TEXT, project_id TEXT, parent_id TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE INDEX tasks_due ON tasks(due_date);
  CREATE TABLE habits (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, color TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE habit_logs (
    id TEXT PRIMARY KEY NOT NULL, habit_id TEXT NOT NULL, day TEXT NOT NULL,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER,
    UNIQUE(habit_id, day)
  );
  CREATE TABLE transactions (
    id TEXT PRIMARY KEY NOT NULL, amount INTEGER NOT NULL, kind TEXT NOT NULL,
    category TEXT, note TEXT, day TEXT NOT NULL,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE journal (
    id TEXT PRIMARY KEY NOT NULL, day TEXT NOT NULL, mood INTEGER, energy INTEGER, body TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  `,
  `
  ALTER TABLE tasks ADD COLUMN status TEXT NOT NULL DEFAULT 'todo';
  ALTER TABLE tasks ADD COLUMN recurrence TEXT;
  ALTER TABLE tasks ADD COLUMN reminder_at INTEGER;
  ALTER TABLE tasks ADD COLUMN notif_id TEXT;
  ALTER TABLE tasks ADD COLUMN completed_at INTEGER;
  ALTER TABLE tasks ADD COLUMN sort REAL NOT NULL DEFAULT 0;
  CREATE INDEX tasks_project ON tasks(project_id);
  CREATE INDEX tasks_parent ON tasks(parent_id);
  CREATE TABLE projects (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, color TEXT, archived INTEGER NOT NULL DEFAULT 0,
    sort REAL NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE tags (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE task_tags (
    task_id TEXT NOT NULL, tag_id TEXT NOT NULL,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER,
    PRIMARY KEY (task_id, tag_id)
  );
  `,
  `
  CREATE TABLE events (
    id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, notes TEXT, location TEXT, color TEXT,
    start_at INTEGER NOT NULL, end_at INTEGER NOT NULL, all_day INTEGER NOT NULL DEFAULT 0,
    recurrence TEXT, reminder_min INTEGER, notif_id TEXT, notif_at INTEGER, task_id TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE INDEX events_start ON events(start_at);
  `,
  `
  CREATE TABLE notes (
    id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
    items TEXT, color TEXT, pinned INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0,
    labels TEXT NOT NULL DEFAULT '', reminder_at INTEGER, notif_id TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE pages (
    id TEXT PRIMARY KEY NOT NULL, parent_id TEXT, kind TEXT NOT NULL DEFAULT 'page',
    title TEXT NOT NULL DEFAULT '', blocks TEXT NOT NULL DEFAULT '[]', schema TEXT, props TEXT NOT NULL DEFAULT '{}',
    favorite INTEGER NOT NULL DEFAULT 0, sort REAL NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE INDEX pages_parent ON pages(parent_id);
  `,
  `
  ALTER TABLE habits ADD COLUMN schedule TEXT NOT NULL DEFAULT '1111111';
  ALTER TABLE habits ADD COLUMN target INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE habits ADD COLUMN unit TEXT;
  ALTER TABLE habits ADD COLUMN reminder TEXT;
  ALTER TABLE habits ADD COLUMN notif_ids TEXT;
  ALTER TABLE habits ADD COLUMN goal_id TEXT;
  ALTER TABLE habits ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE habits ADD COLUMN sort REAL NOT NULL DEFAULT 0;
  ALTER TABLE habit_logs ADD COLUMN count INTEGER NOT NULL DEFAULT 1;
  CREATE TABLE goals (
    id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, why TEXT, area TEXT, deadline TEXT,
    status TEXT NOT NULL DEFAULT 'active', color TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE milestones (
    id TEXT PRIMARY KEY NOT NULL, goal_id TEXT NOT NULL, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0,
    due_date TEXT, sort REAL NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  ALTER TABLE tasks ADD COLUMN goal_id TEXT;
  `,
  `
  ALTER TABLE journal ADD COLUMN title TEXT;
  ALTER TABLE journal ADD COLUMN gratitude TEXT;
  ALTER TABLE journal ADD COLUMN activities TEXT;
  ALTER TABLE journal ADD COLUMN photos TEXT;
  ALTER TABLE journal ADD COLUMN prompt TEXT;
  ALTER TABLE journal ADD COLUMN tags TEXT;
  ALTER TABLE journal ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0;
  CREATE INDEX journal_day ON journal(day);
  `,
  `
  CREATE TABLE accounts (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'cash', color TEXT,
    opening INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0, sort REAL NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE categories (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, color TEXT, budget INTEGER,
    sort REAL NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  ALTER TABLE transactions ADD COLUMN account_id TEXT;
  ALTER TABLE transactions ADD COLUMN to_account_id TEXT;
  ALTER TABLE transactions ADD COLUMN category_id TEXT;
  ALTER TABLE transactions ADD COLUMN payee TEXT;
  ALTER TABLE transactions ADD COLUMN source TEXT;
  CREATE INDEX tx_day ON transactions(day);
  CREATE TABLE subscriptions (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, amount INTEGER NOT NULL, account_id TEXT, category_id TEXT,
    rule TEXT NOT NULL DEFAULT 'month:1', next_day TEXT NOT NULL, remind_days INTEGER NOT NULL DEFAULT 2, autopay INTEGER NOT NULL DEFAULT 0,
    notif_id TEXT, active INTEGER NOT NULL DEFAULT 1, note TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE debts (
    id TEXT PRIMARY KEY NOT NULL, person TEXT NOT NULL, direction TEXT NOT NULL, amount INTEGER NOT NULL,
    day TEXT NOT NULL, due_day TEXT, note TEXT, notif_id TEXT, settled INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE debt_payments (
    id TEXT PRIMARY KEY NOT NULL, debt_id TEXT NOT NULL, amount INTEGER NOT NULL, day TEXT NOT NULL, note TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE savings (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, target INTEGER NOT NULL, deadline TEXT, color TEXT, account_id TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE saving_moves (
    id TEXT PRIMARY KEY NOT NULL, saving_id TEXT NOT NULL, amount INTEGER NOT NULL, day TEXT NOT NULL,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  `,
  `
  CREATE TABLE metrics (
    id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, value REAL NOT NULL, value2 REAL, day TEXT NOT NULL, at INTEGER NOT NULL, note TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE INDEX metrics_kind_day ON metrics(kind, day);
  CREATE TABLE sleep (
    id TEXT PRIMARY KEY NOT NULL, day TEXT NOT NULL, bed INTEGER NOT NULL, wake INTEGER NOT NULL, quality INTEGER, note TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE meals (
    id TEXT PRIMARY KEY NOT NULL, day TEXT NOT NULL, meal TEXT NOT NULL, name TEXT NOT NULL, kcal INTEGER, protein INTEGER, note TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE workouts (
    id TEXT PRIMARY KEY NOT NULL, day TEXT NOT NULL, type TEXT NOT NULL, minutes INTEGER, distance REAL, kcal INTEGER, intensity INTEGER,
    sets TEXT, note TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE meds (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, dose TEXT, times TEXT NOT NULL DEFAULT '[]', schedule TEXT NOT NULL DEFAULT '1111111',
    stock INTEGER, notif_ids TEXT, active INTEGER NOT NULL DEFAULT 1, note TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE med_logs (
    id TEXT PRIMARY KEY NOT NULL, med_id TEXT NOT NULL, day TEXT NOT NULL, slot TEXT NOT NULL, taken_at INTEGER NOT NULL,
    UNIQUE(med_id, day, slot)
  );
  `,
  `
  CREATE TABLE test_results (
    id TEXT PRIMARY KEY NOT NULL, test TEXT NOT NULL, day TEXT NOT NULL, scores TEXT NOT NULL, answers TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE reviews (
    id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, period TEXT NOT NULL, answers TEXT NOT NULL DEFAULT '{}', rating INTEGER,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  `,
  `
  CREATE TABLE lists (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'check', color TEXT, sort REAL NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
  CREATE TABLE list_items (id TEXT PRIMARY KEY NOT NULL, list_id TEXT NOT NULL, text TEXT NOT NULL, qty TEXT, section TEXT, price INTEGER,
    done INTEGER NOT NULL DEFAULT 0, sort REAL NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
  CREATE TABLE recipes (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, servings INTEGER, minutes INTEGER, ingredients TEXT NOT NULL DEFAULT '',
    steps TEXT NOT NULL DEFAULT '', tags TEXT, photo TEXT, favorite INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
  CREATE TABLE vault (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, username TEXT, secret TEXT, url TEXT, note TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
  CREATE TABLE people (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, birthday TEXT, phone TEXT, relation TEXT, gifts TEXT, note TEXT,
    notif_id TEXT, last_contact TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
  CREATE TABLE media (id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, creator TEXT, status TEXT NOT NULL DEFAULT 'want',
    rating INTEGER, progress TEXT, note TEXT, finished TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
  CREATE TABLE decks (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
  CREATE TABLE cards (id TEXT PRIMARY KEY NOT NULL, deck_id TEXT NOT NULL, front TEXT NOT NULL, back TEXT NOT NULL,
    ease REAL NOT NULL DEFAULT 2.5, interval INTEGER NOT NULL DEFAULT 0, reps INTEGER NOT NULL DEFAULT 0, due TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
  CREATE TABLE focus (id TEXT PRIMARY KEY NOT NULL, day TEXT NOT NULL, minutes INTEGER NOT NULL, label TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
  CREATE TABLE docs (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, kind TEXT, number TEXT, expires TEXT, photos TEXT NOT NULL DEFAULT '[]',
    note TEXT, notif_id TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
  CREATE TABLE assets (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'item', place TEXT, value INTEGER,
    bought TEXT, warranty TEXT, note TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
  CREATE TABLE asset_logs (id TEXT PRIMARY KEY NOT NULL, asset_id TEXT NOT NULL, day TEXT NOT NULL, what TEXT NOT NULL, cost INTEGER,
    odometer INTEGER, next_day TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
  `,
  `
  CREATE TABLE ai_messages (id TEXT PRIMARY KEY NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL);
  `,
  `
  ALTER TABLE med_logs ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE med_logs ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE med_logs ADD COLUMN deleted_at INTEGER;
  UPDATE med_logs SET created_at = taken_at, updated_at = taken_at;
  CREATE INDEX med_logs_day ON med_logs(day);
  CREATE INDEX habit_logs_habit_day ON habit_logs(habit_id, day);
  CREATE INDEX tx_account ON transactions(account_id);
  CREATE INDEX tx_to_account ON transactions(to_account_id);
  CREATE INDEX tasks_goal ON tasks(goal_id);
  CREATE INDEX task_tags_task ON task_tags(task_id);
  CREATE INDEX milestones_goal ON milestones(goal_id);
  CREATE INDEX debt_payments_debt ON debt_payments(debt_id);
  CREATE INDEX saving_moves_saving ON saving_moves(saving_id);
  CREATE INDEX list_items_list ON list_items(list_id);
  CREATE INDEX cards_deck_due ON cards(deck_id, due);
  CREATE INDEX asset_logs_asset ON asset_logs(asset_id);
  CREATE INDEX sleep_day ON sleep(day);
  CREATE INDEX meals_day ON meals(day);
  CREATE INDEX workouts_day ON workouts(day);
  CREATE INDEX focus_day ON focus(day);
  `,
];

export async function initDb(db: SQLiteDatabase, key: string) {
  // SQLCipher: the key must be the first statement on the connection.
  await db.execAsync(`PRAGMA key = "x'${key}'";`);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let v = row?.user_version ?? 0;
  for (; v < migrations.length; v++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(migrations[v]);
    });
    await db.execAsync(`PRAGMA user_version = ${v + 1}`);
  }
}

export const today = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;


export const nowMs = () => Date.now();
