import { clamp } from '@monkeys-law/shared';
import { CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { fillSurfaceReflection } from '../props/materialReflection.js';
import type { SurfaceCurve } from '../props/materialReflection.js';
import { drawStageItemIcon } from '../weapons/weaponVectorDraw.js';
import { drawCitrusMortarSilhouette, drawPetalBombSilhouette } from './entitySilhouettesFlora.js';
import type { EntitySilhouetteDrawer } from './eventCommon.js';

export { drawCitrusMortarSilhouette, drawPetalBombSilhouette };
export { drawTeslaPylonSilhouette } from './entityPylonDraw.js';

const LOCK_BEVEL: SurfaceCurve = [-0.65, -0.49, -0.38, -0.67, 0.47, -0.52];
const CLAY_LIP: SurfaceCurve = [-0.88, -0.18, -0.79, -0.7, -0.22, -0.73];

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

  ctx.fillStyle = '#B68A52';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-r * 0.82, -r * 0.39);
  ctx.quadraticCurveTo(-r * 0.73, -r * 0.71, r * 0.46, -r * 0.6);
  ctx.lineTo(r * 0.76, -r * 0.42);
  ctx.lineTo(r * 0.66, r * 0.54);
  ctx.quadraticCurveTo(r * 0.28, r * 0.85, -r * 0.58, r * 0.63);
  ctx.lineTo(-r * 0.8, r * 0.39);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#76563D';
  ctx.beginPath();
  ctx.moveTo(r * 0.46, -r * 0.51);
  ctx.lineTo(r * 0.7, -r * 0.37);
  ctx.lineTo(r * 0.59, r * 0.5);
  ctx.quadraticCurveTo(r * 0.22, r * 0.75, -r * 0.54, r * 0.56);
  ctx.quadraticCurveTo(r * 0.34, r * 0.5, r * 0.42, r * 0.31);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#F2CD82';
  fillSurfaceReflection(ctx, LOCK_BEVEL, r, r, 0.5 + Math.sin(time * 5) * 0.45, r * 0.065);
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.moveTo(-r * 0.13, r * 0.02);
  ctx.bezierCurveTo(-r * 0.39, -r * 0.25, r * 0.17, -r * 0.43, r * 0.17, -r * 0.11);
  ctx.quadraticCurveTo(r * 0.18, -r * 0.03, r * 0.07, r * 0.04);
  ctx.lineTo(r * 0.13, r * 0.29);
  ctx.lineTo(-r * 0.15, r * 0.33);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
};

export function drawWaxSeal(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.strokeStyle = CEL_INK;
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.min(2.8, r * 0.17);
  // A seal pressed into clay retains a broken edge and a low lip on its lit side.
  ctx.beginPath();
  ctx.moveTo(-r, r * 0.09);
  ctx.quadraticCurveTo(-r * 0.92, -r * 0.81, -r * 0.29, -r * 0.89);
  ctx.quadraticCurveTo(r * 0.14, -r, r * 0.53, -r * 0.7);
  ctx.lineTo(r * 0.54, -r * 0.54);
  ctx.lineTo(r * 0.77, -r * 0.52);
  ctx.quadraticCurveTo(r * 1.03, -r * 0.24, r * 0.94, r * 0.31);
  ctx.quadraticCurveTo(r * 0.69, r * 0.94, r * 0.13, r * 0.88);
  ctx.lineTo(-r * 0.08, r * 0.96);
  ctx.quadraticCurveTo(-r * 0.91, r * 0.82, -r, r * 0.09);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(55,36,28,0.35)';
  ctx.beginPath();
  ctx.moveTo(r * 0.84, -r * 0.31);
  ctx.quadraticCurveTo(r * 0.94, r * 0.94, -r * 0.47, r * 0.76);
  ctx.quadraticCurveTo(r * 0.57, r * 0.59, r * 0.84, -r * 0.31);
  ctx.fill();
  ctx.fillStyle = '#ECD4AD';
  fillSurfaceReflection(ctx, CLAY_LIP, r, r, 0.42, r * 0.07);
}

export const drawGenericEntitySilhouette: EntitySilhouetteDrawer = (
  ctx,
  ent,
  r,
  time,
  _baseAlpha,
  maxSpriteScale,
) => {
  if (ent.ownerModId === '__engine__' && ent.kind === 'spring_mine' && ent.tag === 'spring_mine') {
    // The trap's splayed feet show the reach of its trigger, even as the casing fades.
    ctx.strokeStyle = '#514439';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.6, r * 0.13);
    ctx.beginPath();
    for (let side = -1; side <= 1; side += 2) {
      ctx.moveTo(side * r * 0.43, r * 0.17);
      ctx.lineTo(side * r * 0.72, r * 0.23);
      ctx.lineTo(side * r * 0.86, r * 0.46);
      ctx.lineTo(side * r * 0.97, r * 0.46);
    }
    ctx.stroke();
    drawStageItemIcon(ctx, 'spring_mine', r * 0.75, time, maxSpriteScale);
    return;
  }
  const color = ent.color || CANVAS_GOLD;
  ctx.fillStyle = color;
  ctx.strokeStyle = CEL_INK;
  ctx.lineJoin = 'round';
  ctx.lineWidth = ent.solid ? 2.8 : 2.4;
  if (ent.solid) {
    drawWaxSeal(ctx, r, color);
  } else {
    // Loose writs turn up at one corner; the creator's mark stays upright on the page.
    const lift =
      r * (0.08 * Math.sin(time * 5.4 + ent.x * 0.02) + 0.12 * clamp(ent.vx / 280, -1, 1));
    ctx.beginPath();
    ctx.moveTo(-r * 0.82, -r * 0.62);
    ctx.quadraticCurveTo(-r * 0.48, -r * 0.91, r * 0.46, -r * 0.77 + lift);
    ctx.lineTo(r * 0.85, -r * 0.43 + lift);
    ctx.quadraticCurveTo(r * 0.71, r * 0.29, r * 0.91, r * 0.65);
    ctx.quadraticCurveTo(r * 0.35, r * 0.89, -r * 0.18, r * 0.74);
    ctx.lineTo(-r * 0.31, r * 0.57);
    ctx.lineTo(-r * 0.34, r * 0.76);
    ctx.lineTo(-r * 0.8, r * 0.67);
    ctx.quadraticCurveTo(-r * 0.64, 0, -r * 0.82, -r * 0.62);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E8D7B4';
    ctx.beginPath();
    ctx.moveTo(r * 0.46, -r * 0.77 + lift);
    ctx.lineTo(r * 0.85, -r * 0.43 + lift);
    ctx.quadraticCurveTo(r * 0.6, -r * 0.46 + lift, r * 0.46, -r * 0.32 + lift);
    ctx.closePath();
    ctx.fill();
  }

  if (ent.emoji) {
    ctx.font = `${Math.round(clamp(r * 0.96, 13, 46))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ent.emoji, 0, 1);
  }
};
