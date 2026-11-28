import crypto from 'node:crypto';
import type { CampaignMissionId, DifficultyLevel, MapId, MatchMode } from '@monkeys-law/shared';
import type { CompileQueue } from '../../api/compileQueue.js';
import type { DeckStore } from '../../api/deckStore.js';
import type { EpochStore } from '../../api/epochStore.js';
import type { LlmQuotaManager } from '../../api/llmQuota.js';
import type { RoomInstance } from '../roomInstance.js';

// ---------------------------------------------------------------------------
// RoomManager Public Contracts & Constants
// ---------------------------------------------------------------------------

export interface RoomManagerOptions {
  readonly quotaManager: LlmQuotaManager;
  readonly compileQueue: CompileQueue;
  readonly deckStore: DeckStore;
  readonly epochStore?: EpochStore;
  readonly maxRooms?: number;
  readonly trustProxyHops?: number;
  readonly idleRoomGcMs?: number;
  readonly unjoinedRoomGcMs?: number;
  readonly maxRoomCreatesPerIpPerMinute?: number;
  readonly maxPendingUnjoinedRoomsPerIp?: number;
  readonly deckStaticGateTimeoutMs?: number;
  readonly nowMs?: () => number;
  readonly logger?: (line: string) => void;
}

export interface CreateRoomInput {
  readonly deckId?: string;
  readonly mapId?: MapId | string;
  readonly stocks?: number;
  readonly difficulty?: DifficultyLevel;
  readonly matchMode?: MatchMode;
  readonly campaignMissionId?: CampaignMissionId;
  readonly clientIp?: string | null;
}

export type CreateRoomResult =
  | {
      readonly ok: true;
      readonly roomCode: string;
      readonly roomId: string;
      readonly room: RoomInstance;
      readonly deckStaticGateChecks: number;
    }
  | {
      readonly ok: false;
      readonly code: 'ROOM_LIMIT_REACHED' | 'DECK_NOT_FOUND' | 'INVALID_DECK' | 'RATE_LIMITED';
      readonly message: string;
    };

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;
export const ONE_MINUTE_MS = 60_000;
export const DEFAULT_MAX_CREATES_PER_IP_PER_MINUTE = 6;
export const DEFAULT_MAX_PENDING_UNJOINED_PER_IP = 2;
export const DEFAULT_DECK_STATIC_GATE_TIMEOUT_MS = 5000;
export const LOCAL_IP_BUCKET = '__local__';

export function generateRoomCode(): string {
  const bytes = crypto.randomBytes(ROOM_CODE_LENGTH);
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i]! % ROOM_CODE_ALPHABET.length]!;
  }
  return code;
}
