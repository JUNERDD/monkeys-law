import type { MapPickupKind } from '@monkeys-law/shared';
import { drawGreatswordVector, drawHammerVector, drawKatanaVector } from './meleeWeapons.js';
import {
  drawFrostStaffVector,
  drawLightningRodVector,
  drawRailgunVector,
  drawSlimeBlasterVector,
} from './rangedWeapons.js';
import {
  drawBombVector,
  drawBoomerangVector,
  drawPeachHealVector,
  drawSpringMineVector,
  drawStarOrbVector,
  drawUltCoreVector,
} from './throwableAndConsumableWeapons.js';
import type { WeaponDrawOptions, WeaponVectorDrawer } from './types.js';

export type { WeaponDrawMode, WeaponDrawOptions, WeaponVectorDrawer } from './types.js';

const WEAPON_VECTOR_DRAWERS: Readonly<Record<MapPickupKind, WeaponVectorDrawer>> = {
  hammer: drawHammerVector,
  bomb: drawBombVector,
  peach_heal: drawPeachHealVector,
  star_orb: drawStarOrbVector,
  slime_blaster: drawSlimeBlasterVector,
  spring_mine: drawSpringMineVector,
  katana: drawKatanaVector,
  greatsword: drawGreatswordVector,
  railgun: drawRailgunVector,
  frost_staff: drawFrostStaffVector,
  boomerang: drawBoomerangVector,
  lightning_rod: drawLightningRodVector,
  ult_core: drawUltCoreVector,
};

/**
 * Canonical single-source procedural Canvas 2D renderer for all 13 arena weapons & pickups.
 * Shared by both holographic stage pedestals (`mode: 'icon'`) and fighter hands (`mode: 'held'`).
 */
export function drawWeaponVector(
  ctx: CanvasRenderingContext2D,
  kind: MapPickupKind,
  opts: WeaponDrawOptions,
): void {
  ctx.save();
  try {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    WEAPON_VECTOR_DRAWERS[kind](ctx, opts);
  } finally {
    ctx.restore();
  }
}

/**
 * Shared crisp vector drawing for all 13 arena weapons & pickups on stage pedestals.
 */
export function drawStageItemIcon(
  ctx: CanvasRenderingContext2D,
  kind: MapPickupKind,
  scaleR: number,
  time: number,
): void {
  drawWeaponVector(ctx, kind, {
    mode: 'icon',
    scale: scaleR,
    angle: 0,
    swinging: false,
    swingFade: 0,
    time,
  });
}

/**
 * Renders directional, unmistakable in-hand weapon art for all 13 weapons from the canonical
 * weapon vector definitions, anchored to the fighter's keyframed hand rig.
 */
export function drawHeldWeaponVector(
  ctx: CanvasRenderingContext2D,
  kind: MapPickupKind,
  radius: number,
  angle: number,
  swinging: boolean,
  swingFade: number,
  time: number,
): void {
  drawWeaponVector(ctx, kind, {
    mode: 'held',
    scale: radius,
    angle,
    swinging,
    swingFade,
    time,
  });
}
