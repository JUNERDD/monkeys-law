import { CEL_INK } from '../arenaTheme.js';
import {
  COURTYARD_GATE_LOCK_Y,
  COURTYARD_GATE_RAILS,
  COURTYARD_GATE_X,
} from './beltCourtyardGateGeometry.js';
import { fillStrokeClosed, type BeltBiomeSpec } from './beltBiomePalettes.js';
import {
  drawCypress,
  drawGardenOak,
  drawGardenPine,
  drawIvySprig,
  drawStonePlanter,
} from './beltCourtyardGarden.js';
import {
  drawArchRing,
  drawCourtyardMasonry,
  drawCourtyardRoof,
  drawCourtyardStandard,
  drawStoneCap,
  traceStoneArch,
} from './beltCourtyardMasonry.js';
import { BELT_WALL_H, BELT_WALL_STRIP_W } from './beltMidWallsOutdoor.js';

const BASE = BELT_WALL_H - 6;

function drawCurtainWall(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  const top = 127;
  ctx.beginPath();
  ctx.moveTo(-4, top);
  for (let x = 0; x < BELT_WALL_STRIP_W; x += 64) {
    ctx.lineTo(x + 12, top);
    ctx.lineTo(x + 14, top - 12);
    ctx.lineTo(x + 38, top - 12);
    ctx.lineTo(x + 38, top);
  }
  ctx.lineTo(BELT_WALL_STRIP_W + 4, top);
  ctx.lineTo(BELT_WALL_STRIP_W + 4, BASE + 6);
  ctx.lineTo(-4, BASE + 6);
  fillStrokeClosed(ctx, b.wall[0], 'rgba(45,48,45,0.85)', 2.6);
  ctx.fillStyle = b.wall[1];
  ctx.fillRect(0, top + 9, BELT_WALL_STRIP_W, 4);
  ctx.fillStyle = b.wall[2];
  ctx.fillRect(0, top + 5, BELT_WALL_STRIP_W, 3);
  drawCourtyardMasonry(ctx, 0, top + 13, BELT_WALL_STRIP_W, BASE - top, 15, 52, 3);
}

function drawGatehouse(ctx: CanvasRenderingContext2D, x: number, b: BeltBiomeSpec): void {
  ctx.save();
  ctx.translate(x, 0);
  ctx.fillStyle = b.wall[0];
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.fillRect(-98, 54, 196, BASE - 50);
  ctx.strokeRect(-98, 54, 196, BASE - 50);
  drawCourtyardMasonry(ctx, -97, 66, 194, BASE - 64, 17, 42, 18);
  ctx.fillStyle = b.wall[1];
  ctx.fillRect(74, 55, 23, BASE - 52);
  drawCourtyardRoof(ctx, -107, 54, 214, 41, 33);
  ctx.beginPath();
  ctx.moveTo(-21, 55);
  ctx.lineTo(-21, 35);
  ctx.lineTo(-3, 19);
  ctx.lineTo(16, 35);
  ctx.lineTo(16, 55);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.2);
  ctx.beginPath();
  ctx.moveTo(-25, 37);
  ctx.lineTo(-3, 14);
  ctx.lineTo(21, 37);
  ctx.lineTo(16, 38);
  ctx.lineTo(-3, 22);
  ctx.lineTo(-21, 39);
  fillStrokeClosed(ctx, '#526B76', CEL_INK, 1.8);
  traceStoneArch(ctx, -3, 39, 7, 8, 48);
  fillStrokeClosed(ctx, '#586661', b.wall[2], 2);
  ctx.fillStyle = b.wall[0];
  ctx.fillRect(-4, 31, 2, 17);
  drawStoneCap(ctx, -103, 58, 206, 7, b);
  for (const side of [-1, 1]) {
    const pier = side * 81;
    ctx.beginPath();
    ctx.moveTo(pier - 9, 65);
    ctx.lineTo(pier + 9, 65);
    ctx.lineTo(pier + 13, BASE);
    ctx.lineTo(pier - 14, BASE);
    fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.2);
    ctx.fillStyle = b.wall[1];
    ctx.fillRect(pier + 4, 67, 5, BASE - 68);
    drawStoneCap(ctx, pier - 13, 145, 26, 6, b);
    drawStoneCap(ctx, pier - 14, BASE - 11, 28, 6, b);
    drawCourtyardStandard(ctx, pier - 1, 77, b);
  }

  traceStoneArch(ctx, 0, 126, 49, 46, BASE + 1);
  ctx.save();
  ctx.clip();
  // Daylight through the iron gate reveals a second, smaller courtyard beyond the passage.
  ctx.fillStyle = '#727E7C';
  ctx.fillRect(-51, 78, 102, BASE - 75);
  traceStoneArch(ctx, -7, 132, 42, 38, BASE);
  ctx.fillStyle = '#C8C6AC';
  ctx.fill();
  ctx.fillStyle = '#A6AE9F';
  ctx.fillRect(-48, 139, 81, 19);
  for (let dx = -45; dx < 32; dx += 19) ctx.fillRect(dx, 136, 11, 4);
  ctx.fillStyle = '#D1C4A3';
  ctx.fillRect(-48, 157, 86, 24);
  ctx.beginPath();
  ctx.moveTo(-51, 163);
  ctx.lineTo(-19, 163);
  ctx.lineTo(-31, 178);
  ctx.lineTo(-51, 178);
  fillStrokeClosed(ctx, '#AFAC97');
  for (let dx = -40; dx < 43; dx += 10) {
    ctx.fillStyle = '#485A57';
    ctx.fillRect(dx - 1.8, 79, 3.6, 106);
    ctx.fillStyle = '#90A098';
    ctx.fillRect(dx - 0.2, 79, 0.9, 100);
  }
  for (const sy of COURTYARD_GATE_RAILS) {
    ctx.fillStyle = '#465550';
    ctx.fillRect(-50, sy, 100, 5);
    ctx.fillStyle = '#97A39A';
    ctx.fillRect(-50, sy + 0.7, 100, 1.2);
    ctx.fillStyle = b.accent[1];
    for (let dx = -40; dx < 43; dx += 10) ctx.fillRect(dx - 0.8, sy + 1.8, 1.6, 1.6);
  }
  ctx.fillStyle = '#515C53';
  ctx.fillRect(-5, COURTYARD_GATE_LOCK_Y - 7, 10, 11);
  ctx.strokeStyle = '#B6A983';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, COURTYARD_GATE_LOCK_Y, 2, 3, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  drawArchRing(ctx, 0, 126, 48, 45, BASE + 1, 11, b);
  drawStoneCap(ctx, -62, BASE - 4, 124, 6, b);
  ctx.restore();
}

function drawGallery(
  ctx: CanvasRenderingContext2D,
  x: number,
  top: number,
  bays: number,
  b: BeltBiomeSpec,
): void {
  const bay = 75;
  const w = bay * bays;
  const spring = top + 51;
  const sill = BASE - 12;
  // The rear wall shows through the arcade. Each deep reveal casts shade into its bay.
  for (let i = 0; i < bays; i++) {
    const cx = x + (i + 0.5) * bay;
    traceStoneArch(ctx, cx, spring, 29, 30, sill);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(55,72,73,0.20)';
    ctx.fillRect(cx - 30, spring - 32, 60, sill - spring + 34);
    ctx.beginPath();
    ctx.moveTo(cx + 11, spring - 30);
    ctx.lineTo(cx + 30, spring - 30);
    ctx.lineTo(cx + 30, sill);
    ctx.lineTo(cx + 19, sill);
    ctx.lineTo(cx + 19, spring);
    fillStrokeClosed(ctx, 'rgba(56,69,68,0.24)');
    ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(x - 5, top);
  ctx.lineTo(x + w + 5, top);
  ctx.lineTo(x + w + 5, sill);
  for (let i = bays - 1; i >= 0; i--) {
    const cx = x + (i + 0.5) * bay;
    ctx.lineTo(cx + 29, sill);
    ctx.lineTo(cx + 29, spring);
    ctx.ellipse(cx, spring, 29, 30, 0, 0, Math.PI, true);
    ctx.lineTo(cx - 29, sill);
  }
  ctx.lineTo(x - 5, sill);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);
  for (let i = 0; i < bays; i++) {
    drawArchRing(ctx, x + (i + 0.5) * bay, spring, 30, 31, sill, 5.5, b);
  }
  for (let i = 0; i <= bays; i++) {
    const cx = x + i * bay;
    ctx.fillStyle = b.wall[1];
    ctx.fillRect(cx + 1.5, spring + 3, 3.5, sill - spring - 3);
    drawStoneCap(ctx, cx - 8, spring - 2, 16, 5, b);
  }
  ctx.fillStyle = b.wall[1];
  ctx.fillRect(x - 8, sill + 2, w + 16, BASE - sill);
  drawStoneCap(ctx, x - 10, sill - 1, w + 20, 6, b);
  drawCourtyardRoof(ctx, x - 12, top + 3, w + 24, 20, 18);
}

function drawPennantLine(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  b: BeltBiomeSpec,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(53, 14, 102, -14);
  ctx.strokeStyle = '#645D4E';
  ctx.lineWidth = 1.7;
  ctx.stroke();
  for (const [dx, dy, drop] of [
    [13, 3, 14],
    [35, 4.5, 10],
    [60, 1.6, 16],
    [84, -5.5, 12],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(dx, dy);
    ctx.lineTo(dx + 8, dy - 0.8);
    ctx.lineTo(dx + 4, dy + drop);
    ctx.lineTo(dx + 2, dy + drop - 2);
    fillStrokeClosed(ctx, dx === 35 ? b.accent[1] : b.accent[0], '#695F4E', 0.9);
  }
  ctx.restore();
}

function drawBellTower(ctx: CanvasRenderingContext2D, x: number, b: BeltBiomeSpec): void {
  ctx.save();
  ctx.translate(x, 0);
  ctx.beginPath();
  ctx.moveTo(-27, 69);
  ctx.lineTo(27, 69);
  ctx.lineTo(35, BASE);
  ctx.lineTo(-33, BASE);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);
  drawCourtyardMasonry(ctx, -27, 70, 54, BASE - 70, 17, 32, 8);
  ctx.fillStyle = b.wall[1];
  ctx.fillRect(17, 70, 10, BASE - 70);
  traceStoneArch(ctx, 0, 66, 20, 23, 84);
  fillStrokeClosed(ctx, '#586763', CEL_INK, 2.6);
  ctx.fillStyle = b.wood[1];
  ctx.fillRect(-2, 44, 4, 9);
  ctx.beginPath();
  ctx.moveTo(-11, 74);
  ctx.quadraticCurveTo(-6, 69, -6, 61);
  ctx.quadraticCurveTo(0, 48, 6, 61);
  ctx.quadraticCurveTo(6, 68, 11, 74);
  fillStrokeClosed(ctx, '#A79269', '#434A43', 1.6);
  ctx.fillStyle = b.accent[1];
  ctx.fillRect(-3, 74, 6, 3);
  for (const edge of [-27, 20]) {
    ctx.fillStyle = b.wood[0];
    ctx.fillRect(edge, 43, 7, 40);
    ctx.strokeStyle = CEL_INK;
    ctx.strokeRect(edge, 43, 7, 40);
  }
  drawCourtyardRoof(ctx, -33, 43, 66, 35, 30);
  drawStoneCap(ctx, -30, 81, 60, 8, b);
  drawCourtyardStandard(ctx, 0, 100, b);
  ctx.restore();
}

export function paintCourtyardWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  drawCurtainWall(ctx, b);
  if (variant === 0) {
    drawCypress(ctx, 82, 0.83, b);
    drawCypress(ctx, 114, 1.04, b);
    drawPennantLine(ctx, 341, 83, b);
    drawGallery(ctx, 34, 85, 4, b);
    drawCypress(ctx, 806, 0.7, b);
    drawGardenOak(ctx, 891, 1.1, b);
    drawGatehouse(ctx, COURTYARD_GATE_X, b);
    drawIvySprig(ctx, 313, 93, 0.85, b);
    drawStonePlanter(ctx, 657, b);
  } else {
    drawCypress(ctx, 142, 0.93, b);
    drawCypress(ctx, 169, 0.64, b);
    drawBellTower(ctx, 291, b);
    drawGardenPine(ctx, 579, b);
    drawGallery(ctx, 677, 76, 4, b);
    drawIvySprig(ctx, 749, 84, 1.0, b);
    drawStonePlanter(ctx, 319, b);
  }
}
