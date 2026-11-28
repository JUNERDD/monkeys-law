import {
  DT,
  SKETCH_CHALK_HIT_REFUND,
  SKETCH_CHALK_MAX,
  SKETCH_CHALK_REGEN_PER_SEC,
  SKETCH_CHALK_SHATTER_REFUND,
  SKETCH_INTERRUPT_COOLDOWN_TICKS,
  clamp,
  isSketchBrawlMode,
} from '@monkeys-law/shared';
import { isReflectableProjectileEntity, reflectProjectileEntity } from '../combat/combatTypes.js';
import { circleIntersectsAabb } from '../destruction/terrainDestruction.js';
import type { InstantiatedPlatform } from '../stageLayouts.js';
import { findPlayer, recomputeAllModifiers, type PlayerState, type WorldState } from '../world.js';
import { eraseSketchPlatformAtIndex } from './sketchCommit.js';

// ---------------------------------------------------------------------------
// Ink Forge Tick Lifecycle, Reflective Walls, Chalk Economy & Bot Sketch AI
// ---------------------------------------------------------------------------

/** Grants chalk on hostile hit in `sketch_brawl` mode. */
export function grantChalkOnCombatHit(world: WorldState, attacker: PlayerState | null): void {
  if (!attacker || !isSketchBrawlMode(world.matchMode)) return;
  attacker.chalk = clamp(attacker.chalk + SKETCH_CHALK_HIT_REFUND, 0, SKETCH_CHALK_MAX);
}

/**
 * Light-hit Ink Shield grace during active sketch commit window.
 * Returns `true` if a light poke was absorbed cleanly; heavier hits interrupt the shield.
 */
export function tryAbsorbWithSketchShield(
  world: WorldState,
  victim: PlayerState,
  rawDamage: number,
  ignoreShield?: boolean,
): boolean {
  if (!isSketchBrawlMode(world.matchMode) || victim.sketchShieldTicks <= 0 || ignoreShield) {
    return false;
  }
  victim.sketchShieldTicks = 0;
  if (rawDamage <= 12) {
    world.events.push(
      { k: 'sfx', id: 'chalk_erase', x: victim.x, y: victim.y, pitch: 1.25 },
      { k: 'fx', preset: 'chalk_dust', x: victim.x, y: victim.y, color: '#67E8F9', count: 8 },
      {
        k: 'float',
        text: 'INK GUARD!',
        textZh: '灵墨护圈！',
        x: victim.x,
        y: victim.y - victim.radius - 16,
        color: '#67E8F9',
      },
    );
    return true;
  }
  victim.sketchCooldownTicks = Math.max(
    victim.sketchCooldownTicks,
    SKETCH_INTERRUPT_COOLDOWN_TICKS,
  );
  world.events.push({
    k: 'fx',
    preset: 'chalk_dust',
    x: victim.x,
    y: victim.y,
    color: '#FDA4AF',
    count: 6,
  });
  return false;
}

/** Awards chalk to a nearby opponent who shattered a player's ink construct. */
function rewardConstructBreaker(world: WorldState, plat: InstantiatedPlatform): void {
  let bestBreaker: PlayerState | null = null;
  let bestDist = 260;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p || p.lifecycle !== 'ALIVE' || p.id === plat.sketchOwnerId) continue;
    const d = Math.hypot(p.x - plat.x, p.y - plat.y);
    if (d < bestDist) {
      bestDist = d;
      bestBreaker = p;
    }
  }
  if (bestBreaker) {
    bestBreaker.chalk = clamp(bestBreaker.chalk + SKETCH_CHALK_SHATTER_REFUND, 0, SKETCH_CHALK_MAX);
    world.events.push({
      k: 'float',
      text: `+${SKETCH_CHALK_SHATTER_REFUND} CHALK`,
      textZh: `+${SKETCH_CHALK_SHATTER_REFUND} 灵墨`,
      x: bestBreaker.x,
      y: bestBreaker.y - bestBreaker.radius - 14,
      color: '#86EFAC',
    });
  }
}

/**
 * Removes any ink constructs shattered by combat damage and grants breaker chalk.
 */
export function pruneBrokenSketchConstructs(world: WorldState): void {
  if (!isSketchBrawlMode(world.matchMode)) {
    return;
  }
  for (let i = world.arena.platforms.length - 1; i >= 0; i--) {
    const plat = world.arena.platforms[i];
    if (!plat || plat.sketchId === undefined || plat.state !== 'broken') continue;
    rewardConstructBreaker(world, plat);
    eraseSketchPlatformAtIndex(world, i, true);
  }
}

/**
 * Clears all Ink Forge constructs, sketch definitions, shields, and forged weapons
 * when leaving `sketch_brawl` mode (e.g. same-map lobby mode switch).
 */
export function clearSketchModeState(world: WorldState): void {
  let clearedAny = world.sketches.length > 0 || world.pendingDefinedSketches.length > 0;
  world.sketches.length = 0;
  world.pendingDefinedSketches.length = 0;

  for (let i = world.arena.platforms.length - 1; i >= 0; i--) {
    const plat = world.arena.platforms[i];
    if (plat && plat.sketchId !== undefined) {
      eraseSketchPlatformAtIndex(world, i, false);
      clearedAny = true;
    }
  }

  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p) continue;
    if (p.sketchShieldTicks > 0 || p.sketchCooldownTicks > 0) {
      p.sketchShieldTicks = 0;
      p.sketchCooldownTicks = 0;
      clearedAny = true;
    }
    p.lastSketchWarnTick = -100;
    if (p.heldSketchId !== null || p.heldSketchSpec !== null) {
      p.heldItem = null;
      p.heldItemUses = 0;
      p.heldItemMaxUses = 0;
      p.heldSketchId = null;
      p.heldSketchSpec = null;
      clearedAny = true;
    }
    if (p.activeWeaponSketchId !== null || p.activeWeaponSketchMeleeSpec !== null) {
      p.activeWeaponSketchId = null;
      p.activeWeaponSketchMeleeSpec = null;
      if (p.actionState === 'item_use') p.activeWeaponKind = null;
      clearedAny = true;
    }
  }

  if (clearedAny) {
    recomputeAllModifiers(world);
  }
}

/**
 * Reflects incoming reflectable enemy projectiles off curved ink barrier walls.
 * Runs after Step 5 entity stepping and before Step 6 projectile/terrain resolution.
 */
export function stepReflectiveInkWalls(world: WorldState, removedEntityIds: Set<string>): void {
  if (!isSketchBrawlMode(world.matchMode)) {
    return;
  }
  for (let pi = 0; pi < world.arena.platforms.length; pi++) {
    const plat = world.arena.platforms[pi];
    if (!plat || plat.state === 'broken' || !plat.sketchReflects) continue;

    const wallOwner = plat.sketchOwnerId ? (findPlayer(world, plat.sketchOwnerId) ?? null) : null;
    for (let ei = 0; ei < world.entities.length; ei++) {
      const ent = world.entities[ei];
      if (
        !ent ||
        removedEntityIds.has(ent.id) ||
        ent.phase === 'telegraph' ||
        !isReflectableProjectileEntity(ent) ||
        ent.ownerPlayerId === plat.sketchOwnerId
      ) {
        continue;
      }
      if (!circleIntersectsAabb(ent.x, ent.y, ent.radius, plat.x, plat.y, plat.w, plat.h)) {
        continue;
      }
      const reflectedSign =
        Math.abs(ent.vx) > 1e-3 ? (ent.vx > 0 ? -1 : 1) : ent.x >= plat.x ? 1 : -1;
      const reflectedVx = reflectedSign * Math.max(260, Math.abs(ent.vx) * 1.15);
      const reflectedVy = Math.min(ent.vy, -80);
      if (wallOwner) {
        reflectProjectileEntity(ent, wallOwner, 1.15, 1, 1.35);
      } else {
        if (plat.sketchOwnerId) ent.ownerPlayerId = plat.sketchOwnerId;
        ent.reflected = true;
        ent.ttl = Math.max(ent.ttl, 1.35);
      }
      ent.vx = reflectedVx;
      ent.vy = reflectedVy;
      ent.x = plat.x + reflectedSign * (plat.w * 0.5 + ent.radius + 4);
      ent.hitTargetIds?.clear();
      plat.sketchReflects = false;
      plat.activeFlashTimer = 0.25;
      world.events.push(
        { k: 'sfx', id: 'parry_clang', x: ent.x, y: ent.y, pitch: 1.3 },
        { k: 'fx', preset: 'ring', x: ent.x, y: ent.y, color: '#67E8F9', count: 2 },
        {
          k: 'float',
          text: 'INK REFLECT!',
          textZh: '灵墨反弹！',
          x: plat.x,
          y: plat.y - plat.h * 0.5 - 12,
          color: '#67E8F9',
        },
      );
      break;
    }
  }
}

/**
 * Advances chalk regeneration, cooldowns, construct TTL expiry, and shattered ink construct
 * cleanup each 30Hz physics tick.
 */
export function stepSketchSimulation(world: WorldState): void {
  if (!isSketchBrawlMode(world.matchMode)) {
    return;
  }

  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p) continue;
    if (p.sketchCooldownTicks > 0) p.sketchCooldownTicks -= 1;
    if (p.sketchShieldTicks > 0) p.sketchShieldTicks -= 1;
    if (p.lifecycle === 'ALIVE') {
      p.chalk = clamp(p.chalk + SKETCH_CHALK_REGEN_PER_SEC * DT, 0, SKETCH_CHALK_MAX);
    }
  }

  pruneBrokenSketchConstructs(world);

  // Iterate backward so removals never skip elements
  for (let i = world.arena.platforms.length - 1; i >= 0; i--) {
    const plat = world.arena.platforms[i];
    if (!plat || plat.sketchId === undefined) continue;

    if (plat.sketchSpringUsesLeft !== undefined && plat.sketchSpringUsesLeft <= 0) {
      eraseSketchPlatformAtIndex(world, i, true);
      continue;
    }

    if (plat.sketchTtlTicks !== undefined) {
      plat.sketchTtlTicks -= 1;
      if (plat.sketchTtlTicks <= 0) {
        eraseSketchPlatformAtIndex(world, i, true);
      }
    }
  }
}
