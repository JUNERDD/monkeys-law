import type {
  AllTownNpcId,
  ClientMessage,
  PveBountyId,
  PveCurioOfferId,
  PveTownBuffId,
  ServerErrorCode,
} from '@monkeys-law/shared';
import type { CampaignProgressSyncInput, PveActionResult } from '../state/types.js';
import type { SoloRouterHost } from './soloMessageRouter.js';

export type SoloPveClientMessage = Extract<
  ClientMessage,
  {
    type:
      | 'ADVANCE_STORY'
      | 'SKIP_STORY'
      | 'SKIP_STAGE_CUTSCENE'
      | 'PICK_RELIC'
      | 'NEXT_CHAPTER'
      | 'RETRY_CHAPTER'
      | 'SELECT_MAP_NODE'
      | 'ENTER_MAP_NODE'
      | 'ALLOCATE_STAT_POINT'
      | 'EQUIP_PVE_LOADOUT'
      | 'BUY_SHOP_ITEM'
      | 'SUBMIT_CROSSROADS_BARGAIN'
      | 'SYNC_CAMPAIGN_PROGRESS'
      | 'TOWN_TALK_NPC'
      | 'INTERACT_TOWN_PROP'
      | 'TOWN_MOVE_INTENT'
      | 'TOWN_ORDER_MEAL'
      | 'TOWN_ACCEPT_BOUNTY'
      | 'TOWN_CLAIM_BOUNTY'
      | 'TOWN_BUY_CURIO'
      | 'LEAVE_TOWN';
  }
>;

interface OptionalTownMachineMethods {
  townTalkNpc?: (playerId: string, npcId: AllTownNpcId) => PveActionResult;
  townOrderMeal?: (playerId: string, buffId: PveTownBuffId) => PveActionResult;
  townAcceptBounty?: (playerId: string, bountyId: PveBountyId) => PveActionResult;
  townClaimBounty?: (playerId: string, bountyId: PveBountyId) => PveActionResult;
  townBuyCurio?: (playerId: string, offerId: PveCurioOfferId) => PveActionResult;
  leaveTown?: (playerId: string) => PveActionResult;
}

function mapPveReasonToErrorCode(reason: string): ServerErrorCode {
  if (reason === 'UNAUTHORIZED') return 'UNAUTHORIZED';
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

function finishPveAction(host: SoloRouterHost, label: string, result: PveActionResult): void {
  if (!result.ok) {
    const reason = result.reason ?? 'INVALID_PHASE';
    host.emit({
      type: 'ERROR',
      code: mapPveReasonToErrorCode(reason),
      message: `PvE action ${label} rejected (${reason}).`,
    });
    return;
  }
  host.sideEffects.dispatch(host.machine.drainPendingSideEffects());
  host.emitSnapshotAndRoomState();
}

/**
 * Routes PvE campaign, world-map, armory, crossroads, and forward-compatible
 * Sanctuary Town messages for `SoloSessionHost`.
 */
export function routeSoloPveClientMessage(
  host: SoloRouterHost,
  playerId: string,
  msg: SoloPveClientMessage,
): void {
  const ext = host.machine as unknown as OptionalTownMachineMethods;
  switch (msg.type) {
    case 'ADVANCE_STORY':
      finishPveAction(host, msg.type, host.machine.advanceStory(playerId));
      return;
    case 'SKIP_STORY':
      finishPveAction(host, msg.type, host.machine.skipStory(playerId));
      return;
    case 'SKIP_STAGE_CUTSCENE':
    case 'INTERACT_TOWN_PROP':
    case 'TOWN_MOVE_INTENT': {
      const ok = host.machine.handlePveStageAction(playerId, msg);
      if (ok && msg.type !== 'TOWN_MOVE_INTENT') {
        host.sideEffects.dispatch(host.machine.drainPendingSideEffects());
        host.emitSnapshotAndRoomState();
      }
      return;
    }
    case 'PICK_RELIC':
      finishPveAction(host, msg.type, host.machine.pickRelic(playerId, msg.relicId));
      return;
    case 'NEXT_CHAPTER':
      finishPveAction(host, msg.type, host.machine.nextChapter(playerId, msg.missionId));
      return;
    case 'RETRY_CHAPTER':
      finishPveAction(host, msg.type, host.machine.retryChapter(playerId));
      return;
    case 'SELECT_MAP_NODE':
      finishPveAction(host, msg.type, host.machine.selectMapNode(playerId, msg.nodeId));
      return;
    case 'ENTER_MAP_NODE':
      finishPveAction(host, msg.type, host.machine.enterMapNode(playerId, msg.nodeId));
      return;
    case 'ALLOCATE_STAT_POINT':
      finishPveAction(host, msg.type, host.machine.allocateStatPoint(playerId, msg.stat));
      return;
    case 'EQUIP_PVE_LOADOUT':
      finishPveAction(
        host,
        msg.type,
        host.machine.equipPveLoadout(playerId, {
          ...(msg.weaponId !== undefined ? { weaponId: msg.weaponId } : {}),
          ...(msg.companionId !== undefined ? { companionId: msg.companionId } : {}),
        }),
      );
      return;
    case 'BUY_SHOP_ITEM':
      finishPveAction(host, msg.type, host.machine.buyShopItem(playerId, msg.itemKind, msg.itemId));
      return;
    case 'SUBMIT_CROSSROADS_BARGAIN':
      finishPveAction(
        host,
        msg.type,
        host.machine.submitCrossroadsBargain(playerId, {
          ...(msg.choiceId !== undefined ? { choiceId: msg.choiceId } : {}),
          ...(msg.customWishText !== undefined ? { customWishText: msg.customWishText } : {}),
        }),
      );
      return;
    case 'SYNC_CAMPAIGN_PROGRESS': {
      const { type: _type, ...syncFields } = msg;
      finishPveAction(
        host,
        msg.type,
        host.machine.syncCampaignProgress(playerId, syncFields as CampaignProgressSyncInput),
      );
      return;
    }
    case 'TOWN_TALK_NPC':
      if (typeof ext.townTalkNpc === 'function') {
        finishPveAction(host, msg.type, ext.townTalkNpc(playerId, msg.npcId));
      }
      return;
    case 'TOWN_ORDER_MEAL':
      if (typeof ext.townOrderMeal === 'function') {
        finishPveAction(host, msg.type, ext.townOrderMeal(playerId, msg.buffId));
      }
      return;
    case 'TOWN_ACCEPT_BOUNTY':
      if (typeof ext.townAcceptBounty === 'function') {
        finishPveAction(host, msg.type, ext.townAcceptBounty(playerId, msg.bountyId));
      }
      return;
    case 'TOWN_CLAIM_BOUNTY':
      if (typeof ext.townClaimBounty === 'function') {
        finishPveAction(host, msg.type, ext.townClaimBounty(playerId, msg.bountyId));
      }
      return;
    case 'TOWN_BUY_CURIO':
      if (typeof ext.townBuyCurio === 'function') {
        finishPveAction(host, msg.type, ext.townBuyCurio(playerId, msg.offerId));
      }
      return;
    case 'LEAVE_TOWN':
      if (typeof ext.leaveTown === 'function') {
        finishPveAction(host, msg.type, ext.leaveTown(playerId));
      }
      return;
  }
}
