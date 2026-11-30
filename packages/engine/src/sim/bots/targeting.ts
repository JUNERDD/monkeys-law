import { ULTIMATE_CHARGE_MAX, clamp } from '@monkeys-law/shared';
import { isWithinZLane } from '../pve/beltScroll.js';
import { findScrollObjectiveProp } from '../pve/scrollZoneProps.js';
import {
  findPlatform,
  isPveSquadHero,
  stageDistance,
  type EntityState,
  type PlatformState,
  type PlayerState,
  type PropState,
  type WorldState,
} from '../world.js';
import {
  findNearestSpring,
  findPlatformBelow,
  weaponRarityScore,
  type BotContext,
} from './helpers.js';

export interface BotTargets {
  readonly guide: PlayerState | null;
  readonly targetItem: EntityState | null;
  readonly targetProp: PropState | null;
  readonly downedAlly: PlayerState | null;
}

export interface BotActionDraft {
  moveX: number;
  moveY: number;
  jump: boolean;
  attack: boolean;
  special: boolean;
  downSkill: boolean;
  ultimate: boolean;
  throwItem: boolean;
  readonly targetOffStage: boolean;
}

/** 7, 8, 8b: Scan nearby items, smashable/corrupted props, and downed PvE co-op allies */
export function scanBotTargets(
  world: WorldState,
  bot: PlayerState,
  ctx: BotContext,
  nearestDist: number,
  guide: PlayerState | null,
): BotTargets {
  let targetItem: EntityState | null = null;
  const gathering = !guide || stageDistance(world, bot, guide) < 300;
  if (bot.team !== 'enemies' && gathering && nearestDist > 150) {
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
      if (d >= ctx.tuning.itemGreedRange || d >= nearestDist) {
        continue;
      }
      const score = itemRarity * 180 - d;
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
  if (ctx.isBeltPlane && bot.team === 'heroes' && nearestDist > 160) {
    const objective = findScrollObjectiveProp(world);
    if (objective && (!guide || stageDistance(world, objective, guide) <= 500)) {
      targetProp = objective;
      targetItem = null;
    }
  }
  if (!targetProp && !targetItem && gathering && bot.team !== 'enemies' && nearestDist > 160) {
    let bestPropDist = 200;
    for (let i = 0; i < world.arena.props.length; i++) {
      const prop = world.arena.props[i];
      if (!prop) {
        continue;
      }
      const wantsProp =
        (prop.kind === 'crate' && bot.heldItem === null) ||
        (prop.kind === 'crystal' && bot.damagePct >= 20) ||
        prop.kind === 'treasure_chest' ||
        prop.kind === 'castle_gate';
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

/** 9. Navigation target selection, gap jumping, platform traversal, and prop/wall breaking */
export function computeNavigationDraft(
  world: WorldState,
  bot: PlayerState,
  ctx: BotContext,
  nearest: PlayerState | null,
  nearestDist: number,
  targets: BotTargets,
  recoveryPlat: PlatformState | null,
  recoveryTopY: number,
  rng: () => number,
): BotActionDraft {
  const { downedAlly, targetItem, targetProp, guide } = targets;
  let moveX = 0;
  let moveY = 0;
  let jump = false;
  let attack = false;

  const destination = downedAlly ?? targetItem ?? targetProp ?? nearest;
  const beltPlane = world.arena.beltPlane;
  const formationSlot = (bot.joinedOrder % 3) - 1;
  const roadGoal = (world.pve?.waveFocusX ?? bot.x) + (world.pve?.scrollBounds?.goArrow ? 32 : 0);
  let navX =
    destination?.x ??
    (guide ? guide.x + formationSlot * 42 : beltPlane ? roadGoal : (recoveryPlat?.x ?? 0));
  let navY = destination?.y ?? guide?.y ?? (beltPlane ? bot.y : recoveryTopY - 24);

  // Beacon Holdout objective awareness
  if (
    world.pve &&
    !beltPlane &&
    world.pve.waveKind === 'beacon_holdout' &&
    !downedAlly &&
    !targetItem
  ) {
    if (bot.team === 'enemies' && nearestDist > 260) {
      navX = world.pve.beaconX;
      navY = world.pve.beaconY;
    } else if (
      bot.team === 'heroes' &&
      Math.hypot(bot.x - world.pve.beaconX, bot.y - world.pve.beaconY) > 220 &&
      nearestDist > 160
    ) {
      navX = world.pve.beaconX;
      navY = world.pve.beaconY;
    }
  }

  // Zoning enemies keep preferred mid-range spacing when not pressured
  if (
    ctx.aiStyle === 'zoning' &&
    nearest &&
    nearestDist < 130 &&
    (beltPlane
      ? bot.x > ctx.pb.left + 160 && bot.x < ctx.pb.right - 160
      : Math.abs(bot.x) < ctx.pbHalfW * 0.65)
  ) {
    navX = bot.x + (bot.x >= nearest.x ? 160 : -160);
  }

  // If stuck down in a lower vault/subway while target is much higher, aim for the nearest spring
  if (!downedAlly && !targetItem && !targetProp && nearest && bot.y - nearest.y > 190) {
    const vaultSpring = findNearestSpring(world, bot.x, bot.y, 520);
    if (vaultSpring) {
      navX = vaultSpring.x;
      navY = vaultSpring.y;
    }
  }

  const dxNav = navX - bot.x;
  const dyNav = navY - bot.y;

  if (beltPlane !== undefined) {
    const rawNavZ = destination ? (destination.z ?? 0) : (guide?.z ?? 0) + formationSlot * 34;
    const flankOffset = Math.abs(dxNav) > 95 ? ((bot.joinedOrder % 3) - 1) * 18 : 0;
    const desiredZ = clamp(rawNavZ + flankOffset, beltPlane.minZ + 16, beltPlane.maxZ - 16);
    const dzNav = desiredZ - bot.z;
    if (Math.abs(dzNav) > (Math.abs(dxNav) <= 95 ? 12 : 16)) {
      moveY = dzNav > 0 ? 1 : -1;
    }
  }

  if (Math.abs(dxNav) > 18) {
    moveX = dxNav > 0 ? 1 : -1;
  }

  // Gap-jumping, broken-bridge caution & difficulty-driven off-stage edgeguarding
  const targetOffStage =
    !beltPlane &&
    nearest !== null &&
    !nearest.grounded &&
    (Math.abs(nearest.x) > ctx.pbHalfW * 0.72 || nearest.y > recoveryTopY + 60) &&
    !findPlatformBelow(world, nearest.x, nearest.y + nearest.radius, 200);
  const commitEdgeguard =
    targetOffStage &&
    !downedAlly &&
    !targetItem &&
    !targetProp &&
    nearestDist < 280 &&
    rng() < ctx.tuning.edgeguardChance;

  if (bot.grounded && moveX !== 0) {
    const lookAheadX = bot.x + moveX * 52;
    const aheadGround = findPlatformBelow(world, lookAheadX, bot.y + bot.radius, 130, bot.z);
    if (!aheadGround) {
      const fartherGround =
        findPlatformBelow(world, bot.x + moveX * 165, bot.y + bot.radius, 220, bot.z) ??
        findPlatformBelow(world, bot.x + moveX * 240, bot.y + bot.radius, 260, bot.z);
      if ((fartherGround || commitEdgeguard) && !bot.prevJump) {
        jump = true;
      } else {
        moveX = -moveX * 0.4;
      }
    }
  }

  // Vertical platform traversal (avoid flat-ground jump spam & drop-through interference on beltPlane)
  const needsHighLedgeJump =
    beltPlane === undefined
      ? dyNav < -58
      : dyNav < -105 &&
        ((nearest?.grounded === true && nearest.y < beltPlane.groundY - 90) ||
          (targetItem !== null && targetItem.y < beltPlane.groundY - 90));
  if (needsHighLedgeJump && !bot.prevJump && rng() < 0.45) {
    if (bot.grounded || (bot.jumpsLeft > 0 && bot.vy > -40)) {
      jump = true;
    }
  } else if (beltPlane === undefined && dyNav > 62 && bot.grounded && bot.standingPlatformId) {
    const standing = findPlatform(world, bot.standingPlatformId);
    if (standing?.passThrough) {
      moveY = 1;
    }
  }

  // Swing to smash nearby target crate / crystal / corrupted crystal or a breakable wall blocking path
  if (
    targetProp &&
    Math.abs(targetProp.x - bot.x) < targetProp.w / 2 + bot.radius + 32 &&
    Math.abs(targetProp.y - bot.y) < targetProp.h / 2 + bot.radius &&
    isWithinZLane(world, bot.z, targetProp.z, 40) &&
    !bot.prevAttack
  ) {
    moveX = targetProp.x >= bot.x ? 1 : -1;
    attack = true;
  } else if (!attack && moveX !== 0 && !bot.prevAttack) {
    for (let pi = 0; pi < world.arena.platforms.length; pi++) {
      const plat = world.arena.platforms[pi];
      if (!plat || plat.kind !== 'breakable_wall' || plat.state === 'broken') {
        continue;
      }
      const dxW = plat.x - bot.x;
      if (
        dxW * moveX > 0 &&
        Math.abs(dxW) < 72 &&
        Math.abs(plat.y - bot.y) < plat.h * 0.5 + bot.radius
      ) {
        attack = true;
        break;
      }
    }
  }

  return {
    moveX,
    moveY,
    jump,
    attack,
    special: false,
    downSkill: false,
    ultimate: false,
    throwItem: false,
    targetOffStage,
  };
}
