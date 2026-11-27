import { CEL_INK } from '../arenaTheme.js';
import { drawCelFourPointStar, strokeCelContour } from '../mascot/celDetailPrimitives.js';

/**
 * Bespoke non-circular hand-inked cel-vector auras and live overlays for interactive
 * destructible stage props (corrupted crystals, treasure chests, explosive barrels,
 * and Easter-egg shrines/monoliths). Zero generic circular rings, zero per-frame allocations.
 */

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  fill: string,
): void {
  drawCelFourPointStar(ctx, x, y, size, fill, 1.2);
}

/**
 * Corrupted crystal/prop aura: jagged upward shard-sparks & crackling diagonal zigzag arcs
 * (eliminates dashed circular ring).
 */
export function drawCorruptedPropAura(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const pulse = 0.55 + Math.sin(time * 9.5) * 0.45;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Flanking angled jagged energy arcs (left & right)
  for (const side of [-1, 1] as const) {
    const jitter = Math.sin(time * 22 + side * 1.7) * 4;
    const xBase = side * (hw + 6);
    ctx.globalAlpha = 0.65 + pulse * 0.25;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(xBase - side * 4, hh * 0.48);
    ctx.lineTo(xBase + side * 7, hh * 0.08 + jitter);
    ctx.lineTo(xBase - side * 1, -hh * 0.22);
    ctx.lineTo(xBase + side * 9, -hh * 0.62 - jitter * 0.6);
    ctx.stroke();

    ctx.strokeStyle = '#D8B4FE';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  // Rising jagged violet shard-sparks
  ctx.fillStyle = '#C084FC';
  for (let i = 0; i < 3; i++) {
    const phase = (time * 1.1 + i * 0.33) % 1;
    const sx = (i - 1) * (hw * 0.62) + Math.sin(time * 5 + i) * 3;
    const sy = hh * 0.2 - phase * (h * 0.95);
    const len = 6 + (1 - phase) * 5;
    ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.85;
    ctx.beginPath();
    ctx.moveTo(sx, sy - len);
    ctx.lineTo(sx + 3.2, sy);
    ctx.lineTo(sx, sy + len * 0.45);
    ctx.lineTo(sx - 3.2, sy);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 1.2);
  }
  ctx.restore();
}

/**
 * Golden Paw Shrine & treasure chest aura: rising diagonal gold glint beams + 4-point sparkles.
 */
export function drawGoldenPawShrineAura(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const pulse = 0.5 + Math.sin(time * 5.4) * 0.5;

  ctx.save();
  // Diagonal rising gold glint beams behind shrine
  ctx.globalAlpha = 0.16 + pulse * 0.1;
  ctx.fillStyle = '#FACC15';
  for (const offset of [-hw * 0.38, hw * 0.22]) {
    ctx.beginPath();
    ctx.moveTo(offset - 6, hh * 0.4);
    ctx.lineTo(offset + 14, -hh * 1.35);
    ctx.lineTo(offset + 24, -hh * 1.35);
    ctx.lineTo(offset + 5, hh * 0.4);
    ctx.closePath();
    ctx.fill();
  }

  // Floating 4-point diamond sparkles
  ctx.globalAlpha = 0.9;
  for (let i = 0; i < 2; i++) {
    const phase = (time * 0.75 + i * 0.5) % 1;
    const sx = (i === 0 ? -1 : 1) * (hw * 0.76 + Math.sin(time * 3 + i) * 3);
    const sy = hh * 0.1 - phase * (h * 1.05);
    const sz = 4.6 * Math.sin(phase * Math.PI);
    if (sz > 1.2) {
      drawFourPointStar(ctx, sx, sy, sz, i === 0 ? '#FEF08A' : '#FFFFFF');
    }
  }
  ctx.restore();
}

/**
 * Treasure chest live glint overlay: rising diagonal gold gleam ribbons + 4-point sparkles.
 */
export function drawTreasureChestGlint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isPopped: boolean,
  time: number,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const pulse = 0.5 + Math.sin(time * 6.2) * 0.5;
  ctx.save();
  if (isPopped) {
    ctx.globalAlpha = 0.24 + pulse * 0.12;
    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.45, -hh * 0.2);
    ctx.lineTo(-hw * 0.75, -hh * 1.45);
    ctx.lineTo(hw * 0.75, -hh * 1.45);
    ctx.lineTo(hw * 0.45, -hh * 0.2);
    ctx.closePath();
    ctx.fill();
  }
  const count = isPopped ? 3 : 1;
  for (let i = 0; i < count; i++) {
    const phase = (time * (isPopped ? 1.0 : 0.65) + i * 0.37) % 1;
    const sx = (i - (count - 1) * 0.5) * (hw * 0.65) + Math.sin(time * 3.5 + i) * 3;
    const sy = -hh * 0.35 - phase * (h * 0.72);
    const sz = (isPopped ? 5.2 : 4.0) * Math.sin(phase * Math.PI);
    if (sz > 1.2) {
      drawFourPointStar(ctx, sx, sy, sz, i % 2 === 0 ? '#FFE066' : '#FFFFFF');
    }
  }
  ctx.restore();
}

/**
 * Volatile barrel ignition overlay: rising curled spark wisps + jagged warning chevron tick
 * above fuse + compact angled cel fuse gauge (no circular ring!).
 */
export function drawBarrelIgniteOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  fuseRatio: number,
  time: number,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const flash = 0.5 + Math.sin(time * 28) * 0.5;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Rising curled spark wisps & diamond embers from barrel fuse
  for (let i = 0; i < 4; i++) {
    const phase = (time * 2.4 + i * 0.25) % 1;
    const side = i % 2 === 0 ? 1 : -1;
    const sx = side * (4 + phase * 14) + Math.sin(time * 16 + i) * 2.5;
    const sy = -hh - 2 - phase * 22;
    const sz = (1 - phase * 0.55) * 4.4;
    drawFourPointStar(ctx, sx, sy, sz, i % 2 === 0 ? '#FFE066' : '#FF6A1A');
  }

  // Jagged warning chevron tick above fuse
  const warnY = -hh - 14 - flash * 3;
  ctx.fillStyle = fuseRatio < 0.35 ? '#FFFDF5' : '#FFE066';
  ctx.beginPath();
  ctx.moveTo(0, warnY - 8);
  ctx.lineTo(8, warnY + 3);
  ctx.lineTo(0, warnY);
  ctx.lineTo(-8, warnY + 3);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 1.8);

  // Compact horizontal cel fuse gauge below warning chevron
  const barW = Math.max(28, hw * 1.45);
  const barX = -barW * 0.5;
  const barY = -hh - 9;
  ctx.fillStyle = '#26201D';
  ctx.fillRect(barX - 1, barY - 1, barW + 2, 6);
  ctx.fillStyle = fuseRatio < 0.35 ? '#FFFDF5' : '#FF6A1A';
  ctx.fillRect(barX, barY, Math.max(2, barW * fuseRatio), 4);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(barX - 1, barY - 1, barW + 2, 6);
  ctx.restore();
}

export function drawOracleMonolithRunes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  foreground: boolean,
): void {
  const pulse = 0.55 + Math.sin(time * 4.4) * 0.4;
  ctx.save();
  if (!foreground) {
    // Rising vertical cyan rune-light strips (no flat oval halo!)
    ctx.globalAlpha = 0.16 + pulse * 0.1;
    ctx.fillStyle = '#22D3EE';
    ctx.beginPath();
    ctx.moveTo(-w * 0.52, h * 0.48);
    ctx.lineTo(-w * 0.3, -h * 0.82);
    ctx.lineTo(w * 0.3, -h * 0.82);
    ctx.lineTo(w * 0.52, h * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.globalAlpha = 0.65 + pulse * 0.25;
  ctx.fillStyle = '#A5F3FC';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    const a = time * 1.9 + (i * Math.PI * 2) / 3;
    const rx = Math.cos(a) * (w * 0.68 + 7);
    const ry = -h * 0.25 + Math.sin(time * 2.8 + i * 1.5) * (h * 0.32);
    ctx.beginPath();
    ctx.moveTo(rx, ry - 5);
    ctx.lineTo(rx + 3.4, ry);
    ctx.lineTo(rx, ry + 5);
    ctx.lineTo(rx - 3.4, ry);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawArcadeResonanceRing(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
): void {
  const pulse = 0.5 + Math.sin(time * 9.5) * 0.5;
  const hw = w * 0.62 + pulse * 5;
  const hh = h * 0.56 + pulse * 3;
  ctx.save();
  ctx.globalAlpha = 0.62 + pulse * 0.24;
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Twin angled diamond resonance brackets flanking the prop (non-circular!)
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(side * (hw - 8), -hh);
    ctx.lineTo(side * (hw + 6), 0);
    ctx.lineTo(side * (hw - 8), hh);
    ctx.stroke();
  }
  ctx.restore();
}
