import { redactSecrets } from '@monkeys-law/compiler';
import type { ServerErrorCode, ServerMessage, WireEncoding } from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import {
  CLIENT_VISIBILITY_SUSTAINED_HIDDEN_MS,
  CLIENT_VISIBILITY_WAKE_COOLDOWN_MS,
  MAX_PENDING_SENSORY_EVENTS,
  SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES,
  SNAPSHOT_PACING_TIER1_BYTES,
  SNAPSHOT_PACING_TIER2_BYTES,
  applyClientVisibilityTransition,
  broadcastSnapshotFrames,
  sendSnapshotToClient,
} from './clientStreamPacer.js';
import {
  createRoomClientRecord,
  isConnectedHumanHostRecord,
  verifyConnectedHumanHostBearer,
} from './clientTokenAuth.js';
import {
  CONFIG_UPDATE_BURST,
  CONFIG_UPDATE_REFILL_PER_SEC,
  WS_OPEN,
  type RoomClientRecord,
} from './types.js';

export {
  CLIENT_VISIBILITY_SUSTAINED_HIDDEN_MS,
  CLIENT_VISIBILITY_WAKE_COOLDOWN_MS,
  MAX_PENDING_SENSORY_EVENTS,
  SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES,
  SNAPSHOT_PACING_TIER1_BYTES,
  SNAPSHOT_PACING_TIER2_BYTES,
};

export interface RoomClientRegistryOptions {
  readonly snapshotBackpressureHighWaterBytes?: number;
}

/**
 * Owns connected WebSocket client records, headless Agent records, reconnect tokens,
 * per-client rate buckets, host IP tracking, and serialized WS fan-out for one room.
 */
export class RoomClientRegistry {
  private readonly clients = new Map<string, RoomClientRecord>();
  private readonly tokenToPlayerId = new Map<string, string>();
  private readonly socketToPlayerId = new Map<WebSocket, string>();
  private readonly snapshotHighWaterBytes: number;
  private hostIp: string | null = null;
  private hasEverHadHuman = false;
  private droppedSnapshotFrames = 0;

  constructor(options?: RoomClientRegistryOptions) {
    this.snapshotHighWaterBytes = Math.max(
      1,
      options?.snapshotBackpressureHighWaterBytes ?? SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES,
    );
  }

  getDroppedSnapshotCount(): number {
    return this.droppedSnapshotFrames;
  }

  getHostIp(): string | null {
    return this.hostIp;
  }

  setHostIp(ip: string | null): void {
    this.hostIp = ip;
  }

  hasHadHuman(): boolean {
    return this.hasEverHadHuman;
  }

  markHadHuman(): void {
    this.hasEverHadHuman = true;
  }

  getClient(playerId: string): RoomClientRecord | undefined {
    return this.clients.get(playerId);
  }

  getClientIp(playerId: string): string | null {
    return this.clients.get(playerId)?.ip ?? null;
  }

  getPlayerIdBySocket(socket: WebSocket): string | undefined {
    return this.socketToPlayerId.get(socket);
  }

  getPlayerIdByToken(reconnectToken: string): string | undefined {
    return this.tokenToPlayerId.get(reconnectToken);
  }

  getConnectedClientCount(): number {
    let count = 0;
    for (const client of this.clients.values()) {
      if (client.socket && client.socket.readyState === WS_OPEN) {
        count += 1;
      }
    }
    return count;
  }

  isConnectedHumanHost(hostId: string | null): boolean {
    if (!hostId) {
      return false;
    }
    return isConnectedHumanHostRecord(this.clients.get(hostId));
  }

  verifyHostBearerToken(hostId: string | null, bearerToken: string): boolean {
    if (!hostId) {
      return false;
    }
    return verifyConnectedHumanHostBearer(this.clients.get(hostId), bearerToken);
  }

  registerNewClient(
    playerId: string,
    reconnectToken: string,
    socket: WebSocket,
    clientIp: string | null,
    isHost: boolean,
    wireEncoding: WireEncoding = 'json',
  ): RoomClientRecord {
    const record = createRoomClientRecord({
      playerId,
      reconnectToken,
      socket,
      clientIp,
      wireEncoding,
      isAgent: false,
    });
    this.clients.set(playerId, record);
    this.tokenToPlayerId.set(reconnectToken, playerId);
    this.socketToPlayerId.set(socket, playerId);
    this.hasEverHadHuman = true;
    if (isHost) {
      this.hostIp = clientIp;
    }
    return record;
  }

  registerHeadlessAgentClient(
    playerId: string,
    sessionToken: string,
    clientIp: string | null,
    isHost: boolean,
  ): RoomClientRecord {
    const record = createRoomClientRecord({
      playerId,
      reconnectToken: sessionToken,
      socket: null,
      clientIp,
      wireEncoding: 'json',
      isAgent: true,
    });
    this.clients.set(playerId, record);
    this.tokenToPlayerId.set(sessionToken, playerId);
    if (isHost) {
      this.hostIp = clientIp;
    }
    return record;
  }

  rebindReconnectedClient(
    record: RoomClientRecord,
    socket: WebSocket,
    clientIp: string | null,
    wireEncoding: WireEncoding = 'json',
  ): void {
    if (record.socket && record.socket !== socket) {
      this.socketToPlayerId.delete(record.socket);
      try {
        record.socket.close(4000, 'replaced_by_reconnect');
      } catch {
        // Ignore close errors
      }
    }
    record.socket = socket;
    record.ip = clientIp;
    record.wireEncoding = wireEncoding;
    record.deltaEncoder.reset();
    record.pacingCounter = 0;
    record.pendingDroppedSnapshots = 0;
    record.pendingSensoryEvents.length = 0;
    record.isHidden = false;
    record.hiddenSinceMs = null;
    record.lastVisibilityWakeMs = Number.NEGATIVE_INFINITY;
    record.forceNextKeyframe = true;
    if (!record.isAgent) {
      this.hasEverHadHuman = true;
    }
    this.socketToPlayerId.set(socket, record.playerId);
  }

  setClientVisibility(playerId: string, hidden: boolean, nowMs = Date.now()): boolean {
    const client = this.clients.get(playerId);
    if (!client) {
      return false;
    }
    return applyClientVisibilityTransition(client, hidden, nowMs, this.snapshotHighWaterBytes);
  }

  detachSocket(socket: WebSocket): void {
    this.socketToPlayerId.delete(socket);
  }

  disconnectSocket(socket: WebSocket): string | null {
    const playerId = this.socketToPlayerId.get(socket);
    if (!playerId) {
      return null;
    }
    this.socketToPlayerId.delete(socket);
    const record = this.clients.get(playerId);
    if (record && record.socket === socket) {
      record.socket = null;
    }
    return playerId;
  }

  cleanupPlayerRecord(playerId: string, closeSocketReason?: string): void {
    const existing = this.clients.get(playerId);
    if (!existing) {
      return;
    }
    const socket = existing.socket;
    if (socket) {
      this.socketToPlayerId.delete(socket);
      existing.socket = null;
    }
    this.tokenToPlayerId.delete(existing.reconnectToken);
    this.clients.delete(playerId);
    if (closeSocketReason !== undefined && socket && socket.readyState === WS_OPEN) {
      try {
        socket.close(1000, closeSocketReason);
      } catch {
        // Ignore close errors
      }
    }
  }

  consumeConfigUpdateToken(client: RoomClientRecord): boolean {
    const now = Date.now();
    const elapsedSec = Math.max(0, (now - client.lastConfigUpdateRefillMs) / 1000);
    client.configUpdateTokens = Math.min(
      CONFIG_UPDATE_BURST,
      client.configUpdateTokens + elapsedSec * CONFIG_UPDATE_REFILL_PER_SEC,
    );
    client.lastConfigUpdateRefillMs = now;
    if (client.configUpdateTokens < 1) {
      return false;
    }
    client.configUpdateTokens -= 1;
    return true;
  }

  broadcast(message: ServerMessage, isDisposed: boolean): void {
    if (isDisposed || this.clients.size === 0) {
      return;
    }
    if (message.type === 'SNAPSHOT') {
      this.droppedSnapshotFrames += broadcastSnapshotFrames(
        this.clients.values(),
        message,
        this.snapshotHighWaterBytes,
      );
      return;
    }
    let serializedJson: string | null = null;
    for (const client of this.clients.values()) {
      const socket = client.socket;
      if (!socket || socket.readyState !== WS_OPEN) {
        continue;
      }
      if (serializedJson === null) {
        serializedJson = JSON.stringify(message);
      }
      try {
        socket.send(serializedJson);
      } catch {
        // Disconnect handler cleans up dead socket
      }
    }
  }

  sendError(socket: WebSocket, code: ServerErrorCode, message: string): void {
    this.sendToSocket(socket, {
      type: 'ERROR',
      code,
      message: redactSecrets(message).slice(0, 256),
    });
  }

  sendToSocket(socket: WebSocket, message: ServerMessage): void {
    if (socket.readyState !== WS_OPEN) {
      return;
    }
    try {
      if (message.type === 'SNAPSHOT') {
        const playerId = this.socketToPlayerId.get(socket);
        const client = playerId !== undefined ? this.clients.get(playerId) : undefined;
        if (client) {
          if (
            sendSnapshotToClient(client, socket, message, this.snapshotHighWaterBytes) === 'dropped'
          ) {
            this.droppedSnapshotFrames += 1;
          }
          return;
        }
        const bufferedAmount =
          typeof socket.bufferedAmount === 'number' ? socket.bufferedAmount : 0;
        if (bufferedAmount >= this.snapshotHighWaterBytes) {
          this.droppedSnapshotFrames += 1;
          return;
        }
      }
      socket.send(JSON.stringify(message));
    } catch {
      // Ignore transient send error
    }
  }

  closeAndClearAll(reason: string): void {
    this.hostIp = null;
    for (const client of this.clients.values()) {
      if (client.socket && client.socket.readyState === WS_OPEN) {
        try {
          client.socket.close(1001, reason);
        } catch {
          // Ignore close errors
        }
      }
    }
    this.clients.clear();
    this.tokenToPlayerId.clear();
    this.socketToPlayerId.clear();
  }
}
