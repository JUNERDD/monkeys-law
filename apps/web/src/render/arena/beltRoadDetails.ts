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

function drawThreeBladeGrassTuft(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  b: BeltBiomeSpec,
): void {
  ctx.strokeStyle = b.tuft[1];
  ctx.fillStyle = b.tuft[0];
  ctx.lineWidth = 1.2;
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
  ctx.strokeStyle = 'rgba(24,20,18,0.17)';
  ctx.lineWidth = 1.35;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 6; i++) {
    const cx = hashUnit(i * 19.7 + 3.1 + seedOff) * (w - 84) + 32;
    const cy = 29 + ((i % 2) * 0.68 + hashUnit(i * 37.3 + seedOff) * 0.22) * span;
    const len = 18 + (i % 3) * 11;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + len * 0.45, cy + (i % 2 === 0 ? 3 : -2.5));
    ctx.lineTo(cx + len, cy + (i % 2 === 0 ? -1 : 2.5));
    ctx.stroke();
  }
}

export function drawWornRoadPatches(
  ctx: CanvasRenderingContext2D,
  w: number,
  bottom: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const span = bottom - 30;
  for (let i = 0; i < 5; i++) {
    const grain = hashUnit(i * 17 + variant * 31);
    const x = ((i + 0.5) * w) / 5;
    const y = 24 + span * (0.21 + (i % 3) * 0.24 + grain * 0.12);
    const reach = 55 + grain * 38;
    ctx.fillStyle = i % 2 ? b.patch[1] : b.patch[0];
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.moveTo(x - reach, y);
    ctx.quadraticCurveTo(x - reach * 0.62, y - 1, x - 18, y - 5);
    ctx.lineTo(x + reach * 0.34, y - 5);
    ctx.lineTo(x + reach * 0.2, y - 2);
    ctx.lineTo(x + reach, y);
    ctx.quadraticCurveTo(x + 18, y + 5, x - 8, y + 4);
    ctx.lineTo(x - reach * 0.36, y + 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawRoadShoulders(
  ctx: CanvasRenderingContext2D,
  w: number,
  bottom: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const deck = b.id === 'river' || b.id === 'harbor';
  const metal = b.id === 'arcade' || b.id === 'foundry';
  const grows = b.id === 'canopy' || b.id === 'bamboo' || b.id === 'ramparts' || b.id === 'abyss';
  for (let i = 0; i < 6; i++) {
    const grain = hashUnit(i * 11.7 + variant * 29);
    const x = ((i + 0.23 + grain * 0.52) / 6) * w;
    const y = i % 2 === 0 ? 24 + grain * 7 : bottom - 8 - grain * 8;
    if (deck) {
      ctx.strokeStyle = 'rgba(24,20,18,0.30)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + 3, y - 7);
      ctx.quadraticCurveTo(x - 1, y, x + 1, y + 5);
      ctx.moveTo(x + 5, y - 2);
      ctx.lineTo(x + 4, y + 4);
      ctx.stroke();
    } else if (metal) {
      ctx.fillStyle = b.curb[1];
      ctx.fillRect(x, y, 15, 2);
      ctx.fillStyle = b.curb[0];
      ctx.fillRect(x, y + 2, 15, 1.2);
    } else {
      ctx.fillStyle = b.pebble[1];
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(x - 6, y);
      ctx.lineTo(x - 3, y - 3);
      ctx.lineTo(x + 2, y - 2);
      ctx.lineTo(x + 4, y);
      ctx.closePath();
      ctx.moveTo(x + 8, y + 1);
      ctx.lineTo(x + 12, y - 1);
      ctx.lineTo(x + 14, y + 1);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (grows) {
        drawThreeBladeGrassTuft(ctx, x - 12, y, 0.58 + grain * 0.3, b);
        drawThreeBladeGrassTuft(ctx, x - 19, y + 1, 0.38, b);
      }
    }
  }
}
