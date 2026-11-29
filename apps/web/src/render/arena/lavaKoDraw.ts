import { clamp, type PackedPlayer } from '@monkeys-law/shared';
import type { TrackedCombatant } from './koEffectsActions.js';
import type { ParticleSystem } from './particleSystem.js';
import type { Particle } from './types.js';

/** The moving melt and the fighter's feet can both cross between two snapshots. */
export function watchLavaCrossing(
  last: TrackedCombatant,
  actor: PackedPlayer,
  lavaY: number | null,
  inCombat: boolean,
  particles: ParticleSystem,
): void {
  if (lavaY == null) return;
  const depth = actor.y + actor.radius - lavaY;
  if (!inCombat || actor.lifecycle !== 'ALIVE' || depth < 0) {
    last.lavaContactX = undefined;
  } else if (last.lavaDepth !== undefined && last.lavaDepth < 0 && last.lifecycle === 'ALIVE') {
    const fraction = -last.lavaDepth / (depth - last.lavaDepth);
    last.lavaContactX = last.x + (actor.x - last.x) * fraction;
    spawnLavaDisturbance(particles, last.lavaContactX, lavaY, 'entry');
  }
  last.lavaDepth = depth;
}

export function spawnLavaDisturbance(
  particles: ParticleSystem,
  x: number,
  y: number,
  kind: 'entry' | 'steam',
): void {
  const splash = particles.spawnKo('ko_blast_cannon', x, y, 1, '#FFE7AD', 0, 1);
  if (splash) {
    splash.lavaWake = kind;
    splash.life = kind === 'entry' ? 0.66 : 0.78;
  }
}

export function drawLavaDisturbance(ctx: CanvasRenderingContext2D, p: Particle, y: number): void {
  const t = clamp(p.age / p.life, 0, 1);
  const r = p.size;
  const entry = p.lavaWake === 'entry';
  ctx.save();
  ctx.translate(p.x, y);
  ctx.lineCap = 'round';
  // A falling body depresses the pool, throwing two unequal lips back across the hot surface.
  if (entry) {
    const surge = Math.sin(Math.min(1, t * 1.45) * Math.PI);
    const reach = r * (0.45 + t * 1.2);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const x = reach * side * (i === 0 ? 0.75 : 1);
      const lift = r * surge * (i === 0 ? 0.69 : 0.46);
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = '#EA904E';
      ctx.beginPath();
      ctx.moveTo(side * r * 0.04, 2);
      ctx.bezierCurveTo(x * 0.26, 8, x * 0.45, -lift * 0.83, x, -lift);
      ctx.quadraticCurveTo(x * 0.68, -lift * 0.49, x * 0.75, -3);
      ctx.quadraticCurveTo(x, 2, x * 1.32, 1);
      ctx.quadraticCurveTo(x * 0.52, 12, side * r * 0.04, 2);
      ctx.fill();
      ctx.strokeStyle = '#FFE8AC';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(x * 0.31, -2);
      ctx.quadraticCurveTo(x * 0.56, -lift * 0.82, x * 0.91, -lift * 0.94);
      ctx.stroke();
    }
  }

  // Ash rises from the breach as cooler rock fragments follow separate ballistic arcs.
  for (let i = 0; i < 3; i++) {
    const a = clamp(t * 1.35 - i * 0.14, 0, 1);
    const side = i === 1 ? -1 : 1;
    const x = side * r * (i * 0.1 + a * (0.25 + i * 0.11));
    const lift = r * a * (1.32 + i * 0.24);
    const w = r * (0.07 + a * (0.14 + i * 0.025));
    ctx.globalAlpha = Math.sin(a * Math.PI) * (entry ? 0.57 : 0.84);
    ctx.fillStyle = i === 1 ? '#CAB5A1' : '#F2DEBB';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.56, -lift + r * 0.14);
    ctx.bezierCurveTo(
      x - w * 1.45,
      -lift - r * 0.24,
      x + w,
      -lift - r * 0.2,
      x + w * 0.32,
      -lift - r * 0.61,
    );
    ctx.bezierCurveTo(
      x + w * 1.72,
      -lift - r * 0.35,
      x + w * 0.06,
      -lift - r * 0.08,
      x - w * 0.56,
      -lift + r * 0.14,
    );
    ctx.fill();
  }
  if (entry) {
    for (let i = 0; i < 6; i++) {
      const a = clamp(t * 1.25 - (i % 3) * 0.045, 0, 1);
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * r * a * (0.66 + 0.16 * i);
      const py = -r * a * (1 - a) * (2.2 + (i % 4) * 0.74);
      const size = r * (0.046 + (i % 3) * 0.014) * (1 - a * 0.55);
      ctx.globalAlpha = (1 - a) * Math.min(1, a * 14);
      ctx.fillStyle = a < 0.48 ? '#FFD58C' : '#9B6553';
      ctx.beginPath();
      ctx.ellipse(x, py, size, size * 0.55, side * (a - 0.45) * 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
