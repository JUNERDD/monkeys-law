import crypto from 'node:crypto';
import type { MatchMachine, MatchSideEffect } from '@monkeys-law/engine';
import {
  isFighterId,
  type FighterId,
  type LlmStatusSummary,
  type ParticipantRole,
  type ServerErrorCode,
  type ServerMessage,
  type ServerSnapshot,
  type WireEncoding,
} from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import type { RoomAgentBridge } from '../../agent/roomAgentBridge.js';
import type { RoomClientRegistry } from './clientRegistry.js';
import type { RoomScheduler } from './tickLoop.js';

export interface RoomJoinContext {
  readonly roomId: string;
  readonly roomCode: string;
  readonly machine: MatchMachine;
  readonly clients: RoomClientRegistry;
  readonly scheduler: RoomScheduler;
  readonly agentBridge?: RoomAgentBridge;
  readonly isDisposed: () => boolean;
  readonly getLastSnapshot: () => ServerSnapshot | null;
  readonly getLlmStatusSummary: () => LlmStatusSummary;
  readonly setLastBroadcastLlmMode: (mode: LlmStatusSummary['llmMode']) => void;
  readonly dispatchSideEffects: (effects: readonly MatchSideEffect[]) => void;
  readonly broadcast: (message: ServerMessage) => void;
  readonly broadcastRoomState: () => void;
}

export interface RoomJoinParams {
  readonly playerName: string;
  readonly reconnectToken?: string;
  readonly fighterId?: FighterId;
  readonly wireEncoding?: WireEncoding;
  readonly participantRole?: ParticipantRole;
  readonly clientIp: string | null;
}

/**
 * Handles WebSocket `JOIN_ROOM` admission: seamless `reconnectToken` restoration
 * (for combatants, non-combatant seats, and headless `ws-stream` Agent attachments)
 * plus fresh combatant, `spectator`, and `pve_dm` enrollment.
 */
export function executeRoomJoin(
  ctx: RoomJoinContext,
  socket: WebSocket,
  params: RoomJoinParams,
): { readonly ok: boolean; readonly playerId?: string } {
  if (ctx.isDisposed()) {
    ctx.clients.sendToSocket(socket, {
      type: 'ERROR',
      code: 'ROOM_NOT_FOUND',
      message: 'Room is no longer active.',
    });
    return { ok: false };
  }

  const wireEncoding: WireEncoding = params.wireEncoding === 'bin_v1' ? 'bin_v1' : 'json';

  if (params.reconnectToken) {
    const existingPlayerId = ctx.clients.getPlayerIdByToken(params.reconnectToken);
    if (existingPlayerId) {
      const record = ctx.clients.getClient(existingPlayerId);
      const previousHostId = ctx.machine.getHostPlayerId();
      if (record && ctx.machine.reconnectPlayer(existingPlayerId, params.reconnectToken)) {
        ctx.clients.rebindReconnectedClient(record, socket, params.clientIp, wireEncoding);
        if (record.isAgent) {
          ctx.agentBridge?.touchSession(existingPlayerId);
        }

        const currentHostId = ctx.machine.getHostPlayerId();
        const promotedToHost = previousHostId === null && currentHostId === existingPlayerId;
        if (
          currentHostId === existingPlayerId &&
          (!record.isAgent || ctx.clients.getHostIp() === null)
        ) {
          ctx.clients.setHostIp(params.clientIp);
        }

        ctx.scheduler.cancelIdleEviction();
        ctx.scheduler.startLoop();

        const reconnectEffects = ctx.machine.drainPendingSideEffects();
        if (reconnectEffects.length > 0) {
          ctx.dispatchSideEffects(reconnectEffects);
        }

        ctx.clients.sendToSocket(socket, {
          type: 'WELCOME',
          playerId: existingPlayerId,
          reconnectToken: record.reconnectToken,
          roomCode: ctx.roomCode,
          roomId: ctx.roomId,
          isHost: currentHostId === existingPlayerId,
          serverTimeMs: Date.now(),
          ...(wireEncoding === 'bin_v1' ? { wireEncoding: 'bin_v1' as const } : {}),
        });

        const llmStatus = ctx.getLlmStatusSummary();
        ctx.setLastBroadcastLlmMode(llmStatus.llmMode);
        ctx.broadcastRoomState();
        if (promotedToHost) {
          ctx.broadcast({
            type: 'LLM_STATUS',
            llmStatus,
            notice: 'Reconnected player promoted to room host.',
          });
        } else {
          ctx.clients.sendToSocket(socket, { type: 'LLM_STATUS', llmStatus });
        }
        const snap = ctx.getLastSnapshot();
        if (snap) {
          ctx.clients.sendToSocket(socket, { type: 'SNAPSHOT', snapshot: snap });
        }
        return { ok: true, playerId: existingPlayerId };
      }
    }
  }

  const role: ParticipantRole = params.participantRole ?? 'combatant';
  const playerId = `p_${crypto.randomBytes(6).toString('hex')}`;
  const reconnectToken = crypto.randomBytes(24).toString('base64url');
  let isHost = false;

  if (role === 'combatant') {
    const added = ctx.machine.addPlayer({
      id: playerId,
      name: params.playerName,
      reconnectToken,
      ...(params.fighterId && isFighterId(params.fighterId) ? { fighterId: params.fighterId } : {}),
    });
    if (!added.ok || !added.player) {
      ctx.clients.sendToSocket(socket, {
        type: 'ERROR',
        code: 'ROOM_FULL',
        message: 'This room already has 6 players.',
      });
      return { ok: false };
    }
    isHost = added.player.isHost;
  } else {
    const addedSeat = ctx.machine.agent.addSeat({
      id: playerId,
      name: params.playerName,
      reconnectToken,
      participantRole: role,
      isAgent: false,
    });
    if (!addedSeat.ok) {
      const code: ServerErrorCode =
        addedSeat.reason === 'INVALID_ROLE_FOR_MODE'
          ? 'INVALID_ROLE_FOR_MODE'
          : addedSeat.reason === 'DM_SEAT_TAKEN'
            ? 'DM_SEAT_TAKEN'
            : 'ROOM_FULL';
      const message =
        code === 'INVALID_ROLE_FOR_MODE'
          ? 'Dungeon Master role is only available in PvE rooms.'
          : code === 'DM_SEAT_TAKEN'
            ? 'The Dungeon Master seat in this room is already occupied.'
            : 'Spectator capacity for this room is full.';
      ctx.clients.sendToSocket(socket, { type: 'ERROR', code, message });
      return { ok: false };
    }
    isHost = addedSeat.seat.isHost;
    const seatEffects = ctx.machine.drainPendingSideEffects();
    if (seatEffects.length > 0) {
      ctx.dispatchSideEffects(seatEffects);
    }
  }

  ctx.clients.registerNewClient(
    playerId,
    reconnectToken,
    socket,
    params.clientIp,
    isHost,
    wireEncoding,
  );
  ctx.scheduler.cancelIdleEviction();
  ctx.scheduler.startLoop();

  ctx.clients.sendToSocket(socket, {
    type: 'WELCOME',
    playerId,
    reconnectToken,
    roomCode: ctx.roomCode,
    roomId: ctx.roomId,
    isHost,
    serverTimeMs: Date.now(),
    ...(wireEncoding === 'bin_v1' ? { wireEncoding: 'bin_v1' as const } : {}),
  });

  const llmStatus = ctx.getLlmStatusSummary();
  ctx.setLastBroadcastLlmMode(llmStatus.llmMode);
  ctx.broadcastRoomState();
  ctx.clients.sendToSocket(socket, { type: 'LLM_STATUS', llmStatus });
  const snap = ctx.getLastSnapshot();
  if (snap) {
    ctx.clients.sendToSocket(socket, { type: 'SNAPSHOT', snapshot: snap });
  }
  return { ok: true, playerId };
}
