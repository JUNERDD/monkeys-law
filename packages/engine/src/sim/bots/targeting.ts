import { clamp } from '@monkeys-law/shared';
import { isWithinZLane } from '../pve/beltScroll.js';
import { findPlatform, type PlatformState, type PlayerState, type WorldState } from '../world.js';
import { findNearestSpring, findPlatformBelow, type BotContext } from './helpers.js';
import type { BotTargets } from './targetScanner.js';

export { scanBotTargets, type BotTargets } from './targetScanner.js';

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
  const stance = ctx.directive?.stance;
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

  // Beacon Holdout objective awareness (tightened under `objective_focus` stance)
  if (
    world.pve &&
    !beltPlane &&
    world.pve.waveKind === 'beacon_holdout' &&
    !downedAlly &&
    !targetItem
  ) {
    const heroBeaconRadius = stance === 'objective_focus' ? 120 : 220;
    const heroEnemyIgnoreDist = stance === 'objective_focus' ? 95 : 160;
    if (bot.team === 'enemies' && nearestDist > 260) {
      navX = world.pve.beaconX;
      navY = world.pve.beaconY;
    } else if (
      bot.team === 'heroes' &&
      Math.hypot(bot.x - world.pve.beaconX, bot.y - world.pve.beaconY) > heroBeaconRadius &&
      nearestDist > heroEnemyIgnoreDist
    ) {
      navX = world.pve.beaconX;
      navY = world.pve.beaconY;
    }
  }

  // Zoning enemies & `keepaway` agents maintain preferred spacing when not cornered near an edge
  const keepawayThreshold =
    stance === 'keepaway'
      ? (ctx.directive?.preferredRangePx ?? 240)
      : ctx.aiStyle === 'zoning'
        ? 130
        : 0;
  if (
    keepawayThreshold > 0 &&
    !downedAlly &&
    !targetItem &&
    !targetProp &&
    nearest &&
    nearestDist < keepawayThreshold &&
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

  // Keep PvP navigation anchored inside active collapse sanctuary (unless finishing a close broken-armor rival)
  const cb = world.arena.collapseBounds;
  if (cb && !beltPlane && !downedAlly) {
    const chaseBroken = nearest !== null && nearest.armorBroken && nearestDist < 190;
    if (!chaseBroken) {
      const marginX = Math.min(32, (cb.right - cb.left) * 0.15);
      const marginY = Math.min(28, (cb.bottom - cb.top) * 0.15);
      navX = clamp(navX, cb.left + marginX, cb.right - marginX);
      navY = clamp(navY, cb.top + marginY, cb.bottom - marginY);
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

  // Gap-jumping, broken-bridge caution & difficulty/directive-driven off-stage edgeguarding
  const targetOffStage =
    !beltPlane &&
    nearest !== null &&
    !nearest.grounded &&
    (Math.abs(nearest.x) > ctx.pbHalfW * 0.72 || nearest.y > recoveryTopY + 60) &&
    !findPlatformBelow(world, nearest.x, nearest.y + nearest.radius, 200);
  const edgeguardMaxDist = stance === 'edgeguard' ? 340 : 280;
  const commitEdgeguard =
    targetOffStage &&
    !downedAlly &&
    !targetItem &&
    !targetProp &&
    nearestDist < edgeguardMaxDist &&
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
