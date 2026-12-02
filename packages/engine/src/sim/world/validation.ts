import type { BlastZone } from '@monkeys-law/shared';
import type { ArenaState, WorldState } from './worldTypes.js';

function isValidBounds(b: BlastZone): boolean {
  return (
    Number.isFinite(b.left) &&
    Number.isFinite(b.right) &&
    Number.isFinite(b.top) &&
    Number.isFinite(b.bottom) &&
    b.left < b.right &&
    b.top < b.bottom
  );
}

function assertArenaFinite(arena: ArenaState): void {
  if (
    !Number.isFinite(arena.radius) ||
    !Number.isFinite(arena.baseRadius) ||
    !Number.isFinite(arena.minRadius) ||
    !Number.isFinite(arena.frictionMult) ||
    !Number.isFinite(arena.shrinkRateMult) ||
    !Number.isFinite(arena.baseGravityY) ||
    !Number.isFinite(arena.gravityX) ||
    !Number.isFinite(arena.gravityY) ||
    !isValidBounds(arena.blastZone) ||
    !isValidBounds(arena.playableBounds) ||
    !isValidBounds(arena.worldBounds) ||
    (arena.beltPlane !== undefined &&
      (!Number.isFinite(arena.beltPlane.minZ) ||
        !Number.isFinite(arena.beltPlane.maxZ) ||
        arena.beltPlane.minZ >= arena.beltPlane.maxZ ||
        !Number.isFinite(arena.beltPlane.groundY))) ||
    (arena.lavaY !== null && !Number.isFinite(arena.lavaY)) ||
    !Number.isFinite(arena.collapseElapsedSec) ||
    arena.collapseElapsedSec < 0 ||
    !Number.isFinite(arena.collapseProgress) ||
    arena.collapseProgress < 0 ||
    arena.collapseProgress > 1 ||
    (arena.collapseBounds !== null && !isValidBounds(arena.collapseBounds))
  ) {
    throw new Error('Non-finite value detected in ArenaState');
  }

  for (const plat of arena.platforms) {
    if (
      !Number.isFinite(plat.x) ||
      !Number.isFinite(plat.y) ||
      !Number.isFinite(plat.w) ||
      plat.w <= 0 ||
      !Number.isFinite(plat.h) ||
      plat.h <= 0 ||
      !Number.isFinite(plat.vx) ||
      !Number.isFinite(plat.vy) ||
      (plat.conveyorSpeed !== undefined && !Number.isFinite(plat.conveyorSpeed)) ||
      (plat.tilt !== undefined && !Number.isFinite(plat.tilt)) ||
      (plat.hp !== undefined && (!Number.isFinite(plat.hp) || plat.hp < 0)) ||
      (plat.maxHp !== undefined && (!Number.isFinite(plat.maxHp) || plat.maxHp <= 0))
    ) {
      throw new Error(`Non-finite value detected in PlatformState(${plat.id})`);
    }
  }

  for (const prop of arena.props) {
    if (
      !Number.isFinite(prop.x) ||
      !Number.isFinite(prop.y) ||
      !Number.isFinite(prop.vx) ||
      !Number.isFinite(prop.vy) ||
      !Number.isFinite(prop.w) ||
      prop.w <= 0 ||
      !Number.isFinite(prop.h) ||
      prop.h <= 0 ||
      !Number.isFinite(prop.hp) ||
      prop.hp < 0 ||
      !Number.isFinite(prop.maxHp) ||
      prop.maxHp <= 0 ||
      !Number.isFinite(prop.fuseTicks) ||
      prop.fuseTicks < 0 ||
      (prop.z !== undefined && !Number.isFinite(prop.z))
    ) {
      throw new Error(`Non-finite value detected in PropState(${prop.id})`);
    }
  }
}

/**
 * Post-Mod phase engine invariant check: verifies every coordinate, velocity,
 * radius, platform, blastZone, damagePct, and arena scalar is finite (`0` NaN/Infinity).
 */
export function assertWorldFinite(world: WorldState): void {
  assertArenaFinite(world.arena);

  for (const p of world.players) {
    if (
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      !Number.isFinite(p.vx) ||
      !Number.isFinite(p.vy) ||
      !Number.isFinite(p.aimX) ||
      !Number.isFinite(p.aimY) ||
      !Number.isFinite(p.radius) ||
      !Number.isFinite(p.damagePct) ||
      !Number.isFinite(p.shieldHp) ||
      !Number.isFinite(p.armorHp) ||
      p.armorHp < 0 ||
      !Number.isFinite(p.maxArmorHp) ||
      p.maxArmorHp <= 0 ||
      !Number.isFinite(p.chargeRatio) ||
      !Number.isFinite(p.downSpecialCooldown) ||
      !Number.isFinite(p.ultimateCharge) ||
      !Number.isFinite(p.comboDamage) ||
      !Number.isFinite(p.mods.scale) ||
      !Number.isFinite(p.mods.speedMult) ||
      !Number.isFinite(p.mods.knockbackTakenMult) ||
      !Number.isFinite(p.mods.jumpMult) ||
      !Number.isFinite(p.mods.gravityMult) ||
      !Number.isFinite(p.mods.damageDealtMult) ||
      !Number.isFinite(p.hp) ||
      p.hp < 0 ||
      !Number.isFinite(p.maxHp) ||
      p.maxHp < 0 ||
      !Number.isFinite(p.scale) ||
      p.scale <= 0 ||
      !Number.isFinite(p.downedReviveProgress) ||
      !Number.isFinite(p.z) ||
      !Number.isFinite(p.vz) ||
      !Number.isFinite(p.mana) ||
      p.mana < 0 ||
      !Number.isFinite(p.maxMana) ||
      p.maxMana < 0 ||
      !Number.isFinite(p.titanTicks) ||
      p.titanTicks < 0
    ) {
      throw new Error(`Non-finite value detected in PlayerState(${p.id})`);
    }
  }

  for (const e of world.entities) {
    if (
      !Number.isFinite(e.x) ||
      !Number.isFinite(e.y) ||
      !Number.isFinite(e.vx) ||
      !Number.isFinite(e.vy) ||
      !Number.isFinite(e.radius) ||
      !Number.isFinite(e.bounciness) ||
      !Number.isFinite(e.ttl) ||
      (e.hp !== undefined && !Number.isFinite(e.hp)) ||
      (e.maxHp !== undefined && !Number.isFinite(e.maxHp)) ||
      (e.w !== undefined && !Number.isFinite(e.w)) ||
      (e.h !== undefined && !Number.isFinite(e.h)) ||
      (e.rotation !== undefined && !Number.isFinite(e.rotation)) ||
      (e.telegraphProgress !== undefined && !Number.isFinite(e.telegraphProgress)) ||
      (e.dirX !== undefined && !Number.isFinite(e.dirX)) ||
      (e.dirY !== undefined && !Number.isFinite(e.dirY)) ||
      (e.z !== undefined && !Number.isFinite(e.z))
    ) {
      throw new Error(`Non-finite value detected in EntityState(${e.id})`);
    }
  }

  for (const z of world.zones) {
    if (
      !Number.isFinite(z.x) ||
      !Number.isFinite(z.y) ||
      !Number.isFinite(z.radius) ||
      !Number.isFinite(z.strength) ||
      !Number.isFinite(z.ttl) ||
      (z.w !== undefined && !Number.isFinite(z.w)) ||
      (z.h !== undefined && !Number.isFinite(z.h)) ||
      (z.rotation !== undefined && !Number.isFinite(z.rotation)) ||
      (z.telegraphProgress !== undefined && !Number.isFinite(z.telegraphProgress)) ||
      (z.dirX !== undefined && !Number.isFinite(z.dirX)) ||
      (z.dirY !== undefined && !Number.isFinite(z.dirY))
    ) {
      throw new Error(`Non-finite value detected in ZoneState(${z.id})`);
    }
  }

  for (const ev of world.activeArenaEvents) {
    if (
      !Number.isFinite(ev.elapsedSec) ||
      !Number.isFinite(ev.telegraphSec) ||
      !Number.isFinite(ev.activeSec) ||
      (ev.focusX !== undefined && !Number.isFinite(ev.focusX)) ||
      (ev.focusY !== undefined && !Number.isFinite(ev.focusY)) ||
      (ev.dirX !== undefined && !Number.isFinite(ev.dirX))
    ) {
      throw new Error(`Non-finite value detected in ActiveArenaEventState(${ev.id})`);
    }
  }
}
