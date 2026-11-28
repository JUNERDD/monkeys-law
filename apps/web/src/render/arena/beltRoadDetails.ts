import { CEL_INK } from '../arenaTheme.js';
import { hashUnit, type BeltBiomeSpec } from './beltBiomePalettes.js';

const SIX_BRIDGE_RUNE_INLAYS: readonly string[] = [
  '#6E9E7B', // Crownlands Jade-Sage
  '#74A4BF', // Highpeaks Frost-Slate
  '#C9AF6B', // Sunspire Ochre-Gold
  '#BF8769', // Ironcrypt Ember-Bronze
  '#68A6A3', // Brassharbor Verdigris
  '#9A84B8', // Astral Soft-Violet
];

export function drawThreeBladeGrassTuft(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  b: BeltBiomeSpec,
): void {
  ctx.strokeStyle = CEL_INK;
  ctx.fillStyle = b.tuft[0];
  ctx.lineWidth = 1.4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 6 * s, y);
  ctx.quadraticCurveTo(x - 8 * s, y - 6 * s, x - 10 * s, y - 8 * s);
  ctx.quadraticCurveTo(x - 4 * s, y - 5 * s, x - 2 * s, y - s);
  ctx.quadraticCurveTo(x, y - 9 * s, x + s, y - 11 * s);
  ctx.quadraticCurveTo(x + 3 * s, y - 6 * s, x + 3 * s, y - s);
  ctx.quadraticCurveTo(x + 7 * s, y - 6 * s, x + 10 * s, y - 7 * s);
  ctx.quadraticCurveTo(x + 7 * s, y - 3 * s, x + 5 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

export function drawSixBridgesRoadSurface(
  ctx: CanvasRenderingContext2D,
  w: number,
  playableBottom: number,
  span: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  // Subtle bevelled bridge deck masonry joints (replaces harsh 1px full-black vertical lines)
  const courseY1 = 22 + span * 0.34;
  const courseY2 = 22 + span * 0.68;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeStyle = 'rgba(255, 250, 238, 0.1)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, courseY1 + 2);
  ctx.lineTo(w, courseY1 + 2);
  ctx.moveTo(0, courseY2 + 2);
  ctx.lineTo(w, courseY2 + 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(24, 20, 18, 0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, courseY1);
  ctx.lineTo(w, courseY1);
  ctx.moveTo(0, courseY2);
  ctx.lineTo(w, courseY2);
  for (let x = 64; x < w; x += 128) {
    ctx.moveTo(x, 18);
    ctx.lineTo(x, courseY1);
    ctx.moveTo(x + 64, courseY1);
    ctx.lineTo(x + 64, courseY2);
    ctx.moveTo(x, courseY2);
    ctx.lineTo(x, playableBottom - 4);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 250, 238, 0.08)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let x = 64; x < w; x += 128) {
    ctx.moveTo(x + 2, 20);
    ctx.lineTo(x + 2, courseY1 - 2);
    ctx.moveTo(x + 66, courseY1 + 2);
    ctx.lineTo(x + 66, courseY2 - 2);
    ctx.moveTo(x + 2, courseY2 + 2);
    ctx.lineTo(x + 2, playableBottom - 6);
  }
  ctx.stroke();

  // Six recessed perspective-foreshortened carved stone medallions (muted stone bevel + thin rune inlay)
  for (let i = 0; i < 6; i++) {
    const mx = (i + 0.5) * (w / 6);
    const my = 24 + span * 0.5;
    const runeHex = SIX_BRIDGE_RUNE_INLAYS[(i + variant * 3) % SIX_BRIDGE_RUNE_INLAYS.length]!;

    ctx.fillStyle = b.curb[1];
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(mx, my, 21, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3B404F';
    ctx.beginPath();
    ctx.ellipse(mx, my + 0.6, 15.5, 5.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 250, 238, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(mx, my + 0.6, 15.5, 5.8, 0, 0.18, Math.PI - 0.18);
    ctx.stroke();

    ctx.strokeStyle = runeHex;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(mx, my - 3.6);
    ctx.lineTo(mx + 9.5, my + 0.4);
    ctx.lineTo(mx, my + 4.2);
    ctx.lineTo(mx - 9.5, my + 0.4);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = runeHex;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(mx, my + 0.4, 2.8, 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

export function drawWeatheredRoadCracks(
  ctx: CanvasRenderingContext2D,
  w: number,
  span: number,
  seedOff: number,
): void {
  ctx.strokeStyle = 'rgba(24, 20, 18, 0.24)';
  ctx.lineWidth = 1.35;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 6; i++) {
    const cx = hashUnit(i * 19.7 + 3.1 + seedOff) * (w - 84) + 32;
    const cy = 34 + hashUnit(i * 37.3 + 4.1 + seedOff) * Math.max(28, span - 24);
    const len = 18 + (i % 3) * 11;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + len * 0.45, cy + (i % 2 === 0 ? 3 : -2.5));
    ctx.lineTo(cx + len, cy + (i % 2 === 0 ? -1 : 2.5));
    ctx.stroke();
  }
}
