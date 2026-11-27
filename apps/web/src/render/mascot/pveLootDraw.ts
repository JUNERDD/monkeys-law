import { PVE_LOOT_BY_ID } from '@monkeys-law/shared';
import type { PackedEntity, PveLootKind } from '@monkeys-law/shared';
import { CEL_GROUND_SHADOW, CEL_INK, drawCelSpecularDot } from './celArtStyle.js';

function drawLootCelIcon(ctx: CanvasRenderingContext2D, kind: PveLootKind, s: number): void {
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (kind === 'gold_coin') {
    ctx.fillStyle = '#FFE14D';
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.72, s * 0.84, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.66, s * 0.78, 0, 0.25, Math.PI - 0.1);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.72, s * 0.84, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#FFFDF5';
    ctx.fillRect(-s * 0.12, -s * 0.36, s * 0.24, s * 0.72);
    return;
  }

  if (kind === 'gold_sack') {
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.arc(0, s * 0.16, s * 0.74, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(-s * 0.34, -s * 0.56, s * 0.68, s * 0.22);
    ctx.strokeRect(-s * 0.34, -s * 0.56, s * 0.68, s * 0.22);
    drawCelSpecularDot(ctx, -s * 0.24, -s * 0.04, s * 0.2);
    return;
  }

  if (kind === 'food_drumstick' || kind === 'food_roast_feast') {
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.roundRect(s * 0.14, -s * 0.16, s * 0.78, s * 0.32, 3);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s * 0.88, -s * 0.14, s * 0.18, 0, Math.PI * 2);
    ctx.arc(s * 0.88, s * 0.14, s * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#C2621A';
    ctx.beginPath();
    ctx.ellipse(-s * 0.22, 0, s * 0.68, s * 0.52, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8A3D0B';
    ctx.beginPath();
    ctx.ellipse(-s * 0.22, s * 0.12, s * 0.6, s * 0.34, -0.15, 0.1, Math.PI - 0.1);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-s * 0.22, 0, s * 0.68, s * 0.52, -0.15, 0, Math.PI * 2);
    ctx.stroke();
    drawCelSpecularDot(ctx, -s * 0.42, -s * 0.2, s * 0.18, s * 0.1);
    return;
  }

  if (kind === 'potion_heal') {
    ctx.fillStyle = '#B45309';
    ctx.fillRect(-s * 0.22, -s * 0.96, s * 0.44, s * 0.28);
    ctx.strokeRect(-s * 0.22, -s * 0.96, s * 0.44, s * 0.28);
    ctx.fillStyle = '#E11D48';
    ctx.beginPath();
    ctx.arc(0, s * 0.14, s * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9F1239';
    ctx.beginPath();
    ctx.arc(0, s * 0.14, s * 0.64, 0.2, Math.PI - 0.2);
    ctx.fill();
    drawCelSpecularDot(ctx, -s * 0.26, -s * 0.08, s * 0.22, s * 0.13);
    return;
  }

  if (kind === 'titan_tonic') {
    // Glowing golden-crimson bubbling Titan Tonic flask
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-s * 0.24, -s * 0.96, s * 0.48, s * 0.28);
    ctx.strokeRect(-s * 0.24, -s * 0.96, s * 0.48, s * 0.28);

    // Flared alchemical flask body
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(-s * 0.24, -s * 0.68);
    ctx.lineTo(s * 0.24, -s * 0.68);
    ctx.lineTo(s * 0.78, s * 0.56);
    ctx.quadraticCurveTo(s * 0.8, s * 0.84, s * 0.48, s * 0.84);
    ctx.lineTo(-s * 0.48, s * 0.84);
    ctx.quadraticCurveTo(-s * 0.8, s * 0.84, -s * 0.78, s * 0.56);
    ctx.closePath();
    ctx.fill();

    // Crimson lower elixir core
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.moveTo(-s * 0.56, s * 0.1);
    ctx.lineTo(s * 0.56, s * 0.1);
    ctx.lineTo(s * 0.74, s * 0.56);
    ctx.quadraticCurveTo(s * 0.74, s * 0.78, s * 0.46, s * 0.78);
    ctx.lineTo(-s * 0.46, s * 0.78);
    ctx.quadraticCurveTo(-s * 0.74, s * 0.78, -s * 0.74, s * 0.56);
    ctx.closePath();
    ctx.fill();

    // Re-stroke flask silhouette & golden effervescent bubbles
    ctx.beginPath();
    ctx.moveTo(-s * 0.24, -s * 0.68);
    ctx.lineTo(s * 0.24, -s * 0.68);
    ctx.lineTo(s * 0.78, s * 0.56);
    ctx.quadraticCurveTo(s * 0.8, s * 0.84, s * 0.48, s * 0.84);
    ctx.lineTo(-s * 0.48, s * 0.84);
    ctx.quadraticCurveTo(-s * 0.8, s * 0.84, -s * 0.78, s * 0.56);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(-s * 0.18, s * 0.36, s * 0.13, 0, Math.PI * 2);
    ctx.arc(s * 0.22, s * 0.46, s * 0.1, 0, Math.PI * 2);
    ctx.arc(0, -s * 0.22, s * 0.11, 0, Math.PI * 2);
    ctx.fill();
    drawCelSpecularDot(ctx, -s * 0.28, s * 0.04, s * 0.16, s * 0.09);
    return;
  }

  if (kind === 'food_apple') {
    ctx.fillStyle = '#E53935';
    ctx.beginPath();
    ctx.arc(0, s * 0.08, s * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4ADE80';
    ctx.beginPath();
    ctx.ellipse(s * 0.22, -s * 0.68, s * 0.3, s * 0.15, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawCelSpecularDot(ctx, -s * 0.24, -s * 0.14, s * 0.18);
    return;
  }

  const def = PVE_LOOT_BY_ID[kind];
  ctx.fillStyle = def.color;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.66, s * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawCelSpecularDot(ctx, -s * 0.2, -s * 0.24, s * 0.18);
}

/**
 * Draws PvE ground loot (`gold_coin`, `food_drumstick`, `potion_heal`, `titan_tonic`, etc.)
 * in crisp `2.5px #181412`-inked flat 2-tone cel vectors (zero `vfx-atlas` stamps).
 */
export function drawPveLootEntity(
  ctx: CanvasRenderingContext2D,
  ent: PackedEntity,
  r: number,
  time: number,
  zOff = 0,
): void {
  const lootKind = ent.lootKind;
  if (!lootKind) return;
  const hoverY = Math.sin(time * 6.4 + ent.x * 0.04) * 3.5;

  ctx.save();
  ctx.translate(ent.x, ent.y + zOff);

  ctx.fillStyle = CEL_GROUND_SHADOW;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.85, r * 0.72, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, hoverY);
  drawLootCelIcon(ctx, lootKind, Math.max(12, r * 0.88));
  ctx.restore();
}
