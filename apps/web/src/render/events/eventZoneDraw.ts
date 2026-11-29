import { ZONE_MAX_ALPHA, clamp } from '@monkeys-law/shared';
import type { PackedArena, PackedZone, ZoneVisualKind } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CANVAS_GOLD } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { fillEventMargins, hasWorldBox, traceEventFootprint } from './eventFootprint.js';
import { drawCaptionPill, resolveCaption, safeFinite, safePositiveDim } from './eventCommon.js';
import type { ZoneSilhouetteContext, ZoneSilhouetteDrawer } from './eventCommon.js';
import { inferZoneVisualKind } from './eventVisualInference.js';
import { drawHoldoutBeacon } from './holdoutBeaconDraw.js';
import { isHoldoutBeacon } from './holdoutBeaconSurface.js';
import {
  drawBlossomVortexZone,
  drawGenericZoneSilhouette,
  drawMagmaVentZone,
  drawOverdriveBeaconZone,
  drawStickyHoneyZone,
} from './zoneSilhouettesArena.js';
import {
  drawAcidPoolZone,
  drawGravityVortexZone,
  drawIceSheetZone,
  drawTrampolinePadZone,
  drawWindTunnelZone,
} from './zoneSilhouettesField.js';

const ZONE_SILHOUETTE_DRAWERS: Readonly<
  Record<Exclude<ZoneVisualKind, 'wind_tunnel' | 'overdrive_beacon'>, ZoneSilhouetteDrawer>
> = {
  ice_sheet: drawIceSheetZone,
  trampoline_pad: drawTrampolinePadZone,
  gravity_vortex: drawGravityVortexZone,
  acid_pool: drawAcidPoolZone,
  blossom_vortex: drawBlossomVortexZone,
  magma_vent: drawMagmaVentZone,
  sticky_honey: drawStickyHoneyZone,
  generic: drawGenericZoneSilhouette,
};

const scratchSafeZone: PackedZone = {
  id: '',
  ownerModId: '',
  x: 0,
  y: 0,
  radius: 60,
  effect: 'custom',
  strength: 1,
  color: '#F4C430',
  ttl: 1,
};

const scratchZoneCtx: {
  zone: PackedZone;
  w: number;
  h: number;
  hw: number;
  hh: number;
  r: number;
  isRectShape: boolean;
  maxFillAlpha: number;
  maxStrokeAlpha: number;
  time: number;
  groundOffsetY?: number;
} = {
  zone: scratchSafeZone,
  w: 120,
  h: 120,
  hw: 60,
  hh: 60,
  r: 60,
  isRectShape: false,
  maxFillAlpha: 0.24,
  maxStrokeAlpha: 0.32,
  time: 0,
};

function drawZoneTelegraph(ctx: CanvasRenderingContext2D, z: ZoneSilhouetteContext): void {
  const { zone, hw, hh, isRectShape, maxStrokeAlpha } = z;
  const progress = clamp(zone.telegraphProgress ?? 0.5, 0, 1);
  ctx.fillStyle = zone.color || CANVAS_GOLD;
  ctx.globalAlpha = maxStrokeAlpha * (0.64 + 0.36 * progress);
  fillEventMargins(ctx, hw, hh, isRectShape, progress);
}

/**
 * Paints translucent event fields within ZONE_MAX_ALPHA. The campaign holdout has
 * a solid, stage-mounted objective with separate marks on the surfaces it protects.
 */
export function drawEventOrModZone(
  ctx: CanvasRenderingContext2D,
  zone: PackedZone,
  nowMs: number,
  locale: 'en' | 'zh-CN' = 'en',
  viewport?: WorldBounds,
  beltGroundY?: number,
  arena?: PackedArena,
  reducedMotion = false,
): void {
  const safeRadius = safePositiveDim(zone.radius, 60, 12, 1600);
  const isRectShape = hasWorldBox(zone);
  const w = safePositiveDim(zone.w, safeRadius * 2, 20, 5600);
  const h = safePositiveDim(
    zone.h,
    isRectShape ? Math.max(44, safeRadius * 0.9) : safeRadius * 2,
    16,
    2400,
  );
  const safeX = safeFinite(zone.x, 0);
  const safeY = safeFinite(zone.y, 0);

  const safeRotation = safeFinite(zone.rotation, 0);
  const hw = isRectShape ? w * 0.5 : safeRadius;
  const hh = isRectShape ? h * 0.5 : safeRadius;
  const halfSpan = Math.max(hw, hh) + 56;
  if (isOutsideViewport(viewport, safeX, safeY, halfSpan)) {
    return;
  }

  const time = reducedMotion ? 0 : safeFinite(nowMs, 0) * 0.001;
  if (
    isHoldoutBeacon(zone) &&
    Number.isFinite(zone.radius) &&
    zone.radius > 0 &&
    Number.isFinite(zone.x) &&
    Number.isFinite(zone.y)
  ) {
    drawHoldoutBeacon(ctx, zone, time, arena, beltGroundY);
    return;
  }
  const visualKind = inferZoneVisualKind(zone);
  const phase = zone.phase ?? 'active';
  const safeTtl = Math.max(0, safeFinite(zone.ttl, 1));
  const fade =
    phase === 'decay' ? clamp(safeTtl * 0.8, 0.14, 0.8) : safeTtl < 1 ? clamp(safeTtl, 0.18, 1) : 1;
  const maxFillAlpha = Math.min(ZONE_MAX_ALPHA, 0.24 * fade) * ctx.globalAlpha;
  const maxStrokeAlpha = Math.min(ZONE_MAX_ALPHA, 0.32 * fade) * ctx.globalAlpha;
  const safeDirX = zone.dirX !== undefined ? clamp(safeFinite(zone.dirX, 1), -1, 1) : undefined;
  const safeDirY = zone.dirY !== undefined ? clamp(safeFinite(zone.dirY, 0), -1, 1) : undefined;
  const safeTelegraph =
    zone.telegraphProgress !== undefined
      ? clamp(safeFinite(zone.telegraphProgress, 0.5), 0, 1)
      : undefined;

  const needsSanitize =
    safeX !== zone.x ||
    safeY !== zone.y ||
    safeRadius !== zone.radius ||
    safeTtl !== zone.ttl ||
    w !== zone.w ||
    h !== zone.h ||
    (zone.rotation !== undefined && safeRotation !== zone.rotation) ||
    safeDirX !== zone.dirX ||
    safeDirY !== zone.dirY ||
    safeTelegraph !== zone.telegraphProgress;

  let safeZone: PackedZone = zone;
  if (needsSanitize) {
    const dst = scratchSafeZone;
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
    Object.assign(dst, zone);
    dst.x = safeX;
    dst.y = safeY;
    dst.radius = safeRadius;
    dst.ttl = safeTtl;
    dst.w = w;
    dst.h = h;
    if (zone.rotation !== undefined) dst.rotation = safeRotation;
    if (safeDirX !== undefined) dst.dirX = safeDirX;
    if (safeDirY !== undefined) dst.dirY = safeDirY;
    if (safeTelegraph !== undefined) dst.telegraphProgress = safeTelegraph;
    safeZone = dst;
  }

  const floor =
    beltGroundY !== undefined && Number.isFinite(beltGroundY) ? beltGroundY - safeY : undefined;
  scratchZoneCtx.zone = safeZone;
  scratchZoneCtx.w = w;
  scratchZoneCtx.h = h;
  scratchZoneCtx.hw = hw;
  scratchZoneCtx.hh = hh;
  scratchZoneCtx.r = safeZone.radius;
  scratchZoneCtx.isRectShape = isRectShape;
  scratchZoneCtx.maxFillAlpha = maxFillAlpha;
  scratchZoneCtx.maxStrokeAlpha = maxStrokeAlpha;
  scratchZoneCtx.time = time;
  scratchZoneCtx.groundOffsetY = floor;

  ctx.save();
  try {
    ctx.translate(safeX, safeY);
    if (visualKind === 'overdrive_beacon') {
      drawOverdriveBeaconZone(ctx, scratchZoneCtx, arena);
    } else if (phase === 'telegraph') {
      drawZoneTelegraph(ctx, scratchZoneCtx);
    } else {
      ctx.save();
      try {
        if (visualKind !== 'blossom_vortex' && visualKind !== 'gravity_vortex') {
          ctx.fillStyle = safeZone.color || CANVAS_GOLD;
          ctx.globalAlpha = maxStrokeAlpha * 0.85;
          fillEventMargins(ctx, hw, hh, isRectShape, 1);
        }
        if (visualKind !== 'wind_tunnel') {
          // Vortex paths are bounded in their own radius. Ground materials and custom art
          // are clipped to the authoritative footprint, including when the artwork turns.
          if (visualKind !== 'blossom_vortex' && visualKind !== 'gravity_vortex') {
            traceEventFootprint(ctx, hw, hh, isRectShape);
            ctx.clip();
          }
          const deckCoating = visualKind === 'ice_sheet' || visualKind === 'sticky_honey';
          const groundedSurface =
            floor !== undefined &&
            Math.abs(floor) <= hh &&
            (visualKind === 'acid_pool' ||
              visualKind === 'trampoline_pad' ||
              visualKind === 'magma_vent');
          if (!deckCoating && !groundedSurface && Math.abs(safeRotation) > 0.0005)
            ctx.rotate(safeRotation);
          ZONE_SILHOUETTE_DRAWERS[visualKind](ctx, scratchZoneCtx, arena);
        }
      } finally {
        ctx.restore();
      }
    }
    if (
      visualKind === 'wind_tunnel' ||
      ((safeZone.effect === 'custom' || safeZone.effect === 'repel') &&
        (safeDirX !== undefined || safeDirY !== undefined))
    ) {
      drawWindTunnelZone(ctx, scratchZoneCtx);
    }
    const isBuiltInZone = safeZone.ownerModId === '__engine__' || safeZone.ownerModId === '__map__';
    const caption = isBuiltInZone ? null : resolveCaption(safeZone.label, safeZone.labelZh, locale);
    if (caption) {
      const yOff = -(isRectShape ? h * 0.5 : safeRadius) - 14;
      drawCaptionPill(ctx, caption, yOff, safeZone.color || CANVAS_GOLD, ZONE_MAX_ALPHA);
    }
  } finally {
    ctx.restore();
  }
}
