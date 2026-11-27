import { clamp } from '@monkeys-law/shared';
import type { PackedArena } from '@monkeys-law/shared';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { CEL_INK } from '../mascot/celArtStyle.js';
import { DECAL_VARIANT_COUNT, blitGroundDecal, getDecalSpriteSheet } from './decalSpriteCache.js';
import type { BeltPlaneSpec, WorldBounds } from './types.js';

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
  variant: number;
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

function drawJaggedDecalFallback(ctx: CanvasRenderingContext2D, d: GroundDecal): void {
  const rx = d.radius;
  const ry = Math.max(5, d.radius * 0.34);
  const pts = 9;
  ctx.fillStyle = d.kind === 'scorch' ? 'rgba(18, 14, 12, 0.78)' : 'rgba(24, 20, 18, 0.52)';
  ctx.beginPath();
  for (let i = 0; i < pts; i++) {
    const a = d.seed + (i * Math.PI * 2) / pts;
    const jag = 0.74 + ((i * 37 + d.variant * 13) % 10) * 0.032;
    const px = d.x + Math.cos(a) * rx * jag;
    const py = d.y + Math.sin(a) * ry * jag;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = d.kind === 'scorch' ? '#EA580C' : CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let ray = 0; ray < 5; ray++) {
    const a = d.seed + (ray * Math.PI * 2) / 5;
    const mx = d.x + Math.cos(a + 0.18) * rx * 0.48;
    const my = d.y + Math.sin(a + 0.18) * ry * 0.48;
    const ex = d.x + Math.cos(a) * rx * 0.94;
    const ey = d.y + Math.sin(a) * ry * 0.94;
    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(mx, my);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }
}

/**
 * Fixed 12-slot zero-GC fading ground decal pool (pre-baked jagged cel fissure craters &
 * scorch/soot ember craters blitted in 1 `drawImage` call) clamped cleanly to platforms or
 * 2.5D belt-scroll road surfaces; skipped on `low` tier.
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
        variant: i % DECAL_VARIANT_COUNT,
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
    const variantIdx = this.cursor % DECAL_VARIANT_COUNT;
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
    slot.variant = Math.abs(Math.round(x * 0.05) + variantIdx) % DECAL_VARIANT_COUNT;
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
    const sheet = getDecalSpriteSheet();
    ctx.save();
    for (let i = 0; i < MAX_GROUND_DECALS; i++) {
      const d = this.slots[i]!;
      if (!d.active) continue;
      if (isOutsideViewport(viewport, d.x, d.y, d.radius + 20, d.radius * 0.5 + 20)) {
        continue;
      }
      const progress = clamp(d.age / d.life, 0, 1);
      const alpha = progress < 0.65 ? 0.82 : ((1 - progress) / 0.35) * 0.82;
      ctx.globalAlpha = alpha;

      if (sheet) {
        blitGroundDecal(ctx, sheet, d.kind, d.variant, d.x, d.y, d.radius);
      } else {
        drawJaggedDecalFallback(ctx, d);
      }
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
