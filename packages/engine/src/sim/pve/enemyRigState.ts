import {
  MAX_ACTIVE_COMBATANTS,
  SOVEREIGN_SEAL_IDS,
  getCampaignMission,
  getEffectiveAwakeningModifiers,
  getEnemyArchetype,
  getFighterDef,
  type ConservedEpochState,
  type EnemyArchetypeId,
  type FighterAwakeningModifiers,
} from '@monkeys-law/shared';
import { createPlayerState } from '../world/playerFactory.js';
import { isPveSquadHero } from '../world/hostility.js';
import type { PlayerState } from '../world/playerTypes.js';
import type { WorldState } from '../world/worldTypes.js';

/**
 * Computes the 6-bit Sovereign Seal aura mask (`0x00..0x3f`).
 * Strict INV-4 invariant: seals remain dormant (`0`) throughout `chronicle_1` and `chronicle_2`,
 * igniting ONLY once `epochState.cycle === 'convergence_act5'`.
 */
export function computeSealAuraMask(epochState: ConservedEpochState): number {
  if (epochState.cycle !== 'convergence_act5') {
    return 0;
  }
  let mask = 0;
  for (let i = 0; i < SOVEREIGN_SEAL_IDS.length; i++) {
    const sealId = SOVEREIGN_SEAL_IDS[i];
    if (sealId && epochState.plantedSeals.includes(sealId)) {
      mask |= 1 << i;
    }
  }
  return mask;
}

/**
 * Resolves a hero's live PvE `awakenedTier`, updates `player.awakenedTier` and
 * `player.sealAuraMask`, and returns the effective awakening modifiers (identity in PvP).
 */
export function syncHeroAwakeningState(
  world: WorldState,
  player: PlayerState,
): FighterAwakeningModifiers {
  const pve = world.pve;
  if (!pve || !isPveSquadHero(player)) {
    player.awakenedTier = 0;
    delete player.sealAuraMask;
    return getEffectiveAwakeningModifiers(player.fighterId, {
      matchMode: world.matchMode,
      awakenedTier: 0,
    });
  }

  const epoch = pve.epochState;
  const tier: 0 | 1 | 2 =
    epoch.cycle === 'chronicle_1' ? 0 : epoch.awakenedFighterIds.includes(player.fighterId) ? 2 : 1;
  player.awakenedTier = tier;

  const sealMask = computeSealAuraMask(epoch);
  if (sealMask > 0) {
    player.sealAuraMask = sealMask;
  } else {
    delete player.sealAuraMask;
  }

  return getEffectiveAwakeningModifiers(player.fighterId, {
    matchMode: world.matchMode,
    awakenedTier: tier,
  });
}

/**
 * Computes the active 16-bit procedural rig part bitmask for an enemy or boss archetype
 * based on its `visualRig.parts` definitions, current `bossPhase` (1..3), and remaining `hpRatio`.
 */
export function computeEnemyRigPartMask(
  archetypeId: EnemyArchetypeId,
  bossPhase: number,
  hpRatio = 1,
): number {
  const arch = getEnemyArchetype(archetypeId);
  const parts = arch.visualRig?.parts;
  if (!parts || parts.length === 0) {
    return 1;
  }
  let mask = 0;
  for (let i = 0; i < parts.length && i < 16; i++) {
    const part = parts[i];
    if (!part) {
      continue;
    }
    const unlockPhase = part.phaseUnlock ?? 1;
    if (bossPhase >= unlockPhase) {
      // Crack removable outer shields/blindfolds on heavy damage in later phases
      const isShatterableBlindfold =
        part.partId.includes('blindfold') && (bossPhase >= 2 || hpRatio <= 0.5);
      if (!isShatterableBlindfold) {
        mask |= 1 << i;
      }
    }
  }
  return mask > 0 ? mask : 1;
}

/**
 * Populates `visualTier` and `rigPartMask` on a spawned PvE enemy, boss, or mission ally.
 */
export function syncEnemyVisualRigState(
  actor: PlayerState,
  archetypeId: EnemyArchetypeId,
  bossPhase = 1,
): void {
  const arch = getEnemyArchetype(archetypeId);
  if (arch.visualRig) {
    actor.visualTier = arch.visualRig.tier;
  }
  const hpRatio = actor.maxHp > 0 ? actor.hp / actor.maxHp : 1;
  actor.rigPartMask = computeEnemyRigPartMask(archetypeId, bossPhase, hpRatio);
}

/**
 * Spawns the mission's allied champion (e.g. allied `justiciar_vow` on `'heroes'` team
 * in `ch17_shattered_chancellery` and `ch18_six_realm_bridge`) if configured on the mission
 * or its active Cycle-2 override.
 */
export function spawnMissionAllyIfConfigured(world: WorldState): PlayerState | null {
  const pve = world.pve;
  if (!pve || world.players.length >= MAX_ACTIVE_COMBATANTS) {
    return null;
  }
  const mission = getCampaignMission(pve.missionId);
  const override = pve.epochState.cycle === 'chronicle_2' ? mission.cycle2Override : undefined;
  const allyId = override?.allyArchetypeId ?? mission.allyArchetypeId;
  if (!allyId) {
    return null;
  }
  if (
    world.players.some((p) => p.team === 'heroes' && p.role === 'ally' && p.enemyKind === allyId)
  ) {
    return null;
  }

  const arch = getEnemyArchetype(allyId);
  const fighterId = allyId === 'justiciar_vow' ? 'solenne_playable' : arch.baseFighterId;
  const fighterDef = getFighterDef(fighterId);
  const scale = Math.min(1.35, Math.max(1.05, arch.scale * 0.72));
  const scaledRadius = fighterDef.radius * scale;
  const leadHero = world.players.find((p) => p.team === 'heroes' && p.lifecycle === 'ALIVE');
  const bp = world.arena.beltPlane;
  const spawnX = (leadHero?.x ?? 220) + 56;
  const spawnY = bp ? bp.groundY - scaledRadius : (leadHero?.y ?? 0);
  const spawnZ = bp ? (leadHero?.z ?? 0) : 0;
  const maxHp = Math.max(480, Math.round(arch.baseHp * 0.9));
  const seq = pve.nextEnemySeq++;

  const ally = createPlayerState({
    id: `pve_ally_${allyId}_${seq}`,
    name: arch.name,
    color: arch.accentColor,
    fighterId,
    isBot: true,
    isHost: false,
    connected: true,
    joinedOrder: 90 + seq,
    lifecycle: 'ALIVE',
    stocks: 3,
    x: spawnX,
    y: spawnY,
    team: 'heroes',
    role: 'ally',
    enemyKind: allyId,
    hp: maxHp,
    maxHp,
    scale,
    weightMult: Math.max(1.15, arch.weightMult * 0.75),
    pveDamageMult: Math.max(1.05, arch.damageMult),
    pveCooldownMult: 0.95,
  });
  ally.z = spawnZ;
  ally.grounded = true;
  ally.standingPlatformId = bp ? 'belt_road_floor' : (leadHero?.standingPlatformId ?? null);
  ally.facing = 1;
  ally.aimX = 1;
  syncEnemyVisualRigState(ally, allyId, 2);

  world.players.push(ally);
  world.events.push({
    k: 'fx',
    preset: 'ultimate_aura',
    x: ally.x,
    y: ally.y + (bp ? ally.z : 0),
    color: arch.accentColor,
    count: 6,
  });
  return ally;
}
