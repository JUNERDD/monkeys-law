import { clamp } from '@monkeys-law/shared';
import { CEL_INK } from '../mascot/celArtStyle.js';
import {
  drawComicExplosionBurst,
  drawKoBlastCannon,
  drawRisingSoulWisp,
} from './particleDrawKo.js';
import { drawEnergyMote, drawLootParticle } from './particleAccentDraw.js';
import { drawImpactFlare } from './impactFlareDraw.js';
import { drawTaperedCelSlash } from './slashFxDraw.js';
import type { Particle } from './types.js';

const slashStroke = {
  cx: 0,
  cy: 0,
  radius: 0,
  thickness: 0,
  baseAngle: 0,
  spread: 0.92,
  direction: 1 as 1 | -1,
  wakeColor: '',
  alpha: 1,
  speedLineCount: 2,
  tipSparkSize: 0,
};

export function drawTransformedParticle(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  progress: number,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y);
  if (p.preset === 'stars' || p.preset === 'star_burst') {
    ctx.rotate(Math.abs(p.vx) + Math.abs(p.vy) > 0.1 ? Math.atan2(p.vy, p.vx) : p.rotation);
  } else if (p.preset !== 'hearts' && p.preset !== 'soul_ascend' && Math.abs(p.rotation) >= 0.005) {
    ctx.rotate(p.rotation);
  }

  switch (p.preset) {
    case 'ko_beam':
    case 'ko_blast_cannon':
      drawKoBlastCannon(ctx, p, progress, alpha);
      break;
    case 'enemy_death_burst':
    case 'boss_explosion_chain':
      drawComicExplosionBurst(ctx, p, progress, alpha);
      break;
    case 'soul_ascend':
      drawRisingSoulWisp(ctx, p, progress, alpha);
      break;
    case 'slash': {
      const rad = p.size * (0.94 + progress * 0.22);
      slashStroke.radius = rad;
      slashStroke.thickness = Math.max(9, rad * 0.42);
      slashStroke.direction = p.spin >= 0 ? 1 : -1;
      slashStroke.wakeColor = p.color && p.color !== '#FFFFFF' ? p.color : '#BAE6FD';
      slashStroke.alpha = alpha;
      slashStroke.tipSparkSize = Math.max(5.5, rad * 0.24);
      drawTaperedCelSlash(ctx, slashStroke);
      break;
    }
    case 'confetti': {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.4;
      const w = p.size * 0.55;
      const h = p.size * 0.26;
      ctx.beginPath();
      ctx.moveTo(-w, -h);
      ctx.quadraticCurveTo(0, -h * 2.2, w, -h * 0.6);
      ctx.lineTo(w * 0.9, h);
      ctx.quadraticCurveTo(0, -h * 0.3, -w * 0.9, h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'armor_shatter': {
      const r = p.size * 0.62;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.35);
      ctx.lineTo(-r * 0.2, -r * (0.9 + (p.variant % 2) * 0.18));
      ctx.lineTo(r * 0.88, -r * 0.45);
      ctx.lineTo(r * 0.72, r * 0.78);
      ctx.lineTo(-r * 0.68, r * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'debris_stone': {
      const r = p.size * 0.65;
      const ridge = r * (0.76 + (p.variant % 3) * 0.17);
      ctx.fillStyle = '#534B50';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.2);
      ctx.lineTo(-r * 0.31, -ridge);
      ctx.lineTo(r * 0.65, -r * 0.42);
      ctx.lineTo(r, r * 0.04);
      ctx.lineTo(r * 0.39, r * 0.68);
      ctx.lineTo(-r * 0.49, r * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(-r * 0.84, -r * 0.18);
      ctx.lineTo(-r * 0.29, -ridge * 0.86);
      ctx.lineTo(r * 0.63, -r * 0.32);
      ctx.lineTo(r * 0.38, -r * 0.14);
      ctx.lineTo(r * 0.04, -r * 0.28);
      ctx.lineTo(-r * 0.27, r * 0.05);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'debris_wood': {
      const w = p.size * 1.25;
      const h = Math.max(3.5, p.size * 0.32);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, -h * 0.45);
      ctx.lineTo(w * 0.35, -h * 0.5);
      ctx.lineTo(w * 0.55, 0);
      ctx.lineTo(w * 0.28, h * 0.5);
      ctx.lineTo(-w * 0.5, h * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'debris_metal': {
      const r = p.size * 0.55;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.6);
      ctx.lineTo(r * 0.9, -r * 0.35);
      ctx.lineTo(r * 0.65, r * 0.75);
      ctx.lineTo(-r * 0.75, r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, -r * 0.3);
      ctx.lineTo(r * 0.6, -r * 0.15);
      ctx.stroke();
      break;
    }
    case 'debris_glass': {
      const r = p.size * 0.65;
      ctx.globalAlpha = clamp(alpha * 0.85, 0, 1);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.72, r * 0.68);
      ctx.lineTo(-r * 0.62, r * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'loot_fountain':
      drawLootParticle(ctx, p);
      break;
    case 'stars':
    case 'star_burst':
      drawImpactFlare(
        ctx,
        p.size * (1 - progress * 0.48),
        p.color || '#EAB764',
        Math.sin(p.variant * 1.9) + progress * 0.4,
      );
      break;
    case 'hearts': {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.6;
      const s = p.size * 0.65;
      ctx.beginPath();
      ctx.moveTo(0, s);
      ctx.bezierCurveTo(-s * 1.4, 0, -s * 0.8, -s * 1.1, 0, -s * 0.3);
      ctx.bezierCurveTo(s * 0.8, -s * 1.1, s * 1.4, 0, 0, s);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'frost': {
      const fr = p.size * (1 - progress * 0.25);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-fr * 0.14, -fr * (1.28 + p.variant * 0.14));
      ctx.lineTo(fr * 0.55, 0);
      ctx.lineTo(0, fr * 1.25);
      ctx.lineTo(-fr * 0.46, -fr * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E9F9F8';
      ctx.beginPath();
      ctx.moveTo(-fr * 0.14, -fr * (1.28 + p.variant * 0.14));
      ctx.lineTo(fr * 0.16, 0);
      ctx.lineTo(0, fr * 1.25);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'petals': {
      const s = p.size * 0.72;
      ctx.scale(1, 0.38 + Math.abs(Math.cos(p.age * 12 + p.variant)) * 0.62);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-s, 0);
      ctx.quadraticCurveTo(-s * 0.2, -s * 0.7, s, -s * 0.2);
      ctx.lineTo(s * 0.7, 0);
      ctx.lineTo(s, s * 0.2);
      ctx.quadraticCurveTo(-s * 0.2, s * 0.7, -s, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'magic_cast_burst':
    case 'level_up_pillar':
    case 'ultimate_aura':
    case 'splash':
      drawEnergyMote(ctx, p, progress);
      break;
    case 'emoji': {
      ctx.font = `${Math.round(p.size)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.emoji || '✨', 0, 0);
      break;
    }
    default:
      break;
  }

  ctx.restore();
}
