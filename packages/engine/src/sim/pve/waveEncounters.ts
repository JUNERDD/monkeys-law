import { DT, MAX_ENTITIES_PER_ROOM, PVE_BEACON_GEOMETRY } from '@monkeys-law/shared';
import type { MapPickupKind } from '@monkeys-law/shared';
import { createEmptyTickPhysicsEvents, type TickPhysicsEvents } from '../combat.js';
import { createStageItemEntity, getLandablePlatforms, getPlatformSurfaceYAtX } from '../maps.js';
import { MAP_OWNER_MOD_ID, type WorldState } from '../world.js';
import { stepSpiritCompanions } from './spiritCompanions.js';
import { stepBossChoreography } from './bossBehaviors.js';
import { stepPveDmState } from './dmState.js';
import { stepEasterEggsPerTick } from './easterEggs.js';
import { stepHeroManaAndTitan } from './magicSystem.js';
import { stepHeroRevivesAndWipeCheck } from './reviveSystem.js';
import { completeSideObjective } from './rewards.js';
import { stepBeltScrollZones } from './scrollZones.js';
import { drainPendingWaveSpawns } from './spawner.js';

const WEAPON_RAIN_POOL: readonly MapPickupKind[] = [
  'greatsword',
  'katana',
  'railgun',
  'frost_staff',
  'lightning_rod',
  'hammer',
  'boomerang',
];

function stepForgeWeaponRain(world: WorldState): void {
  const pve = world.pve;
  if (!pve || !pve.waveWeaponRain) {
    return;
  }
  pve.waveWeaponRainTimer -= DT;
  if (pve.waveWeaponRainTimer > 0) {
    return;
  }
  pve.waveWeaponRainTimer = 4.5;
  const landable = getLandablePlatforms(world);
  if (landable.length > 0 && world.entities.length < MAX_ENTITIES_PER_ROOM) {
    const plat = landable[Math.floor(world.pveRng() * landable.length) % landable.length]!;
    const kind =
      WEAPON_RAIN_POOL[
        Math.floor(world.pveRng() * WEAPON_RAIN_POOL.length) % WEAPON_RAIN_POOL.length
      ] ?? 'greatsword';
    const dropX = plat.x + (world.pveRng() * 2 - 1) * Math.min(120, plat.w * 0.32);
    const dropY = getPlatformSurfaceYAtX(plat, dropX) - 110;
    const item = createStageItemEntity(world, kind, dropX, dropY, MAP_OWNER_MOD_ID);
    world.entities.push(item);
  }
}

function evaluateWaveEncounter(world: WorldState): void {
  const pve = world.pve;
  if (!pve) {
    return;
  }

  let activeEnemiesCount = pve.pendingSpawns.length;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p && p.team === 'enemies' && (p.lifecycle === 'ALIVE' || p.lifecycle === 'FALLING')) {
      activeEnemiesCount += 1;
    }
  }

  switch (pve.waveKind) {
    case 'crystal_purge': {
      // Sync remaining corrupted crystals
      const remaining = pve.corruptedCrystalIds.filter((cid) =>
        world.arena.props.some((pr) => pr.id === cid),
      );
      pve.corruptedCrystalIds = remaining;
      if (remaining.length > 0) {
        pve.waveObjectiveProgress = Math.min(
          pve.waveObjectiveTarget,
          pve.waveObjectiveTarget - remaining.length,
        );
        const nextCrys = world.arena.props.find((pr) => pr.id === remaining[0]);
        if (nextCrys) {
          pve.waveFocusX = nextCrys.x;
          pve.waveFocusY = nextCrys.y;
        }
      } else {
        // All corrupted crystals purged
        if (
          pve.sideObjective &&
          pve.sideObjective.kind === 'crystal_speed' &&
          pve.sideObjective.status === 'active'
        ) {
          pve.sideObjective.progress = pve.sideObjective.target;
          completeSideObjective(world);
        }
        delete pve.waveFocusX;
        delete pve.waveFocusY;
        if (activeEnemiesCount === 0) {
          pve.waveObjectiveProgress = pve.waveObjectiveTarget;
          pve.waveClearedThisTick = true;
        } else {
          const totalEnemiesInWave = Math.max(1, pve.enemiesDefeatedInWave + activeEnemiesCount);
          pve.waveObjectiveLabel = 'Defeat Remaining Enemies';
          pve.waveObjectiveLabelZh = '消灭剩余敌人';
          pve.waveObjectiveTarget = totalEnemiesInWave;
          pve.waveObjectiveProgress = Math.min(totalEnemiesInWave, pve.enemiesDefeatedInWave);
        }
      }
      break;
    }

    case 'beacon_holdout': {
      let heroesInRing = 0;
      let enemiesInRing = 0;
      for (let i = 0; i < world.players.length; i++) {
        const p = world.players[i];
        if (!p || p.lifecycle !== 'ALIVE') continue;
        if (
          Math.hypot(p.x - pve.beaconX, p.y - pve.beaconY) <=
          PVE_BEACON_GEOMETRY.radius + p.radius
        ) {
          if (p.team === 'heroes') heroesInRing += 1;
          else if (p.team === 'enemies') enemiesInRing += 1;
        }
      }

      if (enemiesInRing > 0 && heroesInRing === 0) {
        pve.beaconIntegrity = Math.max(0, pve.beaconIntegrity - enemiesInRing * 5.5 * DT);
      } else if (enemiesInRing > heroesInRing) {
        pve.beaconIntegrity = Math.max(
          0,
          pve.beaconIntegrity - (enemiesInRing - heroesInRing) * 3.0 * DT,
        );
      } else if (heroesInRing > 0 && enemiesInRing === 0) {
        pve.beaconIntegrity = Math.min(100, pve.beaconIntegrity + 3.5 * DT);
      }

      if (
        pve.sideObjective &&
        pve.sideObjective.kind === 'beacon_integrity' &&
        pve.sideObjective.status === 'active'
      ) {
        pve.sideObjective.progress = Math.round(pve.beaconIntegrity);
        if (pve.beaconIntegrity < pve.sideObjective.target) {
          pve.sideObjective.status = 'failed';
        }
      }

      pve.waveObjectiveProgress = Math.min(pve.waveObjectiveTarget, pve.enemiesDefeatedInWave);
      if (activeEnemiesCount === 0) {
        if (pve.sideObjective && pve.sideObjective.status === 'active') {
          if (pve.sideObjective.kind === 'beacon_integrity') {
            completeSideObjective(world);
          } else if (
            pve.sideObjective.kind === 'holdout_with_rule' &&
            world.activeModSlots.some((s) => s.status === 'ACTIVE')
          ) {
            pve.sideObjective.progress = 1;
            completeSideObjective(world);
          }
        }
        pve.waveClearedThisTick = true;
      }
      break;
    }

    case 'mimic_hunt': {
      const mimic = world.players.find(
        (p) => p.enemyKind === 'treasure_mimic' && p.lifecycle === 'ALIVE',
      );
      if (mimic) {
        pve.waveFocusX = mimic.x;
        pve.waveFocusY = mimic.y;
      } else {
        delete pve.waveFocusX;
        delete pve.waveFocusY;
      }
      pve.waveObjectiveProgress = Math.min(pve.waveObjectiveTarget, pve.enemiesDefeatedInWave);
      if (activeEnemiesCount === 0) {
        pve.waveClearedThisTick = true;
      }
      break;
    }

    case 'boss_battle': {
      const boss = world.players.find(
        (p) => p.role === 'boss' && (p.lifecycle === 'ALIVE' || p.lifecycle === 'FALLING'),
      );
      if (boss) {
        pve.waveFocusX = boss.x;
        pve.waveFocusY = boss.y;
      }
      // Wave clears once the Boss itself is defeated and leftover adds are cleaned up
      if (!boss && !pve.pendingSpawns.some((s) => s.role === 'boss')) {
        pve.waveObjectiveProgress = 1;
        for (let i = world.players.length - 1; i >= 0; i--) {
          if (world.players[i]?.team === 'enemies') {
            world.players.splice(i, 1);
          }
        }
        pve.pendingSpawns.length = 0;
        pve.waveClearedThisTick = true;
      }
      break;
    }

    case 'elimination':
    case 'vanguard_miniboss':
    case 'mirror_duel':
    default: {
      pve.waveObjectiveProgress = Math.min(pve.waveObjectiveTarget, pve.enemiesDefeatedInWave);
      if (activeEnemiesCount === 0) {
        pve.waveClearedThisTick = true;
      }
      break;
    }
  }
}

/**
 * Main 30Hz PvE campaign tick controller called during `ROUND_ACTIVE` when `world.pve !== null`.
 */
export function stepPveSimulation(world: WorldState, events?: TickPhysicsEvents): void {
  const pve = world.pve;
  if (!pve || world.phase !== 'ROUND_ACTIVE') {
    return;
  }

  const combatEvents = events ?? createEmptyTickPhysicsEvents();
  pve.campaignElapsedSec += DT;
  pve.waveElapsedSec += DT;
  pve.waveClearedThisTick = false;
  pve.allHeroesWipedThisTick = false;

  // 1. Drain delayed enemy spawns, hero mana/titan timers, Spirit Companions & Boss choreography
  drainPendingWaveSpawns(world, DT);
  stepHeroManaAndTitan(world);
  stepSpiritCompanions(world, combatEvents);
  stepBossChoreography(world, combatEvents);

  // 2. Forge Trials Weapon Rain
  stepForgeWeaponRain(world);

  // 3. Co-op Teammate Revive Ring (with Rapid CPR) + Team Wipe Check
  if (stepHeroRevivesAndWipeCheck(world, combatEvents)) {
    return;
  }

  // 3b. Deterministic PvE Dungeon Master threat economy & curse window countdown
  stepPveDmState(world);

  // 4. Easter Eggs per-tick evaluation
  stepEasterEggsPerTick(world);

  // 5. Side Objective timer tick
  if (pve.sideObjective && pve.sideObjective.status === 'active') {
    pve.sideObjective.elapsedSec += DT;
    if (
      pve.sideObjective.timeLimitSec !== undefined &&
      pve.sideObjective.elapsedSec > pve.sideObjective.timeLimitSec
    ) {
      pve.sideObjective.status = 'failed';
    }
  }

  // Resolve the current road encounter or arena wave.
  if (!stepBeltScrollZones(world)) {
    evaluateWaveEncounter(world);
  }

  // On wave clear, finalize stock-based side objectives (`no_stock_loss`, `squad_stock_limit`)
  if (pve.waveClearedThisTick && pve.sideObjective && pve.sideObjective.status === 'active') {
    if (pve.sideObjective.kind === 'no_stock_loss' && pve.sideObjective.waveHeroStockLosses === 0) {
      pve.sideObjective.progress = 1;
      completeSideObjective(world);
    } else if (
      pve.sideObjective.kind === 'squad_stock_limit' &&
      pve.sideObjective.waveHeroStockLosses <= pve.sideObjective.target
    ) {
      pve.sideObjective.progress = pve.sideObjective.target;
      completeSideObjective(world);
    }
  }
}
