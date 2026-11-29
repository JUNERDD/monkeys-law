import {
  MAX_ENTITIES_PER_ROOM,
  ULTIMATE_CHARGE_MAX,
  clamp,
  getEffectiveAwakeningModifiers,
  type AttackSpec,
  type CombatantTeam,
  type EntityHitEvent,
  type PlayerAbilityEvent,
  type PlayerCollideEvent,
  type PlayerDashEvent,
  type PlayerHitEvent,
  type PlayerOutEvent,
} from '@monkeys-law/shared';
import {
  findPlayer,
  isPveSquadHero,
  type EngineProjectileKind,
  type EntityState,
  type PlayerState,
  type WorldState,
} from '../world.js';

export const DOUBLE_KO_WINDOW_TICKS = 45;
export const LAVA_TOUCH_DAMAGE_PCT = 22;
/** Horizontal half-span of the Magma Foundry 4x lava cauldron (outer abyss beyond remains open for Meteor Spikes). */
export const LAVA_CAULDRON_HALF_WIDTH = 1210;

/**
 * Canonical horizontal half-span of the active lava cauldron for the current arena.
 * Shared across player lava hazard stepping and stage-prop lava destruction.
 */
export function getLavaCauldronHalfWidth(world: WorldState): number {
  return world.arena.mapId === 'magma_foundry'
    ? LAVA_CAULDRON_HALF_WIDTH
    : Math.max(
        LAVA_CAULDRON_HALF_WIDTH,
        (world.arena.playableBounds.right - world.arena.playableBounds.left) * 0.46,
      );
}

export interface BlastPulse {
  readonly x: number;
  readonly y: number;
  readonly z?: number;
  readonly radius: number;
  readonly damage: number;
  readonly kb: number;
  readonly attackerId: string | null;
  readonly attackerTeam?: CombatantTeam;
}

export interface TickPhysicsEvents {
  readonly dashEvents: PlayerDashEvent[];
  readonly abilityEvents: PlayerAbilityEvent[];
  readonly collideEvents: PlayerCollideEvent[];
  readonly entityHitEvents: EntityHitEvent[];
  readonly outEvents: PlayerOutEvent[];
  readonly playerHitEvents: PlayerHitEvent[];
  readonly blastPulses: BlastPulse[];
}

export function createEmptyTickPhysicsEvents(): TickPhysicsEvents {
  return {
    dashEvents: [],
    abilityEvents: [],
    collideEvents: [],
    entityHitEvents: [],
    outEvents: [],
    playerHitEvents: [],
    blastPulses: [],
  };
}

export function pushCoalescedShake(world: WorldState, intensity: number, ms: number): void {
  for (let i = 0; i < world.events.length; i++) {
    const ev = world.events[i];
    if (ev && ev.k === 'shake') {
      world.events[i] = {
        k: 'shake',
        intensity: Math.max(ev.intensity, intensity),
        ms: Math.max(ev.ms, ms),
      };
      return;
    }
  }
  world.events.push({ k: 'shake', intensity, ms });
}

export interface CombatHitParams {
  readonly attacker: PlayerState | null;
  readonly attackerTeam?: CombatantTeam;
  readonly victim: PlayerState;
  readonly damage: number;
  readonly baseKb: number;
  readonly kbScaling: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly attackKind: string;
  readonly chargeLaunchMult?: number;
  readonly chargeDamageMult?: number;
  readonly isMeteor?: boolean;
  readonly projectileEntity?: EntityState;
  readonly ignoreShield?: boolean;
  readonly shieldBreakMult?: number;
  readonly isUltimateHit?: boolean;
  readonly isWeaponHit?: boolean;
  readonly ignoreCounter?: boolean;
  /**
   * Explicitly unlocks `attacker.canHitCancel` on a clean hit. Defaults to `false` and is ONLY
   * set `true` by direct active attack hitbox hits in `resolveActiveAttackHitboxes` (never by
   * projectiles, traps, bombs, beams, columns, stage props, or zones).
   */
  readonly allowHitCancel?: boolean;
  /**
   * Marks hits originating from detached/remote hazards (bombs, mines, traps, beams, columns,
   * static pylons, stage props, or zones) so Perfect Parry negates damage to the defender without
   * stunning the remote owner across the stage or reflecting static structures.
   */
  readonly isRemoteHazard?: boolean;
}

export type CombatHitOutcome = 'hit' | 'blocked' | 'parried' | 'ignored';

export type HitCancelTarget =
  | 'jab_2'
  | 'jab_3'
  | 'forward_tilt'
  | 'up_tilt'
  | 'forward_air'
  | 'up_air'
  | 'down_air'
  | 'special'
  | 'up_special'
  | 'down_special'
  | 'ultimate'
  | 'jump'
  | 'katana_slash';

export interface ResolvedHitbox {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly damage: number;
  readonly baseKb: number;
  readonly kbScaling: number;
  readonly angleDeg: number;
  readonly attackKind: string;
  readonly chargeLaunchMult: number;
  readonly chargeDamageMult: number;
  readonly isMeteor: boolean;
  readonly shieldBreakMult?: number;
  readonly isWeaponHit?: boolean;
  readonly breaksTerrain?: boolean;
}

const NON_REFLECTABLE_PROJECTILE_KINDS: ReadonlySet<EngineProjectileKind> = new Set([
  'rail_beam',
  'solar_beam',
  'lightning_strike',
  'arena_geyser',
  'tesla_pylon',
  'vault_trap',
  'petal_bomb',
  'supply_crate',
  'spring_mine_trap',
]);

/**
 * Canonical projectile reflect-eligibility predicate shared by Perfect Parry and
 * Gilded's `vault_reflect`. Excludes static structures, beams/columns, deployed
 * turrets/traps, and supply airlift crates.
 */
export function isReflectableProjectileEntity(ent: EntityState): boolean {
  if (!ent.projectileKind || ent.static) {
    return false;
  }
  return !NON_REFLECTABLE_PROJECTILE_KINDS.has(ent.projectileKind);
}

export function reflectProjectileEntity(
  ent: EntityState,
  newOwner: PlayerState,
  vxMult: number,
  vyMult: number,
  minTtlSec: number,
): void {
  ent.vx = -ent.vx * vxMult;
  ent.vy = -ent.vy * vyMult;
  ent.ownerPlayerId = newOwner.id;
  ent.ownerTeam = newOwner.team;
  ent.reflected = true;
  ent.ttl = Math.max(ent.ttl, minTtlSec);
}

/**
 * Adds (or subtracts) Ultimate meter charge in `[0, ULTIMATE_CHARGE_MAX]` and emits
 * `ultimate_ready` SFX + bilingual float the first time a fighter reaches 100%.
 */
export function addPlayerUltimateCharge(
  world: WorldState,
  player: PlayerState,
  delta: number,
  emitReadyAlert = true,
): number {
  if (!Number.isFinite(delta) || delta === 0) {
    return player.ultimateCharge;
  }
  const prev = player.ultimateCharge;
  const awakenUltMult =
    delta > 0 && world.pve && isPveSquadHero(player)
      ? getEffectiveAwakeningModifiers(player.fighterId, {
          matchMode: world.matchMode,
          awakenedTier: player.awakenedTier,
        }).ultChargeMult
      : 1;
  const scaledDelta =
    delta > 0 && world.pve && isPveSquadHero(player)
      ? delta * world.pve.relicBonuses.ultChargeMult * awakenUltMult
      : delta;
  const next = clamp(prev + scaledDelta, 0, ULTIMATE_CHARGE_MAX);
  player.ultimateCharge = next >= ULTIMATE_CHARGE_MAX - 1e-6 ? ULTIMATE_CHARGE_MAX : next;

  if (
    emitReadyAlert &&
    prev < ULTIMATE_CHARGE_MAX - 1e-6 &&
    player.ultimateCharge >= ULTIMATE_CHARGE_MAX - 1e-6
  ) {
    world.events.push(
      { k: 'sfx', id: 'ultimate_ready', x: player.x, y: player.y },
      {
        k: 'fx',
        preset: 'ultimate_aura',
        x: player.x,
        y: player.y,
        color: '#F4C430',
        count: 6,
      },
      {
        k: 'float',
        text: 'ULTIMATE READY!',
        textZh: '终极大招就绪！',
        x: player.x,
        y: player.y - player.radius - 18,
        color: '#F4C430',
      },
    );
  }
  return player.ultimateCharge;
}

export function spawnEngineProjectile(world: WorldState, entity: EntityState): boolean {
  if (world.entities.length >= MAX_ENTITIES_PER_ROOM) {
    return false;
  }
  if (entity.ownerPlayerId) {
    const owner = findPlayer(world, entity.ownerPlayerId);
    if (owner) {
      if (world.pve) entity.pveDamageMult = owner.pveDamageMult;
      if (entity.ownerTeam === undefined) {
        entity.ownerTeam = owner.team;
      }
      if (world.arena.beltPlane && entity.z === undefined) {
        entity.z = owner.z;
      }
    }
  }
  world.entities.push(entity);
  return true;
}

export function specTotalTicks(spec: AttackSpec): number {
  return spec.startupTicks + spec.activeTicks + spec.endlagTicks;
}
