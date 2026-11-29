import { CEL_INK } from '../arenaTheme.js';
import { hasWorldBox, SKY_SOURCE_PADDING, visibleColumnTop } from './eventFootprint.js';
import type { ColumnSilhouetteDrawer } from './eventColumnSurface.js';

const STORM_BLUE = '#586B86';
const ARC_BLUE = '#91D6E6';
const ARC_LIGHT = '#FFF1CD';

function drawChargedAir(
  ctx: CanvasRenderingContext2D,
  hw: number,
  top: number,
  bottom: number,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(0, top);
  ctx.scale(1, bottom - top);
  ctx.globalAlpha = alpha * 0.58;
  ctx.fillStyle = STORM_BLUE;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.52, 0);
  ctx.bezierCurveTo(-hw * 0.72, 0.38, -hw * 0.32, 0.7, -hw, 1);
  ctx.quadraticCurveTo(-hw * 0.22, 0.92, -hw * 0.15, 1);
  ctx.quadraticCurveTo(hw * 0.4, 0.97, hw, 1);
  ctx.bezierCurveTo(hw * 0.52, 0.72, hw * 0.93, 0.45, hw * 0.47, 0.15);
  ctx.quadraticCurveTo(hw * 0.35, 0.51, hw * 0.06, 0.55);
  ctx.quadraticCurveTo(-hw * 0.26, 0.33, -hw * 0.52, 0);
  ctx.fill();
  ctx.restore();
}

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = '#586777';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-24, 5);
  ctx.quadraticCurveTo(-30, -5, -17, -7);
  ctx.bezierCurveTo(-16, -18, 0, -18, 6, -8);
  ctx.quadraticCurveTo(18, -13, 20, -4);
  ctx.quadraticCurveTo(29, -2, 25, 5);
  ctx.quadraticCurveTo(21, 9, 10, 7);
  ctx.quadraticCurveTo(0, 13, -8, 8);
  ctx.quadraticCurveTo(-19, 11, -24, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#92A4AB';
  ctx.beginPath();
  ctx.moveTo(-20, -4);
  ctx.quadraticCurveTo(-14, -6, -12, -7);
  ctx.quadraticCurveTo(-6, -16, 2, -11);
  ctx.quadraticCurveTo(-5, -12, -10, -4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWarning(
  ctx: CanvasRenderingContext2D,
  hw: number,
  top: number,
  end: number,
  time: number,
  progress: number,
  alpha: number,
): void {
  const h = end - top;
  const count = Math.min(7, Math.max(2, Math.ceil(h / 112)));
  const fall = time * 0.46 + progress * 0.55;
  ctx.fillStyle = '#88707E';
  ctx.strokeStyle = ARC_LIGHT;
  ctx.lineWidth = 1.3;
  for (let i = 0; i < count; i++) {
    const t = ((((i + fall) % count) + count) % count) / count;
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * hw * (0.62 + 0.18 * Math.cos(i + 7 * t));
    const y = top + t * h;
    const len = Math.min(16 + progress * 8, h * 0.1, end - y);
    const lean = side * Math.min(hw * 0.19, 6);
    ctx.globalAlpha = alpha * Math.sin(t * Math.PI) * (0.46 + progress * 0.46);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - lean * 0.4, y + len * 0.48, x + lean, y + len);
    ctx.lineTo(x + lean + side * 1.8, y + len * 0.74);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x, y + len * 0.44, x + lean, y + len);
    ctx.stroke();
  }
}

/** A single tapering discharge, with broad turns and small reverse barbs between them. */
function drawArc(
  ctx: CanvasRenderingContext2D,
  hw: number,
  top: number,
  end: number,
  bend: number,
  alpha: number,
  accent: string,
): void {
  const h = end - top;
  const s = bend * Math.min(48, hw * 0.88, h * 0.42);
  ctx.save();
  ctx.translate(0, top);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#3E4653';
  ctx.lineWidth = 1.45;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(-s * 0.46, 0);
  ctx.quadraticCurveTo(-s * 0.52, h * 0.18, s * 0.25, h * 0.32);
  ctx.lineTo(0, h * 0.3);
  ctx.quadraticCurveTo(-s * 0.11, h * 0.43, -s * 0.61, h * 0.56);
  ctx.lineTo(-s * 0.18, h * 0.536);
  ctx.quadraticCurveTo(-s * 0.02, h * 0.64, s * 0.22, h * 0.7);
  ctx.lineTo(-s * 0.05, h * 0.685);
  ctx.quadraticCurveTo(-s * 0.14, h * 0.83, 0, h);
  ctx.quadraticCurveTo(s * 0.03, h * 0.85, s * 0.19, h * 0.715);
  ctx.lineTo(s * 0.46, h * 0.737);
  ctx.quadraticCurveTo(s * 0.12, h * 0.63, -s * 0.04, h * 0.519);
  ctx.lineTo(-s * 0.37, h * 0.538);
  ctx.quadraticCurveTo(s * 0.03, h * 0.435, s * 0.17, h * 0.329);
  ctx.lineTo(s * 0.51, h * 0.353);
  ctx.quadraticCurveTo(-s * 0.38, h * 0.18, -s * 0.46, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (hw > 16 && h > 90) {
    ctx.fillStyle = '#81BACD';
    ctx.beginPath();
    ctx.moveTo(-s * 0.51, h * 0.55);
    ctx.lineTo(-s * 0.88, h * 0.59);
    ctx.lineTo(-s * 0.67, h * 0.583);
    ctx.quadraticCurveTo(-s * 0.88, h * 0.622, -s * 0.95, h * 0.662);
    ctx.lineTo(-s * 0.55, h * 0.574);
    ctx.lineTo(-s * 0.72, h * 0.579);
    ctx.lineTo(-s * 0.39, h * 0.548);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = ARC_LIGHT;
  ctx.beginPath();
  ctx.moveTo(-s * 0.38, h * 0.535);
  ctx.quadraticCurveTo(-s * 0.03, h * 0.436, s * 0.12, h * 0.321);
  ctx.lineTo(s * 0.36, h * 0.338);
  ctx.lineTo(s * 0.06, h * 0.311);
  ctx.quadraticCurveTo(-s * 0.05, h * 0.43, -s * 0.38, h * 0.535);
  ctx.moveTo(s * 0.3, h * 0.71);
  ctx.lineTo(s * 0.03, h * 0.697);
  ctx.quadraticCurveTo(-s * 0.09, h * 0.84, 0, h);
  ctx.quadraticCurveTo(-s * 0.01, h * 0.82, s * 0.1, h * 0.711);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGroundCharge(
  ctx: CanvasRenderingContext2D,
  hw: number,
  floor: number,
  progress: number,
  discharge: boolean,
): void {
  ctx.save();
  ctx.translate(0, floor);
  const tooth = Math.min(hw * 0.38, 8 + progress * 8);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.3;
  ctx.fillStyle = discharge ? '#587384' : '#A76C54';
  ctx.beginPath();
  ctx.moveTo(-hw, 0);
  ctx.quadraticCurveTo(-hw * 0.85, -1, -hw * 0.77, -tooth);
  ctx.lineTo(-hw * 0.72, -3.5);
  ctx.lineTo(-hw * 0.51, -5);
  ctx.lineTo(-hw * 0.58, -2.5);
  ctx.lineTo(-hw * 0.26, -1);
  ctx.lineTo(-hw * 0.11, -3);
  ctx.lineTo(hw * 0.05, -1);
  ctx.lineTo(hw * 0.46, -3.5);
  ctx.lineTo(hw * 0.41, -5.5);
  ctx.lineTo(hw * 0.69, -4);
  ctx.quadraticCurveTo(hw * 0.8, -5, hw * 0.85, -tooth * 0.7);
  ctx.quadraticCurveTo(hw * 0.86, -3, hw, 0);
  ctx.lineTo(hw * 0.69, 1.5);
  ctx.lineTo(hw * 0.49, -0.3);
  ctx.lineTo(hw * 0.05, 2.5);
  ctx.lineTo(-hw * 0.15, 0.8);
  ctx.lineTo(-hw * 0.4, 2);
  ctx.lineTo(-hw * 0.58, 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = discharge ? ARC_LIGHT : '#FFD69A';
  ctx.lineWidth = 1.85;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.91, -0.2);
  ctx.lineTo(-hw * 0.76, -tooth * 0.5);
  ctx.lineTo(-hw * 0.71, -1.6);
  ctx.lineTo(-hw * 0.51, -2.4);
  ctx.moveTo(hw * 0.16, -0.2);
  ctx.lineTo(hw * 0.47, -1.8);
  ctx.lineTo(hw * 0.68, -0.5);
  ctx.lineTo(hw * 0.83, -tooth * 0.33);
  ctx.stroke();
  if (!discharge) {
    const lift = Math.min(14, hw * 0.34) * (0.45 + progress * 0.55);
    ctx.fillStyle = '#F0A868';
    ctx.strokeStyle = '#61473F';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.27, -6);
    ctx.quadraticCurveTo(-hw * 0.39, -6 - lift * 0.3, -hw * 0.34, -6 - lift);
    ctx.quadraticCurveTo(-hw * 0.2, -6 - lift * 0.54, -hw * 0.27, -6);
    ctx.moveTo(hw * 0.6, -7);
    ctx.quadraticCurveTo(hw * 0.47, -7 - lift * 0.53, hw * 0.63, -7 - lift * 0.8);
    ctx.quadraticCurveTo(hw * 0.66, -7 - lift * 0.4, hw * 0.6, -7);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export const drawLightningBoltSilhouette: ColumnSilhouetteDrawer = (
  ctx,
  ent,
  r,
  time,
  baseAlpha,
  _maxSpriteScale,
  viewport,
  renderY,
  groundOffsetY,
  piercesPlatform = false,
) => {
  const column = ent.shape === 'column';
  const fixedColumn = column && hasWorldBox(ent);
  const hw = (ent.w ?? (column ? Math.max(48, r * 2.2) : r * 2)) * 0.5;
  const hh = (ent.h ?? (column ? Math.max(240, r * 8) : r * 2)) * 0.5;
  const accent = ent.color && ent.color !== '#38BDF8' ? ent.color : ARC_BLUE;
  const seed = ent.x * 0.057 + ent.y * 0.017 + (fixedColumn ? (ent.rotation ?? 0) : 0);
  const bend = (Math.sin(seed) < 0 ? -1 : 1) * (1 + 0.13 * Math.sin(time * 11 + seed));
  ctx.save();
  try {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (!column) {
      drawArc(ctx, hw, -hh, hh, bend, baseAlpha, accent);
      return;
    }
    const upright = fixedColumn || Math.abs(ent.rotation ?? 0) <= 0.0005;
    const viewTop =
      upright && viewport && renderY !== undefined ? viewport.top - renderY : -Infinity;
    const viewBottom =
      upright && viewport && renderY !== undefined ? viewport.bottom - renderY : Infinity;
    const grounded =
      upright && groundOffsetY !== undefined && groundOffsetY >= -hh && groundOffsetY <= hh;
    // Old snapshots without a column box emit at the entity's center.
    const tip = grounded ? groundOffsetY : fixedColumn ? hh : 0;
    // A clipped end has no impact or source. The view merely cuts through the discharge.
    const bottom = piercesPlatform ? hh : tip;
    const top = visibleColumnTop(hh, viewTop, bottom);
    const end = Math.min(bottom, viewBottom);
    if (top >= end) return;
    if (viewBottom < bottom) {
      ctx.beginPath();
      ctx.rect(-hw, top, hw * 2, end - top);
      ctx.clip();
    }
    const warning = ent.phase === 'telegraph';
    const progress = warning ? (ent.telegraphProgress ?? 0.5) : 1;
    drawChargedAir(ctx, hw, top, end, baseAlpha * (warning ? 0.12 + 0.09 * progress : 0.1));
    if (!grounded || tip > viewBottom) {
      // Suspended cuts mark the sides when the surface is outside the view.
      const mid = (top + end) * 0.5;
      const length = Math.min(20, (end - top) * 0.12);
      ctx.fillStyle = '#778A9A';
      ctx.globalAlpha = baseAlpha * (warning ? 0.49 : 0.56);
      ctx.beginPath();
      for (let side = -1; side <= 1; side += 2) {
        const y = mid + side * length * 0.75;
        ctx.moveTo(side * hw, y - length);
        ctx.quadraticCurveTo(side * (hw - 1.2), y, side * (hw - 5), y + length);
        ctx.quadraticCurveTo(side * hw, y + 2, side * hw, y - length);
      }
      ctx.fill();
    }
    if (warning) {
      drawWarning(ctx, hw, top, end, time + seed, progress, baseAlpha);
    } else {
      const decay = ent.phase === 'decay';
      if (top < tip) {
        drawArc(
          ctx,
          hw,
          top,
          tip,
          bend * (decay ? 0.58 : 1),
          baseAlpha * (decay ? 0.68 : 0.94),
          accent,
        );
      }
      if (grounded && end > tip) {
        // A strike passes through the platform for the rest of its actual hitbox.
        const tail = hh - tip;
        ctx.globalAlpha = baseAlpha * (decay ? 0.44 : 0.72);
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(-2, tip);
        ctx.quadraticCurveTo(
          hw * 0.22 * bend,
          tip + tail * 0.24,
          -hw * 0.11 * bend,
          tip + tail * 0.55,
        );
        ctx.quadraticCurveTo(hw * 0.1 * bend, tip + tail * 0.75, 0, hh);
        ctx.quadraticCurveTo(
          -hw * 0.21 * bend,
          tip + tail * 0.64,
          -hw * 0.18 * bend,
          tip + tail * 0.52,
        );
        ctx.quadraticCurveTo(hw * 0.12 * bend, tip + tail * 0.16, -2, tip);
        ctx.fill();
      }
    }
    if (-hh > viewTop + SKY_SOURCE_PADDING) {
      ctx.globalAlpha = baseAlpha * (warning ? 0.66 : 0.84);
      drawCloud(ctx, -bend * hw * 0.22, -hh, Math.min(1.18, hw / 33, hh / 45));
    }
    if (grounded && tip >= viewTop && tip <= viewBottom && ent.phase !== 'decay') {
      ctx.globalAlpha = baseAlpha * (0.74 + progress * 0.2);
      drawGroundCharge(ctx, hw, tip, progress, !warning);
    }
  } finally {
    ctx.restore();
  }
};
