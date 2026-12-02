import crypto from 'node:crypto';
import type { CompiledMod } from '@monkeys-law/compiler';
import type { QuickJsModRuntime } from '@monkeys-law/sandbox';
import {
  MAX_ROUND_STOCKS,
  MIN_ROUND_STOCKS,
  TICK_RATE,
  clamp,
  normalizeCampaignMissionId,
  normalizeDifficultyLevel,
  normalizeMapId,
  type BinarySnapshotEncoder,
  type CampaignMissionId,
  type DifficultyLevel,
  type MapId,
  type MatchMode,
  type RoomConfig,
  type RuleCardMeta,
  type RuleDeckSnapshot,
  type SensoryEvent,
  type WireEncoding,
} from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import type { CompileQueue } from '../../api/compileQueue.js';
import type { EpochStore } from '../../api/epochStore.js';
import type { LlmQuotaManager } from '../../api/llmQuota.js';

// ---------------------------------------------------------------------------
// RoomInstance Contracts, Constants & Shared Helpers
// ---------------------------------------------------------------------------

export interface RoomInstanceOptions {
  readonly roomId: string;
  readonly roomCode: string;
  readonly matchSeed?: number;
  readonly quotaManager: LlmQuotaManager;
  readonly compileQueue: CompileQueue;
  readonly epochStore?: EpochStore;
  readonly modRuntime: QuickJsModRuntime;
  readonly mapId?: MapId | string;
  readonly stocks?: number;
  readonly difficulty?: DifficultyLevel;
  readonly matchMode?: MatchMode;
  readonly campaignMissionId?: CampaignMissionId;
  readonly initialDeck?: RuleDeckSnapshot;
  readonly creatorIp?: string | null;
  readonly idleGcMs?: number;
  readonly unjoinedGcMs?: number;
  readonly onIdleEvict?: (roomId: string) => void;
  readonly logger?: (line: string) => void;
}

export interface RoomClientRecord {
  readonly playerId: string;
  readonly reconnectToken: string;
  ip: string | null;
  socket: WebSocket | null;
  isAgent?: boolean;
  wireEncoding: WireEncoding;
  readonly deltaEncoder: BinarySnapshotEncoder;
  pacingCounter: number;
  pendingDroppedSnapshots: number;
  readonly pendingSensoryEvents: SensoryEvent[];
  isHidden: boolean;
  hiddenSinceMs: number | null;
  lastVisibilityWakeMs: number;
  forceNextKeyframe: boolean;
  lastVibeReactMs: number;
  lastVoteEvictMs: number;
  lastSketchCommitMs?: number;
  lastSketchErrorMs?: number;
  configUpdateTokens: number;
  lastConfigUpdateRefillMs: number;
}

export const WS_OPEN = 1;
export const STEP_NS = BigInt(Math.round(1_000_000_000 / TICK_RATE));
export const DEFAULT_UNJOINED_GC_MS = 15_000;
export const VIBE_REACT_COOLDOWN_MS = 400;
export const VOTE_EVICT_COOLDOWN_MS = 250;
export const SKETCH_COMMIT_COOLDOWN_MS = 280;
export const SKETCH_ERROR_COOLDOWN_MS = 250;
export const CONFIG_UPDATE_BURST = 4;
export const CONFIG_UPDATE_REFILL_PER_SEC = 5;
export const MAX_MATCH_HISTORY_SNAPSHOTS = 6;

function sha256Digest(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

export function timingSafeTokenEqual(provided: string, expected: string): boolean {
  if (provided.length === 0 || expected.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(sha256Digest(provided), sha256Digest(expected));
}

export function compiledModToRuleMeta(
  modId: string,
  mod: CompiledMod,
  origin: RuleCardMeta['origin'],
  authorId: string,
  authorName: string,
  wishText?: string,
): RuleCardMeta {
  return {
    id: modId,
    title: mod.title,
    ...(mod.titleZh !== undefined ? { titleZh: mod.titleZh } : {}),
    monkeyPawNote: mod.monkeyPawNote,
    ...(mod.monkeyPawNoteZh !== undefined ? { monkeyPawNoteZh: mod.monkeyPawNoteZh } : {}),
    category: mod.category,
    iconEmoji: mod.iconEmoji,
    fairnessMode: mod.fairnessMode,
    authorId,
    authorName,
    ...(wishText !== undefined && wishText.length > 0 ? { wishText } : {}),
    ...(origin !== undefined ? { origin } : {}),
  };
}

/**
 * Unified AbortSignal fan-in utility: returns a fresh AbortController that aborts
 * immediately if any source signal is already aborted or aborts later, plus an
 * idempotent cleanup function that removes all attached listeners.
 */
export function linkAbortSignals(
  signals: readonly (AbortSignal | undefined)[],
  defaultReason = 'aborted',
): { readonly controller: AbortController; readonly cleanup: () => void } {
  const controller = new AbortController();
  const cleanups: Array<() => void> = [];

  for (const src of signals) {
    if (!src) {
      continue;
    }
    if (src.aborted) {
      controller.abort(src.reason ?? new Error(defaultReason));
      break;
    }
    const onAbort = (): void => {
      controller.abort(src.reason ?? new Error(defaultReason));
    };
    src.addEventListener('abort', onAbort, { once: true });
    cleanups.push(() => src.removeEventListener('abort', onAbort));
  }

  const cleanup = (): void => {
    for (const fn of cleanups) {
      fn();
    }
    cleanups.length = 0;
  };

  return { controller, cleanup };
}

export function buildInitialRoomConfigPatch(options: RoomInstanceOptions): Partial<RoomConfig> {
  return {
    ...(options.mapId !== undefined ? { mapId: normalizeMapId(options.mapId) } : {}),
    ...(options.stocks !== undefined
      ? { stocks: clamp(Math.trunc(options.stocks), MIN_ROUND_STOCKS, MAX_ROUND_STOCKS) }
      : {}),
    ...(options.difficulty !== undefined
      ? { difficulty: normalizeDifficultyLevel(options.difficulty) }
      : {}),
    ...(options.matchMode !== undefined ? { matchMode: options.matchMode } : {}),
    ...(options.campaignMissionId !== undefined
      ? { campaignMissionId: normalizeCampaignMissionId(options.campaignMissionId) }
      : {}),
  };
}
