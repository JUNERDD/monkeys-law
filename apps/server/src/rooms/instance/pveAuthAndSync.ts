import type { MatchMachine } from '@monkeys-law/engine';
import { isPveMatchMode, type ClientMessage, type ServerErrorCode } from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import { applyMachineEpochState } from './epochPersistenceBridge.js';
import type { MessageRouterContext } from './messageRouter.js';
import {
  bridgeSyncCampaignProgress,
  type ExtendedCampaignProgressSyncInput,
  type ExtendedPveActionResult,
} from './pveMachineBridge.js';

export type SyncCampaignProgressMessage = Extract<
  ClientMessage,
  { type: 'SYNC_CAMPAIGN_PROGRESS' }
>;

/**
 * Guard for hero-side PvE team/intermission/town messages:
 * 1. Unconditionally blocks non-combatant seats (`pve_dm`, `spectator`) — even if holding
 *    `hostPlayerId` — before any `hostId === playerId` shortcut.
 * 2. In PvE modes, requires caller to be a connected non-bot `'heroes'` combatant in
 *    `world.players`.
 * 3. Only blocks a hero when `hostId` belongs to a *different*, *connected* combatant host
 *    (so pure `spectator` / `pve_dm` hosts or disconnected hosts in grace never block heroes).
 */
export function isBlockedByConnectedHost(machine: MatchMachine, playerId: string): boolean {
  if (machine.agent?.getSeat(playerId) !== undefined) {
    return true;
  }
  const isPve = isPveMatchMode(machine.getConfig().matchMode);
  if (isPve) {
    const caller = machine.world.players.find(
      (p) => p.id === playerId && !p.isBot && p.team === 'heroes' && p.enemyKind === undefined,
    );
    if (!caller || !caller.connected) {
      return true;
    }
  }

  const hostId = machine.getHostPlayerId();
  if (hostId === null || hostId === playerId) {
    return false;
  }
  const hostPlayer = machine.world.players.find(
    (p) =>
      p.id === hostId && !p.isBot && (!isPve || (p.team === 'heroes' && p.enemyKind === undefined)),
  );
  return hostPlayer?.connected === true;
}

export function mapPveReasonToErrorCode(reason: string): ServerErrorCode {
  if (reason === 'UNAUTHORIZED') {
    return 'UNAUTHORIZED';
  }
  if (
    reason === 'INVALID_PHASE' ||
    reason === 'INVALID_MODE' ||
    reason === 'ALREADY_PICKED' ||
    reason === 'ALREADY_RESOLVED'
  ) {
    return 'INVALID_PHASE';
  }
  return 'INVALID_MESSAGE';
}

export function handlePveActionResult(
  ctx: MessageRouterContext,
  socket: WebSocket,
  actionLabel: string,
  result: ExtendedPveActionResult,
): void {
  if (!result.ok) {
    const reason = result.reason ?? 'INVALID_PHASE';
    ctx.clients.sendError(
      socket,
      mapPveReasonToErrorCode(reason),
      `PvE action ${actionLabel} rejected (${reason}).`,
    );
    return;
  }

  ctx.dispatchSideEffects(ctx.machine.drainPendingSideEffects());
  ctx.broadcastSnapshotAndRoomState();
}

export function handleSyncCampaignProgressMessage(
  ctx: MessageRouterContext,
  socket: WebSocket,
  playerId: string,
  msg: SyncCampaignProgressMessage,
): void {
  if (ctx.machine.agent?.getSeat(playerId) !== undefined) {
    ctx.clients.sendError(
      socket,
      'UNAUTHORIZED',
      'Non-combatant seats cannot sync campaign progress.',
    );
    return;
  }

  const isHost = ctx.machine.getHostPlayerId() === playerId;
  const isPerPlayerV2HeroSync =
    (msg.schemaVersion === 2 || msg.schemaVersion === 3 || msg.schemaVersion === 4) &&
    msg.heroProgress !== undefined;
  if (!isHost && !isPerPlayerV2HeroSync) {
    ctx.clients.sendError(socket, 'UNAUTHORIZED', 'Only the room host can sync campaign progress.');
    return;
  }

  const syncPayload: ExtendedCampaignProgressSyncInput = isHost
    ? {
        completedChapters: msg.completedChapters,
        completedSideQuests: msg.completedSideQuests,
        discoveredSecrets: msg.discoveredSecrets,
        ...(msg.schemaVersion !== undefined ? { schemaVersion: msg.schemaVersion } : {}),
        ...(msg.partyGold !== undefined ? { partyGold: msg.partyGold } : {}),
        ...(msg.unlockedNodeIds !== undefined ? { unlockedNodeIds: msg.unlockedNodeIds } : {}),
        ...(msg.completedNodeIds !== undefined ? { completedNodeIds: msg.completedNodeIds } : {}),
        ...(msg.heroProgress !== undefined ? { heroProgress: msg.heroProgress } : {}),
        ...(msg.forgedGear !== undefined ? { forgedGear: msg.forgedGear } : {}),
        ...(msg.talkedNpcIds !== undefined ? { talkedNpcIds: msg.talkedNpcIds } : {}),
        ...(msg.activeTownBuff !== undefined ? { activeTownBuff: msg.activeTownBuff } : {}),
        ...(msg.activeBounties !== undefined ? { activeBounties: msg.activeBounties } : {}),
        ...(msg.completedBountyIds !== undefined
          ? { completedBountyIds: msg.completedBountyIds }
          : {}),
        ...(msg.purchasedCurioIds !== undefined
          ? { purchasedCurioIds: msg.purchasedCurioIds }
          : {}),
        ...(msg.epochState !== undefined ? { epochState: msg.epochState } : {}),
      }
    : {
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        schemaVersion: msg.schemaVersion ?? 2,
        ...(msg.heroProgress !== undefined ? { heroProgress: msg.heroProgress } : {}),
      };

  if (isHost && msg.profileId) {
    ctx.bindEpochProfileId?.(msg.profileId);
    if (ctx.machine.getConfig().matchMode === 'sketch_brawl') {
      if (msg.epochState !== undefined) {
        applyMachineEpochState(ctx.machine, msg.epochState);
      }
      ctx.persistEpochState?.();
      ctx.broadcastSnapshotAndRoomState();
      return;
    }
  }

  const res = bridgeSyncCampaignProgress(ctx.machine, playerId, syncPayload);
  if (res.ok && isHost) {
    // Persist the monotonically merged machine epochState (never overwrite with raw msg.epochState!)
    ctx.persistEpochState?.();
  }
  handlePveActionResult(ctx, socket, 'SYNC_CAMPAIGN_PROGRESS', res);
}
