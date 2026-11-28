import {
  createPlayerState,
  createPveRuntimeState,
  createWorld,
  ensureHeroProgress,
  resetCombatantsOnStage,
  syncHeroCombatStats,
  type WorldState,
} from '@monkeys-law/engine';
import {
  DEFAULT_CAMPAIGN_MISSION_ID,
  DEFAULT_ROUND_STOCKS,
  ENEMY_ARCHETYPE_IDS,
  EXPANDED_PVE_TOWN_IDS,
  FIGHTER_IDS,
  getCampaignMission,
  getDefaultFighterForSlot,
  getEnemyArchetype,
  getPveScrollStage,
  getWalkableTownStage,
  normalizeCampaignMissionId,
  type CampaignMissionId,
  type EnemyArchetypeId,
  type ExpandedPveTownId,
  type FighterId,
} from '@monkeys-law/shared';

export interface PveDryRunWorldOptions {
  readonly missionId?: CampaignMissionId;
  readonly bossId?: EnemyArchetypeId | string;
  readonly bossPhase?: number;
  readonly fighterIds?: readonly FighterId[];
  readonly enemyArchetypeIds?: readonly EnemyArchetypeId[];
  readonly stageStyle?: 'arena' | 'belt_scroll' | 'walkable_town';
  readonly townId?: ExpandedPveTownId;
}

const VALID_ENEMY_SET: ReadonlySet<string> = new Set<string>(ENEMY_ARCHETYPE_IDS);
const VALID_FIGHTER_SET: ReadonlySet<string> = new Set<string>(FIGHTER_IDS);
const VALID_TOWN_SET: ReadonlySet<string> = new Set<string>(EXPANDED_PVE_TOWN_IDS);

function resolveDryRunArchetype(
  rawId: string | undefined,
  fallback: EnemyArchetypeId,
): EnemyArchetypeId {
  if (rawId && VALID_ENEMY_SET.has(rawId)) {
    return rawId as EnemyArchetypeId;
  }
  return fallback;
}

function resolveDryRunFighter(rawId: FighterId | undefined, slotIndex: number): FighterId {
  if (rawId && VALID_FIGHTER_SET.has(rawId)) {
    return rawId;
  }
  return getDefaultFighterForSlot(slotIndex);
}

function resolveDryRunTownId(rawTownId?: ExpandedPveTownId): ExpandedPveTownId {
  if (rawTownId && VALID_TOWN_SET.has(rawTownId)) {
    return rawTownId;
  }
  return 'town_oakhaven';
}

/**
 * Builds a deterministic PvE dry-run world supporting all 10 `FIGHTER_IDS`, all 31
 * `ENEMY_ARCHETYPE_IDS`, `'six_bridges'` belt-scroll stages (e.g. `ch18_six_realm_bridge`),
 * and `'walkable_town'` sanctuary hubs across 20-tick QuickJS verification.
 */
export function createPveDryRunWorld(
  wisherId: string,
  matchSeed: number,
  options?: PveDryRunWorldOptions,
): WorldState {
  const missionId = normalizeCampaignMissionId(options?.missionId ?? DEFAULT_CAMPAIGN_MISSION_ID);
  const mission = getCampaignMission(missionId);
  const bossArchetypeId = resolveDryRunArchetype(options?.bossId ?? mission.bossId, 'warden_crag');
  const bossDef = getEnemyArchetype(bossArchetypeId);
  const rawPhase = Math.max(1, Math.min(3, Math.trunc(options?.bossPhase ?? 2)));
  const bossPhase: 1 | 2 | 3 = rawPhase === 1 ? 1 : rawPhase === 3 ? 3 : 2;
  const requestedStyle = options?.stageStyle ?? 'arena';
  const scrollSpec = getPveScrollStage(mission.id);
  const isSixBridgesOrScroll =
    requestedStyle === 'belt_scroll' ||
    (options?.stageStyle === undefined && scrollSpec?.biomeTheme === 'six_bridges');

  const world = createWorld({
    matchId: 'dry_run_pve_match',
    matchSeed,
    mapId: mission.mapId,
    matchMode: mission.isSideQuest ? 'pve_side_quest' : 'pve_campaign',
    phase: 'ROUND_ACTIVE',
    round: 1,
    totalRounds: 5,
    phaseTimeLeftSec: 55,
    wisherId,
  });

  const pve = createPveRuntimeState(mission.id, {
    activeRelicIds: [],
    completedChapters: [],
    completedSideQuests: [],
    discoveredSecrets: [],
    campaignElapsedSec: 90,
    returnChapterAfterSideQuest: null,
  });
  const totalWaves = Math.max(1, mission.waves.length);

  if (requestedStyle === 'walkable_town') {
    const town = getWalkableTownStage(resolveDryRunTownId(options?.townId));
    pve.stageStyle = 'walkable_town';
    pve.currentTownId = town.townId;
    pve.scrollBounds = {
      minX: 0,
      maxX: town.stageWidth,
      locked: false,
      goArrow: false,
      zoneIndex: 0,
      totalZones: town.zones.length,
    };
    pve.scrollZoneIndex = 0;
    pve.scrollZoneActive = false;
  } else if (isSixBridgesOrScroll && scrollSpec) {
    const activeZone = scrollSpec.zones[0];
    pve.stageStyle = 'belt_scroll';
    pve.scrollBounds = {
      minX: activeZone?.lockMinX ?? 0,
      maxX: activeZone?.lockMaxX ?? Math.min(scrollSpec.stageWidth, 1600),
      locked: false,
      goArrow: false,
      zoneIndex: 0,
      totalZones: Math.max(1, scrollSpec.zones.length),
    };
    pve.scrollZoneIndex = 0;
    pve.scrollZoneActive = true;
  } else {
    pve.stageStyle = 'arena';
    pve.scrollBounds = null;
    pve.scrollZoneIndex = Math.max(0, totalWaves - 1);
    pve.scrollZoneActive = false;
  }

  pve.waveIndex = totalWaves;
  pve.totalWaves = totalWaves;
  pve.waveElapsedSec = 12;
  pve.waveKind = 'boss_battle';
  pve.waveObjectiveLabel = `Defeat ${bossDef.name}`;
  pve.waveObjectiveLabelZh = `击败 ${bossDef.nameZh}`;
  pve.waveObjectiveProgress = 0;
  pve.waveObjectiveTarget = 1;
  pve.beaconX = 0;
  pve.beaconY = 0;
  pve.enemiesDefeatedTotal = 8;
  pve.enemiesDefeatedInWave = 2;
  pve.nextEnemySeq = 10;
  pve.dialogueLines = [];
  pve.bossMutatorRequestedCount = 1;
  pve.awakenedPhase3Triggered = bossPhase >= 3;
  world.pve = pve;

  const isBossWisher = wisherId.startsWith('boss_');
  const hero0Id = isBossWisher ? 'p_hero_1' : wisherId;
  const bossActorId = isBossWisher ? wisherId : 'e_boss_1';
  const hero0Fighter = resolveDryRunFighter(options?.fighterIds?.[0], 0);
  const hero1Fighter = resolveDryRunFighter(options?.fighterIds?.[1], 1);
  const minion0Kind = resolveDryRunArchetype(options?.enemyArchetypeIds?.[0], 'ironpaw_raider');
  const minion1Kind = resolveDryRunArchetype(options?.enemyArchetypeIds?.[1], 'ironpaw_raider');
  const minion0Def = getEnemyArchetype(minion0Kind);
  const minion1Def = getEnemyArchetype(minion1Kind);

  world.players.push(
    createPlayerState({
      id: hero0Id,
      name: 'Hero 1',
      fighterId: hero0Fighter,
      stocks: DEFAULT_ROUND_STOCKS,
      isBot: true,
      isHost: true,
      joinedOrder: 0,
      team: 'heroes',
      role: 'hero',
      hp: 260,
      maxHp: 260,
    }),
    createPlayerState({
      id: 'p_hero_2',
      name: 'Hero 2',
      fighterId: hero1Fighter,
      stocks: DEFAULT_ROUND_STOCKS,
      isBot: true,
      joinedOrder: 1,
      team: 'heroes',
      role: 'hero',
      hp: 260,
      maxHp: 260,
    }),
    createPlayerState({
      id: 'e_minion_1',
      name: `${minion0Def.name} 1`,
      fighterId: minion0Def.baseFighterId,
      stocks: 1,
      isBot: true,
      joinedOrder: 2,
      team: 'enemies',
      role: minion0Def.defaultRole === 'boss' ? 'elite' : minion0Def.defaultRole,
      enemyKind: minion0Kind,
      hp: Math.max(110, minion0Def.baseHp),
      maxHp: Math.max(110, minion0Def.baseHp),
      scale: minion0Def.scale,
      weightMult: minion0Def.weightMult,
    }),
    createPlayerState({
      id: 'e_minion_2',
      name: `${minion1Def.name} 2`,
      fighterId: minion1Def.baseFighterId,
      stocks: 1,
      isBot: true,
      joinedOrder: 3,
      team: 'enemies',
      role: minion1Def.defaultRole === 'boss' ? 'elite' : minion1Def.defaultRole,
      enemyKind: minion1Kind,
      hp: Math.max(110, minion1Def.baseHp),
      maxHp: Math.max(110, minion1Def.baseHp),
      scale: minion1Def.scale,
      weightMult: minion1Def.weightMult,
    }),
  );

  const bossPlayer = createPlayerState({
    id: bossActorId,
    name: bossDef.name,
    fighterId: bossDef.baseFighterId,
    stocks: 1,
    isBot: true,
    joinedOrder: 4,
    team: 'enemies',
    role: 'boss',
    enemyKind: bossArchetypeId,
    hp: Math.round(bossDef.baseHp * 0.65),
    maxHp: bossDef.baseHp,
    scale: bossDef.scale,
    weightMult: bossDef.weightMult,
  });
  bossPlayer.bossPhase = bossPhase;
  bossPlayer.bossEnraged = bossPhase >= 2;
  world.players.push(bossPlayer);

  for (const player of world.players) {
    if (player.team === 'heroes') {
      ensureHeroProgress(pve, player.id);
      syncHeroCombatStats(world, player, { refillHp: true, refillMana: true });
    }
  }

  resetCombatantsOnStage(world);
  return world;
}
