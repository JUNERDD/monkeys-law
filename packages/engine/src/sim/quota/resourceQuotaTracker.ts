import {
  ANNOUNCE_COOLDOWN_ROOM_SEC,
  DT,
  MAX_ENTITIES_PER_MOD,
  MAX_ENTITIES_PER_ROOM,
  MAX_ZONES_PER_MOD,
  MAX_ZONES_PER_ROOM,
  PARTICLES_RATE_ROOM_PER_SEC,
  PULSE_ARENA_SHRINK_ROUND_BUDGET,
  SFX_RATE_ROOM_PER_SEC,
} from '@monkeys-law/shared';
import { recomputeAllModifiers, removeModFromRegistry, type WorldState } from '../world.js';
import {
  VirtualTokenBucket,
  consumeImpulseWindowBudget,
  createModBuckets,
  resetModBuckets,
  type ImpulseWindowEntry,
  type ModBuckets,
  type TargetImpulseBudgetResult,
} from './tokenBucket.js';

/**
 * Single Source of Truth for per-mod and room-wide simulation resource quotas
 * and virtual-clock token-bucket rate limiters.
 */
export class ResourceQuotaTracker {
  private readonly modBuckets = new Map<string, ModBuckets>();
  private readonly targetImpulseWindows = new Map<string, ImpulseWindowEntry[]>();
  private roundShrinkUsed = 0;

  private readonly globalSfx: VirtualTokenBucket;
  private readonly globalParticles: VirtualTokenBucket;
  private readonly globalAnnounce: VirtualTokenBucket;
  private currentVirtualTimeSec = 0;

  constructor(initialMatchTick = 0) {
    const initialTimeSec = initialMatchTick * DT;
    this.currentVirtualTimeSec = initialTimeSec;
    this.globalSfx = new VirtualTokenBucket(
      SFX_RATE_ROOM_PER_SEC,
      SFX_RATE_ROOM_PER_SEC,
      initialTimeSec,
    );
    this.globalParticles = new VirtualTokenBucket(
      PARTICLES_RATE_ROOM_PER_SEC,
      PARTICLES_RATE_ROOM_PER_SEC,
      initialTimeSec,
    );
    this.globalAnnounce = new VirtualTokenBucket(1, 1 / ANNOUNCE_COOLDOWN_ROOM_SEC, initialTimeSec);
  }

  private getOrCreateModBuckets(modId: string, nowSec: number): ModBuckets {
    let buckets = this.modBuckets.get(modId);
    if (!buckets) {
      buckets = createModBuckets(nowSec);
      this.modBuckets.set(modId, buckets);
    }
    return buckets;
  }

  private advanceTime(matchTick: number): number {
    const nowSec = matchTick * DT;
    if (nowSec > this.currentVirtualTimeSec) {
      this.currentVirtualTimeSec = nowSec;
    }
    return this.currentVirtualTimeSec;
  }

  private consumeModBucket(modId: string, matchTick: number, key: keyof ModBuckets): boolean {
    const nowSec = this.advanceTime(matchTick);
    return this.getOrCreateModBuckets(modId, nowSec)[key].tryConsume(nowSec);
  }

  private consumeModAndGlobalBucket(
    modId: string,
    matchTick: number,
    key: 'sfx' | 'particles' | 'announce',
    globalBucket: VirtualTokenBucket,
  ): boolean {
    const nowSec = this.advanceTime(matchTick);
    const modBucket = this.getOrCreateModBuckets(modId, nowSec)[key];
    if (!modBucket.canConsume(nowSec) || !globalBucket.canConsume(nowSec)) {
      return false;
    }
    modBucket.tryConsume(nowSec);
    globalBucket.tryConsume(nowSec);
    return true;
  }

  resetRoundCounters(currentMatchTick: number): void {
    const nowSec = Math.max(this.currentVirtualTimeSec, currentMatchTick * DT);
    this.currentVirtualTimeSec = nowSec;
    this.roundShrinkUsed = 0;
    this.targetImpulseWindows.clear();
    this.globalSfx.reset(nowSec);
    this.globalParticles.reset(nowSec);
    this.globalAnnounce.reset(nowSec);
    for (const buckets of this.modBuckets.values()) {
      resetModBuckets(buckets, nowSec);
    }
  }

  countEntitiesOwnedBy(world: WorldState, modId: string): number {
    let count = 0;
    for (let i = 0; i < world.entities.length; i++) {
      if (world.entities[i]?.ownerModId === modId) {
        count++;
      }
    }
    return count;
  }

  canSpawnEntity(world: WorldState, modId: string): boolean {
    return (
      world.entities.length < MAX_ENTITIES_PER_ROOM &&
      this.countEntitiesOwnedBy(world, modId) < MAX_ENTITIES_PER_MOD
    );
  }

  countZonesOwnedBy(world: WorldState, modId: string): number {
    let count = 0;
    for (let i = 0; i < world.zones.length; i++) {
      if (world.zones[i]?.ownerModId === modId) {
        count++;
      }
    }
    return count;
  }

  canSpawnZone(world: WorldState, modId: string): boolean {
    return (
      world.zones.length < MAX_ZONES_PER_ROOM &&
      this.countZonesOwnedBy(world, modId) < MAX_ZONES_PER_MOD
    );
  }

  cleanupModResources(
    world: WorldState,
    modId: string,
  ): {
    removedEntities: number;
    removedZones: number;
  } {
    let removedEntities = 0;
    for (let i = world.entities.length - 1; i >= 0; i--) {
      if (world.entities[i]?.ownerModId === modId) {
        world.entities.splice(i, 1);
        removedEntities++;
      }
    }

    let removedZones = 0;
    for (let i = world.zones.length - 1; i >= 0; i--) {
      if (world.zones[i]?.ownerModId === modId) {
        world.zones.splice(i, 1);
        removedZones++;
      }
    }

    removeModFromRegistry(world.modifiers, modId);
    this.modBuckets.delete(modId);
    recomputeAllModifiers(world);

    return { removedEntities, removedZones };
  }

  tryConsumeImpulse(modId: string, matchTick: number): boolean {
    return this.consumeModBucket(modId, matchTick, 'impulse');
  }

  tryConsumeAddDamage(modId: string, matchTick: number): boolean {
    return this.consumeModBucket(modId, matchTick, 'addDamage');
  }

  tryConsumeAddUltimateCharge(modId: string, matchTick: number): boolean {
    return this.consumeModBucket(modId, matchTick, 'addUltimateCharge');
  }

  tryConsumeSpawnItem(modId: string, matchTick: number): boolean {
    return this.consumeModBucket(modId, matchTick, 'spawnItem');
  }

  tryConsumeGiveWeapon(modId: string, matchTick: number): boolean {
    return this.consumeModBucket(modId, matchTick, 'giveWeapon');
  }

  consumeTargetImpulseBudget(
    targetId: string,
    ix: number,
    iy: number,
    matchTick: number,
  ): TargetImpulseBudgetResult {
    const nowSec = this.advanceTime(matchTick);
    return consumeImpulseWindowBudget(this.targetImpulseWindows, targetId, ix, iy, nowSec);
  }

  tryConsumeRadialForce(modId: string, matchTick: number): boolean {
    return this.consumeModBucket(modId, matchTick, 'radialForce');
  }

  tryConsumeSwapTeleport(modId: string, matchTick: number): boolean {
    return this.consumeModBucket(modId, matchTick, 'swapTeleport');
  }

  tryConsumePulseShrink(modId: string, matchTick: number): boolean {
    return this.consumeModBucket(modId, matchTick, 'pulseShrink');
  }

  getRemainingRoundShrinkBudget(): number {
    return Math.max(0, PULSE_ARENA_SHRINK_ROUND_BUDGET - this.roundShrinkUsed);
  }

  getRoundShrinkUsed(): number {
    return this.roundShrinkUsed;
  }

  recordRoundShrink(amount: number): void {
    if (amount > 0 && Number.isFinite(amount)) {
      this.roundShrinkUsed = Math.min(
        PULSE_ARENA_SHRINK_ROUND_BUDGET,
        this.roundShrinkUsed + amount,
      );
    }
  }

  tryConsumeSfx(modId: string, matchTick: number): boolean {
    return this.consumeModAndGlobalBucket(modId, matchTick, 'sfx', this.globalSfx);
  }

  tryConsumeParticles(modId: string, matchTick: number): boolean {
    return this.consumeModAndGlobalBucket(modId, matchTick, 'particles', this.globalParticles);
  }

  tryConsumeScreenShake(modId: string, matchTick: number): boolean {
    return this.consumeModBucket(modId, matchTick, 'screenShake');
  }

  tryConsumeAnnounce(modId: string, matchTick: number): boolean {
    return this.consumeModAndGlobalBucket(modId, matchTick, 'announce', this.globalAnnounce);
  }
}
