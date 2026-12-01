import { ULTIMATE_CHARGE_MAX } from '@monkeys-law/shared';
import { findScrollObjectiveProp } from '../pve/scrollZoneProps.js';
import {
  isPveSquadHero,
  stageDistance,
  type EntityState,
  type PlayerState,
  type PropState,
  type WorldState,
} from '../world.js';
import { findPlatformBelow, weaponRarityScore, type BotContext } from './helpers.js';

export interface BotTargets {
  readonly guide: PlayerState | null;
  readonly targetItem: EntityState | null;
  readonly targetProp: PropState | null;
  readonly downedAlly: PlayerState | null;
}

/** 7, 8, 8b: Scan nearby items, smashable/corrupted props, and downed PvE co-op allies */
export function scanBotTargets(
  world: WorldState,
  bot: PlayerState,
  ctx: BotContext,
  nearestDist: number,
  guide: PlayerState | null,
): BotTargets {
  const hints = ctx.directive;
  const itemMinEnemyDist = hints?.itemMinEnemyDistPx ?? 150;
  const objMinEnemyDist = hints?.objectiveMinEnemyDistPx ?? 160;
  const isItemControl = hints?.stance === 'item_control';

  let targetItem: EntityState | null = null;
  const gathering = !guide || stageDistance(world, bot, guide) < 300;
  if (bot.team !== 'enemies' && gathering && nearestDist > itemMinEnemyDist) {
    let bestItemScore = Number.NEGATIVE_INFINITY;
    const heldRarity = bot.heldItem ? weaponRarityScore(bot.heldItem) : 0;
    for (let ei = 0; ei < world.entities.length; ei++) {
      const ent = world.entities[ei];
      if (!ent) {
        continue;
      }
      if (ent.lootKind !== undefined || (ent.mountKind !== undefined && !bot.mountKind)) {
        if (!isPveSquadHero(bot)) continue;
        const d = stageDistance(world, ent, bot);
        if (d < ctx.tuning.itemGreedRange) {
          const score = (ent.mountKind ? 520 : 280) - d;
          if (score > bestItemScore) {
            bestItemScore = score;
            targetItem = ent;
          }
        }
        continue;
      }
      if (!ent.pickupKind) {
        continue;
      }
      const itemRarity = weaponRarityScore(ent.pickupKind);
      const wantsItem =
        ent.pickupKind === 'star_orb' ||
        (ent.pickupKind === 'ult_core' && bot.ultimateCharge < ULTIMATE_CHARGE_MAX) ||
        (ent.pickupKind === 'peach_heal' && bot.damagePct >= 25) ||
        bot.heldItem === null ||
        itemRarity > heldRarity;
      if (!wantsItem) {
        continue;
      }
      if (!findPlatformBelow(world, ent.x, ent.y, 180, ent.z)) {
        continue;
      }
      const d = stageDistance(world, ent, bot);
      const maxVsEnemy =
        isItemControl && (itemRarity >= 2 || bot.heldItem === null)
          ? nearestDist * 1.4
          : nearestDist;
      if (d >= ctx.tuning.itemGreedRange || d >= maxVsEnemy) {
        continue;
      }
      const rarityWeight = isItemControl ? 260 : 180;
      const score = itemRarity * rarityWeight - d;
      if (score > bestItemScore) {
        bestItemScore = score;
        targetItem = ent;
      }
    }
  }

  let targetProp: PropState | null = null;
  if (world.pve && bot.team === 'heroes' && world.pve.waveKind === 'crystal_purge') {
    let bestCorruptDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < world.arena.props.length; i++) {
      const prop = world.arena.props[i];
      if (!prop || !prop.corrupted) continue;
      const d = stageDistance(world, prop, bot);
      if (d < bestCorruptDist) {
        bestCorruptDist = d;
        targetProp = prop;
      }
    }
  }
  if (ctx.isBeltPlane && bot.team === 'heroes' && nearestDist > objMinEnemyDist) {
    const objective = findScrollObjectiveProp(world);
    if (objective && (!guide || stageDistance(world, objective, guide) <= 500)) {
      targetProp = objective;
      targetItem = null;
    }
  }
  const propMinEnemyDist = isItemControl ? itemMinEnemyDist : objMinEnemyDist;
  if (
    !targetProp &&
    !targetItem &&
    gathering &&
    bot.team !== 'enemies' &&
    nearestDist > propMinEnemyDist
  ) {
    let bestPropDist = isItemControl ? 280 : 200;
    for (let i = 0; i < world.arena.props.length; i++) {
      const prop = world.arena.props[i];
      if (!prop) {
        continue;
      }
      const focusedCombat =
        !isItemControl && (hints?.stance === 'rushdown' || hints?.focusTargetSlot !== null);
      const wantsProp =
        prop.kind === 'castle_gate' ||
        (!focusedCombat &&
          ((prop.kind === 'crate' && bot.heldItem === null) ||
            (prop.kind === 'crystal' && bot.damagePct >= 20) ||
            prop.kind === 'treasure_chest' ||
            (hints?.prioritizeBarrels === true &&
              prop.kind === 'barrel' &&
              prop.state !== 'ignited')));
      if (!wantsProp) {
        continue;
      }
      const d = stageDistance(world, prop, bot);
      if (d < bestPropDist && Math.abs(prop.y - bot.y) < 95) {
        bestPropDist = d;
        targetProp = prop;
      }
    }
  }

  let downedAlly: PlayerState | null = null;
  if (world.pve && bot.team === 'heroes') {
    let bestDownDist = Number.POSITIVE_INFINITY;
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
        if (d < bestDownDist) {
          bestDownDist = d;
          downedAlly = p;
        }
      }
    }
  }

  return { targetItem, targetProp, downedAlly, guide };
}
