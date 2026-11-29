import { CEL_INK } from '../arenaTheme.js';
import {
  drawCelInkHatching,
  drawCelWoodGrain,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import { fillSurfaceReflection, type SurfaceCurve } from '../props/materialReflection.js';
import { drawLanternGlass } from './townLanternGlass.js';

const WELL_WATER: SurfaceCurve = [-16, -29.8, -5, -27.1, 8, -29.4];

export function drawLanternTreeProp(ctx: CanvasRenderingContext2D, time: number): void {
  const traceTrunk = (): void => {
    ctx.beginPath();
    ctx.moveTo(-16, 2);
    ctx.quadraticCurveTo(-9, -12, -8, -62);
    ctx.lineTo(8, -62);
    ctx.quadraticCurveTo(9, -12, 16, 2);
    ctx.closePath();
  };
  ctx.fillStyle = '#6E4B2E';
  traceTrunk();
  ctx.fill();
  ctx.fillStyle = '#4F341E';
  ctx.beginPath();
  ctx.moveTo(1, -62);
  ctx.lineTo(8, -62);
  ctx.quadraticCurveTo(9, -12, 16, 2);
  ctx.lineTo(2, 2);
  ctx.closePath();
  ctx.fill();
  drawCelWoodGrain(ctx, -6, -56, 12, 48, 2);
  traceTrunk();
  strokeCelContour(ctx, 2.6);

  const lobes: readonly [number, number, number][] = [
    [-22, -74, 21],
    [22, -74, 21],
    [0, -90, 26],
  ];
  for (const [lx, ly, lr] of lobes) {
    ctx.fillStyle = '#3B6E47';
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#284E32';
    ctx.beginPath();
    ctx.arc(lx + 4, ly + 4, lr * 0.86, 0.15, Math.PI * 0.92);
    ctx.fill();
    ctx.fillStyle = '#589460';
    ctx.beginPath();
    ctx.arc(lx - 5, ly - 6, lr * 0.45, Math.PI, Math.PI * 1.9);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    strokeCelContour(ctx, 2.4);
  }

  for (const [bx, by] of [
    [-22, -62],
    [0, -68],
    [22, -62],
  ] as const) {
    const sway = Math.sin(time * 3.4 + bx * 0.1) * 2.4;
    const lx = bx + sway;
    const ly = by + 13;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(lx, ly - 6);
    ctx.stroke();
    drawLanternGlass(ctx, lx - 5, ly - 6, 10, 13, 0.79 + 0.15 * Math.sin(time * 3.8 + bx));
  }
}

export function drawBountyBoardProp(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#6B472B';
  for (const px of [-24, 16]) {
    ctx.fillRect(px, -62, 8, 64);
    ctx.strokeRect(px, -62, 8, 64);
    ctx.fillStyle = '#4E525C';
    ctx.fillRect(px - 2, -6, 12, 8);
    ctx.strokeRect(px - 2, -6, 12, 8);
    ctx.fillStyle = '#6B472B';
  }
  ctx.fillStyle = '#8A5D36';
  ctx.beginPath();
  ctx.roundRect(-30, -60, 60, 42, 3);
  ctx.fill();
  ctx.fillStyle = '#6E4828';
  ctx.fillRect(-26, -56, 52, 34);
  drawCelWoodGrain(ctx, -25, -54, 50, 30, 3);
  ctx.beginPath();
  ctx.roundRect(-30, -60, 60, 42, 3);
  strokeCelContour(ctx, 2.6);

  ctx.fillStyle = 'rgba(24, 20, 18, 0.24)';
  ctx.fillRect(-28, -59, 56, 5);
  ctx.fillStyle = '#5E4638';
  ctx.beginPath();
  ctx.moveTo(-36, -58);
  ctx.lineTo(-28, -68);
  ctx.lineTo(28, -68);
  ctx.lineTo(36, -58);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.4);

  const notices: readonly [number, number, number, number, number][] = [
    [-22, -52, 16, 20, -0.05],
    [-4, -50, 15, 22, 0.04],
    [12, -53, 14, 18, -0.03],
  ];
  for (const [nx, ny, nw, nh, rot] of notices) {
    ctx.save();
    ctx.translate(nx + nw * 0.5, ny + nh * 0.5);
    ctx.rotate(rot);
    ctx.fillStyle = '#F5EDE0';
    ctx.fillRect(-nw * 0.5, -nh * 0.5, nw, nh);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-nw * 0.5, -nh * 0.5, nw, nh);
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.42)';
    ctx.lineWidth = 1.2;
    for (let ly = -nh * 0.1; ly < nh * 0.36; ly += 4.2) {
      ctx.beginPath();
      ctx.moveTo(-nw * 0.34, ly);
      ctx.lineTo(nw * 0.34, ly);
      ctx.stroke();
    }
    ctx.fillStyle = '#B8332A';
    ctx.beginPath();
    ctx.arc(0, -nh * 0.34, 3.2, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 1.2);
    ctx.restore();
  }
}

export function drawInkWallProp(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#57534E';
  ctx.fillRect(-36, -10, 72, 12);
  ctx.strokeRect(-36, -10, 72, 12);
  ctx.fillStyle = '#6E4B2E';
  ctx.fillRect(-34, -66, 8, 56);
  ctx.strokeRect(-34, -66, 8, 56);
  ctx.fillRect(26, -66, 8, 56);
  ctx.strokeRect(26, -66, 8, 56);

  ctx.fillStyle = '#3C424D';
  ctx.fillRect(-26, -64, 52, 54);
  drawCelInkHatching(ctx, 6, -62, 18, 50, 6, 0.75, 'rgba(24, 20, 18, 0.28)');
  ctx.strokeRect(-26, -64, 52, 54);

  ctx.fillStyle = '#EDE4D3';
  ctx.beginPath();
  ctx.roundRect(-21, -59, 42, 42, 2);
  ctx.fill();
  strokeCelContour(ctx, 1.8);

  // Flowing hand-inked calligraphic brush stroke + crimson seal stamp
  ctx.strokeStyle = '#232730';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-12, -48);
  ctx.quadraticCurveTo(0, -54, 12, -46);
  ctx.moveTo(2, -52);
  ctx.quadraticCurveTo(-4, -38, -10, -24);
  ctx.moveTo(-6, -37);
  ctx.quadraticCurveTo(4, -39, 12, -25);
  ctx.stroke();

  ctx.fillStyle = '#B84336';
  ctx.fillRect(7, -33, 8, 8);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(7, -33, 8, 8);

  ctx.fillStyle = '#524943';
  ctx.beginPath();
  ctx.moveTo(-40, -64);
  ctx.lineTo(-32, -74);
  ctx.lineTo(32, -74);
  ctx.lineTo(40, -64);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.4);
}

export function drawWishingWellProp(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.fillStyle = '#737B84';
  ctx.beginPath();
  ctx.roundRect(-26, -28, 52, 30, 5);
  ctx.fill();
  ctx.fillStyle = '#525961';
  ctx.fillRect(6, -28, 20, 30);
  drawCelInkHatching(ctx, 8, -26, 16, 26, 5, 0.75, 'rgba(24, 20, 18, 0.25)');
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-25, -18);
  ctx.lineTo(25, -18);
  ctx.moveTo(-25, -9);
  ctx.lineTo(25, -9);
  ctx.moveTo(-8, -28);
  ctx.lineTo(-8, -18);
  ctx.moveTo(10, -28);
  ctx.lineTo(10, -18);
  ctx.moveTo(0, -18);
  ctx.lineTo(0, -9);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-26, -28, 52, 30, 5);
  strokeCelContour(ctx, 2.6);

  ctx.fillStyle = '#8B939C';
  ctx.beginPath();
  ctx.roundRect(-29, -32, 58, 7, 3);
  ctx.fill();
  strokeCelContour(ctx, 2.2);

  ctx.fillStyle = '#6E4B2E';
  ctx.fillRect(-21, -60, 6, 30);
  ctx.strokeRect(-21, -60, 6, 30);
  ctx.fillRect(15, -60, 6, 30);
  ctx.strokeRect(15, -60, 6, 30);
  ctx.fillStyle = '#B89B72';
  ctx.fillRect(-15, -48, 30, 6);
  ctx.strokeRect(-15, -48, 30, 6);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -42);
  ctx.lineTo(0, -32);
  ctx.stroke();

  ctx.fillStyle = '#6E4F3D';
  ctx.beginPath();
  ctx.moveTo(-32, -57);
  ctx.lineTo(0, -78);
  ctx.lineTo(32, -57);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4F372A';
  ctx.beginPath();
  ctx.moveTo(0, -78);
  ctx.lineTo(32, -57);
  ctx.lineTo(4, -57);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-32, -57);
  ctx.lineTo(0, -78);
  ctx.lineTo(32, -57);
  ctx.closePath();
  strokeCelContour(ctx, 2.6);

  ctx.fillStyle = '#415653';
  ctx.beginPath();
  ctx.moveTo(-19, -30);
  ctx.quadraticCurveTo(-5, -32, 18, -30.5);
  ctx.quadraticCurveTo(8, -26.4, -15, -28.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#D4D4A6';
  fillSurfaceReflection(ctx, WELL_WATER, 1, 1, 0.5 + Math.sin(time * 1.6) * 0.47, 1.35, 0.46);
}
