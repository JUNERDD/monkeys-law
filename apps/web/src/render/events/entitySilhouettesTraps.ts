import { clamp } from '@monkeys-law/shared';
import { CANVAS_GOLD, CANVAS_VERMILION_BRIGHT, CEL_INK, CEL_SHADOW_COLOR } from '../arenaTheme.js';
import { traceRegularPolygon } from '../canvasShapes.js';
import type { EntitySilhouetteDrawer } from './eventCommon.js';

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

/**
 * Pure 2D orthographic side-view hand-inked vector-cel copper-and-crystal Tesla Coil spire.
 */
export const drawTeslaPylonSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time, baseAlpha) => {
  const w = ent.w ?? r * 2.1;
  const h = ent.h ?? r * 2.8;
  const hw = w * 0.5;
  const hh = h * 0.5;
  const pulse = 0.74 + Math.sin(time * 16 + ent.x * 0.05) * 0.26;
  const tipY = -hh * 0.72;

  ctx.save();
  try {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Soft ground oval contact shadow
    ctx.globalAlpha = baseAlpha;
    ctx.fillStyle = CEL_SHADOW_COLOR;
    ctx.beginPath();
    ctx.ellipse(0, hh + 2, hw * 0.98, Math.max(5, hh * 0.16), 0, 0, Math.PI * 2);
    ctx.fill();

    // Chunky stone pedestal plinth (2-tone flat cel)
    ctx.fillStyle = '#736E6B';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.88, hh);
    ctx.lineTo(-hw * 0.64, hh * 0.36);
    ctx.lineTo(hw * 0.64, hh * 0.36);
    ctx.lineTo(hw * 0.88, hh);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#524E4C';
    ctx.beginPath();
    ctx.moveTo(0, hh * 0.36);
    ctx.lineTo(hw * 0.64, hh * 0.36);
    ctx.lineTo(hw * 0.88, hh);
    ctx.lineTo(0, hh);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-hw * 0.88, hh);
    ctx.lineTo(-hw * 0.64, hh * 0.36);
    ctx.lineTo(hw * 0.64, hh * 0.36);
    ctx.lineTo(hw * 0.88, hh);
    ctx.closePath();
    ctx.stroke();

    // Riveted copper core shaft (2-tone flat cel)
    ctx.fillStyle = '#BD7037';
    ctx.beginPath();
    ctx.roundRect(-hw * 0.28, -hh * 0.56, hw * 0.56, hh * 0.96, 4);
    ctx.fill();
    ctx.fillStyle = '#8C4E22';
    ctx.fillRect(0, -hh * 0.55, hw * 0.27, hh * 0.94);
    ctx.beginPath();
    ctx.roundRect(-hw * 0.28, -hh * 0.56, hw * 0.56, hh * 0.96, 4);
    ctx.stroke();

    // Three stepped brass capacitor torus rings
    for (const [ry, span] of [
      [-hh * 0.28, 0.56],
      [-hh * 0.02, 0.68],
      [hh * 0.22, 0.78],
    ] as const) {
      ctx.fillStyle = '#E0A43B';
      ctx.beginPath();
      ctx.roundRect(-hw * span, ry - 4.5, w * span, 9, 4);
      ctx.fill();
      ctx.fillStyle = '#B07820';
      ctx.fillRect(-hw * span + 2, ry, w * span - 4, 4);
      ctx.beginPath();
      ctx.roundRect(-hw * span, ry - 4.5, w * span, 9, 4);
      ctx.stroke();
    }

    // Faceted cel cyan crystal finial at top
    const orbR = Math.max(9.5, hw * 0.46);
    ctx.fillStyle = '#5CD6F5';
    ctx.beginPath();
    ctx.moveTo(0, tipY - orbR * 1.25);
    ctx.lineTo(orbR * 0.86, tipY - orbR * 0.12);
    ctx.lineTo(orbR * 0.54, tipY + orbR * 0.86);
    ctx.lineTo(-orbR * 0.54, tipY + orbR * 0.86);
    ctx.lineTo(-orbR * 0.86, tipY - orbR * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2B94BF';
    ctx.beginPath();
    ctx.moveTo(0, tipY - orbR * 1.25);
    ctx.lineTo(orbR * 0.86, tipY - orbR * 0.12);
    ctx.lineTo(orbR * 0.54, tipY + orbR * 0.86);
    ctx.lineTo(0, tipY + orbR * 0.86);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-orbR * 0.12, tipY - orbR * 0.9);
    ctx.lineTo(-orbR * 0.48, tipY - orbR * 0.12);
    ctx.lineTo(-orbR * 0.18, tipY - orbR * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, tipY - orbR * 1.25);
    ctx.lineTo(orbR * 0.86, tipY - orbR * 0.12);
    ctx.lineTo(orbR * 0.54, tipY + orbR * 0.86);
    ctx.lineTo(-orbR * 0.54, tipY + orbR * 0.86);
    ctx.lineTo(-orbR * 0.86, tipY - orbR * 0.12);
    ctx.closePath();
    ctx.stroke();

    // Animated crackling cel blue-white electric arcs dancing around crystal tip
    const jitterStep = Math.floor(time * 20);
    ctx.globalAlpha = baseAlpha * 0.2 * pulse;
    ctx.fillStyle = '#5CD6F5';
    ctx.beginPath();
    ctx.arc(0, tipY, Math.max(15, hw * 0.88) * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineJoin = 'bevel';
    for (let i = 0; i < 4; i++) {
      const a = time * 5.2 + i * Math.PI * 0.5 + ((jitterStep * 13 + i * 7) % 5) * 0.18;
      const innerR = Math.max(6, hw * 0.34);
      const outerR = Math.max(19, hw * (1.1 + ((jitterStep + i * 3) % 3) * 0.14));
      const x0 = Math.cos(a) * innerR;
      const y0 = tipY + Math.sin(a) * innerR;
      const x2 = Math.cos(a + 0.34) * outerR;
      const y2 = tipY + Math.sin(a + 0.34) * outerR;
      const perp = ((jitterStep + i) % 2 === 0 ? 1 : -1) * 6;
      const mx = (x0 + x2) * 0.5 - Math.sin(a) * perp;
      const my = (y0 + y2) * 0.5 + Math.cos(a) * perp;

      ctx.globalAlpha = baseAlpha * 0.72;
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(mx, my);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.globalAlpha = baseAlpha * 0.96;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  } finally {
    ctx.restore();
  }
};

export const drawPetalBombSilhouette: EntitySilhouetteDrawer = (ctx, _ent, r, time) => {
  const pulse = 1 + Math.sin(time * 18) * 0.1;
  ctx.save();
  ctx.rotate(time * 2.5);
  ctx.scale(pulse, pulse);

  ctx.fillStyle = '#FB7185';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 5);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.58, r * 0.34, r * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = '#FFE066';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

export const drawVaultTrapSilhouette: EntitySilhouetteDrawer = (ctx, _ent, r, time) => {
  const hover = Math.sin(time * 6) * 3;
  ctx.save();
  ctx.translate(0, hover);

  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 2.6;
  ctx.setLineDash([7, 5]);
  ctx.lineDashOffset = -time * 24;
  traceRegularPolygon(ctx, 8, r * 1.25, time * 0.8);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#E8B838';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  traceRegularPolygon(ctx, 8, r * 0.95, Math.PI / 8);
  ctx.fill();
  ctx.stroke();

  // Obsidian vault sigil diamond & glowing amber crown-star center
  ctx.fillStyle = '#242026';
  traceRegularPolygon(ctx, 4, r * 0.56, 0);
  ctx.fill();
  ctx.fillStyle = '#FEF08A';
  traceRegularPolygon(ctx, 4, r * 0.24, Math.PI / 4);
  ctx.fill();
  ctx.restore();
};

export const drawCitrusMortarSilhouette: EntitySilhouetteDrawer = (ctx, ent, r) => {
  const ang = ent.vx === 0 && ent.vy === 0 ? 0 : Math.atan2(ent.vy, ent.vx);
  ctx.save();
  ctx.rotate(ang);

  ctx.fillStyle = '#EAB308';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-r * 0.95, -r * 0.72);
  ctx.lineTo(-r * 0.25, -r * 0.34);
  ctx.lineTo(-r * 0.25, r * 0.34);
  ctx.lineTo(-r * 0.95, r * 0.72);
  ctx.lineTo(-r * 0.65, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#7BB82E';
  ctx.beginPath();
  ctx.ellipse(r * 0.12, 0, r * 0.88, r * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = CANVAS_VERMILION_BRIGHT;
  ctx.beginPath();
  ctx.arc(r * 0.72, 0, r * 0.28, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

export const drawGenericEntitySilhouette: EntitySilhouetteDrawer = (ctx, ent, r) => {
  const color = ent.color || CANVAS_GOLD;
  ctx.fillStyle = color;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = ent.solid ? 2.8 : 2.4;
  if (!ent.solid) {
    ctx.setLineDash([6, 4]);
  }
  traceRegularPolygon(ctx, 6, r * 1.05, -Math.PI * 0.5);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(24, 20, 18, 0.22)';
  traceRegularPolygon(ctx, 6, r * 0.78, -Math.PI * 0.5);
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
