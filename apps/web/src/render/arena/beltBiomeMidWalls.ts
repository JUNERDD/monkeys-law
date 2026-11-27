import { CEL_INK } from '../arenaTheme.js';
import { hashUnit, type BeltBiomeSpec } from './beltScrollRoadCache.js';

export const BELT_PANORAMA_STRIP_W = 1024;
export const BELT_PANORAMA_MID_H = 210;

export function fillStrokeClosed(
  ctx: CanvasRenderingContext2D,
  fill: string,
  stroke?: string,
  lw = 2.8,
): void {
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function paintRampartsMidWall(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  const y = BELT_PANORAMA_MID_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = b.wall[1];
  ctx.fillRect(0, y - 122, BELT_PANORAMA_STRIP_W, 128);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-4, y - 122);
  ctx.lineTo(BELT_PANORAMA_STRIP_W + 4, y - 122);
  ctx.stroke();

  for (let s = 0; s < 4; s++) {
    const ax = s * 256 + 64;
    // Carved stone fortress arena arch
    ctx.beginPath();
    ctx.moveTo(ax - 56, y);
    ctx.lineTo(ax - 46, y - 134);
    ctx.lineTo(ax + 46, y - 134);
    ctx.lineTo(ax + 56, y);
    fillStrokeClosed(ctx, b.wall[0], CEL_INK);

    ctx.beginPath();
    ctx.moveTo(ax - 32, y - 4);
    ctx.lineTo(ax - 32, y - 78);
    ctx.arc(ax, y - 78, 32, Math.PI, 0);
    ctx.lineTo(ax + 32, y - 4);
    fillStrokeClosed(ctx, '#383B33', CEL_INK);

    // Carved matte stone skull relief inside arch
    ctx.fillStyle = b.wall[2];
    ctx.beginPath();
    ctx.roundRect(ax - 22, y - 76, 44, 38, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(ax - 13, y - 42, 26, 16);
    ctx.strokeRect(ax - 13, y - 42, 26, 16);
    ctx.fillStyle = '#383B33';
    ctx.beginPath();
    ctx.arc(ax - 9, y - 56, 5.5, 0, Math.PI * 2);
    ctx.arc(ax + 9, y - 56, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ax - 4, y - 40);
    ctx.lineTo(ax - 4, y - 26);
    ctx.moveTo(ax + 4, y - 40);
    ctx.lineTo(ax + 4, y - 26);
    ctx.stroke();
    ctx.lineWidth = 2.8;

    // Sharpened wooden palisade stakes + horizontal crossbeam + tattered cloth banner
    const px0 = s * 256 + 132;
    for (let p = 0; p < 5; p++) {
      const lx = px0 + p * 23;
      const topH = 114 + (p % 2) * 16 + hashUnit(s * 7 + p) * 10;
      ctx.beginPath();
      ctx.moveTo(lx, y);
      ctx.lineTo(lx, y - topH + 18);
      ctx.lineTo(lx + 10.5, y - topH);
      ctx.lineTo(lx + 21, y - topH + 18);
      ctx.lineTo(lx + 21, y);
      fillStrokeClosed(ctx, p % 2 === 0 ? b.wood[0] : b.wood[1], CEL_INK);
    }
    ctx.fillStyle = b.wood[0];
    ctx.fillRect(px0 - 4, y - 68, 118, 13);
    ctx.strokeRect(px0 - 4, y - 68, 118, 13);
    if (s % 2 === 0) {
      ctx.beginPath();
      ctx.moveTo(px0 + 8, y - 122);
      ctx.quadraticCurveTo(px0 + 56, y - 110, px0 + 106, y - 122);
      ctx.lineTo(px0 + 100, y - 56);
      ctx.lineTo(px0 + 78, y - 64);
      ctx.lineTo(px0 + 54, y - 50);
      ctx.lineTo(px0 + 30, y - 62);
      ctx.lineTo(px0 + 12, y - 54);
      fillStrokeClosed(ctx, '#7E786B', CEL_INK);
    }
  }
}

function paintWildsMidWall(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  const y = BELT_PANORAMA_MID_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const step = 128;
  const segs = BELT_PANORAMA_STRIP_W / step;
  const ridgeY = (i: number): number => y - 82 - (((i % segs) + segs) % 2) * 26;
  ctx.beginPath();
  ctx.moveTo(-step, y + 6);
  ctx.lineTo(-step, ridgeY(-1));
  for (let i = 0; i <= segs; i++) ctx.lineTo(i * step, ridgeY(i));
  ctx.lineTo(BELT_PANORAMA_STRIP_W + step, ridgeY(1));
  ctx.lineTo(BELT_PANORAMA_STRIP_W + step, y + 6);
  fillStrokeClosed(ctx, b.wall[1], CEL_INK);

  // Flat cel-shaded distant waterfall ribbon + foam puffs
  ctx.fillStyle = b.wall[2];
  ctx.fillRect(688, y - 148, 62, 148);
  ctx.fillStyle = '#C7DCE6';
  ctx.fillRect(700, y - 148, 12, 142);
  ctx.fillRect(726, y - 148, 8, 142);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.strokeRect(688, y - 148, 62, 148);
  ctx.fillStyle = '#D6E5EC';
  for (const fx of [698, 720, 742]) {
    ctx.beginPath();
    ctx.arc(fx, y - 4, 14, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
  }

  // Thick gnarled woodland tree trunks
  for (const tx of [96, 332, 540, 886]) {
    ctx.beginPath();
    ctx.moveTo(tx - 34, y);
    ctx.lineTo(tx - 20, y - 64);
    ctx.lineTo(tx - 18, y - 190);
    ctx.lineTo(tx + 22, y - 190);
    ctx.lineTo(tx + 20, y - 60);
    ctx.lineTo(tx + 38, y);
    fillStrokeClosed(ctx, b.wood[0], CEL_INK);
    ctx.fillStyle = b.wood[1];
    ctx.fillRect(tx + 4, y - 188, 14, 180);
  }

  // Mossy boulders along horizon
  for (let i = 0; i < 4; i++) {
    const bx = 214 + i * 240;
    const r = 28 + (i % 2) * 6;
    ctx.beginPath();
    ctx.arc(bx, y + 2, r, Math.PI, 0);
    fillStrokeClosed(ctx, b.wall[0], CEL_INK);
    ctx.fillStyle = b.isSnowy ? '#C4D6E0' : b.tuft[0];
    ctx.beginPath();
    ctx.arc(bx, y - r * 0.45, r * 0.72, Math.PI * 1.1, Math.PI * 1.9);
    ctx.fill();
  }
}

function paintFoundryMidWall(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  const y = BELT_PANORAMA_MID_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Jagged dark charcoal crags (extended beyond [0..1024] so zero vertical seam strokes appear)
  const cragSegs = 10;
  const cragStep = BELT_PANORAMA_STRIP_W / cragSegs;
  const cragY = (i: number): number => {
    const k = ((i % cragSegs) + cragSegs) % cragSegs;
    return k % 2 === 0 ? 64 : 20 + (((k - 1) >> 1) % 3) * 8;
  };
  ctx.beginPath();
  ctx.moveTo(-cragStep, y - 44);
  ctx.lineTo(-cragStep, cragY(-1));
  for (let i = 0; i <= cragSegs; i++) {
    ctx.lineTo(i * cragStep, cragY(i));
  }
  ctx.lineTo(BELT_PANORAMA_STRIP_W + cragStep, cragY(1));
  ctx.lineTo(BELT_PANORAMA_STRIP_W + cragStep, y - 44);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK);

  // Glowing flat cel-shaded orange-gold lava river band along horizon
  const lavaTop = y - 58;
  ctx.fillStyle = '#FF6A1A';
  ctx.fillRect(0, lavaTop, BELT_PANORAMA_STRIP_W, 44);
  ctx.fillStyle = '#FFC233';
  ctx.fillRect(0, lavaTop + 13, BELT_PANORAMA_STRIP_W, 18);
  ctx.fillStyle = '#FF8A24';
  for (let x = 24; x < BELT_PANORAMA_STRIP_W; x += 128) {
    ctx.beginPath();
    ctx.ellipse(x + 32, lavaTop + 22, 34, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-4, lavaTop);
  ctx.lineTo(BELT_PANORAMA_STRIP_W + 4, lavaTop);
  ctx.stroke();

  // Carved volcanic monolith + dark spiked shoreline rocks (periodic & off-canvas closed)
  ctx.beginPath();
  ctx.moveTo(640, y);
  ctx.lineTo(652, y - 150);
  ctx.lineTo(705, y - 170);
  ctx.lineTo(754, y - 148);
  ctx.lineTo(768, y);
  fillStrokeClosed(ctx, b.wall[2], CEL_INK);

  const shoreStep = 64;
  const shoreCount = BELT_PANORAMA_STRIP_W / shoreStep;
  const shoreY = (i: number): number => y - (((i % shoreCount) + shoreCount) % 2 === 0 ? 18 : 34);
  ctx.beginPath();
  ctx.moveTo(-shoreStep, y + 10);
  ctx.lineTo(-shoreStep, shoreY(-1));
  for (let i = 0; i <= shoreCount; i++) {
    ctx.lineTo(i * shoreStep, shoreY(i));
  }
  ctx.lineTo(BELT_PANORAMA_STRIP_W + shoreStep, shoreY(1));
  ctx.lineTo(BELT_PANORAMA_STRIP_W + shoreStep, y + 10);
  fillStrokeClosed(ctx, b.wall[1], CEL_INK);
}

function paintCitadelMidWall(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  const y = BELT_PANORAMA_MID_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = '#2B2736';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.fillRect(0, y - 78, BELT_PANORAMA_STRIP_W, 9);
  ctx.strokeRect(-4, y - 78, BELT_PANORAMA_STRIP_W + 8, 9);
  for (let x = 16; x < BELT_PANORAMA_STRIP_W; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 106);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y - 118);
    ctx.lineTo(x + 6, y - 102);
    ctx.lineTo(x - 6, y - 102);
    fillStrokeClosed(ctx, '#3C364A', CEL_INK);
  }
  for (let i = 0; i < 4; i++) {
    const ax = i * 256 + 76;
    ctx.beginPath();
    ctx.moveTo(ax - 44, y);
    ctx.lineTo(ax - 38, y - 146);
    ctx.lineTo(ax + 4, y - 166);
    ctx.lineTo(ax + 42, y - 142);
    ctx.lineTo(ax + 46, y);
    fillStrokeClosed(ctx, b.wall[0], CEL_INK);
    ctx.beginPath();
    ctx.moveTo(ax - 22, y);
    ctx.lineTo(ax - 22, y - 96);
    ctx.lineTo(ax + 2, y - 122);
    ctx.lineTo(ax + 24, y - 96);
    ctx.lineTo(ax + 24, y);
    fillStrokeClosed(ctx, '#252030', CEL_INK);

    const mx = i * 256 + 198;
    ctx.beginPath();
    ctx.moveTo(mx - 20, y);
    ctx.lineTo(mx - 15, y - 118);
    ctx.lineTo(mx + 2, y - 138);
    ctx.lineTo(mx + 18, y - 116);
    ctx.lineTo(mx + 22, y);
    fillStrokeClosed(ctx, b.wall[1], CEL_INK);
    ctx.strokeStyle = b.wall[2];
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(mx, y - 108);
    ctx.lineTo(mx - 6, y - 76);
    ctx.lineTo(mx + 6, y - 56);
    ctx.lineTo(mx, y - 26);
    ctx.stroke();
  }
}

export function paintBeltBiomeMidWall(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  if (b.id === 'foundry') paintFoundryMidWall(ctx, b);
  else if (b.id === 'wilds') paintWildsMidWall(ctx, b);
  else if (b.id === 'citadel') paintCitadelMidWall(ctx, b);
  else paintRampartsMidWall(ctx, b);
}
