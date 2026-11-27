import { DT } from '@monkeys-law/shared';
import type { ModCommand } from '@monkeys-law/shared';
import type { ResourceQuotaTracker } from '../quotaTracker.js';
import type { WorldState } from '../world.js';
import {
  applyAnnounce,
  applyPlaySfx,
  applyPulseArenaShrink,
  applyScreenShake,
  applySetArenaRule,
  applySpawnParticles,
} from './arenaSensoryCommands.js';
import {
  applyDestroyEntity,
  applySpawnEntity,
  applySpawnItem,
  applySpawnLoot,
  applyUpdateEntity,
} from './entityCommands.js';
import { applyDestroyZone, applySpawnZone } from './zoneCommands.js';
import {
  applyAddDamage,
  applyAddUltimateCharge,
  applyGiveWeapon,
  applyImpulse,
  applyRadialForce,
} from './playerCombatCommands.js';
import {
  applyClearPlayerMod,
  applySetGlobalPlayerMod,
  applySetPlayerMod,
  applySetTeamMod,
  applySwapPlayers,
  applyTeleportPlayer,
} from './playerStateCommands.js';
import type { CommandApplyContext, CommandApplyReport, CommandHandler } from './types.js';
import { isPlainObject } from './validation.js';

const COMMAND_HANDLERS: Readonly<Record<string, CommandHandler>> = {
  spawnEntity: applySpawnEntity,
  spawnItem: applySpawnItem,
  spawnLoot: applySpawnLoot,
  updateEntity: applyUpdateEntity,
  destroyEntity: applyDestroyEntity,
  spawnZone: applySpawnZone,
  destroyZone: applyDestroyZone,
  addDamage: applyAddDamage,
  applyImpulse,
  applyRadialForce,
  swapPlayers: applySwapPlayers,
  teleportPlayer: applyTeleportPlayer,
  setPlayerMod: applySetPlayerMod,
  clearPlayerMod: applyClearPlayerMod,
  setGlobalPlayerMod: applySetGlobalPlayerMod,
  setTeamMod: applySetTeamMod,
  setArenaRule: applySetArenaRule,
  pulseArenaShrink: applyPulseArenaShrink,
  playSfx: applyPlaySfx,
  spawnParticles: applySpawnParticles,
  screenShake: applyScreenShake,
  announce: applyAnnounce,
  giveWeapon: applyGiveWeapon,
  addUltimateCharge: applyAddUltimateCharge,
};

/**
 * Consumes a batch of all 22 `ModCommand` primitives emitted by a sandbox execution for `modId`,
 * enforcing finite-number sanitization, ownership boundaries, anti-insta-kill clamps,
 * entity/zone quotas, and monotonic virtual-time token buckets.
 *
 * Benign quota caps and rate-limit drops are counted in `quotaCapped` / `rateLimited`
 * and NEVER increment `invalidViolations`.
 */
export function applyModCommands(
  world: WorldState,
  modId: string,
  commands: readonly ModCommand[],
  quotaTracker: ResourceQuotaTracker,
): CommandApplyReport {
  let applied = 0;
  let rejected = 0;
  let rateLimited = 0;
  let quotaCapped = 0;
  let invalidViolations = 0;
  let observedEffects = 0;

  const matchTick = world.matchTick;
  const ctx: CommandApplyContext = {
    world,
    modId,
    quotaTracker,
    matchTick,
    nowSec: matchTick * DT,
  };

  for (let i = 0; i < commands.length; i++) {
    const cmd = commands[i] as unknown;
    if (!isPlainObject(cmd) || typeof cmd['type'] !== 'string') {
      rejected++;
      invalidViolations++;
      continue;
    }

    const handler = Object.prototype.hasOwnProperty.call(COMMAND_HANDLERS, cmd['type'])
      ? COMMAND_HANDLERS[cmd['type']]
      : undefined;
    const outcome = handler ? handler(ctx, cmd) : 'violation';

    switch (outcome) {
      case 'applied':
        applied++;
        observedEffects++;
        break;
      case 'violation':
        rejected++;
        invalidViolations++;
        break;
      case 'rate_limited':
        rejected++;
        rateLimited++;
        break;
      case 'quota_capped':
        rejected++;
        quotaCapped++;
        break;
      case 'benign_drop':
        rejected++;
        break;
    }
  }

  return {
    total: commands.length,
    applied,
    rejected,
    rateLimited,
    quotaCapped,
    invalidViolations,
    observedEffects,
  };
}
