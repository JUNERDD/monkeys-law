import { clamp } from '@monkeys-law/shared';
import type {
  ConservedEpochState,
  PackedPlayer,
  TownCycleLayer,
  WalkableTownStageDef,
} from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CEL_INK } from '../arenaTheme.js';
import {
  CelSpriteLruCache,
  quantizeEntityRasterScale,
  resolveCelContextScale,
} from '../celSpriteCacheUtils.js';
import {
  TOWN_BACKDROP_H,
  TOWN_CHUNK_W,
  TOWN_PALETTES,
  drawCutawayInterior,
  drawWayfarerVessel,
  getFacadeFill,
  paintTownBackdropChunk,
} from './townArchitecturePainters.js';

export const TOWN_CUTAWAY_FADE_MS = 180;
export const TOWN_CUTAWAY_MIN_ALPHA = 0.12;

const townBackdropLru = new CelSpriteLruCache(18, 'town-backdrop-chunks');

export function clearTownBackdropCache(ctx?: CanvasRenderingContext2D): void {
  townBackdropLru.clear(ctx);
}

export function getTownBackdropCacheSize(ctx?: CanvasRenderingContext2D): number {
  return townBackdropLru.size(ctx);
}

export function resolveTownCycleLayer(epochState?: ConservedEpochState): TownCycleLayer {
  const cycle = epochState?.cycle;
  if (cycle === 'convergence_act5') return 'act5_convergence';
  if (cycle === 'chronicle_2') return 'cycle2_crisis';
  return 'cycle1_veiled';
}

/**
 * Tracks per-zone smooth 180ms cutaway fade alphas (`1.0 -> 0.12` on entry, `0.12 -> 1.0` on exit)
 * with zero per-frame allocations.
 */
export class TownCutawayState {
  private readonly alphas = new Map<string, number>();

  reset(): void {
    this.alphas.clear();
  }

  step(town: WalkableTownStageDef, localPlayer: PackedPlayer | null, dtSec: number): void {
    const safeDt = clamp(dtSec, 0, 0.05);
    const stepDelta = (1 - TOWN_CUTAWAY_MIN_ALPHA) * (safeDt / (TOWN_CUTAWAY_FADE_MS * 0.001));
    const px = localPlayer?.x ?? Number.NaN;
    const py = localPlayer ? localPlayer.y + (localPlayer.z ?? 0) : Number.NaN;

    for (let i = 0; i < town.cutaways.length; i++) {
      const zone = town.cutaways[i]!;
      const cur = this.alphas.get(zone.id) ?? 1;
      const inside =
        Number.isFinite(px) &&
        px >= zone.x &&
        px <= zone.x + zone.width &&
        py >= zone.y - 30 &&
        py <= zone.y + zone.height + 60;
      const target = inside ? TOWN_CUTAWAY_MIN_ALPHA : 1;
      const next =
        cur < target ? Math.min(target, cur + stepDelta) : Math.max(target, cur - stepDelta);
      this.alphas.set(zone.id, next);
    }
  }

  getAlpha(zoneId: string): number {
    return this.alphas.get(zoneId) ?? 1;
  }
}

/**
 * Draws pre-baked OffscreenCanvas town architecture chunks, Guild vessel, and cutaway interiors
 * BEHIND actors & interactive props.
 */
export function drawWalkableTownBackdrop(
  ctx: CanvasRenderingContext2D,
  town: WalkableTownStageDef,
  cycleLayer: TownCycleLayer,
  viewport: WorldBounds | undefined,
  maxSpriteScale = 2,
): void {
  const roadTop = town.groundY + town.minZ - 12;
  const wallTop = roadTop - TOWN_BACKDROP_H + 14;
  const left = viewport ? Math.max(0, Math.floor(viewport.left / TOWN_CHUNK_W) * TOWN_CHUNK_W) : 0;
  const right = viewport
    ? Math.min(
        town.stageWidth + TOWN_CHUNK_W,
        Math.ceil(viewport.right / TOWN_CHUNK_W) * TOWN_CHUNK_W,
      )
    : town.stageWidth;

  const rawScale = resolveCelContextScale(ctx);
  const rasterScale = quantizeEntityRasterScale(
    rawScale,
    TOWN_CHUNK_W,
    TOWN_BACKDROP_H,
    maxSpriteScale,
  );

  const startIdx = Math.max(0, Math.floor(left / TOWN_CHUNK_W));
  const endIdx = Math.max(startIdx + 1, Math.ceil(right / TOWN_CHUNK_W));

  for (let idx = startIdx; idx < endIdx; idx++) {
    const key = `town:${town.townId}:${cycleLayer}:${idx & 1}@${rasterScale}`;
    const sprite = townBackdropLru.getOrBake(
      ctx,
      key,
      {
        width: TOWN_CHUNK_W,
        height: TOWN_BACKDROP_H,
        originX: 0,
        originY: 0,
        rasterScale,
      },
      (offCtx) => paintTownBackdropChunk(offCtx, town, cycleLayer, idx & 1),
    );
    const drawX = idx * TOWN_CHUNK_W;
    if (sprite && typeof ctx.drawImage === 'function') {
      ctx.drawImage(sprite.surface, drawX, wallTop, TOWN_CHUNK_W + 1, TOWN_BACKDROP_H);
    } else {
      ctx.save();
      ctx.translate(drawX, wallTop);
      paintTownBackdropChunk(ctx, town, cycleLayer, idx & 1);
      ctx.restore();
    }
  }

  drawWayfarerVessel(ctx, town, TOWN_PALETTES[town.townId]);

  for (let i = 0; i < town.cutaways.length; i++) {
    const zone = town.cutaways[i]!;
    if (viewport && (zone.x + zone.width < viewport.left || zone.x > viewport.right)) continue;
    drawCutawayInterior(ctx, zone, roadTop + 8);
  }
}

/**
 * Draws exterior cutaway facades IN FRONT of interior actors/props, smoothly fading from
 * `1.0 -> 0.12` over 180ms when the local hero walks inside.
 */
export function drawWalkableTownCutawayFacades(
  ctx: CanvasRenderingContext2D,
  town: WalkableTownStageDef,
  cutaways: TownCutawayState,
  viewport: WorldBounds | undefined,
): void {
  const roadTop = town.groundY + town.minZ - 4;
  for (let i = 0; i < town.cutaways.length; i++) {
    const zone = town.cutaways[i]!;
    if (viewport && (zone.x + zone.width < viewport.left || zone.x > viewport.right)) continue;
    const alpha = cutaways.getAlpha(zone.id);
    const topY = roadTop - zone.height;
    const [wallCol, roofCol] = getFacadeFill(zone.facadeStyle);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.0;
    ctx.lineJoin = 'round';
    ctx.fillStyle = wallCol;
    ctx.fillRect(zone.x, topY, zone.width, zone.height);
    ctx.strokeRect(zone.x, topY, zone.width, zone.height);
    ctx.fillStyle = '#FDE68A';
    ctx.fillRect(zone.x + zone.width * 0.44, topY + zone.height - 64, 48, 64);
    ctx.strokeRect(zone.x + zone.width * 0.44, topY + zone.height - 64, 48, 64);
    ctx.fillStyle = roofCol;
    ctx.beginPath();
    ctx.moveTo(zone.x - 16, topY + 6);
    ctx.lineTo(zone.x + zone.width * 0.5, topY - 34);
    ctx.lineTo(zone.x + zone.width + 16, topY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
