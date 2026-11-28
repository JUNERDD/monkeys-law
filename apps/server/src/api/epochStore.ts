import type { DatabaseSync, StatementSync } from 'node:sqlite';
import {
  ConservedEpochStateSchema,
  createInitialEpochState,
  type ConservedEpochState,
} from '@monkeys-law/shared';
import { mergeMonotonicEpochState, readEpochSketchBrawlMatches } from './epochMerge.js';
import { ensureEpochProfilesTable, runImmediateTransaction } from './sqliteDb.js';

// ---------------------------------------------------------------------------
// SQLite WAL Two-Cycle Epoch Profile Store (Zero Secrets / Zero Raw JS)
// Stores strictly schema-validated ConservedEpochState + sketch_brawl_matches.
// ---------------------------------------------------------------------------

export const EPOCH_PROFILE_SCHEMA_VERSION = 1;
export const EPOCH_STORE_MAX_ENTRIES = 4096;
export const VESPER_SKETCH_BRAWL_UNLOCK_THRESHOLD = 5;
export const MAX_SKETCH_BRAWL_MATCHES = 9999;

const EPOCH_PROFILE_ID_RE = /^[A-Za-z0-9_-]{3,64}$/;

export function isValidEpochProfileId(value: string): boolean {
  return EPOCH_PROFILE_ID_RE.test(value);
}

export interface EpochStoreOptions {
  readonly db: DatabaseSync;
  readonly maxEntries?: number;
  readonly nowMs?: () => number;
}

export interface EpochProfileRecord {
  readonly profileId: string;
  readonly epochState: ConservedEpochState;
  readonly sketchBrawlMatches: number;
  readonly updatedAt: string;
}

interface RawEpochProfileRow {
  readonly profile_id?: string;
  readonly epoch_state_json?: string;
  readonly sketch_brawl_matches?: number;
  readonly updated_at?: string;
}

function applyVesperSketchUnlock(
  state: ConservedEpochState,
  sketchBrawlMatches: number,
): ConservedEpochState {
  const clampedMatches = Math.min(
    MAX_SKETCH_BRAWL_MATCHES,
    Math.max(readEpochSketchBrawlMatches(state), sketchBrawlMatches),
  );
  const unlockedChallengerIds =
    clampedMatches >= VESPER_SKETCH_BRAWL_UNLOCK_THRESHOLD &&
    !state.unlockedChallengerIds.includes('vesper_playable')
      ? ([
          ...state.unlockedChallengerIds,
          'vesper_playable',
        ] as ConservedEpochState['unlockedChallengerIds'])
      : state.unlockedChallengerIds;
  const candidate =
    clampedMatches > 0 || state.sketchBrawlMatches !== undefined
      ? {
          ...state,
          unlockedChallengerIds,
          sketchBrawlMatches: clampedMatches,
        }
      : { ...state, unlockedChallengerIds };
  const parsed = ConservedEpochStateSchema.safeParse(candidate);
  return parsed.success ? parsed.data : { ...state, unlockedChallengerIds };
}

function parseEpochRow(row: RawEpochProfileRow | undefined): EpochProfileRecord | null {
  if (
    !row ||
    typeof row.profile_id !== 'string' ||
    typeof row.epoch_state_json !== 'string' ||
    typeof row.updated_at !== 'string'
  ) {
    return null;
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(row.epoch_state_json);
  } catch {
    return null;
  }

  const checked = ConservedEpochStateSchema.safeParse(parsedJson);
  if (!checked.success) {
    return null;
  }

  const rawMatches = Number(row.sketch_brawl_matches ?? 0);
  const sketchBrawlMatches =
    Number.isFinite(rawMatches) && rawMatches >= 0
      ? Math.min(MAX_SKETCH_BRAWL_MATCHES, Math.trunc(rawMatches))
      : 0;

  return {
    profileId: row.profile_id,
    epochState: applyVesperSketchUnlock(checked.data, sketchBrawlMatches),
    sketchBrawlMatches,
    updatedAt: row.updated_at,
  };
}

export class EpochStore {
  readonly maxEntries: number;

  private readonly db: DatabaseSync;
  private readonly nowMs: () => number;

  private readonly selectStmt: StatementSync;
  private readonly upsertStmt: StatementSync;
  private readonly touchStmt: StatementSync;
  private readonly deleteStmt: StatementSync;
  private readonly countStmt: StatementSync;
  private readonly pruneLruStmt: StatementSync;
  private accessSeq = 0;

  constructor(options: EpochStoreOptions) {
    this.db = options.db;
    this.maxEntries = Math.max(1, Math.trunc(options.maxEntries ?? EPOCH_STORE_MAX_ENTRIES));
    this.nowMs = options.nowMs ?? (() => Date.now());

    ensureEpochProfilesTable(this.db);

    this.selectStmt = this.db.prepare(
      'SELECT profile_id, epoch_state_json, sketch_brawl_matches, updated_at FROM epoch_profiles WHERE profile_id = ?',
    );
    this.upsertStmt = this.db.prepare(`
      INSERT INTO epoch_profiles (
        profile_id, schema_version, epoch_state_json, sketch_brawl_matches, updated_at, last_accessed_at
      )
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(profile_id) DO UPDATE SET
        schema_version = excluded.schema_version,
        epoch_state_json = excluded.epoch_state_json,
        sketch_brawl_matches = excluded.sketch_brawl_matches,
        updated_at = excluded.updated_at,
        last_accessed_at = excluded.last_accessed_at
    `);
    this.touchStmt = this.db.prepare(
      'UPDATE epoch_profiles SET last_accessed_at = ? WHERE profile_id = ?',
    );
    this.deleteStmt = this.db.prepare('DELETE FROM epoch_profiles WHERE profile_id = ?');
    this.countStmt = this.db.prepare('SELECT COUNT(*) AS cnt FROM epoch_profiles');
    this.pruneLruStmt = this.db.prepare(`
      DELETE FROM epoch_profiles
      WHERE profile_id IN (
        SELECT profile_id FROM epoch_profiles
        ORDER BY last_accessed_at ASC, rowid ASC
        LIMIT ?
      )
    `);
  }

  private nextAccessTimestamp(): number {
    this.accessSeq += 1;
    return this.nowMs() * 1000 + (this.accessSeq % 1000);
  }

  private pruneOverflow(): void {
    const countRow = this.countStmt.get() as { cnt?: number } | undefined;
    const total = Number(countRow?.cnt ?? 0);
    const overflow = total - this.maxEntries;
    if (overflow > 0) {
      this.pruneLruStmt.run(overflow);
    }
  }

  /**
   * Reads a validated epoch profile by key (read-only API safe; zero credentials or raw JS).
   */
  getProfile(profileId: string): EpochProfileRecord | null {
    if (!isValidEpochProfileId(profileId)) {
      return null;
    }
    const row = this.selectStmt.get(profileId) as RawEpochProfileRow | undefined;
    const record = parseEpochRow(row);
    if (!record) {
      return null;
    }
    try {
      this.touchStmt.run(this.nextAccessTimestamp(), profileId);
    } catch {
      // Non-fatal LRU touch error
    }
    return record;
  }

  /**
   * Persists a strictly schema-validated `ConservedEpochState`, preserving the existing
   * `sketch_brawl_matches` counter and auto-unlocking `'vesper_playable'` at `>= 5` matches.
   * Rejects any payload with unknown fields (e.g. accidental secrets or BYOK keys).
   */
  saveEpochState(profileId: string, rawState: unknown): EpochProfileRecord | null {
    if (!isValidEpochProfileId(profileId)) {
      return null;
    }
    const checked = ConservedEpochStateSchema.safeParse(rawState);
    if (!checked.success) {
      return null;
    }

    const updatedAt = new Date(this.nowMs()).toISOString();
    const accessTs = this.nextAccessTimestamp();

    return runImmediateTransaction(this.db, () => {
      const existing = parseEpochRow(
        this.selectStmt.get(profileId) as RawEpochProfileRow | undefined,
      );
      const mergedBase = existing
        ? mergeMonotonicEpochState(existing.epochState, checked.data)
        : checked.data;
      const sketchBrawlMatches = Math.min(
        MAX_SKETCH_BRAWL_MATCHES,
        Math.max(existing?.sketchBrawlMatches ?? 0, readEpochSketchBrawlMatches(mergedBase)),
      );
      const normalizedState = applyVesperSketchUnlock(mergedBase, sketchBrawlMatches);

      this.upsertStmt.run(
        profileId,
        EPOCH_PROFILE_SCHEMA_VERSION,
        JSON.stringify(normalizedState),
        sketchBrawlMatches,
        updatedAt,
        accessTs,
      );
      this.pruneOverflow();

      return {
        profileId,
        epochState: normalizedState,
        sketchBrawlMatches,
        updatedAt,
      };
    });
  }

  /**
   * Atomically increments `sketch_brawl_matches` for a profile and unlocks
   * `'vesper_playable'` once the counter reaches `>= 5`.
   */
  recordSketchBrawlMatch(profileId: string, rawState?: unknown): EpochProfileRecord | null {
    if (!isValidEpochProfileId(profileId)) {
      return null;
    }

    let providedState: ConservedEpochState | undefined;
    if (rawState !== undefined) {
      const checked = ConservedEpochStateSchema.safeParse(rawState);
      if (!checked.success) {
        return null;
      }
      providedState = checked.data;
    }

    const updatedAt = new Date(this.nowMs()).toISOString();
    const accessTs = this.nextAccessTimestamp();

    return runImmediateTransaction(this.db, () => {
      const existing = parseEpochRow(
        this.selectStmt.get(profileId) as RawEpochProfileRow | undefined,
      );
      const nextMatches = Math.min(
        MAX_SKETCH_BRAWL_MATCHES,
        Math.max(
          (existing?.sketchBrawlMatches ?? 0) + 1,
          providedState ? readEpochSketchBrawlMatches(providedState) : 0,
        ),
      );
      const baseState =
        existing && providedState
          ? mergeMonotonicEpochState(existing.epochState, providedState)
          : (providedState ?? existing?.epochState ?? createInitialEpochState());
      const nextState = applyVesperSketchUnlock(baseState, nextMatches);

      this.upsertStmt.run(
        profileId,
        EPOCH_PROFILE_SCHEMA_VERSION,
        JSON.stringify(nextState),
        nextMatches,
        updatedAt,
        accessTs,
      );
      this.pruneOverflow();

      return {
        profileId,
        epochState: nextState,
        sketchBrawlMatches: nextMatches,
        updatedAt,
      };
    });
  }

  deleteProfile(profileId: string): boolean {
    if (!isValidEpochProfileId(profileId)) {
      return false;
    }
    const result = this.deleteStmt.run(profileId);
    return Number(result.changes ?? 0) > 0;
  }

  count(): number {
    const row = this.countStmt.get() as { cnt?: number } | undefined;
    return Number(row?.cnt ?? 0);
  }
}
