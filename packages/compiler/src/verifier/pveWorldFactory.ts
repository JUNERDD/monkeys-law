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
  getCampaignMission,
  getDefaultFighterForSlot,
  getEnemyArchetype,
  normalizeCampaignMissionId,
  type CampaignMissionId,
  type EnemyArchetypeId,
} from '@monkeys-law/shared';

export interface PveDryRunWorldOptions {
  readonly missionId?: CampaignMissionId;
  readonly bossId?: EnemyArchetypeId | string;
  readonly bossPhase?: number;
}

function resolveDryRunBossArchetype(rawBossId?: string): EnemyArchetypeId {
  if (rawBossId && (ENEMY_ARCHETYPE_IDS as readonly string[]).includes(rawBossId)) {
    return rawBossId as EnemyArchetypeId;
  }
  return 'warden_crag';
}

/**
 * Builds a deterministic PvE arena dry-run world (2 `heroes`, 2 `enemies` minions,
 * 1 `enemies` `boss`, and populated `world.pve` state) so PvE Boss Mutators and
 * Crossroads Bargain QuickJS mods execute realistically across 20 ticks.
 */
export function createPveDryRunWorld(
  wisherId: string,
  matchSeed: number,
  options?: PveDryRunWorldOptions,
): WorldState {
  const missionId = normalizeCampaignMissionId(options?.missionId ?? DEFAULT_CAMPAIGN_MISSION_ID);
  const mission = getCampaignMission(missionId);
  const bossArchetypeId = resolveDryRunBossArchetype(options?.bossId ?? mission.bossId);
  const bossDef = getEnemyArchetype(bossArchetypeId);
  const rawPhase = Math.max(1, Math.min(3, Math.trunc(options?.bossPhase ?? 2)));
  const bossPhase: 1 | 2 | 3 = rawPhase === 1 ? 1 : rawPhase === 3 ? 3 : 2;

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
  pve.stageStyle = 'arena';
  pve.scrollBounds = null;
  pve.scrollZoneIndex = Math.max(0, totalWaves - 1);
  pve.scrollZoneActive = false;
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

  world.players.push(
    createPlayerState({
      id: hero0Id,
      name: 'Hero 1',
      fighterId: getDefaultFighterForSlot(0),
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
      fighterId: getDefaultFighterForSlot(1),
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
      name: 'Ironpaw Raider 1',
      fighterId: 'bramble',
      stocks: 1,
      isBot: true,
      joinedOrder: 2,
      team: 'enemies',
      role: 'minion',
      enemyKind: 'ironpaw_raider',
      hp: 110,
      maxHp: 110,
    }),
    createPlayerState({
      id: 'e_minion_2',
      name: 'Ironpaw Raider 2',
      fighterId: 'zestlock',
      stocks: 1,
      isBot: true,
      joinedOrder: 3,
      team: 'enemies',
      role: 'minion',
      enemyKind: 'ironpaw_raider',
      hp: 110,
      maxHp: 110,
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
