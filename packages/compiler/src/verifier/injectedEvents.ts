import type { StepOptions, WorldState } from '@monkeys-law/engine';
import type { QuickJsModRuntime } from '@monkeys-law/sandbox';
import type { EntityHitEvent } from '@monkeys-law/shared';

/**
 * Builds deterministic synthetic hook events for ticks 3, 5, 7, 8, 9, 11, and 16 so
 * every one of the 8 runtime hooks is exercised during the 20-tick dry-run.
 */
export function buildInjectedHookEventsForTick(
  tick: number,
  world: WorldState,
  runtime: QuickJsModRuntime,
  modId: string,
  totalPlayers: number,
): StepOptions['injectedHookEvents'] {
  const p0 = world.players[0]!;
  const p1 = world.players[1]!;
  const pLast = world.players[world.players.length - 1]!;

  if (tick === 3) {
    return {
      dashEvents: [
        {
          playerId: p0.id,
          x: p0.x,
          y: p0.y,
          dirX: p0.aimX || p0.facing || 1,
          dirY: p0.aimY || 0,
        },
      ],
    };
  }
  if (tick === 5) {
    return {
      abilityEvents: [
        {
          playerId: p0.id,
          x: p0.x,
          y: p0.y,
          aimX: p0.aimX || p0.facing || 1,
          aimY: p0.aimY || 0,
          hitPlayerIds: [p1.id],
        },
      ],
    };
  }
  if (tick === 7) {
    return {
      collideEvents: [
        {
          playerAId: p0.id,
          playerBId: p1.id,
          x: (p0.x + p1.x) / 2,
          y: (p0.y + p1.y) / 2,
          relSpeed: 340,
          wasDash: true,
        },
      ],
    };
  }
  if (tick === 8) {
    return {
      playerHitEvents: [
        {
          attackerId: p0.id,
          targetId: p1.id,
          damageDealt: 14,
          damagePct: p1.damagePct + 14,
          knockback: 310,
          x: p1.x,
          y: p1.y,
          attackKind: 'side_smash',
        },
      ],
    };
  }
  if (tick === 9) {
    return {
      playerHitEvents: [
        {
          attackerId: p0.id,
          targetId: p1.id,
          damageDealt: 12,
          damagePct: p1.damagePct + 12,
          knockback: 320,
          x: p1.x,
          y: p1.y,
          attackKind: 'down_air',
        },
      ],
    };
  }
  if (tick === 11) {
    const ownedEntity = world.entities.find((e) => e.ownerModId === modId);
    let entityHit: EntityHitEvent | null = null;
    if (ownedEntity) {
      entityHit = {
        entityId: ownedEntity.id,
        entityKind: ownedEntity.kind,
        ownerModId: ownedEntity.ownerModId,
        targetType: 'player',
        targetId: p1.id,
        x: ownedEntity.x,
        y: ownedEntity.y,
        relSpeed: 240,
      };
    } else if (runtime.hasHook(modId, 'onEntityHit')) {
      entityHit = {
        entityId: `${modId}:e:1`,
        entityKind: 'prop',
        ownerModId: modId,
        targetType: 'player',
        targetId: p1.id,
        x: p1.x,
        y: p1.y,
        relSpeed: 240,
      };
    }
    return entityHit ? { entityHitEvents: [entityHit] } : undefined;
  }
  if (tick === 16) {
    return {
      outEvents: [
        {
          playerId: pLast.id,
          killerId: p0.id,
          x: world.arena.blastZone.right + 20,
          y: 0,
          aliveCount: totalPlayers - 1,
        },
      ],
    };
  }
  return undefined;
}
