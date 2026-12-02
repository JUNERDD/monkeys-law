import {
  ARENA_EVENT_FIRST_MAX_SEC,
  ARENA_EVENT_FIRST_MIN_SEC,
  BLAST_ZONE_DEFAULT,
  DEFAULT_DIFFICULTY,
  DEFAULT_MAP_ID,
  DEFAULT_ROUND_STOCKS,
  PROP_RESPAWN_MIN_SEC,
  R_BASE,
  R_MIN,
  STAGE_ITEM_SPAWN_MIN_SEC,
  getMapCatalogEntry,
  hash32,
  mulberry32,
  normalizeDifficultyLevel,
  normalizeMapId,
} from '@monkeys-law/shared';
import type { BlastZone, MapId } from '@monkeys-law/shared';
import { createStagePlatforms, createStageProps, getStagePropAnchors } from '../stageLayouts.js';
import { recomputeAllModifiers } from './modifiers.js';
import { createMatchTelemetry } from './queries.js';
import { clearModModifierRegistry, createModModifierRegistry } from './registry.js';
import type { ArenaState, CreateWorldOptions, WorldState } from './worldTypes.js';

export function createArenaState(mapId: MapId | string = DEFAULT_MAP_ID): ArenaState {
  const normalizedMapId = normalizeMapId(mapId);
  const catalogEntry = getMapCatalogEntry(normalizedMapId);
  const baseBlastZone: BlastZone = {
    left: catalogEntry.blastZone.left ?? BLAST_ZONE_DEFAULT.left,
    right: catalogEntry.blastZone.right ?? BLAST_ZONE_DEFAULT.right,
    top: catalogEntry.blastZone.top ?? BLAST_ZONE_DEFAULT.top,
    bottom: catalogEntry.blastZone.bottom ?? BLAST_ZONE_DEFAULT.bottom,
  };
  const playableBounds: BlastZone = { ...catalogEntry.playableBounds };
  const worldBounds: BlastZone = { ...catalogEntry.worldBounds };
  const baseRadius =
    catalogEntry.sizeTier === 'standard'
      ? R_BASE
      : Math.round((playableBounds.right - playableBounds.left) * 0.5);
  return {
    mapId: normalizedMapId,
    blastZone: { ...baseBlastZone },
    baseBlastZone,
    playableBounds,
    worldBounds,
    spawnCorridorHalfWidth: catalogEntry.spawnCorridorHalfWidth,
    platforms: createStagePlatforms(normalizedMapId),
    props: createStageProps(normalizedMapId),
    propAnchors: getStagePropAnchors(normalizedMapId),
    propRespawnTimer: PROP_RESPAWN_MIN_SEC,
    lavaY: catalogEntry.hasLavaHazard ? 760 : null,
    lavaPhaseSec: 0,
    lavaWarnedThisCycle: false,
    suddenDeath: false,
    suddenDeathElapsedSec: 0,
    collapseElapsedSec: 0,
    collapseBounds: null,
    collapseProgress: 0,
    collapseAnnounced: false,
    collapseOvertimeAnnounced: false,
    radius: baseRadius,
    baseRadius,
    minRadius: R_MIN,
    shrinkWarning: false,
    frictionMult: 1,
    shrinkRateMult: 1,
    baseGravityY: catalogEntry.defaultGravityY,
    gravityX: 0,
    gravityY: catalogEntry.defaultGravityY,
    bumpBorder: false,
    themeTint: null,
    itemSpawnTimer: STAGE_ITEM_SPAWN_MIN_SEC,
  };
}

export function createWorld(options: CreateWorldOptions = {}): WorldState {
  const matchSeed = options.matchSeed ?? 1337;
  const round = options.round ?? 0;
  const mapId = normalizeMapId(options.mapId ?? DEFAULT_MAP_ID);
  const difficulty = normalizeDifficultyLevel(options.difficulty ?? DEFAULT_DIFFICULTY);
  const eventRng = mulberry32(hash32(matchSeed, round, 'events'));
  const nextArenaEventTimer =
    ARENA_EVENT_FIRST_MIN_SEC +
    eventRng() * (ARENA_EVENT_FIRST_MAX_SEC - ARENA_EVENT_FIRST_MIN_SEC);
  return {
    matchId: options.matchId ?? 'match_1',
    matchSeed,
    matchTick: 0,
    roundTick: 0,
    phase: options.phase ?? 'LOBBY_WARMUP',
    phaseTimeLeftSec: options.phaseTimeLeftSec ?? 0,
    round,
    totalRounds: options.totalRounds ?? 5,
    roundStocks: options.roundStocks ?? DEFAULT_ROUND_STOCKS,
    difficulty,
    matchMode: options.matchMode ?? 'standard',
    koBeatTimer: null,
    lastKoTick: -1000,
    wisherId: options.wisherId ?? null,
    arena: createArenaState(mapId),
    players: [],
    entities: [],
    zones: [],
    modifiers: createModModifierRegistry(),
    activeModSlots: [],
    events: [],
    telemetry: createMatchTelemetry(),
    arenaEventsEnabled: options.arenaEventsEnabled ?? true,
    activeArenaEvents: [],
    nextArenaEventTimer,
    nextArenaEventSeq: 1,
    botRng: mulberry32(hash32(matchSeed, round, 'bots')),
    mapRng: mulberry32(hash32(matchSeed, round, 'map')),
    eventRng,
    pveRng: mulberry32(hash32(matchSeed, round, 'pve')),
    combatRng: mulberry32(hash32(matchSeed, round, 'combat')),
    nextMapEntitySeq: 1,
    nextEngineEntitySeq: 1,
    sketches: [],
    nextSketchSeq: 1,
    pendingDefinedSketches: [],
    pve: null,
  };
}

/**
 * Resets transient endgame/collapse flags on an existing `ArenaState` in place.
 */
export function resetArenaCollapseState(arena: ArenaState): void {
  arena.suddenDeath = false;
  arena.suddenDeathElapsedSec = 0;
  arena.collapseElapsedSec = 0;
  arena.collapseBounds = null;
  arena.collapseProgress = 0;
  arena.collapseAnnounced = false;
  arena.collapseOvertimeAnnounced = false;
  arena.shrinkWarning = false;
}

/**
 * Resets the arena geometry and clears all entities, zones, playerMods, and arenaRules,
 * preserving the selected `world.arena.mapId`.
 */
export function resetArenaAndWorldTransientState(world: WorldState): void {
  const preservedMapId = world.arena.mapId;
  world.entities.length = 0;
  world.zones.length = 0;
  world.activeArenaEvents.length = 0;
  world.sketches.length = 0;
  world.pendingDefinedSketches.length = 0;
  // Keep world.nextSketchSeq monotonic across rounds/resets to avoid client sprite cache ID reuse.
  clearModModifierRegistry(world.modifiers);
  world.arena = createArenaState(preservedMapId);
  world.eventRng = mulberry32(hash32(world.matchSeed, world.round, 'events'));
  world.nextArenaEventTimer =
    ARENA_EVENT_FIRST_MIN_SEC +
    world.eventRng() * (ARENA_EVENT_FIRST_MAX_SEC - ARENA_EVENT_FIRST_MIN_SEC);
  world.nextArenaEventSeq = 1;
  world.nextMapEntitySeq = 1;
  world.nextEngineEntitySeq = 1;
  world.lastKoTick = -1000;
  recomputeAllModifiers(world);
}
