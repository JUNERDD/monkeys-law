import type { MatchMachine, MatchSideEffect } from '@monkeys-law/engine';
import {
  isFighterId,
  type ClientMessage,
  type LlmStatusSummary,
  type SensoryEvent,
  type ServerErrorCode,
  type ServerMessage,
  type ServerSnapshot,
} from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import type { RoomAgentBridge } from '../../agent/roomAgentBridge.js';
import type { CompileQueue } from '../../api/compileQueue.js';
import type { RoomClientRegistry } from './clientRegistry.js';
import { routeRoomLifecycleMessage } from './matchLifecycleRouter.js';
import { routePveCutsceneAndTownMessage } from './pveCutsceneAndTownRouter.js';
import type { PveDirectorCoordinator } from './pveDirectorCoordinator.js';
import { routePveClientMessage } from './pveMessageHandlers.js';
import { routePveTownClientMessage } from './pveTownMessageHandlers.js';
import { routeCommitSketchMessage } from './sketchMessageHandler.js';
import { VIBE_REACT_COOLDOWN_MS, VOTE_EVICT_COOLDOWN_MS } from './types.js';
import type { WishCompileCoordinator } from './wishCoordinator.js';

export interface MessageRouterContext {
  readonly roomId: string;
  readonly machine: MatchMachine;
  readonly clients: RoomClientRegistry;
  readonly compileQueue: CompileQueue;
  readonly pveDirector: PveDirectorCoordinator;
  readonly wishCoordinator: WishCompileCoordinator;
  readonly agentBridge?: RoomAgentBridge;
  readonly pendingExtraSensoryEvents: SensoryEvent[];
  readonly getLastSnapshot?: () => ServerSnapshot | null;
  readonly getLlmStatusSummary: () => LlmStatusSummary;
  readonly dispatchSideEffects: (effects: readonly MatchSideEffect[]) => void;
  readonly broadcast: (message: ServerMessage) => void;
  readonly broadcastRoomState: () => void;
  readonly broadcastSnapshotAndRoomState: () => void;
  readonly checkZeroHumanIdleState: () => void;
  readonly clearMatchRamCounters?: (matchId: string) => void;
  readonly bindEpochProfileId?: (profileId: string) => void;
  readonly persistEpochState?: () => void;
}

const ALLOWED_NON_COMBATANT_MESSAGE_TYPES = new Set<ClientMessage['type']>([
  'JOIN_ROOM',
  'PING',
  'CLIENT_VISIBILITY',
  'LEAVE_ROOM',
  'UPDATE_ROOM_CONFIG',
  'START_MATCH',
  'PLAY_AGAIN',
  'ABORT_MATCH',
  'VIBE_REACT',
]);

export function routeRoomClientMessage(
  ctx: MessageRouterContext,
  socket: WebSocket,
  msg: ClientMessage,
): void {
  const playerId = ctx.clients.getPlayerIdBySocket(socket);
  if (!playerId) {
    ctx.clients.sendError(socket, 'UNAUTHORIZED', 'Join a room before sending room actions.');
    return;
  }

  const nonCombatantSeat = ctx.machine.agent?.getSeat(playerId);
  if (nonCombatantSeat && !ALLOWED_NON_COMBATANT_MESSAGE_TYPES.has(msg.type)) {
    ctx.clients.sendError(
      socket,
      'SPECTATOR_ACTION_FORBIDDEN',
      `Role "${nonCombatantSeat.role}" cannot perform combatant or hero action "${msg.type}".`,
    );
    return;
  }

  switch (msg.type) {
    case 'JOIN_ROOM':
      return;

    case 'PING':
      ctx.clients.sendToSocket(socket, {
        type: 'PONG',
        clientTimeMs: msg.clientTimeMs,
        serverTimeMs: Date.now(),
      });
      return;

    case 'CLIENT_VISIBILITY': {
      if (ctx.clients.setClientVisibility(playerId, msg.hidden)) {
        const snap = ctx.getLastSnapshot?.();
        if (snap) {
          ctx.clients.sendToSocket(socket, { type: 'SNAPSHOT', snapshot: snap });
        }
      }
      return;
    }

    case 'SELECT_FIGHTER': {
      if (!isFighterId(msg.fighterId)) {
        ctx.clients.sendError(socket, 'INVALID_MESSAGE', 'Unknown fighter archetype.');
        return;
      }
      if (ctx.machine.getPhase() !== 'LOBBY_WARMUP') {
        ctx.clients.sendError(
          socket,
          'INVALID_PHASE',
          'Fighter selection is only available in the lobby.',
        );
        return;
      }
      if (!ctx.machine.setPlayerFighter(playerId, msg.fighterId)) {
        ctx.clients.sendError(socket, 'INVALID_MESSAGE', 'Unable to update fighter selection.');
        return;
      }
      ctx.broadcastSnapshotAndRoomState();
      return;
    }

    case 'INPUT':
      ctx.agentBridge?.touchSession(playerId);
      ctx.machine.ingestInput(playerId, msg);
      return;

    case 'MACRO_BURST': {
      ctx.agentBridge?.touchSession(playerId);
      const res = ctx.machine.agent.enqueueMacroBurst(playerId, msg);
      if (!res.ok) {
        if (res.reason === 'INVALID_MACRO') {
          ctx.clients.sendError(socket, 'INVALID_MESSAGE', 'Invalid MACRO_BURST frame sequence.');
        } else if (res.reason === 'NOT_AN_AGENT' || res.reason === 'CONTROL_MODE_LOCKED') {
          ctx.clients.sendError(
            socket,
            'UNAUTHORIZED',
            'MACRO_BURST requires an agent combatant with manual WS control enabled.',
          );
        }
      }
      return;
    }

    case 'COMMIT_SKETCH':
      routeCommitSketchMessage(ctx, socket, playerId, msg);
      return;

    case 'UPDATE_ROOM_CONFIG':
    case 'PLAY_AGAIN':
    case 'ABORT_MATCH':
      routeRoomLifecycleMessage(ctx, socket, playerId, msg);
      return;

    case 'START_MATCH': {
      if (ctx.machine.getHostPlayerId() !== playerId) {
        ctx.clients.sendError(socket, 'UNAUTHORIZED', 'Only the room host can start the match.');
        return;
      }
      const res = ctx.machine.startMatch();
      if (!res.ok) {
        ctx.clients.sendError(
          socket,
          'INVALID_PHASE',
          res.reason === 'INSUFFICIENT_COMBATANTS'
            ? 'At least 2 combatants (or Auto-Fill Bots) are required to start.'
            : 'Match can only be started from the lobby.',
        );
        return;
      }
      ctx.dispatchSideEffects(ctx.machine.drainPendingSideEffects());
      ctx.broadcastSnapshotAndRoomState();
      return;
    }

    case 'ADVANCE_STORY':
    case 'SKIP_STORY':
    case 'PICK_RELIC':
    case 'NEXT_CHAPTER':
    case 'RETRY_CHAPTER':
    case 'SELECT_MAP_NODE':
    case 'ENTER_MAP_NODE':
    case 'ALLOCATE_STAT_POINT':
    case 'EQUIP_PVE_LOADOUT':
    case 'BUY_SHOP_ITEM':
    case 'SUBMIT_CROSSROADS_BARGAIN':
    case 'SYNC_CAMPAIGN_PROGRESS':
      routePveClientMessage(ctx, socket, playerId, msg);
      return;

    case 'TOWN_TALK_NPC':
    case 'TOWN_ORDER_MEAL':
    case 'TOWN_ACCEPT_BOUNTY':
    case 'TOWN_CLAIM_BOUNTY':
    case 'TOWN_BUY_CURIO':
    case 'LEAVE_TOWN':
      routePveTownClientMessage(ctx, socket, playerId, msg);
      return;

    case 'SKIP_STAGE_CUTSCENE':
    case 'INTERACT_TOWN_PROP':
    case 'TOWN_MOVE_INTENT':
      routePveCutsceneAndTownMessage(ctx, socket, playerId, msg);
      return;

    case 'SUBMIT_WISH': {
      const res = ctx.machine.submitWish(playerId, msg.text, msg.wishEpoch);
      if (!res.ok) {
        const codeMap: Record<NonNullable<typeof res.reason>, ServerErrorCode> = {
          INVALID_PHASE: 'INVALID_PHASE',
          STALE_EPOCH: 'INVALID_PHASE',
          NOT_A_WISHER: 'NOT_A_WISHER',
          WISH_ALREADY_SUBMITTED: 'WISH_ALREADY_SUBMITTED',
          EMPTY_WISH: 'INVALID_MESSAGE',
        };
        const code = res.reason ? codeMap[res.reason] : 'INVALID_MESSAGE';
        ctx.clients.sendError(socket, code, `Wish rejected (${res.reason ?? 'invalid'}).`);
        return;
      }
      ctx.dispatchSideEffects(ctx.machine.drainPendingSideEffects());
      ctx.broadcastRoomState();
      return;
    }

    case 'VOTE_EVICT': {
      if (ctx.machine.getPhase() !== 'WISH_PHASE') {
        ctx.clients.sendError(socket, 'INVALID_PHASE', 'Cannot vote to evict this rule right now.');
        return;
      }
      const client = ctx.clients.getClient(playerId);
      const now = Date.now();
      if (!client || now - client.lastVoteEvictMs < VOTE_EVICT_COOLDOWN_MS) {
        ctx.clients.sendError(socket, 'RATE_LIMITED', 'Please wait briefly before voting again.');
        return;
      }
      if (!ctx.machine.voteEvict(playerId, msg.ruleId)) {
        if (ctx.machine.getActiveRules().some((r) => r.rule.id === msg.ruleId)) {
          client.lastVoteEvictMs = now;
          return;
        }
        ctx.clients.sendError(socket, 'INVALID_PHASE', 'Cannot vote to evict this rule right now.');
        return;
      }
      client.lastVoteEvictMs = now;
      ctx.broadcastRoomState();
      return;
    }

    case 'VIBE_REACT': {
      const client = ctx.clients.getClient(playerId);
      const now = Date.now();
      if (!client || now - client.lastVibeReactMs < VIBE_REACT_COOLDOWN_MS) {
        return;
      }
      client.lastVibeReactMs = now;
      const player = ctx.machine.world.players.find((p) => p.id === playerId);
      ctx.pendingExtraSensoryEvents.push({
        k: 'fx',
        preset: 'emoji',
        x: player?.x ?? 0,
        y: player?.y ?? 0,
        emoji: msg.emoji,
        count: 6,
      });
      return;
    }

    case 'LEAVE_ROOM': {
      ctx.clients.detachSocket(socket);
      ctx.clients.cleanupPlayerRecord(playerId);
      ctx.agentBridge?.removeSession(playerId, 'left');
      if (nonCombatantSeat) {
        ctx.machine.agent.removeSeat(playerId, 'left');
      } else {
        ctx.machine.removePlayer(playerId, 'left');
      }
      ctx.dispatchSideEffects(ctx.machine.drainPendingSideEffects());
      ctx.broadcastRoomState();
      ctx.checkZeroHumanIdleState();
      try {
        socket.close(1000, 'left_room');
      } catch {
        // Ignore close errors
      }
      return;
    }
  }
}
