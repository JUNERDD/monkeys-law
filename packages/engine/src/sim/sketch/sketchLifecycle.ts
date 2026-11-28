import {
  DT,
  SKETCH_CHALK_HIT_REFUND,
  SKETCH_CHALK_MAX,
  SKETCH_CHALK_REGEN_PER_SEC,
  SKETCH_CHALK_SHATTER_REFUND,
  SKETCH_INTERRUPT_COOLDOWN_TICKS,
  clamp,
  isSketchBrawlMode,
  type SketchKind,
} from '@monkeys-law/shared';
import { circleIntersectsAabb } from '../destruction/terrainDestruction.js';
import type { InstantiatedPlatform } from '../stageLayouts.js';
import type { PlayerState, WorldState } from '../world.js';
import { commitPlayerSketch, eraseSketchPlatformAtIndex } from './sketchCommit.js';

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
  if (victim.sketchShieldTicks <= 0 || ignoreShield) {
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

function stepReflectiveInkWalls(world: WorldState): void {
  for (let pi = 0; pi < world.arena.platforms.length; pi++) {
    const plat = world.arena.platforms[pi];
    if (!plat || plat.state === 'broken' || !plat.sketchReflects) continue;

    for (let ei = 0; ei < world.entities.length; ei++) {
      const ent = world.entities[ei];
      if (
        !ent ||
        !ent.projectileKind ||
        ent.static ||
        ent.phase === 'telegraph' ||
        ent.ownerPlayerId === plat.sketchOwnerId
      ) {
        continue;
      }
      if (!circleIntersectsAabb(ent.x, ent.y, ent.radius, plat.x, plat.y, plat.w, plat.h)) {
        continue;
      }
      const reflectedSign = ent.vx >= 0 ? -1 : 1;
      ent.vx = reflectedSign * Math.max(260, Math.abs(ent.vx) * 1.15);
      ent.vy = Math.min(ent.vy, -80);
      ent.x = plat.x + reflectedSign * (plat.w * 0.5 + ent.radius + 4);
      if (plat.sketchOwnerId) {
        ent.ownerPlayerId = plat.sketchOwnerId;
      }
      ent.reflected = true;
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
 * Advances chalk regeneration, cooldowns, construct TTL expiry, shattered ink construct
 * cleanup, and reflective curved ink walls each 30Hz physics tick.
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

  stepReflectiveInkWalls(world);

  // Iterate backward so removals never skip elements
  for (let i = world.arena.platforms.length - 1; i >= 0; i--) {
    const plat = world.arena.platforms[i];
    if (!plat || plat.sketchId === undefined) continue;

    if (plat.state === 'broken') {
      rewardConstructBreaker(world, plat);
      eraseSketchPlatformAtIndex(world, i, true);
      continue;
    }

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

/** Deterministic bot sketching AI for `sketch_brawl` mode. */
export function stepSketchBots(world: WorldState): void {
  if (
    !isSketchBrawlMode(world.matchMode) ||
    (world.phase !== 'ROUND_ACTIVE' && world.phase !== 'LOBBY_WARMUP')
  ) {
    return;
  }
  // Evaluate bot sketches every 10 ticks (~3Hz) to keep behavior readable and balanced
  if (world.matchTick % 10 !== 0) {
    return;
  }

  for (let i = 0; i < world.players.length; i++) {
    const bot = world.players[i];
    if (
      !bot ||
      !bot.isBot ||
      bot.lifecycle !== 'ALIVE' ||
      bot.sketchCooldownTicks > 0 ||
      bot.hitstunTicks > 0
    ) {
      continue;
    }

    // 1. Emergency recovery platform beneath falling off-stage bot
    const nearAbyss = !bot.grounded && bot.vy > 190 && bot.jumpsLeft === 0 && bot.y > 140;
    if (nearAbyss && bot.chalk >= 22) {
      commitPlayerSketch(world, bot.id, {
        gamepadPreset: {
          kind: 'platform',
          sizeRatio: 0.32,
          angleRad: 0,
          offsetX: bot.vx * 0.12,
          offsetY: bot.radius + 20,
        },
      });
      continue;
    }

    // 2. Defensive reflective barrier when an enemy projectile approaches
    if (bot.chalk >= 30) {
      let incoming = false;
      for (let ei = 0; ei < world.entities.length; ei++) {
        const ent = world.entities[ei];
        if (!ent || !ent.projectileKind || ent.ownerPlayerId === bot.id || ent.static) continue;
        const dx = bot.x - ent.x;
        const dy = Math.abs(bot.y - ent.y);
        if (dy < 64 && Math.abs(dx) < 220 && dx * ent.vx > 0) {
          incoming = true;
          break;
        }
      }
      if (incoming && world.botRng() < 0.55) {
        commitPlayerSketch(world, bot.id, {
          gamepadPreset: {
            kind: 'wall',
            sizeRatio: 0.55,
            angleRad: Math.PI * 0.5,
            offsetX: bot.facing * 52,
            offsetY: 0,
          },
        });
        continue;
      }
    }

    // 3. Armed improvisation when unarmed with plenty of chalk
    if (!bot.heldItem && bot.chalk >= 44 && world.botRng() < 0.24) {
      const roll = world.botRng();
      const kind: SketchKind = roll < 0.42 ? 'melee' : roll < 0.78 ? 'ranged' : 'explosive';
      const attachment =
        kind === 'ranged' && world.botRng() < 0.35
          ? 'scope'
          : kind === 'melee' && world.botRng() < 0.35
            ? 'heavy_head'
            : kind === 'explosive' && world.botRng() < 0.3
              ? 'fuse_mine'
              : 'none';
      commitPlayerSketch(world, bot.id, {
        gamepadPreset: {
          kind,
          sizeRatio: 0.35 + world.botRng() * 0.5,
          angleRad: 0,
          attachment,
          offsetX: bot.facing * 42,
          offsetY: -8,
        },
      });
    }
  }
}
