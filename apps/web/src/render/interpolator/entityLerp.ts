import type {
  BlastZone,
  PackedArenaEvent,
  PackedEntity,
  PackedPlatform,
  PackedPlayer,
  PackedProp,
  PackedZone,
} from '@monkeys-law/shared';
import { applyLocalFeedbackToPlayer } from '../arena/localInputFeedbackTracker.js';
import type { LocalFeedbackState } from '../arena/localInputFeedbackTracker.js';
import { hasPlayerDiscontinuity, shouldSnapPosition } from './types.js';

interface KinematicBody {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly z?: number;
}

interface InterpolatableSpatial {
  readonly x: number;
  readonly y: number;
  readonly z?: number;
  readonly radius: number;
  readonly w?: number;
  readonly h?: number;
  readonly rotation?: number;
  readonly phase?: PackedEntity['phase'];
  readonly telegraphProgress?: number;
}

export function indexById<T extends { readonly id: string }>(
  map: Map<string, T>,
  items: readonly T[] | undefined,
): void {
  map.clear();
  if (!items) {
    return;
  }
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    map.set(item.id, item);
  }
}

export function mapIfChanged<T extends { readonly id: string }>(
  items: T[],
  prevMap: ReadonlyMap<string, T>,
  t: number,
  interpolate: (prev: T | undefined, next: T, t: number) => T,
): T[] {
  let out: T[] | null = null;
  for (let i = 0; i < items.length; i++) {
    const next = items[i]!;
    const lerped = interpolate(prevMap.get(next.id), next, t);
    if (out !== null) {
      out[i] = lerped;
    } else if (lerped !== next) {
      out = items.slice(0, i);
      out.push(lerped);
    }
  }
  return out ?? items;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpOpt(
  prev: number | undefined,
  next: number | undefined,
  t: number,
): number | undefined {
  return prev !== undefined && next !== undefined ? lerp(prev, next, t) : next;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function isKinematicUnchanged(prev: KinematicBody, next: KinematicBody): boolean {
  return (
    prev.x === next.x &&
    prev.y === next.y &&
    prev.vx === next.vx &&
    prev.vy === next.vy &&
    prev.z === next.z
  );
}

function interpolateSpatial<T extends InterpolatableSpatial>(
  prev: T | undefined,
  next: T,
  t: number,
  prevVel?: { readonly vx: number; readonly vy: number },
  nextVel?: { readonly vx: number; readonly vy: number },
): T {
  const velUnchanged =
    prevVel === undefined ||
    nextVel === undefined ||
    (prevVel.vx === nextVel.vx && prevVel.vy === nextVel.vy);
  if (
    !prev ||
    shouldSnapPosition(prev.x, prev.y, next.x, next.y) ||
    (velUnchanged &&
      prev.x === next.x &&
      prev.y === next.y &&
      prev.z === next.z &&
      prev.radius === next.radius &&
      prev.w === next.w &&
      prev.h === next.h &&
      prev.rotation === next.rotation &&
      prev.telegraphProgress === next.telegraphProgress)
  ) {
    return next;
  }

  const z = lerpOpt(prev.z, next.z, t);
  const w = lerpOpt(prev.w, next.w, t);
  const h = lerpOpt(prev.h, next.h, t);
  const rotation =
    prev.rotation !== undefined && next.rotation !== undefined
      ? lerpAngle(prev.rotation, next.rotation, t)
      : next.rotation;
  const telegraphProgress =
    prev.phase === next.phase
      ? lerpOpt(prev.telegraphProgress, next.telegraphProgress, t)
      : next.telegraphProgress;

  return {
    ...next,
    x: lerp(prev.x, next.x, t),
    y: lerp(prev.y, next.y, t),
    ...(z !== undefined ? { z } : {}),
    radius: lerp(prev.radius, next.radius, t),
    ...(prevVel && nextVel
      ? { vx: lerp(prevVel.vx, nextVel.vx, t), vy: lerp(prevVel.vy, nextVel.vy, t) }
      : {}),
    ...(w !== undefined ? { w } : {}),
    ...(h !== undefined ? { h } : {}),
    ...(rotation !== undefined ? { rotation } : {}),
    ...(telegraphProgress !== undefined ? { telegraphProgress } : {}),
  };
}

export function interpolatePlayer(
  prev: PackedPlayer | undefined,
  next: PackedPlayer,
  t: number,
  localFeedback?: LocalFeedbackState,
): PackedPlayer {
  if (!prev || hasPlayerDiscontinuity(prev, next)) {
    return applyLocalFeedbackToPlayer(next, localFeedback);
  }

  const aimAngle = lerpAngle(Math.atan2(prev.aimY, prev.aimX), Math.atan2(next.aimY, next.aimX), t);
  const upSpecialCooldownRatio = lerpOpt(
    prev.upSpecialCooldownRatio,
    next.upSpecialCooldownRatio,
    t,
  );
  const downSpecialCooldownRatio = lerpOpt(
    prev.downSpecialCooldownRatio,
    next.downSpecialCooldownRatio,
    t,
  );
  const ultimateCharge = lerpOpt(prev.ultimateCharge, next.ultimateCharge, t);
  const hp = prev.maxHp === next.maxHp ? lerpOpt(prev.hp, next.hp, t) : next.hp;
  const z = lerpOpt(prev.z, next.z, t);
  const downedReviveProgress =
    prev.downedReviveProgress !== undefined &&
    next.downedReviveProgress !== undefined &&
    next.downedReviveProgress >= prev.downedReviveProgress
      ? lerp(prev.downedReviveProgress, next.downedReviveProgress, t)
      : next.downedReviveProgress;

  const merged: PackedPlayer = {
    ...next,
    x: lerp(prev.x, next.x, t),
    y: lerp(prev.y, next.y, t),
    ...(z !== undefined ? { z } : {}),
    vx: lerp(prev.vx, next.vx, t),
    vy: lerp(prev.vy, next.vy, t),
    aimX: Math.cos(aimAngle),
    aimY: Math.sin(aimAngle),
    radius: lerp(prev.radius, next.radius, t),
    scale: lerp(prev.scale, next.scale, t),
    dashCooldownRatio: lerp(prev.dashCooldownRatio, next.dashCooldownRatio, t),
    abilityCooldownRatio: lerp(prev.abilityCooldownRatio, next.abilityCooldownRatio, t),
    shieldHp: lerp(prev.shieldHp, next.shieldHp, t),
    chargeRatio:
      prev.actionState === 'smash_charge' && next.actionState === 'smash_charge'
        ? lerp(prev.chargeRatio, next.chargeRatio, t)
        : next.chargeRatio,
    fallProgress:
      prev.lifecycle === 'FALLING' && next.lifecycle === 'FALLING'
        ? lerp(prev.fallProgress, next.fallProgress, t)
        : next.fallProgress,
    ...(upSpecialCooldownRatio !== undefined ? { upSpecialCooldownRatio } : {}),
    ...(downSpecialCooldownRatio !== undefined ? { downSpecialCooldownRatio } : {}),
    ...(ultimateCharge !== undefined ? { ultimateCharge } : {}),
    ...(hp !== undefined ? { hp } : {}),
    ...(downedReviveProgress !== undefined ? { downedReviveProgress } : {}),
  };
  return applyLocalFeedbackToPlayer(merged, localFeedback);
}

export function interpolatePlatform(
  prev: PackedPlatform | undefined,
  next: PackedPlatform,
  t: number,
): PackedPlatform {
  if (
    !prev ||
    (isKinematicUnchanged(prev, next) && prev.tilt === next.tilt) ||
    shouldSnapPosition(prev.x, prev.y, next.x, next.y)
  ) {
    return next;
  }
  const tilt = lerpOpt(prev.tilt, next.tilt, t);
  return {
    ...next,
    x: lerp(prev.x, next.x, t),
    y: lerp(prev.y, next.y, t),
    vx: lerp(prev.vx, next.vx, t),
    vy: lerp(prev.vy, next.vy, t),
    ...(tilt !== undefined ? { tilt } : {}),
  };
}

export function interpolateProp(
  prev: PackedProp | undefined,
  next: PackedProp,
  t: number,
): PackedProp {
  if (
    !prev ||
    isKinematicUnchanged(prev, next) ||
    shouldSnapPosition(prev.x, prev.y, next.x, next.y)
  ) {
    return next;
  }
  const z = lerpOpt(prev.z, next.z, t);
  return {
    ...next,
    x: lerp(prev.x, next.x, t),
    y: lerp(prev.y, next.y, t),
    ...(z !== undefined ? { z } : {}),
    vx: lerp(prev.vx, next.vx, t),
    vy: lerp(prev.vy, next.vy, t),
  };
}

export function interpolateEntity(
  prev: PackedEntity | undefined,
  next: PackedEntity,
  t: number,
): PackedEntity {
  return interpolateSpatial(prev, next, t, prev, next);
}

export function interpolateZone(
  prev: PackedZone | undefined,
  next: PackedZone,
  t: number,
): PackedZone {
  return interpolateSpatial(prev, next, t);
}

export function interpolateCollapseBounds(
  prev: BlastZone | undefined,
  next: BlastZone | undefined,
  t: number,
): BlastZone | undefined {
  if (
    !prev ||
    !next ||
    (prev.left === next.left &&
      prev.right === next.right &&
      prev.top === next.top &&
      prev.bottom === next.bottom)
  ) {
    return next;
  }
  return {
    left: lerp(prev.left, next.left, t),
    right: lerp(prev.right, next.right, t),
    top: lerp(prev.top, next.top, t),
    bottom: lerp(prev.bottom, next.bottom, t),
  };
}

export function interpolateArenaEvent(
  prev: PackedArenaEvent | undefined,
  next: PackedArenaEvent,
  t: number,
): PackedArenaEvent {
  if (
    !prev ||
    prev.phase !== next.phase ||
    (prev.progress === next.progress &&
      prev.timeLeftSec === next.timeLeftSec &&
      prev.focusX === next.focusX &&
      prev.focusY === next.focusY)
  ) {
    return next;
  }
  const focusX = lerpOpt(prev.focusX, next.focusX, t);
  const focusY = lerpOpt(prev.focusY, next.focusY, t);
  return {
    ...next,
    progress: lerp(prev.progress, next.progress, t),
    timeLeftSec: lerp(prev.timeLeftSec, next.timeLeftSec, t),
    ...(focusX !== undefined ? { focusX } : {}),
    ...(focusY !== undefined ? { focusY } : {}),
  };
}
