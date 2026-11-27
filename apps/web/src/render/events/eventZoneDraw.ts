import { ZONE_MAX_ALPHA, clamp } from '@monkeys-law/shared';
import type { PackedZone, ZoneVisualKind } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CANVAS_GOLD } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { traceRegularPolygon } from '../canvasShapes.js';
import {
  EMPTY_LINE_DASH,
  drawCaptionPill,
  resolveCaption,
  safeFinite,
  safePositiveDim,
} from './eventCommon.js';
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

const ZONE_TELEGRAPH_DASH: number[] = [12, 8];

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
  ctx.setLineDash(ZONE_TELEGRAPH_DASH);
  ctx.lineDashOffset = -time * 42;
  if (isRectShape) {
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h, 10);
    ctx.stroke();
  } else {
    traceRegularPolygon(ctx, 8, zone.radius, Math.PI / 8);
    ctx.stroke();
  }
  ctx.setLineDash(EMPTY_LINE_DASH);
}

/**
 * Draws any Arena Event or Mod Zone using bespoke cel silhouettes with zero per-frame
 * context/clone allocations while strictly respecting `globalAlpha <= ZONE_MAX_ALPHA` (`0.42`).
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

  ctx.save();
  try {
    ctx.translate(safeX, safeY);
    if (Math.abs(safeRotation) > 0.0005) {
      ctx.rotate(safeRotation);
    }

    if (phase === 'telegraph') {
      drawZoneTelegraph(ctx, safeZone, w, h, isRectShape, maxFillAlpha, maxStrokeAlpha, time);
    } else {
      scratchZoneCtx.zone = safeZone;
      scratchZoneCtx.w = w;
      scratchZoneCtx.h = h;
      scratchZoneCtx.hw = w * 0.5;
      scratchZoneCtx.hh = h * 0.5;
      scratchZoneCtx.r = safeZone.radius;
      scratchZoneCtx.isRectShape = isRectShape;
      scratchZoneCtx.maxFillAlpha = maxFillAlpha;
      scratchZoneCtx.maxStrokeAlpha = maxStrokeAlpha;
      scratchZoneCtx.time = time;
      ZONE_SILHOUETTE_DRAWERS[visualKind](ctx, scratchZoneCtx as ZoneSilhouetteContext);
    }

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
