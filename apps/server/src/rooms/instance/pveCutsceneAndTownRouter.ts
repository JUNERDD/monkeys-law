import type { MatchMachine } from '@monkeys-law/engine';
import type {
  AllTownNpcId,
  ClientMessage,
  InteractTownPropMessage,
  SkipStageCutsceneMessage,
  TownMoveIntentMessage,
} from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import type { MessageRouterContext } from './messageRouter.js';
import type { ExtendedPveActionResult } from './pveMachineBridge.js';

// ---------------------------------------------------------------------------
// Sibling Router for Live Stage Cutscenes & Walkable 2.5D Sanctuary Towns
// Routes SKIP_STAGE_CUTSCENE, INTERACT_TOWN_PROP, TOWN_MOVE_INTENT ->
// machine.handlePveStageAction(clientId, msg) and widens TOWN_TALK_NPC -> AllTownNpcId.
// ---------------------------------------------------------------------------

export type PveCutsceneOrTownStageMessage =
  | SkipStageCutsceneMessage
  | InteractTownPropMessage
  | TownMoveIntentMessage;

export function bridgeHandlePveStageAction(
  machine: MatchMachine,
  clientId: string,
  msg: PveCutsceneOrTownStageMessage,
): boolean {
  if (typeof machine.handlePveStageAction === 'function') {
    return machine.handlePveStageAction(clientId, msg);
  }
  return false;
}

/**
 * Invokes `machine.talkTownNpc(clientId, npcId)` (widened to `AllTownNpcId`),
 * falling back cleanly to `machine.townTalkNpc` if needed.
 */
export function bridgeTalkTownNpc(
  machine: MatchMachine,
  playerId: string,
  npcId: AllTownNpcId,
): ExtendedPveActionResult {
  if (typeof machine.talkTownNpc === 'function') {
    const ok = machine.talkTownNpc(playerId, npcId);
    return ok ? { ok: true } : { ok: false, reason: 'INVALID_PHASE' };
  }
  const legacyTalk = (
    machine as unknown as {
      townTalkNpc?: (pid: string, id: AllTownNpcId) => ExtendedPveActionResult;
    }
  ).townTalkNpc;
  if (typeof legacyTalk === 'function') {
    return legacyTalk.call(machine, playerId, npcId);
  }
  return { ok: false, reason: 'INVALID_PHASE' };
}

export function routePveCutsceneAndTownMessage(
  ctx: MessageRouterContext,
  socket: WebSocket,
  playerId: string,
  msg: Extract<
    ClientMessage,
    { type: 'SKIP_STAGE_CUTSCENE' | 'INTERACT_TOWN_PROP' | 'TOWN_MOVE_INTENT' }
  >,
): void {
  const handled = bridgeHandlePveStageAction(ctx.machine, playerId, msg);
  if (!handled) {
    // High-frequency move intents and benign/no-op town prop clicks during PVE_TOWN
    // should never flash scary INVALID_PHASE error banners to players.
    if (
      msg.type === 'TOWN_MOVE_INTENT' ||
      (msg.type === 'INTERACT_TOWN_PROP' && ctx.machine.getPhase() === 'PVE_TOWN')
    ) {
      return;
    }
    ctx.clients.sendError(
      socket,
      'INVALID_PHASE',
      `PvE stage action ${msg.type} is not available right now.`,
    );
    return;
  }

  const pendingEffects = ctx.machine.drainPendingSideEffects();
  if (pendingEffects.length > 0) {
    ctx.dispatchSideEffects(pendingEffects);
  }

  if (msg.type !== 'TOWN_MOVE_INTENT') {
    ctx.broadcastSnapshotAndRoomState();
  }
}
