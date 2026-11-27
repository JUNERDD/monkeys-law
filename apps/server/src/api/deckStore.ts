import type { DatabaseSync, StatementSync } from 'node:sqlite';
import {
  CreateDeckResponseSchema,
  DECK_STORE_MAX_ENTRIES,
  toDeckPreview,
  type DeckPreview,
  type RuleDeckSnapshot,
} from '@monkeys-law/shared';
import {
  DECK_ID_RE,
  HourlyBucketTracker,
  ONE_HOUR_MS,
  UNVERIFIED_IP_BUCKET,
  buildValidatedDeckSnapshot,
  parseStoredDeckRow,
  type DeckStoreOptions,
  type SaveRoomDeckInput,
  type SaveRoomDeckResult,
} from './deck/deckValidation.js';
import { runImmediateTransaction } from './sqliteDb.js';

export type {
  DeckStoreOptions,
  SaveRoomDeckInput,
  SaveRoomDeckResult,
} from './deck/deckValidation.js';

// ---------------------------------------------------------------------------
// Server-Authored Playable Rule Deck Store (`node:sqlite` WAL + LRU Eviction)
// ---------------------------------------------------------------------------

export class DeckStore {
  readonly maxEntries: number;
  readonly maxCreatesPerIpPerHour: number;
  readonly maxCreatesPerRoomPerHour: number;

  private readonly db: DatabaseSync;
  private readonly trustProxyHops: number;
  private readonly nowMs: () => number;

  private readonly insertStmt: StatementSync;
  private readonly countStmt: StatementSync;
  private readonly pruneLruStmt: StatementSync;
  private readonly selectByIdStmt: StatementSync;
  private readonly touchAccessStmt: StatementSync;

  private readonly ipCreateBuckets = new HourlyBucketTracker();
  private readonly roomCreateBuckets = new HourlyBucketTracker();
  private accessSeq = 0;

  constructor(options: DeckStoreOptions) {
    this.db = options.db;
    this.maxEntries = Math.max(1, Math.trunc(options.maxEntries ?? DECK_STORE_MAX_ENTRIES));
    this.maxCreatesPerIpPerHour = Math.max(1, Math.trunc(options.maxCreatesPerIpPerHour ?? 30));
    this.maxCreatesPerRoomPerHour = Math.max(1, Math.trunc(options.maxCreatesPerRoomPerHour ?? 12));
    this.trustProxyHops = Math.max(0, Math.trunc(options.trustProxyHops ?? 0));
    this.nowMs = options.nowMs ?? (() => Date.now());

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS decks (
        deck_id TEXT PRIMARY KEY,
        schema_version INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        last_accessed_at INTEGER NOT NULL,
        title TEXT,
        snapshot_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_decks_last_accessed ON decks(last_accessed_at ASC);
    `);

    this.insertStmt = this.db.prepare(`
      INSERT INTO decks (deck_id, schema_version, created_at, last_accessed_at, title, snapshot_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    this.countStmt = this.db.prepare('SELECT COUNT(*) AS cnt FROM decks');
    this.pruneLruStmt = this.db.prepare(`
      DELETE FROM decks
      WHERE deck_id IN (
        SELECT deck_id FROM decks
        ORDER BY last_accessed_at ASC, rowid ASC
        LIMIT ?
      )
    `);
    this.selectByIdStmt = this.db.prepare(
      'SELECT deck_id, schema_version, snapshot_json FROM decks WHERE deck_id = ?',
    );
    this.touchAccessStmt = this.db.prepare(
      'UPDATE decks SET last_accessed_at = ? WHERE deck_id = ?',
    );
  }

  private nextAccessTimestamp(): number {
    // Monotonically increasing timestamp combining wall clock + tie-breaking sequence
    // so rapid back-to-back reads/writes within the same ms preserve strict LRU order.
    this.accessSeq += 1;
    return this.nowMs() * 1000 + (this.accessSeq % 1000);
  }

  /**
   * Persists a server-owned room rule snapshot strictly validated through `RuleDeckSnapshotSchema`.
   * Zero secret / API key fields can ever enter the snapshot or SQLite row.
   */
  saveRoomDeck(input: SaveRoomDeckInput): SaveRoomDeckResult {
    if (input.entries.length === 0) {
      return {
        ok: false,
        code: 'NO_ACTIVE_RULES',
        message: 'No active rules exist in this match to save as a playable deck.',
      };
    }

    // Fail closed when behind a reverse proxy (TRUST_PROXY >= 1) and client IP cannot be verified
    if (this.trustProxyHops >= 1 && !input.clientIp) {
      return {
        ok: false,
        code: 'RATE_LIMITED',
        message: 'Unable to verify client IP for deck creation.',
      };
    }

    const now = this.nowMs();
    const cutoff = now - ONE_HOUR_MS;
    this.ipCreateBuckets.pruneStale(cutoff);
    this.roomCreateBuckets.pruneStale(cutoff);

    // Check BOTH per-IP AND per-room limits BEFORE mutating either Map so a blocked IP
    // can NEVER burn the room's deck-creation quota.
    const ipBucket = input.clientIp ?? UNVERIFIED_IP_BUCKET;
    if (!this.ipCreateBuckets.isUnderLimit(ipBucket, this.maxCreatesPerIpPerHour)) {
      return {
        ok: false,
        code: 'RATE_LIMITED',
        message: 'Deck creation rate limit reached for this IP. Please try again later.',
      };
    }

    if (!this.roomCreateBuckets.isUnderLimit(input.roomId, this.maxCreatesPerRoomPerHour)) {
      return {
        ok: false,
        code: 'RATE_LIMITED',
        message: 'Too many decks saved from this room recently. Please wait a bit.',
      };
    }

    const snapshot = buildValidatedDeckSnapshot({
      entries: input.entries,
      ...(input.title !== undefined ? { title: input.title } : {}),
      nowMs: now,
    });
    if (!snapshot) {
      return {
        ok: false,
        code: 'INVALID_DECK',
        message: 'Room rule snapshot failed schema validation.',
      };
    }

    const snapshotJson = JSON.stringify(snapshot);
    const accessTs = this.nextAccessTimestamp();

    runImmediateTransaction(this.db, () => {
      this.insertStmt.run(
        snapshot.deckId,
        snapshot.schemaVersion,
        snapshot.createdAt,
        accessTs,
        snapshot.title ?? null,
        snapshotJson,
      );

      const countRow = this.countStmt.get() as { cnt?: number } | undefined;
      const total = Number(countRow?.cnt ?? 0);
      const overflow = total - this.maxEntries;
      if (overflow > 0) {
        this.pruneLruStmt.run(overflow);
      }
    });

    // Record rate-limit hits ONLY after both checks and DB persistence succeed
    this.ipCreateBuckets.recordHit(ipBucket, now);
    this.roomCreateBuckets.recordHit(input.roomId, now);

    const response = CreateDeckResponseSchema.parse({
      deckId: snapshot.deckId,
      sharePath: `/?deck=${snapshot.deckId}`,
      preview: toDeckPreview(snapshot),
    });

    return { ok: true, response };
  }

  /**
   * Retrieves the full server-side `RuleDeckSnapshot`, verifies `schemaVersion`,
   * and touches `last_accessed_at` for LRU tracking.
   */
  getDeckSnapshot(deckId: string): RuleDeckSnapshot | null {
    if (!DECK_ID_RE.test(deckId)) {
      return null;
    }

    const row = this.selectByIdStmt.get(deckId) as
      | { deck_id?: string; schema_version?: number; snapshot_json?: string }
      | undefined;

    const snapshot = parseStoredDeckRow(row);
    if (!snapshot) {
      return null;
    }

    try {
      this.touchAccessStmt.run(this.nextAccessTimestamp(), deckId);
    } catch {
      // Non-fatal LRU touch error
    }

    return snapshot;
  }

  /**
   * Returns a client-safe `DeckPreview` with strictly ZERO raw JS code and ZERO keys.
   */
  getDeckPreview(deckId: string): DeckPreview | null {
    const snapshot = this.getDeckSnapshot(deckId);
    if (!snapshot) {
      return null;
    }
    return toDeckPreview(snapshot);
  }

  count(): number {
    const row = this.countStmt.get() as { cnt?: number } | undefined;
    return Number(row?.cnt ?? 0);
  }

  getRateLimitBucketCountsForTest(): { readonly ipBuckets: number; readonly roomBuckets: number } {
    return {
      ipBuckets: this.ipCreateBuckets.size,
      roomBuckets: this.roomCreateBuckets.size,
    };
  }
}
