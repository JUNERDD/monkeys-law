import { CEL_INK } from '../arenaTheme.js';
import {
  drawInkCrossHatch,
  fillStrokeClosed,
  hashUnit,
  type BeltBiomeSpec,
} from './beltBiomePalettes.js';

export const BELT_WALL_STRIP_W = 1024;
export const BELT_WALL_H = 190;

function drawAshlarCourses(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rows: number,
): void {
  ctx.save();
  ctx.strokeStyle = CEL_INK;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1.4;
  const rh = h / rows;
  ctx.beginPath();
  for (let r = 1; r < rows; r++) {
    const ry = y + r * rh;
    ctx.moveTo(x + 3, ry);
    ctx.lineTo(x + w - 3, ry);
    const offset = (r % 2) * 18;
    for (let cx = x + 22 + offset; cx < x + w - 12; cx += 36) {
      ctx.moveTo(cx, ry - rh);
      ctx.lineTo(cx, ry);
    }
  }
  ctx.stroke();
  ctx.restore();
}

export function paintRampartsMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const y = BELT_WALL_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Continuous stepped parapet curtain wall (seamless across 0..1024)
  ctx.fillStyle = b.wall[1];
  ctx.fillRect(-4, y - 92, BELT_WALL_STRIP_W + 8, 98);
  ctx.fillStyle = b.wall[2];
  ctx.fillRect(-4, y - 92, BELT_WALL_STRIP_W + 8, 12);
  drawAshlarCourses(ctx, 0, y - 80, BELT_WALL_STRIP_W, 74, 4);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-6, y - 92);
  ctx.lineTo(BELT_WALL_STRIP_W + 6, y - 92);
  ctx.moveTo(-6, y - 80);
  ctx.lineTo(BELT_WALL_STRIP_W + 6, y - 80);
  ctx.stroke();

  for (let s = 0; s < 4; s++) {
    const ax = s * 256 + 68;
    const isTower = (s + variant) % 2 === 0;
    const bw = isTower ? 58 : 48;
    const bh = isTower ? 136 : 114;

    // Beveled fortress buttress / gatehouse pier
    ctx.beginPath();
    ctx.moveTo(ax - bw, y);
    ctx.lineTo(ax - bw + 8, y - bh);
    ctx.lineTo(ax + bw - 8, y - bh);
    ctx.lineTo(ax + bw, y);
    fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);

    // 2-tone cel right-edge shadow strip + cross-hatching
    ctx.fillStyle = b.wall[1];
    ctx.fillRect(ax + bw - 22, y - bh + 4, 14, bh - 6);
    drawInkCrossHatch(ctx, ax + bw - 22, y - bh + 18, 14, bh - 26, 8, 0.25);

    // Crenellated merlons crowning pier
    for (let m = -1; m <= 1; m++) {
      const mx = ax + m * 30 - 11;
      ctx.fillStyle = b.wall[2];
      ctx.fillRect(mx, y - bh - 14, 22, 16);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(mx, y - bh - 14, 22, 16);
    }

    // Recessed portcullis archway
    ctx.beginPath();
    ctx.moveTo(ax - 28, y);
    ctx.lineTo(ax - 28, y - 62);
    ctx.arc(ax, y - 62, 28, Math.PI, 0);
    ctx.lineTo(ax + 28, y);
    fillStrokeClosed(ctx, '#2C2E28', CEL_INK, 2.6);

    // Iron portcullis grille bars inside arch
    ctx.strokeStyle = '#535852';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let gx = ax - 18; gx <= ax + 18; gx += 12) {
      ctx.moveTo(gx, y - 82);
      ctx.lineTo(gx, y - 4);
    }
    ctx.moveTo(ax - 26, y - 44);
    ctx.lineTo(ax + 26, y - 44);
    ctx.moveTo(ax - 26, y - 22);
    ctx.lineTo(ax + 26, y - 22);
    ctx.stroke();

    // Heraldic stone keystone / crest above arch
    ctx.fillStyle = b.wall[2];
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ax - 9, y - 96);
    ctx.lineTo(ax + 9, y - 96);
    ctx.lineTo(ax + 6, y - 82);
    ctx.lineTo(ax - 6, y - 82);
    fillStrokeClosed(ctx, b.wall[2], CEL_INK, 2);

    // Timber palisade bay + iron-banded crossbeam + heraldic banner
    const px0 = s * 256 + 136;
    for (let p = 0; p < 5; p++) {
      const lx = px0 + p * 22;
      const topH = 98 + ((p + variant) % 2) * 14 + hashUnit(s * 11 + p + variant * 5) * 9;
      ctx.beginPath();
      ctx.moveTo(lx, y);
      ctx.lineTo(lx, y - topH + 16);
      ctx.lineTo(lx + 10, y - topH);
      ctx.lineTo(lx + 20, y - topH + 16);
      ctx.lineTo(lx + 20, y);
      fillStrokeClosed(ctx, p % 2 === 0 ? b.wood[0] : b.wood[1], CEL_INK, 2.4);
    }
    ctx.fillStyle = b.wood[0];
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.4;
    ctx.fillRect(px0 - 4, y - 58, 114, 12);
    ctx.strokeRect(px0 - 4, y - 58, 114, 12);
    // Iron rivets on beam
    ctx.fillStyle = '#3B3D42';
    for (let rx = px0 + 6; rx < px0 + 106; rx += 22) {
      ctx.beginPath();
      ctx.arc(rx, y - 52, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    if ((s + variant) % 2 === 0) {
      // Tattered crimson/ochre keep banner with gold chevron trim
      ctx.beginPath();
      ctx.moveTo(px0 + 14, y - 104);
      ctx.lineTo(px0 + 96, y - 104);
      ctx.lineTo(px0 + 92, y - 42);
      ctx.lineTo(px0 + 72, y - 52);
      ctx.lineTo(px0 + 55, y - 34);
      ctx.lineTo(px0 + 36, y - 50);
      ctx.lineTo(px0 + 18, y - 42);
      fillStrokeClosed(ctx, b.accent[0], CEL_INK, 2.4);
      ctx.fillStyle = b.accent[1];
      ctx.fillRect(px0 + 24, y - 96, 62, 6);
    } else {
      // Draping moss/ivy cluster over wall parapet
      ctx.fillStyle = b.tuft[0];
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px0 + 28, y - 88, 14, 0, Math.PI);
      ctx.arc(px0 + 48, y - 84, 18, 0, Math.PI);
      ctx.arc(px0 + 70, y - 88, 13, 0, Math.PI);
      ctx.fill();
      ctx.stroke();
    }
  }
}

export function paintRiverMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const y = BELT_WALL_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Low river stone embankment & rushing cel rapids ribbon behind viaduct
  ctx.fillStyle = b.wall[2];
  ctx.fillRect(-4, y - 56, BELT_WALL_STRIP_W + 8, 60);
  ctx.fillStyle = b.accent[0];
  for (let wx = 12; wx < BELT_WALL_STRIP_W; wx += 96) {
    ctx.fillRect(wx + variant * 18, y - 42, 46, 5);
    ctx.fillRect(wx + 32, y - 24, 54, 4);
  }
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-6, y - 56);
  ctx.lineTo(BELT_WALL_STRIP_W + 6, y - 56);
  ctx.stroke();

  // Arched stone aqueduct viaduct spans across chunk (open sightlines under arches!)
  ctx.fillStyle = b.wall[0];
  ctx.fillRect(-4, y - 134, BELT_WALL_STRIP_W + 8, 28);
  ctx.fillStyle = b.wall[1];
  ctx.fillRect(-4, y - 114, BELT_WALL_STRIP_W + 8, 8);
  drawAshlarCourses(ctx, 0, y - 134, BELT_WALL_STRIP_W, 28, 2);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-6, y - 134);
  ctx.lineTo(BELT_WALL_STRIP_W + 6, y - 134);
  ctx.moveTo(-6, y - 106);
  ctx.lineTo(BELT_WALL_STRIP_W + 6, y - 106);
  ctx.stroke();

  // Stone viaduct piers & arched waterfall bays
  for (let i = 0; i < 4; i++) {
    const px = i * 256 + 128;
    ctx.fillStyle = b.wall[0];
    ctx.fillRect(px - 26, y - 108, 52, 110);
    ctx.fillStyle = b.wall[1];
    ctx.fillRect(px + 8, y - 106, 16, 108);
    drawInkCrossHatch(ctx, px + 8, y - 100, 14, 94, 9, 0.24);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(px - 26, y - 108, 52, 110);

    // Arch keystone crown + mossy cap
    ctx.fillStyle = b.tuft[0];
    ctx.beginPath();
    ctx.ellipse(px, y - 134, 30, 8, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cascade waterfall pouring through alternating bays
    if ((i + variant) % 2 === 0) {
      const fx = i * 256 + 28;
      ctx.fillStyle = b.wall[2];
      ctx.fillRect(fx, y - 106, 56, 106);
      ctx.fillStyle = b.accent[1];
      ctx.fillRect(fx + 10, y - 104, 11, 100);
      ctx.fillRect(fx + 34, y - 104, 7, 100);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(fx, y - 106, 56, 106);
      // Cel foam clouds at splash base
      ctx.fillStyle = b.accent[1];
      for (const sx of [fx + 8, fx + 28, fx + 48]) {
        ctx.beginPath();
        ctx.arc(sx, y - 2, 14, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      // Wooden watermill wheel + dock piling
      const wx = i * 256 + 216;
      const wy = y - 42;
      ctx.strokeStyle = CEL_INK;
      ctx.fillStyle = b.wood[0];
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(wx, wy, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      for (let sp = 0; sp < 6; sp++) {
        const a = (sp / 6) * Math.PI * 2 + variant * 0.25;
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + Math.cos(a) * 34, wy + Math.sin(a) * 34);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(wx, wy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}
