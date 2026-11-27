import type { PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import type { BeltPlaneSpec } from '../arena/types.js';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import { drawOrganicStoneMasonryBody } from './platformLedgeTile.js';
import { drawOrCacheStaticPlatformSprite } from './platformSpriteCache.js';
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
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.roundRect(x - 5, -hh - 2, 10, deckH + 4, 3);
  ctx.fill();
  ctx.fillStyle = '#9E7F53';
  ctx.fillRect(x - 4, 0, 8, hh + 1);
  ctx.beginPath();
  ctx.roundRect(x - 5, -hh - 2, 10, deckH + 4, 3);
  ctx.stroke();

  // Diagonal rope strand wraps
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - 4, -hh + 3);
  ctx.lineTo(x + 4, -hh + 6);
  ctx.moveTo(x - 4, 0);
  ctx.lineTo(x + 4, 3);
  ctx.moveTo(x - 4, hh - 4);
  ctx.lineTo(x + 4, hh - 1);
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
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    for (const sx of [-1, 1] as const) {
      ctx.beginPath();
      ctx.roundRect(sx * (hw - 12) - 4, hh - 2, 8, 9, 2.5);
      ctx.fill();
      ctx.stroke();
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
    ctx.fillStyle = '#7E8591';
    ctx.fillRect(-hw + 3, -hh + 1.5, plat.w - 6, 3);
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.45)';
    ctx.lineWidth = 1.5;
    for (let x = -hw + 14; x < hw - 8; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, -hh + 4);
      ctx.lineTo(x + 8, hh - 2);
      ctx.stroke();
    }
  } else if (material === 'wood' || isWoodBridge) {
    // Clean warm 2D side-view wooden plank bridge (#8A6845 top, #684B2F shadow bevel)
    ctx.fillStyle = '#8A6845';
    ctx.fillRect(-hw, -hh, plat.w, deckH);
    ctx.fillStyle = '#684B2F';
    ctx.fillRect(-hw, hh * 0.08, plat.w, hh * 0.92);
    ctx.fillStyle = '#A68158';
    ctx.fillRect(-hw + 4, -hh + 1.5, plat.w - 8, 3.2);

    // Individual plank joints & iron rivets (1.5px #181412)
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.5;
    for (let x = -hw + 30; x < hw - 16; x += 34) {
      ctx.beginPath();
      ctx.moveTo(x, -hh);
      ctx.lineTo(x, hh);
      ctx.stroke();

      ctx.fillStyle = '#3C3A3E';
      ctx.beginPath();
      ctx.arc(x - 7, -hh + 5.5, 2, 0, Math.PI * 2);
      ctx.arc(x + 7, -hh + 5.5, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    drawOrganicStoneMasonryBody(ctx, hw, hh, plat.w, deckH, theme);
  }
  ctx.restore();

  // Crisp 2.6px #181412 outer contour (ZERO yellow dashed pit/bridge lines!)
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, deckH, Math.min(6, hh * 0.7));
  ctx.stroke();

  // Lashed rope bindings on wooden plank bridge ends
  if (
    material === 'wood' ||
    (isWoodBridge && material !== 'steel' && material !== 'glass' && material !== 'crystal')
  ) {
    drawLashedRopeBinding(ctx, -hw + 12, hh, deckH);
    drawLashedRopeBinding(ctx, hw - 12, hh, deckH);
  }
}

/**
 * Grounds elevated pass-through ledges in belt-scroll stages as clean biome-matched wooden
 * palisade watch-scaffolds anchored down into the horizon line instead of awkward floating logs.
 */
export function drawBeltScrollScaffoldSupports(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  theme: MapVisualTheme,
  beltPlane: BeltPlaneSpec,
): void {
  const horizonY = beltPlane.groundY + beltPlane.minZ - 12;
  const legBottomLocalY = horizonY - plat.y + 8;
  if (legBottomLocalY <= plat.h * 0.5 + 4) return;

  const hw = plat.w * 0.5;
  const hh = Math.max(7, plat.h * 0.5);
  const legInset = Math.min(22, hw * 0.35);
  const legW = 10;
  const legH = Math.min(180, legBottomLocalY - hh + 4);
  const postColor = theme.themeStyle === 'foundry' ? '#52433A' : '#6F5438';
  const postShade = theme.themeStyle === 'foundry' ? '#3A2F29' : '#523C27';

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Diagonal timber X-brace between scaffold posts
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-hw + legInset, hh + 4);
  ctx.lineTo(hw - legInset, hh + legH - 6);
  ctx.moveTo(hw - legInset, hh + 4);
  ctx.lineTo(-hw + legInset, hh + legH - 6);
  ctx.stroke();
  ctx.strokeStyle = postShade;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Left & right vertical palisade timber legs
  for (const sx of [-1, 1] as const) {
    const lx = sx * (hw - legInset) - legW * 0.5;
    ctx.fillStyle = postColor;
    ctx.fillRect(lx, hh - 2, legW, legH);
    ctx.fillStyle = postShade;
    ctx.fillRect(lx + legW * 0.55, hh - 2, legW * 0.45, legH);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(lx, hh - 2, legW, legH);
  }
  ctx.restore();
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
