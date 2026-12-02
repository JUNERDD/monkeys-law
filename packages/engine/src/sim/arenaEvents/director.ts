import { followMeteorWarningSurface } from './meteorShower.js';
import {
  METEOR_IMPACT_GEOMETRY,
  ANNOUNCE_MAX_LEN,
  ARENA_EVENT_INTERVAL_MAX_SEC,
  ARENA_EVENT_INTERVAL_MIN_SEC,
  ARENA_EVENT_KINDS,
  DT,
  MAX_ACTIVE_ARENA_EVENTS,
  clamp,
  getArenaEventDef,
  getDifficultyPreset,
  getMapCatalogEntry,
  isPveMatchMode,
  sanitizeText,
} from '@monkeys-law/shared';
import type { ArenaEventKind } from '@monkeys-law/shared';
import { getLandablePlatforms, getPlatformSurfaceYAtX } from '../maps.js';
import {
  getWorldClampBounds,
  isPveSquadHero,
  type ActiveArenaEventState,
  type PlatformState,
  type WorldState,
} from '../world.js';
import { ARENA_EVENT_HANDLERS } from './registry.js';

function pickPlatformTargets(
  world: WorldState,
  count: number,
  rng: () => number,
): { xs: number[]; ys: number[] } {
  const bounds = getWorldClampBounds(world);
  const pb = world.arena.playableBounds;
  const pbHalfW = (pb.right - pb.left) * 0.5;
  const xs: number[] = [];
  const ys: number[] = [];
  const belt = world.arena.beltPlane;
  if (belt && world.pve?.stageStyle === 'belt_scroll') {
    const heroes = world.players.filter(
      (p) => isPveSquadHero(p) && p.lifecycle === 'ALIVE' && p.connected,
    );
    const humans = heroes.filter((p) => !p.isBot);
    const squad = humans.length ? humans : heroes;
    const focus = squad[Math.floor(rng() * squad.length)]?.x ?? world.pve.waveFocusX ?? pb.left;
    for (let i = 0; i < count; i++) {
      xs.push(clamp(focus + (rng() * 2 - 1) * 420, pb.left + 48, pb.right - 48));
      ys.push(belt.groundY);
    }
    return { xs, ys };
  }

  const landable = getLandablePlatforms(world);
  if (landable.length === 0) {
    for (let i = 0; i < count; i++) {
      const frac = count <= 1 ? 0 : (i / (count - 1)) * 2 - 1;
      xs.push(
        clamp(
          frac * Math.min(pbHalfW * 0.6, 900) + (rng() - 0.5) * 80,
          bounds.left + 200,
          bounds.right - 200,
        ),
      );
      ys.push(220);
    }
    return { xs, ys };
  }

  // Prefer central/mid playable platforms scaled cleanly for standard..colossal maps
  const central = landable.filter(
    (p) => Math.abs(p.x) <= pbHalfW * 0.72 && p.y > pb.top + 80 && p.y < pb.bottom - 60,
  );
  const pool: readonly PlatformState[] = central.length > 0 ? central : landable;

  for (let i = 0; i < count; i++) {
    const plat = pool[Math.floor(rng() * pool.length) % pool.length]!;
    const span = Math.max(0, plat.w * 0.36);
    const x = clamp(
      plat.x + (rng() * 2 - 1) * span,
      world.arena.blastZone.left + 140,
      world.arena.blastZone.right - 140,
    );
    const y = getPlatformSurfaceYAtX(plat, x);
    xs.push(x);
    ys.push(y);
  }
  return { xs, ys };
}

/**
 * Deterministically triggers one of the 6 built-in Dynamic Stage Random Events
 * (usable by the Event Director and directly by unit tests).
 */
export function triggerArenaEvent(world: WorldState, kind: ArenaEventKind): boolean {
  if (world.activeArenaEvents.length >= MAX_ACTIVE_ARENA_EVENTS) {
    return false;
  }

  const def = getArenaEventDef(kind);
  const handler = ARENA_EVENT_HANDLERS[kind];
  const id = `arena_ev_${world.nextArenaEventSeq++}`;
  const sizeTier = getMapCatalogEntry(world.arena.mapId).sizeTier;
  const targetCount = handler.getTargetCount(sizeTier);
  const targets = pickPlatformTargets(world, targetCount, world.eventRng);
  const dirX = handler.usesDirection ? (world.eventRng() < 0.5 ? -1 : 1) : undefined;

  const focusX = targets.xs[0] ?? 0;
  const focusY = targets.ys[0] ?? 180;

  const activeEv: ActiveArenaEventState = {
    id,
    kind,
    phase: 'telegraph',
    elapsedSec: 0,
    telegraphSec: def.telegraphSec,
    activeSec: def.activeSec,
    focusX,
    focusY,
    ...(dirX !== undefined ? { dirX } : {}),
    nextSpawnSec: 0,
    spawnedCount: 0,
    targetXs: targets.xs,
    targetYs: targets.ys,
    spawnedIds: [],
  };

  // Spawn upfront telegraph zones/markers so players get immediate spatial warnings!
  handler.onTelegraphStart?.(world, activeEv, def);

  world.activeArenaEvents.push(activeEv);

  const enText = sanitizeText(`${def.name.en}: ${def.subtitle.en}`, ANNOUNCE_MAX_LEN);
  const zhText = sanitizeText(`${def.name['zh-CN']}：${def.subtitle['zh-CN']}`, ANNOUNCE_MAX_LEN);
  world.events.push(
    { k: 'sfx', id: 'event_alert' },
    { k: 'voice', id: 'announce_event' },
    {
      k: 'announce',
      text: enText,
      textZh: zhText,
      tone: 'warning',
      icon: def.emoji,
      voiceId: 'announce_event',
      eventKind: kind,
    },
  );

  return true;
}

/**
 * Advances active built-in arena events and schedules new events during `ROUND_ACTIVE`
 * (paused for new spawns during Sudden Death while letting active events finish cleanly).
 */
export function stepArenaEvents(world: WorldState): void {
  // 1. Advance existing active events
  for (let i = world.activeArenaEvents.length - 1; i >= 0; i--) {
    const ev = world.activeArenaEvents[i];
    if (!ev) {
      continue;
    }

    const prevPhase = ev.phase;
    ev.elapsedSec += DT;

    const totalSec = ev.telegraphSec + ev.activeSec;
    if (ev.elapsedSec >= totalSec) {
      world.activeArenaEvents.splice(i, 1);
      continue;
    }

    if (ev.elapsedSec < ev.telegraphSec) {
      ev.phase = 'telegraph';
      const progress = ev.telegraphSec > 1e-4 ? clamp(ev.elapsedSec / ev.telegraphSec, 0, 1) : 1;
      for (const sid of ev.spawnedIds) {
        const zone = world.zones.find((z) => z.id === sid);
        if (zone && zone.phase === 'telegraph') {
          zone.telegraphProgress = progress;
        }
        const ent = world.entities.find((e) => e.id === sid);
        if (ent && ent.phase === 'telegraph') {
          ent.telegraphProgress = progress;
          if (ent.meteorWarningSupport) {
            followMeteorWarningSurface(world, ent);
            if (sid === ev.spawnedIds[0]) {
              ev.focusX = ent.ttl > 0 ? ent.x : undefined;
              ev.focusY = ent.ttl > 0 ? ent.y - METEOR_IMPACT_GEOMETRY.markerOffsetY : undefined;
            }
          }
        }
      }
      continue;
    }

    // Active phase
    ev.phase = 'active';
    const activeElapsed = ev.elapsedSec - ev.telegraphSec;
    const handler = ARENA_EVENT_HANDLERS[ev.kind];

    if (prevPhase === 'telegraph') {
      for (const sid of ev.spawnedIds) {
        const zone = world.zones.find((z) => z.id === sid);
        if (zone) {
          zone.phase = 'active';
          zone.telegraphProgress = 1;
        }
      }
      handler.onActiveStart?.(world, ev);
    }

    handler.stepActive?.(world, ev, activeElapsed);
  }

  // 2. Schedule next deterministic event during ROUND_ACTIVE (paused during collapse or active DM)
  if (
    world.phase !== 'ROUND_ACTIVE' ||
    !world.arenaEventsEnabled ||
    world.arena.suddenDeath ||
    world.arena.collapseBounds !== null ||
    world.pve?.dmState?.active === true
  ) {
    return;
  }

  world.nextArenaEventTimer = Math.max(0, world.nextArenaEventTimer - DT);
  if (world.nextArenaEventTimer > 0) {
    return;
  }

  // Schedule next interval deterministically via eventRng, scaled by difficulty hazard frequency
  const baseInterval =
    ARENA_EVENT_INTERVAL_MIN_SEC +
    world.eventRng() * (ARENA_EVENT_INTERVAL_MAX_SEC - ARENA_EVENT_INTERVAL_MIN_SEC);
  const preset = getDifficultyPreset(world.difficulty);
  const effectiveFreq =
    isPveMatchMode(world.matchMode) || world.pve !== null
      ? preset.pve.hazardFrequencyMult
      : preset.pvpHazardFrequencyMult;
  world.nextArenaEventTimer = baseInterval / Math.max(0.5, effectiveFreq);

  if (world.activeArenaEvents.length >= MAX_ACTIVE_ARENA_EVENTS) {
    return;
  }

  // Avoid duplicating an already active kind if possible
  const activeKinds = new Set(world.activeArenaEvents.map((e) => e.kind));
  const candidates = ARENA_EVENT_KINDS.filter((k) => !activeKinds.has(k));
  const pool = candidates.length > 0 ? candidates : ARENA_EVENT_KINDS;
  const chosen = pool[Math.floor(world.eventRng() * pool.length) % pool.length] ?? 'meteor_shower';
  triggerArenaEvent(world, chosen);
}
