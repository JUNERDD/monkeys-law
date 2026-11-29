import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK } from '../mascot/celArtStyle.js';

/** Inked edge-marker face while the matching portrait decodes, or off-screen art is unloaded. */
export function drawEdgePortraitFallback(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
): void {
  const armored =
    p.role === 'boss' ||
    p.role === 'miniboss' ||
    p.fighterId === 'gilded' ||
    p.fighterId === 'glitch_playable';
  const sprout =
    !armored &&
    (p.fighterId === 'bramble' || p.fighterId === 'peachy' || p.fighterId === 'aubergoliath');
  const broad = armored || p.fighterId === 'aubergoliath';
  const w = r * (broad ? 0.83 : 0.73);
  ctx.fillStyle = p.color;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.65;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.8, -r * 0.47);
  ctx.quadraticCurveTo(-w * 0.15, -r * 0.86, w * 0.62, -r * 0.62);
  ctx.quadraticCurveTo(w * 1.19, -r * 0.25, w * 0.92, r * 0.31);
  ctx.quadraticCurveTo(w * 0.68, r * 0.66, w * (broad ? 0.37 : 0.08), r * (sprout ? 0.86 : 0.71));
  ctx.quadraticCurveTo(-w * 1.19, r * 0.54, -w * 0.8, -r * 0.47);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = armored ? '#BC955F' : sprout ? '#769449' : '#CAB878';
  ctx.beginPath();
  ctx.moveTo(-w * 0.72, -r * 0.47);
  ctx.quadraticCurveTo(-w * 1.04, -r * 0.68, -w * 0.76, -r * 0.85);
  ctx.lineTo(-w * 0.28, -r * 0.67);
  ctx.lineTo(w * (sprout ? 0.4 : 0.06), -r * 0.96);
  ctx.lineTo(w * 0.44, -r * 0.72);
  ctx.lineTo(w * 0.74, -r * 0.8);
  ctx.quadraticCurveTo(w * 0.74, -r * 0.49, w * 0.37, -r * 0.42);
  ctx.quadraticCurveTo(-w * 0.19, -r * 0.59, -w * 0.72, -r * 0.47);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.moveTo(-w * 0.73, -r * 0.18);
  ctx.quadraticCurveTo(-w * 0.2, -r * 0.24, w * 0.04, -r * 0.05);
  ctx.quadraticCurveTo(w * 0.46, -r * 0.32, w * 0.82, -r * 0.2);
  ctx.quadraticCurveTo(w * 0.63, r * 0.34, w * 0.09, r * 0.19);
  ctx.quadraticCurveTo(-w * 0.56, r * 0.38, -w * 0.73, -r * 0.18);
  ctx.fill();
  ctx.fillStyle = armored ? '#FFCF77' : '#FFF0CA';
  ctx.beginPath();
  ctx.arc(-w * 0.31, r * 0.016, r * 0.092, 0, Math.PI * 2);
  ctx.moveTo(w * 0.53, -r * 0.018);
  ctx.arc(w * 0.45, -r * 0.018, r * 0.08, 0, Math.PI * 2);
  ctx.fill();
}
