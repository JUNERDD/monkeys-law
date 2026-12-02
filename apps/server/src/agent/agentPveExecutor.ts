import {
  AgentPveActionResponseSchema,
  type AgentObservation,
  type AgentPveActionPayload,
  type AgentPveActionResponse,
  type PveDmAction,
  type PveHeroAgentAction,
} from '@monkeys-law/shared';
import { AgentGatewayError, type AgentExecutionHost } from './agentActionExecutor.js';
import type { AgentSessionRecord } from './agentSessionStore.js';

function isDmActionPayload(action: AgentPveActionPayload): action is PveDmAction {
  return (
    action.kind === 'spawn_pack' ||
    action.kind === 'trigger_event' ||
    action.kind === 'boss_directive' ||
    action.kind === 'submit_curse_wish'
  );
}

function runHeroPveAction(
  host: AgentExecutionHost,
  playerId: string,
  action: PveHeroAgentAction,
): { readonly ok: boolean; readonly reason?: string } {
  const m = host.machine;
  switch (action.kind) {
    case 'select_map_node': {
      const prevPhase = m.getPhase();
      const res = m.selectMapNode(playerId, action.nodeId);
      if (res.ok && m.getPhase() !== prevPhase) host.pveDirector.abortJobs('select_map_node');
      return res;
    }
    case 'enter_map_node': {
      const res = m.enterMapNode(playerId, action.nodeId);
      if (res.ok) {
        host.pveDirector.abortJobs('enter_map_node');
        host.compileQueue.abortRoomBossJobs(host.roomId, 'enter_map_node');
      }
      return res;
    }
    case 'leave_town': {
      const res = m.leaveTown(playerId);
      if (res.ok) host.pveDirector.abortJobs('leave_town');
      return res;
    }
    case 'town_talk_npc':
      return m.townTalkNpc(playerId, action.npcId);
    case 'town_order_meal':
      return m.townOrderMeal(playerId, action.buffId);
    case 'town_accept_bounty':
      return m.townAcceptBounty(playerId, action.bountyId);
    case 'town_claim_bounty':
      return m.townClaimBounty(playerId, action.bountyId);
    case 'town_buy_curio':
      return m.townBuyCurio(playerId, action.offerId);
    case 'buy_shop_item':
      return m.buyShopItem(playerId, action.itemKind, action.itemId);
    case 'allocate_stat_point':
      return m.allocateStatPoint(playerId, action.stat);
    case 'equip_loadout':
      return m.equipPveLoadout(playerId, {
        ...(action.weaponId !== undefined ? { weaponId: action.weaponId } : {}),
        ...(action.companionId !== undefined ? { companionId: action.companionId } : {}),
      });
    case 'pick_relic':
      return m.pickRelic(playerId, action.relicId);
    case 'submit_crossroads_bargain':
      return m.submitCrossroadsBargain(playerId, {
        ...(action.choiceId !== undefined ? { choiceId: action.choiceId } : {}),
        ...(action.customWishText !== undefined ? { customWishText: action.customWishText } : {}),
      });
    case 'advance_story': {
      const res = m.advanceStory(playerId);
      if (res.ok && m.getPhase() !== 'STORY_BRIEFING') host.pveDirector.abortJobs('advance_story');
      return res;
    }
    case 'skip_story': {
      const res = m.skipStory(playerId);
      if (res.ok) {
        host.pveDirector.abortJobs('skip_story');
        host.compileQueue.abortRoomBossJobs(host.roomId, 'skip_story');
      }
      return res;
    }
    case 'next_chapter': {
      const res = m.nextChapter(playerId, action.missionId);
      if (res.ok) {
        host.pveDirector.abortJobs('next_chapter');
        host.compileQueue.abortRoomBossJobs(host.roomId, 'next_chapter');
      }
      return res;
    }
    case 'retry_chapter': {
      const res = m.retryChapter(playerId);
      if (res.ok) {
        host.pveDirector.abortJobs('retry_chapter');
        host.compileQueue.abortRoomBossJobs(host.roomId, 'retry_chapter');
      }
      return res;
    }
  }
}

export function executeAgentPve(
  host: AgentExecutionHost,
  session: AgentSessionRecord,
  action: AgentPveActionPayload,
  buildObs: () => AgentObservation,
): AgentPveActionResponse {
  if (session.role === 'spectator') {
    throw new AgentGatewayError(
      403,
      'SPECTATOR_ACTION_FORBIDDEN',
      'Spectators cannot execute PvE or Dungeon Master actions.',
    );
  }

  if (isDmActionPayload(action)) {
    if (session.role !== 'pve_dm') {
      throw new AgentGatewayError(
        403,
        'UNAUTHORIZED',
        'Dungeon Master actions require the pve_dm seat.',
      );
    }
    const dmRes = host.pveDirector.dm.executeDmAction(session.playerId, action);
    return AgentPveActionResponseSchema.parse({
      ok: dmRes.ok,
      actionKind: action.kind,
      ...(!dmRes.ok ? { reason: dmRes.reason } : {}),
      observation: buildObs(),
    });
  }

  if (session.role !== 'combatant') {
    throw new AgentGatewayError(
      403,
      'SPECTATOR_ACTION_FORBIDDEN',
      'Hero campaign actions require a hero combatant slot.',
    );
  }

  const heroRes = runHeroPveAction(host, session.playerId, action);
  if (heroRes.ok) {
    host.dispatchSideEffects(host.machine.drainPendingSideEffects());
    host.broadcastSnapshotAndRoomState();
  }

  return AgentPveActionResponseSchema.parse({
    ok: heroRes.ok,
    actionKind: action.kind,
    ...(!heroRes.ok ? { reason: heroRes.reason ?? 'INVALID_PHASE' } : {}),
    observation: buildObs(),
  });
}
