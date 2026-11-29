import { clamp } from '@monkeys-law/shared';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { drawDust, drawElectricArc, drawFlame, drawFlyingSpark } from './particleElementDraw.js';
import { drawKoBlastCannon } from './koWakeDraw.js';
import { rememberKoExit } from './koTrajectory.js';
import { drawLavaDisturbance } from './lavaKoDraw.js';
import { drawTransformedParticle } from './particleDrawShapes.js';
import { drawGradientFloatText } from './gradientFloatText.js';
import { classifyFloatTextStyle } from './particleSpawner.js';
import type { FloatTextStyleKind } from './particleSpawner.js';
import { drawImpactShockBurst } from './slashFxDraw.js';
import type { FloatingText, Particle, WorldBounds } from './types.js';

export { classifyFloatTextStyle };
export type { FloatTextStyleKind };

export type PooledFloatingText = FloatingText & {
  floatStyle?: FloatTextStyleKind;
  classifiedText?: string;
};

const ARCADE_CALLOUT_FONT =
  '900 18px "Bricolage Grotesque", "Plus Jakarta Sans", "PingFang SC", system-ui, sans-serif';

function getParticleCullPad(p: Particle): number {
  if (p.preset === 'ko_beam' || p.preset === 'ko_blast_cannon') return 620;
  if (p.preset === 'ring' || p.preset === 'shockwave' || p.preset === 'lightning') {
    return p.size + 130;
  }
  return p.size + 42;
}

function drawParticleBatch(
  ctx: CanvasRenderingContext2D,
  particles: readonly Particle[],
  viewport?: WorldBounds,
  visible?: WorldBounds,
  lavaY?: number | null,
): void {
  if (particles.length === 0) return;
  ctx.save();
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]!;
    if (p.lavaWake) {
      const surface = lavaY ?? p.y;
      if (!isOutsideViewport(viewport, p.x, surface, p.size * 2.4)) {
        drawLavaDisturbance(ctx, p, surface);
      }
      continue;
    }
    const anchored = visible !== undefined && p.exitU !== undefined && p.exitV !== undefined;
    if (anchored && !p.exitHeld) {
      if (p.x < visible.left || p.x > visible.right || p.y < visible.top || p.y > visible.bottom) {
        p.exitHeld = true;
      } else {
        rememberKoExit(p, p.x, p.y, visible);
      }
    }
    const cullPad = getParticleCullPad(p);
    if (!anchored && isOutsideViewport(viewport, p.x, p.y, cullPad, cullPad)) continue;

    const progress = clamp(p.age / p.life, 0, 1);
    const alpha = clamp(progress < 0.72 ? 1 : (1 - progress) / 0.28, 0, 1);

    ctx.globalAlpha = alpha;
    if (anchored) {
      ctx.save();
      ctx.translate(
        visible.left + p.exitU! * (visible.right - visible.left),
        visible.top + p.exitV! * (visible.bottom - visible.top),
      );
      ctx.rotate(p.rotation);
      drawKoBlastCannon(ctx, p, progress, alpha);
      ctx.restore();
      continue;
    }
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
    drawGradientFloatText(ctx, f.text, style);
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
  visible?: WorldBounds,
  lavaY?: number | null,
): void {
  drawParticleBatch(ctx, particles, viewport);
  if (koParticles && koParticles.length > 0) {
    drawParticleBatch(ctx, koParticles, viewport, visible, lavaY);
  }
  if (floatingTexts.length === 0) return;
  for (let i = 0; i < floatingTexts.length; i++) {
    const f = floatingTexts[i]! as PooledFloatingText;
    if (isOutsideViewport(viewport, f.x, f.y, 140, 48)) continue;
    drawArcadeFloatingText(ctx, f, clamp(f.age / f.life, 0, 1));
  }
}
