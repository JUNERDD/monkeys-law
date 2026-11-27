import { clamp } from '@monkeys-law/shared';
import { CEL_INK } from '../mascot/celArtStyle.js';
import {
  drawComicExplosionBurst,
  drawKoBlastCannon,
  drawRisingSoulWisp,
} from './particleDrawKo.js';
import {
  blitParticleAtlasSprite,
  getParticleSpriteAtlas,
  type ParticleAtlasSpriteId,
  type ParticleAtlasSurface,
} from './particleSpriteAtlas.js';
import type { Particle } from './types.js';

const GOLD_SPARK_RE = /^(|#FFE14D|#FEF08A|#FACC15|#F4C430|#FFCA3A|#FFFFFF)$/;
const CYAN_RE = /^(#38BDF8|#22D3EE|#67E8F9|#00BBF9|#E0F2FE)$/;
const CRIMSON_RE = /^(#FF595E|#EF4444|#FB7185|#F97316|#D43B18)$/;
const GOLD_DIAMOND_RE = /^(|#F4C430|#FEF08A|#FFE14D|#FACC15|#D43B18|#FF6E4A)$/;
const GOLD_PETAL_RE = /^(#FDE047|#FFE14D|#FACC15)$/;

function tryBlitTransformedAtlasSprite(
  ctx: CanvasRenderingContext2D,
  atlas: ParticleAtlasSurface,
  p: Particle,
  progress: number,
): boolean {
  const c = (p.color || '').trim().toUpperCase();
  let id: ParticleAtlasSpriteId | null = null;
  let r = p.size;
  if (p.preset === 'armor_shatter' || p.preset === 'debris_stone') {
    id = p.variant % 2 === 0 ? 'rock_debris_a' : 'rock_debris_b';
    r = p.size * 0.62;
  } else if (p.preset === 'debris_wood') {
    id = 'wood_splinter';
    r = p.size * 0.56;
  } else if (p.preset === 'debris_metal') {
    id = 'metal_shard';
    r = p.size * 0.55;
  } else if (p.preset === 'stars' || p.preset === 'star_burst') {
    id = GOLD_SPARK_RE.test(c)
      ? 'spark_gold'
      : CYAN_RE.test(c)
        ? 'spark_cyan'
        : CRIMSON_RE.test(c)
          ? 'spark_crimson'
          : null;
    r = p.size * (1 - progress * 0.35);
  } else if (p.preset === 'frost') {
    id = 'frost_shard';
    r = p.size * (1 - progress * 0.25);
  } else if (p.preset === 'petals') {
    id = GOLD_PETAL_RE.test(c) ? 'petal_gold' : 'petal_pink';
    r = p.size * 0.76;
  } else if (
    p.preset === 'magic_cast_burst' ||
    p.preset === 'level_up_pillar' ||
    p.preset === 'ultimate_aura'
  ) {
    id = GOLD_DIAMOND_RE.test(c) ? 'diamond_gold' : CYAN_RE.test(c) ? 'diamond_cyan' : null;
    r = p.size * (1 - progress * 0.35);
  }
  if (!id) return false;
  blitParticleAtlasSprite(ctx, atlas, id, 0, 0, r);
  return true;
}

/**
 * Draws crisp 6-point radial white cel hit-sparks.
 */
function drawRadialSixPointHitSpark(
  ctx: CanvasRenderingContext2D,
  radius: number,
  innerTint: string,
): void {
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6;
    const rad = k % 2 === 0 ? radius * 1.35 : radius * 0.36;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = innerTint;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Draws rotated/transformed cel-vector particle presets (zero `vfx-atlas` stamps).
 */
export function drawTransformedParticle(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  progress: number,
  alpha: number,
  atlasArg?: ParticleAtlasSurface | null,
): void {
  const atlas = atlasArg === undefined ? getParticleSpriteAtlas() : atlasArg;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y);
  if (p.preset !== 'hearts' && p.preset !== 'soul_ascend') {
    ctx.rotate(p.rotation);
  }
  if (atlas && tryBlitTransformedAtlasSprite(ctx, atlas, p, progress)) {
    ctx.restore();
    return;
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
      // Crisp pure-white cel blade crescent smear with subtle ink outer rim
      const rad = p.size * (0.9 + progress * 0.25);
      const inner = rad * 0.62;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.0;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, rad, -0.82, 0.82);
      ctx.arc(0, 0, inner, 0.82, -0.82, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = Math.max(1.2, 2.4 * (1 - progress));
      ctx.beginPath();
      ctx.arc(0, 0, inner + 1.5, -0.7, 0.7);
      ctx.stroke();
      break;
    }
    case 'confetti': {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.2;
      ctx.fillRect(-p.size * 0.5, -p.size * 0.28, p.size, p.size * 0.56);
      ctx.strokeRect(-p.size * 0.5, -p.size * 0.28, p.size, p.size * 0.56);
      break;
    }
    case 'armor_shatter':
    case 'debris_stone': {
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
    case 'loot_fountain': {
      const r = p.size * 0.5;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.2;
      if (p.variant === 0) {
        // Mini inked roast drumstick
        ctx.fillStyle = '#C2621A';
        ctx.beginPath();
        ctx.ellipse(-r * 0.2, 0, r * 0.72, r * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.variant === 1) {
        // Mini crimson potion
        ctx.fillStyle = '#E11D48';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Mini minted gold coin
        ctx.fillStyle = '#FFE14D';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.72, r * 0.84, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'stars':
    case 'star_burst': {
      // Crisp white 6-point radial cel hit-spark
      const sparkR = p.size * (1 - progress * 0.35);
      drawRadialSixPointHitSpark(ctx, sparkR, p.color || '#FFE14D');
      break;
    }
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
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(-Math.cos(a) * fr, -Math.sin(a) * fr);
        ctx.lineTo(Math.cos(a) * fr, Math.sin(a) * fr);
        ctx.stroke();
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, fr * 0.28, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'petals': {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 0.72, p.size * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'magic_cast_burst':
    case 'level_up_pillar':
    case 'ultimate_aura': {
      const ur = p.size * (1 - progress * 0.35);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -ur * 1.42);
      ctx.lineTo(ur * 0.56, 0);
      ctx.lineTo(0, ur * 1.42);
      ctx.lineTo(-ur * 0.56, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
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
