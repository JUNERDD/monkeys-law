import { clamp } from '@monkeys-law/shared';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { drawDust, drawElectricArc, drawFlame, drawFlyingSpark } from './particleElementDraw.js';
import { drawTransformedParticle } from './particleDrawShapes.js';
import { classifyFloatTextStyle } from './particleSpawner.js';
import type { FloatTextStyleKind } from './particleSpawner.js';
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

function drawParticleBatch(
  ctx: CanvasRenderingContext2D,
  particles: readonly Particle[],
  viewport?: WorldBounds,
): void {
  if (particles.length === 0) return;
  ctx.save();
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]!;
    const cullPad = getParticleCullPad(p);
    if (isOutsideViewport(viewport, p.x, p.y, cullPad, cullPad)) continue;

    const progress = clamp(p.age / p.life, 0, 1);
    const alpha = clamp(progress < 0.72 ? 1 : (1 - progress) / 0.28, 0, 1);

    ctx.globalAlpha = alpha;
    switch (p.preset) {
      case 'ring':
      case 'shockwave':
        drawImpactShockBurst(ctx, p, progress, alpha);
        break;
      case 'flame':
        drawFlame(ctx, p, progress);
        break;
      case 'lightning':
        drawElectricArc(ctx, p, progress);
        break;
      case 'smoke':
      case 'chalk_dust':
        drawDust(ctx, p, progress);
        break;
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
        drawTransformedParticle(ctx, p, progress, alpha);
        break;
      default:
        drawFlyingSpark(ctx, p, progress);
        break;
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
