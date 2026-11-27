import { clamp } from '@monkeys-law/shared';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import {
  CEL_DUST_INK,
  CEL_DUST_LIGHT,
  CEL_DUST_SLATE,
  CEL_DUST_TAN,
  CEL_INK,
} from '../mascot/celArtStyle.js';
import { drawTransformedParticle } from './particleDrawShapes.js';
import { resolveParticleAtlasMeta } from './particlePresets.js';
import type { PooledParticle } from './particlePresets.js';
import { classifyFloatTextStyle } from './particleSpawner.js';
import type { FloatTextStyleKind } from './particleSpawner.js';
import { blitParticleAtlasSprite, getParticleSpriteAtlas } from './particleSpriteAtlas.js';
import { drawImpactShockBurst } from './slashFxDraw.js';
import type { FloatingText, Particle, WorldBounds } from './types.js';

export { classifyFloatTextStyle };
export type { FloatTextStyleKind };
type FloatGradKind = 'gold' | 'heal' | 'damage';

export type PooledFloatingText = FloatingText & {
  floatStyle?: FloatTextStyleKind;
  classifiedText?: string;
};

const floatTextGradsByCtx = new WeakMap<
  CanvasRenderingContext2D,
  Partial<Record<FloatGradKind, CanvasGradient>>
>();

function getCachedFloatTextGradient(
  ctx: CanvasRenderingContext2D,
  kind: FloatGradKind,
): CanvasGradient {
  let cache = floatTextGradsByCtx.get(ctx);
  if (!cache) {
    cache = {};
    floatTextGradsByCtx.set(ctx, cache);
  }
  const existing = cache[kind];
  if (existing) return existing;

  const grad = ctx.createLinearGradient(0, -13, 0, 12);
  if (kind === 'gold') {
    grad.addColorStop(0, '#FFF8B8');
    grad.addColorStop(0.5, '#FFE14D');
    grad.addColorStop(1, '#D97706');
  } else if (kind === 'heal') {
    grad.addColorStop(0, '#BBF7D0');
    grad.addColorStop(1, '#16A34A');
  } else {
    grad.addColorStop(0, '#FFE14D');
    grad.addColorStop(0.42, '#FF8C1A');
    grad.addColorStop(1, '#E52222');
  }
  cache[kind] = grad;
  return grad;
}

const ARCADE_DAMAGE_NUM_FONT =
  '900 25px "Impact", "Arial Narrow", "Bricolage Grotesque", system-ui, sans-serif';
const ARCADE_CALLOUT_FONT =
  '900 18px "Bricolage Grotesque", "Plus Jakarta Sans", "PingFang SC", system-ui, sans-serif';

function getParticleCullPad(p: Particle): number {
  if (p.preset === 'ko_beam' || p.preset === 'ko_blast_cannon') return 980;
  if (p.preset === 'ring' || p.preset === 'shockwave' || p.preset === 'lightning') {
    return p.size + 130;
  }
  return p.size + 42;
}

function drawCelDustPuff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rad: number,
  variant: number,
): void {
  const baseFill = variant % 3 === 0 ? CEL_DUST_SLATE : CEL_DUST_TAN;
  const hiFill = variant % 3 === 0 ? '#92887E' : CEL_DUST_LIGHT;
  const offX = rad * 0.56;
  const offY = rad * 0.22;
  ctx.strokeStyle = CEL_DUST_INK;
  ctx.lineWidth = 4.0;
  for (const [ox, oy, sr] of [
    [-offX, offY, 0.72],
    [offX, offY * 0.8, 0.68],
    [0, -offY * 0.7, 0.88],
  ] as const) {
    ctx.beginPath();
    ctx.arc(x + ox, y + oy, rad * sr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = baseFill;
  ctx.beginPath();
  ctx.arc(x - offX, y + offY, rad * 0.72, 0, Math.PI * 2);
  ctx.arc(x + offX, y + offY * 0.8, rad * 0.68, 0, Math.PI * 2);
  ctx.arc(x, y - offY * 0.7, rad * 0.88, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hiFill;
  ctx.beginPath();
  ctx.arc(x - rad * 0.14, y - offY * 1.15, rad * 0.44, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticleBatch(
  ctx: CanvasRenderingContext2D,
  particles: readonly Particle[],
  viewport?: WorldBounds,
): void {
  if (particles.length === 0) return;
  const atlas = getParticleSpriteAtlas();
  ctx.save();
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]! as PooledParticle;
    const cullPad = getParticleCullPad(p);
    if (isOutsideViewport(viewport, p.x, p.y, cullPad, cullPad)) continue;

    const progress = clamp(p.age / p.life, 0, 1);
    const alpha = clamp(progress < 0.72 ? 1 : (1 - progress) / 0.28, 0, 1);

    switch (p.preset) {
      case 'ring':
      case 'shockwave':
        drawImpactShockBurst(ctx, p, progress, alpha, atlas);
        break;
      case 'flame': {
        const rad = Math.max(3, p.size * (1 - progress * 0.38));
        ctx.globalAlpha = alpha;
        const spriteId = resolveParticleAtlasMeta(p);
        if (atlas && spriteId) {
          blitParticleAtlasSprite(ctx, atlas, spriteId, p.x, p.y, rad);
        } else {
          ctx.fillStyle = '#F97316';
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - rad * 1.25);
          ctx.quadraticCurveTo(p.x + rad * 0.9, p.y, p.x, p.y + rad * 0.85);
          ctx.quadraticCurveTo(p.x - rad * 0.9, p.y, p.x, p.y - rad * 1.25);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        break;
      }
      case 'lightning': {
        const ex = p.hasEnd ? p.endX : p.x + 36;
        const ey = p.hasEnd ? p.endY : p.y;
        const mx = (p.x + ex) * 0.5 + (((p.age * 300) % 14) - 7);
        const my = (p.y + ey) * 0.5 + (((p.age * 240) % 14) - 7);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 5.2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(mx, my);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.8;
        ctx.stroke();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        break;
      }
      case 'smoke': {
        const rad = p.size * (0.95 + progress * 0.82);
        ctx.globalAlpha = clamp((1 - progress) * 0.86, 0, 1);
        const spriteId = resolveParticleAtlasMeta(p);
        if (atlas && spriteId) {
          blitParticleAtlasSprite(ctx, atlas, spriteId, p.x, p.y, rad);
        } else {
          drawCelDustPuff(ctx, p.x, p.y, rad, p.variant);
        }
        break;
      }
      case 'ko_beam':
      case 'ko_blast_cannon':
      case 'slash':
      case 'confetti':
      case 'debris_stone':
      case 'debris_wood':
      case 'debris_metal':
      case 'debris_glass':
      case 'stars':
      case 'star_burst':
      case 'hearts':
      case 'frost':
      case 'petals':
      case 'ultimate_aura':
      case 'emoji':
      case 'enemy_death_burst':
      case 'boss_explosion_chain':
      case 'soul_ascend':
      case 'armor_shatter':
      case 'loot_fountain':
      case 'magic_cast_burst':
      case 'level_up_pillar':
      case 'splash':
        drawTransformedParticle(ctx, p, progress, alpha, atlas);
        break;
      default: {
        const rad = p.size * (0.65 + 0.55 * (1 - progress));
        const spriteId = resolveParticleAtlasMeta(p);
        ctx.globalAlpha = alpha;
        if (atlas && spriteId) {
          const rot = Math.abs(p.vx) + Math.abs(p.vy) > 4 ? Math.atan2(p.vy, p.vx) : p.rotation;
          if (Math.abs(rot) < 0.01) {
            blitParticleAtlasSprite(ctx, atlas, spriteId, p.x, p.y, rad * 1.15);
          } else {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(rot);
            blitParticleAtlasSprite(ctx, atlas, spriteId, 0, 0, rad * 1.15);
            ctx.restore();
          }
        } else {
          const speed = Math.hypot(p.vx, p.vy) || 1;
          const nx = p.vx / speed;
          const ny = p.vy / speed;
          const len = rad * 2.1;
          const wid = Math.max(1.6, rad * 0.48);
          ctx.fillStyle = p.color;
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(p.x + nx * len, p.y + ny * len);
          ctx.lineTo(p.x - ny * wid, p.y + nx * wid);
          ctx.lineTo(p.x - nx * len * 0.7, p.y - ny * len * 0.7);
          ctx.lineTo(p.x + ny * wid, p.y - nx * wid);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        break;
      }
    }
  }
  ctx.restore();
}

function drawArcadeFloatingText(
  ctx: CanvasRenderingContext2D,
  f: PooledFloatingText,
  progress: number,
): void {
  const alpha = progress < 0.72 ? 1 : (1 - progress) / 0.28;
  const pop = progress < 0.14 ? 1.24 - (progress / 0.14) * 0.24 : 1.0;

  let style = f.floatStyle;
  if (style === undefined || f.classifiedText !== f.text) {
    style = classifyFloatTextStyle(f.text);
    f.floatStyle = style;
    f.classifiedText = f.text;
  }

  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  if (style !== 'callout') {
    ctx.scale(0.84 * pop, 1.08 * pop);
    ctx.font = ARCADE_DAMAGE_NUM_FONT;
    ctx.strokeStyle = '#141110';
    ctx.lineWidth = 4.2;
    ctx.strokeText(f.text, 1.5, 2.0);
    ctx.strokeText(f.text, 0, 0);
    ctx.fillStyle = getCachedFloatTextGradient(ctx, style);
    ctx.fillText(f.text, 0, 0);
  } else {
    ctx.scale(pop, pop);
    ctx.font = ARCADE_CALLOUT_FONT;
    ctx.strokeStyle = '#141110';
    ctx.lineWidth = 3.8;
    ctx.strokeText(f.text, 0, 0);
    ctx.fillStyle = f.color || '#FFE14D';
    ctx.fillText(f.text, 0, 0);
  }
  ctx.restore();
}

export function drawParticlesAndFloats(
  ctx: CanvasRenderingContext2D,
  particles: readonly Particle[],
  floatingTexts: readonly FloatingText[],
  viewport?: WorldBounds,
  koParticles?: readonly Particle[],
): void {
  drawParticleBatch(ctx, particles, viewport);
  if (koParticles && koParticles.length > 0) {
    drawParticleBatch(ctx, koParticles, viewport);
  }
  if (floatingTexts.length === 0) return;
  for (let i = 0; i < floatingTexts.length; i++) {
    const f = floatingTexts[i]! as PooledFloatingText;
    if (isOutsideViewport(viewport, f.x, f.y, 140, 48)) continue;
    drawArcadeFloatingText(ctx, f, clamp(f.age / f.life, 0, 1));
  }
}
