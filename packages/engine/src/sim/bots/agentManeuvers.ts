import { REVIVE_RING_RADIUS, ULTIMATE_CHARGE_MAX } from '@monkeys-law/shared';
import { isActionBusy } from '../physics/playerActions.js';
import {
  isPveSquadHero,
  stageDistance,
  type PlatformState,
  type PlayerInput,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { resolveFocusSlotTarget } from './directiveModulator.js';
import {
  findPlatformBelow,
  findRecoveryPlatform,
  makeBotInput,
  type BotContext,
} from './helpers.js';

/**
 * Executes a queued one-shot `PendingAgentManeuver` after survival floor checks.
 * Consumes on trigger, completion, irrelevance, or TTL expiration (`expiresAtTick`).
 */
export function tryExecuteAgentManeuver(
  world: WorldState,
  bot: PlayerState,
  ctx: BotContext,
  nearest: PlayerState | null,
  nearestDist: number,
  recoveryPlat: PlatformState | null,
): PlayerInput | null {
  const agent = bot.agent;
  const pending = agent?.pendingManeuver;
  if (!agent || !pending) {
    return null;
  }
  if (world.matchTick > pending.expiresAtTick) {
    agent.pendingManeuver = null;
    return null;
  }

  const slotTarget = pending.targetSlot
    ? resolveFocusSlotTarget(world, bot, pending.targetSlot)
    : null;
  const target = slotTarget ?? nearest;
  const targetDist = target ? stageDistance(world, target, bot) : nearestDist;
  const faceSign = target ? (target.x >= bot.x ? 1 : -1) : bot.facing;
  const canAct = !isActionBusy(bot.actionState) && bot.hitstunTicks <= 0 && bot.dizzyTicks <= 0;

  switch (pending.maneuver) {
    case 'trigger_ultimate': {
      if (canAct && bot.ultimateCharge >= ULTIMATE_CHARGE_MAX - 1e-6 && !bot.prevUltimate) {
        agent.pendingManeuver = null;
        return makeBotInput(bot, { moveX: faceSign, ultimate: true, aimX: faceSign });
      }
      return null;
    }

    case 'throw_held_item': {
      if (bot.heldItem === null) {
        agent.pendingManeuver = null;
        return null;
      }
      if (canAct && !bot.prevThrowItem) {
        agent.pendingManeuver = null;
        return makeBotInput(bot, { moveX: faceSign, throwItem: true, aimX: faceSign });
      }
      return null;
    }

    case 'heavy_smash_punish': {
      if (canAct && bot.grounded && !bot.prevAttack && target !== null && targetDist <= 155) {
        agent.pendingManeuver = null;
        return makeBotInput(bot, { moveX: faceSign, attack: true, aimX: faceSign });
      }
      return null;
    }

    case 'disengage_to_center': {
      const stageCenterX = (ctx.pb.left + ctx.pb.right) * 0.5;
      const centerPlat = ctx.isBeltPlane
        ? null
        : (findRecoveryPlatform(world, stageCenterX, bot.y) ?? recoveryPlat);
      const centerX =
        centerPlat && Math.abs(centerPlat.x - stageCenterX) < 160 ? centerPlat.x : stageCenterX;
      const dx = centerX - bot.x;
      if (Math.abs(dx) <= 110 || world.matchTick - pending.issuedAtTick >= 15) {
        agent.pendingManeuver = null;
        return null;
      }
      const dir = dx >= 0 ? 1 : -1;
      const aheadGround = findPlatformBelow(
        world,
        bot.x + dir * 52,
        bot.y + bot.radius,
        130,
        bot.z,
      );
      const belowDeck = centerPlat !== null && bot.y > centerPlat.y - centerPlat.h * 0.5 + 24;
      const jump =
        (!aheadGround || belowDeck) && !bot.prevJump && (bot.grounded || bot.jumpsLeft > 0);
      const rawMoveX = bot.mods.invertControls ? -dir : dir;
      return makeBotInput(bot, { moveX: rawMoveX, jump, aimX: dir });
    }

    case 'revive_ally_now': {
      if (!world.pve || bot.team !== 'heroes') {
        agent.pendingManeuver = null;
        return null;
      }
      let downed: PlayerState | null = null;
      let bestDist = Number.POSITIVE_INFINITY;
      for (let i = 0; i < world.players.length; i++) {
        const p = world.players[i];
        if (
          p &&
          p.id !== bot.id &&
          isPveSquadHero(p) &&
          p.lifecycle === 'ELIMINATED' &&
          p.stocks === 0
        ) {
          const d = stageDistance(world, p, bot);
          if (d < bestDist) {
            bestDist = d;
            downed = p;
          }
        }
      }
      if (!downed) {
        agent.pendingManeuver = null;
        return null;
      }
      const dx = downed.x - bot.x;
      const dy = downed.y - bot.y;
      const moveX =
        bestDist <= REVIVE_RING_RADIUS * 0.75 && Math.abs(dx) <= 18 ? 0 : dx >= 0 ? 1 : -1;
      const moveY =
        ctx.isBeltPlane && Math.abs(downed.z - bot.z) > 14 ? (downed.z > bot.z ? 1 : -1) : 0;
      const aheadGround =
        moveX !== 0
          ? findPlatformBelow(world, bot.x + moveX * 52, bot.y + bot.radius, 130, bot.z)
          : true;
      const jump =
        (dy < -58 || !aheadGround) && !bot.prevJump && (bot.grounded || bot.jumpsLeft > 0);
      const rawMoveX = bot.mods.invertControls ? -moveX : moveX;
      return makeBotInput(bot, { moveX: rawMoveX, moveY, jump, aimX: moveX || bot.facing });
    }
  }
}
