import { CEL_INK } from '../arenaTheme.js';
import { drawInkCrossHatch, fillStrokeClosed, type BeltBiomeSpec } from './beltBiomePalettes.js';
import { BELT_WALL_H, BELT_WALL_STRIP_W } from './beltMidWallsOutdoor.js';

export function midWallBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  lw = 2.6,
): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = lw;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
}

export function drawMidWallBand(
  ctx: CanvasRenderingContext2D,
  y: number,
  baseH: number,
  capY: number,
  capH: number,
  wallFill: string,
  capFill: string,
  trimFill?: string,
  trimY?: number,
): void {
  ctx.fillStyle = wallFill;
  ctx.fillRect(-4, y - baseH, BELT_WALL_STRIP_W + 8, baseH + 6);
  ctx.fillStyle = capFill;
  ctx.fillRect(-4, y - capY, BELT_WALL_STRIP_W + 8, capH);
  if (trimFill && trimY !== undefined) {
    ctx.fillStyle = trimFill;
    ctx.fillRect(-4, y - trimY, BELT_WALL_STRIP_W + 8, 4);
  }
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-6, y - capY);
  ctx.lineTo(BELT_WALL_STRIP_W + 6, y - capY);
  if (trimY !== undefined) {
    ctx.moveTo(-6, y - trimY);
    ctx.lineTo(BELT_WALL_STRIP_W + 6, y - trimY);
  }
  ctx.stroke();
}

export function paintSunspireMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const y = BELT_WALL_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Continuous sunlit sandstone bazaar courtyard wall + turquoise ceramic trim (seamless)
  drawMidWallBand(ctx, y, 82, 86, 12, b.wall[1], b.wall[2], b.accent[0], 74);

  // Draped festive market bunting rope across strip (seamless)
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let s = 0; s < 4; s++) {
    ctx.moveTo(s * 256, y - 128);
    ctx.quadraticCurveTo(s * 256 + 128, y - 104, (s + 1) * 256, y - 128);
  }
  ctx.stroke();

  for (let s = 0; s < 4; s++) {
    const ax = s * 256 + 76;
    const isDomed = (s + variant) % 2 === 0;
    const bh = isDomed ? 124 : 108;

    midWallBox(ctx, ax - 52, y - bh, 104, bh, b.wall[0]);
    ctx.fillStyle = b.wall[1];
    ctx.fillRect(ax + 30, y - bh + 2, 20, bh - 4);
    drawInkCrossHatch(ctx, ax + 30, y - bh + 16, 18, bh - 24, 8, 0.24);
    ctx.strokeRect(ax - 52, y - bh, 104, bh);

    if (isDomed) {
      ctx.beginPath();
      ctx.moveTo(ax - 36, y - bh);
      ctx.quadraticCurveTo(ax - 38, y - bh - 30, ax, y - bh - 44);
      ctx.quadraticCurveTo(ax + 38, y - bh - 30, ax + 36, y - bh);
      fillStrokeClosed(ctx, b.wall[2], CEL_INK, 2.6);
      ctx.beginPath();
      ctx.moveTo(ax, y - bh - 44);
      ctx.lineTo(ax, y - bh - 58);
      ctx.stroke();
      ctx.fillStyle = b.accent[1];
      ctx.beginPath();
      ctx.arc(ax, y - bh - 54, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Pointed desert horseshoe archway alcove
    ctx.beginPath();
    ctx.moveTo(ax - 28, y);
    ctx.lineTo(ax - 28, y - 54);
    ctx.quadraticCurveTo(ax - 28, y - 80, ax, y - 92);
    ctx.quadraticCurveTo(ax + 28, y - 80, ax + 28, y - 54);
    ctx.lineTo(ax + 28, y);
    fillStrokeClosed(ctx, '#36241B', CEL_INK, 2.6);

    // Striped turquoise & saffron silk awning over timber market stall
    const sx = s * 256 + 190;
    midWallBox(ctx, sx - 44, y - 82, 8, 82, b.wood[0], 2.4);
    midWallBox(ctx, sx + 36, y - 82, 8, 82, b.wood[0], 2.4);
    ctx.beginPath();
    ctx.moveTo(sx - 50, y - 84);
    ctx.lineTo(sx + 50, y - 84);
    ctx.lineTo(sx + 56, y - 62);
    ctx.lineTo(sx - 56, y - 62);
    fillStrokeClosed(ctx, b.accent[0], CEL_INK, 2.4);
    ctx.fillStyle = b.accent[1];
    for (let st = -40; st <= 24; st += 28) ctx.fillRect(sx + st, y - 83, 14, 20);
    ctx.strokeRect(sx - 52, y - 84, 104, 22);
  }
}

export function paintBambooMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const y = BELT_WALL_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Mossy temple garden stone dwarf-wall (seamless)
  drawMidWallBand(ctx, y, 50, 56, 10, b.curb[1], b.curb[0], b.curb[1], 46);

  // Layered cel-inked segmented bamboo culms across strip
  const culms =
    variant === 0 ? [34, 62, 290, 326, 544, 578, 804, 842] : [48, 84, 304, 338, 560, 594, 820, 858];
  for (let i = 0; i < culms.length; i++) {
    const cx = culms[i]!;
    const ch = 136 + (i % 3) * 16;
    const tilt = i % 2 === 0 ? -6 : 7;
    const w = i % 2 === 0 ? 14 : 11;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.5, y - 44);
    ctx.lineTo(cx + tilt - w * 0.45, y - ch);
    ctx.lineTo(cx + tilt + w * 0.45, y - ch);
    ctx.lineTo(cx + w * 0.5, y - 44);
    fillStrokeClosed(ctx, i % 2 === 0 ? b.wall[0] : b.wall[2], CEL_INK, 2.2);

    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let ny = y - 68; ny > y - ch + 12; ny -= 24) {
      const nx = cx + (tilt * (y - 44 - ny)) / Math.max(1, ch - 44);
      ctx.moveTo(nx - w * 0.55, ny);
      ctx.lineTo(nx + w * 0.55, ny);
    }
    ctx.stroke();

    ctx.fillStyle = b.wall[2];
    ctx.lineWidth = 1.8;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + tilt, y - ch + 18);
      ctx.quadraticCurveTo(cx + tilt + dir * 20, y - ch + 6, cx + tilt + dir * 32, y - ch + 18);
      ctx.quadraticCurveTo(cx + tilt + dir * 18, y - ch + 22, cx + tilt, y - ch + 18);
      ctx.fill();
      ctx.stroke();
    }
  }

  for (let s = 0; s < 4; s++) {
    const gx = s * 256 + 168;
    if ((s + variant) % 2 === 0) {
      // Vermilion sanctuary torii gate with upturned eaves
      midWallBox(ctx, gx - 42, y - 122, 14, 122, b.accent[0]);
      midWallBox(ctx, gx + 28, y - 122, 14, 122, b.accent[0]);
      midWallBox(ctx, gx - 50, y - 102, 100, 10, b.accent[0]);
      ctx.beginPath();
      ctx.moveTo(gx - 64, y - 134);
      ctx.quadraticCurveTo(gx, y - 120, gx + 64, y - 134);
      ctx.lineTo(gx + 56, y - 118);
      ctx.quadraticCurveTo(gx, y - 110, gx - 56, y - 118);
      fillStrokeClosed(ctx, b.accent[0], CEL_INK, 2.6);
    } else {
      // Mossy stone shrine alcove with glowing amber lantern window
      midWallBox(ctx, gx - 26, y - 88, 52, 88, b.curb[0], 2.4);
      ctx.beginPath();
      ctx.moveTo(gx - 38, y - 86);
      ctx.lineTo(gx, y - 108);
      ctx.lineTo(gx + 38, y - 86);
      fillStrokeClosed(ctx, b.curb[1], CEL_INK, 2.4);
      midWallBox(ctx, gx - 12, y - 70, 24, 28, b.accent[1], 2.2);
    }
  }
}
