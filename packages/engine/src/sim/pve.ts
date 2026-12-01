export {
  MERCY_COURIER_DROP_INTERVAL_SEC,
  MERCY_COURIER_DURATION_SEC,
  ORACLE_PROXIMITY_RADIUS,
  REVIVE_RING_RADIUS,
  cleanupPveEnemyHazards,
  createPveRuntimeState,
  findWorldMapNodeForMission,
  getActiveHeroPlayers,
  isTrueEndingEligible,
  setupPveHeroesForMission,
  type PersistentCampaignProgress,
} from './pve/campaignState.js';
export {
  BELT_AOE_Z_TOLERANCE,
  BELT_MELEE_Z_TOLERANCE,
  hasBeltScrollStage,
  isBeltScrollWorld,
  isMainChapterBeltScroll,
  isWithinZLane,
  placeHeroesOnBeltScrollRoad,
  populateBeltScrollStage,
} from './pve/beltScroll.js';
export {
  emitStoryDialogueBubbles,
  skipActiveStageCutscene,
  startMissionCutsceneTrigger,
  stepStageCutscene,
} from './pve/cutsceneRunner.js';
export {
  computeEnemyRigPartMask,
  computeSealAuraMask,
  spawnMissionAllyIfConfigured,
  syncEnemyVisualRigState,
  syncHeroAwakeningState,
} from './pve/enemyRigState.js';
export {
  interactTownProp,
  populateWalkableTownStage,
  resolveTownCycleLayer,
  setTownMoveIntent,
  stepWalkableTown,
  type TownPropInteractionResult,
} from './pve/walkableTownEngine.js';
export { activateScrollZone, stepBeltScrollZones } from './pve/scrollZones.js';
export { triggerWayfarerCampEncounter } from './pve/scrollZoneMechanics.js';
export {
  HERO_BASE_MAX_HP,
  HERO_HP_PER_DEF,
  HERO_MAX_MANA,
  HERO_MAX_POCKET_CONSUMABLES,
  cloneHeroProgress,
  computeEffectiveHeroBuild,
  computeHeroAgiSpeedMult,
  computeHeroCritChance,
  computeHeroMagDamageMult,
  computeHeroManaRegenPerSec,
  computeHeroMaxHp,
  computeHeroStrDamageMult,
  createDefaultHeroProgress,
  ensureHeroProgress,
  getHeroEffectiveBuild,
  grantHeroXp,
  syncHeroCombatStats,
  xpRequiredForLevel,
} from './pve/rpgStats.js';
export {
  TITAN_MODE_TICKS,
  activateTitanMode,
  collectPveLootEntity,
  dropBossLootFountain,
  dropChestLoot,
  dropEnemyDefeatLoot,
  fireCatapultBoulder,
  mountPveMountEntity,
  spawnPveLootEntity,
  spawnPveMountEntity,
  tryAutoSaveWithPotion,
  tryUsePocketConsumable,
} from './pve/lootAndMounts.js';
export {
  grantManaOnMeleeHit,
  stepHeroManaAndTitan,
  triggerPveHeroMagic,
  type HeroMagicSlot,
} from './pve/magicSystem.js';
export { stepSpiritCompanions, triggerScavengerOnEnemyKo } from './pve/spiritCompanions.js';
export { emitBossBanterIfEligible, stepBossChoreography } from './pve/bossBehaviors.js';
export { recordPveMissionComplete, rollChapterRelicChoices } from './pve/rewards.js';
export {
  clearActiveTownBuff,
  cloneBountyProgress,
  getTownBuffAttackDamageMult,
  getTownBuffGoldMult,
  getTownBuffManaRegenMult,
  getTownBuffMaxHpMult,
  getTownBuffMoveSpeedMult,
  recordBountyProgress,
  resolveMissionKingdomId,
} from './pve/pveTownBuffsAndBounties.js';
export { unlockEasterEgg } from './pve/easterEggs.js';
export { onPvePropDamaged, onPvePropDestroyed } from './pve/propHooks.js';
export { finalizePveEnemyDefeat } from './pve/enemyDefeat.js';
export {
  checkBossPhaseTransitions,
  handlePveBossRingOutBreak,
  tryTriggerCh20ClashLockHold,
} from './pve/bossLifecycle.js';
export {
  onPveHeroStockLoss,
  reviveDownedHero,
  reviveDownedHeroesOnWaveClear,
} from './pve/reviveSystem.js';
export { preparePveWaveIntro, startPveWave } from './pve/waveInit.js';
export { stepPveSimulation } from './pve/waveEncounters.js';
export { setupBeaconHoldoutZone, spawnCorruptedCrystals } from './pve/objectiveSpawner.js';
export { spawnPveActor } from './pve/spawner.js';
export {
  buildPackedAgentPveContext,
  createPveDmRuntimeState,
  packPveDmSummary,
  resetDmWaveThreat,
  stepPveDmState,
  type CreatePveDmRuntimeOptions,
} from './pve/dmState.js';
export {
  executePveDmActionOnWorld,
  expireDmCurseWindowToFallback,
  openDmCurseWindow,
  type ExecutePveDmActionResult,
  type OpenDmCurseWindowInput,
  type PveDmActionRejectionReason,
} from './pve/dmExecutor.js';
