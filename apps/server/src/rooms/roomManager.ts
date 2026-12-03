import crypto from 'node:crypto';
import {
  MAX_ACTIVE_ROOMS_PER_PROCESS,
  MAX_ROUND_STOCKS,
  MIN_ROUND_STOCKS,
  clamp,
  isPveMatchMode,
  normalizeCampaignMissionId,
  normalizeDifficultyLevel,
  normalizeMapId,
  type RuleDeckEntry,
  type RuleDeckSnapshot,
} from '@monkeys-law/shared';
import type { CompileQueue } from '../api/compileQueue.js';
import type { DeckStore } from '../api/deckStore.js';
import type { EpochStore } from '../api/epochStore.js';
import type { LlmQuotaManager } from '../api/llmQuota.js';
import { loadAndVerifyDeckForRoom } from './manager/deckLoader.js';
import { RoomCreationRateLimiter } from './manager/rateLimiter.js';
import {
  DEFAULT_DECK_STATIC_GATE_TIMEOUT_MS,
  DEFAULT_MAX_CREATES_PER_IP_PER_MINUTE,
  DEFAULT_MAX_PENDING_UNJOINED_PER_IP,
  allocateRoomCode,
  validateRequestedRoomCode,
  type CreateRoomInput,
  type CreateRoomResult,
  type RoomManagerOptions,
} from './manager/types.js';
import { RoomInstance } from './roomInstance.js';

export type { CreateRoomResult, RoomManagerOptions } from './manager/types.js';

// ---------------------------------------------------------------------------
// RoomManager — Multi-Room Short-Code Registry (Hard Cap <= 10 Rooms/Process)
// ---------------------------------------------------------------------------

export class RoomManager {
  readonly maxRooms: number;
  readonly maxRoomCreatesPerIpPerMinute: number;
  readonly maxPendingUnjoinedRoomsPerIp: number;

  private readonly quotaManager: LlmQuotaManager;
  private readonly compileQueue: CompileQueue;
  private readonly deckStore: DeckStore;
  private readonly epochStore: EpochStore | undefined;
  private readonly trustProxyHops: number;
  private readonly idleRoomGcMs: number | undefined;
  private readonly unjoinedRoomGcMs: number | undefined;
  private readonly deckStaticGateTimeoutMs: number;
  private readonly logger: ((line: string) => void) | undefined;

  private readonly roomsByCode = new Map<string, RoomInstance>();
  private readonly roomsById = new Map<string, RoomInstance>();
  private readonly pendingRequestedCodes = new Set<string>();
  private readonly rateLimiter: RoomCreationRateLimiter;
  private totalDeckStaticGateChecks = 0;
  private disposed = false;

  constructor(options: RoomManagerOptions) {
    this.quotaManager = options.quotaManager;
    this.compileQueue = options.compileQueue;
    this.deckStore = options.deckStore;
    this.epochStore = options.epochStore;
    this.maxRooms = Math.max(1, Math.trunc(options.maxRooms ?? MAX_ACTIVE_ROOMS_PER_PROCESS));
    this.trustProxyHops = Math.max(0, Math.trunc(options.trustProxyHops ?? 0));
    this.idleRoomGcMs = options.idleRoomGcMs;
    this.unjoinedRoomGcMs = options.unjoinedRoomGcMs;
    this.maxRoomCreatesPerIpPerMinute = Math.max(
      1,
      Math.trunc(options.maxRoomCreatesPerIpPerMinute ?? DEFAULT_MAX_CREATES_PER_IP_PER_MINUTE),
    );
    this.maxPendingUnjoinedRoomsPerIp = Math.max(
      1,
      Math.trunc(options.maxPendingUnjoinedRoomsPerIp ?? DEFAULT_MAX_PENDING_UNJOINED_PER_IP),
    );
    this.deckStaticGateTimeoutMs = Math.max(
      100,
      Math.trunc(options.deckStaticGateTimeoutMs ?? DEFAULT_DECK_STATIC_GATE_TIMEOUT_MS),
    );
    this.logger = options.logger;
    this.rateLimiter = new RoomCreationRateLimiter({
      maxRooms: this.maxRooms,
      maxCreatesPerIpPerMinute: this.maxRoomCreatesPerIpPerMinute,
      maxPendingUnjoinedPerIp: this.maxPendingUnjoinedRoomsPerIp,
      nowMs: options.nowMs ?? (() => Date.now()),
    });
  }

  getRoomCount(): number {
    return this.roomsById.size;
  }

  getTotalDeckStaticGateChecks(): number {
    return this.totalDeckStaticGateChecks;
  }

  getRateLimitBucketCountForTest(): number {
    return this.rateLimiter.getRateLimitBucketCount();
  }

  getInFlightCreateCountsForTest(): { readonly global: number; readonly ipBuckets: number } {
    return this.rateLimiter.getInFlightCounts();
  }

  getRoomByCode(rawCode: string): RoomInstance | undefined {
    const normalized = rawCode.trim().toUpperCase();
    if (!normalized) {
      return undefined;
    }
    const room = this.roomsByCode.get(normalized);
    if (room && room.isDisposed()) {
      this.roomsByCode.delete(normalized);
      this.roomsById.delete(room.roomId);
      return undefined;
    }
    return room;
  }

  getRoomById(roomId: string): RoomInstance | undefined {
    const room = this.roomsById.get(roomId);
    if (room && room.isDisposed()) {
      this.roomsById.delete(roomId);
      this.roomsByCode.delete(room.roomCode);
      return undefined;
    }
    return room;
  }

  listRooms(): RoomInstance[] {
    return Array.from(this.roomsById.values()).filter((r) => !r.isDisposed());
  }

  broadcastLlmStatusToAllRooms(notice?: string): void {
    if (this.disposed) {
      return;
    }
    for (const room of this.roomsById.values()) {
      if (!room.isDisposed()) {
        room.broadcastLlmStatus(notice);
      }
    }
  }

  /**
   * Allocates a new room enforcing proxy IP fail-closed checks, per-IP pending/rate
   * caps, global room cap, mutual exclusion of `deckId` + PvE mode, and bounded
   * static-gate verification for `?deck=<id>`. PvE config canonicalization is owned
   * canonically by `@monkeys-law/shared` (`canonicalizePveRoomConfig`) via `MatchMachine`.
   */
  async createRoom(options: CreateRoomInput = {}): Promise<CreateRoomResult> {
    if (this.disposed) {
      return {
        ok: false,
        code: 'ROOM_LIMIT_REACHED',
        message: 'Server is shutting down.',
      };
    }

    if (options.deckId && options.matchMode !== undefined && isPveMatchMode(options.matchMode)) {
      return {
        ok: false,
        code: 'INVALID_DECK',
        message: 'Cannot combine a playable deck with a PvE campaign or side-quest mode.',
      };
    }

    const isCodeTaken = (code: string): boolean =>
      this.getRoomByCode(code) !== undefined || this.pendingRequestedCodes.has(code);
    const requestedCheck = validateRequestedRoomCode(options.requestedRoomCode, isCodeTaken);
    if (!requestedCheck.ok) {
      return requestedCheck;
    }
    const requestedCode = requestedCheck.code;

    // Fail closed when behind a reverse proxy (TRUST_PROXY >= 1) and client IP cannot be verified
    if (this.trustProxyHops >= 1 && !options.clientIp) {
      return {
        ok: false,
        code: 'RATE_LIMITED',
        message: 'Unable to verify client IP for room creation.',
      };
    }

    const reservation = this.rateLimiter.tryAcquireReservation(this.roomsById, options.clientIp);
    if (!reservation.ok) {
      return reservation;
    }
    if (requestedCode) {
      this.pendingRequestedCodes.add(requestedCode);
    }

    try {
      let verifiedDeck: RuleDeckSnapshot | undefined;
      let deckStaticGateChecks = 0;

      if (options.deckId) {
        const deckRes = await loadAndVerifyDeckForRoom(
          options.deckId,
          this.deckStore,
          this.compileQueue,
          this.deckStaticGateTimeoutMs,
          () => {
            this.totalDeckStaticGateChecks += 1;
          },
        );
        deckStaticGateChecks = deckRes.staticGateChecks;
        if (!deckRes.ok) {
          return { ok: false, code: deckRes.code, message: deckRes.message };
        }
        verifiedDeck = deckRes.verifiedDeck;
      }

      if (this.disposed) {
        return {
          ok: false,
          code: 'ROOM_LIMIT_REACHED',
          message: 'Server is shutting down.',
        };
      }

      const roomCode = allocateRoomCode(requestedCode, isCodeTaken);
      const roomId = `room_${crypto.randomBytes(6).toString('hex')}`;

      const clampedStocks =
        options.stocks !== undefined && Number.isFinite(options.stocks)
          ? clamp(Math.trunc(options.stocks), MIN_ROUND_STOCKS, MAX_ROUND_STOCKS)
          : undefined;

      const room = await RoomInstance.create({
        roomId,
        roomCode,
        quotaManager: this.quotaManager,
        compileQueue: this.compileQueue,
        ...(this.epochStore ? { epochStore: this.epochStore } : {}),
        creatorIp: options.clientIp ?? null,
        ...(options.mapId !== undefined ? { mapId: normalizeMapId(options.mapId) } : {}),
        ...(clampedStocks !== undefined ? { stocks: clampedStocks } : {}),
        ...(options.difficulty !== undefined
          ? { difficulty: normalizeDifficultyLevel(options.difficulty) }
          : {}),
        ...(options.matchMode !== undefined ? { matchMode: options.matchMode } : {}),
        ...(options.campaignMissionId !== undefined
          ? { campaignMissionId: normalizeCampaignMissionId(options.campaignMissionId) }
          : {}),
        ...(verifiedDeck ? { initialDeck: verifiedDeck } : {}),
        ...(this.idleRoomGcMs !== undefined ? { idleGcMs: this.idleRoomGcMs } : {}),
        ...(this.unjoinedRoomGcMs !== undefined ? { unjoinedGcMs: this.unjoinedRoomGcMs } : {}),
        ...(this.logger ? { logger: this.logger } : {}),
        onIdleEvict: (evictedRoomId) => {
          this.removeRoomMaps(evictedRoomId);
        },
      });

      if (this.disposed || this.roomsById.size >= this.maxRooms) {
        room.dispose('room_limit_race');
        return {
          ok: false,
          code: 'ROOM_LIMIT_REACHED',
          message: `Maximum active room capacity (${this.maxRooms}) reached.`,
        };
      }
      if (this.getRoomByCode(roomCode)) {
        room.dispose('room_code_conflict');
        return {
          ok: false,
          code: 'ROOM_CODE_CONFLICT',
          message: `Room code "${roomCode}" is already in use.`,
        };
      }

      this.roomsByCode.set(roomCode, room);
      this.roomsById.set(roomId, room);
      this.rateLimiter.recordCreateHit(reservation.ipKey);

      return {
        ok: true,
        roomCode,
        roomId,
        room,
        deckStaticGateChecks,
      };
    } finally {
      if (requestedCode) {
        this.pendingRequestedCodes.delete(requestedCode);
      }
      this.rateLimiter.releaseReservation(reservation.ipKey);
    }
  }

  getDeckEntriesForMatch(roomId: string, matchId: string): RuleDeckEntry[] | null {
    const room = this.getRoomById(roomId);
    return room ? room.getRuleDeckEntriesForMatch(matchId) : null;
  }

  evictRoom(roomId: string, reason = 'room_evicted'): boolean {
    const room = this.roomsById.get(roomId);
    if (!room) {
      return false;
    }
    this.removeRoomMaps(roomId);
    room.dispose(reason);
    return true;
  }

  private removeRoomMaps(roomId: string): void {
    const room = this.roomsById.get(roomId);
    if (room) {
      this.roomsById.delete(roomId);
      this.roomsByCode.delete(room.roomCode);
    }
  }

  disposeAll(reason = 'server_shutdown'): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    for (const room of this.roomsById.values()) {
      room.dispose(reason);
    }
    this.roomsById.clear();
    this.roomsByCode.clear();
    this.pendingRequestedCodes.clear();
    this.rateLimiter.clear();
  }
}
