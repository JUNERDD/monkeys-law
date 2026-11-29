import { CEL_INK } from '../arenaTheme.js';
import { fillStrokeClosed, hashUnit, type BeltBiomeSpec } from './beltBiomePalettes.js';

/** Broken mortar joints and chipped light-catching edges on a continuous stone face. */
export function drawCourtyardMasonry(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  courseH: number,
  blockW: number,
  seed: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.lineCap = 'round';
  for (let row = 0; row * courseH < h; row++) {
    const top = y + row * courseH;
    let left = x - (row % 2) * blockW * 0.54 - 8;
    for (let col = 0; left < x + w; col++) {
      const grain = hashUnit(seed + row * 49 + col * 13);
      const right = left + blockW * (0.7 + grain * 0.62);
      const nick = 1.5 + grain * 2.5;
      ctx.fillStyle = grain > 0.5 ? 'rgba(249,226,184,0.09)' : 'rgba(52,65,68,0.08)';
      ctx.fillRect(left + 1, top + 1, right - left - 2, courseH - 2);
      ctx.strokeStyle = 'rgba(47,48,45,0.36)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(right - nick, top + 1);
      ctx.lineTo(right, top + nick + 1);
      ctx.lineTo(right - 1, top + courseH);
      ctx.lineTo(left + (right - left) * grain * 0.45, top + courseH);
      ctx.stroke();
      if (grain > 0.46) {
        ctx.strokeStyle = 'rgba(255,238,206,0.26)';
        ctx.beginPath();
        ctx.moveTo(left + 3, top + 2);
        ctx.lineTo(left + 9 + grain * blockW * 0.32, top + 2);
        ctx.stroke();
      }
      if (grain > 0.77) {
        ctx.strokeStyle = 'rgba(62,69,65,0.28)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(right - 9, top + courseH - 1.5);
        ctx.lineTo(right - 5, top + courseH - 5);
        ctx.moveTo(right - 5.5, top + courseH - 2);
        ctx.lineTo(right - 3, top + courseH - 4);
        ctx.stroke();
      }
      left = right;
    }
  }
  ctx.restore();
}

export function drawStoneCap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  b: BeltBiomeSpec,
): void {
  ctx.beginPath();
  ctx.moveTo(x - 2, y);
  ctx.lineTo(x + w + 2, y);
  ctx.lineTo(x + w - 1, y + h - 2);
  ctx.lineTo(x + w - 4, y + h);
  ctx.lineTo(x + 3, y + h);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 1.8);
  ctx.fillStyle = b.wall[2];
  ctx.fillRect(x, y + 1, w, 2);
}

/** The open end of this arch sits below the wall or pier on which it is painted. */
export function traceStoneArch(
  ctx: CanvasRenderingContext2D,
  cx: number,
  springY: number,
  rx: number,
  ry: number,
  bottom: number,
): void {
  ctx.beginPath();
  ctx.moveTo(cx - rx, bottom);
  ctx.lineTo(cx - rx, springY);
  ctx.ellipse(cx, springY, rx, ry, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(cx + rx, bottom);
}

export function drawArchRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  springY: number,
  rx: number,
  ry: number,
  bottom: number,
  band: number,
  b: BeltBiomeSpec,
): void {
  traceStoneArch(ctx, cx, springY, rx, ry, bottom);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = band + 2.8;
  ctx.stroke();
  ctx.strokeStyle = b.wall[0];
  ctx.lineWidth = band;
  ctx.stroke();
  ctx.strokeStyle = b.wall[2];
  ctx.lineWidth = band * 0.42;
  ctx.beginPath();
  ctx.ellipse(cx, springY, rx + band * 0.21, ry + band * 0.21, 0, Math.PI, Math.PI * 1.69);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(42,42,39,0.60)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let stone = 1; stone < 8; stone++) {
    const angle = Math.PI + (stone / 8) * Math.PI;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    ctx.moveTo(cx + (rx - band * 0.45) * dx, springY + (ry - band * 0.45) * dy);
    ctx.lineTo(cx + (rx + band * 0.47) * dx, springY + (ry + band * 0.47) * dy);
  }
  ctx.stroke();
  const peak = springY - ry;
  ctx.beginPath();
  ctx.moveTo(cx - band * 0.77, peak - band * 0.8);
  ctx.lineTo(cx + band * 0.77, peak - band * 0.8);
  ctx.lineTo(cx + band * 0.4, peak + band * 0.72);
  ctx.lineTo(cx - band * 0.4, peak + band * 0.72);
  fillStrokeClosed(ctx, b.wall[2], 'rgba(42,42,39,0.76)', 1.5);
}

export function drawCourtyardStandard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  b: BeltBiomeSpec,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.quadraticCurveTo(1, 3, 10, 0);
  ctx.lineTo(9, 32);
  ctx.lineTo(1, 42);
  ctx.lineTo(-8, 36);
  fillStrokeClosed(ctx, b.accent[0], CEL_INK, 1.8);
  ctx.fillStyle = 'rgba(35,28,29,0.22)';
  ctx.beginPath();
  ctx.moveTo(4, 2);
  ctx.lineTo(8, 2);
  ctx.lineTo(8, 31);
  ctx.lineTo(4, 38);
  ctx.fill();
  ctx.strokeStyle = b.accent[1];
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-5, 29);
  ctx.lineTo(1, 34);
  ctx.lineTo(6, 28);
  ctx.moveTo(-4, 13);
  ctx.lineTo(-2, 20);
  ctx.lineTo(4, 20);
  ctx.lineTo(6, 13);
  ctx.lineTo(2, 16);
  ctx.lineTo(1, 10);
  ctx.lineTo(-1, 16);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#526D69';
  ctx.fillRect(-12, -2, 25, 3.5);
  ctx.restore();
}

export function drawCourtyardRoof(
  ctx: CanvasRenderingContext2D,
  x: number,
  eave: number,
  w: number,
  rise: number,
  hip: number,
): void {
  const ridge = eave - rise;
  ctx.beginPath();
  ctx.moveTo(x - 5, eave);
  ctx.quadraticCurveTo(x + 4, eave - 2, x + hip, ridge);
  ctx.lineTo(x + w - hip, ridge);
  ctx.quadraticCurveTo(x + w - 4, eave - 2, x + w + 5, eave);
  fillStrokeClosed(ctx, '#637D89', CEL_INK, 2.8);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#495F6C';
  ctx.beginPath();
  ctx.moveTo(x + w - hip, ridge);
  ctx.lineTo(x + w + 7, eave + 2);
  ctx.lineTo(x + w - hip - 11, eave + 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(39,53,60,0.54)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let row = 0; ridge + row * 7 < eave; row++) {
    const sy = ridge + row * 7;
    for (let sx = x + (row % 2) * 9; sx < x + w + 6; sx += 18) {
      if (hashUnit(sx * 3 + row * 31) > 0.72) {
        ctx.fillStyle = 'rgba(196,206,192,0.18)';
        ctx.fillRect(sx + 3, sy + 2, 13, 4.4);
      }
      ctx.moveTo(sx + 2, sy + 2);
      ctx.lineTo(sx, sy + 7);
      ctx.lineTo(sx + 15, sy + 7);
    }
  }
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#A2AFAC';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + hip + 1, ridge + 1.4);
  ctx.lineTo(x + w - hip - 1, ridge + 1.4);
  ctx.stroke();
  ctx.fillStyle = '#384B50';
  ctx.fillRect(x - 3, eave + 1, w + 6, 3);
}
