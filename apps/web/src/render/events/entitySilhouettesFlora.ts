import { CANVAS_VERMILION_BRIGHT, CEL_INK } from '../arenaTheme.js';
import type { EntitySilhouetteDrawer } from './eventCommon.js';

/**
 * Layered two-tier cel-shaded blossom bomb with notched sculpted rose petals, inner blush
 * layer, and spiked golden stamen core.
 */
export const drawPetalBombSilhouette: EntitySilhouetteDrawer = (ctx, _ent, r, time) => {
  const pulse = 1 + Math.sin(time * 18) * 0.08;
  ctx.save();
  ctx.rotate(time * 2.4);
  ctx.scale(pulse, pulse);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 5 + Math.sin(i * 2.3) * 0.12);
    ctx.scale(1, 0.94 + Math.sin(1.5 + i * 2) * 0.1);
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-r * 0.52, -r * 0.45, -r * 0.24, -r * 1.06);
    ctx.lineTo(0, -r * 0.84);
    ctx.lineTo(r * 0.24, -r * 1.06);
    ctx.quadraticCurveTo(r * 0.52, -r * 0.45, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#E11D48';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.14);
    ctx.lineTo(-r * 0.16, -r * 0.54);
    ctx.lineTo(r * 0.16, -r * 0.54);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = '#FFE4E6';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 5 + Math.PI / 5);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-r * 0.26, -r * 0.34, 0, -r * 0.64);
    ctx.quadraticCurveTo(r * 0.26, -r * 0.34, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = '#FFE066';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, r * 0.07);
  ctx.bezierCurveTo(-r * 0.42, -r * 0.21, -r * 0.06, -r * 0.36, r * 0.09, -r * 0.17);
  ctx.quadraticCurveTo(r * 0.36, -r * 0.23, r * 0.28, r * 0.04);
  ctx.quadraticCurveTo(r * 0.1, r * 0.34, -r * 0.3, r * 0.07);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFF1BB';
  ctx.beginPath();
  ctx.ellipse(-r * 0.12, -r * 0.1, r * 0.09, r * 0.055, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

/**
 * Layered cel-shaded finned citrus mortar shell with stabilizer tail fins, segmented
 * 2-tone citrus fuselage, beveled vermilion nose cone, and crackling fuse tip.
 */
export const drawCitrusMortarSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const ang = ent.vx === 0 && ent.vy === 0 ? 0 : Math.atan2(ent.vy, ent.vx);
  ctx.save();
  ctx.rotate(ang);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.fillStyle = '#EAB308';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-r * 1.06, -r * 0.74);
  ctx.lineTo(-r * 0.28, -r * 0.36);
  ctx.lineTo(-r * 0.28, r * 0.36);
  ctx.lineTo(-r * 1.06, r * 0.74);
  ctx.lineTo(-r * 0.76, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#84CC16';
  ctx.beginPath();
  ctx.moveTo(-r * 0.62, -r * 0.42);
  ctx.quadraticCurveTo(r * 0.14, -r * 0.66, r * 0.68, -r * 0.36);
  ctx.lineTo(r * 0.68, r * 0.36);
  ctx.quadraticCurveTo(r * 0.14, r * 0.66, -r * 0.62, r * 0.42);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#4D7C0F';
  ctx.beginPath();
  ctx.moveTo(-r * 0.6, r * 0.06);
  ctx.lineTo(r * 0.68, r * 0.06);
  ctx.lineTo(r * 0.68, r * 0.36);
  ctx.quadraticCurveTo(r * 0.14, r * 0.66, -r * 0.62, r * 0.42);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(-r * 0.16, -r * 0.48, r * 0.22, r * 0.96);
  ctx.beginPath();
  ctx.moveTo(-r * 0.62, -r * 0.42);
  ctx.quadraticCurveTo(r * 0.14, -r * 0.66, r * 0.68, -r * 0.36);
  ctx.lineTo(r * 0.68, r * 0.36);
  ctx.quadraticCurveTo(r * 0.14, r * 0.66, -r * 0.62, r * 0.42);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = CANVAS_VERMILION_BRIGHT;
  ctx.beginPath();
  ctx.moveTo(r * 0.64, -r * 0.36);
  ctx.quadraticCurveTo(r * 1.18, -r * 0.16, r * 1.18, 0);
  ctx.quadraticCurveTo(r * 1.18, r * 0.16, r * 0.64, r * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFFDF5';
  ctx.beginPath();
  ctx.moveTo(r * 0.74, -r * 0.22);
  ctx.lineTo(r * 1.02, -r * 0.08);
  ctx.lineTo(r * 0.78, -r * 0.06);
  ctx.closePath();
  ctx.fill();

  const sp = 4.5 + Math.sin(time * 36) * 2;
  ctx.fillStyle = '#FFE14D';
  ctx.beginPath();
  ctx.moveTo(-r * 0.92 - sp, 0);
  ctx.lineTo(-r * 0.92, -sp * 0.55);
  ctx.lineTo(-r * 0.92 + sp * 0.5, 0);
  ctx.lineTo(-r * 0.92, sp * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
};
