import { BinarySnapshotEncoder, type WireEncoding } from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import {
  CONFIG_UPDATE_BURST,
  WS_OPEN,
  timingSafeTokenEqual,
  type RoomClientRecord,
} from './types.js';

export interface CreateRoomClientRecordParams {
  readonly playerId: string;
  readonly reconnectToken: string;
  readonly socket: WebSocket | null;
  readonly clientIp: string | null;
  readonly wireEncoding?: WireEncoding;
  readonly isAgent?: boolean;
}

export function createRoomClientRecord(params: CreateRoomClientRecordParams): RoomClientRecord {
  return {
    playerId: params.playerId,
    reconnectToken: params.reconnectToken,
    ip: params.clientIp,
    socket: params.socket,
    ...(params.isAgent !== undefined ? { isAgent: params.isAgent } : {}),
    wireEncoding: params.wireEncoding ?? 'json',
    deltaEncoder: new BinarySnapshotEncoder(),
    pacingCounter: 0,
    pendingDroppedSnapshots: 0,
    pendingSensoryEvents: [],
    isHidden: false,
    hiddenSinceMs: null,
    lastVisibilityWakeMs: Number.NEGATIVE_INFINITY,
    forceNextKeyframe: true,
    lastVibeReactMs: 0,
    lastVoteEvictMs: 0,
    lastSketchCommitMs: 0,
    lastSketchErrorMs: 0,
    configUpdateTokens: CONFIG_UPDATE_BURST,
    lastConfigUpdateRefillMs: Date.now(),
  };
}

/**
 * Strict BYOK & host credential check: requires a non-Agent human host with an active
 * `WS_OPEN` WebSocket connection so Agent hosts and disconnected hosts can never
 * configure or bill volatile room BYOK keys.
 */
export function isConnectedHumanHostRecord(
  hostClient: RoomClientRecord | undefined,
): hostClient is RoomClientRecord {
  return (
    hostClient !== undefined &&
    !hostClient.isAgent &&
    hostClient.socket !== null &&
    hostClient.socket.readyState === WS_OPEN
  );
}

export function verifyConnectedHumanHostBearer(
  hostClient: RoomClientRecord | undefined,
  bearerToken: string,
): boolean {
  if (!isConnectedHumanHostRecord(hostClient)) {
    return false;
  }
  return timingSafeTokenEqual(bearerToken, hostClient.reconnectToken);
}
