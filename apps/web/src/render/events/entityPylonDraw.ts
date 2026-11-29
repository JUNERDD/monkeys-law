import { getPlatformSurfaceYAtX } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { ColumnSilhouetteDrawer } from './eventColumnSurface.js';
import { findPylonSupport, PYLON_FOOT_HEIGHT } from './pylonSupport.js';

const BRASS = '#D9A45D';
const SHADE = '#8B603C';

function drawGroundShoe(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.fillStyle = SHADE;
  ctx.beginPath();
  ctx.moveTo(-19, -1);
  ctx.quadraticCurveTo(-22, -1, -20, -5);
  ctx.lineTo(-15, -8);
  ctx.lineTo(-13, -13);
  ctx.lineTo(-8, -13);
  ctx.lineTo(-8, -18);
  ctx.quadraticCurveTo(0, -15, 8, -18);
  ctx.lineTo(9, -13);
  ctx.lineTo(14, -13);
  ctx.lineTo(16, -8);
  ctx.lineTo(21, -5);
  ctx.lineTo(20, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = BRASS;
  ctx.beginPath();
  ctx.moveTo(-18, -5);
  ctx.lineTo(-13, -10);
  ctx.lineTo(13, -10);
  ctx.lineTo(10, -7);
  ctx.lineTo(-11, -7);
  ctx.closePath();
  ctx.fill();
}

// The landing arms fold back alongside the case, leaving a copper throat for the discharge.
function drawSuspendedDrive(ctx: CanvasRenderingContext2D, pulse: number, alpha: number): void {
  ctx.save();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = CEL_INK;
  ctx.fillStyle = SHADE;
  ctx.beginPath();
  ctx.moveTo(-13, -16);
  ctx.quadraticCurveTo(-9, -18, -6, -16);
  ctx.quadraticCurveTo(1, -12, 9, -18);
  ctx.lineTo(14, -14);
  ctx.lineTo(9, -7);
  ctx.quadraticCurveTo(4, -2, -3, -4);
  ctx.quadraticCurveTo(-9, -6, -13, -16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = BRASS;
  ctx.beginPath();
  ctx.moveTo(-14, -20);
  ctx.quadraticCurveTo(-19, -18, -14, -10);
  ctx.lineTo(-8, -8);
  ctx.lineTo(-11, -12);
  ctx.closePath();
  ctx.moveTo(13, -19);
  ctx.quadraticCurveTo(18, -17, 15, -11);
  ctx.lineTo(9, -7);
  ctx.lineTo(12, -13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const reach = 9 + pulse * 3;
  ctx.globalAlpha = alpha * (0.82 + 0.12 * pulse);
  ctx.fillStyle = '#469F9A';
  ctx.beginPath();
  ctx.moveTo(-5, -6);
  ctx.quadraticCurveTo(-2, -2, 2, -5);
  ctx.quadraticCurveTo(3, -2, -1, 2);
  ctx.quadraticCurveTo(-3, 5, 1 + pulse * 2, reach);
  ctx.quadraticCurveTo(-5, 6, -4, 2);
  ctx.quadraticCurveTo(-1, -2, -5, -6);
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#D0F4D4';
  ctx.beginPath();
  ctx.moveTo(-4, -4);
  ctx.quadraticCurveTo(1, -3, -1.5, 0);
  ctx.moveTo(4, -5);
  ctx.quadraticCurveTo(6 + pulse, -3, 4, 1 + pulse * 1.8);
  ctx.stroke();
  ctx.restore();
}

export const drawTeslaPylonSilhouette: ColumnSilhouetteDrawer = (
  ctx,
  ent,
  r,
  time,
  alpha,
  _scale,
  _viewport,
  renderY = ent.y,
  groundOffsetY,
  _piercesPlatform,
  scene,
) => {
  const w = ent.w ?? r * 2.12;
  const h = ent.h ?? r * 2.44;
  const foot = h * PYLON_FOOT_HEIGHT;
  const support = findPylonSupport(ent, renderY, w, h, groundOffsetY, scene?.arena.platforms);
  const pulse = Math.sin(time * 9 + ent.x * 0.04);
  ctx.save();
  ctx.translate(0, foot);
  ctx.scale(w / 48, h / 56);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;

  // Two brass collectors bend towards the discharge above a verdigris ceramic insulator.
  ctx.fillStyle = BRASS;
  ctx.beginPath();
  ctx.moveTo(-15, -9);
  ctx.bezierCurveTo(-24, -21, -22, -38, -14, -46);
  ctx.lineTo(-16, -50);
  ctx.quadraticCurveTo(-10, -53, -8, -47);
  ctx.lineTo(-7, -40);
  ctx.lineTo(-12, -39);
  ctx.quadraticCurveTo(-17, -23, -8, -15);
  ctx.lineTo(8, -15);
  ctx.quadraticCurveTo(20, -24, 14, -36);
  ctx.lineTo(8, -37);
  ctx.lineTo(11, -44);
  ctx.quadraticCurveTo(14, -48, 17, -45);
  ctx.lineTo(17, -41);
  ctx.quadraticCurveTo(30, -24, 14, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#3B9189';
  ctx.beginPath();
  ctx.moveTo(-7, -16);
  ctx.quadraticCurveTo(-15, -28, -5, -33);
  ctx.lineTo(-4, -36);
  ctx.quadraticCurveTo(0, -39, 5, -35);
  ctx.quadraticCurveTo(15, -27, 6, -16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#A9E6C9';
  ctx.beginPath();
  ctx.moveTo(-5, -31);
  ctx.quadraticCurveTo(-10, -28, -7, -22);
  ctx.lineTo(-4, -24);
  ctx.quadraticCurveTo(-6, -27, -3, -31);
  ctx.fill();

  ctx.strokeStyle = '#56473A';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 2; i++) {
    const y = -22 - i * 5;
    ctx.beginPath();
    ctx.moveTo(-9 + i, y);
    ctx.quadraticCurveTo(-2, y + 3, 8, y - 1);
    ctx.stroke();
  }
  if (support === undefined) {
    drawSuspendedDrive(ctx, pulse, alpha);
  } else {
    const contact =
      typeof support === 'number' ? support : getPlatformSurfaceYAtX(support, ent.x) - renderY;
    ctx.save();
    ctx.translate(0, (contact - foot) * (56 / h));
    if (typeof support !== 'number' && support.tilt) {
      const slope = getPlatformSurfaceYAtX(support, ent.x + 1) - (renderY + contact);
      ctx.rotate(Math.atan(slope * (w / 48) * (56 / h)));
    }
    drawGroundShoe(ctx);
    ctx.restore();
  }
  ctx.strokeStyle = '#F2D08A';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-18, -28);
  ctx.quadraticCurveTo(-18, -35, -15, -39);
  ctx.moveTo(-8, -21);
  ctx.quadraticCurveTo(-1, -18, 7, -21);
  ctx.stroke();

  ctx.globalAlpha = alpha * (0.77 + 0.18 * pulse);
  ctx.fillStyle = '#C2F6E7';
  ctx.beginPath();
  ctx.moveTo(-10, -44);
  ctx.quadraticCurveTo(-4, -42 - 3 * pulse, -2, -48 - 2 * pulse);
  ctx.lineTo(1, -43 + pulse);
  ctx.lineTo(4, -46 + pulse);
  ctx.quadraticCurveTo(5, -43, 11, -41);
  ctx.lineTo(4, -44);
  ctx.lineTo(0, -40);
  ctx.lineTo(-2, -45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
};
