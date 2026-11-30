import {
  LEDGE_GRAB_RADIUS,
  LEDGE_HANG_MAX_TICKS,
  LEDGE_INVULN_TICKS,
  getFighterDef,
  isWithinBeltPlatformDepth,
} from '@monkeys-law/shared';
import {
  clearTransientCombatState,
  findPlatform,
  type PlatformState,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { consumeBufferedAction, hasBufferedAction } from './inputBuffer.js';

/**
 * Returns `true` if another intact non-passthrough solid/breakable/crumbling platform
 * occupies the hang/clearance space outside `(cornerX, topY)` in direction `side` (`-1` left, `+1` right),
 * meaning this corner is an internal abutting seam rather than a true open ledge.
 */
function isLedgeCornerBlocked(
  world: WorldState,
  ownerPlatId: string,
  cornerX: number,
  topY: number,
  side: -1 | 1,
  radius: number,
  depth?: number,
): boolean {
  const reachX = radius * 2 + 10;
  const checkMinX = side === -1 ? cornerX - reachX : cornerX;
  const checkMaxX = side === -1 ? cornerX : cornerX + reachX;
  const checkMinY = topY - radius * 0.5;
  const checkMaxY = topY + radius * 1.5;

  for (let i = 0; i < world.arena.platforms.length; i++) {
    const other = world.arena.platforms[i];
    if (
      !other ||
      other.id === ownerPlatId ||
      other.state === 'broken' ||
      !isWithinBeltPlatformDepth(other, depth) ||
      other.passThrough ||
      other.kind === 'bumper' ||
      other.kind === 'spring'
    ) {
      continue;
    }
    const oLeft = other.x - other.w * 0.5;
    const oRight = other.x + other.w * 0.5;
    const oTop = other.y - other.h * 0.5;
    const oBottom = other.y + other.h * 0.5;
    if (oLeft < checkMaxX && oRight > checkMinX && oTop < checkMaxY && oBottom > checkMinY) {
      return true;
    }
  }
  return false;
}

function attachPlayerToLedge(
  world: WorldState,
  p: PlayerState,
  plat: PlatformState,
  side: -1 | 1,
  cornerX: number,
  topY: number,
  airJumps: number,
): void {
  const faceDir: -1 | 1 = side === -1 ? 1 : -1;
  p.ledgePlatformId = plat.id;
  p.ledgeSide = side;
  p.ledgeHangTicks = 0;
  clearTransientCombatState(p);
  p.actionState = 'ledge_hang';
  p.actionTick = 0;
  p.actionDurationTicks = 0;
  p.x = cornerX + side * p.radius * 0.7;
  p.y = topY + p.radius * 0.4;
  p.vx = 0;
  p.vy = 0;
  p.facing = faceDir;
  p.aimX = faceDir;
  p.aimY = 0;
  if (p.ledgeGrabRefreshed) {
    p.ledgeGrabRefreshed = false;
    p.invulnTicks = Math.max(p.invulnTicks, LEDGE_INVULN_TICKS);
    p.jumpsLeft = airJumps;
    p.upSpecialUsed = false;
  }
  p.fastFalling = false;
  world.events.push({ k: 'sfx', id: 'pop', x: cornerX, y: topY, pitch: 1.1 });
}

export function tryLedgeGrab(world: WorldState, p: PlayerState, my: number): boolean {
  if (
    p.grounded ||
    p.ledgeGrabCooldownTicks > 0 ||
    p.hitstunTicks > 0 ||
    p.dizzyTicks > 0 ||
    p.vy < -120 ||
    my > 0.5 ||
    p.actionState === 'ledge_hang' ||
    p.actionState === 'air_dodge' ||
    p.actionState === 'ultimate'
  ) {
    return false;
  }

  const def = getFighterDef(p.fighterId);
  const grabReach = LEDGE_GRAB_RADIUS + p.radius * 0.55;
  const depth = world.arena.beltPlane ? p.z : undefined;

  for (let i = 0; i < world.arena.platforms.length; i++) {
    const plat = world.arena.platforms[i];
    if (
      !plat ||
      plat.state === 'broken' ||
      !isWithinBeltPlatformDepth(plat, depth) ||
      plat.passThrough ||
      plat.kind === 'bumper' ||
      plat.kind === 'spring' ||
      plat.kind === 'breakable_wall'
    ) {
      continue;
    }
    // Only grab ledges on main/side/mid decks (not high overhead ceiling rails)
    const ceilingCutoffY = Math.min(0, world.arena.playableBounds.top + 340);
    if (plat.styleTag === 'rail' || plat.y < ceilingCutoffY) {
      continue;
    }

    const leftX = plat.x - plat.w * 0.5;
    const rightX = plat.x + plat.w * 0.5;
    const topY = plat.y - plat.h * 0.5;

    // Left ledge corner (side = -1) — reject abutting internal seams!
    if (
      p.x <= leftX + 12 &&
      Math.hypot(p.x - leftX, p.y - topY) <= grabReach &&
      !isLedgeCornerBlocked(world, plat.id, leftX, topY, -1, p.radius, depth)
    ) {
      attachPlayerToLedge(world, p, plat, -1, leftX, topY, def.airJumps);
      return true;
    }

    // Right ledge corner (side = +1) — reject abutting internal seams!
    if (
      p.x >= rightX - 12 &&
      Math.hypot(p.x - rightX, p.y - topY) <= grabReach &&
      !isLedgeCornerBlocked(world, plat.id, rightX, topY, 1, p.radius, depth)
    ) {
      attachPlayerToLedge(world, p, plat, 1, rightX, topY, def.airJumps);
      return true;
    }
  }

  return false;
}

export function stepLedgeHang(world: WorldState, p: PlayerState, mx: number, my: number): boolean {
  if (p.actionState !== 'ledge_hang' || !p.ledgePlatformId || !p.ledgeSide) {
    return false;
  }

  const plat = findPlatform(world, p.ledgePlatformId);
  const depth = world.arena.beltPlane ? p.z : undefined;
  if (!plat || plat.state === 'broken' || !isWithinBeltPlatformDepth(plat, depth)) {
    p.ledgePlatformId = null;
    p.ledgeSide = null;
    p.ledgeHangTicks = 0;
    p.actionState = 'fall';
    p.actionTick = 0;
    return false;
  }

  const side = p.ledgeSide; // -1 = left edge, +1 = right edge
  const cornerX = side === -1 ? plat.x - plat.w * 0.5 : plat.x + plat.w * 0.5;
  const topY = plat.y - plat.h * 0.5;

  // Defense-in-depth: if an adjacent bridge rebuilt into this ledge space, release cleanly onto deck top
  if (isLedgeCornerBlocked(world, plat.id, cornerX, topY, side, p.radius, depth)) {
    p.ledgePlatformId = null;
    p.ledgeSide = null;
    p.ledgeHangTicks = 0;
    p.actionState = 'idle';
    p.actionTick = 0;
    p.y = topY - p.radius - 2;
    p.vy = Math.min(p.vy, 0);
    return false;
  }
  p.ledgeHangTicks += 1;
  p.actionTick += 1;
  p.x = cornerX + side * p.radius * 0.7;
  p.y = topY + p.radius * 0.4;
  p.vx = 0;
  p.vy = 0;
  p.facing = side === -1 ? 1 : -1;

  const inwardInput = mx * -side;
  const outwardInput = mx * side;

  if (p.jumpBufferTicks > 0 || my < -0.45) {
    // Ledge Jump up & inward onto stage!
    const def = getFighterDef(p.fighterId);
    p.ledgePlatformId = null;
    p.ledgeSide = null;
    p.ledgeGrabCooldownTicks = 18;
    p.jumpBufferTicks = 0;
    p.vx = -side * 230;
    p.vy = -def.jumpSpeed * 1.02 * p.mods.jumpMult;
    p.y = topY - p.radius * 0.6;
    p.actionState = 'jump';
    p.actionTick = 0;
    world.events.push({ k: 'sfx', id: 'jump_whoosh', x: p.x, y: p.y });
    return false;
  }

  const wantsInwardClimb = inwardInput > 0.35;
  const attackTriggeredClimb = !wantsInwardClimb && hasBufferedAction(p, 'attack');
  if (wantsInwardClimb || attackTriggeredClimb) {
    // Ledge Climb-Up cleanly onto top surface
    p.ledgePlatformId = null;
    p.ledgeSide = null;
    p.ledgeGrabCooldownTicks = 18;
    if (attackTriggeredClimb) {
      consumeBufferedAction(p, 'attack');
    }
    p.x = cornerX - side * (p.radius + 14);
    p.y = topY - p.radius;
    p.vx = -side * 120;
    p.vy = 0;
    p.grounded = true;
    p.standingPlatformId = plat.id;
    p.ledgeGrabRefreshed = true;
    p.actionState = 'idle';
    p.actionTick = 0;
    return false;
  }

  if (my > 0.5 || outwardInput > 0.55 || p.ledgeHangTicks >= LEDGE_HANG_MAX_TICKS) {
    // Ledge Drop
    p.ledgePlatformId = null;
    p.ledgeSide = null;
    p.ledgeGrabCooldownTicks = 24;
    p.vy = 120;
    p.actionState = 'fall';
    p.actionTick = 0;
    return false;
  }

  return true;
}
