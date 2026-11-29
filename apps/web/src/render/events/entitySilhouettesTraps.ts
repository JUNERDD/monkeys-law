import { clamp } from '@monkeys-law/shared';
import { CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { traceRegularPolygon } from '../canvasShapes.js';
import { drawCitrusMortarSilhouette, drawPetalBombSilhouette } from './entitySilhouettesFlora.js';
import type { EntitySilhouetteDrawer } from './eventCommon.js';

export { drawCitrusMortarSilhouette, drawPetalBombSilhouette };
export { drawTeslaPylonSilhouette } from './entityPylonDraw.js';

export const drawAcidFlaskSilhouette: EntitySilhouetteDrawer = (ctx, _ent, r, time) => {
  const wobble = Math.sin(time * 12) * 0.14;
  ctx.save();
  ctx.rotate(wobble);

  ctx.fillStyle = 'rgba(236, 252, 203, 0.9)';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.28, -r * 0.96);
  ctx.lineTo(r * 0.28, -r * 0.96);
  ctx.lineTo(r * 0.24, -r * 0.42);
  ctx.lineTo(r * 0.94, r * 0.78);
  ctx.quadraticCurveTo(r * 0.96, r * 0.98, r * 0.72, r * 0.98);
  ctx.lineTo(-r * 0.72, r * 0.98);
  ctx.quadraticCurveTo(-r * 0.96, r * 0.98, -r * 0.94, r * 0.78);
  ctx.lineTo(-r * 0.24, -r * 0.42);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#84CC16';
  ctx.beginPath();
  ctx.moveTo(-r * 0.56, r * 0.15);
  ctx.lineTo(r * 0.56, r * 0.15);
  ctx.lineTo(r * 0.84, r * 0.84);
  ctx.lineTo(-r * 0.84, r * 0.84);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#8E5B32';
  ctx.fillRect(-r * 0.26, -r * 1.12, r * 0.52, r * 0.22);
  ctx.strokeRect(-r * 0.26, -r * 1.12, r * 0.52, r * 0.22);

  const fizz = (time * 3.5) % 1;
  ctx.fillStyle = '#BEF264';
  ctx.beginPath();
  ctx.arc(-r * 0.2, r * 0.58 - fizz * r * 0.4, r * 0.13, 0, Math.PI * 2);
  ctx.arc(r * 0.22, r * 0.72 - ((fizz + 0.5) % 1) * r * 0.4, r * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

export const drawVaultTrapSilhouette: EntitySilhouetteDrawer = (ctx, _ent, r, time) => {
  const hover = Math.sin(time * 6) * 3;
  ctx.save();
  ctx.translate(0, hover);

  const gap = r * (0.15 + 0.07 * Math.sin(time * 5));
  ctx.strokeStyle = CEL_INK;
  ctx.fillStyle = '#92764D';
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  for (let side = -1; side <= 1; side += 2) {
    ctx.beginPath();
    ctx.moveTo(side * r * 0.62, r * 0.55);
    ctx.quadraticCurveTo(side * (r + gap), r * 0.25, side * (r + gap), -r * 0.48);
    ctx.lineTo(side * r * 0.76, -r * 0.2);
    ctx.lineTo(side * r * 0.57, r * 0.03);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = '#E8B838';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  traceRegularPolygon(ctx, 8, r * 0.95, Math.PI / 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#242026';
  traceRegularPolygon(ctx, 4, r * 0.56, 0);
  ctx.fill();
  ctx.fillStyle = '#FEF08A';
  traceRegularPolygon(ctx, 4, r * 0.24, Math.PI / 4);
  ctx.fill();
  ctx.restore();
};

export const drawGenericEntitySilhouette: EntitySilhouetteDrawer = (ctx, ent, r) => {
  const color = ent.color || CANVAS_GOLD;
  ctx.fillStyle = color;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = ent.solid ? 2.8 : 2.4;
  traceRegularPolygon(ctx, 6, r * 1.05, -Math.PI * 0.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(24, 20, 18, 0.22)';
  ctx.beginPath();
  ctx.moveTo(-r * 0.86, r * 0.51);
  ctx.lineTo(0, ent.solid ? r * 0.12 : -r * 0.36);
  ctx.lineTo(r * 0.86, -r * 0.5);
  ctx.lineTo(r * 0.86, r * 0.5);
  ctx.lineTo(0, r);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-r * 0.45, -r * 0.52);
  ctx.lineTo(r * 0.45, -r * 0.52);
  ctx.stroke();

  if (ent.emoji) {
    ctx.font = `${Math.round(clamp(r * 0.96, 13, 46))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ent.emoji, 0, 1);
  }
};
