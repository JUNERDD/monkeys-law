import type { PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import {
  drawCelHighlightRim,
  drawCelInkHatching,
  drawCelMetalBevel,
  drawCelRivetRow,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import { drawCompactHpBar, drawFractureCracks } from './platformCommon.js';
import { drawOrCacheDynamicPlatformSprite } from './platformSpriteCache.js';

export { drawBumperPlatform, drawSpringPlatform } from './platformDynamicBounce.js';

function bakeMovingPlatformChassis(
  ctx: CanvasRenderingContext2D,
  w: number,
  hh: number,
  theme: MapVisualTheme,
): void {
  const hw = w * 0.5;

  // Dual bolted steel thruster nozzle housings below deck
  for (const offset of [-hw * 0.52, hw * 0.52]) {
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(offset - 9, hh - 2);
    ctx.lineTo(offset + 9, hh - 2);
    ctx.lineTo(offset + 11.5, hh + 6);
    ctx.lineTo(offset - 11.5, hh + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.fillRect(offset + 1, hh - 1, 8.5, 6.5);
    strokeCelContour(ctx, 2.2);
  }

  ctx.fillStyle = theme.movingBody;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, w, hh * 2, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(24, 20, 18, 0.2)';
  ctx.fillRect(-hw + 2, 0, w - 4, hh - 1);
  drawCelMetalBevel(
    ctx,
    -hw + 2,
    -hh,
    w - 4,
    hh * 2,
    'rgba(255,253,245,0.34)',
    'rgba(24,20,18,0.22)',
    2.4,
  );

  ctx.fillStyle = theme.movingGlow;
  ctx.beginPath();
  ctx.roundRect(-hw + 5, -hh + 2.5, w - 10, 4, 2);
  ctx.fill();
  drawCelRivetRow(
    ctx,
    -hw + 12,
    hh * 0.42,
    hw - 12,
    hh * 0.42,
    Math.max(3, Math.round(w / 46)),
    1.6,
    '#CBD5E1',
  );

  ctx.beginPath();
  ctx.roundRect(-hw, -hh, w, hh * 2, 7);
  strokeCelContour(ctx, 2.8);
}

export function drawMovingPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  theme: MapVisualTheme,
  time: number,
  pixelScale?: number,
  maxSpriteScale?: number,
): void {
  const hw = plat.w * 0.5;
  const hh = Math.max(8, plat.h * 0.5);
  const w = Math.round(plat.w);
  const flameH = 9 + Math.sin(time * 22) * 3.5;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const offset of [-hw * 0.52, hw * 0.52]) {
    ctx.fillStyle = theme.movingGlow;
    ctx.beginPath();
    ctx.moveTo(offset - 7.5, hh + 5);
    ctx.lineTo(offset + 7.5, hh + 5);
    ctx.lineTo(offset, hh + 6 + flameH);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 1.9);

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(offset - 3.5, hh + 5.5);
    ctx.lineTo(offset + 3.5, hh + 5.5);
    ctx.lineTo(offset, hh + 5 + flameH * 0.55);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const padX = 12;
  const padTop = 10;
  const padBottom = 16;
  const key = `dyn:moving:${theme.id}:${w}x${Math.round(hh * 2)}`;
  const cached = drawOrCacheDynamicPlatformSprite(
    ctx,
    key,
    w + padX * 2,
    hh * 2 + padTop + padBottom,
    w * 0.5 + padX,
    hh + padTop,
    (targetCtx) => bakeMovingPlatformChassis(targetCtx, w, hh, theme),
    pixelScale,
    maxSpriteScale,
  );
  if (!cached) {
    ctx.save();
    bakeMovingPlatformChassis(ctx, plat.w, hh, theme);
    ctx.restore();
  }
}

function drawGearedRoller(ctx: CanvasRenderingContext2D, rx: number, rad: number): void {
  ctx.fillStyle = '#64748B';
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const rr = i % 2 === 0 ? rad * 1.16 : rad * 0.86;
    if (i === 0) ctx.moveTo(rx + Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(rx + Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 1.8);

  ctx.fillStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.arc(rx, 0, Math.max(2.2, rad * 0.42), 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 1.4);
}

function bakeConveyorChassis(
  ctx: CanvasRenderingContext2D,
  w: number,
  hh: number,
  theme: MapVisualTheme,
): void {
  const hw = w * 0.5;
  ctx.fillStyle = theme.conveyorDeck;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, w, hh * 2, hh);
  ctx.fill();
  ctx.fillStyle = 'rgba(24, 20, 18, 0.24)';
  ctx.fillRect(-hw + hh * 0.6, 1, Math.max(4, w - hh * 1.2), hh - 2);
  drawCelHighlightRim(
    ctx,
    -hw + hh * 0.8,
    -hh + 1.5,
    Math.max(4, w - hh * 1.6),
    2.5,
    1.2,
    'rgba(255,255,255,0.22)',
  );

  ctx.strokeStyle = 'rgba(24, 20, 18, 0.48)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-hw + hh * 1.35, -hh + 3, Math.max(4, w - hh * 2.7), hh * 2 - 6, 3);
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(-hw, -hh, w, hh * 2, hh);
  strokeCelContour(ctx, 2.8);

  const rollerR = Math.max(4.5, hh * 0.46);
  drawGearedRoller(ctx, -hw + hh, rollerR);
  drawGearedRoller(ctx, hw - hh, rollerR);
}

export function drawConveyorPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  theme: MapVisualTheme,
  time: number,
  pixelScale?: number,
  maxSpriteScale?: number,
): void {
  const hw = plat.w * 0.5;
  const hh = Math.max(9, plat.h * 0.5);
  const w = Math.round(plat.w);
  const speed = plat.conveyorSpeed ?? 120;
  const dir = speed >= 0 ? 1 : -1;

  const pad = 12;
  const key = `dyn:conveyor:${theme.id}:${w}x${Math.round(hh * 2)}`;
  const cached = drawOrCacheDynamicPlatformSprite(
    ctx,
    key,
    w + pad * 2,
    hh * 2 + pad * 2,
    w * 0.5 + pad,
    hh + pad,
    (targetCtx) => bakeConveyorChassis(targetCtx, w, hh, theme),
    pixelScale,
    maxSpriteScale,
  );
  if (!cached) {
    ctx.save();
    bakeConveyorChassis(ctx, plat.w, hh, theme);
    ctx.restore();
  }

  const minX = -hw + hh * 1.55;
  const maxX = hw - hh * 1.55;
  if (maxX <= minX + 4) return;
  const spacing = 22;
  const shift = (((time * speed * 0.75) % spacing) + spacing) % spacing;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = CEL_INK;
  for (let x = minX + (shift % 14); x <= maxX; x += 14) {
    ctx.fillRect(x - 2, -hh - 1.5, 4.5, 2.8);
  }
  ctx.strokeStyle = theme.conveyorArrow;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let x = minX + shift; x <= maxX; x += spacing) {
    ctx.moveTo(x - dir * 4.5, -hh * 0.42);
    ctx.lineTo(x + dir * 4, 0);
    ctx.lineTo(x - dir * 4.5, hh * 0.42);
  }
  ctx.stroke();
  ctx.restore();
}

function bakeCrumblingDeck(
  ctx: CanvasRenderingContext2D,
  w: number,
  hh: number,
  material: PlatformMaterial,
  theme: MapVisualTheme,
  damageBucket: 0 | 1 | 2,
  isCrackedState: boolean,
): void {
  const hw = w * 0.5;
  const deckH = hh * 2;

  ctx.fillStyle = isCrackedState || damageBucket === 2 ? '#8C4C32' : theme.crumblingDeck;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, w, deckH, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(24, 20, 18, 0.2)';
  ctx.fillRect(-hw + 2, 0, w - 4, hh - 1);
  drawCelInkHatching(ctx, -hw + 4, 1, w - 8, hh - 2, 7, 0.85, 'rgba(24,20,18,0.24)');
  drawCelHighlightRim(ctx, -hw + 4, -hh + 1.5, w - 8, 2.6, 1.2, 'rgba(255,250,235,0.28)');

  ctx.strokeStyle = 'rgba(24, 20, 18, 0.48)';
  ctx.lineWidth = 1.6;
  for (let x = -hw + 20; x < hw - 10; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, -hh + 3);
    ctx.lineTo(x - 2, hh - 3);
    ctx.stroke();
  }

  if (damageBucket > 0 || isCrackedState) {
    drawFractureCracks(
      ctx,
      w,
      deckH,
      damageBucket === 2 ? 0.82 : 0.55,
      material === 'glass' || material === 'crystal',
    );
  }

  ctx.beginPath();
  ctx.roundRect(-hw, -hh, w, deckH, 6);
  strokeCelContour(ctx, 2.8);
}

export function drawCrumblingPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  material: PlatformMaterial,
  theme: MapVisualTheme,
  damageRatio: number,
  pixelScale?: number,
  maxSpriteScale?: number,
): void {
  const hh = Math.max(8, plat.h * 0.5);
  const w = Math.round(plat.w);
  const isCracked = plat.state === 'cracked';
  const damageBucket: 0 | 1 | 2 = damageRatio >= 0.65 ? 2 : isCracked || damageRatio > 0.2 ? 1 : 0;
  const pad = 10;
  const key = `dyn:crumble:${theme.id}:${material}:${isCracked ? 'c' : 'i'}:d${damageBucket}:${w}x${Math.round(hh * 2)}`;

  const cached = drawOrCacheDynamicPlatformSprite(
    ctx,
    key,
    w + pad * 2,
    hh * 2 + pad * 2,
    w * 0.5 + pad,
    hh + pad,
    (targetCtx) => bakeCrumblingDeck(targetCtx, w, hh, material, theme, damageBucket, isCracked),
    pixelScale,
    maxSpriteScale,
  );
  if (!cached) {
    ctx.save();
    bakeCrumblingDeck(ctx, plat.w, hh, material, theme, damageBucket, isCracked);
    ctx.restore();
  }

  if (plat.hp !== undefined && plat.maxHp !== undefined && plat.hp < plat.maxHp) {
    drawCompactHpBar(ctx, plat.w, hh * 2, plat.hp / plat.maxHp);
  }
}
