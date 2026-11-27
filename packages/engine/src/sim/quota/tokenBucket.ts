import {
  ANNOUNCE_COOLDOWN_PER_MOD_SEC,
  APPLY_IMPULSE_RATE_PER_SEC,
  APPLY_IMPULSE_TARGET_WINDOW_BUDGET,
  APPLY_IMPULSE_TARGET_WINDOW_SEC,
  APPLY_RADIAL_FORCE_RATE_PER_SEC,
  MOD_ADD_DAMAGE_RATE_PER_SEC,
  MOD_ADD_ULT_CHARGE_RATE_PER_SEC,
  MOD_GIVE_WEAPON_RATE_PER_SEC,
  MOD_SPAWN_ITEM_RATE_PER_SEC,
  PARTICLES_RATE_PER_MOD_PER_SEC,
  PULSE_ARENA_SHRINK_COOLDOWN_SEC,
  SCREEN_SHAKE_RATE_PER_MOD_PER_SEC,
  SFX_RATE_PER_MOD_PER_SEC,
  SWAP_TELEPORT_RATE_PER_SEC,
} from '@monkeys-law/shared';

export const QUOTA_EPSILON = 1e-9;

/**
 * Monotonic virtual-clock token bucket driven strictly by `matchTick * DT`.
 */
export class VirtualTokenBucket {
  readonly capacity: number;
  readonly refillPerSec: number;
  private tokens: number;
  private lastRefillTime: number;

  constructor(capacity: number, refillPerSec: number, initialTimeSec = 0) {
    this.capacity = capacity;
    this.refillPerSec = refillPerSec;
    this.tokens = capacity;
    this.lastRefillTime = initialTimeSec;
  }

  private refill(nowSec: number): void {
    const elapsed = nowSec - this.lastRefillTime;
    if (elapsed > 0) {
      this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerSec);
      this.lastRefillTime = nowSec;
    }
  }

  canConsume(nowSec: number, cost = 1): boolean {
    this.refill(nowSec);
    return this.tokens + QUOTA_EPSILON >= cost;
  }

  tryConsume(nowSec: number, cost = 1): boolean {
    this.refill(nowSec);
    if (this.tokens + QUOTA_EPSILON >= cost) {
      this.tokens = Math.max(0, this.tokens - cost);
      return true;
    }
    return false;
  }

  reset(nowSec: number): void {
    this.tokens = this.capacity;
    this.lastRefillTime = nowSec;
  }
}

export interface ModBuckets {
  readonly impulse: VirtualTokenBucket;
  readonly radialForce: VirtualTokenBucket;
  readonly addDamage: VirtualTokenBucket;
  readonly addUltimateCharge: VirtualTokenBucket;
  readonly spawnItem: VirtualTokenBucket;
  readonly giveWeapon: VirtualTokenBucket;
  readonly swapTeleport: VirtualTokenBucket;
  readonly pulseShrink: VirtualTokenBucket;
  readonly sfx: VirtualTokenBucket;
  readonly particles: VirtualTokenBucket;
  readonly screenShake: VirtualTokenBucket;
  readonly announce: VirtualTokenBucket;
}

export interface ImpulseWindowEntry {
  readonly timeSec: number;
  readonly magnitude: number;
}

export interface TargetImpulseBudgetResult {
  readonly allowed: boolean;
  readonly ix: number;
  readonly iy: number;
  readonly appliedMagnitude: number;
}

export function createModBuckets(nowSec: number): ModBuckets {
  return {
    impulse: new VirtualTokenBucket(APPLY_IMPULSE_RATE_PER_SEC, APPLY_IMPULSE_RATE_PER_SEC, nowSec),
    radialForce: new VirtualTokenBucket(
      APPLY_RADIAL_FORCE_RATE_PER_SEC,
      APPLY_RADIAL_FORCE_RATE_PER_SEC,
      nowSec,
    ),
    addDamage: new VirtualTokenBucket(
      MOD_ADD_DAMAGE_RATE_PER_SEC,
      MOD_ADD_DAMAGE_RATE_PER_SEC,
      nowSec,
    ),
    addUltimateCharge: new VirtualTokenBucket(
      MOD_ADD_ULT_CHARGE_RATE_PER_SEC,
      MOD_ADD_ULT_CHARGE_RATE_PER_SEC,
      nowSec,
    ),
    spawnItem: new VirtualTokenBucket(
      MOD_SPAWN_ITEM_RATE_PER_SEC,
      MOD_SPAWN_ITEM_RATE_PER_SEC,
      nowSec,
    ),
    giveWeapon: new VirtualTokenBucket(
      MOD_GIVE_WEAPON_RATE_PER_SEC,
      MOD_GIVE_WEAPON_RATE_PER_SEC,
      nowSec,
    ),
    swapTeleport: new VirtualTokenBucket(
      SWAP_TELEPORT_RATE_PER_SEC,
      SWAP_TELEPORT_RATE_PER_SEC,
      nowSec,
    ),
    pulseShrink: new VirtualTokenBucket(1, 1 / PULSE_ARENA_SHRINK_COOLDOWN_SEC, nowSec),
    sfx: new VirtualTokenBucket(SFX_RATE_PER_MOD_PER_SEC, SFX_RATE_PER_MOD_PER_SEC, nowSec),
    particles: new VirtualTokenBucket(
      PARTICLES_RATE_PER_MOD_PER_SEC,
      PARTICLES_RATE_PER_MOD_PER_SEC,
      nowSec,
    ),
    screenShake: new VirtualTokenBucket(
      SCREEN_SHAKE_RATE_PER_MOD_PER_SEC,
      SCREEN_SHAKE_RATE_PER_MOD_PER_SEC,
      nowSec,
    ),
    announce: new VirtualTokenBucket(1, 1 / ANNOUNCE_COOLDOWN_PER_MOD_SEC, nowSec),
  };
}

export function resetModBuckets(buckets: ModBuckets, nowSec: number): void {
  buckets.impulse.reset(nowSec);
  buckets.radialForce.reset(nowSec);
  buckets.addDamage.reset(nowSec);
  buckets.addUltimateCharge.reset(nowSec);
  buckets.spawnItem.reset(nowSec);
  buckets.giveWeapon.reset(nowSec);
  buckets.swapTeleport.reset(nowSec);
  buckets.pulseShrink.reset(nowSec);
  buckets.sfx.reset(nowSec);
  buckets.particles.reset(nowSec);
  buckets.screenShake.reset(nowSec);
  buckets.announce.reset(nowSec);
}

export function consumeImpulseWindowBudget(
  windows: Map<string, ImpulseWindowEntry[]>,
  targetId: string,
  ix: number,
  iy: number,
  nowSec: number,
): TargetImpulseBudgetResult {
  const mag = Math.hypot(ix, iy);
  if (!Number.isFinite(mag) || mag <= 0) {
    return { allowed: true, ix: 0, iy: 0, appliedMagnitude: 0 };
  }

  let entries = windows.get(targetId);
  if (!entries) {
    entries = [];
    windows.set(targetId, entries);
  }

  let writeIdx = 0;
  let used = 0;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry && nowSec - entry.timeSec < APPLY_IMPULSE_TARGET_WINDOW_SEC - QUOTA_EPSILON) {
      entries[writeIdx++] = entry;
      used += entry.magnitude;
    }
  }
  entries.length = writeIdx;

  const remaining = Math.max(0, APPLY_IMPULSE_TARGET_WINDOW_BUDGET - used);
  if (remaining <= QUOTA_EPSILON) {
    return { allowed: false, ix: 0, iy: 0, appliedMagnitude: 0 };
  }

  let appliedIx = ix;
  let appliedIy = iy;
  let appliedMag = mag;
  if (mag > remaining) {
    const factor = remaining / mag;
    appliedIx = ix * factor;
    appliedIy = iy * factor;
    appliedMag = remaining;
  }

  entries.push({ timeSec: nowSec, magnitude: appliedMag });
  return { allowed: true, ix: appliedIx, iy: appliedIy, appliedMagnitude: appliedMag };
}
