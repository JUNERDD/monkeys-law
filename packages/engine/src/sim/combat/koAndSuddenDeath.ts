import {
  DT,
  FALL_DURATION_TICKS,
  KO_ATTRIBUTION_TICKS,
  SUDDEN_DEATH_DAMAGE_PCT,
  SUDDEN_DEATH_DURATION_SEC,
  ULTIMATE_CHARGE_MAX,
  clamp,
  isPveMatchMode,
  type KoType,
  type PlayerActionState,
} from '@monkeys-law/shared';
import { clampToSafePlatform, findSafeSpawnPoint } from '../maps.js';
import { finalizePveEnemyDefeat, handlePveBossRingOutBreak } from '../pve.js';
import {
  findPlayer,
  getOrCreatePlayerTelemetry,
  getWorldClampBounds,
  isRoundContender,
  isTelemetryTrackedActor,
  recomputePlayerModifiers,
  resetPlayerTransientCombatState,
  type WorldState,
} from '../world.js';
import { emitCharacterVocalSfx } from './characterAudio.js';
import {
  createEmptyTickPhysicsEvents,
  pushCoalescedShake,
  type TickPhysicsEvents,
} from './combatTypes.js';
import { finalizeStockLoss, respawnPlayerOnStage } from './stockLoss.js';

const OFFENSIVE_ACTION_STATES: ReadonlySet<PlayerActionState> = new Set<PlayerActionState>([
  'jab_1',
  'jab_2',
  'jab_3',
  'forward_tilt',
  'up_tilt',
  'neutral_air',
  'forward_air',
  'up_air',
  'down_air',
  'smash_charge',
  'side_smash',
  'up_smash',
  'special',
  'up_special',
  'down_special',
  'ultimate',
  'item_use',
]);

/**
 * Checks 4 arena blast zones (`left`, `right`, `top` Star-KO, `bottom`/`lava`),
 * manages Star-KO spin animations, decrements stocks, handles respawns with spawn i-frames,
 * and emits `onPlayerOut` & announcer voice sensory events.
 */
export function stepBlastZonesAndStocks(world: WorldState, events: TickPhysicsEvents): void {
  const bz = world.arena.blastZone;
  const bounds = getWorldClampBounds(world);
  const edgeLowY = Math.max(340, world.arena.playableBounds.bottom - 200);
  const isLobby = world.phase === 'LOBBY_WARMUP';

  const playersSnap = world.players.slice();
  for (let i = 0; i < playersSnap.length; i++) {
    const p = playersSnap[i];
    if (!p || p.lifecycle === 'SPECTATOR_QUEUED') {
      continue;
    }

    if (p.lifecycle === 'ALIVE') {
      // Telemetry: style & edge survival counters (strictly bounded to tracked room members)
      if (world.phase === 'ROUND_ACTIVE' && isTelemetryTrackedActor(p)) {
        const telemetry = getOrCreatePlayerTelemetry(world.telemetry, p.id);
        telemetry.aliveTicks += 1;
        if (!p.grounded) {
          telemetry.aerialTicks += 1;
        }
        if (p.dashTimer > 0 || OFFENSIVE_ACTION_STATES.has(p.actionState)) {
          telemetry.offensiveActionTicks += 1;
        }
        const nearEdge =
          p.x <= bz.left * 0.55 ||
          p.x >= bz.right * 0.55 ||
          p.y >= edgeLowY ||
          p.actionState === 'ledge_hang';
        if (nearEdge) {
          telemetry.edgeTicks += 1;
        }
      }

      if (world.arena.bumpBorder) {
        continue;
      }

      const outTop = p.y < bz.top;
      const outSide = p.x < bz.left || p.x > bz.right;
      const outBottom = p.y > bz.bottom;

      if (outTop || outSide || outBottom) {
        const koType: KoType = outTop
          ? 'star'
          : outSide
            ? 'side'
            : world.arena.lavaY !== null
              ? 'lava'
              : 'bottom';

        // PvE Non-Hero Ring-Out Path (Site 11):
        // - Bosses & Minibosses suffer -20% maxHp Ring-Out Break & slam back to boss dais!
        // - Minions & Elites KO cleanly with zero hero stock/PvP-contender interference.
        // - Neutral Mercy Courier warps safely back unless heroes damaged it.
        if (world.pve !== null && p.team === 'enemies') {
          if (p.role === 'boss' || p.role === 'miniboss') {
            handlePveBossRingOutBreak(world, p, koType);
          } else {
            const killer =
              p.lastHitBy !== null &&
              p.lastHitTick >= 0 &&
              world.matchTick - p.lastHitTick <= KO_ATTRIBUTION_TICKS
                ? (findPlayer(world, p.lastHitBy) ?? null)
                : null;
            finalizePveEnemyDefeat(world, p, killer, 'ringout');
          }
          continue;
        }

        if (world.pve !== null && p.enemyKind === 'peach_courier' && p.team === 'heroes') {
          // Befriended ally peach courier departs cleanly on ring-out (never leaves an ELIMINATED corpse)
          const idx = world.players.findIndex((actor) => actor.id === p.id);
          if (idx !== -1) {
            world.players.splice(idx, 1);
          }
          world.telemetry.byPlayer.delete(p.id);
          if (world.pve.mercyCourierId === p.id) {
            world.pve.mercyCourierId = null;
          }
          world.events.push({
            k: 'fx',
            preset: 'hearts',
            x: clamp(p.x, bz.left, bz.right),
            y: clamp(p.y, bz.top, bz.bottom),
            color: '#FFB5C2',
            count: 4,
          });
          continue;
        }

        if (world.pve !== null && p.team === 'neutral') {
          if (!world.pve.mercyCourierDamaged) {
            const belt = world.arena.beltPlane;
            const safe = clampToSafePlatform(
              world,
              belt ? p.x : 0,
              belt ? belt.groundY - p.radius : -40,
              p.radius,
            );
            p.x = safe.x;
            p.y = safe.y;
            p.vx = 0;
            p.vy = 0;
            p.grounded = false;
            p.standingPlatformId = null;
          } else {
            const killer =
              p.lastHitBy !== null &&
              p.lastHitTick >= 0 &&
              world.matchTick - p.lastHitTick <= KO_ATTRIBUTION_TICKS
                ? (findPlayer(world, p.lastHitBy) ?? null)
                : null;
            finalizePveEnemyDefeat(world, p, killer, 'ringout');
          }
          continue;
        }

        if (outTop) {
          // TOP STAR-KO! Spinning shrink animation into the distant sky
          p.lifecycle = 'FALLING';
          p.koType = 'star';
          p.fallTicks = 0;
          p.vx *= 0.25;
          p.vy = -120;
          p.attackDir = null;
          p.ledgePlatformId = null;
          p.ledgeSide = null;
          world.events.push(
            { k: 'sfx', id: 'star_ko_ding', x: p.x, y: bz.top },
            {
              k: 'fx',
              preset: 'star_burst',
              x: p.x,
              y: bz.top + 10,
              color: '#FACC15',
              count: 6,
            },
            { k: 'voice', id: 'announce_star_ko' },
          );
          emitCharacterVocalSfx(world, p, 'char_ko', { x: p.x, y: bz.top, pitchScale: 1.06 });
          pushCoalescedShake(world, 0.38, 165);
        } else {
          finalizeStockLoss(world, p, koType, events);
        }
      }
    } else if (p.lifecycle === 'FALLING') {
      // Star-KO spinning shrink countdown
      p.fallTicks += 1;
      p.x = clamp(p.x + p.vx * DT * 0.2, bounds.left, bounds.right);
      p.y = clamp(p.y + p.vy * DT * 0.2, bounds.top, bounds.bottom);
      if (p.fallTicks >= FALL_DURATION_TICKS) {
        finalizeStockLoss(world, p, p.koType ?? 'star', events);
      }
    } else if (p.lifecycle === 'ELIMINATED') {
      const canRespawn = isLobby || p.stocks > 0;
      if (canRespawn && p.respawnTimer > 0) {
        p.respawnTimer = Math.max(0, p.respawnTimer - DT);
        if (p.respawnTimer <= 1e-6) {
          p.respawnTimer = 0;
          respawnPlayerOnStage(world, p, i);
        }
      }
    }
  }
}

/**
 * Handles Sudden Death activation on round timer expiry (when `>= 2` contenders survive)
 * and progressive blast-zone tightening during Sudden Death / endgame warning.
 *
 * Finalizes any already-doomed `FALLING` (mid-Star-KO) fighters BEFORE evaluating Sudden Death,
 * and places ALL surviving Sudden Death contenders symmetrically on stage with identical
 * `SUDDEN_DEATH_DAMAGE_PCT` (150%), `stocks = 1`, and `invulnTicks = 0`.
 */
export function stepSuddenDeath(world: WorldState, events?: TickPhysicsEvents): void {
  if (world.phase !== 'ROUND_ACTIVE' || isPveMatchMode(world.matchMode) || world.pve !== null) {
    world.arena.shrinkWarning = false;
    return;
  }

  // Trigger Sudden Death if normal round timer hits 0 with >= 2 contenders still alive
  if (!world.arena.suddenDeath && world.phaseTimeLeftSec <= 0) {
    const koEvents = events ?? createEmptyTickPhysicsEvents();
    // Finalize any mid-Star-KO FALLING fighters first so doomed final-stock victims are never rescued
    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i];
      if (p && p.lifecycle === 'FALLING') {
        finalizeStockLoss(world, p, p.koType ?? 'star', koEvents);
      }
    }

    const contenders = world.players.filter((p) => isRoundContender(p));
    if (contenders.length >= 2) {
      world.arena.suddenDeath = true;
      world.arena.suddenDeathElapsedSec = 0;
      world.arena.shrinkWarning = true;
      world.phaseTimeLeftSec = SUDDEN_DEATH_DURATION_SEC;

      for (let i = 0; i < contenders.length; i++) {
        const p = contenders[i]!;
        const spawn = findSafeSpawnPoint(world, i, contenders.length, p.radius, 0);
        resetPlayerTransientCombatState(p, { resetStocksTo: 1, invulnTicks: 0 });
        recomputePlayerModifiers(world, p);
        p.lifecycle = 'ALIVE';
        p.x = spawn.x;
        p.y = spawn.y;
        p.grounded = spawn.platformId !== null;
        p.standingPlatformId = spawn.platformId;
        p.facing = spawn.x > 0 ? -1 : 1;
        p.aimX = p.facing;
        p.aimY = 0;
        p.damagePct = SUDDEN_DEATH_DAMAGE_PCT;
        p.ultimateCharge = ULTIMATE_CHARGE_MAX;
        p.koType = null;
      }

      world.events.push(
        { k: 'voice', id: 'announce_sudden_death' },
        { k: 'sfx', id: 'gong' },
        {
          k: 'announce',
          text: 'SUDDEN DEATH! 150% DAMAGE!',
          textZh: '猝死加时！150% 伤害 + 满额终极大招！',
          tone: 'warning',
          icon: '⚡',
          voiceId: 'announce_sudden_death',
        },
      );
      pushCoalescedShake(world, 0.45, 220);
    }
  }

  if (world.arena.suddenDeath) {
    world.arena.shrinkWarning = true;
    world.arena.suddenDeathElapsedSec += DT;
    const progress = clamp(
      (world.arena.suddenDeathElapsedSec / SUDDEN_DEATH_DURATION_SEC) * world.arena.shrinkRateMult,
      0,
      1,
    );
    const base = world.arena.baseBlastZone;
    const pb = world.arena.playableBounds;
    const minLeft = Math.min(-900, pb.left * 0.72);
    const minRight = Math.max(900, pb.right * 0.72);
    const minTop = Math.min(-620, pb.top * 0.78);
    const minBottom = Math.max(580, pb.bottom * 0.82);
    // Tighten blast zones smoothly inward by up to 38% X and 28% Y
    const xRatio = 1 - progress * 0.38;
    const yRatio = 1 - progress * 0.28;
    world.arena.blastZone = {
      left: Math.min(minLeft, base.left * xRatio),
      right: Math.max(minRight, base.right * xRatio),
      top: Math.min(minTop, base.top * yRatio),
      bottom: Math.max(minBottom, base.bottom * yRatio),
    };
    const nextRadius =
      world.arena.baseRadius - (world.arena.baseRadius - world.arena.minRadius) * progress;
    world.arena.radius = Math.max(world.arena.minRadius, nextRadius);
  } else {
    world.arena.shrinkWarning = world.phaseTimeLeftSec <= 10;
  }
}
