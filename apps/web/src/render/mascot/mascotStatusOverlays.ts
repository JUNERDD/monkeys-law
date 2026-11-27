import { SHIELD_MAX_HP, clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CANVAS_GOLD, CANVAS_VERMILION } from '../arenaTheme.js';
import { traceRegularPolygon } from '../canvasShapes.js';
import { CEL_INK, CEL_INNER_LINE } from './celArtStyle.js';
import { drawPlayerNameplate } from './mascotActorOverlays.js';

export { drawPlayerNameplate };

/**
 * Faceted hexagonal crystalline energy barrier with warm-ink outer rim, prismatic bevel,
 * and fracture lines when low (replaces plain circular shield bubble).
 */
export function drawShieldBubble(ctx: CanvasRenderingContext2D, p: PackedPlayer, r: number): void {
  const hpRatio = clamp(p.shieldHp / SHIELD_MAX_HP, 0.15, 1);
  const hexR = r * (0.82 + hpRatio * 0.72);
  const isCritical = hpRatio < 0.35;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.fillStyle = isCritical ? '#EF4444' : p.color;
  ctx.globalAlpha = 0.22;
  traceRegularPolygon(ctx, 6, hexR, -Math.PI / 6);
  ctx.fill();

  ctx.globalAlpha = 0.34;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(0, -hexR * 0.88);
  ctx.lineTo(-hexR * 0.76, -hexR * 0.44);
  ctx.lineTo(-hexR * 0.36, -hexR * 0.08);
  ctx.lineTo(hexR * 0.34, -hexR * 0.56);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 4.2;
  traceRegularPolygon(ctx, 6, hexR, -Math.PI / 6);
  ctx.stroke();

  ctx.strokeStyle = isCritical ? '#FCA5A5' : '#E0F2FE';
  ctx.lineWidth = 2.0;
  ctx.stroke();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.6;
  ctx.globalAlpha = 0.72;
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 6 + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * hexR * 0.72, Math.sin(a) * hexR * 0.72);
    ctx.lineTo(Math.cos(a) * hexR * 0.95, Math.sin(a) * hexR * 0.95);
    ctx.stroke();
  }

  if (hpRatio < 0.45) {
    ctx.globalAlpha = 0.88;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-hexR * 0.35, -hexR * 0.55);
    ctx.lineTo(-hexR * 0.12, -hexR * 0.16);
    ctx.lineTo(-hexR * 0.32, hexR * 0.12);
    ctx.moveTo(hexR * 0.42, hexR * 0.2);
    ctx.lineTo(hexR * 0.14, hexR * 0.02);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Sharp 4-point diagonal golden star-glint + cross-flash + angled energy buckler arcs
 * for perfect parry (replaces plain circular double ring).
 */
export function drawParryGoldRing(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  const pulse = 1 + Math.sin(time * 32) * 0.1;
  const rad = (r + 16) * pulse;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (let side = -1; side <= 1; side += 2) {
    ctx.fillStyle = '#FFE14D';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(side * (rad * 0.52), -rad * 0.84);
    ctx.lineTo(side * (rad * 1.12), -rad * 0.32);
    ctx.lineTo(side * (rad * 1.12), rad * 0.32);
    ctx.lineTo(side * (rad * 0.52), rad * 0.84);
    ctx.lineTo(side * (rad * 0.78), 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + Math.PI / 4;
    const len = k % 2 === 0 ? rad * (k % 4 === 0 ? 1.24 : 0.92) : rad * 0.18;
    const px = Math.cos(a) * len;
    const py = Math.sin(a) * len;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawDizzyStars(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(p.x, p.y - r - 11);
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const a = time * 5.2 + (i * Math.PI * 2) / 3;
    const sx = Math.cos(a) * (r * 0.92);
    const sy = Math.sin(a) * 6;
    const sz = 5.4;
    ctx.fillStyle = CANVAS_GOLD;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = CEL_INNER_LINE + 0.2;
    ctx.beginPath();
    ctx.moveTo(sx, sy - sz);
    ctx.lineTo(sx + sz * 0.36, sy - sz * 0.32);
    ctx.lineTo(sx + sz, sy);
    ctx.lineTo(sx + sz * 0.36, sy + sz * 0.32);
    ctx.lineTo(sx, sy + sz);
    ctx.lineTo(sx - sz * 0.36, sy + sz * 0.32);
    ctx.lineTo(sx - sz, sy);
    ctx.lineTo(sx - sz * 0.36, sy - sz * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Distinct non-circular status glyphs (zero dashed ground ellipses):
 * - `impulseImmune`: rising golden shield-chevron ticks flanking fighter
 * - `invertControls`: twin jagged violet confusion zigzag sparks around crown
 * - `slippery`: crystalline cyan frost-shard wedges flanking boots
 */
export function drawStatusRings(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  if (p.lifecycle !== 'ALIVE') return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (p.impulseImmune) {
    const lift = (time * 26) % 16;
    ctx.globalAlpha = 0.84;
    ctx.fillStyle = '#FFE14D';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.6;
    for (let side = -1; side <= 1; side += 2) {
      const cx = side * (r * 1.08);
      const cy = r * 0.25 - lift;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 7);
      ctx.lineTo(cx + 5.5, cy + 2);
      ctx.lineTo(cx, cy - 1);
      ctx.lineTo(cx - 5.5, cy + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  if (p.invertControls) {
    const jitter = Math.sin(time * 16) * 3;
    ctx.globalAlpha = 0.9;
    for (let side = -1; side <= 1; side += 2) {
      const bx = side * (r * 0.85);
      const by = -r * 0.65 + jitter * side;
      ctx.beginPath();
      ctx.moveTo(bx - 5, by - 4);
      ctx.lineTo(bx + 1, by - 9);
      ctx.lineTo(bx - 2, by);
      ctx.lineTo(bx + 5, by - 5);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 4.0;
      ctx.stroke();
      ctx.strokeStyle = '#C084FC';
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }
  }

  if (p.slippery) {
    const baseY = r * 0.86;
    const shift = Math.sin(time * 12) * 2.5;
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = '#7DD3FC';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.6;
    for (let side = -1; side <= 1; side += 2) {
      const fx = side * (r * 0.96) + shift * side;
      ctx.beginPath();
      ctx.moveTo(fx, baseY - 8);
      ctx.lineTo(fx + side * 6, baseY + 1);
      ctx.lineTo(fx, baseY + 5);
      ctx.lineTo(fx - side * 4, baseY + 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawVectorLeaderCrown(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = CANVAS_GOLD;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(-11.5, -10.5);
  ctx.lineTo(-4.8, -5.5);
  ctx.lineTo(0, -13);
  ctx.lineTo(4.8, -5.5);
  ctx.lineTo(11.5, -10.5);
  ctx.lineTo(10, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFF3B8';
  ctx.fillRect(-7.5, -3.2, 15, 1.8);

  ctx.fillStyle = CANVAS_VERMILION;
  ctx.beginPath();
  ctx.moveTo(0, -7.2);
  ctx.lineTo(2.1, -5.1);
  ctx.lineTo(0, -3.0);
  ctx.lineTo(-2.1, -5.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawDisconnectedBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.75 + Math.sin(time * 10) * 0.25;
  ctx.fillStyle = CANVAS_GOLD;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  traceRegularPolygon(ctx, 6, 10.5, -Math.PI / 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.moveTo(1.5, -5.5);
  ctx.lineTo(-4, 0.8);
  ctx.lineTo(-0.4, 0.8);
  ctx.lineTo(-1.8, 5.5);
  ctx.lineTo(4, -0.8);
  ctx.lineTo(0.4, -0.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
