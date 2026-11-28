import {
  ANNOUNCE_MAX_LEN,
  MAX_ACTIVE_COMBATANTS,
  getCampaignMission,
  getDifficultyPreset,
  getEnemyArchetype,
  sanitizeText,
} from '@monkeys-law/shared';
import type { FighterId } from '@monkeys-law/shared';
import { pushCoalescedShake } from '../combat.js';
import { clearPlayerTransientInputs, type WorldState } from '../world.js';
import { emitBossBanterIfEligible } from './bossBehaviors.js';
import { cleanupPveEnemyHazards, getActiveHeroPlayers } from './campaignState.js';
import { emitStoryDialogueBubbles, startMissionCutsceneTrigger } from './cutsceneRunner.js';
import { prepareBeltScrollWaveIntro, startBeltScrollWave } from './scrollZoneHazards.js';
import { activateScrollZone } from './scrollZones.js';
import {
  computeWaveObjectiveTarget,
  countWaveQueuedEnemies,
  drainPendingWaveSpawns,
  setupBeaconHoldoutZone,
  spawnCorruptedCrystals,
  spawnPveActor,
} from './spawner.js';

/**
 * Pre-populates the upcoming PvE wave's index and objective metadata when entering `ROUND_INTRO`,
 * without spawning enemies or modifying active wave counters until `startPveWave` runs.
 */
export function preparePveWaveIntro(world: WorldState, waveIndex: number): void {
  const pve = world.pve;
  if (!pve) {
    return;
  }
  if (prepareBeltScrollWaveIntro(world, waveIndex)) {
    return;
  }
  const mission = getCampaignMission(pve.missionId);
  const waveDef = mission.waves[waveIndex - 1];
  if (!waveDef) {
    return;
  }

  const heroes = getActiveHeroPlayers(world);
  const totalQueuedEnemies = countWaveQueuedEnemies(
    pve.missionId,
    waveIndex,
    waveDef,
    world.difficulty,
    heroes.length,
  );

  pve.waveIndex = waveIndex;
  pve.waveElapsedSec = 0;
  pve.waveKind = waveDef.kind;
  pve.waveObjectiveLabel = waveDef.label;
  pve.waveObjectiveLabelZh = waveDef.labelZh;
  pve.waveObjectiveTarget = computeWaveObjectiveTarget(waveDef, totalQueuedEnemies);
  pve.waveObjectiveProgress = 0;
  pve.waveTimeLeftSec = null;
  delete pve.waveFocusX;
  delete pve.waveFocusY;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p) {
      clearPlayerTransientInputs(p);
    }
  }
}

/**
 * Starts the 1-based PvE wave (`waveIndex` in `1..mission.waves.length`),
 * spawning enemies/crystals/beacons/couriers, activating side objectives, and emitting audio.
 */
export function startPveWave(world: WorldState, waveIndex: number): void {
  const pve = world.pve;
  if (!pve) {
    return;
  }
  if (startBeltScrollWave(world, waveIndex, activateScrollZone)) {
    return;
  }
  const mission = getCampaignMission(pve.missionId);
  const waveDef = mission.waves[waveIndex - 1];
  if (!waveDef) {
    return;
  }

  const preset = getDifficultyPreset(world.difficulty);

  // Clean up prior wave's enemies, non-allied couriers, enemy hazards, corrupted crystals & beacon zones
  cleanupPveEnemyHazards(world);
  for (let i = world.players.length - 1; i >= 0; i--) {
    const p = world.players[i];
    if (!p) continue;
    if (p.team === 'enemies') {
      world.players.splice(i, 1);
      world.telemetry.byPlayer.delete(p.id);
    } else if (p.team === 'neutral' && p.role === 'courier') {
      world.players.splice(i, 1);
      world.telemetry.byPlayer.delete(p.id);
      pve.mercyCourierId = null;
    } else {
      clearPlayerTransientInputs(p);
    }
  }
  for (let i = world.arena.props.length - 1; i >= 0; i--) {
    if (world.arena.props[i]?.corrupted) {
      world.arena.props.splice(i, 1);
    }
  }
  for (let i = world.zones.length - 1; i >= 0; i--) {
    if (world.zones[i]?.tag === 'pve_beacon') {
      world.zones.splice(i, 1);
    }
  }

  pve.waveIndex = waveIndex;
  pve.waveElapsedSec = 0;
  pve.waveKind = waveDef.kind;
  pve.waveObjectiveLabel = waveDef.label;
  pve.waveObjectiveLabelZh = waveDef.labelZh;
  pve.waveObjectiveProgress = 0;
  pve.waveTimeLeftSec = null;
  delete pve.waveFocusX;
  delete pve.waveFocusY;
  pve.waveWeaponRain = waveDef.weaponRain === true;
  pve.waveWeaponRainTimer = 1.5;
  pve.beaconZoneId = null;
  pve.corruptedCrystalIds = [];
  pve.pendingSpawns = [];
  pve.enemiesDefeatedInWave = 0;
  pve.waveClearedThisTick = false;
  pve.allHeroesWipedThisTick = false;

  // Build deterministic wave spawn queue
  const heroes = getActiveHeroPlayers(world);
  const heroFighters: FighterId[] =
    heroes.length > 0 ? heroes.map((h) => h.fighterId) : ['bramble'];
  let mirrorCursor = 0;
  let totalQueuedEnemies = 0;

  // For full-squad dark reflection duel (sq_shadow_mirror W3), clone every hero's fighterId
  if (waveDef.mirrorHeroSquad && pve.missionId === 'sq_shadow_mirror' && waveIndex === 3) {
    for (let hi = 0; hi < heroes.length; hi++) {
      const h = heroes[hi]!;
      const role = hi === 0 ? 'boss' : 'elite';
      pve.pendingSpawns.push({
        archetypeId: 'dark_clone',
        role,
        side: hi === 0 ? 0 : hi % 2 === 1 ? -1 : 1,
        delayRemainingSec: hi * 0.4,
        mirrorFighterId: h.fighterId,
        customName: `Dark ${h.name}`.slice(0, 24),
      });
      totalQueuedEnemies += 1;
    }
  } else {
    const effectiveBossId =
      (pve.epochState.cycle === 'chronicle_2' ? mission.cycle2Override?.bossId : undefined) ??
      mission.bossId;
    for (const spawnEntry of waveDef.spawns) {
      const adjustedCount =
        spawnEntry.role === 'minion'
          ? Math.max(1, spawnEntry.count + preset.pve.waveSizeBonus)
          : spawnEntry.count;
      const archetypeId =
        spawnEntry.role === 'boss' &&
        (waveDef.kind === 'boss_battle' || spawnEntry.archetypeId === mission.bossId)
          ? effectiveBossId
          : spawnEntry.archetypeId;
      for (let c = 0; c < adjustedCount; c++) {
        const isMirrorClone = waveDef.mirrorHeroSquad && archetypeId === 'dark_clone';
        const mirroredFighter = isMirrorClone
          ? heroFighters[mirrorCursor++ % heroFighters.length]
          : undefined;
        pve.pendingSpawns.push({
          archetypeId,
          role: spawnEntry.role,
          side: spawnEntry.side ?? 0,
          delayRemainingSec: spawnEntry.delaySec ?? 0,
          ...(mirroredFighter !== undefined ? { mirrorFighterId: mirroredFighter } : {}),
        });
        totalQueuedEnemies += 1;
      }
    }
  }

  // Spawn all immediate enemies right away (respecting MAX_ACTIVE_COMBATANTS)
  drainPendingWaveSpawns(world, 0);

  // Encounter-specific objective initialization
  let spawnedCrystalCount: number | undefined;
  switch (waveDef.kind) {
    case 'crystal_purge': {
      pve.corruptedCrystalIds = spawnCorruptedCrystals(world, waveDef.objectiveTarget);
      spawnedCrystalCount = pve.corruptedCrystalIds.length;
      const firstCrystal = world.arena.props.find((pr) => pr.id === pve.corruptedCrystalIds[0]);
      if (firstCrystal) {
        pve.waveFocusX = firstCrystal.x;
        pve.waveFocusY = firstCrystal.y;
      }
      break;
    }
    case 'beacon_holdout': {
      setupBeaconHoldoutZone(world);
      break;
    }
    case 'mimic_hunt': {
      const mimic = world.players.find((p) => p.enemyKind === 'treasure_mimic');
      if (mimic) {
        pve.waveFocusX = mimic.x;
        pve.waveFocusY = mimic.y;
      }
      break;
    }
    case 'boss_battle': {
      const boss = world.players.find((p) => p.role === 'boss');
      if (boss) {
        pve.waveFocusX = boss.x;
        pve.waveFocusY = boss.y;
        emitBossBanterIfEligible(world, 'intro', { boss });
      }
      break;
    }
    default:
      break;
  }
  pve.waveObjectiveTarget = computeWaveObjectiveTarget(
    waveDef,
    totalQueuedEnemies,
    spawnedCrystalCount,
  );

  // Optional Wandering Peach Courier spawn (Easter Egg #4: Mercy for the Peach Courier)
  if (
    waveDef.spawnMercyCourier &&
    !pve.discoveredSecrets.includes('easter_mercy_courier') &&
    !pve.mercyCourierAllied &&
    world.players.length < MAX_ACTIVE_COMBATANTS
  ) {
    const courier = spawnPveActor(world, {
      archetypeId: 'peach_courier',
      role: 'courier',
      side: 1,
      delayRemainingSec: 0,
    });
    if (courier) {
      pve.mercyCourierId = courier.id;
      pve.mercyCourierDamaged = false;
      pve.mercyCourierTimerSec = 0;
    }
  }

  // Optional Wave Boss Mutator request (Ch 6 W2/W4, Ch 8 W5, sq_monkey_archive W1/W2/W3)
  if (waveDef.triggerBossMutator) {
    const count = Math.max(1, waveDef.mutatorCount ?? 1);
    const bossDef = getEnemyArchetype(mission.bossId);
    for (let m = 0; m < count; m++) {
      pve.bossMutatorRequestedCount += 1;
      pve.pendingEffects.push({
        type: 'PVE_BOSS_MUTATOR_REQUESTED',
        bossId: mission.bossId,
        bossName: bossDef.name,
      });
    }
  }

  // Optional Per-Chapter Side Objective activation
  if (mission.sideObjective && mission.sideObjective.waveIndex === waveIndex) {
    const so = mission.sideObjective;
    pve.sideObjective = {
      id: so.id,
      kind: so.kind,
      waveIndex: so.waveIndex,
      title: so.title,
      titleZh: so.titleZh,
      progress: so.kind === 'beacon_integrity' ? 100 : 0,
      target: so.target,
      status: 'active',
      elapsedSec: 0,
      ...(so.timeLimitSec !== undefined ? { timeLimitSec: so.timeLimitSec } : {}),
      bonusUltCharge: so.bonusUltCharge,
      waveHeroStockLosses: 0,
    };
  }

  // M0 F5 non-blocking wave intro dialogue & StageBeat triggers
  if (waveDef.introDialogue) {
    emitStoryDialogueBubbles(world, waveDef.introDialogue, 'narrator');
  }
  if (waveIndex === 1) {
    startMissionCutsceneTrigger(world, 'stage_enter');
  }

  // Wave / Boss announcement sensory cues
  if (waveDef.kind === 'boss_battle') {
    startMissionCutsceneTrigger(world, 'boss_intro');
    world.events.push(
      { k: 'sfx', id: 'gong' },
      { k: 'voice', id: 'announce_boss_warning' },
      {
        k: 'announce',
        text: sanitizeText(`BOSS WARNING: ${waveDef.label}`, ANNOUNCE_MAX_LEN),
        textZh: sanitizeText(`首领来袭：${waveDef.labelZh}`, ANNOUNCE_MAX_LEN),
        tone: 'warning',
        icon: '👑',
        voiceId: 'announce_boss_warning',
      },
    );
    pushCoalescedShake(world, 0.55, 240);
  } else {
    startMissionCutsceneTrigger(world, 'wave_intro');
    world.events.push(
      { k: 'sfx', id: 'event_alert' },
      { k: 'voice', id: 'announce_wave_start' },
      {
        k: 'announce',
        text: sanitizeText(
          `WAVE ${waveIndex}/${pve.totalWaves}: ${waveDef.label}`,
          ANNOUNCE_MAX_LEN,
        ),
        textZh: sanitizeText(
          `第 ${waveIndex}/${pve.totalWaves} 波：${waveDef.labelZh}`,
          ANNOUNCE_MAX_LEN,
        ),
        tone: 'hype',
        icon: '⚔️',
        voiceId: 'announce_wave_start',
      },
    );
  }
}
