import { getDifficultyPreset, isSketchBrawlMode, type SketchKind } from '@monkeys-law/shared';
import type { WorldState } from '../world.js';
import { commitPlayerSketch } from './sketchCommit.js';

/** Deterministic bot sketching AI for `sketch_brawl` mode. */
export function stepSketchBots(world: WorldState): void {
  if (
    !isSketchBrawlMode(world.matchMode) ||
    (world.phase !== 'ROUND_ACTIVE' && world.phase !== 'LOBBY_WARMUP')
  ) {
    return;
  }
  // Sketch choices are slower than movement decisions, with a ten-tick interval on Normal.
  const decisionTicks = getDifficultyPreset(world.difficulty).bot.decisionIntervalTicks;
  const sketchInterval = Math.round(
    (10 * decisionTicks) / getDifficultyPreset().bot.decisionIntervalTicks,
  );
  if (world.matchTick % sketchInterval !== 0) {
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

    // 3. Armed improvisation when unarmed with plenty of chalk (strictly bounded to affordable presets)
    if (!bot.heldItem && bot.chalk >= 44 && world.botRng() < 0.24) {
      const roll = world.botRng();
      const kind: SketchKind = roll < 0.42 ? 'melee' : roll < 0.78 ? 'ranged' : 'explosive';
      const maxSizeRatio = bot.chalk >= 48 ? 0.85 : 0.75;
      const attachment =
        bot.chalk < 53
          ? 'none'
          : kind === 'ranged' && world.botRng() < 0.35
            ? 'scope'
            : kind === 'melee' && world.botRng() < 0.35
              ? 'heavy_head'
              : kind === 'explosive' && world.botRng() < 0.3
                ? 'fuse_mine'
                : 'none';
      commitPlayerSketch(world, bot.id, {
        gamepadPreset: {
          kind,
          sizeRatio: 0.35 + world.botRng() * (maxSizeRatio - 0.35),
          angleRad: 0,
          attachment,
          offsetX: bot.facing * 42,
          offsetY: -8,
        },
      });
    }
  }
}
