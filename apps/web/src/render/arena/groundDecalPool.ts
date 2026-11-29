import { clamp, getPlatformSurfaceYAtX } from '@monkeys-law/shared';
import type { PackedArena } from '@monkeys-law/shared';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { CEL_INK } from '../mascot/celArtStyle.js';
import { isBeltCollisionFloor } from '../props/platformCommon.js';
import { readArenaBeltPlane } from './beltScrollBackdrop.js';
import type { WorldBounds } from './types.js';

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
  /** Rim points, followed by three world-plane points for each fracture. */
  points: Float32Array;
}

const RIM_POINTS = 9;
const FRACTURES = 4;

function shapeGroundMark(d: GroundDecal, seed: number): void {
  const rx = d.radius;
  const ry = Math.max(5, rx * 0.34);
  for (let i = 0; i < RIM_POINTS; i++) {
    const angle = seed + (i + Math.sin(i * 2.3 + seed) * 0.21) * ((2 * Math.PI) / RIM_POINTS);
    const jag = 0.68 + 0.21 * Math.sin(i * 3.7 + seed);
    d.points[i * 2] = Math.cos(angle) * rx * jag;
    d.points[i * 2 + 1] = Math.sin(angle) * ry * jag;
  }
  for (let i = 0; i < FRACTURES; i++) {
    const at = RIM_POINTS * 2 + i * 6;
    const skew = Math.sin(seed + i * 2.37);
    const angle = seed + i * 2.39 + skew * 0.38;
    const x = Math.cos(angle) * rx;
    const y = Math.sin(angle) * ry;
    const offset = Math.cos(seed * 1.32 + i) * ry * 0.16;
    const advance = 0.65 + (skew + 1) * 0.22;
    d.points[at] = x * 0.15 + offset;
    d.points[at + 1] = y * 0.2 - offset * 0.5;
    d.points[at + 2] = x * 0.52 - skew * rx * 0.114;
    d.points[at + 3] = y * 0.36 + offset;
    d.points[at + 4] = x * advance;
    d.points[at + 5] = y * advance;
  }
}

function drawGroundMark(ctx: CanvasRenderingContext2D, d: GroundDecal, progress: number): void {
  const rim = d.points;
  const spread = 0.65 + 0.35 * Math.min(1, d.age * 8);
  ctx.fillStyle = d.kind === 'scorch' ? 'rgba(46,32,25,0.68)' : 'rgba(47,42,38,0.42)';
  ctx.beginPath();
  const last = (RIM_POINTS - 1) * 2;
  ctx.moveTo(
    d.x + (rim[last]! + rim[0]!) * 0.5 * spread,
    d.y + (rim[last + 1]! + rim[1]!) * 0.5 * spread,
  );
  for (let i = 0; i < RIM_POINTS * 2; i += 2) {
    const next = (i + 2) % (RIM_POINTS * 2);
    ctx.quadraticCurveTo(
      d.x + rim[i]! * spread,
      d.y + rim[i + 1]! * spread,
      d.x + (rim[i]! + rim[next]!) * 0.5 * spread,
      d.y + (rim[i + 1]! + rim[next + 1]!) * 0.5 * spread,
    );
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = d.kind === 'scorch' && progress < 0.32 ? '#E28D4D' : CEL_INK;
  ctx.lineWidth = d.kind === 'scorch' ? 1.8 : 1.3;
  ctx.beginPath();
  for (let i = RIM_POINTS * 2; i < rim.length; i += 6) {
    ctx.moveTo(d.x + rim[i]! * spread, d.y + rim[i + 1]! * spread);
    ctx.lineTo(d.x + rim[i + 2]! * spread, d.y + rim[i + 3]! * spread);
    ctx.lineTo(d.x + rim[i + 4]! * spread, d.y + rim[i + 5]! * spread);
  }
  ctx.stroke();
}

/** Ground impacts retain their geometry in the twelve pool slots for their short lifetime. */
export class GroundDecalPool {
  private readonly slots: GroundDecal[] = [];
  private cursor = 0;
  private activeCount = 0;
  private enabled = true;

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
        points: new Float32Array(RIM_POINTS * 2 + FRACTURES * 6),
      });
    }
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled && !enabled) this.clear();
    this.enabled = enabled;
  }

  spawnOnSurface(
    arena: PackedArena,
    x: number,
    y: number,
    radius = 28,
    kind: GroundDecalKind = 'scorch',
  ): boolean {
    if (!this.enabled) return false;
    const belt = readArenaBeltPlane(arena);
    let surfaceY = belt ? clamp(y, belt.groundY + belt.minZ, belt.groundY + belt.maxZ) : Infinity;
    for (let i = 0; i < arena.platforms.length; i++) {
      const plat = arena.platforms[i]!;
      if (plat.state === 'broken' || plat.kind === 'breakable_wall') continue;
      if (belt && isBeltCollisionFloor(plat, belt.groundY)) continue;
      const halfW = plat.w * 0.5;
      const topY = getPlatformSurfaceYAtX(plat, x);
      if (
        x >= plat.x - halfW + 10 &&
        x <= plat.x + halfW - 10 &&
        topY >= y - 40 &&
        topY < surfaceY
      ) {
        surfaceY = topY;
      }
    }

    if (!Number.isFinite(surfaceY)) return false;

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
    shapeGroundMark(slot, (x * 0.13 + y * 0.07) % (Math.PI * 2));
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
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let i = 0; i < MAX_GROUND_DECALS; i++) {
      const d = this.slots[i]!;
      if (!d.active) continue;
      if (isOutsideViewport(viewport, d.x, d.y, d.radius + 20, d.radius * 0.5 + 20)) {
        continue;
      }
      const progress = clamp(d.age / d.life, 0, 1);
      const alpha = progress < 0.65 ? 0.82 : ((1 - progress) / 0.35) * 0.82;
      ctx.globalAlpha = alpha;

      drawGroundMark(ctx, d, progress);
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
