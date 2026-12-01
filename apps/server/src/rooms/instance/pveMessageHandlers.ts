import type { ClientMessage } from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import type { MessageRouterContext } from './messageRouter.js';
import {
  handlePveActionResult,
  handleSyncCampaignProgressMessage,
  isBlockedByConnectedHost,
  mapPveReasonToErrorCode,
} from './pveAuthAndSync.js';
import {
  bridgeAllocateStatPoint,
  bridgeBuyShopItem,
  bridgeEnterMapNode,
  bridgeEquipPveLoadout,
  bridgeSelectMapNode,
  bridgeSubmitCrossroadsBargain,
} from './pveMachineBridge.js';

export { handlePveActionResult, isBlockedByConnectedHost, mapPveReasonToErrorCode };

type PveClientMessage = Extract<
  ClientMessage,
  {
    type:
      | 'ADVANCE_STORY'
      | 'SKIP_STORY'
      | 'PICK_RELIC'
      | 'NEXT_CHAPTER'
      | 'RETRY_CHAPTER'
      | 'SELECT_MAP_NODE'
      | 'ENTER_MAP_NODE'
      | 'ALLOCATE_STAT_POINT'
      | 'EQUIP_PVE_LOADOUT'
      | 'BUY_SHOP_ITEM'
      | 'SUBMIT_CROSSROADS_BARGAIN'
      | 'SYNC_CAMPAIGN_PROGRESS';
  }
>;

export function routePveClientMessage(
  ctx: MessageRouterContext,
  socket: WebSocket,
  playerId: string,
  msg: PveClientMessage,
): void {
  switch (msg.type) {
    case 'ADVANCE_STORY': {
      if (isBlockedByConnectedHost(ctx.machine, playerId)) {
        ctx.clients.sendError(
          socket,
          'UNAUTHORIZED',
          'Only the room host can advance story dialogue.',
        );
        return;
      }
      const res = ctx.machine.advanceStory(playerId);
      if (res.ok && ctx.machine.getPhase() !== 'STORY_BRIEFING') {
        ctx.pveDirector.abortJobs('advance_story');
      }
      handlePveActionResult(ctx, socket, 'ADVANCE_STORY', res);
      return;
    }

    case 'SKIP_STORY': {
      if (isBlockedByConnectedHost(ctx.machine, playerId)) {
        ctx.clients.sendError(
          socket,
          'UNAUTHORIZED',
          'Only the room host can skip story dialogue.',
        );
        return;
      }
      const res = ctx.machine.skipStory(playerId);
      if (res.ok) {
        ctx.pveDirector.abortJobs('skip_story');
        ctx.compileQueue.abortRoomBossJobs(ctx.roomId, 'skip_story');
      }
      handlePveActionResult(ctx, socket, 'SKIP_STORY', res);
      return;
    }

    case 'PICK_RELIC': {
      if (isBlockedByConnectedHost(ctx.machine, playerId)) {
        ctx.clients.sendError(
          socket,
          'UNAUTHORIZED',
          'Only the room host can choose a squad relic.',
        );
        return;
      }
      handlePveActionResult(
        ctx,
        socket,
        'PICK_RELIC',
        ctx.machine.pickRelic(playerId, msg.relicId),
      );
      return;
    }

    case 'NEXT_CHAPTER': {
      if (isBlockedByConnectedHost(ctx.machine, playerId)) {
        ctx.clients.sendError(
          socket,
          'UNAUTHORIZED',
          'Only the room host can launch the next chapter or side quest.',
        );
        return;
      }
      const res = ctx.machine.nextChapter(playerId, msg.missionId);
      if (res.ok) {
        ctx.pveDirector.abortJobs('next_chapter');
        ctx.compileQueue.abortRoomBossJobs(ctx.roomId, 'next_chapter');
      }
      handlePveActionResult(ctx, socket, 'NEXT_CHAPTER', res);
      return;
    }

    case 'RETRY_CHAPTER': {
      if (isBlockedByConnectedHost(ctx.machine, playerId)) {
        ctx.clients.sendError(socket, 'UNAUTHORIZED', 'Only the room host can retry the chapter.');
        return;
      }
      const res = ctx.machine.retryChapter(playerId);
      if (res.ok) {
        ctx.pveDirector.abortJobs('retry_chapter');
        ctx.compileQueue.abortRoomBossJobs(ctx.roomId, 'retry_chapter');
      }
      handlePveActionResult(ctx, socket, 'RETRY_CHAPTER', res);
      return;
    }

    case 'SELECT_MAP_NODE': {
      if (isBlockedByConnectedHost(ctx.machine, playerId)) {
        ctx.clients.sendError(
          socket,
          'UNAUTHORIZED',
          'Only the room host can navigate the Kingdom Overworld Map.',
        );
        return;
      }
      const prevPhase = ctx.machine.getPhase();
      const res = bridgeSelectMapNode(ctx.machine, playerId, msg.nodeId);
      if (res.ok && ctx.machine.getPhase() !== prevPhase) {
        ctx.pveDirector.abortJobs('select_map_node');
      }
      handlePveActionResult(ctx, socket, 'SELECT_MAP_NODE', res);
      return;
    }

    case 'ENTER_MAP_NODE': {
      if (isBlockedByConnectedHost(ctx.machine, playerId)) {
        ctx.clients.sendError(
          socket,
          'UNAUTHORIZED',
          'Only the room host can enter a Kingdom Overworld Map node.',
        );
        return;
      }
      const res = bridgeEnterMapNode(ctx.machine, playerId, msg.nodeId);
      if (res.ok) {
        ctx.pveDirector.abortJobs('enter_map_node');
        ctx.compileQueue.abortRoomBossJobs(ctx.roomId, 'enter_map_node');
      }
      handlePveActionResult(ctx, socket, 'ENTER_MAP_NODE', res);
      return;
    }

    case 'SUBMIT_CROSSROADS_BARGAIN': {
      if (isBlockedByConnectedHost(ctx.machine, playerId)) {
        ctx.clients.sendError(
          socket,
          'UNAUTHORIZED',
          'Only the room host can seal a Cursed Crossroads bargain.',
        );
        return;
      }
      const res = bridgeSubmitCrossroadsBargain(ctx.machine, playerId, {
        ...(msg.choiceId !== undefined ? { choiceId: msg.choiceId } : {}),
        ...(msg.customWishText !== undefined ? { customWishText: msg.customWishText } : {}),
      });
      handlePveActionResult(ctx, socket, 'SUBMIT_CROSSROADS_BARGAIN', res);
      return;
    }

    case 'ALLOCATE_STAT_POINT': {
      handlePveActionResult(
        ctx,
        socket,
        'ALLOCATE_STAT_POINT',
        bridgeAllocateStatPoint(ctx.machine, playerId, msg.stat),
      );
      return;
    }

    case 'EQUIP_PVE_LOADOUT': {
      handlePveActionResult(
        ctx,
        socket,
        'EQUIP_PVE_LOADOUT',
        bridgeEquipPveLoadout(ctx.machine, playerId, {
          ...(msg.weaponId !== undefined ? { weaponId: msg.weaponId } : {}),
          ...(msg.companionId !== undefined ? { companionId: msg.companionId } : {}),
        }),
      );
      return;
    }

    case 'BUY_SHOP_ITEM': {
      handlePveActionResult(
        ctx,
        socket,
        'BUY_SHOP_ITEM',
        bridgeBuyShopItem(ctx.machine, playerId, msg.itemKind, msg.itemId),
      );
      return;
    }

    case 'SYNC_CAMPAIGN_PROGRESS': {
      handleSyncCampaignProgressMessage(ctx, socket, playerId, msg);
      return;
    }
  }
}
