import type { PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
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
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.52)';
    ctx.lineWidth = 1.6;
    for (let x = -hw + 22; x < hw - 10; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, -hh);
      ctx.lineTo(x, hh);
      ctx.stroke();
    }
    ctx.fillStyle = '#B48D62';
    ctx.fillRect(-hw + 4, -hh + 1.5, plat.w - 8, 3);
  } else if (material === 'steel') {
    ctx.fillStyle = damageRatio > 0.45 ? '#6B4B3E' : '#585C66';
    ctx.fillRect(-hw, -hh, plat.w, deckH);
    ctx.fillStyle = '#3E414A';
    ctx.fillRect(-hw, 0, plat.w, hh);
    ctx.fillStyle = 'rgba(224, 138, 69, 0.35)';
    for (let x = -hw + 14; x < hw - 14; x += 24) {
      ctx.fillRect(x, -hh + 5, 10, Math.max(4, deckH - 10));
    }
  } else {
    ctx.fillStyle = damageRatio > 0.45 ? '#8F7B64' : theme.solidBodyStops[0];
    ctx.fillRect(-hw, -hh, plat.w, deckH);
    ctx.fillStyle = theme.solidBodyStops[1];
    ctx.fillRect(-hw, 0, plat.w, hh);
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.48)';
    ctx.lineWidth = 1.6;
    for (let x = -hw + 32; x < hw - 12; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, -hh);
      ctx.lineTo(x - 4, 0);
      ctx.lineTo(x + 3, hh);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 250, 238, 0.3)';
    ctx.fillRect(-hw + 4, -hh + 1.5, plat.w - 8, 3);
  }
  ctx.restore();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, deckH, 6);
  ctx.stroke();

  // Muted iron corner rivets (no garish yellow neon dots!)
  ctx.fillStyle = material === 'glass' ? '#9FD4E6' : '#545761';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  for (const sx of [-1, 1] as const) {
    ctx.beginPath();
    ctx.arc(sx * Math.max(4, hw - 9), 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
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
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.5)';
    ctx.lineWidth = 1.6;
    for (let y = -hh + 18; y < hh - 10; y += 22) {
      ctx.beginPath();
      ctx.moveTo(-hw + 3, y);
      ctx.lineTo(hw - 3, y);
      ctx.stroke();
    }
  } else if (material === 'wood') {
    ctx.fillStyle = '#8A6845';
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
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.45)';
    ctx.lineWidth = 1.6;
    for (let y = -hh + 20; y < hh - 8; y += 22) {
      ctx.beginPath();
      ctx.moveTo(-hw, y);
      ctx.lineTo(hw, y);
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, plat.h, 5);
  ctx.stroke();

  // Carved fracture emblem at wall center
  ctx.fillStyle = material === 'glass' ? '#9FD4E6' : '#C9A86A';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(5, 0);
  ctx.lineTo(0, 6);
  ctx.lineTo(-5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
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
