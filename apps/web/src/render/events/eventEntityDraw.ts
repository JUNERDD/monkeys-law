import { ENTITY_RADIUS_MAX, ENTITY_RADIUS_MIN, clamp } from '@monkeys-law/shared';
import type { PackedEntity } from '@monkeys-law/shared';
import { isMeteorGroundWarning, meteorDrawExtent } from './entityMeteorDraw.js';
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
import {
  getColumnSurfaceOffset,
  type ColumnSilhouetteDrawer,
  type ColumnSurfaceScene,
} from './eventColumnSurface.js';
import { drawPiercingEmblemFlow, hasWorldBox } from './eventFootprint.js';
import { inferEntityVisualKind, type EntityRenderKind } from './eventVisualInference.js';
import { ENGINE_PROJECTILE_DRAWERS, faceProjectileTravel } from './engineProjectileDraw.js';

const ENTITY_SILHOUETTE_DRAWERS: Readonly<Record<EntityRenderKind, ColumnSilhouetteDrawer>> = {
  ...ENGINE_PROJECTILE_DRAWERS,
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

const SPECIAL_HAZARDS = [
  ['turret', /turret|cannon_auto/i],
  ['portal', /portal|warp_rift/i],
  ['black_hole', /black_?hole|singularity/i],
  ['tornado', /tornado|twister|cyclone/i],
  ['boulder', /boulder/i],
] as const;

function inferSpecialHazardVectorKind(ent: PackedEntity): SpecialHazardVectorKind | null {
  for (let i = 0; i < SPECIAL_HAZARDS.length; i++) {
    const entry = SPECIAL_HAZARDS[i]!;
    if (entry[1].test(ent.kind) || (ent.tag && entry[1].test(ent.tag))) return entry[0];
  }
  return null;
}

const SUPPRESSED_CAPTION_KINDS: ReadonlySet<EntityRenderKind> = new Set<EntityRenderKind>([
  'tesla_pylon',
  'lightning_bolt',
  'meteor',
  'hazard_saw',
  'magma_geyser',
  'supply_crate',
  'anvil',
  'rail_beam',
  'solar_beam',
  'petal_bomb',
  'vault_trap',
  'citrus_mortar',
  'frost_lance',
  'boomerang',
  'acid_flask',
  'thrown_weapon',
  'pinball_bumper',
]);

function getDefaultBeamHalfWidth(visualKind: EntityRenderKind, r: number): number {
  if (visualKind === 'solar_beam') return Math.max(160, r * 7);
  if (visualKind === 'rail_beam') return Math.max(120, r * 6);
  return 0;
}

function getDefaultColumnHalfHeight(visualKind: EntityRenderKind, r: number): number {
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
  dst.w = dst.h = dst.rotation = dst.dirX = dst.dirY = dst.telegraphProgress = undefined;
  dst.tag = dst.label = dst.labelZh = dst.visualKind = dst.shape = dst.phase = undefined;
  dst.lootKind = dst.z = undefined;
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

/** Draws an arena event, skill projectile or mod entity in its projected world lane. */
export function drawEventOrModEntity(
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
  const r = safePositiveDim(ent.radius, 20, ENTITY_RADIUS_MIN, ENTITY_RADIUS_MAX);
  const safeZ = hasBeltPlane ? safeFinite(ent.z, 0) : 0;
  if (ent.lootKind) {
    if (
      isOutsideViewport(viewport, safeFinite(ent.x, 0), safeFinite(ent.y, 0) + safeZ, r * 1.8 + 32)
    ) {
      return;
    }
    drawPveLootEntity(ctx, ent, r, safeFinite(nowMs, 0) * 0.001, safeZ, maxSpriteScale);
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
  const safeRotation = safeFinite(ent.rotation, 0);
  const worldBox = hasWorldBox(ent);
  const followsVelocity = Object.hasOwn(ENGINE_PROJECTILE_DRAWERS, visualKind);
  const useRotation =
    visualKind !== 'meteor' && !followsVelocity && Math.abs(safeRotation) > 0.0005;
  const rotateWhole = !worldBox && useRotation;
  const span = rotateWhole ? Math.hypot(halfW, halfH) : Math.max(halfW, halfH);
  const reach = visualKind === 'meteor' ? meteorDrawExtent(ent, r) : followsVelocity ? r * 1.8 : r;
  const halfSpan = Math.max(reach, span) + 56;
  if (isOutsideViewport(viewport, safeX, renderY, halfSpan)) {
    return;
  }

  const safeVx = safeFinite(ent.vx, 0);
  const safeVy = safeFinite(ent.vy, 0);
  const safeTtl = Math.max(0, safeFinite(ent.ttl, 1));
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
    if (rotateWhole) ctx.rotate(safeRotation);
    const specialKind = inferSpecialHazardVectorKind(safeEnt);
    const electricColumn =
      specialKind === null && visualKind === 'lightning_bolt' && safeEnt.shape === 'column';
    const paintsBox =
      electricColumn ||
      (specialKind === null &&
        ((safeEnt.shape === 'beam' &&
          (visualKind === 'rail_beam' || visualKind === 'solar_beam')) ||
          (safeEnt.shape === 'column' && visualKind === 'magma_geyser')));
    const piercingEmblem = worldBox && safeEnt.shape !== 'rect' && !paintsBox;
    const rotateEmblem = worldBox && !paintsBox && useRotation;
    const ghost = phase === 'telegraph' && !electricColumn && !isMeteorGroundWarning(safeEnt);
    if (ghost) {
      drawEntityTelegraphOverlay(ctx, safeEnt, r, time, viewport, renderY);
    }
    const isolateBody = ghost || piercingEmblem || rotateEmblem;
    if (isolateBody) ctx.save();
    try {
      if (piercingEmblem) {
        drawPiercingEmblemFlow(ctx, safeEnt, halfW, halfH, time, baseAlpha, ghost);
      }
      if (followsVelocity) faceProjectileTravel(ctx, safeEnt);
      else if (rotateEmblem) ctx.rotate(safeRotation);
      const spriteR = ghost ? Math.max(ENTITY_RADIUS_MIN, r * 0.85) : r;
      const alpha = ghost ? baseAlpha * 0.42 : baseAlpha;
      ctx.globalAlpha = alpha;
      if (specialKind) {
        drawSpecialHazardVector(ctx, specialKind, spriteR, time, alpha);
      } else {
        // The origin has already been projected by z. The distance down to its lane stays in world y.
        const laneY = hasBeltPlane && Number.isFinite(beltGroundY) ? beltGroundY : undefined;
        const groundOffsetY = rotateEmblem
          ? undefined
          : safeEnt.shape === 'column'
            ? getColumnSurfaceOffset(safeEnt, laneY, scene)
            : laneY === undefined
              ? undefined
              : laneY - safeY;
        ENTITY_SILHOUETTE_DRAWERS[visualKind](
          ctx,
          safeEnt,
          spriteR,
          time,
          alpha,
          maxSpriteScale,
          viewport,
          renderY,
          groundOffsetY,
          groundOffsetY !== undefined && (laneY === undefined || groundOffsetY !== laneY - safeY),
          scene,
        );
      }
    } finally {
      if (isolateBody) ctx.restore();
    }
    const suppressCaption =
      safeEnt.ownerModId === '__engine__' ||
      safeEnt.ownerModId === '__map__' ||
      SUPPRESSED_CAPTION_KINDS.has(visualKind) ||
      specialKind !== null;
    const caption = suppressCaption ? null : resolveCaption(safeEnt.label, safeEnt.labelZh, locale);
    if (caption) {
      if (rotateWhole) ctx.rotate(-safeRotation);
      const yOff = -(safeH !== undefined ? Math.min(safeH * 0.5, 96) : r) - 16;
      drawCaptionPill(ctx, caption, yOff, safeEnt.color || CANVAS_GOLD);
    }
  } finally {
    ctx.restore();
  }
}
