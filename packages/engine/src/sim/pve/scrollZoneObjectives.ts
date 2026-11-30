import {
  PVE_ROAD_ACTION_LABELS,
  type PveRoadAction,
  type PveScrollZoneDef,
} from '@monkeys-law/shared';
import { isPveSquadHero, type PlayerState, type PropState, type WorldState } from '../world.js';
import { formatScrollZoneObjective } from './scrollZoneHazards.js';
import type { OutpostHoldoutStatus } from './scrollZoneMechanics.js';
import { findScrollObjectiveProp } from './scrollZoneProps.js';

type PveState = NonNullable<WorldState['pve']>;

export function squadReached(world: WorldState, fromX: number, toX: number): boolean {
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

function setRoadAction(
  pve: PveState,
  action: PveRoadAction,
  x: number,
  y: number,
  z?: number,
): PveRoadAction {
  pve.waveRoadAction = action;
  pve.waveFocusX = x;
  pve.waveFocusY = y;
  pve.waveFocusZ = z ?? null;
  return action;
}

function setRoadPropAction(pve: PveState, prop: PropState): PveRoadAction {
  return setRoadAction(
    pve,
    prop.kind === 'castle_gate' ? 'break_gate' : 'shatter_crystal',
    prop.x,
    prop.y - prop.h / 2 - 12,
    prop.z ?? 0,
  );
}

/** Resolves cues for the current road encounter and reports whether it can be cleared. */
export function syncScrollZoneObjective(
  world: WorldState,
  pve: PveState,
  zone: PveScrollZoneDef,
  groundY: number,
  enemy: PlayerState | undefined,
  reinforcementSec: number | null,
  holdout: OutpostHoldoutStatus,
): boolean {
  const hadTimer = pve.waveTimeLeftSec !== null;
  pve.waveRoadAction = null;
  pve.waveFocusZ = null;
  pve.waveTimeLeftSec = null;
  pve.waveObjectiveProgress = Math.min(pve.waveObjectiveTarget, pve.enemiesDefeatedInWave);

  if (holdout === 'paused') {
    setRoadAction(pve, 'return_to_outpost', zone.triggerX, groundY);
    pve.waveObjectiveLabel = 'Holdout paused';
    pve.waveObjectiveLabelZh = '据点坚守已暂停';
    pve.waveTimeLeftSec = pve.scrollZoneHoldoutRemainingSec;
    return false;
  }
  if (holdout === 'active') {
    pve.waveObjectiveLabel = 'Hold the Outpost & Repel Waves';
    pve.waveObjectiveLabelZh = '坚守前哨据点并击退援军';
    pve.waveTimeLeftSec = pve.scrollZoneHoldoutRemainingSec;
    pve.waveFocusX = zone.triggerX;
    pve.waveFocusY = groundY;
    return false;
  }

  const objective = findScrollObjectiveProp(world);
  const combatPending = enemy || pve.pendingSpawns.length > 0 || reinforcementSec !== null;
  if (combatPending) {
    if (!enemy) {
      let arrivalSec = reinforcementSec ?? Number.POSITIVE_INFINITY;
      for (const spawn of pve.pendingSpawns) {
        arrivalSec = Math.min(arrivalSec, spawn.delayRemainingSec);
      }
      if (Number.isFinite(arrivalSec) && arrivalSec > 0) {
        pve.waveObjectiveLabel = 'Reinforcements arrive in';
        pve.waveObjectiveLabelZh = '援军抵达倒计时';
        pve.waveTimeLeftSec = arrivalSec;
        if (objective?.kind === 'castle_gate') {
          setRoadPropAction(pve, objective);
        } else {
          delete pve.waveFocusX;
          delete pve.waveFocusY;
        }
        return false;
      }
    }
    if (hadTimer) {
      const labels = formatScrollZoneObjective(zone.kind, zone.zoneIndex, pve.totalWaves);
      pve.waveObjectiveLabel = labels.label;
      pve.waveObjectiveLabelZh = labels.labelZh;
    }
    if (objective?.kind === 'castle_gate') {
      setRoadPropAction(pve, objective);
    } else {
      const focus = objective ?? enemy;
      pve.waveFocusX = focus?.x ?? zone.triggerX;
      pve.waveFocusY = focus?.y ?? groundY;
    }
    return false;
  }

  let roadAction: PveRoadAction;
  if (objective) {
    roadAction = setRoadPropAction(pve, objective);
  } else if (
    zone.kind === 'wayfarer_camp' &&
    zone.campEncounter &&
    !squadReached(world, zone.lockMinX, zone.lockMaxX)
  ) {
    roadAction = setRoadAction(pve, 'return_to_camp', zone.triggerX, groundY);
  } else {
    return true;
  }

  const labels = PVE_ROAD_ACTION_LABELS[roadAction];
  pve.waveObjectiveLabel = labels.label;
  pve.waveObjectiveLabelZh = labels.labelZh;
  pve.waveObjectiveProgress = objective ? Math.max(0, objective.maxHp - objective.hp) : 0;
  pve.waveObjectiveTarget = objective?.maxHp ?? 1;
  return false;
}
