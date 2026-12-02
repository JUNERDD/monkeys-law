import { ULTIMATE_CHARGE_MAX, clamp } from '@monkeys-law/shared';
import type { PlayerState } from '../world.js';
import type { BotContext } from './helpers.js';
import type { BotActionDraft } from './targeting.js';

/** 10. Offensive Combat Mixups (Ultimates, Combos, Skill 3, All 13 Weapons & Weapon Throw) */
export function applyOffensiveMixups(
  bot: PlayerState,
  ctx: BotContext,
  nearest: PlayerState,
  nearestDist: number,
  draft: BotActionDraft,
  rng: () => number,
): void {
  const aggr = ctx.tuning.aggressionScale * ctx.enrageMult;
  const dxOpp = nearest.x - bot.x;
  const dyOpp = nearest.y - bot.y;
  const absDx = Math.abs(dxOpp);
  const faceSign = dxOpp >= 0 ? 1 : -1;
  const zGap = ctx.isBeltPlane ? Math.abs(nearest.z - bot.z) : 0;
  if (ctx.isBeltPlane && zGap > 42) {
    return;
  }

  // 10a. Unleash Ultimate when full meter and opponent in range / beam line-of-sight
  const skipAutoUltimate = bot.agent?.directive.reserveUltimate === true;
  const beamInSight =
    ctx.def.ultimateKind === 'sovereign_beam' && Math.abs(dyOpp) < 75 && absDx < 820;
  if (
    !skipAutoUltimate &&
    bot.ultimateCharge >= ULTIMATE_CHARGE_MAX - 1e-6 &&
    !bot.prevUltimate &&
    (nearestDist < 420 || beamInSight)
  ) {
    draft.moveX = faceSign;
    draft.ultimate = true;
  }

  // 10b. Deterministic Hit-Cancel Combo Chains (gated by difficulty.bot.comboFollowupChance)
  if (!draft.ultimate && bot.canHitCancel) {
    if (rng() >= ctx.tuning.comboFollowupChance) return;
    if (bot.actionState === 'jab_1' && !bot.prevAttack) {
      draft.moveX = rng() < 0.5 ? 0 : faceSign;
      draft.moveY = 0;
      draft.attack = true;
    } else if (
      (bot.actionState === 'jab_2' || bot.actionState === 'forward_tilt') &&
      !bot.prevAttack
    ) {
      draft.moveX = faceSign * 0.2;
      draft.moveY = -1;
      draft.attack = true;
    } else if (bot.actionState === 'up_tilt' && !bot.prevJump) {
      draft.moveX = faceSign;
      draft.jump = true;
    } else if (bot.actionState === 'neutral_air' && !bot.prevAttack) {
      draft.moveX = faceSign;
      draft.moveY = dyOpp < -16 ? -1 : 0;
      draft.attack = true;
    }
  }

  // 10c. Tactical Skill 3 (`downSkill`) when off cooldown
  if (
    !draft.ultimate &&
    !draft.attack &&
    !draft.jump &&
    ctx.def.downSpecialKind !== 'thorn_counter' &&
    ctx.def.downSpecialKind !== 'unblinking_stance' &&
    bot.downSpecialCooldown <= 0 &&
    !bot.prevDownSkill &&
    nearestDist < (ctx.isBoss ? 250 : 200) &&
    rng() < clamp(0.2 * aggr, 0.05, 0.85)
  ) {
    draft.moveX = faceSign;
    draft.downSkill = true;
  }

  // 10d. Weapon Throw when down to final use at mid-range (180..360px)
  if (
    !draft.ultimate &&
    !draft.downSkill &&
    !draft.attack &&
    bot.heldItem &&
    bot.heldItemUses === 1 &&
    !bot.prevThrowItem &&
    nearestDist >= 180 &&
    nearestDist <= 360 &&
    Math.abs(dyOpp) < 90 &&
    rng() < clamp(0.28 * ctx.tuning.aggressionScale, 0.08, 0.85)
  ) {
    draft.moveX = faceSign;
    draft.throwItem = true;
  }

  // 10e. Held weapon usage (all 10 equippable weapons)
  if (
    !draft.ultimate &&
    !draft.downSkill &&
    !draft.throwItem &&
    bot.heldItem &&
    bot.heldItemUses > 0 &&
    !bot.prevAttack
  ) {
    if (
      (bot.heldItem === 'hammer' || bot.heldItem === 'katana' || bot.heldItem === 'greatsword') &&
      nearestDist < 115
    ) {
      draft.moveX = faceSign;
      draft.attack = true;
    } else if (
      (bot.heldItem === 'bomb' ||
        bot.heldItem === 'slime_blaster' ||
        bot.heldItem === 'frost_staff' ||
        bot.heldItem === 'boomerang') &&
      absDx < 380 &&
      Math.abs(dyOpp) < 85
    ) {
      draft.moveX = faceSign;
      draft.attack = true;
    } else if (bot.heldItem === 'railgun' && absDx < 740 && Math.abs(dyOpp) < 65) {
      draft.moveX = faceSign;
      draft.attack = true;
    } else if (bot.heldItem === 'lightning_rod' && absDx >= 100 && absDx <= 260) {
      draft.moveX = faceSign;
      draft.attack = true;
    } else if (bot.heldItem === 'spring_mine' && bot.grounded && nearestDist < 145) {
      draft.attack = true;
    }
  }

  // Airborne Down-Air Meteor Spike when above opponent (boosted by edgeguardChance off-stage)
  const spikeReachX = ctx.directive?.stance === 'edgeguard' && draft.targetOffStage ? 82 : 64;
  if (
    !draft.ultimate &&
    !draft.downSkill &&
    !draft.throwItem &&
    !draft.attack &&
    !bot.grounded &&
    absDx < spikeReachX &&
    dyOpp > 22 &&
    dyOpp < 125 &&
    !bot.prevAttack &&
    (!draft.targetOffStage || rng() < ctx.tuning.edgeguardChance)
  ) {
    draft.moveY = 1;
    draft.attack = true;
  }

  // Up-Smash / Up-Air when opponent is directly overhead
  if (
    !draft.ultimate &&
    !draft.downSkill &&
    !draft.throwItem &&
    !draft.attack &&
    absDx < 62 &&
    dyOpp < -26 &&
    dyOpp > -105 &&
    !bot.prevAttack &&
    rng() < clamp((nearest.armorBroken ? 0.8 : 0.55) * aggr, 0.2, 0.96)
  ) {
    draft.moveY = -1;
    draft.attack = true;
  }

  // Close-range melee / smash / special mixup (scales reach slightly for large bosses)
  const meleeReach = 88 * clamp(bot.mods.scale, 0.9, 1.65);
  if (
    !draft.ultimate &&
    !draft.downSkill &&
    !draft.throwItem &&
    !draft.attack &&
    !draft.special &&
    nearestDist < meleeReach
  ) {
    const roll = rng();
    const specialProb = clamp(0.24 * aggr, 0.08, 0.72);
    const keepZSteer = ctx.isBeltPlane && zGap > 16;
    const smashChance = nearest.armorBroken
      ? Math.max(ctx.tuning.smashFinishChance, 0.75)
      : ctx.tuning.smashFinishChance;
    if (bot.grounded && nearest.armorBroken && !bot.prevAttack && roll < smashChance) {
      draft.moveX = faceSign;
      if (!keepZSteer) draft.moveY = 0;
      draft.attack = true;
    } else if (roll < specialProb && bot.abilityCooldown <= 0 && !bot.prevSpecial) {
      draft.moveX = faceSign;
      if (!keepZSteer) draft.moveY = 0;
      draft.special = true;
    } else if (!bot.prevAttack) {
      if (
        bot.grounded &&
        (nearest.damagePct >= 65 || ctx.aiStyle === 'boss_guardian') &&
        roll < smashChance
      ) {
        draft.moveX = faceSign;
        if (!keepZSteer) draft.moveY = 0;
        draft.attack = true;
      } else if (rng() < clamp(0.85 * aggr, 0.45, 0.99)) {
        // A light directional input turns a grounded jab towards a crossing rival.
        draft.moveX = faceSign * (bot.grounded ? 0.3 : 0.5);
        if (!keepZSteer) draft.moveY = 0;
        draft.attack = true;
      }
    }
  }

  // Mid-range signature projectiles for Volt Bean, Zestlock & Zoning/Boss archetypes
  const baseRangedProb =
    ctx.aiStyle === 'zoning' || ctx.aiStyle === 'boss_glitch' || ctx.aiStyle === 'boss_archon'
      ? clamp(0.24 * aggr, 0.08, 0.75)
      : clamp(0.14 * aggr, 0.04, 0.6);
  const rangedProb = clamp(baseRangedProb * (ctx.directive?.rangedSpecialMult ?? 1), 0.04, 0.92);
  if (
    !draft.ultimate &&
    !draft.downSkill &&
    !draft.throwItem &&
    !draft.attack &&
    !draft.special &&
    bot.abilityCooldown <= 0 &&
    !bot.prevSpecial &&
    (ctx.def.specialKind === 'jitter_bolt' || ctx.def.specialKind === 'acid_lob') &&
    absDx >= 85 &&
    absDx <= 380 &&
    Math.abs(dyOpp) < 60 &&
    rng() < rangedProb
  ) {
    draft.moveX = faceSign;
    draft.moveY = 0;
    draft.special = true;
  }
}
