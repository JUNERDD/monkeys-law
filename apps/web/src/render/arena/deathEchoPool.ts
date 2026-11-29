import { clamp, getPlatformSurfaceYAtX } from '@monkeys-law/shared';
import type { EnemyArchetypeId, FighterId, PackedArena } from '@monkeys-law/shared';
import { CEL_DUST_TAN } from '../mascot/celArtStyle.js';
import { isBeltCollisionFloor } from '../props/platformCommon.js';
import { readArenaBeltPlane } from './beltScrollBackdrop.js';
import { drawDeathEchoSlots } from './deathEchoDraw.js';
import type { GroundDecalPool } from './groundDecalPool.js';
import type { ParticleSystem } from './particleSystem.js';
import type { WorldBounds } from './types.js';

export const MAX_DEATH_ECHOES = 20;

const CORPSE_FLAT_REST_SEC = 0.9;
const MAX_AIRBORNE_FALL_SEC = 0.72;

export type DeathEchoMode = 'minion_ragdoll' | 'boss_cataclysm' | 'star_twinkle' | 'ring_out';

export interface DeathEchoSlot {
  exitU?: number;
  exitV?: number;
  followsFallingActor?: boolean;
  active: boolean;
  mode: DeathEchoMode;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  fighterId: FighterId;
  enemyKind: EnemyArchetypeId | null;
  color: string;
  facing: 1 | -1;
  age: number;
  freezeSec: number;
  duration: number;
  rotation: number;
  spin: number;
  bounces: number;
  resting: boolean;
  restTimer: number;
  restDuration: number;
  chainTimer: number;
  detonated: boolean;
  groundY: number | null;
}

export interface SpawnDeathEchoInput {
  readonly mode: DeathEchoMode;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
  readonly fighterId: FighterId;
  readonly enemyKind?: EnemyArchetypeId | null;
  readonly color: string;
  readonly facing: 1 | -1;
  readonly groundY?: number | null;
}

function findBounceSurfaceY(
  arena: PackedArena,
  x: number,
  prevBottom: number,
  nextBottom: number,
  laneGroundY: number | null,
): number | null {
  const belt = readArenaBeltPlane(arena);
  let best = Infinity;
  for (let i = 0; i < arena.platforms.length; i++) {
    const plat = arena.platforms[i]!;
    if (plat.state === 'broken' || plat.kind === 'breakable_wall') continue;
    if (belt && isBeltCollisionFloor(plat, belt.groundY)) continue;
    const halfW = plat.w * 0.5;
    const topY = getPlatformSurfaceYAtX(plat, x);
    if (
      x >= plat.x - halfW &&
      x <= plat.x + halfW &&
      prevBottom <= topY + 14 &&
      nextBottom >= topY &&
      topY < best
    ) {
      best = topY;
    }
  }
  if (Number.isFinite(best)) return best;
  if (belt) {
    const floorY = laneGroundY ?? belt.groundY + belt.maxZ;
    if (nextBottom >= floorY) return floorY;
  }
  return null;
}

/**
 * Fixed pre-allocated mutable pool (`MAX_DEATH_ECHOES = 20`, zero GC) that drives
 * Hand-inked X-eyed tumbling ragdoll corpses -> 1 ground bounce with matte tan dust puff ->
 * flat dirt rest (`~0.9s`) -> matte dust puff + winged white cartoon angel-soul ascension,
 * plus 1.2s boss cataclysm chains and Star-KO twinkle flares.
 */
export class DeathEchoPool {
  readonly slots: DeathEchoSlot[] = [];
  private cursor = 0;
  private activeCount = 0;
  private pendingGroundY: number | null = null;

  constructor() {
    for (let i = 0; i < MAX_DEATH_ECHOES; i++) {
      this.slots.push({
        active: false,
        mode: 'minion_ragdoll',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 22,
        fighterId: 'bramble',
        enemyKind: null,
        color: '#FF595E',
        facing: 1,
        age: 0,
        freezeSec: 0.045,
        duration: MAX_AIRBORNE_FALL_SEC,
        rotation: 0,
        spin: 12,
        bounces: 0,
        resting: false,
        restTimer: 0,
        restDuration: CORPSE_FLAT_REST_SEC,
        chainTimer: 0,
        detonated: false,
        groundY: null,
      });
    }
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  setNextGroundY(groundY: number | null): void {
    this.pendingGroundY = groundY;
  }

  spawn(input: SpawnDeathEchoInput): DeathEchoSlot {
    let slot: DeathEchoSlot | undefined;
    for (let i = 0; i < MAX_DEATH_ECHOES; i++) {
      if (!this.slots[i]!.active) {
        slot = this.slots[i]!;
        this.activeCount += 1;
        break;
      }
    }
    if (!slot) {
      slot = this.slots[this.cursor]!;
      this.cursor = (this.cursor + 1) % MAX_DEATH_ECHOES;
    }

    const isBoss = input.mode === 'boss_cataclysm';
    const isStar = input.mode === 'star_twinkle';
    const isRingOut = input.mode === 'ring_out';
    const launchDir = Math.abs(input.vx) > 25 ? Math.sign(input.vx) : -input.facing;

    slot.active = true;
    slot.mode = input.mode;
    slot.exitU = slot.exitV = undefined;
    slot.followsFallingActor = false;
    slot.x = input.x;
    slot.y = input.y;
    slot.vx = isBoss
      ? 0
      : isStar || isRingOut
        ? clamp(input.vx * 0.18, -155, 155)
        : clamp(input.vx, -500, 500) || launchDir * 220;
    slot.vy = isBoss
      ? 0
      : isRingOut
        ? clamp(input.vy * 0.18, -175, 175)
        : isStar
          ? clamp(input.vy * 0.18, -200, -60)
          : Math.min(-195, clamp(input.vy, -460, -175));
    slot.radius = Math.max(14, input.radius);
    slot.fighterId = input.fighterId;
    slot.enemyKind = input.enemyKind ?? null;
    slot.color = input.color || '#FF595E';
    slot.facing = input.facing;
    slot.age = 0;
    slot.freezeSec = isBoss ? 0.11 : isStar ? 0 : 0.045;
    slot.duration = isBoss ? 1.2 : isStar ? 0.6 : isRingOut ? 0.42 : MAX_AIRBORNE_FALL_SEC;
    slot.rotation = 0;
    slot.spin = isBoss ? 0 : (launchDir >= 0 ? 1 : -1) * 13.5;
    slot.bounces = 0;
    slot.resting = false;
    slot.restTimer = 0;
    slot.restDuration = CORPSE_FLAT_REST_SEC;
    slot.chainTimer = 0;
    slot.detonated = false;
    slot.groundY = input.groundY ?? this.pendingGroundY;
    this.pendingGroundY = null;
    return slot;
  }

  private finishMinionCorpse(
    s: DeathEchoSlot,
    arena: PackedArena,
    particles: ParticleSystem,
    decals: GroundDecalPool,
  ): void {
    s.detonated = true;
    particles.spawn('smoke', s.x, s.y, 4, CEL_DUST_TAN);
    particles.spawnKo('enemy_death_burst', s.x, s.y, 3, CEL_DUST_TAN, undefined, 4);
    particles.spawnKo('soul_ascend', s.x, s.y - s.radius * 0.35, 1, '#FFFFFF', undefined, 1);
    decals.spawnOnSurface(arena, s.x, s.y + s.radius * 0.5, s.radius * 0.95, 'crack');
    s.active = false;
    this.activeCount = Math.max(0, this.activeCount - 1);
  }

  step(
    dtSec: number,
    arena: PackedArena,
    particles: ParticleSystem,
    decals: GroundDecalPool,
    onBossChainPop?: (x: number, y: number, isFinale: boolean) => void,
  ): void {
    if (dtSec <= 0 || this.activeCount === 0) return;

    for (let i = 0; i < MAX_DEATH_ECHOES; i++) {
      const s = this.slots[i]!;
      if (!s.active) continue;
      s.age += dtSec;

      if (s.mode === 'boss_cataclysm') {
        if (s.age >= s.freezeSec && s.age < s.duration) {
          s.chainTimer += dtSec;
          if (s.chainTimer >= 0.13) {
            s.chainTimer -= 0.13;
            const ox = s.x + (Math.random() - 0.5) * s.radius * 1.9;
            const oy = s.y + (Math.random() - 0.5) * s.radius * 1.7;
            particles.spawnKo('boss_explosion_chain', ox, oy, 2, s.color, undefined, 4);
            particles.spawnKo('armor_shatter', ox, oy, 2, s.color, undefined, 4);
            particles.spawnKo('star_burst', ox, oy, 2, '#FFFFFF', undefined, 4);
            onBossChainPop?.(ox, oy, false);
          }
        }
        if (s.age >= s.duration && !s.detonated) {
          s.detonated = true;
          particles.spawnKo('boss_explosion_chain', s.x, s.y, 6, s.color, undefined, 8);
          particles.spawnKo('shockwave', s.x, s.y, 4, '#FFFFFF', undefined, 2);
          particles.spawnKo('armor_shatter', s.x, s.y, 6, s.color, undefined, 8);
          particles.spawnKo('loot_fountain', s.x, s.y - 10, 8, '#FFE14D', undefined, 10);
          particles.spawn('confetti', s.x, s.y - 14, 10, '#FFE14D');
          particles.spawnKo('soul_ascend', s.x, s.y - s.radius * 0.4, 1, '#FFFFFF', undefined, 1);
          decals.spawnOnSurface(arena, s.x, s.y + s.radius, Math.min(68, s.radius * 1.2), 'scorch');
          onBossChainPop?.(s.x, s.y, true);
          s.active = false;
          this.activeCount = Math.max(0, this.activeCount - 1);
        }
        continue;
      }

      if (s.mode === 'star_twinkle' || s.mode === 'ring_out') {
        s.x += s.vx * dtSec;
        s.y += s.vy * dtSec;
        if (s.age >= s.duration) {
          s.active = false;
          this.activeCount = Math.max(0, this.activeCount - 1);
        }
        continue;
      }

      // Resting flat X-eyed on the dirt (~0.9s) before soul ascension
      if (s.resting) {
        s.restTimer += dtSec;
        if (s.restTimer >= s.restDuration && !s.detonated) {
          this.finishMinionCorpse(s, arena, particles, decals);
        }
        continue;
      }

      if (s.age > s.freezeSec) {
        const prevBottom = s.y + s.radius * 0.82;
        s.vy += 1560 * dtSec;
        s.x += s.vx * dtSec;
        s.y += s.vy * dtSec;
        s.rotation += s.spin * dtSec;

        if (s.vy > 30) {
          const surfaceY = findBounceSurfaceY(
            arena,
            s.x,
            prevBottom,
            s.y + s.radius * 0.82,
            s.groundY,
          );
          if (surfaceY !== null) {
            if (s.bounces < 1) {
              // Bounce once off the ground with a matte tan cartoon dust puff
              s.y = surfaceY - s.radius * 0.82;
              s.vy = -Math.max(155, Math.abs(s.vy) * 0.36);
              s.vx *= 0.56;
              s.spin *= 0.48;
              s.bounces = 1;
              particles.spawn('smoke', s.x, surfaceY, 4, CEL_DUST_TAN);
              decals.spawnOnSurface(arena, s.x, surfaceY, s.radius * 0.85, 'crack');
            } else {
              // Settle flat X-eyed on the ground for ~0.9s before soul ascension
              s.y = surfaceY - s.radius * 0.42;
              s.vx = 0;
              s.vy = 0;
              s.spin = 0;
              s.rotation = s.facing > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
              s.resting = true;
              s.restTimer = 0;
              particles.spawn('smoke', s.x, surfaceY, 2, CEL_DUST_TAN);
              continue;
            }
          }
        }
      }

      // Abyss safety fallback if corpse tumbled off a ledge with no floor underneath
      if (!s.resting && s.age >= s.duration && !s.detonated) {
        this.finishMinionCorpse(s, arena, particles, decals);
      }
    }
  }

  draw(
    ctx: CanvasRenderingContext2D,
    nowMs: number,
    viewport?: WorldBounds,
    visible?: WorldBounds,
  ): void {
    if (this.activeCount === 0) return;
    drawDeathEchoSlots(ctx, this.slots, nowMs, viewport, visible);
  }

  clear(): void {
    for (let i = 0; i < MAX_DEATH_ECHOES; i++) {
      this.slots[i]!.active = false;
      this.slots[i]!.resting = false;
      this.slots[i]!.restTimer = 0;
      this.slots[i]!.groundY = null;
    }
    this.cursor = 0;
    this.activeCount = 0;
    this.pendingGroundY = null;
  }
}
