import type { PveMountKind } from '@monkeys-law/shared';
import { CEL_INK } from './celArtStyle.js';

function finish(ctx: CanvasRenderingContext2D, color: string, outline = 2.35): void {
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (outline > 0) {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = outline;
    ctx.stroke();
  }
}

function eye(ctx: CanvasRenderingContext2D, x: number, y: number, iris: string): void {
  ctx.beginPath();
  ctx.ellipse(x, y, 1.95, 1.65, -0.2, 0, Math.PI * 2);
  finish(ctx, iris, 0.95);
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.arc(x + 0.6, y, 0.72, 0, Math.PI * 2);
  ctx.fill();
}

function boar(ctx: CanvasRenderingContext2D): void {
  // The bristled shoulder rises behind the ear. The long snout ends below the tusk.
  ctx.beginPath();
  ctx.moveTo(-22, -12);
  ctx.quadraticCurveTo(-22, -22, -12, -23);
  ctx.lineTo(-5, -25);
  ctx.lineTo(-7, -27);
  ctx.lineTo(0, -25);
  ctx.lineTo(-1, -28);
  ctx.quadraticCurveTo(8, -27, 13, -20);
  ctx.lineTo(17, -25);
  ctx.quadraticCurveTo(20, -23, 17, -16);
  ctx.quadraticCurveTo(22, -12, 29, -12);
  ctx.quadraticCurveTo(31, -9, 29, -5);
  ctx.quadraticCurveTo(24, -2, 16, -6);
  ctx.lineTo(13, -5);
  ctx.quadraticCurveTo(6, -4, 1, -7);
  ctx.quadraticCurveTo(-17, -4, -22, -12);
  finish(ctx, '#9F603D');

  ctx.beginPath();
  ctx.moveTo(15, -12);
  ctx.quadraticCurveTo(23, -9, 27, -11);
  ctx.quadraticCurveTo(30, -12, 30, -9);
  ctx.lineTo(29, -6);
  ctx.quadraticCurveTo(23, -4, 16, -8);
  finish(ctx, '#C98768', 1.3);
  ctx.fillStyle = CEL_INK;
  ctx.fillRect(26.6, -9.8, 1.5, 2);

  // Overlapping armor follows the flank, with a brass hinge between the plates.
  ctx.beginPath();
  ctx.moveTo(-20, -17);
  ctx.quadraticCurveTo(-15, -25, -4, -24);
  ctx.lineTo(-1, -19);
  ctx.lineTo(7, -21);
  ctx.lineTo(10, -16);
  ctx.quadraticCurveTo(4, -11, -2, -12);
  ctx.lineTo(-5, -15);
  ctx.quadraticCurveTo(-13, -12, -20, -17);
  finish(ctx, '#788D87', 1.8);
  ctx.beginPath();
  ctx.moveTo(-17, -19);
  ctx.quadraticCurveTo(-11, -23, -6, -22);
  ctx.lineTo(-5, -20);
  ctx.quadraticCurveTo(-12, -19, -16, -17);
  finish(ctx, '#BEC5A8', 0);
  ctx.fillStyle = '#E8B759';
  ctx.fillRect(-3.5, -18.4, 2.2, 2.3);

  ctx.beginPath();
  ctx.moveTo(16, -7);
  ctx.quadraticCurveTo(21, -8, 23, -17);
  ctx.quadraticCurveTo(26, -8, 20, -4);
  ctx.quadraticCurveTo(18, -3, 16, -7);
  finish(ctx, '#F4E3B3', 1.5);
  eye(ctx, 13.6, -14.2, '#F6C771');
}

function yak(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-23, -12);
  ctx.quadraticCurveTo(-21, -23, -11, -23);
  ctx.quadraticCurveTo(-4, -24, 0, -29);
  ctx.quadraticCurveTo(8, -33, 15, -23);
  ctx.lineTo(19, -24);
  ctx.lineTo(18, -18);
  ctx.quadraticCurveTo(20, -12, 26, -10);
  ctx.lineTo(25, -6);
  ctx.lineTo(18, -5);
  ctx.lineTo(13, -8);
  ctx.lineTo(10, -3);
  ctx.lineTo(7, -7);
  ctx.lineTo(3, -1.5);
  ctx.lineTo(0, -7);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-8, -7);
  ctx.lineTo(-12, -3);
  ctx.lineTo(-14, -8);
  ctx.lineTo(-19, -5);
  ctx.lineTo(-20, -11);
  ctx.lineTo(-24, -9);
  finish(ctx, '#7FAFB9');

  ctx.beginPath();
  ctx.moveTo(-15, -19);
  ctx.quadraticCurveTo(-5, -23, 1, -27);
  ctx.quadraticCurveTo(9, -29, 14, -21);
  ctx.lineTo(10, -16);
  ctx.lineTo(8, -19);
  ctx.lineTo(4, -10);
  ctx.lineTo(2, -16);
  ctx.lineTo(-3, -12);
  ctx.lineTo(-3, -18);
  ctx.quadraticCurveTo(-8, -16, -15, -19);
  finish(ctx, '#E0E8D9', 1.2);
  ctx.beginPath();
  ctx.moveTo(8, -17);
  ctx.quadraticCurveTo(14, -23, 19, -17);
  ctx.lineTo(20, -13);
  ctx.lineTo(25.5, -11);
  ctx.quadraticCurveTo(26.5, -5, 20, -6);
  ctx.lineTo(15, -10);
  ctx.lineTo(12, -6);
  ctx.lineTo(11, -11);
  ctx.lineTo(7, -8);
  finish(ctx, '#436D80', 1.55);
  ctx.beginPath();
  ctx.moveTo(13, -20);
  ctx.quadraticCurveTo(24, -19, 27, -31);
  ctx.quadraticCurveTo(30, -15, 17, -14);
  finish(ctx, '#E2D6B5', 1.85);
  eye(ctx, 17.1, -13, '#EEF2DB');
}

function beetle(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-23, -9);
  ctx.quadraticCurveTo(-22, -25, -8, -27);
  ctx.quadraticCurveTo(4, -29, 12, -18);
  ctx.quadraticCurveTo(19, -19, 23, -12);
  ctx.lineTo(21, -7);
  ctx.quadraticCurveTo(6, -3, -9, -5);
  ctx.quadraticCurveTo(-19, -5, -23, -9);
  finish(ctx, '#395973');

  ctx.beginPath();
  ctx.moveTo(-22, -12);
  ctx.quadraticCurveTo(-19, -24, -8, -26);
  ctx.quadraticCurveTo(-2, -26, 3, -22);
  ctx.quadraticCurveTo(0, -11, -7, -8);
  ctx.quadraticCurveTo(-16, -7, -22, -12);
  finish(ctx, '#467D97', 1.65);
  ctx.beginPath();
  ctx.moveTo(-18, -16);
  ctx.quadraticCurveTo(-14, -23, -7, -23);
  ctx.quadraticCurveTo(-13, -19, -18, -16);
  finish(ctx, '#8CC2C3', 0);
  ctx.beginPath();
  ctx.moveTo(2, -12);
  ctx.quadraticCurveTo(4, -17, 5, -23);
  ctx.quadraticCurveTo(13, -24, 17, -18);
  ctx.lineTo(16, -13);
  ctx.quadraticCurveTo(10, -9, 2, -12);
  finish(ctx, '#35526A', 1.65);

  // The forked horn grows out of the brow and curls back over the head.
  ctx.beginPath();
  ctx.moveTo(15, -12);
  ctx.quadraticCurveTo(23, -14, 28, -23);
  ctx.lineTo(26, -27);
  ctx.lineTo(29.5, -25);
  ctx.lineTo(31.5, -30);
  ctx.quadraticCurveTo(34, -16, 23, -9);
  ctx.lineTo(17, -8.5);
  finish(ctx, '#A5C5B0', 1.9);
  eye(ctx, 18, -11, '#F6D578');
}

function ostrich(ctx: CanvasRenderingContext2D): void {
  // The bare bent neck clears the saddle. The barred tail falls behind the long kicking legs.
  ctx.beginPath();
  ctx.moveTo(-17, -18);
  ctx.lineTo(-26, -27);
  ctx.quadraticCurveTo(-18, -27, -13, -23);
  ctx.lineTo(-16, -29);
  ctx.quadraticCurveTo(-8, -28, -3, -21);
  ctx.quadraticCurveTo(3, -24, 8, -21);
  ctx.quadraticCurveTo(11, -23, 11, -29);
  ctx.quadraticCurveTo(10, -37, 18, -39);
  ctx.lineTo(16, -43);
  ctx.lineTo(22, -40);
  ctx.lineTo(24, -42);
  ctx.lineTo(24, -38);
  ctx.quadraticCurveTo(29, -36, 27, -32);
  ctx.lineTo(23, -30);
  ctx.lineTo(20, -32);
  ctx.quadraticCurveTo(16, -32, 17, -25);
  ctx.quadraticCurveTo(18, -16, 10, -12);
  ctx.quadraticCurveTo(2, -7, -11, -13);
  ctx.lineTo(-19, -14);
  ctx.lineTo(-17, -17);
  ctx.lineTo(-23, -16);
  finish(ctx, '#C66B43');
  ctx.beginPath();
  ctx.moveTo(-14, -19);
  ctx.quadraticCurveTo(-4, -24, 6, -18);
  ctx.quadraticCurveTo(2, -13, -5, -13);
  ctx.lineTo(-3, -15);
  ctx.lineTo(-12, -14);
  ctx.lineTo(-9, -17);
  ctx.lineTo(-16, -17);
  finish(ctx, '#EDAD60', 1.6);
  ctx.beginPath();
  ctx.moveTo(24, -35);
  ctx.quadraticCurveTo(30, -35, 34, -31);
  ctx.quadraticCurveTo(29, -30, 24, -31);
  finish(ctx, '#EAC168', 1.55);
  eye(ctx, 21.5, -35, '#FFF1D6');
}

export const MOUNT_BODIES: Readonly<Record<PveMountKind, (ctx: CanvasRenderingContext2D) => void>> =
  {
    war_boar: boar,
    frost_yak: yak,
    ram_beetle: beetle,
    flame_ostrich: ostrich,
  };
