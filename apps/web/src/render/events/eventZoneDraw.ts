import { ZONE_MAX_ALPHA, clamp } from '@monkeys-law/shared';
import type { PackedZone, ZoneVisualKind } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CANVAS_GOLD } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { traceRegularPolygon } from '../canvasShapes.js';
import { drawCaptionPill, resolveCaption, safeFinite, safePositiveDim } from './eventCommon.js';
import type { ZoneSilhouetteContext, ZoneSilhouetteDrawer } from './eventCommon.js';
import { inferZoneVisualKind } from './eventVisualInference.js';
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

const ZONE_SILHOUETTE_DRAWERS: Readonly<Record<ZoneVisualKind, ZoneSilhouetteDrawer>> = {
  ice_sheet: drawIceSheetZone,
  wind_tunnel: drawWindTunnelZone,
  trampoline_pad: drawTrampolinePadZone,
  gravity_vortex: drawGravityVortexZone,
  acid_pool: drawAcidPoolZone,
  overdrive_beacon: drawOverdriveBeaconZone,
  blossom_vortex: drawBlossomVortexZone,
  magma_vent: drawMagmaVentZone,
  sticky_honey: drawStickyHoneyZone,
  generic: drawGenericZoneSilhouette,
};

function drawZoneTelegraph(
  ctx: CanvasRenderingContext2D,
  zone: PackedZone,
  w: number,
  h: number,
  isRectShape: boolean,
  maxFillAlpha: number,
  maxStrokeAlpha: number,
  time: number,
): void {
  const progress = clamp(zone.telegraphProgress ?? 0.5, 0, 1);
  const pulse = 0.55 + Math.sin(time * 16) * 0.35;
  const hw = w * 0.5;
  const hh = h * 0.5;

  ctx.globalAlpha = Math.min(ZONE_MAX_ALPHA, maxFillAlpha * (0.4 + 0.5 * progress));
  ctx.fillStyle = zone.color;
  if (isRectShape) {
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h, 10);
    ctx.fill();
  } else {
    traceRegularPolygon(ctx, 8, zone.radius, Math.PI / 8);
    ctx.fill();
  }

  ctx.globalAlpha = Math.min(ZONE_MAX_ALPHA, maxStrokeAlpha * clamp(pulse, 0.5, 1));
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.lineDashOffset = -time * 42;
  if (isRectShape) {
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h, 10);
    ctx.stroke();
  } else {
    traceRegularPolygon(ctx, 8, zone.radius, Math.PI / 8);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

/**
 * Draws any Arena Event or Mod Zone using unmistakable bespoke silhouettes while
 * strictly respecting `globalAlpha <= ZONE_MAX_ALPHA` (`0.42`) on filled areas!
 */
export function drawEventOrModZone(
  ctx: CanvasRenderingContext2D,
  zone: PackedZone,
  nowMs: number,
  locale: 'en' | 'zh-CN' = 'en',
  viewport?: WorldBounds,
): void {
  const safeRadius = safePositiveDim(zone.radius, 60, 12, 1600);
  const isRectShape = zone.shape === 'rect' || zone.shape === 'beam' || zone.shape === 'column';
  const w = safePositiveDim(zone.w, safeRadius * 2, 20, 5600);
  const h = safePositiveDim(
    zone.h,
    isRectShape ? Math.max(44, safeRadius * 0.9) : safeRadius * 2,
    16,
    2400,
  );
  const safeX = safeFinite(zone.x, 0);
  const safeY = safeFinite(zone.y, 0);

  const halfSpan = Math.max(safeRadius, w * 0.5, h * 0.5) + 56;
  if (isOutsideViewport(viewport, safeX, safeY, halfSpan)) {
    return;
  }

  const time = safeFinite(nowMs, 0) * 0.001;
  const visualKind = inferZoneVisualKind(zone);
  const phase = zone.phase ?? 'active';
  const safeTtl = Math.max(0, safeFinite(zone.ttl, 1));
  const fade =
    phase === 'decay' ? clamp(safeTtl * 0.8, 0.14, 0.8) : safeTtl < 1 ? clamp(safeTtl, 0.18, 1) : 1;
  const maxFillAlpha = Math.min(ZONE_MAX_ALPHA, 0.24 * fade);
  const maxStrokeAlpha = Math.min(ZONE_MAX_ALPHA, 0.32 * fade);
  const safeRotation = safeFinite(zone.rotation, 0);
  const safeDirX = zone.dirX !== undefined ? clamp(safeFinite(zone.dirX, 1), -1, 1) : undefined;
  const safeDirY = zone.dirY !== undefined ? clamp(safeFinite(zone.dirY, 0), -1, 1) : undefined;
  const safeTelegraph =
    zone.telegraphProgress !== undefined
      ? clamp(safeFinite(zone.telegraphProgress, 0.5), 0, 1)
      : undefined;

  const needsClone =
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

  const safeZone: PackedZone = needsClone
    ? {
        ...zone,
        x: safeX,
        y: safeY,
        radius: safeRadius,
        ttl: safeTtl,
        w,
        h,
        ...(zone.rotation !== undefined ? { rotation: safeRotation } : {}),
        ...(safeDirX !== undefined ? { dirX: safeDirX } : {}),
        ...(safeDirY !== undefined ? { dirY: safeDirY } : {}),
        ...(safeTelegraph !== undefined ? { telegraphProgress: safeTelegraph } : {}),
      }
    : zone;

  ctx.save();
  try {
    ctx.translate(safeX, safeY);
    if (Math.abs(safeRotation) > 0.0005) {
      ctx.rotate(safeRotation);
    }

    if (phase === 'telegraph') {
      drawZoneTelegraph(ctx, safeZone, w, h, isRectShape, maxFillAlpha, maxStrokeAlpha, time);
    } else {
      const zctx: ZoneSilhouetteContext = {
        zone: safeZone,
        w,
        h,
        hw: w * 0.5,
        hh: h * 0.5,
        r: safeZone.radius,
        isRectShape,
        maxFillAlpha,
        maxStrokeAlpha,
        time,
      };
      ZONE_SILHOUETTE_DRAWERS[visualKind](ctx, zctx);
    }

    // Suppress built-in engine/map uppercase zone captions (e.g. "BLOSSOM TYPHOON"); keep custom mod zone labels
    const isBuiltInZone = safeZone.ownerModId === '__engine__' || safeZone.ownerModId === '__map__';
    const caption = isBuiltInZone ? null : resolveCaption(safeZone.label, safeZone.labelZh, locale);
    if (caption) {
      if (Math.abs(safeRotation) > 0.0005) {
        ctx.rotate(-safeRotation);
      }
      const yOff = -(isRectShape ? h * 0.5 : safeRadius) - 14;
      drawCaptionPill(ctx, caption, yOff, safeZone.color || CANVAS_GOLD, ZONE_MAX_ALPHA);
    }
  } finally {
    ctx.restore();
  }
}
