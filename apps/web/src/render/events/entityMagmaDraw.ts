import { CEL_INK } from '../arenaTheme.js';
import type { ColumnSilhouetteDrawer } from './eventColumnSurface.js';
import { drawMagmaJet } from './magmaJetDraw.js';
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
  const flow = time * 5.1 + ent.x * 0.037 + phase;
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
  if (h > 0) drawMagmaJet(ctx, hw, h, flow, alpha);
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
