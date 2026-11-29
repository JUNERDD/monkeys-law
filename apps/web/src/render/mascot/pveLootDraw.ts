import type { PackedEntity, PveLootKind } from '@monkeys-law/shared';
import {
  fillPawStamp,
  fillSurfaceReflection,
  type SurfaceCurve,
} from '../props/materialReflection.js';
import { CEL_GROUND_SHADOW, CEL_INK, CEL_INNER_LINE, drawCelSpecularDot } from './celArtStyle.js';
import {
  drawCelHighlightRim,
  drawCelInkHatching,
  drawCelLiquidBottle,
  strokeCelContour,
} from './celDetailPrimitives.js';
import { drawArmoryDrop, drawCompanionEgg } from './relicLoot.js';
import { drawOrCachePveLootSprite } from './pveLootSpriteCache.js';

const LOOT_REFLECTIONS: Readonly<Record<PveLootKind, SurfaceCurve>> = {
  gold_coin: [-0.59, -0.24, -0.54, -0.66, 0.02, -0.73],
  gold_sack: [-0.29, 0.22, -0.27, 0.04, -0.06, 0.06],
  food_apple: [-0.56, 0.2, -0.57, -0.15, -0.26, -0.31],
  food_drumstick: [-0.67, -0.04, -0.57, -0.39, -0.19, -0.4],
  food_roast_feast: [0.18, 0.63, 0.63, 0.61, 0.92, 0.42],
  potion_heal: [-0.45, 0.35, -0.49, -0.04, -0.2, -0.28],
  titan_tonic: [-0.66, 0.46, -0.48, 0.12, -0.27, -0.43],
  companion_egg: [-0.57, -0.04, -0.5, -0.48, -0.14, -0.76],
  armory_weapon: [0, -0.09, 0.22, -0.45, 0.5, -0.87],
};

function drawRoastFeastPlatter(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.fillStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.34, s * 1.02, s * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#94A3B8';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.4, s * 0.94, s * 0.28, 0, 0.1, Math.PI - 0.1);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, s * 0.34, s * 1.02, s * 0.36, 0, 0, Math.PI * 2);
  strokeCelContour(ctx, 2.3);
  ctx.fillStyle = '#4ADE80';
  for (const sx of [-1, 1] as const) {
    ctx.beginPath();
    ctx.ellipse(sx * s * 0.64, s * 0.2, s * 0.26, s * 0.13, sx * 0.35, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 1.5);
  }
  ctx.fillStyle = '#FFFDF5';
  ctx.beginPath();
  ctx.roundRect(s * 0.3, -s * 0.18, s * 0.56, s * 0.24, 3);
  ctx.fill();
  strokeCelContour(ctx, 1.9);
  ctx.beginPath();
  ctx.arc(s * 0.84, -s * 0.14, s * 0.13, 0, Math.PI * 2);
  ctx.arc(s * 0.84, s * 0.04, s * 0.13, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 1.8);
  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.ellipse(-s * 0.08, s * 0.02, s * 0.66, s * 0.44, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9A3412';
  ctx.beginPath();
  ctx.ellipse(-s * 0.06, s * 0.14, s * 0.58, s * 0.28, -0.08, 0.1, Math.PI - 0.1);
  ctx.fill();
  ctx.strokeStyle = 'rgba(24, 20, 18, 0.48)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(-s * 0.36, -s * 0.24);
  ctx.lineTo(-s * 0.1, s * 0.12);
  ctx.moveTo(-s * 0.08, -s * 0.28);
  ctx.lineTo(s * 0.18, s * 0.08);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-s * 0.08, s * 0.02, s * 0.66, s * 0.44, -0.08, 0, Math.PI * 2);
  strokeCelContour(ctx, 2.4);
  drawCelSpecularDot(ctx, -s * 0.32, -s * 0.18, s * 0.18, s * 0.09);
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.arc(-s * 0.46, s * 0.26, s * 0.14, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 1.5);
}

function drawTitanTonicFlask(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.fillStyle = '#78350F';
  ctx.beginPath();
  ctx.roundRect(-s * 0.22, -s * 1.04, s * 0.44, s * 0.26, 2);
  ctx.fill();
  strokeCelContour(ctx, 2.1);
  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.roundRect(-s * 0.32, -s * 0.8, s * 0.64, s * 0.18, 2.5);
  ctx.fill();
  strokeCelContour(ctx, 2.1);
  const traceFlask = (): void => {
    ctx.beginPath();
    ctx.moveTo(-s * 0.24, -s * 0.64);
    ctx.lineTo(s * 0.24, -s * 0.64);
    ctx.lineTo(s * 0.8, s * 0.54);
    ctx.quadraticCurveTo(s * 0.82, s * 0.86, s * 0.48, s * 0.86);
    ctx.lineTo(-s * 0.48, s * 0.86);
    ctx.quadraticCurveTo(-s * 0.82, s * 0.86, -s * 0.8, s * 0.54);
    ctx.closePath();
  };
  ctx.fillStyle = '#FACC15';
  traceFlask();
  ctx.fill();
  ctx.fillStyle = '#DC2626';
  ctx.beginPath();
  ctx.moveTo(-s * 0.58, s * 0.1);
  ctx.lineTo(s * 0.58, s * 0.1);
  ctx.lineTo(s * 0.76, s * 0.54);
  ctx.quadraticCurveTo(s * 0.76, s * 0.8, s * 0.46, s * 0.8);
  ctx.lineTo(-s * 0.46, s * 0.8);
  ctx.quadraticCurveTo(-s * 0.76, s * 0.8, -s * 0.76, s * 0.54);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.1, s * 0.56, s * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-s * 0.2, s * 0.4, s * 0.13, 0, Math.PI * 2);
  ctx.arc(s * 0.24, s * 0.5, s * 0.1, 0, Math.PI * 2);
  ctx.fill();
  traceFlask();
  strokeCelContour(ctx, 2.4);
  drawCelHighlightRim(ctx, -s * 0.34, -s * 0.2, s * 0.14, s * 0.5, 2, 'rgba(255,255,255,0.75)');
}

function drawLootCelIcon(ctx: CanvasRenderingContext2D, kind: PveLootKind, s: number): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (kind === 'gold_coin') {
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.ellipse(s * 0.1, s * 0.04, s * 0.72, s * 0.84, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 2.3);

    ctx.fillStyle = '#FFE14D';
    ctx.beginPath();
    ctx.ellipse(-s * 0.02, 0, s * 0.7, s * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.ellipse(-s * 0.02, 0, s * 0.64, s * 0.74, 0, 0.28, Math.PI - 0.15);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-s * 0.02, 0, s * 0.7, s * 0.82, 0, 0, Math.PI * 2);
    strokeCelContour(ctx, 2.4);

    ctx.strokeStyle = 'rgba(146, 64, 14, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-s * 0.02, 0, s * 0.5, s * 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();

    // The raised rim catches light separately from the paw stamped into the coin.
    ctx.fillStyle = '#A45B22';
    fillPawStamp(ctx, -s * 0.02, s * 0.02, s * 0.42);
    drawCelSpecularDot(ctx, -s * 0.24, -s * 0.36, s * 0.12, s * 0.08);
    return;
  }

  if (kind === 'gold_sack') {
    ctx.fillStyle = '#C98A3C';
    ctx.beginPath();
    ctx.moveTo(-s * 0.24, -s * 0.42);
    ctx.lineTo(-s * 0.42, -s * 0.84);
    ctx.lineTo(-s * 0.1, -s * 0.72);
    ctx.lineTo(s * 0.08, -s * 0.88);
    ctx.lineTo(s * 0.4, -s * 0.8);
    ctx.lineTo(s * 0.24, -s * 0.42);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.2);

    const traceSack = (): void => {
      ctx.beginPath();
      ctx.moveTo(-s * 0.26, -s * 0.42);
      ctx.bezierCurveTo(-s * 0.86, -s * 0.16, -s * 0.88, s * 0.84, 0, s * 0.84);
      ctx.bezierCurveTo(s * 0.88, s * 0.84, s * 0.86, -s * 0.16, s * 0.26, -s * 0.42);
      ctx.closePath();
    };
    ctx.fillStyle = '#D99B43';
    traceSack();
    ctx.fill();
    ctx.fillStyle = '#A16207';
    ctx.beginPath();
    ctx.moveTo(s * 0.08, -s * 0.36);
    ctx.bezierCurveTo(s * 0.82, -s * 0.08, s * 0.8, s * 0.78, 0, s * 0.82);
    ctx.quadraticCurveTo(s * 0.14, s * 0.3, s * 0.08, -s * 0.36);
    ctx.closePath();
    ctx.fill();
    drawCelInkHatching(ctx, s * 0.1, s * 0.12, s * 0.44, s * 0.54, 4.5, 0.7, 'rgba(24,20,18,0.34)');
    traceSack();
    strokeCelContour(ctx, 2.4);

    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.roundRect(-s * 0.34, -s * 0.52, s * 0.68, s * 0.18, 3);
    ctx.fill();
    strokeCelContour(ctx, 1.9);
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(s * 0.26, -s * 0.44);
    ctx.lineTo(s * 0.56, -s * 0.22);
    ctx.moveTo(s * 0.24, -s * 0.4);
    ctx.lineTo(s * 0.44, -s * 0.08);
    ctx.stroke();

    ctx.fillStyle = '#FFE14D';
    ctx.beginPath();
    ctx.arc(-s * 0.1, s * 0.22, s * 0.22, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 1.5);
    drawCelSpecularDot(ctx, -s * 0.36, -s * 0.04, s * 0.16, s * 0.1);
    return;
  }

  if (kind === 'food_roast_feast') return drawRoastFeastPlatter(ctx, s);

  if (kind === 'food_drumstick') {
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.roundRect(s * 0.14, -s * 0.16, s * 0.74, s * 0.32, 3);
    ctx.fill();
    strokeCelContour(ctx, 2.2);
    ctx.beginPath();
    ctx.arc(s * 0.84, -s * 0.14, s * 0.18, 0, Math.PI * 2);
    ctx.arc(s * 0.84, s * 0.14, s * 0.18, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 2.1);

    ctx.fillStyle = '#C2621A';
    ctx.beginPath();
    ctx.ellipse(-s * 0.2, 0, s * 0.68, s * 0.52, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8A3D0B';
    ctx.beginPath();
    ctx.ellipse(-s * 0.2, s * 0.14, s * 0.6, s * 0.32, -0.15, 0.1, Math.PI - 0.1);
    ctx.fill();
    ctx.strokeStyle = 'rgba(69, 26, 3, 0.6)';
    ctx.lineWidth = CEL_INNER_LINE;
    ctx.beginPath();
    ctx.moveTo(-s * 0.44, -s * 0.28);
    ctx.lineTo(-s * 0.3, s * 0.16);
    ctx.moveTo(-s * 0.16, -s * 0.32);
    ctx.lineTo(-s * 0.02, s * 0.12);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(-s * 0.2, 0, s * 0.68, s * 0.52, -0.15, 0, Math.PI * 2);
    strokeCelContour(ctx, 2.4);
    drawCelSpecularDot(ctx, -s * 0.44, -s * 0.2, s * 0.18, s * 0.1);
    return;
  }

  if (kind === 'potion_heal') {
    drawCelLiquidBottle(ctx, 0, 0, s * 0.78, '#E11D48', '#9F1239', '#FDA4AF', '#B45309', 2.4);
    return;
  }
  if (kind === 'titan_tonic') return drawTitanTonicFlask(ctx, s);
  if (kind === 'food_apple') {
    const traceApple = (): void => {
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.42);
      ctx.bezierCurveTo(s * 0.52, -s * 0.62, s * 0.78, -s * 0.04, s * 0.6, s * 0.48);
      ctx.quadraticCurveTo(s * 0.32, s * 0.8, 0, s * 0.66);
      ctx.quadraticCurveTo(-s * 0.32, s * 0.8, -s * 0.6, s * 0.48);
      ctx.bezierCurveTo(-s * 0.78, -s * 0.04, -s * 0.52, -s * 0.62, 0, -s * 0.42);
      ctx.closePath();
    };
    ctx.fillStyle = '#E53935';
    traceApple();
    ctx.fill();
    ctx.fillStyle = '#B91C1C';
    ctx.beginPath();
    ctx.moveTo(s * 0.58, -s * 0.04);
    ctx.quadraticCurveTo(s * 0.62, s * 0.62, 0, s * 0.64);
    ctx.quadraticCurveTo(s * 0.22, s * 0.34, s * 0.58, -s * 0.04);
    ctx.closePath();
    ctx.fill();
    traceApple();
    strokeCelContour(ctx, 2.4);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.42);
    ctx.quadraticCurveTo(-s * 0.04, -s * 0.68, -s * 0.14, -s * 0.78);
    ctx.stroke();
    ctx.fillStyle = '#4ADE80';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.46);
    ctx.quadraticCurveTo(s * 0.24, -s * 0.84, s * 0.56, -s * 0.62);
    ctx.quadraticCurveTo(s * 0.28, -s * 0.34, 0, -s * 0.46);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 1.9);
    drawCelSpecularDot(ctx, -s * 0.28, -s * 0.12, s * 0.16, s * 0.1);
    return;
  }
  if (kind === 'companion_egg') drawCompanionEgg(ctx, s);
  else drawArmoryDrop(ctx, s);
}

/** Draw the static loot body and its moving material reflection at the projected world position. */
export function drawPveLootEntity(
  ctx: CanvasRenderingContext2D,
  ent: PackedEntity,
  r: number,
  time: number,
  zOff = 0,
  maxSpriteScale?: number,
): void {
  const lootKind = ent.lootKind;
  if (!lootKind) return;
  const hoverY = Math.sin(time * 6.4 + ent.x * 0.04) * 3.5;
  const s = Math.max(12, r * 0.88);
  ctx.save();
  ctx.translate(ent.x, ent.y + zOff);
  if (ent.vy === 0) {
    ctx.fillStyle = CEL_GROUND_SHADOW;
    ctx.beginPath();
    ctx.ellipse(0, r, r * 0.66, Math.min(3.8, r * 0.16), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.translate(0, hoverY);
  const drewCached = drawOrCachePveLootSprite(
    ctx,
    lootKind,
    s,
    (targetCtx, qS) => drawLootCelIcon(targetCtx, lootKind, qS),
    undefined,
    maxSpriteScale,
  );
  if (!drewCached) drawLootCelIcon(ctx, lootKind, s);
  const travel = 0.5 + 0.5 * Math.sin(time * 3.1 + ent.x * 0.038);
  ctx.globalAlpha *= 0.28 + 0.62 * (1 - (2 * travel - 1) ** 2);
  ctx.fillStyle =
    lootKind === 'titan_tonic' || lootKind === 'gold_sack' || lootKind === 'gold_coin'
      ? '#FFEDB0'
      : '#F5F1D9';
  fillSurfaceReflection(ctx, LOOT_REFLECTIONS[lootKind], s, s, travel, Math.min(3.2, s * 0.18));
  ctx.restore();
}
