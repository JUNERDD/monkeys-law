import { CEL_INK } from '../arenaTheme.js';
import { fillStrokeClosed, type BeltBiomeSpec } from './beltBiomePalettes.js';
import { drawStoneCap } from './beltCourtyardMasonry.js';
import { BELT_WALL_H } from './beltMidWallsOutdoor.js';

export function drawGardenOak(
  ctx: CanvasRenderingContext2D,
  x: number,
  size: number,
  b: BeltBiomeSpec,
): void {
  ctx.save();
  ctx.translate(x, BELT_WALL_H - 6);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.quadraticCurveTo(-1, -19, -6, -46);
  ctx.lineTo(-26, -67);
  ctx.lineTo(-20, -70);
  ctx.lineTo(-2, -55);
  ctx.lineTo(6, -81);
  ctx.lineTo(13, -80);
  ctx.lineTo(6, -48);
  ctx.lineTo(28, -68);
  ctx.lineTo(33, -63);
  ctx.quadraticCurveTo(5, -40, 6, -25);
  ctx.lineTo(11, 0);
  fillStrokeClosed(ctx, b.wood[0], CEL_INK, 2.6);
  ctx.beginPath();
  ctx.moveTo(-52, -59);
  ctx.quadraticCurveTo(-74, -65, -59, -84);
  ctx.quadraticCurveTo(-68, -102, -42, -107);
  ctx.quadraticCurveTo(-42, -121, -24, -119);
  ctx.quadraticCurveTo(-15, -139, 4, -129);
  ctx.quadraticCurveTo(22, -141, 32, -124);
  ctx.quadraticCurveTo(56, -126, 54, -109);
  ctx.quadraticCurveTo(79, -102, 64, -86);
  ctx.quadraticCurveTo(76, -66, 49, -63);
  ctx.quadraticCurveTo(34, -49, 19, -64);
  ctx.quadraticCurveTo(1, -48, -13, -62);
  ctx.quadraticCurveTo(-34, -49, -52, -59);
  fillStrokeClosed(ctx, b.tuft[0], CEL_INK, 2.6);
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(-70, -77);
  ctx.quadraticCurveTo(-53, -77, -50, -87);
  ctx.quadraticCurveTo(-37, -71, -23, -84);
  ctx.quadraticCurveTo(-2, -76, 6, -95);
  ctx.quadraticCurveTo(23, -80, 32, -97);
  ctx.quadraticCurveTo(57, -88, 60, -110);
  ctx.lineTo(79, -109);
  ctx.lineTo(80, -46);
  ctx.lineTo(-70, -46);
  fillStrokeClosed(ctx, b.tuft[1]);
  for (const [cx, cy, radius] of [
    [-40, -92, 12],
    [-15, -108, 16],
    [9, -89, 12],
    [37, -110, 10],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(cx - radius, cy + 3);
    ctx.quadraticCurveTo(cx - radius * 0.54, cy - 4, cx - 2, cy - 2);
    ctx.lineTo(cx + 2, cy - 7);
    ctx.quadraticCurveTo(cx + radius * 0.58, cy - 8, cx + radius, cy - 2);
    ctx.quadraticCurveTo(cx + 4, cy - 3, cx + 2, cy + 2);
    ctx.lineTo(cx - 2, cy);
    fillStrokeClosed(ctx, 'rgba(217,210,158,0.25)');
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(224,217,166,0.44)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-52, -99);
  ctx.quadraticCurveTo(-45, -105, -38, -102);
  ctx.quadraticCurveTo(-36, -112, -25, -110);
  ctx.moveTo(0, -121);
  ctx.quadraticCurveTo(10, -125, 17, -119);
  ctx.stroke();
  ctx.restore();
}

function drawPineBough(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  spread: number,
  rise: number,
  b: BeltBiomeSpec,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(spread, rise);
  ctx.beginPath();
  ctx.moveTo(-40, 4);
  ctx.quadraticCurveTo(-34, 2, -28, -7);
  ctx.lineTo(-29, -4);
  ctx.quadraticCurveTo(-23, -16, -11, -14);
  ctx.quadraticCurveTo(-1, -23, 8, -16);
  ctx.quadraticCurveTo(17, -17, 23, -11);
  ctx.lineTo(30, -9);
  ctx.quadraticCurveTo(33, -4, 44, -4);
  ctx.lineTo(40, 0);
  ctx.lineTo(47, -1);
  ctx.quadraticCurveTo(36, 8, 19, 5);
  ctx.quadraticCurveTo(10, 10, -2, 7);
  ctx.lineTo(-11, 10);
  ctx.quadraticCurveTo(-17, 7, -26, 8);
  fillStrokeClosed(ctx, b.tuft[0], CEL_INK, 2.4);
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(-43, 5);
  ctx.lineTo(-19, 1);
  ctx.lineTo(-9, 2);
  ctx.lineTo(3, -4);
  ctx.quadraticCurveTo(17, -2, 24, -6);
  ctx.lineTo(34, -4);
  ctx.lineTo(46, -9);
  ctx.lineTo(48, 13);
  ctx.lineTo(-43, 13);
  fillStrokeClosed(ctx, b.tuft[1]);
  ctx.restore();
  ctx.strokeStyle = 'rgba(220,217,169,0.42)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-19, -8);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-8, -10);
  ctx.moveTo(0, -13);
  ctx.lineTo(5, -14);
  ctx.stroke();
  ctx.restore();
}

export function drawGardenPine(ctx: CanvasRenderingContext2D, x: number, b: BeltBiomeSpec): void {
  ctx.save();
  ctx.translate(x, BELT_WALL_H - 6);
  // Three open tiers turn above the fork. The windward limb reaches out over the wall.
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.quadraticCurveTo(0, -16, 6, -31);
  ctx.quadraticCurveTo(7, -42, -1, -51);
  ctx.quadraticCurveTo(-15, -51, -30, -57);
  ctx.lineTo(-42, -71);
  ctx.lineTo(-36, -72);
  ctx.quadraticCurveTo(-23, -57, -3, -59);
  ctx.quadraticCurveTo(-12, -78, 7, -96);
  ctx.lineTo(19, -115);
  ctx.lineTo(23, -112);
  ctx.quadraticCurveTo(20, -100, 9, -85);
  ctx.quadraticCurveTo(4, -76, 5, -72);
  ctx.quadraticCurveTo(21, -72, 40, -88);
  ctx.lineTo(44, -84);
  ctx.quadraticCurveTo(30, -67, 7, -64);
  ctx.quadraticCurveTo(6, -55, 11, -47);
  ctx.quadraticCurveTo(20, -28, 7, -8);
  ctx.lineTo(9, 0);
  fillStrokeClosed(ctx, b.wood[0], CEL_INK, 2.6);
  ctx.strokeStyle = b.wood[1];
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(2, -5);
  ctx.quadraticCurveTo(14, -29, 7, -42);
  ctx.moveTo(-1, -65);
  ctx.quadraticCurveTo(-4, -77, 2, -83);
  ctx.stroke();
  drawPineBough(ctx, -37, -72, -0.98, 0.92, b);
  drawPineBough(ctx, 39, -88, 1.12, 0.79, b);
  drawPineBough(ctx, 17, -117, 1.1, 0.98, b);
  ctx.restore();
}

export function drawCypress(
  ctx: CanvasRenderingContext2D,
  x: number,
  size: number,
  b: BeltBiomeSpec,
): void {
  ctx.save();
  ctx.translate(x, BELT_WALL_H - 6);
  ctx.scale(size, size);
  ctx.fillStyle = b.wood[1];
  ctx.fillRect(-2.5, -31, 5, 31);
  ctx.beginPath();
  ctx.moveTo(-3, -24);
  ctx.quadraticCurveTo(-17, -29, -14, -46);
  ctx.lineTo(-17, -44);
  ctx.quadraticCurveTo(-16, -61, -10, -75);
  ctx.lineTo(-12, -73);
  ctx.quadraticCurveTo(-5, -89, 1, -118);
  ctx.quadraticCurveTo(3, -94, 8, -84);
  ctx.lineTo(7, -90);
  ctx.quadraticCurveTo(16, -72, 13, -62);
  ctx.lineTo(16, -66);
  ctx.quadraticCurveTo(20, -42, 12, -34);
  ctx.quadraticCurveTo(11, -25, -3, -24);
  fillStrokeClosed(ctx, b.tuft[0], CEL_INK, 2.4);
  ctx.beginPath();
  ctx.moveTo(0, -25);
  ctx.quadraticCurveTo(4, -36, 1, -42);
  ctx.lineTo(6, -51);
  ctx.lineTo(4, -51);
  ctx.quadraticCurveTo(11, -64, 6, -79);
  ctx.quadraticCurveTo(16, -63, 12, -51);
  ctx.lineTo(15, -54);
  ctx.quadraticCurveTo(16, -28, 0, -25);
  fillStrokeClosed(ctx, b.tuft[1]);
  ctx.restore();
}

export function drawIvySprig(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  b: BeltBiomeSpec,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = b.tuft[1];
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.quadraticCurveTo(1, -1, 3, 9);
  ctx.quadraticCurveTo(4, 18, 12, 26);
  ctx.stroke();
  for (const [lx, ly, reach, drop] of [
    [-8, 0, -7, 6],
    [-4, 0, 7, 6],
    [1, 4, -7, 6],
    [3, 9, 7, 6],
    [5, 15, -6, 6],
    [8, 20, 6, 4],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.quadraticCurveTo(lx + reach * 0.67, ly - 2, lx + reach, ly + drop);
    ctx.quadraticCurveTo(lx + 1, ly + drop, lx, ly);
    fillStrokeClosed(ctx, reach > 0 ? b.tuft[0] : b.tuft[1], 'rgba(35,45,39,0.56)', 0.8);
  }
  ctx.restore();
}

export function drawStonePlanter(ctx: CanvasRenderingContext2D, x: number, b: BeltBiomeSpec): void {
  ctx.save();
  ctx.translate(x, BELT_WALL_H - 6);
  for (const [lean, rise] of [
    [-20, 10],
    [-15, 20],
    [-7, 15],
    [-4, 26],
    [5, 20],
    [12, 22],
    [19, 11],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(lean * 0.24, -15);
    ctx.quadraticCurveTo(lean * 0.85, -16 - rise, lean, -15 - rise);
    ctx.quadraticCurveTo(lean * 0.8, -14 - rise * 0.27, lean * 0.42, -14);
    fillStrokeClosed(ctx, lean > 0 ? b.tuft[0] : b.tuft[1], 'rgba(35,45,39,0.62)', 1);
  }
  ctx.beginPath();
  ctx.moveTo(-20, -17);
  ctx.lineTo(20, -17);
  ctx.lineTo(15, -2);
  ctx.lineTo(-15, -2);
  fillStrokeClosed(ctx, b.wall[1], CEL_INK, 1.8);
  drawStoneCap(ctx, -21, -19, 42, 5, b);
  ctx.restore();
}
