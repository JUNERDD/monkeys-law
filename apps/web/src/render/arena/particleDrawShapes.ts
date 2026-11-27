import { clamp } from '@monkeys-law/shared';
import { CEL_INK } from '../mascot/celArtStyle.js';
import {
  drawComicExplosionBurst,
  drawKoBlastCannon,
  drawRisingSoulWisp,
} from './particleDrawKo.js';
import { resolveParticleAtlasMeta } from './particlePresets.js';
import type { PooledParticle } from './particlePresets.js';
import {
  blitParticleAtlasSprite,
  getParticleSpriteAtlas,
  type ParticleAtlasSurface,
} from './particleSpriteAtlas.js';
import { drawTaperedCelSlash } from './slashFxDraw.js';
import type { Particle } from './types.js';

function computeAtlasDrawRadius(p: PooledParticle, progress: number): number {
  const baseScale = p.atlasScale ?? 1;
  switch (p.preset) {
    case 'stars':
    case 'star_burst':
    case 'magic_cast_burst':
    case 'level_up_pillar':
    case 'ultimate_aura':
      return p.size * baseScale * (1 - progress * 0.35);
    case 'frost':
      return p.size * baseScale * (1 - progress * 0.25);
    case 'enemy_death_burst':
    case 'boss_explosion_chain':
      return p.size * (0.68 + progress * 0.82);
    default:
      return p.size * baseScale;
  }
}

function drawAsymHitSparkFallback(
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
    const rad = k % 2 === 0 ? radius * (k % 4 === 0 ? 1.45 : 1.15) : radius * 0.32;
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
  ctx.moveTo(0, -radius * 0.38);
  ctx.lineTo(radius * 0.34, 0);
  ctx.lineTo(0, radius * 0.38);
  ctx.lineTo(-radius * 0.34, 0);
  ctx.closePath();
  ctx.fill();
}

/**
 * Draws rotated/transformed cel-vector particle presets using pre-resolved 1024x1024 atlas
 * sprite IDs (zero per-particle `.trim().toUpperCase()` or RegExp overhead), skipping
 * `save()/rotate()/restore()` for symmetric or zero-rotation atlas blits.
 */
export function drawTransformedParticle(
  ctx: CanvasRenderingContext2D,
  particle: Particle,
  progress: number,
  alpha: number,
  atlasArg?: ParticleAtlasSurface | null,
): void {
  const p = particle as PooledParticle;
  const atlas = atlasArg === undefined ? getParticleSpriteAtlas() : atlasArg;
  const spriteId = resolveParticleAtlasMeta(p);

  // Fast-path atlas blit: skip save/rotate/restore for non-rotating or zero-rotation sprites
  if (atlas && spriteId && p.preset !== 'soul_ascend' && p.preset !== 'slash') {
    const drawR = computeAtlasDrawRadius(p, progress);
    const drawAlpha =
      p.preset === 'debris_glass'
        ? clamp(alpha * 0.86, 0, 1)
        : p.preset === 'enemy_death_burst' || p.preset === 'boss_explosion_chain'
          ? clamp(alpha * (1 - progress * 0.2), 0, 1)
          : alpha;
    const needsRotate = !p.atlasNoRotate && Math.abs(p.rotation) >= 0.01;
    if (!needsRotate) {
      ctx.globalAlpha = drawAlpha;
      blitParticleAtlasSprite(ctx, atlas, spriteId, p.x, p.y, drawR);
      return;
    }
    ctx.save();
    ctx.globalAlpha = drawAlpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    blitParticleAtlasSprite(ctx, atlas, spriteId, 0, 0, drawR);
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y);
  if (p.preset !== 'hearts' && p.preset !== 'soul_ascend' && Math.abs(p.rotation) >= 0.005) {
    ctx.rotate(p.rotation);
  }

  switch (p.preset) {
    case 'ko_beam':
    case 'ko_blast_cannon':
      drawKoBlastCannon(ctx, p, progress, alpha);
      break;
    case 'enemy_death_burst':
    case 'boss_explosion_chain':
      drawComicExplosionBurst(ctx, p, progress, alpha, atlas);
      break;
    case 'soul_ascend':
      drawRisingSoulWisp(ctx, p, progress, alpha, atlas);
      break;
    case 'slash': {
      const rad = p.size * (0.94 + progress * 0.22);
      const wake = p.color && p.color !== '#FFFFFF' ? p.color : '#BAE6FD';
      drawTaperedCelSlash(ctx, {
        cx: 0,
        cy: 0,
        radius: rad,
        thickness: Math.max(9, rad * 0.42),
        baseAngle: 0,
        spread: 0.92,
        direction: p.spin >= 0 ? 1 : -1,
        wakeColor: wake,
        alpha,
        speedLineCount: 2,
        tipSparkSize: Math.max(5.5, rad * 0.24),
      });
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
      const r = p.size * 0.52;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.0;
      ctx.fillStyle = p.variant === 0 ? '#C2621A' : p.variant === 1 ? '#E11D48' : '#FFE14D';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.9);
      ctx.lineTo(r * 0.8, 0);
      ctx.lineTo(0, r * 0.9);
      ctx.lineTo(-r * 0.8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'stars':
    case 'star_burst':
      drawAsymHitSparkFallback(ctx, p.size * (1 - progress * 0.35), p.color || '#FFE14D');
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
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -fr * 1.25);
      ctx.lineTo(fr * 0.55, 0);
      ctx.lineTo(0, fr * 1.25);
      ctx.lineTo(-fr * 0.55, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'petals': {
      const s = p.size * 0.72;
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
    case 'splash': {
      const ur = p.size * (1 - progress * 0.35);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -ur * 1.38);
      ctx.lineTo(ur * 0.54, 0);
      ctx.lineTo(0, ur * 1.38);
      ctx.lineTo(-ur * 0.54, 0);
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
