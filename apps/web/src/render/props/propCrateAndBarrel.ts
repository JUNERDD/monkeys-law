import { PROP_STATS, clamp } from '@monkeys-law/shared';
import type { PackedProp } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import { drawFractureCracks } from './platformCommon.js';

/**
 * Pure 2D orthographic side-view hand-inked vector-cel wooden crate (ZERO 3D raster atlas!).
 */
export function drawCrateProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageRatio: number,
  _time: number,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;
  const inset = 6;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Outer frame wood (2-tone flat cel)
  ctx.fillStyle = '#B87D44';
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, prop.w, prop.h, 4);
  ctx.fill();

  ctx.fillStyle = '#946030';
  ctx.fillRect(-hw + 2, 0, prop.w - 4, hh - 1);

  // Recessed center plank panel
  ctx.fillStyle = '#A66F3B';
  ctx.fillRect(-hw + inset, -hh + inset, prop.w - inset * 2, prop.h - inset * 2);
  ctx.fillStyle = '#855327';
  ctx.fillRect(-hw + inset, hh * 0.1, prop.w - inset * 2, hh - inset - hh * 0.1);

  // Horizontal plank seams (1.5px #181412)
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.5;
  for (const py of [-hh * 0.25, hh * 0.25]) {
    ctx.beginPath();
    ctx.moveTo(-hw + inset, py);
    ctx.lineTo(hw - inset, py);
    ctx.stroke();
  }

  // Diagonal reinforced brace plank
  ctx.fillStyle = '#C98E52';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-hw + inset, -hh + inset + 6);
  ctx.lineTo(-hw + inset + 6, -hh + inset);
  ctx.lineTo(hw - inset, hh - inset - 6);
  ctx.lineTo(hw - inset - 6, hh - inset);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner frame outline
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-hw + inset, -hh + inset, prop.w - inset * 2, prop.h - inset * 2);

  // Charcoal-iron corner brackets with rivets
  ctx.fillStyle = '#4E525C';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.8;
  const br = 7.5;
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      const bx = sx > 0 ? hw - br : -hw;
      const by = sy > 0 ? hh - br : -hh;
      ctx.fillRect(bx, by, br, br);
      ctx.strokeRect(bx, by, br, br);
    }
  }

  // Bold 2.8px #181412 outer contour
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, prop.w, prop.h, 4);
  ctx.stroke();

  if (prop.state === 'cracked' || damageRatio > 0.15) {
    drawFractureCracks(ctx, prop.w * 0.9, prop.h * 0.9, Math.max(0.45, damageRatio), false);
  }
  ctx.restore();
}

/**
 * Pure 2D orthographic side-view hand-inked vector-cel explosive powder barrel.
 */
export function drawBarrelProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageRatio: number,
  time: number,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;
  const isIgnited = prop.state === 'ignited';
  const flash = isIgnited ? 0.5 + Math.sin(time * 28) * 0.5 : 0;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (isIgnited) {
    ctx.save();
    ctx.globalAlpha = 0.28 + flash * 0.28;
    ctx.fillStyle = flash > 0.6 ? '#FFFDF5' : '#E0422F';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(hw, hh) * 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Bulging side-view barrel silhouette
  const traceBarrel = (): void => {
    ctx.beginPath();
    ctx.moveTo(-hw * 0.78, -hh);
    ctx.lineTo(hw * 0.78, -hh);
    ctx.quadraticCurveTo(hw * 1.08, 0, hw * 0.78, hh);
    ctx.lineTo(-hw * 0.78, hh);
    ctx.quadraticCurveTo(-hw * 1.08, 0, -hw * 0.78, -hh);
    ctx.closePath();
  };

  ctx.save();
  traceBarrel();
  ctx.clip();

  // Flat 2-tone cel crimson powder-keg staves
  ctx.fillStyle = isIgnited && flash > 0.68 ? '#FFF3D6' : '#C93B2B';
  ctx.fillRect(-hw * 1.1, -hh, prop.w * 1.1, prop.h);
  ctx.fillStyle = isIgnited && flash > 0.68 ? '#F8C4B4' : '#96261B';
  ctx.fillRect(hw * 0.14, -hh, hw, prop.h);
  // Crisp flat left specular stave highlight
  ctx.fillStyle = '#E0624E';
  ctx.fillRect(-hw * 0.54, -hh + 2, hw * 0.28, prop.h - 4);

  // Curved stave joint lines (1.5px #181412)
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.5;
  for (const sx of [-hw * 0.32, hw * 0.32]) {
    ctx.beginPath();
    ctx.moveTo(sx * 0.85, -hh);
    ctx.quadraticCurveTo(sx * 1.25, 0, sx * 0.85, hh);
    ctx.stroke();
  }

  // Twin riveted charcoal-iron barrel hoops
  for (const hy of [-hh + 6, hh - 13]) {
    ctx.fillStyle = '#4B4F5A';
    ctx.fillRect(-hw * 1.1, hy, prop.w * 1.1, 7);
    ctx.fillStyle = '#31343C';
    ctx.fillRect(hw * 0.14, hy, hw, 7);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(-hw * 1.1, hy, prop.w * 1.1, 7);
  }
  ctx.restore();

  // Bold 2.8px #181412 outer contour
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  traceBarrel();
  ctx.stroke();

  // Classic flat cel hazard flame emblem on barrel center
  ctx.fillStyle = '#F5C43D';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.quadraticCurveTo(8, 0, 5, 8);
  ctx.quadraticCurveTo(0, 11, -5, 8);
  ctx.quadraticCurveTo(-8, 0, 0, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (prop.state === 'cracked' && !isIgnited) {
    drawFractureCracks(ctx, prop.w * 0.85, prop.h * 0.85, Math.max(0.4, damageRatio), false);
  }

  if (isIgnited) {
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI * 0.85 + i * 0.42 + Math.sin(time * 24 + i) * 0.25;
      const dist = 8 + ((time * 42 + i * 7) % 14);
      ctx.fillStyle = i % 2 === 0 ? '#FFE066' : '#FF6A1A';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * dist, -hh - 2 + Math.sin(a) * dist, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    const maxFuse = PROP_STATS.barrel.fuseTicks;
    const fuseRatio =
      prop.fuseTicks !== undefined ? clamp(prop.fuseTicks / Math.max(1, maxFuse), 0, 1) : 0.5;
    const arcR = Math.max(hw, hh) + 8;

    ctx.strokeStyle = 'rgba(24, 20, 18, 0.72)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, arcR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = fuseRatio < 0.35 ? '#FFFDF5' : '#F5C43D';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, arcR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * fuseRatio);
    ctx.stroke();
  }
  ctx.restore();
}
