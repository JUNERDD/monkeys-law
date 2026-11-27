import { CANVAS_GOLD } from '../arenaTheme.js';
import { CEL_INK, CEL_INNER_LINE } from '../mascot/celArtStyle.js';
import type { WeaponVectorDrawer } from './types.js';

function drawWhiteSwingCrescent(
  ctx: CanvasRenderingContext2D,
  r: number,
  swingFade: number,
  edgeTint: string,
  reachMult = 1.85,
): void {
  const rad = r * reachMult;
  const inner = rad * 0.68;
  ctx.save();
  ctx.globalAlpha = 0.88 * swingFade;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, rad, -1.2, 0.95);
  ctx.arc(0, 0, inner, 0.95, -1.2, true);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = 0.56 * swingFade;
  ctx.strokeStyle = edgeTint;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, inner + 2, -1.05, 0.8);
  ctx.stroke();
  ctx.restore();
}

/**
 * Canonical hand-inked cel-vector melee weapons (`hammer`, `katana`, `greatsword`).
 * Thick `2.6px #181412` outer ink contours + flat 2-tone cel fills + crisp white bevels.
 */
export const drawHammerVector: WeaponVectorDrawer = (ctx, opts) => {
  const { mode, scale: r, angle, swinging, swingFade } = opts;
  const isIcon = mode === 'icon';

  if (!isIcon && swinging) {
    drawWhiteSwingCrescent(ctx, r, swingFade, '#FEF08A', 1.78);
  }

  const u = isIcon ? r * 0.62 : r;
  if (isIcon) {
    ctx.translate(-u * 0.36, u * 0.36);
    ctx.rotate(-0.78);
  } else {
    ctx.rotate(angle);
  }

  // Inked wooden haft
  ctx.fillStyle = '#92400E';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = isIcon ? 2.0 : 2.6;
  const haftH = Math.max(4, u * 0.22);
  ctx.beginPath();
  ctx.roundRect(-u * 0.38, -haftH * 0.5, u * 1.62, haftH, 2);
  ctx.fill();
  ctx.stroke();

  // Heavy forged 2-tone cel mallet head
  const headW = isIcon ? u * 0.74 : 19;
  const headH = isIcon ? u * 1.22 : 29;
  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.roundRect(u * 0.94, -headH * 0.5, headW, headH, 4);
  ctx.fill();

  ctx.fillStyle = '#B45309';
  ctx.fillRect(u * 0.96, 1, headW - 2, headH * 0.45);

  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(u * 1.02, -headH * 0.4, headW * 0.28, headH * 0.32);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = isIcon ? 2.0 : 2.6;
  ctx.beginPath();
  ctx.roundRect(u * 0.94, -headH * 0.5, headW, headH, 4);
  ctx.stroke();
};

export const drawKatanaVector: WeaponVectorDrawer = (ctx, opts) => {
  const { mode, scale: r, angle, swinging, swingFade } = opts;
  const isIcon = mode === 'icon';

  if (!isIcon && swinging) {
    drawWhiteSwingCrescent(ctx, r, swingFade, '#BAE6FD', 1.88);
  }

  const u = isIcon ? r * 0.64 : r;
  if (isIcon) {
    ctx.translate(-u * 0.45, u * 0.45);
    ctx.rotate(-0.78);
  } else {
    ctx.rotate(angle);
  }

  // Wrapped dark hilt
  ctx.fillStyle = '#2B2420';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = isIcon ? 1.8 : 2.4;
  ctx.fillRect(-u * 0.52, -Math.max(2, u * 0.11), u * 0.52, Math.max(4, u * 0.22));
  ctx.strokeRect(-u * 0.52, -Math.max(2, u * 0.11), u * 0.52, Math.max(4, u * 0.22));

  // Curved 2-tone storm-steel katana blade
  ctx.fillStyle = '#E0F2FE';
  ctx.beginPath();
  ctx.moveTo(0, -Math.max(2.4, u * 0.15));
  ctx.quadraticCurveTo(u * 0.9, -Math.max(4.4, u * 0.28), u * 1.78, -1.2);
  ctx.lineTo(u * 1.56, Math.max(3, u * 0.19));
  ctx.quadraticCurveTo(u * 0.8, 1.2, 0, Math.max(2.4, u * 0.15));
  ctx.closePath();
  ctx.fill();

  // Cel steel shadow plane
  ctx.fillStyle = '#94A3B8';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(u * 1.66, 0);
  ctx.lineTo(u * 1.56, Math.max(3, u * 0.19));
  ctx.quadraticCurveTo(u * 0.8, 1.2, 0, Math.max(2.4, u * 0.15));
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = isIcon ? 2.0 : 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -Math.max(2.4, u * 0.15));
  ctx.quadraticCurveTo(u * 0.9, -Math.max(4.4, u * 0.28), u * 1.78, -1.2);
  ctx.lineTo(u * 1.56, Math.max(3, u * 0.19));
  ctx.quadraticCurveTo(u * 0.8, 1.2, 0, Math.max(2.4, u * 0.15));
  ctx.closePath();
  ctx.stroke();

  // Crisp white edge sheen
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.beginPath();
  ctx.moveTo(Math.max(3, u * 0.2), -1.6);
  ctx.lineTo(u * 1.58, -1);
  ctx.stroke();

  // Golden tsuba handguard
  const guardW = Math.max(4, u * 0.22);
  const guardH = Math.max(10, u * 0.66);
  ctx.fillStyle = CANVAS_GOLD;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = isIcon ? 1.8 : 2.4;
  ctx.fillRect(-guardW * 0.6, -guardH * 0.5, guardW, guardH);
  ctx.strokeRect(-guardW * 0.6, -guardH * 0.5, guardW, guardH);
};

export const drawGreatswordVector: WeaponVectorDrawer = (ctx, opts) => {
  const { mode, scale: r, angle, swinging, swingFade } = opts;
  const isIcon = mode === 'icon';

  if (!isIcon && swinging) {
    drawWhiteSwingCrescent(ctx, r, swingFade, '#FEF08A', 2.12);
  }

  const u = isIcon ? r * 0.54 : r;
  if (isIcon) {
    ctx.translate(-u * 0.45, u * 0.45);
    ctx.rotate(-0.78);
  } else {
    ctx.rotate(angle);
  }

  // Inked pommel grip
  ctx.fillStyle = '#78350F';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = isIcon ? 1.8 : 2.4;
  ctx.fillRect(-u * 0.5, -Math.max(2.5, u * 0.12), u * 0.5, Math.max(5, u * 0.24));
  ctx.strokeRect(-u * 0.5, -Math.max(2.5, u * 0.12), u * 0.5, Math.max(5, u * 0.24));

  // Broad 2-tone crimson titan blade
  const bw = isIcon ? u * 0.35 : 7.5;
  const tipW = isIcon ? u * 0.45 : 9.5;
  ctx.fillStyle = '#E53935';
  ctx.beginPath();
  ctx.moveTo(0, -bw);
  ctx.lineTo(u * 1.75, -tipW);
  ctx.lineTo(u * 2.16, 0);
  ctx.lineTo(u * 1.75, tipW);
  ctx.lineTo(0, bw);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#B91C1C';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(u * 2.16, 0);
  ctx.lineTo(u * 1.75, tipW);
  ctx.lineTo(0, bw);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = isIcon ? 2.0 : 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -bw);
  ctx.lineTo(u * 1.75, -tipW);
  ctx.lineTo(u * 2.16, 0);
  ctx.lineTo(u * 1.75, tipW);
  ctx.lineTo(0, bw);
  ctx.closePath();
  ctx.stroke();

  // Golden fuller groove
  ctx.strokeStyle = '#FFE14D';
  ctx.lineWidth = isIcon ? 2 : 2.4;
  ctx.beginPath();
  ctx.moveTo(Math.max(3, u * 0.2), 0);
  ctx.lineTo(u * 1.66, 0);
  ctx.stroke();

  // Heavy gold crossguard
  const guardW = isIcon ? Math.max(4, u * 0.3) : 6.5;
  const guardH = isIcon ? u * 1.16 : 25;
  ctx.fillStyle = CANVAS_GOLD;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = isIcon ? 2 : 2.6;
  ctx.fillRect(-guardW * 0.65, -guardH * 0.5, guardW, guardH);
  ctx.strokeRect(-guardW * 0.65, -guardH * 0.5, guardW, guardH);
};
