import crypto from 'node:crypto';
import {
  MAX_AGENT_TURNS_PER_MATCH,
  type AgentControlMode,
  type AgentSlot,
  type AgentWakeReason,
  type ParticipantRole,
} from '@monkeys-law/shared';
import { ONE_MINUTE_MS, createKeyedSlidingWindowLimiter } from '../net/ws/httpUtils.js';
import { timingSafeTokenEqual } from '../rooms/instance/types.js';

export const DEFAULT_AGENT_IDLE_TTL_MS = 90_000;
export const DEFAULT_AGENT_ACT_PER_MIN = 30;
export const DEFAULT_AGENT_MUTATION_PER_MIN = 20;

export interface AgentSessionRecord {
  readonly playerId: string;
  readonly sessionToken: string;
  slot: AgentSlot;
  role: ParticipantRole;
  controlMode: AgentControlMode;
  turnsRemaining: number;
  lastMatchId: string;
  lastSeenAtMs: number;
  hasDeliveredMatchEndWake: boolean;
}

export interface AgentSessionStoreOptions {
  readonly maxTurnsPerMatch?: number;
  readonly idleTtlMs?: number;
  readonly actLimitPerMinute?: number;
  readonly mutationLimitPerMinute?: number;
  readonly nowMs?: () => number;
}

export interface CreateAgentSessionInput {
  readonly playerId: string;
  readonly sessionToken?: string;
  readonly slot: AgentSlot;
  readonly role: ParticipantRole;
  readonly controlMode: AgentControlMode;
  readonly matchId: string;
}

export function generateAgentSessionToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

/**
 * Per-room store for authoritative HTTP/MCP `AgentSession` records:
 * - Aligns `24B` `base64url` `sessionToken` with `reconnectToken` (`timingSafeTokenEqual`);
 * - Enforces `maxAgentTurnsPerMatch = 45` (decremented strictly on non-timeout decision wakes);
 * - Applies per-session sliding-window rate limits and `90s` idle expiration.
 */
export class AgentSessionStore {
  readonly maxTurnsPerMatch: number;
  readonly idleTtlMs: number;

  private readonly sessions = new Map<string, AgentSessionRecord>();
  private readonly nowMs: () => number;
  private readonly tryConsumeActBucket: (playerId: string) => boolean;
  private readonly tryConsumeMutationBucket: (playerId: string) => boolean;
  private everHadAgent = false;

  constructor(options: AgentSessionStoreOptions = {}) {
    this.maxTurnsPerMatch = Math.max(
      1,
      Math.trunc(options.maxTurnsPerMatch ?? MAX_AGENT_TURNS_PER_MATCH),
    );
    this.idleTtlMs = Math.max(1_000, Math.trunc(options.idleTtlMs ?? DEFAULT_AGENT_IDLE_TTL_MS));
    this.nowMs = options.nowMs ?? (() => Date.now());
    this.tryConsumeActBucket = createKeyedSlidingWindowLimiter(
      Math.max(1, Math.trunc(options.actLimitPerMinute ?? DEFAULT_AGENT_ACT_PER_MIN)),
      ONE_MINUTE_MS,
      this.nowMs,
    );
    this.tryConsumeMutationBucket = createKeyedSlidingWindowLimiter(
      Math.max(1, Math.trunc(options.mutationLimitPerMinute ?? DEFAULT_AGENT_MUTATION_PER_MIN)),
      ONE_MINUTE_MS,
      this.nowMs,
    );
  }

  hasEverHadAgent(): boolean {
    return this.everHadAgent;
  }

  getActiveSessionCount(): number {
    return this.sessions.size;
  }

  hasActiveSession(playerId: string): boolean {
    return this.sessions.has(playerId);
  }

  getSession(playerId: string): AgentSessionRecord | undefined {
    return this.sessions.get(playerId);
  }

  listSessions(): AgentSessionRecord[] {
    return Array.from(this.sessions.values());
  }

  createSession(input: CreateAgentSessionInput): AgentSessionRecord {
    const now = this.nowMs();
    const record: AgentSessionRecord = {
      playerId: input.playerId,
      sessionToken: input.sessionToken ?? generateAgentSessionToken(),
      slot: input.slot,
      role: input.role,
      controlMode: input.controlMode,
      turnsRemaining: this.maxTurnsPerMatch,
      lastMatchId: input.matchId,
      lastSeenAtMs: now,
      hasDeliveredMatchEndWake: false,
    };
    this.sessions.set(record.playerId, record);
    this.everHadAgent = true;
    return record;
  }

  authenticateBearer(bearerToken: string): AgentSessionRecord | null {
    if (bearerToken.length === 0 || this.sessions.size === 0) {
      return null;
    }
    let matched: AgentSessionRecord | null = null;
    for (const record of this.sessions.values()) {
      if (timingSafeTokenEqual(bearerToken, record.sessionToken)) {
        matched = record;
      }
    }
    if (matched) {
      matched.lastSeenAtMs = this.nowMs();
    }
    return matched;
  }

  touchSession(playerId: string): void {
    const record = this.sessions.get(playerId);
    if (record) {
      record.lastSeenAtMs = this.nowMs();
    }
  }

  syncMatchEpoch(record: AgentSessionRecord, currentMatchId: string): void {
    if (record.lastMatchId !== currentMatchId) {
      record.lastMatchId = currentMatchId;
      record.turnsRemaining = this.maxTurnsPerMatch;
      record.hasDeliveredMatchEndWake = false;
    }
  }

  resetAllForMatch(currentMatchId: string): void {
    for (const record of this.sessions.values()) {
      record.lastMatchId = currentMatchId;
      record.turnsRemaining = this.maxTurnsPerMatch;
      record.hasDeliveredMatchEndWake = false;
    }
  }

  consumeTurnOnWake(
    record: AgentSessionRecord,
    wakeReason: AgentWakeReason,
    currentMatchId: string,
  ): number {
    this.syncMatchEpoch(record, currentMatchId);
    record.lastSeenAtMs = this.nowMs();

    if (wakeReason === 'timeout') {
      return record.turnsRemaining;
    }
    if (wakeReason === 'match_ended') {
      if (record.hasDeliveredMatchEndWake) {
        return record.turnsRemaining;
      }
      record.hasDeliveredMatchEndWake = true;
    }
    record.turnsRemaining = Math.max(0, record.turnsRemaining - 1);
    return record.turnsRemaining;
  }

  tryConsumeActRateLimit(playerId: string): boolean {
    return this.tryConsumeActBucket(playerId);
  }

  tryConsumeMutationRateLimit(playerId: string): boolean {
    return this.tryConsumeMutationBucket(playerId);
  }

  collectIdleExpiredPlayerIds(hasActiveWaiter: (playerId: string) => boolean): string[] {
    const now = this.nowMs();
    const expired: string[] = [];
    for (const record of this.sessions.values()) {
      if (hasActiveWaiter(record.playerId)) {
        record.lastSeenAtMs = now;
        continue;
      }
      if (now - record.lastSeenAtMs > this.idleTtlMs) {
        expired.push(record.playerId);
      }
    }
    return expired;
  }

  removeSession(playerId: string): AgentSessionRecord | undefined {
    const existing = this.sessions.get(playerId);
    if (existing) {
      this.sessions.delete(playerId);
    }
    return existing;
  }

  disposeAll(): void {
    this.sessions.clear();
  }
}
