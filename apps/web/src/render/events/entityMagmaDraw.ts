import { CEL_INK } from '../arenaTheme.js';
import type { ColumnSilhouetteDrawer } from './eventColumnSurface.js';
import { hasWorldBox } from './eventFootprint.js';

export const drawMagmaGeyserSilhouette: ColumnSilhouetteDrawer = (
  ctx,
  ent,
  r,
  time,
  alpha,
  _scale,
  viewport,
  renderY,
  groundOffsetY,
  piercesPlatform = false,
) => {
  if (ent.phase === 'telegraph' && ent.shape === 'column') return;
  const hw = (ent.w ?? Math.max(64, r * 2.6)) * 0.5;
  const hh = (ent.h ?? Math.max(220, r * 7)) * 0.5;
  const fixedColumn = ent.shape === 'column' && hasWorldBox(ent);
  const upright = fixedColumn || Math.abs(ent.rotation ?? 0) <= 0.0005;
  const grounded =
    fixedColumn && groundOffsetY !== undefined && groundOffsetY >= -hh && groundOffsetY <= hh;
  const source = grounded ? groundOffsetY : fixedColumn ? hh : 0;
  const h = source + hh;
  const tail = grounded && piercesPlatform ? hh - source : 0;
  if (h < 1 && tail < 1) return;
  const phase = fixedColumn ? (ent.rotation ?? 0) : 0;
  const sway = Math.sin(time * 8.6 + ent.x * 0.026 + phase) * hw * 0.13;
  ctx.save();
  if (upright && viewport && renderY !== undefined) {
    const top = Math.max(-hh, viewport.top - renderY);
    const bottom = Math.min(source + tail + 3, viewport.bottom - renderY);
    if (bottom <= top) {
      ctx.restore();
      return;
    }
    if (top > -hh || bottom < source + tail + 3) {
      ctx.beginPath();
      ctx.rect(-hw - 2, top, hw * 2 + 4, bottom - top);
      ctx.clip();
    }
  }
  ctx.translate(0, source);
  ctx.strokeStyle = '#5F4239';
  ctx.lineWidth = 2.3;
  ctx.lineJoin = 'round';
  if (tail > 0) {
    ctx.globalAlpha = alpha * 0.76;
    ctx.fillStyle = '#CE7047';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.7, 0);
    ctx.quadraticCurveTo(-hw * 0.34, tail * 0.29, -hw * 0.15, tail);
    ctx.quadraticCurveTo(hw * 0.09, tail * 0.72, hw * 0.14, tail * 0.34);
    ctx.quadraticCurveTo(hw * 0.43, tail * 0.49, hw * 0.7, 0);
    ctx.fill();
  }
  ctx.fillStyle = '#D77849';
  ctx.globalAlpha = alpha * 0.9;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.88, 0);
  ctx.bezierCurveTo(-hw * 0.28, -h * 0.14, -hw * 0.79, -h * 0.19, -hw * 0.65, -h * 0.34);
  ctx.quadraticCurveTo(-hw * 0.38, -h * 0.23, -hw * 0.33, -h * 0.35);
  ctx.bezierCurveTo(-hw * 0.35, -h * 0.53, hw * 0.41 + sway, -h * 0.71, hw * 0.08 + sway, -h);
  ctx.bezierCurveTo(hw * 0.65 + sway, -h * 0.75, -hw * 0.14, -h * 0.57, hw * 0.08, -h * 0.43);
  ctx.quadraticCurveTo(hw * 0.57, -h * 0.46, hw * 0.6, -h * 0.62);
  ctx.bezierCurveTo(hw * 0.83, -h * 0.4, hw * 0.2, -h * 0.24, hw * 0.32, -h * 0.12);
  ctx.lineTo(hw * 0.64, -h * 0.21);
  ctx.quadraticCurveTo(hw * 0.46, -h * 0.1, hw * 0.9, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#F5BD65';
  ctx.beginPath();
  ctx.moveTo(-hw * 0.52, -1);
  ctx.quadraticCurveTo(-hw * 0.05, -h * 0.14, -hw * 0.3, -h * 0.25);
  ctx.bezierCurveTo(hw * 0.06, -h * 0.18, -hw * 0.12, -h * 0.44, hw * 0.25 + sway, -h * 0.64);
  ctx.bezierCurveTo(hw * 0.05, -h * 0.39, hw * 0.26, -h * 0.33, hw * 0.1, -h * 0.23);
  ctx.quadraticCurveTo(hw * 0.36, -h * 0.28, hw * 0.39, -h * 0.33);
  ctx.quadraticCurveTo(hw * 0.11, -h * 0.12, hw * 0.42, 0);
  ctx.closePath();
  ctx.fill();
  if (grounded) {
    ctx.fillStyle = CEL_INK;
    ctx.beginPath();
    ctx.moveTo(-hw, 0);
    ctx.lineTo(-hw * 0.56, -4);
    ctx.lineTo(-hw * 0.41, -1);
    ctx.lineTo(hw * 0.2, -3.5);
    ctx.lineTo(hw * 0.35, -1);
    ctx.lineTo(hw, 0);
    ctx.lineTo(hw * 0.17, 1.5);
    ctx.lineTo(-hw * 0.12, -0.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
};
