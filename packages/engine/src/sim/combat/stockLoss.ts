import {
  ANNOUNCE_MAX_LEN,
  DT,
  HITSTOP_HEAVY_MS,
  KO_ATTRIBUTION_TICKS,
  LOBBY_RESPAWN_DELAY_SEC,
  RESPAWN_DELAY_TICKS,
  RESPAWN_INVULN_TICKS,
  SCORE_KO_KILL,
  ULTIMATE_KO_CHARGE,
  clamp,
  sanitizeText,
  type KoType,
} from '@monkeys-law/shared';
import { findSafeSpawnPoint } from '../maps.js';
import { onPveHeroStockLoss } from '../pve.js';
import {
  clearTransientCombatState,
  findPlayer,
  getOrCreatePlayerTelemetry,
  isPveSquadHero,
  isRoundContender,
  isTelemetryTrackedActor,
  recomputePlayerModifiers,
  resetPlayerTransientCombatState,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { emitCharacterVocalSfx } from './characterAudio.js';
import {
  DOUBLE_KO_WINDOW_TICKS,
  addPlayerUltimateCharge,
  pushCoalescedShake,
  type TickPhysicsEvents,
} from './combatTypes.js';

export function finalizeStockLoss(
  world: WorldState,
  player: PlayerState,
  koType: KoType,
  events: TickPhysicsEvents,
): void {
  const isLobby = world.phase === 'LOBBY_WARMUP';

  if (isLobby) {
    player.lifecycle = 'ELIMINATED';
    player.koType = koType;
    player.respawnTimer = LOBBY_RESPAWN_DELAY_SEC;
    world.events.push(
      { k: 'sfx', id: koType === 'lava' ? 'lava_splash' : 'ko_horn', x: player.x, y: player.y },
      {
        k: 'fx',
        preset: koType === 'star' ? 'star_burst' : 'ko_beam',
        x: clamp(player.x, world.arena.blastZone.left, world.arena.blastZone.right),
        y: clamp(player.y, world.arena.blastZone.top, world.arena.blastZone.bottom),
        color: player.color,
        count: koType === 'star' ? 5 : 1,
      },
    );
    if (koType !== 'star') {
      emitCharacterVocalSfx(world, player, 'char_ko', { x: player.x, y: player.y });
    }
    return;
  }

  // ROUND_ACTIVE stock loss
  const prevVx = player.vx;
  const prevVy = player.vy;
  const clampedKoX = clamp(player.x, world.arena.blastZone.left, world.arena.blastZone.right);
  const clampedKoY = clamp(player.y, world.arena.blastZone.top, world.arena.blastZone.bottom);
  player.stocks = Math.max(0, player.stocks - 1);
  player.koType = koType;
  player.lifecycle = 'ELIMINATED';
  player.vx = 0;
  player.vy = 0;
  clearTransientCombatState(player);
  player.ledgePlatformId = null;
  player.ledgeSide = null;
  player.heldItem = null;
  player.heldItemUses = 0;
  player.heldItemMaxUses = 0;
  player.heldSketchId = null;
  player.heldSketchSpec = null;
  player.activeWeaponSketchId = null;
  player.activeWeaponSketchMeleeSpec = null;
  recomputePlayerModifiers(world, player);
  if (isTelemetryTrackedActor(player)) {
    getOrCreatePlayerTelemetry(world.telemetry, player.id).falls += 1;
  }

  const isDoubleKo =
    world.lastKoTick >= 0 && world.matchTick - world.lastKoTick <= DOUBLE_KO_WINDOW_TICKS;
  world.lastKoTick = world.matchTick;

  if (koType !== 'star') {
    world.events.push(
      {
        k: 'ko_burst',
        x: clampedKoX,
        y: clampedKoY,
        vx: prevVx,
        vy: prevVy,
        radius: Math.max(1, player.radius),
        color: player.color,
        role: player.role,
        deathStyle: 'blast_cannon',
        fighterId: player.fighterId,
      },
      { k: 'sfx', id: 'ko_cannon_blast', x: clampedKoX, y: clampedKoY },
      {
        k: 'fx',
        preset: 'ko_blast_cannon',
        x: clampedKoX,
        y: clampedKoY,
        color: player.color,
        count: 6,
      },
      { k: 'sfx', id: koType === 'lava' ? 'lava_splash' : 'ko_horn' },
      {
        k: 'fx',
        preset: koType === 'lava' ? 'flame' : 'ko_beam',
        x: clampedKoX,
        y: clampedKoY,
        color: player.color,
        count: koType === 'lava' ? 7 : 1,
      },
      { k: 'hitstop', ms: HITSTOP_HEAVY_MS },
    );
    emitCharacterVocalSfx(world, player, 'char_ko', { x: clampedKoX, y: clampedKoY });
    pushCoalescedShake(world, 0.46, 200);
  }

  if (isDoubleKo) {
    // Deduplicate same-tick simultaneous KOs so announce_double_ko replaces announce_ko cleanly
    for (let evIdx = world.events.length - 1; evIdx >= 0; evIdx--) {
      const ev = world.events[evIdx];
      if (!ev) {
        continue;
      }
      if (ev.k === 'voice' && (ev.id === 'announce_ko' || ev.id === 'announce_double_ko')) {
        world.events.splice(evIdx, 1);
      } else if (ev.k === 'announce' && ev.voiceId === 'announce_ko') {
        const { voiceId: _stripped, ...rest } = ev;
        void _stripped;
        world.events[evIdx] = rest;
      }
    }
    world.events.push({ k: 'voice', id: 'announce_double_ko' });
  } else if (koType !== 'star') {
    world.events.push({ k: 'voice', id: 'announce_ko' });
  }

  // Note: for Star-KO, `voice: 'announce_star_ko'` already played when crossing `bz.top`,
  // so do NOT re-attach `voiceId: 'announce_star_ko'` on this delayed announcement!
  const announceVoiceId = isDoubleKo
    ? ('announce_double_ko' as const)
    : koType === 'star'
      ? undefined
      : ('announce_ko' as const);

  // KO kill attribution within 120-tick window
  let killerId: string | null = null;
  if (
    player.lastHitBy !== null &&
    player.lastHitBy !== player.id &&
    player.lastHitTick >= 0 &&
    world.matchTick - player.lastHitTick <= KO_ATTRIBUTION_TICKS
  ) {
    const killer = findPlayer(world, player.lastHitBy);
    if (killer) {
      killerId = killer.id;
      killer.score += SCORE_KO_KILL;
      killer.roundScoreDelta += SCORE_KO_KILL;
      killer.roundKoCount += 1;
      if (isTelemetryTrackedActor(killer)) {
        getOrCreatePlayerTelemetry(world.telemetry, killer.id).kos += 1;
      }
      addPlayerUltimateCharge(world, killer, ULTIMATE_KO_CHARGE);
      world.events.push(
        {
          k: 'float',
          text: '+1 KO!',
          textZh: '+1 击飞！',
          x: killer.x,
          y: killer.y - killer.radius - 12,
          color: killer.color,
        },
        {
          k: 'announce',
          text: sanitizeText(
            isDoubleKo
              ? `DOUBLE K.O.! ${killer.name} blasted ${player.name}!`
              : `${killer.name} KO'd ${player.name}!`,
            ANNOUNCE_MAX_LEN,
          ),
          tone: 'ko',
          icon: koType === 'star' ? '🌟' : '💥',
          ...(announceVoiceId ? { voiceId: announceVoiceId } : {}),
        },
      );
    }
  }

  if (killerId === null) {
    world.events.push({
      k: 'announce',
      text: sanitizeText(
        isDoubleKo
          ? `DOUBLE K.O.! ${player.name} was blasted out!`
          : koType === 'star'
            ? `${player.name} blasted into the stars!`
            : `${player.name} plunged into the abyss!`,
        ANNOUNCE_MAX_LEN,
      ),
      tone: 'ko',
      icon: koType === 'star' ? '🌟' : '🌋',
      ...(announceVoiceId ? { voiceId: announceVoiceId } : {}),
    });
  }

  // Schedule respawn if stocks remain (PvE downed heroes delegate rescue/auto-revive to pve.ts)
  if (player.stocks > 0) {
    player.respawnTimer = RESPAWN_DELAY_TICKS * DT;
  } else {
    player.respawnTimer = 0;
  }

  if (world.pve !== null && isPveSquadHero(player)) {
    onPveHeroStockLoss(world, player);
  }

  let aliveContenders = 0;
  for (let k = 0; k < world.players.length; k++) {
    const candidate = world.players[k];
    if (candidate && isRoundContender(candidate)) {
      aliveContenders++;
    }
  }

  if (!player.knockedOutEmitted || player.stocks === 0) {
    player.knockedOutEmitted = player.stocks === 0;
    events.outEvents.push({
      playerId: player.id,
      killerId,
      x: player.x,
      y: player.y,
      aliveCount: aliveContenders,
    });
  }
}

export function respawnPlayerOnStage(
  world: WorldState,
  player: PlayerState,
  slotIdx: number,
): void {
  const belt = world.arena.beltPlane;
  const pb = world.arena.playableBounds;
  const spawn = belt
    ? {
        x: clamp(player.x, pb.left + player.radius + 40, pb.right - player.radius - 40),
        y: belt.groundY - player.radius - 68,
      }
    : findSafeSpawnPoint(world, slotIdx, Math.max(1, world.players.length), player.radius, 68);
  resetPlayerTransientCombatState(player, { invulnTicks: RESPAWN_INVULN_TICKS });
  recomputePlayerModifiers(world, player);
  player.lifecycle = 'ALIVE';
  player.x = spawn.x;
  player.y = spawn.y;
  player.facing = spawn.x > (belt ? (pb.left + pb.right) / 2 : 0) ? -1 : 1;
  player.aimX = player.facing;
  player.aimY = 0;
  world.events.push(
    { k: 'sfx', id: 'pop', x: player.x, y: player.y, pitch: 1.2 },
    { k: 'fx', preset: 'stars', x: player.x, y: player.y, color: player.color, count: 4 },
  );
}
