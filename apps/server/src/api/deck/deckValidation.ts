import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  DECK_SCHEMA_VERSION,
  MAX_ACTIVE_RULES,
  RuleCardMetaSchema,
  RuleDeckSnapshotSchema,
  sanitizeText,
  type CreateDeckResponse,
  type RuleDeckEntry,
  type RuleDeckSnapshot,
} from '@monkeys-law/shared';

// ---------------------------------------------------------------------------
// Deck Types, Schema Validation & Hourly Rate-Limit Bucket Helpers
// ---------------------------------------------------------------------------

export interface DeckStoreOptions {
  readonly db: DatabaseSync;
  readonly maxEntries?: number;
  readonly maxCreatesPerIpPerHour?: number;
  readonly maxCreatesPerRoomPerHour?: number;
  readonly trustProxyHops?: number;
  readonly nowMs?: () => number;
}

export interface SaveRoomDeckInput {
  readonly roomId: string;
  readonly matchId: string;
  readonly entries: readonly RuleDeckEntry[];
  readonly title?: string;
  readonly clientIp?: string | null;
}

export type SaveRoomDeckResult =
  | { readonly ok: true; readonly response: CreateDeckResponse }
  | {
      readonly ok: false;
      readonly code: 'NO_ACTIVE_RULES' | 'RATE_LIMITED' | 'INVALID_DECK';
      readonly message: string;
    };

export const ONE_HOUR_MS = 60 * 60 * 1000;
export const DECK_ID_RE = /^[a-zA-Z0-9_-]{3,64}$/;
export const UNVERIFIED_IP_BUCKET = '__unverified__';

const DECK_ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function generateDeckId(): string {
  const bytes = crypto.randomBytes(8);
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += DECK_ID_ALPHABET[bytes[i]! % DECK_ID_ALPHABET.length]!;
  }
  return `ml_${suffix}`;
}

export function buildValidatedDeckSnapshot(params: {
  readonly entries: readonly RuleDeckEntry[];
  readonly title?: string;
  readonly nowMs: number;
}): RuleDeckSnapshot | null {
  const deckId = generateDeckId();
  const createdAt = new Date(params.nowMs).toISOString();
  const sanitizedTitle = params.title ? sanitizeText(params.title, 64) : undefined;

  const slicedEntries = params.entries.slice(0, MAX_ACTIVE_RULES).map((entry) => ({
    meta: RuleCardMetaSchema.parse({
      id: entry.meta.id,
      title: entry.meta.title,
      ...(entry.meta.titleZh !== undefined ? { titleZh: entry.meta.titleZh } : {}),
      monkeyPawNote: entry.meta.monkeyPawNote,
      ...(entry.meta.monkeyPawNoteZh !== undefined
        ? { monkeyPawNoteZh: entry.meta.monkeyPawNoteZh }
        : {}),
      category: entry.meta.category,
      iconEmoji: entry.meta.iconEmoji,
      fairnessMode: entry.meta.fairnessMode,
      ...(entry.meta.authorName !== undefined ? { authorName: entry.meta.authorName } : {}),
      ...(entry.meta.authorId !== undefined ? { authorId: entry.meta.authorId } : {}),
      ...(entry.meta.wishText !== undefined ? { wishText: entry.meta.wishText } : {}),
      ...(entry.meta.origin !== undefined ? { origin: entry.meta.origin } : {}),
    }),
    code: entry.code,
  }));

  const parsedSnapshot = RuleDeckSnapshotSchema.safeParse({
    schemaVersion: DECK_SCHEMA_VERSION,
    deckId,
    createdAt,
    ...(sanitizedTitle && sanitizedTitle.length > 0 ? { title: sanitizedTitle } : {}),
    rules: slicedEntries,
  });

  return parsedSnapshot.success ? parsedSnapshot.data : null;
}

export function parseStoredDeckRow(
  row: { deck_id?: string; schema_version?: number; snapshot_json?: string } | undefined,
): RuleDeckSnapshot | null {
  if (!row || typeof row.snapshot_json !== 'string') {
    return null;
  }
  if (Number(row.schema_version) !== DECK_SCHEMA_VERSION) {
    return null;
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(row.snapshot_json);
  } catch {
    return null;
  }

  const parsed = RuleDeckSnapshotSchema.safeParse(rawJson);
  return parsed.success ? parsed.data : null;
}

export class HourlyBucketTracker {
  private readonly buckets = new Map<string, number[]>();
  private oldestHitMs = Infinity;

  pruneStale(cutoff: number): void {
    if (cutoff < this.oldestHitMs) return;
    this.oldestHitMs = Infinity;
    for (const [key, list] of this.buckets) {
      let keepIdx = 0;
      while (keepIdx < list.length && (list[keepIdx] ?? 0) <= cutoff) {
        keepIdx += 1;
      }
      if (keepIdx >= list.length) {
        this.buckets.delete(key);
      } else {
        this.oldestHitMs = Math.min(this.oldestHitMs, list[keepIdx]!);
        if (keepIdx > 0) list.splice(0, keepIdx);
      }
    }
  }

  isUnderLimit(key: string, limit: number): boolean {
    const list = this.buckets.get(key);
    return !list || list.length < limit;
  }

  recordHit(key: string, now: number): void {
    let list = this.buckets.get(key);
    if (!list) {
      list = [];
      this.buckets.set(key, list);
    }
    list.push(now);
    this.oldestHitMs = Math.min(this.oldestHitMs, now);
  }

  get size(): number {
    return this.buckets.size;
  }
}
