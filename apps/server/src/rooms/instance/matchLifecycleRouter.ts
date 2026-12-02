import {
  normalizeCampaignMissionId,
  normalizeDifficultyLevel,
  normalizeMapId,
  type ClientMessage,
} from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import type { MessageRouterContext } from './messageRouter.js';

// ---------------------------------------------------------------------------
// Sibling Router for Lobby Config Patching & Match Restart / Abort Transitions
// ---------------------------------------------------------------------------

function resetCoordinatorsForMatchTransition(ctx: MessageRouterContext, reason: string): string {
  const prevMatchId = ctx.machine.getMatchId();
  ctx.wishCoordinator.archiveCurrentMatchRules();
  ctx.compileQueue.abortRoomJobs(ctx.roomId, reason);
  ctx.pveDirector.abortJobs(reason);
  ctx.wishCoordinator.resetMatchState();
  ctx.pveDirector.resetMatchState();
  return prevMatchId;
}

export function routeRoomLifecycleMessage(
  ctx: MessageRouterContext,
  socket: WebSocket,
  playerId: string,
  msg: Extract<ClientMessage, { type: 'UPDATE_ROOM_CONFIG' | 'PLAY_AGAIN' | 'ABORT_MATCH' }>,
): void {
  switch (msg.type) {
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
      const pendingEffects = ctx.machine.drainPendingSideEffects();
      if (pendingEffects.length > 0) {
        ctx.dispatchSideEffects(pendingEffects);
      }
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
      const prevMatchId = resetCoordinatorsForMatchTransition(ctx, 'play_again');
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
      const prevMatchId = resetCoordinatorsForMatchTransition(ctx, 'match_aborted');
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
  }
}
