import {
  MAX_ACTIVE_COMBATANTS,
  clamp,
  computeScaledBossMaxHp,
  computeScaledEnemyMaxHp,
  getDifficultyPreset,
  getEnemyArchetype,
  getFighterDef,
  getPveScrollStage,
  getPveSpawnCount,
  type CampaignMissionId,
  type DifficultyLevel,
  type FighterId,
  type getCampaignMission,
} from '@monkeys-law/shared';
import { findSafeSpawnPoint } from '../maps.js';
import {
  createPlayerState,
  recomputePlayerModifiers,
  type PlayerState,
  type PvePendingSpawn,
  type WorldState,
} from '../world.js';
import { getActiveHeroPlayers } from './campaignState.js';
import { syncEnemyVisualRigState } from './enemyRigState.js';

export { setupBeaconHoldoutZone, spawnCorruptedCrystals } from './objectiveSpawner.js';

export type CampaignWaveDef = ReturnType<typeof getCampaignMission>['waves'][number];

export function countWaveQueuedEnemies(
  missionId: CampaignMissionId,
  waveIndex: number,
  waveDef: CampaignWaveDef,
  difficulty: DifficultyLevel,
  heroCount: number,
): number {
  if (waveDef.mirrorHeroSquad && missionId === 'sq_shadow_mirror' && waveIndex === 3) {
    return Math.max(1, heroCount);
  }
  let total = 0;
  for (const spawnEntry of waveDef.spawns) {
    total += getPveSpawnCount(spawnEntry, difficulty);
  }
  return total;
}

export function computeWaveObjectiveTarget(
  waveDef: CampaignWaveDef,
  totalQueuedEnemies: number,
  spawnedCrystalCount?: number,
): number {
  if (waveDef.kind === 'crystal_purge') {
    return Math.max(1, spawnedCrystalCount ?? waveDef.objectiveTarget);
  }
  return waveDef.kind === 'boss_battle' ? 1 : Math.max(1, totalQueuedEnemies);
}

export function spawnPveActor(world: WorldState, entry: PvePendingSpawn): PlayerState | null {
  const pve = world.pve;
  if (!pve || world.players.length >= MAX_ACTIVE_COMBATANTS) {
    return null;
  }

  const arch = getEnemyArchetype(entry.archetypeId);
  const preset = getDifficultyPreset(world.difficulty);
  const heroCount = Math.max(1, getActiveHeroPlayers(world).length);
  const seq = pve.nextEnemySeq++;
  const fighterId: FighterId = entry.mirrorFighterId ?? arch.baseFighterId;
  const fighterDef = getFighterDef(fighterId);

  let maxHp: number;
  if (entry.role === 'boss') {
    maxHp = computeScaledBossMaxHp(arch.baseHp, world.difficulty, heroCount);
  } else if (entry.role === 'miniboss') {
    maxHp =
      arch.defaultRole === 'boss'
        ? Math.max(
            120,
            Math.round(computeScaledBossMaxHp(arch.baseHp, world.difficulty, heroCount) * 0.55),
          )
        : computeScaledEnemyMaxHp(Math.round(arch.baseHp * 2.0), world.difficulty, heroCount);
  } else if (entry.role === 'elite' && arch.defaultRole === 'minion') {
    maxHp = computeScaledEnemyMaxHp(Math.round(arch.baseHp * 1.35), world.difficulty, heroCount);
  } else {
    maxHp = computeScaledEnemyMaxHp(arch.baseHp, world.difficulty, heroCount);
  }

  const scale =
    entry.role === 'boss'
      ? Math.max(1.45, arch.scale)
      : entry.role === 'miniboss'
        ? Math.max(1.3, arch.scale)
        : entry.role === 'elite'
          ? Math.max(1.12, arch.scale)
          : arch.scale;
  const weightMult =
    entry.role === 'boss'
      ? Math.max(2.0, arch.weightMult)
      : entry.role === 'miniboss'
        ? Math.max(1.55, arch.weightMult)
        : arch.weightMult;

  const team = entry.role === 'courier' ? 'neutral' : 'enemies';
  const scaledRadius = fighterDef.radius * scale;
  const bp = world.arena.beltPlane;
  const laneMin = bp ? bp.minZ + 22 : 0;
  const laneMax = bp ? bp.maxZ - 22 : 0;
  const pickLaneZ = (): number =>
    bp
      ? entry.spawnZ !== undefined
        ? clamp(entry.spawnZ, laneMin, laneMax)
        : clamp(laneMin + world.pveRng() * Math.max(20, laneMax - laneMin), laneMin, laneMax)
      : 0;
  let spawnX: number;
  let spawnY: number;
  let spawnPlatformId: string | null;
  let spawnZ = 0;

  if (bp) {
    const encounter = getPveScrollStage(pve.missionId)?.zones[pve.scrollZoneIndex];
    const { left, right } = world.arena.playableBounds;
    const lo = clamp(
      entry.spawnMinX ?? (encounter?.lockMinX ?? left) + 80,
      left + scaledRadius,
      right - scaledRadius,
    );
    const hi = clamp(
      entry.spawnMaxX ?? (encounter?.lockMaxX ?? right) - 80,
      lo,
      right - scaledRadius,
    );
    const mid = (lo + hi) * 0.5;
    if (entry.side === 1) spawnX = clamp(hi - 40 - (seq % 4) * 44, lo, hi);
    else if (entry.side === -1) spawnX = clamp(lo + 40 + (seq % 4) * 44, lo, hi);
    else spawnX = clamp(mid + ((seq % 3) - 1) * 55, lo, hi);
    spawnY = bp.groundY - scaledRadius;
    spawnPlatformId = 'belt_road_floor';
    spawnZ = pickLaneZ();
  } else {
    const spawn = findSafeSpawnPoint(world, seq, 4, scaledRadius, 0, { preferredSide: entry.side });
    spawnX = spawn.x;
    spawnY = spawn.y;
    spawnPlatformId = spawn.platformId;
    spawnZ = pickLaneZ();
  }

  const displayName =
    entry.customName ??
    (entry.role === 'miniboss' && arch.defaultRole !== 'boss' && arch.defaultRole !== 'miniboss'
      ? `${arch.name} Captain`
      : arch.name);

  const actor = createPlayerState({
    id: `pve_${entry.role}_${seq}`,
    name: displayName,
    color: arch.primaryColor,
    fighterId,
    isBot: true,
    isHost: false,
    connected: true,
    joinedOrder: 100 + seq,
    lifecycle: 'ALIVE',
    stocks: 1,
    x: spawnX,
    y: spawnY,
    team,
    role: entry.role,
    enemyKind: entry.archetypeId,
    hp: maxHp,
    maxHp,
    scale,
    weightMult,
    pveDamageMult: arch.damageMult * preset.pve.enemyDamageMult,
    pveCooldownMult: preset.pve.enemyCooldownMult,
  });

  actor.z = spawnZ;
  actor.grounded = spawnPlatformId !== null;
  actor.standingPlatformId = spawnPlatformId;
  actor.facing = entry.side === -1 ? 1 : -1;
  actor.aimX = actor.facing;
  actor.invulnTicks = entry.role === 'boss' ? 30 : 12;
  syncEnemyVisualRigState(actor, entry.archetypeId, 1);

  world.players.push(actor);
  recomputePlayerModifiers(world, actor);
  world.events.push({
    k: 'fx',
    preset: entry.role === 'boss' ? 'ultimate_aura' : 'ring',
    x: actor.x,
    y: actor.y + (bp ? actor.z : 0),
    color: arch.accentColor,
    count: entry.role === 'boss' ? 7 : 4,
  });
  return actor;
}

export function drainPendingWaveSpawns(world: WorldState, stepDt: number): void {
  const pve = world.pve;
  if (!pve) return;
  for (let i = 0; i < pve.pendingSpawns.length;) {
    const entry = pve.pendingSpawns[i]!;
    if (stepDt > 0) entry.delayRemainingSec = Math.max(0, entry.delayRemainingSec - stepDt);
    if (entry.delayRemainingSec <= 0 && world.players.length < MAX_ACTIVE_COMBATANTS) {
      spawnPveActor(world, entry);
      pve.pendingSpawns.splice(i, 1);
    } else {
      i++;
    }
  }
}
