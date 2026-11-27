import type { PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import type { BeltPlaneSpec } from '../arena/types.js';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import {
  drawCelHighlightRim,
  drawCelInkHatching,
  drawCelRivetRow,
  drawCelWoodGrain,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import { drawOrganicStoneMasonryBody } from './platformLedgeTile.js';
import {
  drawOrCacheDynamicPlatformSprite,
  drawOrCacheStaticPlatformSprite,
} from './platformSpriteCache.js';
import { drawNeonGlassCornerLeds, drawNeonGlassFill } from './platformUndersides.js';

export interface SpecialPlatformCacheParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly plat: PackedPlatform;
  readonly material: PlatformMaterial;
  readonly theme: MapVisualTheme;
  readonly time: number;
  readonly overlayH: number;
  readonly padBottom: number;
  readonly pixelScale?: number;
  readonly maxScale?: number;
  readonly enableLiveOverlays: boolean;
  readonly renderBody: (targetCtx: CanvasRenderingContext2D, includeNeonLeds: boolean) => void;
}

export function drawCachedSpecialPlatform(p: SpecialPlatformCacheParams): boolean {
  const isNeon = p.material === 'glass' || p.material === 'crystal';
  const includeCachedLeds = !(p.enableLiveOverlays && isNeon);
  const drewCached = drawOrCacheStaticPlatformSprite(
    p.ctx,
    p.plat,
    p.material,
    p.theme,
    (targetCtx) => p.renderBody(targetCtx, includeCachedLeds),
    p.pixelScale,
    {
      maxScale: p.maxScale,
      padBottom: p.padBottom,
      ...(isNeon && !p.enableLiveOverlays ? { cacheVariant: 'static' } : {}),
    },
  );
  if (drewCached && p.enableLiveOverlays && isNeon) {
    drawNeonGlassCornerLeds(p.ctx, p.plat.w, p.overlayH, p.material === 'crystal', p.theme, p.time);
  }
  return drewCached;
}

function drawLashedRopeBinding(
  ctx: CanvasRenderingContext2D,
  x: number,
  hh: number,
  deckH: number,
): void {
  ctx.fillStyle = '#C8A878';
  ctx.beginPath();
  ctx.roundRect(x - 5.5, -hh - 2, 11, deckH + 4, 3);
  ctx.fill();
  ctx.fillStyle = '#9E7F53';
  ctx.fillRect(x - 4.5, 0, 9, hh + 1);
  ctx.beginPath();
  ctx.roundRect(x - 5.5, -hh - 2, 11, deckH + 4, 3);
  strokeCelContour(ctx, 1.7);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - 4.5, -hh + 3);
  ctx.lineTo(x + 4.5, -hh + 6);
  ctx.moveTo(x - 4.5, 0);
  ctx.lineTo(x + 4.5, 3);
  ctx.moveTo(x - 4.5, hh - 4);
  ctx.lineTo(x + 4.5, hh - 1);
  ctx.stroke();
}

function drawPassthroughBody(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  material: PlatformMaterial,
  theme: MapVisualTheme,
  time: number,
  includeNeonLeds = true,
): void {
  const hw = plat.w * 0.5;
  const hh = Math.max(7, plat.h * 0.5);
  const deckH = hh * 2;
  const tag = plat.styleTag;
  const isWoodBridge =
    material === 'wood' || tag === 'bridge' || tag === 'balcony' || tag === 'catwalk';

  // End timber corbel pegs for wooden plank bridges
  if (isWoodBridge && material !== 'steel' && material !== 'glass' && material !== 'crystal') {
    ctx.fillStyle = '#684B2F';
    for (const sx of [-1, 1] as const) {
      ctx.beginPath();
      ctx.roundRect(sx * (hw - 12) - 4, hh - 2, 8, 9, 2.5);
      ctx.fill();
      strokeCelContour(ctx, 2.4);
    }
  }

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, deckH, Math.min(6, hh * 0.7));
  ctx.clip();

  if (material === 'glass' || material === 'crystal') {
    drawNeonGlassFill(ctx, plat.w, deckH, material === 'crystal', theme, time, includeNeonLeds);
  } else if (material === 'steel') {
    ctx.fillStyle = '#5E646E';
    ctx.fillRect(-hw, -hh, plat.w, deckH);
    ctx.fillStyle = '#434852';
    ctx.fillRect(-hw, 0, plat.w, hh);
    drawCelHighlightRim(ctx, -hw + 3, -hh + 1.5, plat.w - 6, 3, 1.5, '#8F96A3');
    // Diamond-plate catwalk tread hatching + bolted end flanges
    drawCelInkHatching(
      ctx,
      -hw + 4,
      -hh + 3,
      plat.w - 8,
      deckH - 5,
      9,
      0.9,
      'rgba(255,255,255,0.16)',
      1.2,
    );
    drawCelInkHatching(
      ctx,
      -hw + 4,
      -hh + 3,
      plat.w - 8,
      deckH - 5,
      9,
      -0.9,
      'rgba(24,20,18,0.28)',
      1.2,
    );
    const rivetCount = Math.max(2, Math.round(plat.w / 32));
    drawCelRivetRow(ctx, -hw + 12, 0, hw - 12, 0, rivetCount, 1.6, '#CBD5E1');
  } else if (material === 'wood' || isWoodBridge) {
    ctx.fillStyle = '#8C6A46';
    ctx.fillRect(-hw, -hh, plat.w, deckH);
    ctx.fillStyle = '#684B2F';
    ctx.fillRect(-hw, hh * 0.08, plat.w, hh * 0.92);
    drawCelHighlightRim(ctx, -hw + 4, -hh + 1.5, plat.w - 8, 3.2, 1.5, '#B28B60');
    drawCelWoodGrain(ctx, -hw + 10, -hh + 3, plat.w - 20, deckH - 6, 2, true);

    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.5;
    for (let x = -hw + 30; x < hw - 16; x += 34) {
      ctx.beginPath();
      ctx.moveTo(x, -hh);
      ctx.lineTo(x, hh);
      ctx.stroke();
      drawCelRivetRow(ctx, x - 6, -hh + 5.5, x + 6, -hh + 5.5, 2, 1.6, '#64748B');
    }
  } else {
    drawOrganicStoneMasonryBody(ctx, hw, hh, plat.w, deckH, theme);
  }
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, deckH, Math.min(6, hh * 0.7));
  strokeCelContour(ctx, 2.6);

  if (
    material === 'wood' ||
    (isWoodBridge && material !== 'steel' && material !== 'glass' && material !== 'crystal')
  ) {
    drawLashedRopeBinding(ctx, -hw + 12, hh, deckH);
    drawLashedRopeBinding(ctx, hw - 12, hh, deckH);
  }
}

function bakeBeltScrollScaffoldSupports(
  ctx: CanvasRenderingContext2D,
  w: number,
  hh: number,
  legH: number,
  themeStyle: string,
): void {
  const hw = w * 0.5;
  const legInset = Math.min(22, hw * 0.35);
  const legW = 10.5;
  const postColor = themeStyle === 'foundry' ? '#52433A' : '#73563A';
  const postShade = themeStyle === 'foundry' ? '#3A2F29' : '#523C27';

  // Diagonal timber X-brace between scaffold posts
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 7.2;
  ctx.beginPath();
  ctx.moveTo(-hw + legInset, hh + 4);
  ctx.lineTo(hw - legInset, hh + legH - 6);
  ctx.moveTo(hw - legInset, hh + 4);
  ctx.lineTo(-hw + legInset, hh + legH - 6);
  ctx.stroke();
  ctx.strokeStyle = postShade;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Iron bolt plate at X-brace center
  const cx = 0;
  const cy = hh + legH * 0.48;
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.roundRect(cx - 5, cy - 5, 10, 10, 2);
  ctx.fill();
  strokeCelContour(ctx, 1.6);
  drawCelRivetRow(ctx, cx, cy, cx, cy, 1, 1.5, '#CBD5E1');

  // Left & right vertical palisade timber legs with rivets
  for (const sx of [-1, 1] as const) {
    const lx = sx * (hw - legInset) - legW * 0.5;
    ctx.fillStyle = postColor;
    ctx.fillRect(lx, hh - 2, legW, legH);
    ctx.fillStyle = postShade;
    ctx.fillRect(lx + legW * 0.55, hh - 2, legW * 0.45, legH);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(lx, hh - 2, legW, legH);
    drawCelRivetRow(
      ctx,
      lx + legW * 0.5,
      hh + 6,
      lx + legW * 0.5,
      hh + legH - 8,
      2,
      1.5,
      '#94A3B8',
    );
  }
}

/**
 * Grounds elevated pass-through ledges in belt-scroll stages as pre-baked HiDPI wooden
 * palisade watch-scaffolds anchored down into the horizon line.
 */
export function drawBeltScrollScaffoldSupports(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  theme: MapVisualTheme,
  beltPlane: BeltPlaneSpec,
  pixelScale?: number,
  maxSpriteScale?: number,
): void {
  const horizonY = beltPlane.groundY + beltPlane.minZ - 12;
  const legBottomLocalY = horizonY - plat.y + 8;
  if (legBottomLocalY <= plat.h * 0.5 + 4) return;

  const hh = Math.max(7, plat.h * 0.5);
  const legH = Math.round(Math.min(180, legBottomLocalY - hh + 4));
  const w = Math.round(plat.w);
  const padX = 12;
  const cw = w + padX * 2;
  const ch = Math.ceil(hh + legH + 14);
  const key = `scaffold:${theme.themeStyle}:${w}x${legH}:${Math.round(hh)}`;

  const cached = drawOrCacheDynamicPlatformSprite(
    ctx,
    key,
    cw,
    ch,
    w * 0.5 + padX,
    6,
    (targetCtx) => bakeBeltScrollScaffoldSupports(targetCtx, w, hh, legH, theme.themeStyle),
    pixelScale,
    maxSpriteScale,
  );
  if (!cached) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    bakeBeltScrollScaffoldSupports(ctx, plat.w, hh, legH, theme.themeStyle);
    ctx.restore();
  }
}

export function drawPassthroughArchitecturalPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  material: PlatformMaterial,
  theme: MapVisualTheme,
  time: number,
  pixelScale?: number,
  maxSpriteScale?: number,
  enableLiveOverlays = true,
): void {
  const cached = drawCachedSpecialPlatform({
    ctx,
    plat,
    material,
    theme,
    time,
    overlayH: Math.max(7, plat.h * 0.5) * 2,
    padBottom: 18,
    pixelScale,
    maxScale: maxSpriteScale,
    enableLiveOverlays,
    renderBody: (c, leds) => drawPassthroughBody(c, plat, material, theme, 0, leds),
  });
  if (!cached) {
    drawPassthroughBody(ctx, plat, material, theme, time, true);
  }
}
