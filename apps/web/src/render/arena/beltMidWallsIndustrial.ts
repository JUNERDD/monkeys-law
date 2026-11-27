import { CEL_INK } from '../arenaTheme.js';
import { drawInkCrossHatch, fillStrokeClosed, type BeltBiomeSpec } from './beltBiomePalettes.js';
import { BELT_WALL_H, BELT_WALL_STRIP_W } from './beltMidWallsOutdoor.js';

export function paintFoundryMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const y = BELT_WALL_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Jagged volcanic basalt crags along top silhouette (seamless)
  const cragSegs = 8;
  const cragStep = BELT_WALL_STRIP_W / cragSegs;
  const cragY = (i: number): number => {
    const k = ((i % cragSegs) + cragSegs) % cragSegs;
    return k % 2 === 0 ? y - 92 : y - 134 - (k === 3 || k === 7 ? 16 : 0);
  };
  ctx.beginPath();
  ctx.moveTo(-cragStep, y - 40);
  ctx.lineTo(-cragStep, cragY(-1));
  for (let i = 0; i <= cragSegs; i++) ctx.lineTo(i * cragStep, cragY(i));
  ctx.lineTo(BELT_WALL_STRIP_W + cragStep, cragY(1));
  ctx.lineTo(BELT_WALL_STRIP_W + cragStep, y - 40);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);

  // Continuous glowing cel-shaded molten lava river along lower trench
  const lavaTop = y - 54;
  ctx.fillStyle = b.flame[0];
  ctx.fillRect(-4, lavaTop, BELT_WALL_STRIP_W + 8, 42);
  ctx.fillStyle = b.flame[1];
  ctx.fillRect(-4, lavaTop + 12, BELT_WALL_STRIP_W + 8, 14);
  ctx.fillStyle = '#FF8A24';
  for (let x = 24; x < BELT_WALL_STRIP_W; x += 128) {
    ctx.beginPath();
    ctx.ellipse(x + 36 + variant * 16, lavaTop + 19, 32, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-6, lavaTop);
  ctx.lineTo(BELT_WALL_STRIP_W + 6, lavaTop);
  ctx.stroke();

  // Riveted cast-iron forge bulkheads, flanged exhaust pipes, slag sluices & hanging chains
  for (let s = 0; s < 4; s++) {
    const bx = s * 256 + 76;
    const isFurnace = (s + variant) % 2 === 0;

    // Riveted iron foundry buttress
    ctx.fillStyle = b.wall[0];
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    ctx.fillRect(bx - 42, y - 138, 84, 138);
    ctx.fillStyle = b.wall[1];
    ctx.fillRect(bx + 18, y - 136, 22, 134);
    drawInkCrossHatch(ctx, bx + 18, y - 128, 20, 118, 8, 0.28);
    ctx.strokeRect(bx - 42, y - 138, 84, 138);

    // Beveled iron cap plate + rivets
    ctx.fillStyle = b.wall[2];
    ctx.fillRect(bx - 48, y - 148, 96, 14);
    ctx.strokeRect(bx - 48, y - 148, 96, 14);
    ctx.fillStyle = CEL_INK;
    for (let rx = bx - 36; rx <= bx + 36; rx += 24) {
      ctx.beginPath();
      ctx.arc(rx, y - 141, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isFurnace) {
      // Recessed glowing furnace grate + pouring slag spout
      ctx.beginPath();
      ctx.moveTo(bx - 22, y - 10);
      ctx.lineTo(bx - 22, y - 82);
      ctx.arc(bx, y - 82, 22, Math.PI, 0);
      ctx.lineTo(bx + 22, y - 10);
      fillStrokeClosed(ctx, b.flame[0], CEL_INK, 2.4);
      ctx.fillStyle = b.flame[1];
      ctx.fillRect(bx - 12, y - 92, 24, 82);
      // Heavy iron furnace bars
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (const gx of [-11, 0, 11]) {
        ctx.moveTo(bx + gx, y - 100);
        ctx.lineTo(bx + gx, y - 10);
      }
      ctx.stroke();
    } else {
      // Diagonal flanged steam pipe + hanging iron chain
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(bx - 16, y - 138);
      ctx.lineTo(bx - 16, y - 92);
      ctx.lineTo(bx + 20, y - 62);
      ctx.lineTo(bx + 20, y - 16);
      ctx.stroke();
      ctx.strokeStyle = b.wall[2];
      ctx.lineWidth = 8;
      ctx.stroke();

      // Hanging heavy chain links in open bay
      const cx = bx + 98;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      for (let cy = y - 146; cy < y - 64; cy += 14) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, 4.5, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // Dark spiked basalt shoreline rim along lava base (seamless)
  const shoreStep = 64;
  const shoreCount = BELT_WALL_STRIP_W / shoreStep;
  const shoreY = (i: number): number => y - (((i % shoreCount) + shoreCount) % 2 === 0 ? 16 : 28);
  ctx.beginPath();
  ctx.moveTo(-shoreStep, y + 8);
  ctx.lineTo(-shoreStep, shoreY(-1));
  for (let i = 0; i <= shoreCount; i++) ctx.lineTo(i * shoreStep, shoreY(i));
  ctx.lineTo(BELT_WALL_STRIP_W + shoreStep, shoreY(1));
  ctx.lineTo(BELT_WALL_STRIP_W + shoreStep, y + 8);
  fillStrokeClosed(ctx, b.wall[1], CEL_INK, 2.6);
}

export function paintArcadeMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const y = BELT_WALL_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Low matte twilight parapet rail connecting arcade bays (seamless)
  ctx.fillStyle = b.wall[1];
  ctx.fillRect(-4, y - 78, BELT_WALL_STRIP_W + 8, 84);
  ctx.fillStyle = b.accent[0];
  ctx.globalAlpha = 0.55;
  ctx.fillRect(-4, y - 76, BELT_WALL_STRIP_W + 8, 4);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-6, y - 78);
  ctx.lineTo(BELT_WALL_STRIP_W + 6, y - 78);
  ctx.stroke();

  // Overhead power/data festoon cables between arcade towers (seamless wave)
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let s = 0; s < 4; s++) {
    const x0 = s * 256;
    ctx.moveTo(x0, y - 134);
    ctx.quadraticCurveTo(x0 + 128, y - 108, x0 + 256, y - 134);
  }
  ctx.stroke();

  for (let s = 0; s < 4; s++) {
    const ax = s * 256 + 74;
    const isMarquee = (s + variant) % 2 === 0;
    const accent = s % 2 === 0 ? b.accent[0] : b.accent[1];
    const altAccent = s % 2 === 0 ? b.accent[1] : b.accent[0];

    // Beveled retro-arcade facade pavilion
    const bh = isMarquee ? 142 : 120;
    ctx.beginPath();
    ctx.moveTo(ax - 54, y);
    ctx.lineTo(ax - 54, y - bh + 16);
    ctx.lineTo(ax - 38, y - bh);
    ctx.lineTo(ax + 38, y - bh);
    ctx.lineTo(ax + 54, y - bh + 16);
    ctx.lineTo(ax + 54, y);
    fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);

    // Shaded right bevel + cross-hatching
    ctx.fillStyle = b.wall[1];
    ctx.fillRect(ax + 32, y - bh + 16, 20, bh - 18);
    drawInkCrossHatch(ctx, ax + 32, y - bh + 22, 18, bh - 28, 8, 0.25);

    // Top muted neon bevel trim bar
    ctx.fillStyle = accent;
    ctx.fillRect(ax - 34, y - bh + 7, 68, 6);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(ax - 34, y - bh + 7, 68, 6);

    if (isMarquee) {
      // Striped retro awning canopy
      ctx.fillStyle = b.wall[2];
      ctx.fillRect(ax - 44, y - 62, 88, 16);
      ctx.fillStyle = altAccent;
      for (let st = -36; st < 40; st += 20) {
        ctx.fillRect(ax + st, y - 62, 10, 16);
      }
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(ax - 44, y - 62, 88, 16);

      // Recessed dark arcade portal doorway + geometric screen icon
      ctx.fillStyle = '#201C33';
      ctx.fillRect(ax - 28, y - 46, 56, 46);
      ctx.strokeRect(ax - 28, y - 46, 56, 46);

      // Clean geometric diamond/chevron holo-sign above awning (zero text!)
      ctx.fillStyle = '#25213B';
      ctx.fillRect(ax - 32, y - 116, 64, 38);
      ctx.strokeRect(ax - 32, y - 116, 64, 38);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ax - 16, y - 97);
      ctx.lineTo(ax, y - 109);
      ctx.lineTo(ax + 16, y - 97);
      ctx.lineTo(ax, y - 85);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = altAccent;
      ctx.beginPath();
      ctx.arc(ax, y - 97, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Stepped tech-pillar with glowing chevron louvers & rooftop dish
      for (let row = 0; row < 4; row++) {
        const ly = y - 26 - row * 19;
        ctx.fillStyle = row % 2 === 0 ? accent : b.wall[2];
        ctx.fillRect(ax - 24, ly, 48, 8);
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(ax - 24, ly, 48, 8);
      }
      // Rooftop antenna fin
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ax, y - bh);
      ctx.lineTo(ax, y - bh - 24);
      ctx.stroke();
      ctx.fillStyle = altAccent;
      ctx.beginPath();
      ctx.arc(ax, y - bh - 26, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Secondary narrow holo-kiosk pillar in bay gap
    const kx = s * 256 + 196;
    ctx.fillStyle = b.wall[2];
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.4;
    ctx.fillRect(kx - 16, y - 102, 32, 102);
    ctx.strokeRect(kx - 16, y - 102, 32, 102);
    ctx.fillStyle = altAccent;
    ctx.fillRect(kx - 8, y - 90, 16, 22);
    ctx.strokeRect(kx - 8, y - 90, 16, 22);
  }
}
