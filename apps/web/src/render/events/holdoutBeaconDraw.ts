import { getPlatformSurfaceYAtX } from '@monkeys-law/shared';
import type { PackedArena, PackedZone } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import { fillStrokeClosed } from '../arena/beltBiomePalettes.js';
import { fillSurfaceReflection, type SurfaceCurve } from '../props/materialReflection.js';
import {
  getHoldoutSupportY,
  hasLivingBeacon,
  holdoutBeaconScale,
  holdoutEmitterY,
  supportsBeacon,
} from './holdoutBeaconSurface.js';

const SEED_EDGE: SurfaceCurve = [-5, -10, -10, -1, -3, 8];

function drawSeed(ctx: CanvasRenderingContext2D, time: number, living: boolean): void {
  ctx.beginPath();
  ctx.moveTo(-1, -14);
  ctx.bezierCurveTo(0, -8, 13, -5, 9, 3);
  ctx.quadraticCurveTo(7, 9, -1, 13);
  ctx.bezierCurveTo(-12, 8, -13, -4, -1, -14);
  fillStrokeClosed(ctx, living ? '#65C5A3' : '#F3BA67', CEL_INK, 2);
  ctx.beginPath();
  ctx.moveTo(-1, -10);
  ctx.quadraticCurveTo(1, -3, -1, 0);
  ctx.quadraticCurveTo(4, -1, 6, -4);
  ctx.quadraticCurveTo(6, 5, -1, 9);
  ctx.quadraticCurveTo(-7, 4, -6, 0);
  ctx.quadraticCurveTo(-4, 2, -1, -10);
  fillStrokeClosed(ctx, living ? '#D8F3BC' : '#FFE2A0');
  ctx.fillStyle = '#FFF1CC';
  fillSurfaceReflection(ctx, SEED_EDGE, 1, 1, 0.48 + 0.38 * Math.sin(time * 3.2), 1.8);
}

function leaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number,
  w: number,
  face: string,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + dx * 0.33 - w, y + dy * 0.66, x + dx, y + dy);
  ctx.quadraticCurveTo(x + dx * 0.68 + w, y + dy * 0.44, x, y);
  fillStrokeClosed(ctx, face, '#34493A', 1.5);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + dx * 0.4, y + dy * 0.58, x + dx * 0.84, y + dy * 0.84);
  ctx.strokeStyle = '#B1C78E';
  ctx.lineWidth = 1.15;
  ctx.stroke();
}

function paintHeartTree(ctx: CanvasRenderingContext2D, time: number, slope: number): void {
  const sway = Math.sin(time * 2.1) * 2.1;
  // The split trunk wraps around the seed. Its branches and roots share the same wood grain.
  ctx.beginPath();
  ctx.moveTo(-29, -29 * slope);
  ctx.bezierCurveTo(-20, -4 - 20 * slope, -7, -3 - 7 * slope, -9, -17);
  ctx.bezierCurveTo(-10, -25, -18, -29, -15, -46);
  ctx.quadraticCurveTo(-11, -40, -8, -39);
  ctx.quadraticCurveTo(-10, -48, -18 + sway, -55);
  ctx.quadraticCurveTo(-5, -49, -5, -40);
  ctx.bezierCurveTo(-14, -22, -1, -16, 7, -28);
  ctx.quadraticCurveTo(13, -37, 7, -49);
  ctx.quadraticCurveTo(15, -48, 21 + sway, -61);
  ctx.quadraticCurveTo(23, -50, 15, -43);
  ctx.bezierCurveTo(24, -21, 2, -18, 8, -7);
  ctx.quadraticCurveTo(13, -2 + 13 * slope, 27, -1 + 27 * slope);
  ctx.quadraticCurveTo(17, 3 + 17 * slope, 6, 6 * slope);
  ctx.quadraticCurveTo(1, -1, -3, 3);
  ctx.lineTo(-9, 3);
  ctx.quadraticCurveTo(-5, -4, -15, -15 * slope);
  ctx.closePath();
  fillStrokeClosed(ctx, '#816B47', CEL_INK, 2.7);
  ctx.beginPath();
  ctx.moveTo(-19, -1);
  ctx.bezierCurveTo(-3, -8, -14, -20, -11, -30);
  ctx.bezierCurveTo(-6, -21, 3, -20, 10, -26);
  ctx.quadraticCurveTo(1, -16, -2, -10);
  ctx.quadraticCurveTo(-3, -3, -19, -1);
  fillStrokeClosed(ctx, '#4A503B');
  ctx.beginPath();
  ctx.moveTo(-12, -39);
  ctx.quadraticCurveTo(-12, -20, -3, -21);
  ctx.moveTo(5, -8);
  ctx.quadraticCurveTo(7, -4, 15, -2);
  ctx.strokeStyle = '#D4AD69';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  leaf(ctx, -11, -46, -20 + sway, -8, 3, '#657E50');
  leaf(ctx, -16, -52, -3 + sway, -15, 5, '#87A563');
  leaf(ctx, 14, -47, 18 + sway, -7, 4.5, '#5B805D');
  leaf(ctx, 18, -54, 8 + sway, -15, 4.8, '#96AB64');
  ctx.save();
  ctx.translate(0, -35);
  drawSeed(ctx, time, true);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-10, -31);
  ctx.quadraticCurveTo(-7, -20, 3, -22);
  ctx.quadraticCurveTo(12, -29, 10, -36);
  ctx.quadraticCurveTo(5, -25, -2, -25);
  ctx.closePath();
  fillStrokeClosed(ctx, '#6D8560', CEL_INK, 1.6);
}

function paintWatchLamp(
  ctx: CanvasRenderingContext2D,
  time: number,
  metal: string,
  slope: number,
): void {
  ctx.beginPath();
  ctx.moveTo(-19, -19 * slope);
  ctx.lineTo(-16, -5 - 16 * slope);
  ctx.quadraticCurveTo(-5, -5, -6, -18);
  ctx.quadraticCurveTo(-18, -24, -15, -42);
  ctx.lineTo(-9, -48);
  ctx.quadraticCurveTo(-12, -26, -1, -24);
  ctx.quadraticCurveTo(13, -27, 10, -46);
  ctx.lineTo(15, -41);
  ctx.quadraticCurveTo(18, -24, 5, -18);
  ctx.quadraticCurveTo(3, -7, 17, -4 + 17 * slope);
  ctx.lineTo(20, 20 * slope);
  ctx.closePath();
  fillStrokeClosed(ctx, metal, CEL_INK, 2.6);
  ctx.save();
  ctx.translate(0, -35);
  drawSeed(ctx, time, false);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-12, -25);
  ctx.quadraticCurveTo(-5, -18, 12, -27);
  ctx.lineTo(9, -19);
  ctx.quadraticCurveTo(-4, -14, -12, -21);
  fillStrokeClosed(ctx, '#B98F58', CEL_INK, 1.8);
}

/** A short reflection lies on the two ends of each protected stretch of walkable surface. */
function drawLitDeck(
  ctx: CanvasRenderingContext2D,
  r: number,
  dy: number,
  slope: number,
  xmin: number,
  xmax: number,
): void {
  const a = 1 + slope * slope;
  const disc = a * r * r - dy * dy;
  if (disc <= 0) return;
  const root = Math.sqrt(disc);
  const left = Math.max(xmin, (-dy * slope - root) / a);
  const right = Math.min(xmax, (-dy * slope + root) / a);
  const length = Math.min(27, (right - left) * 0.27);
  if (length < 1) return;
  ctx.beginPath();
  for (let side = -1; side <= 1; side += 2) {
    const x = side < 0 ? left : right;
    const y = dy + slope * x;
    const dx = -side * length;
    const rise = slope * dx;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + dx * 0.22,
      y + rise * 0.22 - 3.4,
      x + dx * 0.51,
      y + rise * 0.51 - 1.5,
    );
    ctx.quadraticCurveTo(x + dx * 0.72, y + rise * 0.72 - 3, x + dx, y + rise);
    ctx.quadraticCurveTo(x + dx * 0.5, y + rise * 0.5 + 1.4, x, y);
  }
  ctx.fill();
}

export function drawHoldoutBeacon(
  ctx: CanvasRenderingContext2D,
  zone: PackedZone,
  time: number,
  arena?: PackedArena,
  roadY?: number,
): void {
  const living = hasLivingBeacon(arena);
  const floor = getHoldoutSupportY(zone, arena, roadY);
  const scale = holdoutBeaconScale(zone);
  const r = zone.radius;
  ctx.save();
  ctx.translate(zone.x, zone.y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const alpha = ctx.globalAlpha;
  let rootSlope = 0;
  ctx.globalAlpha = alpha * 0.8;
  ctx.fillStyle = living ? '#B1D192' : '#D9BC83';
  if (roadY !== undefined) drawLitDeck(ctx, r, roadY - zone.y, 0, -r, r);
  if (arena) {
    for (let i = 0; i < arena.platforms.length; i++) {
      const p = arena.platforms[i]!;
      const dx = p.x - zone.x;
      if (Math.abs(dx) > p.w * 0.5 + r || !supportsBeacon(p, roadY)) continue;
      const y = getPlatformSurfaceYAtX(p, p.x);
      const slope = getPlatformSurfaceYAtX(p, p.x + 1) - y;
      if (
        floor !== undefined &&
        Math.abs(dx) <= p.w * 0.5 &&
        Math.abs(y - slope * dx - floor) < 0.01
      )
        rootSlope = slope;
      drawLitDeck(ctx, r, y - zone.y - slope * dx, slope, dx - p.w * 0.5, dx + p.w * 0.5);
    }
  }
  // Wind carries a few illuminated seeds through the upper reach of the actual guard radius.
  for (let i = 0; i < 4; i++) {
    const age = (time * 0.32 + i * 0.267) % 1;
    const angle = -2.84 + i * 0.76 + age * 0.25;
    const dist = r * (0.76 + age * 0.22);
    const x = Math.cos(angle) * dist;
    const y = Math.sin(angle) * dist;
    ctx.globalAlpha = alpha * 0.67 * Math.sin(age * Math.PI);
    ctx.beginPath();
    ctx.moveTo(x - 2, y + 3);
    ctx.quadraticCurveTo(x - 3, y - 2, x + 4, y - 3);
    ctx.quadraticCurveTo(x + 3, y + 1, x - 2, y + 3);
    ctx.fill();
  }
  ctx.globalAlpha = alpha;
  if (floor === undefined) {
    ctx.translate(0, holdoutEmitterY(zone, floor) - zone.y);
    ctx.scale(scale, scale);
    drawSeed(ctx, time, living);
  } else {
    ctx.translate(0, floor - zone.y);
    ctx.scale(scale, scale);
    if (living) paintHeartTree(ctx, time, rootSlope);
    else
      paintWatchLamp(
        ctx,
        time,
        arena?.mapId === 'magma_foundry' ? '#73504A' : '#657367',
        rootSlope,
      );
  }
  ctx.restore();
}
