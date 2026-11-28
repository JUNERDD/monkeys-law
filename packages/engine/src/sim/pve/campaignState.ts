import {
  MAX_PVE_HERO_STOCKS,
  PVE_WORLD_MAP_NODES,
  clamp,
  computeSquadRelicBonuses,
  createInitialEpochState,
  getCampaignMission,
  getDifficultyPreset,
  getInitialUnlockedMapNodeIds,
  getPveScrollStage,
  type AllTownNpcId,
  type CampaignMissionId,
  type CampaignRelicId,
  type ConservedEpochState,
  type CrossroadsWaveTwist,
  type EasterEggId,
  type ForgedPveGear,
  type HeroPveProgress,
  type MainChapterId,
  type PackedPveBountyProgress,
  type PveBountyId,
  type PveCurioOfferId,
  type PveTownBuffId,
  type PveTownId,
  type PveWorldMapNodeId,
  type SideQuestId,
} from '@monkeys-law/shared';
import { findSafeSpawnPoint } from '../maps.js';
import {
  isPveSquadHero,
  recomputeAllModifiers,
  resetPlayerTransientCombatState,
  type PlayerState,
  type PveWorldRuntimeState,
  type WorldState,
} from '../world.js';
import { placeHeroesOnBeltScrollRoad } from './beltScroll.js';
import { spawnMissionAllyIfConfigured } from './enemyRigState.js';
import { cloneBountyProgress } from './pveTownBuffsAndBounties.js';
import { cloneHeroProgress, ensureHeroProgress, syncHeroCombatStats } from './rpgStats.js';

export const REVIVE_RING_RADIUS = 96;
export const ORACLE_PROXIMITY_RADIUS = 88;
export const MERCY_COURIER_DURATION_SEC = 12;
export const MERCY_COURIER_DROP_INTERVAL_SEC = 10;

export interface PersistentCampaignProgress {
  readonly activeRelicIds: readonly CampaignRelicId[];
  readonly completedChapters: readonly MainChapterId[];
  readonly completedSideQuests: readonly SideQuestId[];
  readonly discoveredSecrets: readonly EasterEggId[];
  readonly campaignElapsedSec: number;
  readonly returnChapterAfterSideQuest: MainChapterId | null;
  readonly currentNodeId?: PveWorldMapNodeId;
  readonly unlockedNodeIds?: readonly PveWorldMapNodeId[];
  readonly completedNodeIds?: readonly PveWorldMapNodeId[];
  readonly partyGold?: number;
  readonly heroProgress?: Readonly<Record<string, HeroPveProgress>>;
  readonly forgedGear?: readonly ForgedPveGear[];
  readonly pendingWaveTwist?: CrossroadsWaveTwist;
  readonly chronicleEvents?: readonly string[];
  readonly currentTownId?: PveTownId | null;
  readonly talkedNpcIds?: readonly AllTownNpcId[];
  readonly activeTownBuff?: PveTownBuffId | null;
  readonly activeBounties?: readonly PackedPveBountyProgress[];
  readonly completedBountyIds?: readonly PveBountyId[];
  readonly purchasedCurioIds?: readonly PveCurioOfferId[];
  readonly epochState?: ConservedEpochState;
}

export function getActiveHeroPlayers(world: WorldState): PlayerState[] {
  return world.players.filter((p) => isPveSquadHero(p) && p.lifecycle !== 'SPECTATOR_QUEUED');
}

export function findWorldMapNodeForMission(missionId: CampaignMissionId): PveWorldMapNodeId {
  const match = PVE_WORLD_MAP_NODES.find((n) => n.missionId === missionId);
  return match ? match.id : 'node_ch1_keep';
}

/**
 * Removes lingering enemy-owned projectiles, traps, zones, and enemy-ignited barrels so
 * Wave N hazards never bleed into Wave N+1 or intermission phases.
 */
export function cleanupPveEnemyHazards(world: WorldState): void {
  for (let i = world.entities.length - 1; i >= 0; i--) {
    const ent = world.entities[i];
    if (!ent) continue;
    if (ent.ownerTeam === 'enemies' || ent.ownerPlayerId?.startsWith('pve_')) {
      world.entities.splice(i, 1);
    }
  }
  for (let i = world.zones.length - 1; i >= 0; i--) {
    const z = world.zones[i];
    if (!z) continue;
    if (z.ownerTeam === 'enemies' || z.ownerPlayerId?.startsWith('pve_')) {
      world.zones.splice(i, 1);
    }
  }
  for (let i = world.arena.props.length - 1; i >= 0; i--) {
    const prop = world.arena.props[i];
    if (!prop) continue;
    if (prop.kind === 'barrel' && prop.state === 'ignited' && prop.lastHitTeam === 'enemies') {
      world.arena.props.splice(i, 1);
    }
  }
}

export function isTrueEndingEligible(
  completedSideQuests: readonly SideQuestId[],
  discoveredSecrets: readonly EasterEggId[],
): boolean {
  return completedSideQuests.length >= 1 || discoveredSecrets.length >= 2;
}

export function createPveRuntimeState(
  missionId: CampaignMissionId,
  persistent: PersistentCampaignProgress,
): PveWorldRuntimeState {
  const mission = getCampaignMission(missionId);
  const baseEpoch = persistent.epochState ?? createInitialEpochState();
  const epochState: ConservedEpochState = {
    ...baseEpoch,
    oracleRememberedHeroIds: [...baseEpoch.oracleRememberedHeroIds],
    plantedSeals: [...baseEpoch.plantedSeals],
    blindSpotFlags: [...baseEpoch.blindSpotFlags],
    awakenedFighterIds: [...baseEpoch.awakenedFighterIds],
    unlockedChallengerIds: [...baseEpoch.unlockedChallengerIds],
    realmVeilIntegrity: { ...baseEpoch.realmVeilIntegrity },
  };
  const c2 = epochState.cycle === 'chronicle_2' ? mission.cycle2Override : undefined;
  const activeRelicIds = [...persistent.activeRelicIds];
  const completedChapters = [...persistent.completedChapters];
  const completedSideQuests = [...persistent.completedSideQuests];
  const discoveredSecrets = [...persistent.discoveredSecrets];
  const relicBonuses = computeSquadRelicBonuses(activeRelicIds);
  const trueEndingUnlocked = isTrueEndingEligible(completedSideQuests, discoveredSecrets);

  const scrollSpec = getPveScrollStage(mission.id) ?? null;
  const isBelt = scrollSpec !== null;
  const totalWaves = scrollSpec ? scrollSpec.zones.length : mission.waves.length;

  const heroProgress: Record<string, HeroPveProgress> = {};
  if (persistent.heroProgress) {
    for (const [pid, prog] of Object.entries(persistent.heroProgress)) {
      heroProgress[pid] = cloneHeroProgress(prog);
    }
  }
  const briefingSource = c2?.storyBriefing ?? mission.storyBriefing;

  return {
    missionId: mission.id,
    isSideQuest: mission.isSideQuest,
    chapterNumber: mission.chapterNumber,
    chapterTitle: c2?.title ?? mission.title,
    chapterTitleZh: c2?.titleZh ?? mission.titleZh,
    waveIndex: 0,
    totalWaves,
    waveElapsedSec: 0,
    waveKind: mission.waves[0]?.kind ?? 'elimination',
    waveObjectiveLabel: mission.waves[0]?.label ?? mission.title,
    waveObjectiveLabelZh: mission.waves[0]?.labelZh ?? mission.titleZh,
    waveObjectiveProgress: 0,
    waveObjectiveTarget: Math.max(1, mission.waves[0]?.objectiveTarget ?? 1),
    waveTimeLeftSec: null,
    waveWeaponRain: false,
    waveWeaponRainTimer: 0,
    beaconIntegrity: 100,
    beaconX: 0,
    beaconY: 180,
    beaconZoneId: null,
    corruptedCrystalIds: [],
    pendingSpawns: [],
    enemiesDefeatedTotal: 0,
    enemiesDefeatedInWave: 0,
    nextEnemySeq: 1,
    sideObjective: null,
    dialogueLines: briefingSource.map((line) => ({ ...line })),
    dialogueIndex: 0,
    storySource: 'fallback',
    activeRelicIds,
    relicBonuses,
    relicChoices: [],
    relicPickedId: null,
    completedChapters,
    completedSideQuests,
    unlockedSideQuestId: null,
    discoveredSecrets,
    trueEndingUnlocked,
    campaignElapsedSec: Math.max(0, persistent.campaignElapsedSec),
    nextMissionId: mission.isSideQuest
      ? persistent.returnChapterAfterSideQuest
      : (mission.nextChapterId ?? null),
    returnChapterAfterSideQuest: persistent.returnChapterAfterSideQuest,
    oracleProphecy: null,
    arcadeTriadBroken: [],
    goldenPawTriggered: false,
    arcadeGhostTriggered: false,
    tearoomTriggered: false,
    oracleTriggered: false,
    mercyCourierId: null,
    mercyCourierDamaged: false,
    mercyCourierTimerSec: 0,
    mercyCourierAllied: false,
    mercyCourierDropTimerSec: 0,
    bossMutatorRequestedCount: 0,
    awakenedPhase3Triggered: false,
    waveClearedThisTick: false,
    allHeroesWipedThisTick: false,
    stageStyle: isBelt ? 'belt_scroll' : 'arena',
    scrollBounds: scrollSpec
      ? {
          minX: 0,
          maxX: scrollSpec.zones[0]?.lockMaxX ?? scrollSpec.stageWidth,
          locked: false,
          goArrow: true,
          zoneIndex: 0,
          totalZones: scrollSpec.zones.length,
        }
      : null,
    scrollStageWidth: scrollSpec ? scrollSpec.stageWidth : 0,
    scrollZoneIndex: 0,
    scrollZoneActive: false,
    scrollZoneClearedFlags: scrollSpec ? scrollSpec.zones.map(() => false) : [],
    scrollZonePropsSpawnedFlags: scrollSpec ? scrollSpec.zones.map((_, idx) => idx < 2) : [],
    scrollPropSeq:
      (scrollSpec?.zones[0]?.props.length ?? 0) + (scrollSpec?.zones[1]?.props.length ?? 0) + 1,
    scrollZoneElapsedSec: 0,
    scrollZoneTriggeredReinforcements: [],
    scrollZoneHoldoutRemainingSec: 0,
    scrollZoneCampCompleted: false,
    scrollZoneHazardTimer: 3.5,
    currentNodeId: persistent.currentNodeId ?? findWorldMapNodeForMission(mission.id),
    unlockedNodeIds:
      persistent.unlockedNodeIds && persistent.unlockedNodeIds.length > 0
        ? [...persistent.unlockedNodeIds]
        : [...getInitialUnlockedMapNodeIds()],
    completedNodeIds: persistent.completedNodeIds ? [...persistent.completedNodeIds] : [],
    partyGold: Math.max(0, Math.trunc(persistent.partyGold ?? 0)),
    heroProgress,
    forgedGear: persistent.forgedGear ? persistent.forgedGear.map((g) => ({ ...g })) : [],
    crossroads: null,
    crossroadsForgingTicks: 0,
    pendingWaveTwist: persistent.pendingWaveTwist ?? 'none',
    currentTownId: persistent.currentTownId ?? null,
    talkedNpcIds: persistent.talkedNpcIds ? [...persistent.talkedNpcIds] : [],
    activeTownBuff: persistent.activeTownBuff ?? null,
    activeBounties: persistent.activeBounties
      ? persistent.activeBounties.slice(0, 4).map(cloneBountyProgress)
      : [],
    completedBountyIds: persistent.completedBountyIds ? [...persistent.completedBountyIds] : [],
    purchasedCurioIds: persistent.purchasedCurioIds ? [...persistent.purchasedCurioIds] : [],
    bossBanterSentKeys: [],
    rangedHitsLanded: 0,
    totalHitsLanded: 0,
    maxSquadCombo: 0,
    heroesDownedCount: 0,
    chronicleEvents: persistent.chronicleEvents ? [...persistent.chronicleEvents] : [],
    epochState,
    activeCutscene: null,
    playedCutsceneIds: [],
    committedStageTransforms: [],
    ch20ClashLockTriggered: false,
    ch20ClashLockCompleted: false,
    walkableTown: null,
    pendingEffects: [],
  };
}

export function setupPveHeroesForMission(
  world: WorldState,
  opts: { readonly resetUlt?: boolean } = {},
): void {
  const pve = world.pve;
  if (!pve) {
    return;
  }

  for (let i = world.players.length - 1; i >= 0; i--) {
    const p = world.players[i];
    if (p && (p.team === 'enemies' || p.team === 'neutral' || p.enemyKind !== undefined)) {
      world.players.splice(i, 1);
      world.telemetry.byPlayer.delete(p.id);
    }
  }

  const preset = getDifficultyPreset(world.difficulty);
  const baseStocks = Math.max(1, world.roundStocks + preset.pve.heroStockDelta);
  const effectiveStocks = clamp(baseStocks + pve.relicBonuses.extraStocks, 1, MAX_PVE_HERO_STOCKS);

  const heroes = world.players.filter((p) => p.lifecycle !== 'SPECTATOR_QUEUED');
  for (let i = 0; i < heroes.length; i++) {
    const hero = heroes[i]!;
    hero.team = 'heroes';
    hero.role = hero.isBot ? 'ally' : 'hero';
    delete hero.enemyKind;
    hero.bossPhase = 1;
    hero.bossEnraged = false;
    hero.scale = 1;
    hero.weightMult = 1;
    hero.pveDamageMult = 1;
    hero.pveCooldownMult = 1;
    hero.pveSpeedMult = 1;
    resetPlayerTransientCombatState(hero, {
      resetStocksTo: effectiveStocks,
      resetUltimateCharge: opts.resetUlt ?? true,
    });
    ensureHeroProgress(pve, hero.id);
    syncHeroCombatStats(world, hero, { refillHp: true, refillMana: true });

    if (pve.stageStyle !== 'belt_scroll') {
      const spawn = findSafeSpawnPoint(world, i, Math.max(1, heroes.length), hero.radius, 0);
      hero.lifecycle = 'ALIVE';
      hero.x = spawn.x;
      hero.y = spawn.y;
      hero.z = 0;
      hero.grounded = spawn.platformId !== null;
      hero.standingPlatformId = spawn.platformId;
      hero.facing = spawn.x > 0 ? -1 : 1;
      hero.aimX = hero.facing;
      hero.aimY = 0;
    } else {
      hero.lifecycle = 'ALIVE';
    }
    hero.roundScoreDelta = 0;
    hero.roundKoCount = 0;
  }

  if (pve.stageStyle === 'belt_scroll') {
    placeHeroesOnBeltScrollRoad(world);
  }
  spawnMissionAllyIfConfigured(world);

  recomputeAllModifiers(world);
}
