import { DT, EMERGENCY_RECOVERY_IDLE_TICKS, clamp } from '@monkeys-law/shared';
import { ingestPlayerInputForPlayer } from '../physics/inputIngestion.js';
import { isActionBusy } from '../physics/playerActions.js';
import type { PlayerInput, PlayerState, WorldState } from '../world.js';
import { steerAroundBeltCover } from './beltCover.js';
import { tryExecuteAgentManeuver } from './directiveModulator.js';
import {
  createBotContext,
  findBeltSquadGuide,
  findNearestHostile,
  findRecoveryPlatform,
  getBotTuning,
  makeBotInput,
} from './helpers.js';
import { applyOffensiveMixups } from './offense.js';
import { commitEnemyAttack, pressedAttack, waitForEnemyAttack } from './pveAttackPacing.js';
import { computePveEnemySpecialistInput } from './pveEnemyBrain.js';
import {
  tryCollapseZoneEscape,
  tryLedgeRecovery,
  tryOffStageRecovery,
  trySmashChargeHold,
  trySurvivalDi,
} from './survival.js';
import { tryBarrelReaction, tryCourierFlee, tryDefensiveGuard, tryMimicFlee } from './tactics.js';
import { computeNavigationDraft, scanBotTargets } from './targeting.js';

/**
 * Computes a deterministic platform-fighter AI input for a single bot,
 * parameterized by all 4 selectable difficulty presets (`casual` | `normal` | `hard` | `nightmare`),
 * strict hostility filtering (zero friendly-fire), and PvE enemy/boss/mimic/courier AI styles.
 */
export function computeBotInput(
  world: WorldState,
  bot: PlayerState,
  rng: () => number,
): PlayerInput {
  return steerAroundBeltCover(world, bot, decideBotInput(world, bot, rng));
}

function decideBotInput(world: WorldState, bot: PlayerState, rng: () => number): PlayerInput {
  const ctx = createBotContext(world, bot);

  const survivalDi = trySurvivalDi(bot, ctx);
  if (survivalDi) return survivalDi;

  const ledgeRecovery = tryLedgeRecovery(bot, rng);
  if (ledgeRecovery) return ledgeRecovery;

  const smashHold = trySmashChargeHold(bot, rng);
  if (smashHold) return smashHold;

  const recoveryPlat = findRecoveryPlatform(world, bot.x, bot.y);
  const recoveryTopY = recoveryPlat ? recoveryPlat.y - recoveryPlat.h * 0.5 : 230;
  const offStageRecovery = tryOffStageRecovery(world, bot, ctx, recoveryPlat, recoveryTopY, rng);
  if (offStageRecovery) return offStageRecovery;

  const collapseEscape = tryCollapseZoneEscape(world, bot, ctx, recoveryPlat, rng);
  if (collapseEscape) return collapseEscape;

  const guide = findBeltSquadGuide(world, bot);
  const { nearest, nearestDist } = findNearestHostile(
    world,
    bot,
    guide,
    ctx.directive?.focusTargetSlot ?? null,
  );

  const maneuverInput = tryExecuteAgentManeuver(
    world,
    bot,
    ctx,
    nearest,
    nearestDist,
    recoveryPlat,
  );
  if (maneuverInput) return maneuverInput;

  if (bot.bossAim || (world.pve && bot.role === 'boss' && bot.bossActionCooldownSec <= DT)) {
    return makeBotInput(bot, { aimX: bot.facing });
  }

  const courierFlee = tryCourierFlee(world, bot, ctx, rng);
  if (courierFlee) return courierFlee;

  const enemyTarget = world.pve && bot.team === 'enemies' ? nearest : null;
  const waiting = enemyTarget ? waitForEnemyAttack(world, bot, enemyTarget, ctx) : null;
  let decision =
    (enemyTarget &&
      computePveEnemySpecialistInput(world, bot, ctx, enemyTarget, nearestDist, rng, !waiting)) ??
    tryMimicFlee(world, bot, ctx, nearest, nearestDist, rng) ??
    tryBarrelReaction(world, bot) ??
    tryDefensiveGuard(world, bot, ctx, nearest, nearestDist, rng);

  if (waiting) return decision && !pressedAttack(decision) ? decision : waiting;

  if (!decision) {
    const targets = scanBotTargets(world, bot, ctx, nearestDist, guide);
    const draft = computeNavigationDraft(
      world,
      bot,
      ctx,
      nearest,
      nearestDist,
      targets,
      recoveryPlat,
      recoveryTopY,
      rng,
    );

    const objInterruptDist = ctx.directive?.stance === 'objective_focus' ? 95 : 90;
    if (
      nearest &&
      (bot.canHitCancel ||
        (!isActionBusy(bot.actionState) && world.matchTick >= bot.botNextAttackTick)) &&
      !targets.downedAlly &&
      !targets.targetItem &&
      (!targets.targetProp || nearestDist < objInterruptDist)
    ) {
      applyOffensiveMixups(bot, ctx, nearest, nearestDist, draft, rng);
      if (pressedAttack(draft)) {
        bot.botNextAttackTick = world.matchTick + ctx.tuning.attackIntervalTicks;
      }
    }

    decision = makeBotInput(bot, {
      moveX: draft.moveX,
      moveY: draft.moveY,
      jump: draft.jump,
      attack: draft.attack,
      special: draft.special,
      shield: false,
      downSkill: draft.downSkill,
      ultimate: draft.ultimate,
      throwItem: draft.throwItem,
      aimX:
        targets.targetProp && draft.attack
          ? Math.sign(targets.targetProp.x - bot.x) || bot.facing
          : nearest
            ? nearest.x >= bot.x
              ? 1
              : -1
            : bot.facing,
      aimY: draft.moveY,
    });
  }

  if (enemyTarget && pressedAttack(decision)) commitEnemyAttack(world, bot, enemyTarget);
  return decision;
}

const HELD_BOT_INPUT = {
  seq: 0,
  moveX: 0,
  moveY: 0,
  jump: false,
  attack: false,
  special: false,
  shield: false,
  downSkill: false,
  ultimate: false,
  throwItem: false,
  aimX: 1,
  aimY: 0,
};

/**
 * Steps AI controllers for all active alive bots and autopilot-enabled agents,
 * honoring manual `/ws` 45-tick override windows, hybrid off-stage emergency recovery,
 * and `difficulty.bot.decisionIntervalTicks` deterministically.
 */
export function stepBots(world: WorldState): void {
  if (world.phase !== 'LOBBY_WARMUP' && world.phase !== 'ROUND_ACTIVE') {
    return;
  }
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p || !(p.isBot || p.agent?.autopilot) || p.lifecycle !== 'ALIVE') {
      continue;
    }

    if (p.agent && world.matchTick <= p.agent.manualOverrideUntilTick) {
      if (p.agent.lastActiveInputTick < world.matchTick) {
        p.agent.idleInputTicks += 1;
      }
      if (
        p.agent.controlMode === 'hybrid' &&
        p.agent.macroBurstQueue.length === 0 &&
        p.agent.idleInputTicks >= EMERGENCY_RECOVERY_IDLE_TICKS
      ) {
        const ctx = createBotContext(world, p);
        const recoveryPlat = findRecoveryPlatform(world, p.x, p.y);
        const recoveryTopY = recoveryPlat ? recoveryPlat.y - recoveryPlat.h * 0.5 : 230;
        const emergency =
          tryLedgeRecovery(p, world.botRng) ??
          tryOffStageRecovery(world, p, ctx, recoveryPlat, recoveryTopY, world.botRng);
        if (emergency) {
          ingestPlayerInputForPlayer(world, p, emergency, { internalSynthetic: true });
        }
      }
      continue;
    }

    if (p.agent) {
      p.agent.idleInputTicks = 0;
    }

    const baseInterval = getBotTuning(world, p).decisionIntervalTicks;
    const interval = p.bossEnraged ? Math.max(1, baseInterval - 1) : baseInterval;
    const prev = p.botLastInput;
    const hasPendingManeuver = p.agent?.pendingManeuver != null;

    if (!prev || hasPendingManeuver || world.matchTick - p.botDecisionTick >= interval) {
      const botInput = computeBotInput(world, p, world.botRng);
      p.botLastInput = botInput;
      p.botDecisionTick = world.matchTick;
      ingestPlayerInputForPlayer(world, p, botInput, { internalSynthetic: true });
    } else {
      HELD_BOT_INPUT.seq = p.lastAckSeq + 1;
      HELD_BOT_INPUT.moveX = clamp(prev.moveX, -1, 1);
      HELD_BOT_INPUT.moveY = clamp(prev.moveY, -1, 1);
      HELD_BOT_INPUT.attack = p.actionState === 'smash_charge' && prev.attack;
      HELD_BOT_INPUT.shield = prev.shield;
      HELD_BOT_INPUT.aimX = prev.aimX ?? p.facing;
      HELD_BOT_INPUT.aimY = prev.aimY ?? 0;
      ingestPlayerInputForPlayer(world, p, HELD_BOT_INPUT, { internalSynthetic: true });
    }
  }
}
