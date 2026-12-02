import { clamp } from '@monkeys-law/shared';
import type { MapId, PackedArena, PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { resolvePlatformMaterial } from '../props/platformCommon.js';
import type { WorldBounds } from './types.js';

const MAX_RUIN_CHUNKS = 72;
const RUIN_GRAVITY = 960;

interface RuinChunk {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  spin: number;
  age: number;
  life: number;
  material: PlatformMaterial;
  faceColor: string;
  shadeColor: string;
  accentColor: string;
  variant: number;
}

function createBlankRuinChunk(): RuinChunk {
  return {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    w: 18,
    h: 12,
    rot: 0,
    spin: 0,
    age: 0,
    life: 1.2,
    material: 'stone',
    faceColor: '#A3825B',
    shadeColor: '#7E6142',
    accentColor: '#567347',
    variant: 0,
  };
}

function resolveChunkColors(
  material: PlatformMaterial,
  theme: MapVisualTheme,
): { face: string; shade: string; accent: string } {
  switch (material) {
    case 'wood':
      return { face: theme.passthroughDeck, shade: theme.passthroughLip, accent: '#D4A44A' };
    case 'steel':
      return { face: '#64748B', shade: '#334155', accent: '#CBD5E1' };
    case 'crystal':
    case 'glass':
      return { face: '#7DD3FC', shade: '#0284C7', accent: '#E0F2FE' };
    case 'earth':
      return {
        face: theme.solidBodyStops[0],
        shade: theme.solidUnderside,
        accent: theme.solidTopRim,
      };
    case 'stone':
    default:
      return {
        face: theme.solidBodyStops[0],
        shade: theme.solidBodyStops[1],
        accent: theme.solidTopHighlight,
      };
  }
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Fixed-capacity zero-alloc ring buffer spawning 4–7 tumbling cel-vector masonry/timber/crystal
 * ruin chunks whenever a platform transitions to `'broken'` during active stage collapse.
 */
export class CollapseRuinPool {
  private readonly chunks: RuinChunk[] = [];
  private readonly prevStates = new Map<string, string>();
  private cursor = 0;
  private activeCount = 0;
  private prevMapId: MapId | null = null;
  private prevRound = -1;

  constructor() {
    for (let i = 0; i < MAX_RUIN_CHUNKS; i++) {
      this.chunks.push(createBlankRuinChunk());
    }
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  clear(): void {
    for (let i = 0; i < this.chunks.length; i++) {
      this.chunks[i]!.active = false;
    }
    this.prevStates.clear();
    this.cursor = 0;
    this.activeCount = 0;
    this.prevMapId = null;
    this.prevRound = -1;
  }

  private spawnPlatformCollapse(plat: PackedPlatform, theme: MapVisualTheme): void {
    const material = resolvePlatformMaterial(plat, theme);
    const colors = resolveChunkColors(material, theme);
    const seed = hashSeed(plat.id);
    const chunkCount = clamp(Math.round(plat.w / 62), 4, 7);
    const stepX = plat.w / chunkCount;

    for (let i = 0; i < chunkCount; i++) {
      const slot = this.chunks[this.cursor]!;
      this.cursor = (this.cursor + 1) % MAX_RUIN_CHUNKS;
      if (!slot.active) this.activeCount += 1;

      const s = ((seed + i * 7919) >>> 0) % 1000;
      const frac = s / 1000;
      const norm = chunkCount > 1 ? i / (chunkCount - 1) - 0.5 : 0;
      const localX = -plat.w * 0.5 + (i + 0.5) * stepX;

      slot.active = true;
      slot.x = plat.x + localX;
      slot.y = plat.y + (frac - 0.5) * Math.min(14, plat.h * 0.45);
      slot.vx = norm * 165 + (frac - 0.5) * 90;
      slot.vy = -(75 + (i % 3) * 42 + frac * 48);
      slot.w = clamp(stepX * (0.58 + (i % 2) * 0.16), 16, 46);
      slot.h = clamp(plat.h * (0.52 + frac * 0.26), 10, 26);
      slot.rot = (frac - 0.5) * 0.55;
      slot.spin = (norm >= 0 ? 1 : -1) * (2.6 + frac * 4.4);
      slot.age = 0;
      slot.life = 1.15 + frac * 0.55;
      slot.material = material;
      slot.faceColor = colors.face;
      slot.shadeColor = colors.shade;
      slot.accentColor = colors.accent;
      slot.variant = (seed + i) % 3;
    }
  }

  observeAndStep(
    arena: PackedArena,
    round: number,
    dtSec: number,
    theme: MapVisualTheme,
    reducedMotion = false,
  ): void {
    if (this.prevMapId !== arena.mapId || this.prevRound !== round) {
      this.clear();
      this.prevMapId = arena.mapId;
      this.prevRound = round;
    }

    const collapseActive = (arena.collapseProgress ?? 0) > 0 || arena.collapseBounds !== undefined;

    for (let i = 0; i < arena.platforms.length; i++) {
      const plat = arena.platforms[i]!;
      const prev = this.prevStates.get(plat.id);
      if (
        collapseActive &&
        !reducedMotion &&
        plat.state === 'broken' &&
        (prev === 'intact' || prev === 'cracked')
      ) {
        this.spawnPlatformCollapse(plat, theme);
      }
      this.prevStates.set(plat.id, plat.state);
    }

    if (dtSec <= 0 || this.activeCount === 0) return;
    let alive = 0;
    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i]!;
      if (!c.active) continue;
      c.age += dtSec;
      if (c.age >= c.life) {
        c.active = false;
        continue;
      }
      c.vy += RUIN_GRAVITY * dtSec;
      c.x += c.vx * dtSec;
      c.y += c.vy * dtSec;
      c.rot += c.spin * dtSec;
      alive += 1;
    }
    this.activeCount = alive;
  }

  draw(ctx: CanvasRenderingContext2D, viewport?: WorldBounds): void {
    if (this.activeCount === 0) return;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i]!;
      if (!c.active) continue;
      if (isOutsideViewport(viewport, c.x, c.y, c.w + 24, c.h + 24)) continue;

      const progress = clamp(c.age / c.life, 0, 1);
      const alpha = progress < 0.72 ? 1 : (1 - progress) / 0.28;
      const hw = c.w * 0.5;
      const hh = c.h * 0.5;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);

      // Jagged fractured masonry / timber / crystal chunk polygon
      ctx.beginPath();
      if (c.material === 'crystal' || c.material === 'glass') {
        ctx.moveTo(-hw * 0.75, -hh);
        ctx.lineTo(hw, -hh * 0.35);
        ctx.lineTo(hw * 0.68, hh);
        ctx.lineTo(-hw, hh * 0.48);
      } else {
        ctx.moveTo(-hw, -hh * 0.85);
        ctx.lineTo(-hw * 0.12, -hh);
        ctx.lineTo(hw * 0.92, -hh * 0.72);
        ctx.lineTo(hw, hh * 0.42);
        ctx.lineTo(hw * 0.22, hh);
        ctx.lineTo(-hw * 0.86, hh * 0.74);
      }
      ctx.closePath();

      ctx.fillStyle = c.faceColor;
      ctx.fill();

      // 2-tone cel underside shadow wedge
      ctx.fillStyle = c.shadeColor;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.82, hh * 0.12);
      ctx.lineTo(hw * 0.94, hh * 0.16);
      ctx.lineTo(hw * 0.22, hh);
      ctx.lineTo(-hw * 0.86, hh * 0.74);
      ctx.closePath();
      ctx.fill();

      // Top rim turf / bevel accent
      ctx.fillStyle = c.accentColor;
      ctx.fillRect(-hw * 0.76, -hh * 0.78, c.w * 0.74, Math.max(2.6, hh * 0.34));

      // Crisp warm-ink cel outline
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      if (c.material === 'crystal' || c.material === 'glass') {
        ctx.moveTo(-hw * 0.75, -hh);
        ctx.lineTo(hw, -hh * 0.35);
        ctx.lineTo(hw * 0.68, hh);
        ctx.lineTo(-hw, hh * 0.48);
      } else {
        ctx.moveTo(-hw, -hh * 0.85);
        ctx.lineTo(-hw * 0.12, -hh);
        ctx.lineTo(hw * 0.92, -hh * 0.72);
        ctx.lineTo(hw, hh * 0.42);
        ctx.lineTo(hw * 0.22, hh);
        ctx.lineTo(-hw * 0.86, hh * 0.74);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.restore();
    }

    ctx.restore();
  }
}
