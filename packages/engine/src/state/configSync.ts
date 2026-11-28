import {
  DEFAULT_CAMPAIGN_MISSION_ID,
  DEFAULT_DIFFICULTY,
  DEFAULT_ROOM_CONFIG,
  MAX_PLAYERS,
  MAX_ROUND_STOCKS,
  MAX_TOTAL_ROUNDS,
  MIN_COMBATANTS,
  MIN_ROUND_STOCKS,
  MIN_TOTAL_ROUNDS,
  canonicalizePveRoomConfig,
  clamp,
  hash32,
  isPveMatchMode,
  isSketchBrawlMode,
  mulberry32,
  normalizeCampaignMissionId,
  normalizeDifficultyLevel,
  normalizeMapId,
} from '@monkeys-law/shared';
import type { MapId, RoomConfig, RoomConfigPatch } from '@monkeys-law/shared';
import { populateMapLayout, resetCombatantsOnStage } from '../sim/maps.js';
import { clearSketchModeState } from '../sim/sketch.js';
import {
  getOrCreatePlayerTelemetry,
  recomputeAllModifiers,
  resetArenaAndWorldTransientState,
  type WorldState,
} from '../sim/world.js';
import { getRoomMembers, isRoomMember } from './roomRoster.js';

export interface SyncWorldConfigOptions {
  readonly patch?: Partial<RoomConfig> | RoomConfigPatch;
  readonly prevMapId?: MapId;
  readonly rebuildLobbyMap?: boolean;
  readonly syncLobbyMembers?: boolean;
  readonly syncTotalRounds?: boolean;
  readonly syncArenaMapId?: boolean;
}

export function buildInitialRoomConfig(rawConfig: Partial<RoomConfig> = {}): RoomConfig {
  const difficulty = normalizeDifficultyLevel(rawConfig.difficulty ?? DEFAULT_DIFFICULTY);
  const campaignMissionId = normalizeCampaignMissionId(
    rawConfig.campaignMissionId ?? DEFAULT_CAMPAIGN_MISSION_ID,
  );
  const matchMode = rawConfig.matchMode ?? DEFAULT_ROOM_CONFIG.matchMode;

  const baseConfig: RoomConfig = {
    ...DEFAULT_ROOM_CONFIG,
    ...rawConfig,
    matchMode,
    difficulty,
    campaignMissionId,
    totalRounds: clamp(
      Math.trunc(rawConfig.totalRounds ?? DEFAULT_ROOM_CONFIG.totalRounds),
      MIN_TOTAL_ROUNDS,
      MAX_TOTAL_ROUNDS,
    ),
    stocks: clamp(
      Math.trunc(rawConfig.stocks ?? DEFAULT_ROOM_CONFIG.stocks),
      MIN_ROUND_STOCKS,
      MAX_ROUND_STOCKS,
    ),
    mapId: normalizeMapId(rawConfig.mapId ?? DEFAULT_ROOM_CONFIG.mapId),
  };

  const canonical = canonicalizePveRoomConfig(baseConfig, rawConfig);
  if (rawConfig.autoFillBots === undefined && isPveMatchMode(canonical.matchMode)) {
    return { ...canonical, autoFillBots: false };
  }
  return canonical;
}

export function buildUpdatedRoomConfig(
  current: RoomConfig,
  patch: RoomConfigPatch,
  hasOriginalDeck: boolean,
): RoomConfig {
  let next: RoomConfig = {
    ...current,
    ...(patch.totalRounds !== undefined
      ? { totalRounds: clamp(Math.trunc(patch.totalRounds), MIN_TOTAL_ROUNDS, MAX_TOTAL_ROUNDS) }
      : {}),
    ...(patch.stocks !== undefined
      ? { stocks: clamp(Math.trunc(patch.stocks), MIN_ROUND_STOCKS, MAX_ROUND_STOCKS) }
      : {}),
    ...(patch.autoFillBots !== undefined ? { autoFillBots: patch.autoFillBots } : {}),
    ...(patch.botFillCount !== undefined
      ? { botFillCount: clamp(Math.trunc(patch.botFillCount), MIN_COMBATANTS, MAX_PLAYERS) }
      : {}),
    ...(patch.chaosBotEnabled !== undefined ? { chaosBotEnabled: patch.chaosBotEnabled } : {}),
    ...(patch.matchMode !== undefined ? { matchMode: patch.matchMode } : {}),
    ...(patch.pureDeckReplay !== undefined ? { pureDeckReplay: patch.pureDeckReplay } : {}),
    ...(patch.deckId !== undefined ? { deckId: patch.deckId } : {}),
    ...(patch.mapId !== undefined ? { mapId: normalizeMapId(patch.mapId) } : {}),
    ...(patch.difficulty !== undefined
      ? { difficulty: normalizeDifficultyLevel(patch.difficulty) }
      : {}),
    ...(patch.campaignMissionId !== undefined
      ? { campaignMissionId: normalizeCampaignMissionId(patch.campaignMissionId) }
      : {}),
    ...(patch.sketchDisplayMode !== undefined
      ? { sketchDisplayMode: patch.sketchDisplayMode }
      : {}),
  };

  if (!isPveMatchMode(next.matchMode)) {
    if (next.pureDeckReplay && hasOriginalDeck) {
      next = { ...next, matchMode: 'pure_deck_replay' };
    } else if (!next.pureDeckReplay && hasOriginalDeck && next.matchMode === 'pure_deck_replay') {
      next = { ...next, matchMode: 'deck' };
    }
  }

  const canonical = canonicalizePveRoomConfig(next, patch);
  if (
    !isPveMatchMode(current.matchMode) &&
    isPveMatchMode(canonical.matchMode) &&
    patch.autoFillBots === undefined
  ) {
    return { ...canonical, autoFillBots: false };
  }
  return canonical;
}

/**
 * Single authoritative synchronization path keeping `world.matchMode`, `world.pve`,
 * `world.difficulty`, `world.roundStocks`, `world.totalRounds`, lobby member teams,
 * and lobby map layouts strictly aligned with canonical `RoomConfig`.
 */
export function syncWorldToConfig(
  world: WorldState,
  config: RoomConfig,
  options: SyncWorldConfigOptions = {},
): void {
  const isPve = isPveMatchMode(config.matchMode);
  if (options.syncTotalRounds !== false) {
    world.totalRounds = config.totalRounds;
  }
  world.roundStocks = config.stocks;
  world.difficulty = normalizeDifficultyLevel(config.difficulty ?? DEFAULT_DIFFICULTY);
  world.matchMode = config.matchMode;
  if (!isPve) {
    world.pve = null;
  }
  if (!isSketchBrawlMode(world.matchMode)) {
    clearSketchModeState(world);
  }

  if (options.syncLobbyMembers && world.phase === 'LOBBY_WARMUP') {
    if (isPve && !config.autoFillBots) {
      for (let i = world.players.length - 1; i >= 0; i--) {
        const p = world.players[i];
        if (p && isRoomMember(p) && p.isBot) {
          world.players.splice(i, 1);
          world.telemetry.byPlayer.delete(p.id);
        }
      }
    }
    const targetTeam = isPve ? 'heroes' : 'ffa';
    for (const p of getRoomMembers(world)) {
      p.stocks = config.stocks;
      p.team = targetTeam;
      p.role = isPve && p.isBot ? 'ally' : 'hero';
    }
  }

  const mapChanged = options.prevMapId !== undefined && config.mapId !== options.prevMapId;
  if (options.syncArenaMapId || mapChanged) {
    world.arena.mapId = config.mapId;
    if (options.rebuildLobbyMap && mapChanged && world.phase === 'LOBBY_WARMUP') {
      world.mapRng = mulberry32(hash32(world.matchSeed, world.round, 'map'));
      resetArenaAndWorldTransientState(world);
      populateMapLayout(world);
      resetCombatantsOnStage(world);
      recomputeAllModifiers(world);
    }
  }
}

/**
 * Unified room-member reset used by both `startMatch` and `playAgain` (PvE remix & lobby replay).
 */
export function resetRoomMembersForFreshMatch(
  world: WorldState,
  isPve: boolean,
  options?: { readonly resetLifecycleAndPveStats?: boolean },
): void {
  const targetTeam = isPve ? 'heroes' : 'ffa';
  for (const p of getRoomMembers(world)) {
    p.score = 0;
    p.roundScoreDelta = 0;
    p.roundKoCount = 0;
    p.team = targetTeam;
    p.role = isPve && p.isBot ? 'ally' : 'hero';
    if (options?.resetLifecycleAndPveStats) {
      p.lifecycle = 'ALIVE';
      delete p.enemyKind;
      p.hp = 0;
      p.maxHp = 0;
      p.bossPhase = 1;
      p.bossEnraged = false;
      p.scale = 1;
      p.weightMult = 1;
      p.pveDamageMult = 1;
      p.pveCooldownMult = 1;
      p.pveSpeedMult = 1;
      p.downedReviveProgress = 0;
      p.downedTicks = 0;
    }
    getOrCreatePlayerTelemetry(world.telemetry, p.id);
  }
}
