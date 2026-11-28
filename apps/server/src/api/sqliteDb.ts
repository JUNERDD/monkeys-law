import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// ---------------------------------------------------------------------------
// Shared Native Node 24 SQLite (WAL) Connection Helper & Schema Migrations
// ---------------------------------------------------------------------------

/**
 * Idempotently creates the `epoch_profiles` table for persisting schema-validated
 * `ConservedEpochState` JSON and `sketch_brawl_matches` counters (zero secrets/BYOK).
 */
export function ensureEpochProfilesTable(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS epoch_profiles (
      profile_id TEXT PRIMARY KEY,
      schema_version INTEGER NOT NULL DEFAULT 1,
      epoch_state_json TEXT NOT NULL,
      sketch_brawl_matches INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      last_accessed_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_epoch_profiles_last_accessed
      ON epoch_profiles(last_accessed_at ASC);
  `);
}

/**
 * Opens a shared `node:sqlite` `DatabaseSync` connection configured with:
 * - `PRAGMA busy_timeout = 5000;`
 * - `PRAGMA journal_mode = WAL;` (for file-backed databases)
 * - `PRAGMA synchronous = NORMAL;`
 * - `PRAGMA foreign_keys = ON;`
 *
 * Automatically creates parent directories for file-backed database paths.
 */
export function openSharedSqliteDb(dbPath: string): DatabaseSync {
  const isMemory = dbPath === ':memory:';
  if (!isMemory) {
    const parentDir = path.dirname(path.resolve(dbPath));
    fs.mkdirSync(parentDir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout = 5000;');
  if (!isMemory) {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  ensureEpochProfilesTable(db);
  return db;
}

/**
 * Executes `fn` synchronously inside an atomic SQLite `BEGIN IMMEDIATE` transaction,
 * acquiring a RESERVED write lock upfront and rolling back cleanly on any throw.
 */
export function runImmediateTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err: unknown) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback errors if connection already reset
    }
    throw err;
  }
}
