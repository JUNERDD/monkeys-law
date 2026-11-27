import { clamp } from '@monkeys-law/shared';
import type { PackedArena } from '@monkeys-law/shared';
import { CANVAS_INK } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import type { BeltPlaneSpec, WorldBounds } from './types.js';
import { drawVfxAtlasCell } from './vfxAtlasDraw.js';

export const MAX_GROUND_DECALS = 12;

export type GroundDecalKind = 'scorch' | 'crack';

export interface GroundDecal {
  active: boolean;
  kind: GroundDecalKind;
  x: number;
  y: number;
  radius: number;
  age: number;
  life: number;
  seed: number;
}

function readArenaBeltPlane(arena: PackedArena): BeltPlaneSpec | null {
  const maybe = (arena as unknown as { readonly beltPlane?: BeltPlaneSpec }).beltPlane;
  if (
    maybe &&
    Number.isFinite(maybe.minZ) &&
    Number.isFinite(maybe.maxZ) &&
    Number.isFinite(maybe.groundY)
  ) {
    return maybe;
  }
  return null;
}

/**
 * Fixed 12-slot zero-GC fading ground decal pool (scorch craters & impact cracks)
 * clamped cleanly to platforms or 2.5D belt-scroll road surfaces; skipped on `low` tier.
 */
export class GroundDecalPool {
  private readonly slots: GroundDecal[] = [];
  private cursor = 0;
  private activeCount = 0;

  constructor() {
    for (let i = 0; i < MAX_GROUND_DECALS; i++) {
      this.slots.push({
        active: false,
        kind: 'scorch',
        x: 0,
        y: 0,
        radius: 26,
        age: 0,
        life: 4,
        seed: i * 1.37,
      });
    }
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  spawnOnSurface(
    arena: PackedArena,
    x: number,
    y: number,
    radius = 28,
    kind: GroundDecalKind = 'scorch',
  ): boolean {
    let surfaceY = Infinity;
    for (let i = 0; i < arena.platforms.length; i++) {
      const plat = arena.platforms[i]!;
      if (plat.state === 'broken' || plat.kind === 'breakable_wall') continue;
      const halfW = plat.w * 0.5;
      const topY = plat.y - plat.h * 0.5;
      if (
        x >= plat.x - halfW + 10 &&
        x <= plat.x + halfW - 10 &&
        topY >= y - 40 &&
        topY < surfaceY
      ) {
        surfaceY = topY;
      }
    }

    if (!Number.isFinite(surfaceY)) {
      const belt = readArenaBeltPlane(arena);
      if (belt) {
        surfaceY = clamp(y, belt.groundY + belt.minZ, belt.groundY + belt.maxZ);
      } else {
        return false;
      }
    }

    const slot = this.slots[this.cursor]!;
    this.cursor = (this.cursor + 1) % MAX_GROUND_DECALS;
    if (!slot.active) {
      this.activeCount += 1;
    }
    slot.active = true;
    slot.kind = kind;
    slot.x = x;
    slot.y = surfaceY + 1;
    slot.radius = clamp(radius, 14, 72);
    slot.age = 0;
    slot.life = kind === 'scorch' ? 4.4 : 3.6;
    slot.seed = (x * 0.13 + y * 0.07) % 6.28;
    return true;
  }

  step(dtSec: number): void {
    if (dtSec <= 0 || this.activeCount === 0) return;
    for (let i = 0; i < MAX_GROUND_DECALS; i++) {
      const d = this.slots[i]!;
      if (!d.active) continue;
      d.age += dtSec;
      if (d.age >= d.life) {
        d.active = false;
        this.activeCount = Math.max(0, this.activeCount - 1);
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, viewport?: WorldBounds, enabled = true): void {
    if (!enabled || this.activeCount === 0) return;
    ctx.save();
    for (let i = 0; i < MAX_GROUND_DECALS; i++) {
      const d = this.slots[i]!;
      if (!d.active) continue;
      if (isOutsideViewport(viewport, d.x, d.y, d.radius + 20, d.radius * 0.5 + 20)) {
        continue;
      }
      const progress = clamp(d.age / d.life, 0, 1);
      const alpha = progress < 0.65 ? 0.72 : ((1 - progress) / 0.35) * 0.72;
      ctx.globalAlpha = alpha;

      if (
        d.kind === 'scorch' &&
        drawVfxAtlasCell(ctx, 'scorchCrater', d.x, d.y, d.radius * 2.1, d.radius * 0.76)
      ) {
        continue;
      }

      // Procedural crisp crater / impact fissure fallback
      ctx.fillStyle = d.kind === 'scorch' ? 'rgba(17, 24, 39, 0.78)' : 'rgba(15, 23, 42, 0.48)';
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.radius, Math.max(4, d.radius * 0.28), 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = d.kind === 'scorch' ? '#EA580C' : CANVAS_INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let ray = 0; ray < 5; ray++) {
        const a = d.seed + (ray * Math.PI * 2) / 5;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + Math.cos(a) * d.radius * 0.92, d.y + Math.sin(a) * d.radius * 0.26);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  clear(): void {
    for (let i = 0; i < MAX_GROUND_DECALS; i++) {
      this.slots[i]!.active = false;
    }
    this.cursor = 0;
    this.activeCount = 0;
  }
}
