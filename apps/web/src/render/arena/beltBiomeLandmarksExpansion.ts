import { CEL_INK } from '../arenaTheme.js';
import { fillStrokeClosed, type BeltBiomeSpec } from './beltBiomePalettes.js';

function box(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
): void {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
}

export function paintExpansionLandmarkBody(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
): boolean {
  switch (b.landmarkKind) {
    case 'bazaar_brazier':
      // Stepped desert sandstone plinth + turquoise collar + hammered brass incense bowl
      box(ctx, -16, -9, 32, 10, b.wall[0]);
      box(ctx, -12, -24, 24, 15, b.wall[2]);
      box(ctx, -13, -28, 26, 6, b.accent[0]);
      ctx.beginPath();
      ctx.moveTo(-17, -38);
      ctx.quadraticCurveTo(0, -24, 17, -38);
      ctx.lineTo(13, -43);
      ctx.lineTo(-13, -43);
      fillStrokeClosed(ctx, b.accent[1], CEL_INK, 2.4);
      return true;

    case 'shrine_lantern':
      // Carved mossy stone shrine lantern with curved pagoda roof cap
      box(ctx, -14, -8, 28, 9, b.curb[0]);
      box(ctx, -6, -34, 12, 26, b.curb[0]);
      ctx.fillStyle = b.curb[1];
      ctx.fillRect(1, -33, 4, 24);
      box(ctx, -12, -52, 24, 18, '#3B423D');
      ctx.beginPath();
      ctx.moveTo(-22, -51);
      ctx.quadraticCurveTo(0, -68, 22, -51);
      ctx.lineTo(16, -48);
      ctx.lineTo(-16, -48);
      fillStrokeClosed(ctx, b.curb[1], CEL_INK, 2.4);
      return true;

    case 'harbor_beacon':
      // Riveted slate seawall bollard tower + brass gear collar + iron lantern cage
      box(ctx, -15, -10, 30, 11, b.wall[1]);
      box(ctx, -10, -38, 20, 28, b.wall[0]);
      box(ctx, -13, -42, 26, 6, b.accent[0]);
      ctx.strokeRect(-10, -60, 20, 18);
      ctx.beginPath();
      ctx.moveTo(-14, -60);
      ctx.lineTo(0, -70);
      ctx.lineTo(14, -60);
      fillStrokeClosed(ctx, b.accent[0], CEL_INK, 2.4);
      return true;

    case 'decree_obelisk':
      // Fractured dark basalt plinth + golden decree ring + levitating capstone
      box(ctx, -15, -10, 30, 11, b.wall[1]);
      ctx.beginPath();
      ctx.moveTo(-11, -10);
      ctx.lineTo(-8, -40);
      ctx.lineTo(8, -40);
      ctx.lineTo(11, -10);
      fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);
      box(ctx, -11, -44, 22, 5, b.accent[0]);
      ctx.beginPath();
      ctx.moveTo(-8, -56);
      ctx.lineTo(0, -72);
      ctx.lineTo(8, -56);
      fillStrokeClosed(ctx, b.wall[2], CEL_INK, 2.4);
      return true;

    default:
      return false;
  }
}

export function drawExpansionLandmarkGlow(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  flicker: number,
  sway: number,
): boolean {
  if (b.landmarkKind === 'shrine_lantern' || b.landmarkKind === 'harbor_beacon') {
    const cy = b.landmarkKind === 'shrine_lantern' ? -43 : -51;
    ctx.fillStyle = b.flame[0];
    ctx.beginPath();
    ctx.moveTo(0, cy - 7 * flicker);
    ctx.lineTo(6, cy);
    ctx.lineTo(0, cy + 6);
    ctx.lineTo(-6, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = b.flame[1];
    ctx.fillRect(-2.5, cy - 3, 5, 6);
    return true;
  }

  if (b.landmarkKind === 'decree_obelisk') {
    const cy = -49;
    const h = 7.5 * flicker;
    const w = 6 * flicker;
    ctx.beginPath();
    ctx.moveTo(0, cy - h);
    ctx.lineTo(w, cy);
    ctx.lineTo(0, cy + h);
    ctx.lineTo(-w, cy);
    fillStrokeClosed(ctx, b.flame[0], CEL_INK, 1.8);
    ctx.fillStyle = b.flame[1];
    ctx.fillRect(-2, cy - 2, 4, 4);
    return true;
  }

  if (b.landmarkKind === 'bazaar_brazier') {
    const fy = -42;
    ctx.beginPath();
    ctx.moveTo(-9, fy);
    ctx.quadraticCurveTo(-10, fy - 14 * flicker, sway, fy - 22 * flicker);
    ctx.quadraticCurveTo(10, fy - 13 * flicker, 9, fy);
    fillStrokeClosed(ctx, b.flame[0], CEL_INK, 2.2);
    ctx.fillStyle = b.flame[1];
    ctx.beginPath();
    ctx.moveTo(-4.5, fy);
    ctx.quadraticCurveTo(-4, fy - 8 * flicker, sway * 0.55, fy - 13 * flicker);
    ctx.quadraticCurveTo(4.5, fy - 7 * flicker, 4.5, fy);
    ctx.closePath();
    ctx.fill();
    return true;
  }

  return false;
}
