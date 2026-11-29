import { fillStrokeClosed, hashUnit, type BeltBiomeSpec } from './beltBiomePalettes.js';
import { drawIvySprig } from './beltCourtyardGarden.js';
import { drawArchRing, drawCourtyardMasonry, traceStoneArch } from './beltCourtyardMasonry.js';

// Small areas of exposed joins survive along the shoulders of the worn limestone road.
// x and y are fractions of the walkable field. A negative scale turns the joint pattern.
const EXPOSED_PAVING = [
  [
    [0.09, 0.13, 0.76],
    [0.32, 0.05, -0.58],
    [0.69, 0.18, 0.96],
    [0.88, 0.07, -0.67],
    [0.19, 0.61, -0.66],
    [0.78, 0.47, 0.78],
    [0.34, 0.84, 1.07],
    [0.88, 0.91, -0.93],
  ],
  [
    [0.14, 0.07, -0.59],
    [0.42, 0.15, 0.85],
    [0.78, 0.06, -0.67],
    [0.91, 0.19, 0.73],
    [0.28, 0.49, 0.72],
    [0.7, 0.66, -0.69],
    [0.14, 0.9, 0.99],
    [0.56, 0.85, -1.08],
  ],
] as const;

function drawExposedJoins(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  seed: number,
  edge: boolean,
): void {
  const wear = hashUnit(seed);
  const left = -24 - wear * 13;
  const right = 15 + hashUnit(seed + 17) * 25;
  const height = 11 + wear * 8;
  // Only a chipped corner catches the light. The rest of each stone wears into the road.
  ctx.beginPath();
  ctx.moveTo(left - 40, 0);
  ctx.lineTo(left - 20, -height * 0.46);
  ctx.lineTo(left - 3, -height);
  ctx.lineTo(left + 2, -3);
  ctx.lineTo(left - 4, 0.7);
  ctx.closePath();
  ctx.fillStyle = b.patch[1];
  ctx.globalAlpha = 0.12;
  ctx.fill();
  if (edge) {
    // A few neighbouring stones still meet along each shoulder. Their outer ends fade into dust.
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.moveTo(left + 3, -2.4);
    ctx.lineTo(left, -height);
    ctx.lineTo(left + 18, -height - 2);
    ctx.lineTo(right + 12, -height * 0.85);
    ctx.lineTo(right + 19, -height * 0.36);
    ctx.lineTo(right + 5, 1.7);
    ctx.lineTo(left + 11, -1.3);
    fillStrokeClosed(ctx, b.patch[0]);
    ctx.globalAlpha = 0.15;
    ctx.beginPath();
    ctx.moveTo(left - 27, 2.2);
    ctx.lineTo(right + 2, 3.2);
    ctx.lineTo(right + 5, 7);
    ctx.lineTo(right + 3, height + 1);
    ctx.lineTo(left - 15, height * 0.85);
    ctx.lineTo(left - 29, height * 0.46);
    fillStrokeClosed(ctx, b.patch[1]);
  }
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = 'rgba(57,59,54,0.22)';
  ctx.beginPath();
  ctx.moveTo(left - 22 - wear * 23, 0.5);
  ctx.lineTo(left - 4, 0.8);
  ctx.lineTo(left + 2, -2.4);
  ctx.lineTo(left - 1, -height * (0.45 + wear * 0.43));
  if (edge) {
    ctx.moveTo(left - 1, -height + 2);
    ctx.lineTo(left + 2, -height);
    ctx.lineTo(left + 25 + 12 * wear, -height - 0.8);
    ctx.moveTo(right + 6, height - 2);
    ctx.lineTo(right + 3, height + 1);
    ctx.lineTo(right - 18 - 12 * wear, height);
    ctx.moveTo(right + 8, 2.2);
    ctx.lineTo(right + 23 + 9 * wear, 1.5);
  }
  ctx.moveTo(left + 5, -1.4);
  ctx.lineTo(left + 15 + wear * 8, -1.8);
  ctx.moveTo(right - 12 - wear * 9, 0.4);
  ctx.lineTo(right + 2, 1.8);
  ctx.lineTo(right + 7, 5.2);
  ctx.lineTo(right + 5.5, height * 0.93);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(248,227,190,0.19)';
  ctx.beginPath();
  ctx.moveTo(left - 13, 2.2);
  ctx.lineTo(left - 3, 2.2);
  ctx.moveTo(right + 10, 3.2);
  ctx.lineTo(right + 18 + wear * 8, 3.5);
  ctx.stroke();
}

function drawWornLimestone(
  ctx: CanvasRenderingContext2D,
  w: number,
  depth: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  // Broad, low-value wear follows the direction of travel through both strips.
  const crown = depth * (variant === 0 ? 0.34 : 0.48);
  ctx.beginPath();
  ctx.moveTo(0, depth * 0.49);
  ctx.bezierCurveTo(w * 0.21, depth * 0.49, w * 0.32, crown, w * 0.5, crown);
  ctx.bezierCurveTo(w * 0.72, crown, w * 0.83, depth * 0.49, w, depth * 0.49);
  ctx.lineTo(w, depth * 0.65);
  ctx.bezierCurveTo(w * 0.73, depth * 0.65, w * 0.45, crown + depth * 0.11, w * 0.27, depth * 0.63);
  ctx.quadraticCurveTo(w * 0.15, depth * 0.65, 0, depth * 0.65);
  ctx.globalAlpha = 0.13;
  fillStrokeClosed(ctx, b.patch[0]);
  ctx.globalAlpha = 1;
  for (const [x, y, scale] of EXPOSED_PAVING[variant]) {
    ctx.save();
    ctx.translate(x * w, 21 + depth * y);
    ctx.scale(scale, Math.abs(scale) * Math.min(1, depth / 200));
    drawExposedJoins(ctx, b, Math.round(x * 117) + variant * 43, y < 0.2 || y > 0.8);
    ctx.restore();
  }
}

/** Worn, flush tesserae lead from the gate into the courtyard. */
function drawThresholdInlay(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  b: BeltBiomeSpec,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.42);
  ctx.beginPath();
  ctx.moveTo(-135, 0);
  ctx.lineTo(-96, -24);
  ctx.lineTo(96, -24);
  ctx.lineTo(135, 0);
  ctx.lineTo(96, 24);
  ctx.lineTo(-96, 24);
  fillStrokeClosed(ctx, 'rgba(107,124,117,0.29)', 'rgba(89,93,80,0.50)', 1.8);
  ctx.strokeStyle = 'rgba(226,204,161,0.70)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-128, 0);
  ctx.lineTo(-94, -20);
  ctx.lineTo(91, -20);
  ctx.moveTo(127, 0);
  ctx.lineTo(94, 20);
  ctx.lineTo(-89, 20);
  ctx.stroke();
  ctx.globalAlpha = 0.44;
  ctx.fillStyle = b.patch[0];
  ctx.strokeStyle = '#74796D';
  ctx.lineWidth = 1.8;
  for (const cx of [-72, -36, 0, 36, 72]) {
    const height = cx === 0 ? 14 : 8;
    ctx.beginPath();
    ctx.moveTo(cx - 13, 0);
    ctx.lineTo(cx, -height);
    ctx.lineTo(cx + 13, 0);
    ctx.lineTo(cx, height);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawGutterGrate(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#727B74';
  ctx.strokeStyle = '#5B625D';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x - 19, y - 3, 38, 6, 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#48534E';
  ctx.beginPath();
  for (let offset = -14; offset <= 14; offset += 5) {
    ctx.moveTo(x + offset, y - 1.5);
    ctx.lineTo(x + offset - 1.8, y + 1.5);
  }
  ctx.stroke();
}

export function drawCourtyardPaving(
  ctx: CanvasRenderingContext2D,
  w: number,
  curbY: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  drawWornLimestone(ctx, w, curbY - 21, b, variant);
  // The curb and its drains lie flush with the paving. Only the crenellations cast into the lane.
  ctx.beginPath();
  ctx.moveTo(-4, 16);
  ctx.lineTo(w + 4, 16);
  ctx.lineTo(w + 4, 26);
  for (let x = w - 64; x >= 0; x -= 64) {
    ctx.lineTo(x + 42, 26);
    ctx.lineTo(x + 34, 31);
    ctx.lineTo(x + 11, 31);
    ctx.lineTo(x + 19, 26);
  }
  ctx.lineTo(-4, 26);
  fillStrokeClosed(ctx, 'rgba(62,77,76,0.17)');
  if (variant === 0) drawThresholdInlay(ctx, 539, 21 + (curbY - 21) * 0.24, b);
  const drain = w * (variant === 0 ? 0.31 : 0.54);
  drawGutterGrate(ctx, drain, 23);
  drawGutterGrate(ctx, drain + 43, 23);
}

export function drawCourtyardApron(
  ctx: CanvasRenderingContext2D,
  w: number,
  top: number,
  h: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const faceH = Math.min(h, 90);
  ctx.fillStyle = b.fg[0];
  ctx.fillRect(0, top, w, h);
  ctx.fillStyle = b.fg[1];
  ctx.fillRect(0, top, w, faceH);
  drawCourtyardMasonry(ctx, 0, top + 4, w, faceH - 4, 25, 90, 19 + variant * 71);
  ctx.fillStyle = 'rgba(31,40,42,0.27)';
  ctx.fillRect(0, top, w, 10);
  ctx.fillRect(0, top + faceH * 0.75, w, faceH * 0.25);
  const pier = w * (variant === 0 ? 0.17 : 0.64);
  ctx.beginPath();
  ctx.moveTo(pier - 17, top);
  ctx.lineTo(pier + 17, top);
  ctx.lineTo(pier + 11, top + 14);
  ctx.lineTo(pier + 10, top + faceH);
  ctx.lineTo(pier - 12, top + faceH);
  ctx.lineTo(pier - 12, top + 13);
  fillStrokeClosed(ctx, b.fg[1], 'rgba(35,40,40,0.74)', 1.9);
  ctx.fillStyle = 'rgba(31,41,45,0.30)';
  ctx.fillRect(pier + 3, top + 4, 7, faceH - 4);
  drawIvySprig(ctx, pier - 6, top + 3, 0.9, b);
  drawIvySprig(ctx, pier - 23, top + 2, 0.62, b);
  const x = w * (variant === 0 ? 0.72 : 0.19);
  if (faceH >= 42) {
    const spring = top + 52;
    traceStoneArch(ctx, x, spring, 23, 19, top + faceH);
    fillStrokeClosed(ctx, b.fg[0]);
    ctx.strokeStyle = '#515A57';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let dx = -14; dx <= 14; dx += 7) {
      ctx.moveTo(x + dx, spring - 11);
      ctx.lineTo(x + dx, top + faceH);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.58;
    drawArchRing(ctx, x, spring, 24, 20, top + faceH, 7, b);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = 'rgba(39,51,53,0.34)';
  ctx.beginPath();
  ctx.moveTo(0, top + faceH * 0.67);
  ctx.lineTo(w * 0.11, top + faceH * 0.67);
  ctx.lineTo(w * 0.14, top + faceH * 0.92);
  ctx.lineTo(w * 0.59, top + faceH * 0.92);
  ctx.lineTo(w * 0.62, top + faceH * 0.79);
  ctx.lineTo(w, top + faceH * 0.67);
  ctx.lineTo(w, top + faceH);
  ctx.lineTo(0, top + faceH);
  ctx.fill();
}
