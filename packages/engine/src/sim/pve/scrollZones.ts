import {
  ANNOUNCE_MAX_LEN,
  DT,
  MAX_ACTIVE_COMBATANTS,
  clamp,
  getCampaignMission,
  getDifficultyPreset,
  getPveScrollStage,
  sanitizeText,
} from '@monkeys-law/shared';
import { pushCoalescedShake } from '../combat/combatTypes.js';
import { isPveSquadHero, type WorldState } from '../world.js';
import { emitBossBanterIfEligible } from './bossBehaviors.js';
import { cleanupPveEnemyHazards } from './campaignState.js';
import { emitStoryDialogueBubbles, startMissionCutsceneTrigger } from './cutsceneRunner.js';
import { reviveDownedHeroesOnWaveClear } from './reviveSystem.js';
import {
  applyCrossroadsWaveTwistIfPending,
  formatScrollZoneObjective,
  spawnSingleZoneMinion,
  stepBeltZoneHazard,
} from './scrollZoneHazards.js';
import {
  awardOutpostDefenseClearBonus,
  countZoneTotalExpectedEnemies,
  stepOutpostDefenseTimer,
  stepZoneReinforcementWaves,
  triggerWayfarerCampEncounter,
} from './scrollZoneMechanics.js';
import { findScrollObjectiveProp } from './scrollZoneProps.js';
import { drainPendingWaveSpawns, spawnPveActor } from './spawner.js';

export { spawnSingleZoneMinion };

function squadReached(world: WorldState, fromX: number, toX: number): boolean {
  let humanAlive = false;
  let botInRange = false;
  for (const hero of world.players) {
    if (!isPveSquadHero(hero) || !hero.connected || hero.lifecycle !== 'ALIVE') continue;
    const inRange = hero.x >= fromX && hero.x <= toX;
    if (hero.isBot) botInRange ||= inRange;
    else {
      if (inRange) return true;
      humanAlive = true;
    }
  }
  return !humanAlive && botInRange;
}

export function activateScrollZone(world: WorldState, zoneIndex: number): void {
  const pve = world.pve;
  const bp = world.arena.beltPlane;
  if (!pve || !bp) {
    return;
  }
  const spec = getPveScrollStage(pve.missionId);
  const zone = spec?.zones[zoneIndex];
  if (!spec || !zone) {
    return;
  }

  pve.scrollZoneIndex = zoneIndex;
  pve.scrollZoneActive = true;
  pve.scrollZoneElapsedSec = 0;
  pve.scrollZoneTriggeredReinforcements = (zone.reinforcementWaves ?? []).map(() => false);
  pve.scrollZoneHoldoutRemainingSec =
    zone.kind === 'outpost_defense' ? Math.max(1, zone.holdoutSeconds ?? 18) : 0;
  pve.scrollZoneCampCompleted = false;
  pve.scrollZoneHazardTimer = 3.5;
  pve.waveIndex = zoneIndex + 1;
  world.round = pve.waveIndex;
  pve.enemiesDefeatedInWave = 0;
  pve.waveElapsedSec = 0;
  pve.waveKind =
    zone.kind === 'boss_arena'
      ? 'boss_battle'
      : zone.kind === 'outpost_defense'
        ? 'beacon_holdout'
        : 'elimination';
  pve.waveTimeLeftSec = zone.kind === 'outpost_defense' ? pve.scrollZoneHoldoutRemainingSec : null;
  const objLabels = formatScrollZoneObjective(zone.kind, zoneIndex, spec.zones.length);
  pve.waveObjectiveLabel = objLabels.label;
  pve.waveObjectiveLabelZh = objLabels.labelZh;
  pve.waveFocusX = zone.triggerX;
  pve.waveFocusY = bp.groundY;
  if (zone.kind === 'outpost_defense') {
    pve.beaconX = zone.triggerX;
    pve.beaconY = bp.groundY;
  }

  pve.scrollBounds = {
    minX: zone.lockMinX,
    maxX: zone.lockMaxX,
    locked: false,
    goArrow: false,
    zoneIndex,
    totalZones: spec.zones.length,
  };

  const mission = getCampaignMission(pve.missionId);
  const effectiveBossId =
    (pve.epochState.cycle === 'chronicle_2' ? mission.cycle2Override?.bossId : undefined) ??
    mission.bossId;
  const preset = getDifficultyPreset(world.difficulty);
  const laneMin = bp.minZ + 22;
  const laneMax = bp.maxZ - 22;
  const laneSpan = Math.max(20, laneMax - laneMin);
  for (const entry of zone.spawns) {
    const count =
      entry.role === 'minion' ? Math.max(1, entry.count + preset.pve.waveSizeBonus) : entry.count;
    const archetypeId =
      entry.role === 'boss' && (zone.kind === 'boss_arena' || entry.archetypeId === mission.bossId)
        ? effectiveBossId
        : entry.archetypeId;
    for (let c = 0; c < count; c++) {
      const frac =
        count > 1 ? (c + 0.15 + world.pveRng() * 0.7) / count : 0.22 + world.pveRng() * 0.56;
      const zLane = clamp(laneMin + frac * laneSpan, laneMin, laneMax);
      pve.pendingSpawns.push({
        archetypeId,
        role: entry.role,
        side: entry.side ?? 1,
        delayRemainingSec: entry.delaySec ?? 0,
        spawnMinX: zone.lockMinX + 80,
        spawnMaxX: zone.lockMaxX - 80,
        spawnZ: zLane,
      });
    }
  }

  if (zoneIndex === 0) {
    applyCrossroadsWaveTwistIfPending(world, zone);
  }
  pve.waveObjectiveTarget = countZoneTotalExpectedEnemies(zone, preset.pve.waveSizeBonus);
  pve.waveObjectiveProgress = 0;

  drainPendingWaveSpawns(world, 0);

  // Easter Egg #4: Wandering Peach Courier in Ch 1 Zone 2 (index 1)
  if (
    pve.missionId === 'ch1_crownhold_keep' &&
    zoneIndex === 1 &&
    !pve.discoveredSecrets.includes('easter_mercy_courier') &&
    !pve.mercyCourierAllied &&
    world.players.length < MAX_ACTIVE_COMBATANTS
  ) {
    const courier = spawnPveActor(world, {
      archetypeId: 'peach_courier',
      role: 'courier',
      side: 1,
      delayRemainingSec: 0,
      spawnMinX: zone.lockMinX + 80,
      spawnMaxX: zone.lockMaxX - 80,
      spawnZ: clamp(laneMin + 0.35 * laneSpan, laneMin, laneMax),
    });
    if (courier) {
      pve.mercyCourierId = courier.id;
      pve.mercyCourierDamaged = false;
      pve.mercyCourierTimerSec = 0;
    }
  }

  const matchingWave = mission.waves[zoneIndex];
  if (matchingWave?.introDialogue) {
    emitStoryDialogueBubbles(world, matchingWave.introDialogue, 'narrator');
  }
  if (zoneIndex === 0) {
    startMissionCutsceneTrigger(world, 'stage_enter');
  }

  if (zone.kind === 'boss_arena') {
    const boss = world.players.find((p) => p.role === 'boss');
    if (boss) {
      pve.waveFocusX = boss.x;
      pve.waveFocusY = boss.y;
      emitBossBanterIfEligible(world, 'intro', { boss });
    }
    startMissionCutsceneTrigger(world, 'boss_intro');
    world.events.push(
      { k: 'sfx', id: 'gong' },
      { k: 'voice', id: 'announce_boss_warning' },
      {
        k: 'announce',
        text: sanitizeText(`BOSS ARENA: ${pve.chapterTitle}`, ANNOUNCE_MAX_LEN),
        textZh: sanitizeText(`首领决战：${pve.chapterTitleZh}`, ANNOUNCE_MAX_LEN),
        tone: 'warning',
        icon: '👑',
        voiceId: 'announce_boss_warning',
      },
    );
    pushCoalescedShake(world, 0.55, 240);
  } else {
    startMissionCutsceneTrigger(world, 'wave_intro');
    world.events.push({ k: 'sfx', id: 'event_alert' });
  }
}

/**
 * Tracks encounter objectives independently of player travel along the chapter road.
 * Returns `true` if handled as a `belt_scroll` stage.
 */
export function stepBeltScrollZones(world: WorldState): boolean {
  const pve = world.pve;
  if (!pve || pve.stageStyle !== 'belt_scroll') {
    return false;
  }
  const spec = getPveScrollStage(pve.missionId);
  if (!spec) {
    return false;
  }
  const currentZone = spec.zones[pve.scrollZoneIndex];
  if (!currentZone) {
    pve.waveClearedThisTick = true;
    return true;
  }

  if (!pve.scrollZoneActive) {
    if (squadReached(world, currentZone.triggerX, currentZone.lockMaxX)) {
      activateScrollZone(world, pve.scrollZoneIndex);
    }
    return true;
  }

  pve.scrollZoneElapsedSec += DT;
  const hasPendingReinforcements = stepZoneReinforcementWaves(world, currentZone);
  stepBeltZoneHazard(world, currentZone);

  let activeEnemies = pve.pendingSpawns.length;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p && p.team === 'enemies' && (p.lifecycle === 'ALIVE' || p.lifecycle === 'FALLING')) {
      activeEnemies += 1;
    }
  }
  const holdoutActive = stepOutpostDefenseTimer(
    world,
    currentZone,
    activeEnemies,
    hasPendingReinforcements,
  );
  if (currentZone.kind === 'boss_arena') {
    const boss = world.players.find(
      (p) => p.role === 'boss' && (p.lifecycle === 'ALIVE' || p.lifecycle === 'FALLING'),
    );
    if (boss) {
      pve.waveFocusX = boss.x;
      pve.waveFocusY = boss.y;
    } else if (!pve.pendingSpawns.some((s) => s.role === 'boss')) {
      for (let i = world.players.length - 1; i >= 0; i--) {
        if (world.players[i]?.team === 'enemies') world.players.splice(i, 1);
      }
      pve.pendingSpawns.length = 0;
      pve.scrollZoneTriggeredReinforcements = pve.scrollZoneTriggeredReinforcements.map(() => true);
      pve.waveObjectiveProgress = pve.waveObjectiveTarget;
      pve.scrollZoneClearedFlags[pve.scrollZoneIndex] = true;
      pve.scrollZoneActive = false;
      pve.waveClearedThisTick = true;
    }
    return true;
  }

  const objectiveProp = findScrollObjectiveProp(world);
  const focus = holdoutActive
    ? undefined
    : (objectiveProp ?? world.players.find((p) => p.team === 'enemies' && p.lifecycle === 'ALIVE'));
  pve.waveFocusX = focus?.x ?? currentZone.triggerX;
  pve.waveFocusY = focus?.y ?? spec.beltPlane.groundY;
  pve.waveObjectiveProgress = Math.min(pve.waveObjectiveTarget, pve.enemiesDefeatedInWave);
  if (!hasPendingReinforcements && !holdoutActive && activeEnemies === 0) {
    if (objectiveProp) {
      const gate = objectiveProp.kind === 'castle_gate';
      pve.waveObjectiveLabel = gate ? 'Break the castle gate' : 'Shatter the corrupted crystal';
      pve.waveObjectiveLabelZh = gate ? '击破城门' : '击碎腐化水晶';
      pve.waveObjectiveProgress = 0;
      pve.waveObjectiveTarget = 1;
      return true;
    }
    if (currentZone.kind === 'outpost_defense') {
      awardOutpostDefenseClearBonus(world);
    } else if (currentZone.kind === 'wayfarer_camp' && currentZone.campEncounter) {
      if (!squadReached(world, currentZone.lockMinX, currentZone.lockMaxX)) {
        pve.waveObjectiveLabel = 'Return to the wayfarer camp';
        pve.waveObjectiveLabelZh = '返回旅人营地';
        pve.waveObjectiveProgress = 0;
        pve.waveObjectiveTarget = 1;
        return true;
      }
      triggerWayfarerCampEncounter(world, currentZone.campEncounter);
    }

    pve.scrollZoneClearedFlags[pve.scrollZoneIndex] = true;
    pve.scrollZoneActive = false;
    pve.waveTimeLeftSec = null;
    cleanupPveEnemyHazards(world);
    reviveDownedHeroesOnWaveClear(world);

    const nextIdx = pve.scrollZoneIndex + 1;
    const nextZone = spec.zones[nextIdx];
    if (!nextZone) {
      pve.waveClearedThisTick = true;
      return true;
    }

    pve.scrollZoneIndex = nextIdx;
    pve.waveIndex = nextIdx + 1;
    world.round = pve.waveIndex;
    pve.waveObjectiveLabel = `Reach Zone ${nextIdx + 1}/${spec.zones.length}`;
    pve.waveObjectiveLabelZh = `前往第 ${nextIdx + 1}/${spec.zones.length} 战区`;
    pve.waveFocusX = nextZone.triggerX;
    pve.waveFocusY = spec.beltPlane.groundY;
    pve.waveObjectiveProgress = 0;
    pve.waveObjectiveTarget = 1;
    pve.scrollBounds = {
      minX: nextZone.lockMinX,
      maxX: nextZone.lockMaxX,
      locked: false,
      goArrow: true,
      zoneIndex: nextIdx,
      totalZones: spec.zones.length,
    };

    world.events.push(
      { k: 'sfx', id: 'go_arrow_horn' },
      { k: 'voice', id: 'go_arrow' },
      {
        k: 'announce',
        text: 'NEXT ENCOUNTER READY!',
        textZh: '下一战区已就绪！',
        tone: 'hype',
        icon: '⚑',
        voiceId: 'go_arrow',
      },
    );
  }

  return true;
}
