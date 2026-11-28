import {
  isFighterId,
  normalizeCampaignMissionId,
  normalizeDifficultyLevel,
  normalizeMapId,
  type ClientMessage,
  type SensoryEvent,
  type ServerErrorCode,
  type ServerMessage,
} from '@monkeys-law/shared';
import type { MatchMachine } from '../state/matchMachine.js';
import { routeSoloPveClientMessage } from './soloPveMessageRouter.js';
import type { SoloSideEffectCoordinator } from './soloSideEffects.js';

export interface SoloRouterHost {
  readonly machine: MatchMachine;
  readonly sideEffects: SoloSideEffectCoordinator;
  readonly pendingExtraSensoryEvents: SensoryEvent[];
  readonly getPlayerId: () => string | null;
  readonly nowMs: () => number;
  readonly emit: (msg: ServerMessage) => void;
  readonly emitRoomState: () => void;
  readonly emitSnapshotAndRoomState: () => void;
  readonly emitLlmStatus: () => void;
  readonly handleJoinRoom: (msg: Extract<ClientMessage, { type: 'JOIN_ROOM' }>) => void;
  readonly handleLeaveRoom: (playerId: string) => void;
  readonly handleClientVisibility: (hidden: boolean) => void;
}

function sendError(host: SoloRouterHost, code: ServerErrorCode, message: string): void {
  host.emit({ type: 'ERROR', code, message });
}

/**
 * Routes a `ClientMessage` into `SoloSessionHost`'s embedded `MatchMachine`,
 * maintaining full parity with the server WebSocket protocol.
 */
export function routeSoloClientMessage(host: SoloRouterHost, msg: ClientMessage): void {
  if (msg.type === 'PING') {
    host.emit({
      type: 'PONG',
      clientTimeMs: msg.clientTimeMs,
      serverTimeMs: host.nowMs(),
    });
    return;
  }

  if (msg.type === 'JOIN_ROOM') {
    host.handleJoinRoom(msg);
    return;
  }

  if (msg.type === 'CLIENT_VISIBILITY') {
    host.handleClientVisibility(msg.hidden);
    return;
  }

  const playerId = host.getPlayerId();
  if (!playerId) {
    sendError(host, 'UNAUTHORIZED', 'Join the solo session before sending actions.');
    return;
  }

  switch (msg.type) {
    case 'INPUT':
      host.machine.ingestInput(playerId, msg);
      return;

    case 'COMMIT_SKETCH': {
      const payload = {
        ...(msg.strokes !== undefined ? { strokes: msg.strokes } : {}),
        ...(msg.gamepadPreset !== undefined ? { gamepadPreset: msg.gamepadPreset } : {}),
        ...(msg.color !== undefined ? { color: msg.color } : {}),
      };
      const res = host.machine.commitSketch(playerId, payload);
      if (res.ok) {
        host.sideEffects.dispatch(host.machine.drainPendingSideEffects());
      }
      return;
    }

    case 'SELECT_FIGHTER': {
      if (!isFighterId(msg.fighterId)) {
        sendError(host, 'INVALID_MESSAGE', 'Unknown fighter archetype.');
        return;
      }
      if (host.machine.getPhase() !== 'LOBBY_WARMUP') {
        sendError(host, 'INVALID_PHASE', 'Fighter selection is only available in the lobby.');
        return;
      }
      if (!host.machine.setPlayerFighter(playerId, msg.fighterId)) {
        sendError(host, 'INVALID_MESSAGE', 'Unable to update fighter selection.');
        return;
      }
      host.emitSnapshotAndRoomState();
      return;
    }

    case 'UPDATE_ROOM_CONFIG': {
      if (host.machine.getPhase() !== 'LOBBY_WARMUP') {
        sendError(host, 'INVALID_PHASE', 'Room settings can only be changed in the lobby.');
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
      const prevConfig = host.machine.getConfig();
      const nextConfig = host.machine.updateConfig(normalizedPatch);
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
        host.emitSnapshotAndRoomState();
      } else {
        host.emitRoomState();
      }
      return;
    }

    case 'START_MATCH': {
      const res = host.machine.startMatch();
      if (!res.ok) {
        sendError(
          host,
          'INVALID_PHASE',
          res.reason === 'INSUFFICIENT_COMBATANTS'
            ? 'At least 2 combatants (or Auto-Fill Bots) are required to start.'
            : 'Match can only be started from the lobby.',
        );
        return;
      }
      host.sideEffects.dispatch(host.machine.drainPendingSideEffects());
      host.emitSnapshotAndRoomState();
      return;
    }

    case 'SUBMIT_WISH': {
      const res = host.machine.submitWish(playerId, msg.text, msg.wishEpoch);
      if (!res.ok) {
        const codeMap: Record<NonNullable<typeof res.reason>, ServerErrorCode> = {
          INVALID_PHASE: 'INVALID_PHASE',
          STALE_EPOCH: 'INVALID_PHASE',
          NOT_A_WISHER: 'NOT_A_WISHER',
          WISH_ALREADY_SUBMITTED: 'WISH_ALREADY_SUBMITTED',
          EMPTY_WISH: 'INVALID_MESSAGE',
        };
        sendError(
          host,
          res.reason ? codeMap[res.reason] : 'INVALID_MESSAGE',
          `Wish rejected (${res.reason ?? 'invalid'}).`,
        );
        return;
      }
      const outcome = host.sideEffects.dispatch(host.machine.drainPendingSideEffects());
      if (outcome.snapshotDirty) {
        host.emitSnapshotAndRoomState();
      } else {
        host.emitRoomState();
      }
      return;
    }

    case 'VOTE_EVICT': {
      if (host.machine.getPhase() !== 'WISH_PHASE') {
        sendError(host, 'INVALID_PHASE', 'Cannot vote to evict this rule right now.');
        return;
      }
      if (!host.machine.voteEvict(playerId, msg.ruleId)) {
        if (!host.machine.getActiveRules().some((r) => r.rule.id === msg.ruleId)) {
          sendError(host, 'INVALID_PHASE', 'Cannot vote to evict this rule right now.');
        }
        return;
      }
      host.emitRoomState();
      return;
    }

    case 'VIBE_REACT': {
      const player = host.machine.world.players.find((p) => p.id === playerId);
      host.pendingExtraSensoryEvents.push({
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
      const phase = host.machine.getPhase();
      if (
        phase !== 'MATCH_AWARDS' &&
        phase !== 'LOBBY_WARMUP' &&
        phase !== 'CAMPAIGN_VICTORY' &&
        phase !== 'CAMPAIGN_DEFEAT'
      ) {
        sendError(host, 'INVALID_PHASE', 'Play Again is only available after the match.');
        return;
      }
      host.sideEffects.resetMatchState();
      host.machine.playAgain(msg.mode ?? 'replay');
      host.sideEffects.dispatch(host.machine.drainPendingSideEffects());
      host.emitSnapshotAndRoomState();
      host.emitLlmStatus();
      return;
    }

    case 'ABORT_MATCH': {
      if (host.machine.getPhase() === 'LOBBY_WARMUP') {
        sendError(host, 'INVALID_PHASE', 'Cannot abort a match while already in the lobby.');
        return;
      }
      host.sideEffects.resetMatchState();
      const res = host.machine.abortMatch(playerId);
      if (!res.ok) {
        sendError(host, res.reason, `Cannot abort match (${res.reason}).`);
        return;
      }
      host.sideEffects.dispatch(host.machine.drainPendingSideEffects());
      host.emitSnapshotAndRoomState();
      host.emitLlmStatus();
      return;
    }

    case 'LEAVE_ROOM':
      host.handleLeaveRoom(playerId);
      return;

    case 'ADVANCE_STORY':
    case 'SKIP_STORY':
    case 'SKIP_STAGE_CUTSCENE':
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
    case 'TOWN_TALK_NPC':
    case 'INTERACT_TOWN_PROP':
    case 'TOWN_MOVE_INTENT':
    case 'TOWN_ORDER_MEAL':
    case 'TOWN_ACCEPT_BOUNTY':
    case 'TOWN_CLAIM_BOUNTY':
    case 'TOWN_BUY_CURIO':
    case 'LEAVE_TOWN':
      routeSoloPveClientMessage(host, playerId, msg);
      return;

    default:
      return;
  }
}
