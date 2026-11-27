import { CEL_INK } from '../mascot/celArtStyle.js';
import type { WeaponVectorDrawer } from './types.js';

/**
 * Canonical hand-inked cel-vector ranged & elemental staff weapons
 * (`slime_blaster`, `railgun`, `frost_staff`, `lightning_rod`).
 * Preserves strictly horizontal `+X` orientation in `'held'` mode for recoil/aim invariants.
 */

export const drawSlimeBlasterVector: WeaponVectorDrawer = (ctx, opts) => {
  const { mode, scale: r, angle, swinging, swingFade } = opts;
  const isIcon = mode === 'icon';

  if (isIcon) {
    ctx.translate(-r * 0.56, -r * 0.04);
  } else {
    ctx.rotate(angle);
  }

  const u = isIcon ? r * 0.96 : r;
  const barrelH = isIcon ? u * 0.46 : 12;
  const barrelY = isIcon ? -u * 0.3 : -7;
  const inkW = isIcon ? 2.0 : 2.6;

  if (isIcon) {
    ctx.fillStyle = '#65A30D';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = inkW;
    ctx.beginPath();
    ctx.roundRect(u * 0.1, barrelY + barrelH - 2, u * 0.34, u * 0.52, 3);
    ctx.fill();
    ctx.stroke();
  }

  // Main 2-tone cel blaster receiver
  ctx.fillStyle = isIcon ? '#84CC16' : '#4D7C0F';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.roundRect(-4, barrelY, u * 1.18, barrelH, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#A3E635';
  ctx.beginPath();
  ctx.roundRect(4, barrelY + 2, u * 0.55, Math.max(4, barrelH * 0.48), 2.5);
  ctx.fill();

  ctx.fillStyle = '#BEF264';
  ctx.beginPath();
  if (isIcon) {
    ctx.arc(u * 1.18, barrelY + barrelH * 0.5, u * 0.18, 0, Math.PI * 2);
  } else {
    ctx.roundRect(u * 1.05, -8.5, 6.5, 15, 2.5);
  }
  ctx.fill();
  ctx.stroke();

  if (!isIcon && swinging) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(u * 1.32, -1, 5.2 * swingFade, 0, Math.PI * 2);
    ctx.fill();
  }
};

export const drawRailgunVector: WeaponVectorDrawer = (ctx, opts) => {
  const { mode, scale: r, angle, swinging, time } = opts;
  const isIcon = mode === 'icon';

  if (isIcon) {
    ctx.translate(-r * 0.52, -r * 0.05);
  } else {
    ctx.rotate(angle);
  }

  const u = isIcon ? r * 0.92 : r;
  const railH = isIcon ? u * 0.24 : 6;
  const topY = isIcon ? -u * 0.38 : -8;
  const botY = isIcon ? u * 0.12 : 2;
  const len = u * 1.55;
  const inkW = isIcon ? 2.0 : 2.6;

  if (isIcon) {
    ctx.fillStyle = '#312E81';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = inkW;
    ctx.beginPath();
    ctx.roundRect(-u * 0.24, -u * 0.08, u * 0.36, u * 0.68, 3);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = '#4F46E5';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.roundRect(-6, topY, len, railH, 2.5);
  ctx.roundRect(-6, botY, len, railH, 2.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(-2, topY + railH, u * 1.45, Math.max(3, botY - (topY + railH)));

  if (!isIcon) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(u * 1.45, 0, (swinging ? 5.4 : 3.4) + Math.sin(time * 24) * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
};

export const drawFrostStaffVector: WeaponVectorDrawer = (ctx, opts) => {
  const { mode, scale: r, angle } = opts;
  const isIcon = mode === 'icon';

  if (isIcon) {
    ctx.translate(-r * 0.42, r * 0.42);
    ctx.rotate(-0.78);
  } else {
    ctx.rotate(angle);
  }

  const u = isIcon ? r * 0.8 : r;
  const inkW = isIcon ? 2.0 : 2.6;

  // Inked frost staff shaft
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = isIcon ? Math.max(4.6, u * 0.34) : 7.2;
  ctx.beginPath();
  ctx.moveTo(-u * 0.32, isIcon ? 0 : 6);
  ctx.lineTo(u * 1.15, isIcon ? 0 : -8);
  ctx.stroke();
  ctx.strokeStyle = '#0369A1';
  ctx.lineWidth = isIcon ? Math.max(2.4, u * 0.18) : 3.6;
  ctx.stroke();

  // Faceted 2-tone cel crystal crown
  const cx = u * 1.25;
  const cy = isIcon ? 0 : -9;
  const rx = isIcon ? u * 0.42 : u * 0.34;
  const ry = isIcon ? u * 0.42 : 9.5;
  ctx.fillStyle = '#38BDF8';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#E0F2FE';
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry * 0.65);
  ctx.lineTo(cx + rx * 0.45, cy - ry * 0.1);
  ctx.lineTo(cx, cy + ry * 0.2);
  ctx.lineTo(cx - rx * 0.45, cy - ry * 0.1);
  ctx.closePath();
  ctx.fill();
};

export const drawLightningRodVector: WeaponVectorDrawer = (ctx, opts) => {
  const { mode, scale: r, angle, time } = opts;
  const isIcon = mode === 'icon';

  if (isIcon) {
    ctx.translate(-r * 0.4, r * 0.42);
    ctx.rotate(-0.78);
  } else {
    ctx.rotate(angle);
  }

  const u = isIcon ? r * 0.82 : r;
  const inkW = isIcon ? 2.0 : 2.6;

  // Inked brass storm conductor shaft
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = isIcon ? Math.max(4.6, u * 0.34) : 7.0;
  ctx.beginPath();
  ctx.moveTo(-u * 0.32, isIcon ? 0 : 6);
  ctx.lineTo(u * 1.15, isIcon ? 0 : -8);
  ctx.stroke();
  ctx.strokeStyle = '#B45309';
  ctx.lineWidth = isIcon ? Math.max(2.4, u * 0.18) : 3.6;
  ctx.stroke();

  // Golden storm orb finial
  const ox = u * 1.18;
  const oy = isIcon ? 0 : -10;
  const orbR = isIcon ? u * 0.26 : 6.4;
  ctx.fillStyle = '#FFE14D';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.arc(ox, oy, orbR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Crisp lightning spark tip
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  if (isIcon) {
    ctx.moveTo(ox + orbR * 0.5, oy - orbR * 1.2);
    ctx.lineTo(ox + orbR * 1.4, oy);
    ctx.lineTo(ox + orbR * 0.5, oy + orbR * 1.2);
  } else {
    ctx.moveTo(ox, oy - 6);
    ctx.lineTo(ox + u * 0.22, oy - 12 + Math.sin(time * 26) * 2);
  }
  ctx.stroke();
};
