import { ENTITY_RADIUS_MAX, ENTITY_RADIUS_MIN, clamp } from '@monkeys-law/shared';
import type { EntityVisualKind, PackedEntity } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CANVAS_GOLD } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { drawPveLootEntity } from '../mascot/pveCompanionAndLootDraw.js';
import {
  drawBananaPeelSilhouette,
  drawBowlingBallSilhouette,
  drawKarmaDuckSilhouette,
  drawPinballBumperSilhouette,
  drawSupplyCrateSilhouette,
} from './entitySilhouettesArcade.js';
import {
  drawBoomerangSilhouette,
  drawFrostLanceSilhouette,
  drawRailBeamSilhouette,
  drawSolarBeamSilhouette,
  drawThrownWeaponSilhouette,
} from './entitySilhouettesBeams.js';
import {
  drawSpecialHazardVector,
  type SpecialHazardVectorKind,
} from './entitySilhouettesHazards.js';
import {
  drawAnvilSilhouette,
  drawHazardSawSilhouette,
  drawLightningBoltSilhouette,
  drawMagmaGeyserSilhouette,
  drawMeteorSilhouette,
} from './entitySilhouettesSky.js';
import {
  drawAcidFlaskSilhouette,
  drawCitrusMortarSilhouette,
  drawGenericEntitySilhouette,
  drawPetalBombSilhouette,
  drawTeslaPylonSilhouette,
  drawVaultTrapSilhouette,
} from './entitySilhouettesTraps.js';
import {
  drawCaptionPill,
  drawEntityTelegraphOverlay,
  resolveCaption,
  safeFinite,
  safePositiveDim,
} from './eventCommon.js';
import type { EntitySilhouetteDrawer } from './eventCommon.js';
import { inferEntityVisualKind } from './eventVisualInference.js';

const ENTITY_SILHOUETTE_DRAWERS: Readonly<Record<EntityVisualKind, EntitySilhouetteDrawer>> = {
  anvil: drawAnvilSilhouette,
  meteor: drawMeteorSilhouette,
  lightning_bolt: drawLightningBoltSilhouette,
  pinball_bumper: drawPinballBumperSilhouette,
  karma_duck: drawKarmaDuckSilhouette,
  banana_peel: drawBananaPeelSilhouette,
  bowling_ball: drawBowlingBallSilhouette,
  supply_crate: drawSupplyCrateSilhouette,
  acid_flask: drawAcidFlaskSilhouette,
  rail_beam: drawRailBeamSilhouette,
  solar_beam: drawSolarBeamSilhouette,
  boomerang: drawBoomerangSilhouette,
  frost_lance: drawFrostLanceSilhouette,
  tesla_pylon: drawTeslaPylonSilhouette,
  petal_bomb: drawPetalBombSilhouette,
  vault_trap: drawVaultTrapSilhouette,
  citrus_mortar: drawCitrusMortarSilhouette,
  thrown_weapon: drawThrownWeaponSilhouette,
  magma_geyser: drawMagmaGeyserSilhouette,
  hazard_saw: drawHazardSawSilhouette,
  generic: drawGenericEntitySilhouette,
};

/** Pre-allocated scratch entity used only when sanitizing non-finite/clamped fields (zero heap allocs). */
const scratchSafeEnt: PackedEntity = {
  id: '',
  ownerModId: '',
  kind: 'generic',
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  radius: 20,
  solid: false,
  color: '#F4C430',
  emoji: null,
  ttl: 1,
};

function inferSpecialHazardVectorKind(ent: PackedEntity): SpecialHazardVectorKind | null {
  const hay = `${ent.kind} ${ent.tag ?? ''}`.toLowerCase();
  if (hay.includes('turret') || hay.includes('cannon_auto')) return 'turret';
  if (hay.includes('portal') || hay.includes('warp_rift')) return 'portal';
  if (hay.includes('black_hole') || hay.includes('blackhole') || hay.includes('singularity')) {
    return 'black_hole';
  }
  if (hay.includes('tornado') || hay.includes('twister') || hay.includes('cyclone')) {
    return 'tornado';
  }
  if (hay.includes('boulder')) return 'boulder';
  return null;
}

function shouldSuppressEntityCaption(ent: PackedEntity, visualKind: EntityVisualKind): boolean {
  if (ent.ownerModId === '__engine__' || ent.ownerModId === '__map__') {
    return true;
  }
  if (
    visualKind === 'tesla_pylon' ||
    visualKind === 'lightning_bolt' ||
    visualKind === 'meteor' ||
    visualKind === 'hazard_saw' ||
    visualKind === 'magma_geyser' ||
    visualKind === 'supply_crate' ||
    visualKind === 'anvil' ||
    visualKind === 'rail_beam' ||
    visualKind === 'solar_beam' ||
    visualKind === 'petal_bomb' ||
    visualKind === 'vault_trap' ||
    visualKind === 'citrus_mortar' ||
    visualKind === 'frost_lance' ||
    visualKind === 'boomerang' ||
    visualKind === 'acid_flask' ||
    visualKind === 'thrown_weapon' ||
    visualKind === 'pinball_bumper'
  ) {
    return true;
  }
  if (inferSpecialHazardVectorKind(ent) !== null) {
    return true;
  }
  return false;
}

function drawEntitySilhouette(
  ctx: CanvasRenderingContext2D,
  visualKind: EntityVisualKind,
  ent: PackedEntity,
  rawR: number,
  time: number,
  baseAlpha: number,
): void {
  const r = safePositiveDim(rawR, 20, ENTITY_RADIUS_MIN, ENTITY_RADIUS_MAX);
  const specialKind = inferSpecialHazardVectorKind(ent);
  if (specialKind) {
    drawSpecialHazardVector(ctx, specialKind, r, time, baseAlpha);
    return;
  }
  ENTITY_SILHOUETTE_DRAWERS[visualKind](ctx, ent, r, time, baseAlpha);
}

function getDefaultBeamHalfWidth(visualKind: EntityVisualKind, r: number): number {
  if (visualKind === 'solar_beam') return Math.max(160, r * 7);
  if (visualKind === 'rail_beam') return Math.max(120, r * 6);
  return 0;
}

function getDefaultColumnHalfHeight(visualKind: EntityVisualKind, r: number): number {
  if (visualKind === 'lightning_bolt') return Math.max(120, r * 4);
  if (visualKind === 'magma_geyser') return Math.max(110, r * 3.5);
  return 0;
}

function populateSafeEntityScratch(
  ent: PackedEntity,
  safeX: number,
  safeY: number,
  safeVx: number,
  safeVy: number,
  r: number,
  safeTtl: number,
  safeW: number | undefined,
  safeH: number | undefined,
  safeRotation: number,
  safeDirX: number | undefined,
  safeDirY: number | undefined,
  safeTelegraph: number | undefined,
): PackedEntity {
  const dst = scratchSafeEnt;
  dst.w = undefined;
  dst.h = undefined;
  dst.rotation = undefined;
  dst.dirX = undefined;
  dst.dirY = undefined;
  dst.telegraphProgress = undefined;
  dst.tag = undefined;
  dst.label = undefined;
  dst.labelZh = undefined;
  dst.visualKind = undefined;
  dst.shape = undefined;
  dst.phase = undefined;
  dst.lootKind = undefined;
  dst.z = undefined;
  Object.assign(dst, ent);
  dst.x = safeX;
  dst.y = safeY;
  dst.vx = safeVx;
  dst.vy = safeVy;
  dst.radius = r;
  dst.ttl = safeTtl;
  if (safeW !== undefined) dst.w = safeW;
  if (safeH !== undefined) dst.h = safeH;
  if (ent.rotation !== undefined) dst.rotation = safeRotation;
  if (safeDirX !== undefined) dst.dirX = safeDirX;
  if (safeDirY !== undefined) dst.dirY = safeDirY;
  if (safeTelegraph !== undefined) dst.telegraphProgress = safeTelegraph;
  return dst;
}

/**
 * Draws any non-pickup Arena Event, Skill Projectile, or Mod Entity using bespoke
 * hand-inked 2D vector-cel silhouettes with `#181412` dark ink outlines and zero per-frame cloning.
 */
export function drawEventOrModEntity(
  ctx: CanvasRenderingContext2D,
  ent: PackedEntity,
  nowMs: number,
  locale: 'en' | 'zh-CN' = 'en',
  viewport?: WorldBounds,
  hasBeltPlane = false,
): void {
  const r = safePositiveDim(ent.radius, 20, ENTITY_RADIUS_MIN, ENTITY_RADIUS_MAX);
  const safeZ = hasBeltPlane ? safeFinite(ent.z, 0) : 0;
  if (ent.lootKind) {
    if (
      isOutsideViewport(viewport, safeFinite(ent.x, 0), safeFinite(ent.y, 0) + safeZ, r * 1.8 + 32)
    ) {
      return;
    }
    drawPveLootEntity(ctx, ent, r, safeFinite(nowMs, 0) * 0.001, safeZ);
    return;
  }
  const safeX = safeFinite(ent.x, 0);
  const safeY = safeFinite(ent.y, 0);
  const renderY = safeY + safeZ;
  const safeW = ent.w !== undefined ? safePositiveDim(ent.w, r * 2.2, 8, 3600) : undefined;
  const safeH = ent.h !== undefined ? safePositiveDim(ent.h, r * 2.2, 8, 2400) : undefined;
  const visualKind = inferEntityVisualKind(ent);

  const halfW = safeW !== undefined ? safeW * 0.5 : getDefaultBeamHalfWidth(visualKind, r);
  const halfH = safeH !== undefined ? safeH * 0.5 : getDefaultColumnHalfHeight(visualKind, r);
  const halfSpan = Math.max(r, halfW, halfH) + 56;
  if (isOutsideViewport(viewport, safeX, renderY, halfSpan)) {
    return;
  }

  const safeVx = safeFinite(ent.vx, 0);
  const safeVy = safeFinite(ent.vy, 0);
  const safeTtl = Math.max(0, safeFinite(ent.ttl, 1));
  const safeRotation = safeFinite(ent.rotation, 0);
  const safeDirX = ent.dirX !== undefined ? clamp(safeFinite(ent.dirX, 1), -1, 1) : undefined;
  const safeDirY = ent.dirY !== undefined ? clamp(safeFinite(ent.dirY, 0), -1, 1) : undefined;
  const safeTelegraph =
    ent.telegraphProgress !== undefined
      ? clamp(safeFinite(ent.telegraphProgress, 0.5), 0, 1)
      : undefined;

  const needsSanitize =
    safeX !== ent.x ||
    safeY !== ent.y ||
    safeVx !== ent.vx ||
    safeVy !== ent.vy ||
    r !== ent.radius ||
    safeTtl !== ent.ttl ||
    safeW !== ent.w ||
    safeH !== ent.h ||
    (ent.rotation !== undefined && safeRotation !== ent.rotation) ||
    safeDirX !== ent.dirX ||
    safeDirY !== ent.dirY ||
    safeTelegraph !== ent.telegraphProgress;

  const safeEnt: PackedEntity = needsSanitize
    ? populateSafeEntityScratch(
        ent,
        safeX,
        safeY,
        safeVx,
        safeVy,
        r,
        safeTtl,
        safeW,
        safeH,
        safeRotation,
        safeDirX,
        safeDirY,
        safeTelegraph,
      )
    : ent;

  const time = safeFinite(nowMs, 0) * 0.001;
  const phase = safeEnt.phase ?? 'active';

  ctx.save();
  try {
    ctx.translate(safeX, renderY);

    let baseAlpha = ctx.globalAlpha;
    if (phase === 'decay') {
      baseAlpha *= clamp(safeTtl * 0.9, 0.18, 0.85);
      ctx.globalAlpha = baseAlpha;
    }

    if (Math.abs(safeRotation) > 0.0005) {
      ctx.rotate(safeRotation);
    }

    if (phase === 'telegraph') {
      drawEntityTelegraphOverlay(ctx, safeEnt, r, time);
      ctx.save();
      try {
        const ghostAlpha = baseAlpha * 0.42;
        ctx.globalAlpha = ghostAlpha;
        drawEntitySilhouette(
          ctx,
          visualKind,
          safeEnt,
          Math.max(ENTITY_RADIUS_MIN, r * 0.85),
          time,
          ghostAlpha,
        );
      } finally {
        ctx.restore();
      }
    } else {
      drawEntitySilhouette(ctx, visualKind, safeEnt, r, time, baseAlpha);
    }

    const caption = shouldSuppressEntityCaption(safeEnt, visualKind)
      ? null
      : resolveCaption(safeEnt.label, safeEnt.labelZh, locale);
    if (caption) {
      if (Math.abs(safeRotation) > 0.0005) {
        ctx.rotate(-safeRotation);
      }
      const yOff = -(safeH !== undefined ? Math.min(safeH * 0.5, 96) : r) - 16;
      drawCaptionPill(ctx, caption, yOff, safeEnt.color || CANVAS_GOLD);
    }
  } finally {
    ctx.restore();
  }
}
