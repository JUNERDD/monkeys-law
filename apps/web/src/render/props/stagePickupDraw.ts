import { ENTITY_RADIUS_MAX, ENTITY_RADIUS_MIN, clamp, getWeaponDef } from '@monkeys-law/shared';
import type { MapPickupKind, PackedEntity } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CEL_SHADOW_COLOR } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { drawEventOrModEntity } from '../eventDraw.js';
import type { ColumnSurfaceScene } from '../events/eventColumnSurface.js';
import { drawPveLootEntity } from '../mascot/pveLootDraw.js';
import { drawGroundMount, isGroundMount } from '../mascot/pveMountDraw.js';
import { sampleStarOrbPalette } from '../weapons/throwableAndConsumableWeapons.js';
import { drawStageItemIcon } from '../weapons/weaponVectorDraw.js';

import { fillSurfaceReflection, type SurfaceCurve } from './materialReflection.js';

// Each path follows a surface of the corresponding weapon in its canonical icon pose.
const PICKUP_REFLECTIONS: Readonly<Record<MapPickupKind, SurfaceCurve>> = {
  hammer: [0.18, -0.48, 0.39, -0.27, 0.58, -0.1],
  katana: [-0.17, 0.1, 0.06, -0.19, 0.41, -0.46],
  greatsword: [-0.24, 0.08, -0.02, -0.16, 0.28, -0.48],
  railgun: [-0.46, -0.3, 0.03, -0.3, 0.58, -0.3],
  slime_blaster: [-0.32, -0.41, -0.14, -0.42, 0.09, -0.42],
  frost_staff: [0.15, -0.24, 0.23, -0.34, 0.34, -0.46],
  lightning_rod: [0.13, -0.24, 0.13, -0.42, 0.32, -0.42],
  bomb: [-0.43, 0.04, -0.41, -0.19, -0.16, -0.28],
  boomerang: [-0.51, -0.49, -0.34, -0.68, -0.05, -0.69],
  spring_mine: [-0.57, 0.16, -0.5, -0.03, -0.2, -0.05],
  peach_heal: [-0.46, 0.23, -0.5, -0.14, -0.23, -0.26],
  star_orb: [-0.14, -0.24, -0.09, -0.42, -0.02, -0.67],
  ult_core: [-0.42, -0.05, -0.27, -0.26, -0.04, -0.5],
};

/** Draw a projected pickup or dispatch the area's live entity artwork. */
export function drawPropOrEntity(
  ctx: CanvasRenderingContext2D,
  ent: PackedEntity,
  nowMs: number,
  locale: 'en' | 'zh-CN' = 'en',
  viewport?: WorldBounds,
  hasBeltPlane = false,
  maxSpriteScale?: number,
  beltGroundY?: number,
  scene?: ColumnSurfaceScene,
): void {
  const r = clamp(ent.radius, ENTITY_RADIUS_MIN, ENTITY_RADIUS_MAX);
  const time = nowMs * 0.001;

  const zOff = hasBeltPlane && typeof ent.z === 'number' && Number.isFinite(ent.z) ? ent.z : 0;
  const renderY = ent.y + zOff;

  if (isGroundMount(ent)) {
    if (!Number.isFinite(ent.x) || !Number.isFinite(renderY) || !Number.isFinite(r)) return;
    if (isOutsideViewport(viewport, ent.x, renderY, r * 1.65 + 4, r * 1.15 + 4)) return;
    drawGroundMount(ctx, ent, renderY, r, Number.isFinite(time) ? time : 0);
    return;
  }

  if (ent.pickupKind) {
    if (isOutsideViewport(viewport, ent.x, renderY, r * 1.8 + 32)) {
      return;
    }
    ctx.save();
    ctx.translate(ent.x, renderY);
    if (ent.vy === 0) {
      ctx.fillStyle = CEL_SHADOW_COLOR;
      ctx.beginPath();
      ctx.ellipse(0, r, r * 0.64, Math.min(4, r * 0.15), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawStageItemPickup(ctx, r, ent.pickupKind, time, ent.x, maxSpriteScale);
    ctx.restore();
    return;
  }

  if (ent.lootKind) {
    if (isOutsideViewport(viewport, ent.x, renderY, r * 1.8 + 32)) {
      return;
    }
    drawPveLootEntity(ctx, ent, r, time, zOff, maxSpriteScale);
    return;
  }

  drawEventOrModEntity(
    ctx,
    ent,
    nowMs,
    locale,
    viewport,
    hasBeltPlane,
    maxSpriteScale,
    beltGroundY,
    scene,
  );
}

function drawStageItemPickup(
  ctx: CanvasRenderingContext2D,
  r: number,
  pickupKind: MapPickupKind,
  time: number,
  xSeed: number,
  maxSpriteScale?: number,
): void {
  const size = Math.max(18, r * 1.18) * 0.88;
  const sway = Math.sin(time * 2.9 + xSeed * 0.025);
  ctx.translate(0, sway * 2.7);
  ctx.rotate(sway * 0.055);
  drawStageItemIcon(ctx, pickupKind, size, time, maxSpriteScale);

  const rarity = getWeaponDef(pickupKind).rarity;
  const width = (rarity === 'epic' ? 0.19 : rarity === 'rare' ? 0.14 : 0.11) * size;
  const sheenSize = pickupKind === 'ult_core' ? size * (0.9 + Math.sin(time * 12) * 0.1) : size;
  const curve = PICKUP_REFLECTIONS[pickupKind];
  const travel = 0.5 + 0.5 * Math.sin(time * 2.2 + xSeed * 0.038);
  const light = 0.32 + 0.68 * (1 - (2 * travel - 1) ** 2);
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * (0.65 + 0.28 * light);
  ctx.fillStyle =
    pickupKind === 'star_orb'
      ? sampleStarOrbPalette(time)
      : rarity === 'epic'
        ? '#F2BD5B'
        : rarity === 'rare'
          ? '#70C7DE'
          : '#91BD82';
  fillSurfaceReflection(ctx, curve, sheenSize, sheenSize, travel, width, 0.8);
  ctx.globalAlpha = alpha * light;
  ctx.fillStyle = rarity === 'epic' ? '#FFF2BB' : '#E8F1DA';
  fillSurfaceReflection(ctx, curve, sheenSize, sheenSize, travel, width * 0.47, 0.48);
}
