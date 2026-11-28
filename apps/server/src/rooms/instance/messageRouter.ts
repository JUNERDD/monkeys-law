import type { MatchMachine, MatchSideEffect } from '@monkeys-law/engine';
import {
  isFighterId,
  normalizeCampaignMissionId,
  normalizeDifficultyLevel,
  normalizeMapId,
  type ClientMessage,
  type LlmStatusSummary,
  type SensoryEvent,
  type ServerErrorCode,
  type ServerMessage,
  type ServerSnapshot,
} from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import type { CompileQueue } from '../../api/compileQueue.js';
import type { RoomClientRegistry } from './clientRegistry.js';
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
  readonly pendingExtraSensoryEvents: SensoryEvent[];
  readonly getLastSnapshot?: () => ServerSnapshot | null;
  readonly getLlmStatusSummary: () => LlmStatusSummary;
  readonly dispatchSideEffects: (effects: readonly MatchSideEffect[]) => void;
  readonly broadcast: (message: ServerMessage) => void;
  readonly broadcastRoomState: () => void;
  readonly broadcastSnapshotAndRoomState: () => void;
  readonly checkZeroHumanIdleState: () => void;
  readonly clearMatchRamCounters?: (matchId: string) => void;
}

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
      ctx.machine.ingestInput(playerId, msg);
      return;
    case 'COMMIT_SKETCH':
      routeCommitSketchMessage(ctx, socket, playerId, msg);
      return;

    case 'UPDATE_ROOM_CONFIG': {
      if (ctx.machine.getHostPlayerId() !== playerId) {
        ctx.clients.sendError(
          socket,
          'UNAUTHORIZED',
          'Only the room host can update room settings.',
        );
        return;
      }
      if (ctx.machine.getPhase() !== 'LOBBY_WARMUP') {
        ctx.clients.sendError(
          socket,
          'INVALID_PHASE',
          'Room settings can only be changed in the lobby.',
        );
        return;
      }
      const client = ctx.clients.getClient(playerId);
      if (!client || !ctx.clients.consumeConfigUpdateToken(client)) {
        ctx.clients.sendError(
          socket,
          'RATE_LIMITED',
          'Updating room settings too quickly; slow down.',
        );
        return;
      }
      const normalizedPatch = {
        ...msg.patch,
        ...(msg.patch.mapId !== undefined ? { mapId: normalizeMapId(msg.patch.mapId) } : {}),
        ...(msg.patch.difficulty !== undefined
          ? { difficulty: normalizeDifficultyLevel(msg.patch.difficulty) }
          : {}),
        ...(msg.patch.campaignMissionId !== undefined
          ? { campaignMissionId: normalizeCampaignMissionId(msg.patch.campaignMissionId) }
          : {}),
      };
      const prevConfig = ctx.machine.getConfig();
      const nextConfig = ctx.machine.updateConfig(normalizedPatch);
      if (
        normalizedPatch.mapId !== undefined ||
        normalizedPatch.stocks !== undefined ||
        normalizedPatch.matchMode !== undefined ||
        normalizedPatch.campaignMissionId !== undefined ||
        nextConfig.mapId !== prevConfig.mapId ||
        nextConfig.stocks !== prevConfig.stocks ||
        nextConfig.matchMode !== prevConfig.matchMode ||
        nextConfig.campaignMissionId !== prevConfig.campaignMissionId
      ) {
        ctx.broadcastSnapshotAndRoomState();
      } else {
        ctx.broadcastRoomState();
      }
      return;
    }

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

    case 'PLAY_AGAIN': {
      if (ctx.machine.getHostPlayerId() !== playerId) {
        ctx.clients.sendError(socket, 'UNAUTHORIZED', 'Only the room host can restart the match.');
        return;
      }
      const phase = ctx.machine.getPhase();
      if (
        phase !== 'MATCH_AWARDS' &&
        phase !== 'LOBBY_WARMUP' &&
        phase !== 'CAMPAIGN_VICTORY' &&
        phase !== 'CAMPAIGN_DEFEAT'
      ) {
        ctx.clients.sendError(
          socket,
          'INVALID_PHASE',
          'Play Again is only available after the match.',
        );
        return;
      }
      const prevMatchId = ctx.machine.getMatchId();
      ctx.wishCoordinator.archiveCurrentMatchRules();
      ctx.compileQueue.abortRoomJobs(ctx.roomId, 'play_again');
      ctx.pveDirector.abortJobs('play_again');
      ctx.wishCoordinator.resetMatchState();
      ctx.pveDirector.resetMatchState();
      ctx.machine.playAgain(msg.mode ?? 'replay');
      ctx.clearMatchRamCounters?.(prevMatchId);
      ctx.dispatchSideEffects(ctx.machine.drainPendingSideEffects());
      ctx.broadcastSnapshotAndRoomState();
      ctx.broadcast({ type: 'LLM_STATUS', llmStatus: ctx.getLlmStatusSummary() });
      return;
    }

    case 'ABORT_MATCH': {
      if (ctx.machine.getHostPlayerId() !== playerId) {
        ctx.clients.sendError(socket, 'UNAUTHORIZED', 'Only the room host can end the match.');
        return;
      }
      if (ctx.machine.getPhase() === 'LOBBY_WARMUP') {
        ctx.clients.sendError(
          socket,
          'INVALID_PHASE',
          'Cannot abort a match while already in the lobby.',
        );
        return;
      }
      const prevMatchId = ctx.machine.getMatchId();
      ctx.wishCoordinator.archiveCurrentMatchRules();
      ctx.compileQueue.abortRoomJobs(ctx.roomId, 'match_aborted');
      ctx.pveDirector.abortJobs('match_aborted');
      ctx.wishCoordinator.resetMatchState();
      ctx.pveDirector.resetMatchState();
      const res = ctx.machine.abortMatch(playerId);
      if (!res.ok) {
        ctx.clients.sendError(
          socket,
          res.reason,
          res.reason === 'UNAUTHORIZED'
            ? 'Only the room host can end the match.'
            : 'Cannot abort a match while already in the lobby.',
        );
        return;
      }
      ctx.clearMatchRamCounters?.(prevMatchId);
      ctx.dispatchSideEffects(ctx.machine.drainPendingSideEffects());
      ctx.broadcastSnapshotAndRoomState();
      ctx.broadcast({ type: 'LLM_STATUS', llmStatus: ctx.getLlmStatusSummary() });
      return;
    }

    case 'LEAVE_ROOM': {
      ctx.clients.detachSocket(socket);
      ctx.clients.cleanupPlayerRecord(playerId);
      ctx.machine.removePlayer(playerId, 'left');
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
