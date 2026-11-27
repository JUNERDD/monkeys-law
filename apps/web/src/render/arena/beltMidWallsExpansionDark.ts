import { CEL_INK } from '../arenaTheme.js';
import { drawInkCrossHatch, fillStrokeClosed, type BeltBiomeSpec } from './beltBiomePalettes.js';
import { drawMidWallBand, midWallBox } from './beltMidWallsExpansion.js';
import { BELT_WALL_H, BELT_WALL_STRIP_W } from './beltMidWallsOutdoor.js';

export function paintHarborMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const y = BELT_WALL_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Twilight harbor channel + slate seawall parapet (seamless)
  ctx.fillStyle = '#243542';
  ctx.fillRect(-4, y - 58, BELT_WALL_STRIP_W + 8, 62);
  ctx.fillStyle = b.accent[1];
  ctx.globalAlpha = 0.42;
  for (let wx = 18; wx < BELT_WALL_STRIP_W; wx += 96) {
    ctx.fillRect(wx + variant * 20, y - 46, 42, 4);
    ctx.fillRect(wx + 36, y - 32, 34, 3);
  }
  ctx.globalAlpha = 1;
  drawMidWallBand(ctx, y, 28, 34, 8, b.wall[1], b.wall[2]);

  for (let s = 0; s < 4; s++) {
    const cx = s * 256 + 82;
    if ((s + variant) % 2 === 0) {
      // Riveted slate pier + burnished brass harbor cargo crane boom
      midWallBox(ctx, cx - 28, y - 96, 56, 96, b.wall[0]);
      drawInkCrossHatch(ctx, cx + 10, y - 90, 14, 82, 8, 0.25);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(cx - 6, y - 92);
      ctx.lineTo(cx + 88, y - 152);
      ctx.stroke();
      ctx.strokeStyle = b.accent[0];
      ctx.lineWidth = 6.5;
      ctx.stroke();
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx + 82, y - 148);
      ctx.lineTo(cx + 82, y - 82);
      ctx.stroke();
      midWallBox(ctx, cx + 75, y - 84, 14, 12, b.accent[0], 2.2);
    } else {
      // Slate clockwork bulkhead with giant bronze spoked gearwheel
      midWallBox(ctx, cx - 46, y - 118, 92, 118, b.wall[0]);
      const gy = y - 68;
      ctx.fillStyle = b.accent[0];
      ctx.beginPath();
      ctx.arc(cx, gy, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = b.wall[1];
      ctx.beginPath();
      ctx.arc(cx, gy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      for (let sp = 0; sp < 8; sp++) {
        const a = (sp / 8) * Math.PI * 2 + variant * 0.2;
        ctx.moveTo(cx + Math.cos(a) * 18, gy + Math.sin(a) * 18);
        ctx.lineTo(cx + Math.cos(a) * 38, gy + Math.sin(a) * 38);
      }
      ctx.stroke();
    }

    // Cast-iron seawall mooring bollard with brass cap
    const bx = s * 256 + 206;
    midWallBox(ctx, bx - 12, y - 48, 24, 34, '#36414D', 2.4);
    midWallBox(ctx, bx - 16, y - 54, 32, 8, b.accent[0], 2.4);
  }
}

export function paintObsidianMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const y = BELT_WALL_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Deep fractured basalt tribunal balustrade + gilded decree strip (seamless)
  drawMidWallBand(ctx, y, 62, 68, 10, b.wall[1], b.wall[2], b.accent[0], 58);

  // Sweeping gilded decree chains suspended between monolith piers (seamless)
  for (let s = 0; s < 4; s++) {
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const ly = y - 124 + Math.sin(t * Math.PI) * 32;
      ctx.fillStyle = k % 2 === 0 ? b.accent[0] : '#9E792C';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(s * 256 + t * 256, ly, 7.5, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  for (let s = 0; s < 4; s++) {
    const ox = s * 256 + 86;
    const isShattered = (s + variant) % 2 === 0;
    const gap = isShattered ? 16 : 6;

    // Shattered dark basalt decree obelisk + levitating capstone
    ctx.beginPath();
    ctx.moveTo(ox - 34, y);
    ctx.lineTo(ox - 26, y - 102);
    ctx.lineTo(ox + 26, y - (isShattered ? 92 : 108));
    ctx.lineTo(ox + 34, y);
    fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);
    drawInkCrossHatch(ctx, ox + 10, y - 92, 14, 84, 8, 0.28);

    ctx.beginPath();
    ctx.moveTo(ox - 24, y - 106 - gap);
    ctx.lineTo(ox, y - 150 - gap);
    ctx.lineTo(ox + 24, y - 106 - gap);
    fillStrokeClosed(ctx, b.wall[2], CEL_INK, 2.6);

    ctx.strokeStyle = b.accent[0];
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(ox, y - 82);
    ctx.lineTo(ox - 10, y - 56);
    ctx.lineTo(ox, y - 30);
    ctx.lineTo(ox + 10, y - 56);
    ctx.closePath();
    ctx.stroke();

    // Secondary tribunal basalt pylon with astral violet fissure
    const px = s * 256 + 206;
    ctx.beginPath();
    ctx.moveTo(px - 20, y);
    ctx.lineTo(px - 16, y - 116);
    ctx.lineTo(px, y - 134);
    ctx.lineTo(px + 16, y - 116);
    ctx.lineTo(px + 20, y);
    fillStrokeClosed(ctx, b.wall[1], CEL_INK, 2.4);
    ctx.strokeStyle = b.accent[1];
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(px, y - 112);
    ctx.lineTo(px - 5, y - 80);
    ctx.lineTo(px + 4, y - 54);
    ctx.lineTo(px, y - 24);
    ctx.stroke();
  }
}
