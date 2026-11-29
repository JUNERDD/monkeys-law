import { fillStrokeClosed, type BeltBiomeSpec } from './beltBiomePalettes.js';

const RIDGE = [
  [0, 0.66],
  [0.05, 0.6],
  [0.11, 0.62],
  [0.21, 0.45],
  [0.24, 0.47],
  [0.3, 0.35],
  [0.34, 0.43],
  [0.39, 0.46],
  [0.46, 0.61],
  [0.53, 0.58],
  [0.58, 0.51],
  [0.62, 0.54],
  [0.7, 0.39],
  [0.73, 0.41],
  [0.77, 0.35],
  [0.85, 0.56],
  [0.91, 0.49],
  [1, 0.61],
] as const;

function drawCloudBank(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sx: number,
  sy: number,
  b: BeltBiomeSpec,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.beginPath();
  ctx.moveTo(-107, 10);
  ctx.quadraticCurveTo(-100, 5, -81, 4);
  ctx.quadraticCurveTo(-72, -7, -52, -3);
  ctx.quadraticCurveTo(-44, -17, -30, -14);
  ctx.quadraticCurveTo(-15, -41, 7, -25);
  ctx.quadraticCurveTo(27, -25, 36, -9);
  ctx.quadraticCurveTo(56, -15, 70, -1);
  ctx.quadraticCurveTo(98, 0, 110, 7);
  ctx.quadraticCurveTo(60, 12, 16, 10);
  fillStrokeClosed(ctx, b.cloud[0]);
  ctx.beginPath();
  ctx.moveTo(-82, 10);
  ctx.quadraticCurveTo(-53, 7, -46, 3);
  ctx.quadraticCurveTo(-30, 5, -13, -4);
  ctx.quadraticCurveTo(1, 0, 16, -9);
  ctx.quadraticCurveTo(36, 1, 48, -2);
  ctx.quadraticCurveTo(68, 5, 104, 7);
  ctx.quadraticCurveTo(41, 13, -82, 10);
  fillStrokeClosed(ctx, b.cloud[1]);
  ctx.restore();
}

function drawHilltopKeep(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  scale: number,
  b: BeltBiomeSpec,
): void {
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(scale, scale);
  ctx.fillStyle = b.farHill[0];
  ctx.fillRect(-119, -48, 213, 65);
  for (let dx = -114; dx < 90; dx += 15) ctx.fillRect(dx, -52, 8, 6);
  // Three roofs share a ridge of stone, with the narrow watch spire behind the great hall.
  for (const [cx, span, eave, rise] of [
    [-99, 14, -50, 23],
    [-43, 19, -96, 38],
    [55, 14, -70, 29],
  ] as const) {
    ctx.fillRect(cx - span + 2, eave - 1, span * 2 - 4, -eave);
    ctx.beginPath();
    ctx.moveTo(cx - span - 3, eave);
    ctx.lineTo(cx - 2, eave - rise);
    ctx.lineTo(cx + 2, eave - rise);
    ctx.lineTo(cx + span + 3, eave);
    fillStrokeClosed(ctx, b.farHill[0]);
    ctx.fillStyle = 'rgba(215,222,203,0.32)';
    ctx.fillRect(cx - span + 4, eave + 3, 3, 19);
    ctx.fillStyle = b.farHill[0];
  }
  ctx.beginPath();
  ctx.moveTo(-33, -73);
  ctx.lineTo(-12, -99);
  ctx.lineTo(18, -99);
  ctx.lineTo(40, -73);
  ctx.lineTo(35, -73);
  ctx.lineTo(35, -40);
  ctx.lineTo(-29, -40);
  fillStrokeClosed(ctx, b.farHill[0]);
  ctx.fillStyle = 'rgba(213,218,199,0.36)';
  for (let dx = -15; dx < 28; dx += 12) ctx.fillRect(dx, -66, 3, 7);
  ctx.restore();
}

export function drawCourtyardVista(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  b: BeltBiomeSpec,
): void {
  const skyScale = Math.min(1.15, w / 970, h / 300);
  const sunX = w * 0.72;
  const sunY = h * 0.29;
  const sunR = Math.max(14, Math.min(34, h * 0.095));
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR + 5, 0, Math.PI * 2);
  fillStrokeClosed(ctx, 'rgba(245,222,174,0.20)');
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  fillStrokeClosed(ctx, b.celestial[0]);
  drawCloudBank(ctx, w * 0.12, h * 0.32, 0.93 * skyScale, 0.75 * skyScale, b);
  drawCloudBank(ctx, w * 0.51, h * 0.22, 0.68 * skyScale, 0.51 * skyScale, b);
  drawCloudBank(ctx, w * 0.84, h * 0.35, -1.2 * skyScale, 0.72 * skyScale, b);
  ctx.beginPath();
  ctx.moveTo(0, h * 0.53);
  ctx.quadraticCurveTo(w * 0.06, h * 0.44, w * 0.1, h * 0.49);
  ctx.lineTo(w * 0.19, h * 0.34);
  ctx.lineTo(w * 0.22, h * 0.36);
  ctx.lineTo(w * 0.31, h * 0.58);
  ctx.lineTo(w * 0.46, h * 0.41);
  ctx.lineTo(w * 0.53, h * 0.53);
  ctx.lineTo(w * 0.63, h * 0.31);
  ctx.lineTo(w * 0.67, h * 0.34);
  ctx.lineTo(w * 0.86, h * 0.6);
  ctx.lineTo(w * 0.94, h * 0.4);
  ctx.lineTo(w, h * 0.47);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  fillStrokeClosed(ctx, '#C3C8B9');
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (const [x, y] of RIDGE) ctx.lineTo(x * w, y * h);
  ctx.lineTo(w, h);
  fillStrokeClosed(ctx, b.farHill[1]);
  for (const index of [5, 12, 14] as const) {
    const [px, py] = RIDGE[index];
    const [nx, ny] = RIDGE[index + 1]!;
    ctx.beginPath();
    ctx.moveTo(px * w, py * h);
    ctx.lineTo(nx * w, ny * h);
    ctx.lineTo((px + 0.015) * w, (ny + 0.09) * h);
    ctx.lineTo((px + 0.009) * w, (ny + 0.045) * h);
    ctx.lineTo((px - 0.006) * w, (ny + 0.07) * h);
    fillStrokeClosed(ctx, '#A2AFA8');
  }

  drawHilltopKeep(ctx, w * 0.56, h * 0.72, skyScale, b);
  ctx.beginPath();
  ctx.moveTo(0, h * 0.73);
  ctx.bezierCurveTo(w * 0.11, h * 0.7, w * 0.15, h * 0.57, w * 0.23, h * 0.66);
  ctx.bezierCurveTo(w * 0.34, h * 0.74, w * 0.35, h * 0.88, w * 0.47, h * 0.71);
  ctx.bezierCurveTo(w * 0.55, h * 0.59, w * 0.6, h * 0.65, w * 0.69, h * 0.82);
  ctx.bezierCurveTo(w * 0.73, h * 0.84, w * 0.76, h * 0.71, w * 0.79, h * 0.7);
  ctx.bezierCurveTo(w * 0.87, h * 0.79, w * 0.93, h * 0.71, w, h * 0.65);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  fillStrokeClosed(ctx, b.farHill[0]);
  ctx.strokeStyle = 'rgba(64,82,85,0.50)';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  for (const [fx, fy, size] of [
    [0.58, 0.36, 5],
    [0.594, 0.34, 3.7],
    [0.608, 0.35, 2.8],
  ] as const) {
    const x = fx * w;
    const y = fy * h;
    const wing = size * skyScale;
    ctx.beginPath();
    ctx.moveTo(x - wing, y - wing * 0.45);
    ctx.quadraticCurveTo(x - wing * 0.3, y - wing * 0.48, x, y + wing * 0.23);
    ctx.quadraticCurveTo(x + wing * 0.35, y - wing * 0.2, x + wing, y);
    ctx.stroke();
  }
}
