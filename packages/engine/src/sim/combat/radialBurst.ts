import { BELT_AOE_Z_TOLERANCE, isWithinZLane } from '../pve/beltScroll.js';
import { areHostileCombatants, type PlayerState, type WorldState } from '../world.js';
import type { TickPhysicsEvents } from './combatTypes.js';
import { applyCombatHit } from './hitResolution.js';

export interface RadialBurstHitConfig {
  readonly radius: number;
  readonly damage: number;
  readonly baseKb: number;
  readonly kbScaling: number;
  readonly dirY: number;
  readonly attackKind: string;
  readonly fixedSignDirX?: number;
  readonly shieldBreakMult?: number;
}

/**
 * Applies a radial melee/special shockwave hit around `player` to all living hostile combatants
 * within `config.radius + target.radius`, recording hits in `player.attackHitTargets` and `hitPlayerIds`.
 */
export function applyRadialSpecialBurst(
  world: WorldState,
  player: PlayerState,
  events: TickPhysicsEvents,
  hitPlayerIds: string[],
  config: RadialBurstHitConfig,
): void {
  const targets = world.players.slice();
  for (let j = 0; j < targets.length; j++) {
    const other = targets[j];
    if (
      !other ||
      other.id === player.id ||
      other.lifecycle !== 'ALIVE' ||
      !areHostileCombatants(player, other) ||
      !isWithinZLane(world, player.z, other.z, BELT_AOE_Z_TOLERANCE)
    ) {
      continue;
    }
    const dx = other.x - player.x;
    const dy = other.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d <= config.radius + other.radius) {
      const dirX =
        config.fixedSignDirX !== undefined
          ? dx >= 0
            ? config.fixedSignDirX
            : -config.fixedSignDirX
          : d > 1e-4
            ? dx / d
            : player.facing;
      const outcome = applyCombatHit(world, events, {
        attacker: player,
        victim: other,
        damage: config.damage,
        baseKb: config.baseKb,
        kbScaling: config.kbScaling,
        dirX,
        dirY: config.dirY,
        attackKind: config.attackKind,
        ...(config.shieldBreakMult !== undefined
          ? { shieldBreakMult: config.shieldBreakMult }
          : {}),
      });
      if (outcome === 'hit') {
        hitPlayerIds.push(other.id);
      }
      player.attackHitTargets.add(other.id);
    }
  }
}
