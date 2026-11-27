import type { ClientMessage } from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import type { MessageRouterContext } from './messageRouter.js';
import { handlePveActionResult, isBlockedByConnectedHost } from './pveMessageHandlers.js';

export type PveTownClientMessage = Extract<
  ClientMessage,
  {
    type:
      | 'TOWN_TALK_NPC'
      | 'TOWN_ORDER_MEAL'
      | 'TOWN_ACCEPT_BOUNTY'
      | 'TOWN_CLAIM_BOUNTY'
      | 'TOWN_BUY_CURIO'
      | 'LEAVE_TOWN';
  }
>;

export function routePveTownClientMessage(
  ctx: MessageRouterContext,
  socket: WebSocket,
  playerId: string,
  msg: PveTownClientMessage,
): void {
  switch (msg.type) {
    case 'TOWN_TALK_NPC':
      handlePveActionResult(
        ctx,
        socket,
        'TOWN_TALK_NPC',
        ctx.machine.townTalkNpc(playerId, msg.npcId),
      );
      return;

    case 'TOWN_ORDER_MEAL':
      handlePveActionResult(
        ctx,
        socket,
        'TOWN_ORDER_MEAL',
        ctx.machine.townOrderMeal(playerId, msg.buffId),
      );
      return;

    case 'TOWN_ACCEPT_BOUNTY':
      handlePveActionResult(
        ctx,
        socket,
        'TOWN_ACCEPT_BOUNTY',
        ctx.machine.townAcceptBounty(playerId, msg.bountyId),
      );
      return;

    case 'TOWN_CLAIM_BOUNTY':
      handlePveActionResult(
        ctx,
        socket,
        'TOWN_CLAIM_BOUNTY',
        ctx.machine.townClaimBounty(playerId, msg.bountyId),
      );
      return;

    case 'TOWN_BUY_CURIO':
      handlePveActionResult(
        ctx,
        socket,
        'TOWN_BUY_CURIO',
        ctx.machine.townBuyCurio(playerId, msg.offerId),
      );
      return;

    case 'LEAVE_TOWN': {
      if (isBlockedByConnectedHost(ctx.machine, playerId)) {
        ctx.clients.sendError(
          socket,
          'UNAUTHORIZED',
          'Only the room host can leave Sanctuary Town for the World Map.',
        );
        return;
      }
      const res = ctx.machine.leaveTown(playerId);
      if (res.ok) {
        ctx.pveDirector.abortJobs('leave_town');
      }
      handlePveActionResult(ctx, socket, 'LEAVE_TOWN', res);
      return;
    }
  }
}
