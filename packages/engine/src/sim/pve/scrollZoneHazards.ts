import {
  DT,
  clamp,
  getDifficultyPreset,
  getPveScrollStage,
  type EnemyArchetypeId,
  type PveScrollZoneDef,
} from '@monkeys-law/shared';
import { spawnEngineProjectile } from '../combat/combatTypes.js';
import { ENGINE_OWNER_MOD_ID, clearPlayerTransientInputs, type WorldState } from '../world.js';
import { cleanupPveEnemyHazards, getActiveHeroPlayers } from './campaignState.js';
import { spawnPveLootEntity } from './lootAndMounts.js';
import { spawnPveActor } from './spawner.js';

export function applyCrossroadsWaveTwistIfPending(world: WorldState, zone: PveScrollZoneDef): void {
  const pve = world.pve;
  const bp = world.arena.beltPlane;
  if (!pve || !bp || pve.pendingWaveTwist === 'none') {
    return;
  }
  const twist = pve.pendingWaveTwist;
  pve.pendingWaveTwist = 'none';
  const midX = (zone.lockMinX + zone.lockMaxX) * 0.5;

  switch (twist) {
    case 'goblin_ambush':
      pve.pendingSpawns.push(
        {
          archetypeId: 'bomb_goblin',
          role: 'minion',
          side: 1,
          delayRemainingSec: 1.5,
          spawnMinX: zone.lockMinX + 80,
          spawnMaxX: zone.lockMaxX - 80,
        },
        {
          archetypeId: 'bomb_goblin',
          role: 'minion',
          side: -1,
          delayRemainingSec: 2.5,
          spawnMinX: zone.lockMinX + 80,
          spawnMaxX: zone.lockMaxX - 80,
        },
      );
      break;
    case 'barrel_bonanza':
    case 'cursed_loot_rain':
      spawnPveLootEntity(world, 'gold_sack', midX - 80, bp.groundY - 40, -40);
      spawnPveLootEntity(world, 'food_drumstick', midX + 80, bp.groundY - 40, 40);
      break;
    case 'golden_chicken_stampede':
    case 'titan_feast_frenzy':
      spawnPveLootEntity(world, 'titan_tonic', midX, bp.groundY - 30, 0);
      spawnPveLootEntity(world, 'food_roast_feast', midX + 60, bp.groundY - 30, 30);
      break;
    case 'mini_boss_brawl':
      pve.pendingSpawns.push({
        archetypeId: 'bastion_knight',
        role: 'miniboss',
        side: 1,
        delayRemainingSec: 1,
        spawnMinX: zone.lockMinX + 80,
        spawnMaxX: zone.lockMaxX - 80,
      });
      break;
    case 'tax_collector_raid':
      pve.pendingSpawns.push({
        archetypeId: 'treasure_mimic',
        role: 'elite',
        side: 1,
        delayRemainingSec: 1,
        spawnMinX: zone.lockMinX + 80,
        spawnMaxX: zone.lockMaxX - 80,
      });
      break;
  }
}

export function stepBeltZoneHazard(world: WorldState, zone: PveScrollZoneDef): void {
  const pve = world.pve;
  const bp = world.arena.beltPlane;
  if (!pve || !bp || !zone.hazard || zone.hazard === 'none') {
    return;
  }
  const tuning = getDifficultyPreset(world.difficulty).pve;
  pve.scrollZoneHazardTimer -= DT * tuning.hazardFrequencyMult;
  if (pve.scrollZoneHazardTimer > 0) {
    return;
  }
  pve.scrollZoneHazardTimer = 5.5;

  const targetX = clamp(
    zone.lockMinX + 120 + world.pveRng() * Math.max(100, zone.lockMaxX - zone.lockMinX - 240),
    zone.lockMinX + 60,
    zone.lockMaxX - 60,
  );
  const targetZ = bp.minZ + 24 + world.pveRng() * Math.max(20, bp.maxZ - bp.minZ - 48);

  if (zone.hazard === 'catapult_barrage' || zone.hazard === 'rolling_barrels') {
    spawnEngineProjectile(world, {
      id: `pve_haz_bomb_${world.nextEngineEntitySeq++}`,
      ownerModId: ENGINE_OWNER_MOD_ID,
      kind: 'arena_meteor',
      projectileKind: 'arena_meteor',
      visualKind: 'bowling_ball',
      shape: 'circle',
      ownerTeam: 'enemies',
      pveDamageMult: tuning.enemyDamageMult,
      x: targetX,
      y: bp.groundY - 420,
      z: targetZ,
      vx: -90,
      vy: 380,
      radius: 18,
      solid: false,
      bounciness: 0.2,
      color: '#F97316',
      emoji: '☄️',
      ttl: 2.4,
      tag: 'zone_hazard',
      damage: 14,
      baseKb: 220,
      kbScaling: 140,
      blastRadius: 90,
      gravityScale: 0.7,
    });
  } else if (zone.hazard === 'void_beams' || zone.hazard === 'lava_plumes') {
    spawnEngineProjectile(world, {
      id: `pve_haz_col_${world.nextEngineEntitySeq++}`,
      ownerModId: ENGINE_OWNER_MOD_ID,
      kind: 'lightning_strike',
      projectileKind: 'lightning_strike',
      visualKind: 'lightning_bolt',
      shape: 'column',
      w: 62,
      h: 560,
      ownerTeam: 'enemies',
      pveDamageMult: tuning.enemyDamageMult,
      x: targetX,
      y: bp.groundY - 220,
      z: targetZ,
      vx: 0,
      vy: 0,
      radius: 30,
      solid: false,
      static: true,
      bounciness: 0,
      color: zone.hazard === 'void_beams' ? '#A855F7' : '#EA580C',
      emoji: zone.hazard === 'void_beams' ? '⚡' : '🌋',
      ttl: 0.95,
      tag: 'zone_hazard',
      phase: 'telegraph',
      telegraphProgress: 0,
      telegraphSec: 0.55,
      telegraphRemainingSec: 0.55,
      activeTtlSec: 0.35,
      damage: 15,
      baseKb: 240,
      kbScaling: 140,
      angleDeg: -75,
      hitTargetIds: new Set<string>(),
    });
  } else if (zone.hazard === 'rapid_current' || zone.hazard === 'ice_gust') {
    const pushVx = zone.hazard === 'rapid_current' ? -85 : -65;
    for (const hero of getActiveHeroPlayers(world)) {
      if (hero.lifecycle === 'ALIVE' && hero.x >= zone.lockMinX && hero.x <= zone.lockMaxX) {
        hero.vx += pushVx;
      }
    }
  }
}

export function formatScrollZoneObjective(
  zoneKind: PveScrollZoneDef['kind'],
  zoneIndex: number,
  totalZones: number,
): { readonly label: string; readonly labelZh: string } {
  if (zoneKind === 'boss_arena') {
    return { label: 'Defeat the Chapter Boss', labelZh: '击败章节首领' };
  }
  if (zoneKind === 'gate_breach') {
    return { label: 'Breach the Castle Gate & Clear Foes', labelZh: '轰碎城门并消灭守军' };
  }
  if (zoneKind === 'outpost_defense') {
    return { label: 'Hold the Outpost & Repel Waves', labelZh: '坚守前哨据点并击退援军' };
  }
  if (zoneKind === 'wayfarer_camp') {
    return { label: 'Secure the Wayfarer Camp', labelZh: '肃清伏兵并解救旅人营地' };
  }
  return {
    label: `Clear Zone ${zoneIndex + 1}/${totalZones}`,
    labelZh: `清空第 ${zoneIndex + 1}/${totalZones} 战区`,
  };
}

export function prepareBeltScrollWaveIntro(world: WorldState, waveIndex: number): boolean {
  const pve = world.pve;
  if (!pve || pve.stageStyle !== 'belt_scroll') {
    return false;
  }
  const spec = getPveScrollStage(pve.missionId);
  if (!spec) {
    return false;
  }
  const zoneIdx = Math.max(0, Math.min(spec.zones.length - 1, waveIndex - 1));
  pve.waveIndex = zoneIdx + 1;
  pve.totalWaves = spec.zones.length;
  pve.waveElapsedSec = 0;
  pve.waveKind = spec.zones[zoneIdx]?.kind === 'boss_arena' ? 'boss_battle' : 'elimination';
  pve.waveObjectiveLabel = `Advance Right — Zone ${zoneIdx + 1}/${spec.zones.length}`;
  pve.waveObjectiveLabelZh = `向右突进——第 ${zoneIdx + 1}/${spec.zones.length} 战区`;
  pve.waveObjectiveTarget = Math.max(1, spec.zones[zoneIdx]?.spawns.length ?? 1);
  pve.waveObjectiveProgress = 0;
  pve.waveTimeLeftSec = null;
  delete pve.waveFocusX;
  delete pve.waveFocusY;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p) clearPlayerTransientInputs(p);
  }
  return true;
}

export function startBeltScrollWave(
  world: WorldState,
  waveIndex: number,
  activateZoneFn: (w: WorldState, zoneIdx: number) => void,
): boolean {
  const pve = world.pve;
  if (!pve || pve.stageStyle !== 'belt_scroll') {
    return false;
  }
  const spec = getPveScrollStage(pve.missionId);
  if (!spec) {
    return false;
  }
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
  pve.pendingSpawns = [];
  pve.waveClearedThisTick = false;
  pve.allHeroesWipedThisTick = false;
  pve.totalWaves = spec.zones.length;

  const targetZoneIdx =
    waveIndex <= 1 ? 0 : Math.max(0, Math.min(spec.zones.length - 1, waveIndex - 1));
  activateZoneFn(world, targetZoneIdx);
  return true;
}

export function spawnSingleZoneMinion(
  world: WorldState,
  archetypeId: EnemyArchetypeId,
  x: number,
  z: number,
): void {
  spawnPveActor(world, {
    archetypeId,
    role: 'minion',
    side: 1,
    delayRemainingSec: 0,
    spawnMinX: x - 60,
    spawnMaxX: x + 60,
    spawnZ: z,
  });
}
