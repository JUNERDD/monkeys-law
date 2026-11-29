import type { MapPickupKind } from '@monkeys-law/shared';
import {
  drawGreatswordBase,
  drawHammerBase,
  drawKatanaBase,
  drawMeleeSwingSmear,
} from './meleeWeapons.js';
import {
  drawFrostStaffBase,
  drawLightningRodBase,
  drawLightningRodOverlay,
  drawRailgunBase,
  drawRailgunOverlay,
  drawSlimeBlasterBase,
  drawSlimeBlasterOverlay,
} from './rangedWeapons.js';
import {
  drawBombBase,
  drawBombOverlay,
  drawBoomerangBase,
  drawPeachHealBase,
  drawSpringMineBase,
  drawStarOrbBase,
  drawUltCoreBase,
} from './throwableAndConsumableWeapons.js';
import type { WeaponDrawMode, WeaponDrawOptions } from './types.js';
import { drawOrCacheWeaponSprite } from './weaponSpriteCache.js';

export type { WeaponDrawMode, WeaponDrawOptions, WeaponVectorDrawer } from './types.js';

type WeaponBaseDrawer = (
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  scale: number,
) => void;

const WEAPON_BASE_DRAWERS: Readonly<Record<MapPickupKind, WeaponBaseDrawer>> = {
  hammer: drawHammerBase,
  bomb: drawBombBase,
  peach_heal: drawPeachHealBase,
  star_orb: drawStarOrbBase,
  slime_blaster: drawSlimeBlasterBase,
  spring_mine: drawSpringMineBase,
  katana: drawKatanaBase,
  greatsword: drawGreatswordBase,
  railgun: drawRailgunBase,
  frost_staff: drawFrostStaffBase,
  boomerang: drawBoomerangBase,
  lightning_rod: drawLightningRodBase,
  ult_core: drawUltCoreBase,
};

/**
 * Canonical single-source procedural Canvas 2D renderer for all 13 arena weapons & pickups.
 * Pre-bakes static weapon geometry into HiDPI OffscreenCanvas sprites (`weaponSpriteCache.ts`)
 * and renders only lightweight live effects (swing smear, muzzle spark, fuse spark, arc) per frame.
 */
export function drawWeaponVector(
  ctx: CanvasRenderingContext2D,
  kind: MapPickupKind,
  opts: WeaponDrawOptions,
): void {
  const { mode, scale, angle, swinging, swingFade, time } = opts;
  ctx.save();
  try {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1) Pre-rotation melee swing smears in held mode
    if (mode === 'held' && swinging) {
      if (kind === 'hammer') {
        drawMeleeSwingSmear(ctx, scale, swingFade, '#FEF08A', 1.78);
      } else if (kind === 'katana') {
        drawMeleeSwingSmear(ctx, scale, swingFade, '#BAE6FD', 1.88);
      } else if (kind === 'greatsword') {
        drawMeleeSwingSmear(ctx, scale, swingFade, '#FDE047', 2.12);
      }
    }

    // 2) Live orientation / pulse transforms
    if (mode === 'held') {
      if (kind === 'boomerang' && swinging) {
        ctx.rotate(angle + time * 12);
      } else {
        ctx.rotate(angle);
      }
    }
    if (kind === 'ult_core') {
      const pulse = 0.9 + Math.sin(time * 12) * 0.1;
      ctx.scale(pulse, pulse);
    }

    // 3) Single drawImage blit from HiDPI OffscreenCanvas sprite cache (or direct fallback)
    const baseDrawer = WEAPON_BASE_DRAWERS[kind];
    const cached = drawOrCacheWeaponSprite(
      ctx,
      kind,
      mode,
      scale,
      (targetCtx, qScale) => {
        baseDrawer(targetCtx, mode, qScale);
      },
      undefined,
      opts.maxScale,
    );
    if (!cached) {
      // Icon bodies may translate/tilt to fit. Live accents use the original icon coordinates.
      ctx.save();
      try {
        baseDrawer(ctx, mode, scale);
      } finally {
        ctx.restore();
      }
    }

    // 4) Lightweight live tip/spark overlays
    if (kind === 'bomb') {
      drawBombOverlay(ctx, mode, scale, time);
    } else if (kind === 'lightning_rod') {
      drawLightningRodOverlay(ctx, mode, scale, time);
    } else if (mode === 'held' && kind === 'railgun') {
      drawRailgunOverlay(ctx, scale, swinging, time);
    } else if (mode === 'held' && kind === 'slime_blaster' && swinging) {
      drawSlimeBlasterOverlay(ctx, scale, swingFade);
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Shared icon geometry for all 13 arena pickups.
 */
export function drawStageItemIcon(
  ctx: CanvasRenderingContext2D,
  kind: MapPickupKind,
  scaleR: number,
  time: number,
  maxScale?: number,
): void {
  drawWeaponVector(ctx, kind, {
    mode: 'icon',
    scale: scaleR,
    angle: 0,
    swinging: false,
    swingFade: 0,
    time,
    maxScale,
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
  maxScale?: number,
): void {
  drawWeaponVector(ctx, kind, {
    mode: 'held',
    scale: radius,
    angle,
    swinging,
    swingFade,
    time,
    maxScale,
  });
}
