import {
  APPLY_IMPULSE_MAX,
  APPLY_IMPULSE_MIN,
  APPLY_RADIAL_FORCE_RADIUS_MAX,
  APPLY_RADIAL_FORCE_RADIUS_MIN,
  APPLY_RADIAL_FORCE_STRENGTH_MAX,
  APPLY_RADIAL_FORCE_STRENGTH_MIN,
  DAMAGE_PCT_MAX,
  DAMAGE_PCT_MIN,
  MOD_ADD_DAMAGE_MAX,
  MOD_ADD_DAMAGE_MIN,
  MOD_ADD_ULT_CHARGE_MAX,
  MOD_ADD_ULT_CHARGE_MIN,
  TERMINAL_SPEED,
  clamp,
  clampVector2D,
  isFiniteNumber,
} from '@monkeys-law/shared';
import type { MapPickupKind } from '@monkeys-law/shared';
import {
  addPlayerUltimateCharge,
  applyWeaponGrantToPlayer,
  createEmptyTickPhysicsEvents,
} from '../combat.js';
import { applyExplosionToTerrainAndProps } from '../destruction.js';
import {
  checkBossPhaseTransitions,
  finalizePveEnemyDefeat,
  tryTriggerCh20ClashLockHold,
} from '../pve.js';
import { findEntityIndex, findPlayer, getWorldClampBounds } from '../world.js';
import type { CommandApplyContext, CommandOutcome } from './types.js';
import { VALID_MAP_PICKUP_KIND_SET, isNonEmptyString, isPlainObject } from './validation.js';

export function applyAddDamage(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker, matchTick } = ctx;
  const playerId = cmd['playerId'];
  const delta = cmd['delta'];
  if (!isNonEmptyString(playerId) || !isFiniteNumber(delta)) {
    return 'violation';
  }
  const player = findPlayer(world, playerId);
  if (!player || player.lifecycle !== 'ALIVE') {
    return 'benign_drop';
  }
  if (!quotaTracker.tryConsumeAddDamage(modId, matchTick)) {
    return 'rate_limited';
  }
  const clampedDelta = clamp(delta, MOD_ADD_DAMAGE_MIN, MOD_ADD_DAMAGE_MAX);
  player.damagePct = clamp(player.damagePct + clampedDelta, DAMAGE_PCT_MIN, DAMAGE_PCT_MAX);
  if (clampedDelta > 0) {
    if (world.pve && player.role === 'courier' && player.team === 'neutral') {
      world.pve.mercyCourierDamaged = true;
    }
    if (player.maxHp > 0) {
      const inCh20ClashHold =
        player.role === 'boss' &&
        player.enemyKind === 'censor_vellum' &&
        world.pve?.activeCutscene?.scriptId === 'beat_ch20_one_percent_socratic_clash';
      player.hp = Math.max(inCh20ClashHold ? 1 : 0, player.hp - clampedDelta);
      if (tryTriggerCh20ClashLockHold(world, player) || inCh20ClashHold) {
        player.hp = Math.max(1, player.hp);
      } else if (player.hp <= 0) {
        finalizePveEnemyDefeat(world, player, null, 'hp');
      } else if (player.role === 'boss') {
        checkBossPhaseTransitions(world, player);
      }
    }
  }
  return 'applied';
}

export function applyImpulse(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker, matchTick } = ctx;
  const targetId = cmd['targetId'];
  const ix = cmd['ix'];
  const iy = cmd['iy'];
  if (!isNonEmptyString(targetId) || !isFiniteNumber(ix) || !isFiniteNumber(iy)) {
    return 'violation';
  }
  if (!quotaTracker.tryConsumeImpulse(modId, matchTick)) {
    return 'rate_limited';
  }

  const clampedIx = clamp(ix, APPLY_IMPULSE_MIN, APPLY_IMPULSE_MAX);
  const clampedIy = clamp(iy, APPLY_IMPULSE_MIN, APPLY_IMPULSE_MAX);

  const player = findPlayer(world, targetId);
  if (player) {
    if (player.lifecycle !== 'ALIVE') {
      return 'benign_drop';
    }
    if (player.impulseImmuneTimer > 0) {
      return 'rate_limited';
    }
    const scaledIx = clampedIx * player.mods.knockbackTakenMult;
    const scaledIy = clampedIy * player.mods.knockbackTakenMult;
    const budget = quotaTracker.consumeTargetImpulseBudget(
      player.id,
      scaledIx,
      scaledIy,
      matchTick,
    );
    if (!budget.allowed) {
      return 'rate_limited';
    }
    const nextVel = clampVector2D(player.vx + budget.ix, player.vy + budget.iy, TERMINAL_SPEED);
    player.vx = nextVel.x;
    player.vy = nextVel.y;
    if (budget.iy < -40) {
      player.grounded = false;
      player.standingPlatformId = null;
    }
    return 'applied';
  }

  const entityIdx = findEntityIndex(world, targetId);
  if (entityIdx !== -1) {
    const entity = world.entities[entityIdx];
    if (entity) {
      if (entity.static || entity.pickupKind !== undefined) {
        return 'benign_drop';
      }
      const nextVel = clampVector2D(entity.vx + clampedIx, entity.vy + clampedIy, TERMINAL_SPEED);
      entity.vx = nextVel.x;
      entity.vy = nextVel.y;
      return 'applied';
    }
  }

  return 'benign_drop';
}

export function applyRadialForce(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker, matchTick } = ctx;
  const x = cmd['x'];
  const y = cmd['y'];
  const radius = cmd['radius'];
  const strength = cmd['strength'];
  const opts = cmd['opts'];
  if (
    !isFiniteNumber(x) ||
    !isFiniteNumber(y) ||
    !isFiniteNumber(radius) ||
    !isFiniteNumber(strength) ||
    (opts !== undefined && !isPlainObject(opts))
  ) {
    return 'violation';
  }
  if (!quotaTracker.tryConsumeRadialForce(modId, matchTick)) {
    return 'rate_limited';
  }

  const radialBounds = getWorldClampBounds(world);
  const cx = clamp(x, radialBounds.left, radialBounds.right);
  const cy = clamp(y, radialBounds.top, radialBounds.bottom);
  const clampedRadius = clamp(radius, APPLY_RADIAL_FORCE_RADIUS_MIN, APPLY_RADIAL_FORCE_RADIUS_MAX);
  const clampedStrength = clamp(
    strength,
    APPLY_RADIAL_FORCE_STRENGTH_MIN,
    APPLY_RADIAL_FORCE_STRENGTH_MAX,
  );
  const excludePlayerId =
    isPlainObject(opts) && typeof opts['excludePlayerId'] === 'string'
      ? opts['excludePlayerId']
      : undefined;
  const affectEntities = isPlainObject(opts) && opts['affectEntities'] === true;

  for (let pIdx = 0; pIdx < world.players.length; pIdx++) {
    const p = world.players[pIdx];
    if (!p || p.lifecycle !== 'ALIVE' || p.id === excludePlayerId || p.impulseImmuneTimer > 0) {
      continue;
    }
    const dx = p.x - cx;
    const dy = p.y - cy;
    const d = Math.hypot(dx, dy);
    if (d > clampedRadius) {
      continue;
    }
    const nx = d > 1e-4 ? dx / d : 1;
    const ny = d > 1e-4 ? dy / d : 0;
    const falloff = 1 - (d / clampedRadius) * 0.5;
    const rawMag = clampedStrength * falloff * p.mods.knockbackTakenMult;
    const budget = quotaTracker.consumeTargetImpulseBudget(
      p.id,
      nx * rawMag,
      ny * rawMag,
      matchTick,
    );
    if (!budget.allowed) {
      continue;
    }
    const nextVel = clampVector2D(p.vx + budget.ix, p.vy + budget.iy, TERMINAL_SPEED);
    p.vx = nextVel.x;
    p.vy = nextVel.y;
    if (budget.iy < -40) {
      p.grounded = false;
      p.standingPlatformId = null;
    }
  }

  if (affectEntities) {
    for (let eIdx = 0; eIdx < world.entities.length; eIdx++) {
      const e = world.entities[eIdx];
      if (!e || e.static || e.pickupKind !== undefined) {
        continue;
      }
      const dx = e.x - cx;
      const dy = e.y - cy;
      const d = Math.hypot(dx, dy);
      if (d > clampedRadius) {
        continue;
      }
      const nx = d > 1e-4 ? dx / d : 1;
      const ny = d > 1e-4 ? dy / d : 0;
      const falloff = 1 - (d / clampedRadius) * 0.5;
      const rawMag = clampedStrength * falloff;
      const nextVel = clampVector2D(e.vx + nx * rawMag, e.vy + ny * rawMag, TERMINAL_SPEED);
      e.vx = nextVel.x;
      e.vy = nextVel.y;
    }
  }

  // Mod radial blasts can also damage nearby destructible terrain & stage props
  if (Math.abs(clampedStrength) >= 120) {
    const blastDmg = clamp(Math.round(Math.abs(clampedStrength) * 0.06), 10, 42);
    applyExplosionToTerrainAndProps(
      world,
      cx,
      cy,
      clampedRadius,
      blastDmg,
      Math.abs(clampedStrength) * 0.75,
      null,
      createEmptyTickPhysicsEvents(),
    );
  }

  return 'applied';
}

export function applyGiveWeapon(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker, matchTick } = ctx;
  const playerId = cmd['playerId'];
  const kind = cmd['kind'];
  const rawUses = cmd['uses'];
  if (
    !isNonEmptyString(playerId) ||
    typeof kind !== 'string' ||
    !VALID_MAP_PICKUP_KIND_SET.has(kind) ||
    (rawUses !== undefined && !isFiniteNumber(rawUses))
  ) {
    return 'violation';
  }
  const player = findPlayer(world, playerId);
  if (!player || player.lifecycle !== 'ALIVE') {
    return 'benign_drop';
  }
  if (!quotaTracker.tryConsumeGiveWeapon(modId, matchTick)) {
    return 'rate_limited';
  }
  const uses = rawUses !== undefined ? clamp(Math.round(rawUses), 1, 10) : undefined;
  applyWeaponGrantToPlayer(world, player, kind as MapPickupKind, uses);
  return 'applied';
}

export function applyAddUltimateCharge(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker, matchTick } = ctx;
  const playerId = cmd['playerId'];
  const delta = cmd['delta'];
  if (!isNonEmptyString(playerId) || !isFiniteNumber(delta)) {
    return 'violation';
  }
  const player = findPlayer(world, playerId);
  if (!player || player.lifecycle !== 'ALIVE') {
    return 'benign_drop';
  }
  if (!quotaTracker.tryConsumeAddUltimateCharge(modId, matchTick)) {
    return 'rate_limited';
  }
  const clampedDelta = clamp(delta, MOD_ADD_ULT_CHARGE_MIN, MOD_ADD_ULT_CHARGE_MAX);
  addPlayerUltimateCharge(world, player, clampedDelta);
  return 'applied';
}
