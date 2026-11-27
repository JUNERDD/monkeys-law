import { MAX_ENTITIES_PER_ROOM } from '@monkeys-law/shared';
import type { CombatantTeam } from '@monkeys-law/shared';
import { ENGINE_OWNER_MOD_ID, findPlayer, type PropState, type WorldState } from '../world.js';
import { triggerGoldenPawShrine, triggerOracleMonolith, unlockEasterEgg } from './easterEggs.js';
import { recordBountyProgress } from './pveTownBuffsAndBounties.js';
import { dropLootBundle } from './rewards.js';

const ARCADE_TRIAD_ANCHORS = new Set<string>([
  'egg_arcade_triad_1',
  'egg_arcade_triad_2',
  'egg_arcade_triad_3',
]);

/**
 * Called whenever a stage prop takes damage (supports hit-triggered Easter egg anchors
 * `egg_golden_paw` and `egg_oracle_monolith`).
 */
export function onPvePropDamaged(
  world: WorldState,
  prop: PropState,
  attackerId: string | null,
  attackerTeam?: CombatantTeam,
): void {
  const pve = world.pve;
  if (!pve || !prop.anchorId) {
    return;
  }
  const attacker = attackerId ? findPlayer(world, attackerId) : undefined;
  const resolvedTeam = attacker?.team ?? attackerTeam ?? prop.lastHitTeam;
  if (resolvedTeam !== 'heroes') {
    return;
  }
  if (prop.anchorId === 'egg_golden_paw' && !pve.goldenPawTriggered) {
    triggerGoldenPawShrine(world, prop.x, prop.y, attackerId);
  } else if (prop.anchorId === 'egg_oracle_monolith' && !pve.oracleTriggered) {
    triggerOracleMonolith(world, prop.x, prop.y, attackerId);
  }
}

/**
 * Called whenever a stage prop is shattered (handles Corrupted Crystal Purge progress
 * and Easter egg anchors `egg_golden_paw`, `egg_arcade_triad_1..3`, `egg_oracle_monolith`).
 */
export function onPvePropDestroyed(
  world: WorldState,
  prop: PropState,
  attackerId: string | null,
  attackerTeam?: CombatantTeam,
): void {
  const pve = world.pve;
  if (!pve) {
    return;
  }

  // 1. Corrupted Crystal Purge progress
  if (prop.corrupted) {
    const idx = pve.corruptedCrystalIds.indexOf(prop.id);
    if (idx !== -1) {
      pve.corruptedCrystalIds.splice(idx, 1);
      pve.waveObjectiveProgress = Math.min(
        pve.waveObjectiveTarget,
        pve.waveObjectiveTarget - pve.corruptedCrystalIds.length,
      );
      if (
        pve.sideObjective &&
        pve.sideObjective.kind === 'crystal_speed' &&
        pve.sideObjective.status === 'active'
      ) {
        pve.sideObjective.progress = pve.waveObjectiveProgress;
      }
      world.events.push({
        k: 'float',
        text: `PURGED ${pve.waveObjectiveProgress}/${pve.waveObjectiveTarget}!`,
        textZh: `已净化 ${pve.waveObjectiveProgress}/${pve.waveObjectiveTarget}！`,
        x: prop.x,
        y: prop.y - 26,
        color: '#A855F7',
      });
    }
  }

  // 2. Guild bounty & Easter egg anchors (only heroes may discover/trigger PvE Easter eggs)
  const attacker = attackerId ? findPlayer(world, attackerId) : undefined;
  const resolvedTeam = attacker?.team ?? attackerTeam ?? prop.lastHitTeam;
  if (resolvedTeam !== 'heroes') {
    return;
  }
  recordBountyProgress(world, 'destroy_props', 1);
  if (prop.anchorId === 'egg_golden_paw' && !pve.goldenPawTriggered) {
    triggerGoldenPawShrine(world, prop.x, prop.y, attackerId);
  } else if (prop.anchorId === 'egg_oracle_monolith' && !pve.oracleTriggered) {
    triggerOracleMonolith(world, prop.x, prop.y, attackerId);
  } else if (prop.anchorId && ARCADE_TRIAD_ANCHORS.has(prop.anchorId)) {
    if (!pve.arcadeTriadBroken.includes(prop.anchorId)) {
      pve.arcadeTriadBroken.push(prop.anchorId);
    }
    if (pve.arcadeTriadBroken.length >= 3 && !pve.arcadeGhostTriggered) {
      pve.arcadeGhostTriggered = true;
      if (world.entities.length < MAX_ENTITIES_PER_ROOM) {
        world.entities.push({
          id: `pve_dev_ghost_${world.nextEngineEntitySeq++}`,
          ownerModId: ENGINE_OWNER_MOD_ID,
          kind: 'dev_ghost',
          visualKind: 'karma_duck',
          shape: 'circle',
          x: prop.x,
          y: prop.y - 54,
          vx: 0,
          vy: 0,
          radius: 26,
          solid: false,
          static: true,
          bounciness: 0,
          color: '#A855F7',
          emoji: '👾',
          ttl: 12,
          tag: 'easter_arcade_ghost',
          phase: 'active',
          label: 'DEV GHOST',
          labelZh: '像素彩蛋幽灵',
        });
      }
      dropLootBundle(world, prop.x, prop.y - 10, ['ult_core', 'ult_core']);
      unlockEasterEgg(world, 'easter_arcade_ghost', attackerId);
    }
  }
}
