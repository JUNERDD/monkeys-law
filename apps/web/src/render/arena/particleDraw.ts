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
import { blitParticleAtlasSprite, getParticleSpriteAtlas } from './particleSpriteAtlas.js';
import type { FloatingText, Particle, WorldBounds } from './types.js';

type FloatGradKind = 'gold' | 'heal' | 'damage';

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
    // Bold `#FFE14D -> #E52222` red-gold arcade damage numeral fill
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
const NUMERIC_FLOAT_RE = /^[+-]?\d+(?:\s*(?:G|金币|%|HP|DMG))?!?$/i;
const GOLD_FLOAT_RE = /^\+\d+\s*(?:G|金币)$/i;
const HEAL_FLOAT_RE = /^(?:\+\d+\s*HP|-\d+%\s*(?:HEAL|CRYSTAL|回复|水晶))/i;

function getParticleCullPad(p: Particle): number {
  if (p.preset === 'ko_beam' || p.preset === 'ko_blast_cannon') return 980;
  if (p.preset === 'ring' || p.preset === 'shockwave' || p.preset === 'lightning') {
    return p.size + 130;
  }
  return p.size + 42;
}

/**
 * Draws a puffy matte tan / warm-slate cartoon cel dust cloud
 * using a 2-pass silhouette contour (`2px #26201C` outer rim + seamless overlapping billows).
 */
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

  // Pass 1: outer warm-ink contour silhouette around all 3 billows
  ctx.strokeStyle = CEL_DUST_INK;
  ctx.lineWidth = 4.0;
  ctx.beginPath();
  ctx.arc(x - offX, y + offY, rad * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + offX, y + offY * 0.8, rad * 0.68, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y - offY * 0.7, rad * 0.88, 0, Math.PI * 2);
  ctx.stroke();

  // Pass 2: seamless matte tan/slate fill covering interior strokes
  ctx.fillStyle = baseFill;
  ctx.beginPath();
  ctx.arc(x - offX, y + offY, rad * 0.72, 0, Math.PI * 2);
  ctx.arc(x + offX, y + offY * 0.8, rad * 0.68, 0, Math.PI * 2);
  ctx.arc(x, y - offY * 0.7, rad * 0.88, 0, Math.PI * 2);
  ctx.fill();

  // Soft cel top puff highlight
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
    const p = particles[i]!;
    const cullPad = getParticleCullPad(p);
    if (isOutsideViewport(viewport, p.x, p.y, cullPad, cullPad)) {
      continue;
    }

    const progress = clamp(p.age / p.life, 0, 1);
    const alpha = clamp(progress < 0.72 ? 1 : (1 - progress) / 0.28, 0, 1);

    switch (p.preset) {
      case 'ring':
      case 'shockwave': {
        // Crisp inked expanding shockwave/air-ring
        const expand = p.preset === 'shockwave' ? (p.variant === 0 ? 78 : 54) : 48;
        const rad = p.size + progress * expand;
        const innerW = Math.max(
          1.4,
          (p.preset === 'shockwave' ? 3.2 : 2.6) * (1 - progress * 0.72),
        );
        ctx.globalAlpha = alpha * 0.86;
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = innerW + 3.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = p.variant === 0 ? '#FFFFFF' : '#FFE14D';
        ctx.lineWidth = innerW;
        ctx.stroke();
        break;
      }
      case 'flame': {
        // Crisp 2-tone cel flame puff/tongue with `#181412` ink contour
        const rad = Math.max(3, p.size * (1 - progress * 0.42));
        ctx.globalAlpha = alpha;
        if (atlas) {
          blitParticleAtlasSprite(ctx, atlas, 'flame_tongue', p.x, p.y, rad);
        } else {
          ctx.fillStyle = '#F97316';
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FFE14D';
          ctx.beginPath();
          ctx.arc(p.x, p.y - rad * 0.14, rad * 0.52, 0, Math.PI * 2);
          ctx.fill();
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
        ctx.lineWidth = 5.4;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(mx, my);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3.0;
        ctx.stroke();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        break;
      }
      case 'smoke': {
        const rad = p.size * (0.95 + progress * 0.85);
        ctx.globalAlpha = clamp((1 - progress) * 0.88, 0, 1);
        if (atlas) {
          const spriteId = p.variant % 3 === 0 ? 'dust_slate' : 'dust_tan';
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
        drawTransformedParticle(ctx, p, progress, alpha, atlas);
        break;
      default: {
        // Untransformed lightweight spark dots (zero per-particle save/restore)
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * (1 - progress)), 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }
  }
  ctx.restore();
}

function drawArcadeFloatingText(
  ctx: CanvasRenderingContext2D,
  f: FloatingText,
  progress: number,
): void {
  const alpha = progress < 0.72 ? 1 : (1 - progress) / 0.28;
  const pop = progress < 0.14 ? 1.24 - (progress / 0.14) * 0.24 : 1.0;
  const isNumeric = NUMERIC_FLOAT_RE.test(f.text);
  const isGold = GOLD_FLOAT_RE.test(f.text);
  const isHeal = HEAL_FLOAT_RE.test(f.text);

  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  if (isNumeric) {
    // Condensed bold arcade numeral (`30`, `7`, `31`, `+5G`)
    ctx.scale(0.84 * pop, 1.08 * pop);
    ctx.font = ARCADE_DAMAGE_NUM_FONT;

    // Thick `#141110` black outline + subtle 1.5px arcade drop
    ctx.strokeStyle = '#141110';
    ctx.lineWidth = 4.2;
    ctx.strokeText(f.text, 1.5, 2.0);
    ctx.strokeText(f.text, 0, 0);

    ctx.fillStyle = getCachedFloatTextGradient(ctx, isGold ? 'gold' : isHeal ? 'heal' : 'damage');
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

/**
 * Renders Layer 6: Pure cel-vector Particle System (matte tan dust clouds,
 * 6-point white hit-sparks, thin white/gold air-rings, winged angel-souls) and chunky
 * red-gold arcade damage numbers.
 */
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
    const f = floatingTexts[i]!;
    if (isOutsideViewport(viewport, f.x, f.y, 140, 48)) {
      continue;
    }
    const progress = clamp(f.age / f.life, 0, 1);
    drawArcadeFloatingText(ctx, f, progress);
  }
}
