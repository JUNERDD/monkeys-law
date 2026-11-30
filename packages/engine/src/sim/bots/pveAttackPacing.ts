import { getDifficultyPreset } from '@monkeys-law/shared';
import { isActionBusy } from '../physics/playerActions.js';
import type { PlayerInput, PlayerState, WorldState } from '../world.js';
import { makeBotInput, type BotContext } from './helpers.js';

type AttackButtons = Pick<
  PlayerInput,
  'attack' | 'special' | 'downSkill' | 'ultimate' | 'throwItem'
>;

export function pressedAttack(input: AttackButtons): boolean {
  return Boolean(
    input.attack || input.special || input.downSkill || input.ultimate || input.throwItem,
  );
}

export function commitEnemyAttack(world: WorldState, bot: PlayerState, target: PlayerState): void {
  const preset = getDifficultyPreset(world.difficulty);
  target.nextEnemyAttackTick = world.matchTick + preset.pve.enemyGroupAttackGapTicks;
  bot.botNextAttackTick =
    world.matchTick + Math.ceil(preset.bot.attackIntervalTicks * bot.pveCooldownMult);
}

/** Waiting enemies still close distance, leaving space around the hero for the current attacker. */
export function waitForEnemyAttack(
  world: WorldState,
  bot: PlayerState,
  target: PlayerState,
  ctx: BotContext,
): PlayerInput | null {
  if (
    world.matchTick >= target.nextEnemyAttackTick &&
    world.matchTick >= bot.botNextAttackTick &&
    (!isActionBusy(bot.actionState) || bot.canHitCancel) &&
    bot.invulnTicks === 0 &&
    bot.hitstunTicks === 0 &&
    bot.dizzyTicks === 0
  ) {
    return null;
  }
  const dx = target.x - bot.x;
  const dz = ctx.isBeltPlane ? target.z - bot.z : 0;
  const approachRange = ctx.aiStyle === 'zoning' || bot.enemyKind === 'pixel_drone' ? 260 : 105;
  return makeBotInput(bot, {
    moveX: Math.abs(dx) > approachRange ? Math.sign(dx) * 0.85 : 0,
    moveY: Math.abs(dz) > 24 ? Math.sign(dz) * 0.85 : 0,
    aimX: Math.sign(dx) || bot.facing,
  });
}
