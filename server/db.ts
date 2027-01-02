import Database from 'better-sqlite3';
import type { Database as DatabaseType } from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

let db: DatabaseType | null = null;

export const DATA_DIR = process.env.DATA_DIR ?? path.join(import.meta.dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'fergie-time.db');

export function getDb(): DatabaseType {
  if (db) return db;

  fs.mkdirSync(DATA_DIR, { recursive: true });

  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS saves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      team_name TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      game_state TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  // version two: each account keeps several careers, stored as the game packed them
  db.exec(`
    CREATE TABLE IF NOT EXISTS careers (
      account INTEGER NOT NULL REFERENCES saves(id) ON DELETE CASCADE,
      id TEXT NOT NULL,
      slot TEXT NOT NULL,
      data BLOB NOT NULL,
      saved_at INTEGER NOT NULL,
      PRIMARY KEY (account, id)
    )
  `);
  // goals and chances to watch again; they go when the career does
  db.exec(`
    CREATE TABLE IF NOT EXISTS film (
      account INTEGER NOT NULL,
      career TEXT NOT NULL,
      key TEXT NOT NULL,
      card TEXT NOT NULL,
      data BLOB NOT NULL,
      PRIMARY KEY (account, career, key),
      FOREIGN KEY (account, career) REFERENCES careers(account, id) ON DELETE CASCADE
    )
  `);
  // who may come in: an owner makes codes, each code makes one account, and an account can be shut out again
  const has = new Set((db.prepare('PRAGMA table_info(saves)').all() as Array<{ name: string }>).map((c) => c.name));
  for (const c of ['owner', 'blocked']) if (!has.has(c)) db.exec(`ALTER TABLE saves ADD COLUMN ${c} INTEGER NOT NULL DEFAULT 0`);
  db.exec(`
    CREATE TABLE IF NOT EXISTS invites (
      code TEXT PRIMARY KEY,
      note TEXT NOT NULL DEFAULT '',
      made_at INTEGER NOT NULL,
      used_by INTEGER REFERENCES saves(id) ON DELETE SET NULL,
      used_at INTEGER
    )
  `);

  return db;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
