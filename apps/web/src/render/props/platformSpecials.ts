import type { PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import {
  drawCelHighlightRim,
  drawCelInkHatching,
  drawCelRivetRow,
  drawCelWoodGrain,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import {
  drawCachedSpecialPlatform,
  drawPassthroughArchitecturalPlatform,
} from './platformPassThrough.js';
import { drawNeonGlassFill } from './platformUndersides.js';

export { drawPassthroughArchitecturalPlatform };

function drawBreakableFloorBody(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  material: PlatformMaterial,
  theme: MapVisualTheme,
  time: number,
  damageRatio: number,
  includeNeonLeds = true,
): void {
  const hw = plat.w * 0.5;
  const hh = Math.max(8, plat.h * 0.5);
  const deckH = hh * 2;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, deckH, 6);
  ctx.clip();

  if (material === 'glass' || material === 'crystal') {
    drawNeonGlassFill(ctx, plat.w, deckH, material === 'crystal', theme, time, includeNeonLeds);
  } else if (material === 'wood') {
    ctx.fillStyle = damageRatio > 0.45 ? '#7A4F2C' : '#946B43';
    ctx.fillRect(-hw, -hh, plat.w, deckH);
    ctx.fillStyle = '#6B4A2B';
    ctx.fillRect(-hw, 0, plat.w, hh);
    drawCelWoodGrain(ctx, -hw + 8, -hh + 3, plat.w - 16, deckH - 6, 2, true);
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.55)';
    ctx.lineWidth = 1.6;
    for (let x = -hw + 22; x < hw - 10; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, -hh);
      ctx.lineTo(x, hh);
      ctx.stroke();
    }
    drawCelHighlightRim(ctx, -hw + 4, -hh + 1.5, plat.w - 8, 3, 1.5, '#B48D62');
  } else if (material === 'steel') {
    ctx.fillStyle = damageRatio > 0.45 ? '#6B4B3E' : '#585C66';
    ctx.fillRect(-hw, -hh, plat.w, deckH);
    ctx.fillStyle = '#3E414A';
    ctx.fillRect(-hw, 0, plat.w, hh);
    drawCelInkHatching(
      ctx,
      -hw + 4,
      -hh + 3,
      plat.w - 8,
      deckH - 6,
      10,
      0.85,
      'rgba(255,255,255,0.14)',
      1.2,
    );
    ctx.fillStyle = 'rgba(224, 138, 69, 0.38)';
    for (let x = -hw + 14; x < hw - 14; x += 24) {
      ctx.fillRect(x, -hh + 5, 10, Math.max(4, deckH - 10));
    }
    drawCelHighlightRim(ctx, -hw + 4, -hh + 1.5, plat.w - 8, 2.4, 1.2, '#94A3B8');
  } else {
    ctx.fillStyle = damageRatio > 0.45 ? '#8F7B64' : theme.solidBodyStops[0];
    ctx.fillRect(-hw, -hh, plat.w, deckH);
    ctx.fillStyle = theme.solidBodyStops[1];
    ctx.fillRect(-hw, 0, plat.w, hh);
    drawCelInkHatching(ctx, -hw + 4, 1, plat.w - 8, hh - 2, 7.5, 0.85, 'rgba(24,20,18,0.22)');
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.5)';
    ctx.lineWidth = 1.6;
    for (let x = -hw + 32; x < hw - 12; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, -hh);
      ctx.lineTo(x - 4, 0);
      ctx.lineTo(x + 3, hh);
      ctx.stroke();
    }
    drawCelHighlightRim(ctx, -hw + 4, -hh + 1.5, plat.w - 8, 3, 1.5, 'rgba(255,250,238,0.34)');
  }
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, deckH, 6);
  strokeCelContour(ctx, 2.8);

  // Forged end-cap rivets
  const rivetFill = material === 'glass' ? '#9FD4E6' : '#78808F';
  drawCelRivetRow(ctx, -Math.max(4, hw - 9), 0, Math.max(4, hw - 9), 0, 2, 2.6, rivetFill);
}

export function drawBreakableFloorPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  material: PlatformMaterial,
  theme: MapVisualTheme,
  time: number,
  damageRatio: number,
  pixelScale?: number,
  maxSpriteScale?: number,
  enableLiveOverlays = true,
): void {
  if (
    damageRatio <= 0.02 &&
    plat.state === 'intact' &&
    drawCachedSpecialPlatform({
      ctx,
      plat,
      material,
      theme,
      time,
      overlayH: Math.max(8, plat.h * 0.5) * 2,
      padBottom: 14,
      pixelScale,
      maxScale: maxSpriteScale,
      enableLiveOverlays,
      renderBody: (c, leds) => drawBreakableFloorBody(c, plat, material, theme, 0, 0, leds),
    })
  ) {
    return;
  }
  drawBreakableFloorBody(ctx, plat, material, theme, time, damageRatio, true);
}

function drawBreakableWallBody(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  material: PlatformMaterial,
  theme: MapVisualTheme,
  time: number,
  damageRatio: number,
  includeNeonLeds = true,
): void {
  const hw = plat.w * 0.5;
  const hh = plat.h * 0.5;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, plat.h, 5);
  ctx.clip();

  if (material === 'glass' || material === 'crystal') {
    drawNeonGlassFill(ctx, plat.w, plat.h, material === 'crystal', theme, time, includeNeonLeds);
  } else if (material === 'steel') {
    ctx.fillStyle = damageRatio > 0.45 ? '#6B4B3E' : '#585C66';
    ctx.fillRect(-hw, -hh, plat.w, plat.h);
    ctx.fillStyle = '#3E414A';
    ctx.fillRect(0, -hh, hw, plat.h);
    drawCelInkHatching(ctx, 1, -hh + 4, hw - 3, plat.h - 8, 8, 0.85, 'rgba(24,20,18,0.26)');
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.54)';
    ctx.lineWidth = 1.6;
    for (let y = -hh + 18; y < hh - 10; y += 22) {
      ctx.beginPath();
      ctx.moveTo(-hw + 3, y);
      ctx.lineTo(hw - 3, y);
      ctx.stroke();
    }
    drawCelRivetRow(
      ctx,
      -hw + 5,
      -hh + 10,
      -hw + 5,
      hh - 10,
      Math.max(2, Math.round(plat.h / 42)),
      1.6,
      '#94A3B8',
    );
  } else if (material === 'wood') {
    ctx.fillStyle = '#8C6A46';
    ctx.fillRect(-hw, -hh, plat.w, plat.h);
    ctx.fillStyle = '#684B2F';
    ctx.fillRect(0, -hh, hw, plat.h);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-hw, -hh);
    ctx.lineTo(hw, hh);
    ctx.moveTo(hw, -hh);
    ctx.lineTo(-hw, hh);
    ctx.stroke();
  } else {
    ctx.fillStyle = damageRatio > 0.45 ? '#8F7B64' : theme.solidBodyStops[0];
    ctx.fillRect(-hw, -hh, plat.w, plat.h);
    ctx.fillStyle = theme.solidBodyStops[1];
    ctx.fillRect(0, -hh, hw, plat.h);
    drawCelInkHatching(ctx, 1, -hh + 4, hw - 3, plat.h - 8, 7.5, 0.85, 'rgba(24,20,18,0.24)');
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.48)';
    ctx.lineWidth = 1.6;
    for (let y = -hh + 20; y < hh - 8; y += 22) {
      ctx.beginPath();
      ctx.moveTo(-hw, y);
      ctx.lineTo(hw, y);
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, plat.h, 5);
  strokeCelContour(ctx, 2.8);

  // Carved fracture diamond emblem at wall center
  ctx.fillStyle = material === 'glass' ? '#9FD4E6' : '#D4B06E';
  ctx.beginPath();
  ctx.moveTo(0, -6.5);
  ctx.lineTo(5.2, 0);
  ctx.lineTo(0, 6.5);
  ctx.lineTo(-5.2, 0);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 1.6);
}

export function drawBreakableWallPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  material: PlatformMaterial,
  theme: MapVisualTheme,
  time: number,
  damageRatio: number,
  pixelScale?: number,
  maxSpriteScale?: number,
  enableLiveOverlays = true,
): void {
  if (
    damageRatio <= 0.02 &&
    plat.state === 'intact' &&
    drawCachedSpecialPlatform({
      ctx,
      plat,
      material,
      theme,
      time,
      overlayH: plat.h,
      padBottom: 14,
      pixelScale,
      maxScale: maxSpriteScale,
      enableLiveOverlays,
      renderBody: (c, leds) => drawBreakableWallBody(c, plat, material, theme, 0, 0, leds),
    })
  ) {
    return;
  }
  drawBreakableWallBody(ctx, plat, material, theme, time, damageRatio, true);
}
