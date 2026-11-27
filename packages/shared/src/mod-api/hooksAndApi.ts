import type { PveLootKind } from '../campaign/lootDrops.js';
import type { EntityVisualKind, VisualPhase, VisualShape, ZoneVisualKind } from '../events.js';
import type { MapPickupKind } from '../maps/types.js';
import type { ModSfxId } from '../sensory/audioCatalog.js';
import type { ModAnnounceTone, ParticlePreset } from '../sensory/events.js';
import type { ModTeamTarget } from './commands.js';
import type {
  ArenaRulePatch,
  ModStore,
  PlayerModKey,
  PlayerModValueMap,
  WorldView,
  ZoneEffect,
} from './worldView.js';

// ---------------------------------------------------------------------------
// All 6 Hook Event Types
// ---------------------------------------------------------------------------

export interface PlayerCollideEvent {
  readonly playerAId: string;
  readonly playerBId: string;
  readonly x: number;
  readonly y: number;
  readonly relSpeed: number;
  readonly wasDash: boolean;
}

export interface PlayerDashEvent {
  readonly playerId: string;
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
}

export interface PlayerAbilityEvent {
  readonly playerId: string;
  readonly x: number;
  readonly y: number;
  readonly aimX: number;
  readonly aimY: number;
  readonly hitPlayerIds: readonly string[];
}

export interface PlayerOutEvent {
  readonly playerId: string;
  readonly killerId: string | null;
  readonly x: number;
  readonly y: number;
  readonly aliveCount: number;
}

export interface EntityHitEvent {
  readonly entityId: string;
  readonly entityKind: string;
  readonly ownerModId: string;
  readonly targetType: 'player' | 'entity';
  readonly targetId: string;
  readonly x: number;
  readonly y: number;
  readonly relSpeed: number;
}

export interface PlayerHitEvent {
  readonly attackerId: string;
  readonly targetId: string;
  readonly damageDealt: number;
  readonly damagePct: number;
  readonly knockback: number;
  readonly x: number;
  readonly y: number;
  readonly attackKind: string;
}

export type ModHookEvent =
  | PlayerCollideEvent
  | PlayerDashEvent
  | PlayerAbilityEvent
  | PlayerOutEvent
  | EntityHitEvent
  | PlayerHitEvent;

export interface ModHookEventMap {
  onRoundStart: undefined;
  onTick: undefined;
  onPlayerCollide: PlayerCollideEvent;
  onPlayerDash: PlayerDashEvent;
  onPlayerAbility: PlayerAbilityEvent;
  onPlayerOut: PlayerOutEvent;
  onEntityHit: EntityHitEvent;
  onPlayerHit: PlayerHitEvent;
}

// ---------------------------------------------------------------------------
// Command Options for the 22 Orthogonal ModApi Primitives
// ---------------------------------------------------------------------------

export interface SpawnEntityOptions {
  kind: string;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  radius?: number;
  solid?: boolean;
  bounciness?: number;
  color?: string;
  emoji?: string;
  ttl?: number;
  tag?: string;
  visualKind?: EntityVisualKind;
  shape?: VisualShape;
  w?: number;
  h?: number;
  rotation?: number;
  phase?: VisualPhase;
  telegraphProgress?: number;
  dirX?: number;
  dirY?: number;
  label?: string;
  labelZh?: string;
}

export interface UpdateEntityPatch {
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
  radius?: number;
  solid?: boolean;
  bounciness?: number;
  color?: string;
  emoji?: string | null;
  ttl?: number;
  tag?: string | null;
  visualKind?: EntityVisualKind;
  shape?: VisualShape;
  w?: number;
  h?: number;
  rotation?: number;
  phase?: VisualPhase;
  telegraphProgress?: number;
  dirX?: number;
  dirY?: number;
  label?: string | null;
  labelZh?: string | null;
}

export interface SpawnZoneOptions {
  x: number;
  y: number;
  radius: number;
  effect: ZoneEffect;
  strength?: number;
  color?: string;
  ttl?: number;
  tag?: string;
  visualKind?: ZoneVisualKind;
  shape?: VisualShape;
  w?: number;
  h?: number;
  rotation?: number;
  phase?: VisualPhase;
  telegraphProgress?: number;
  dirX?: number;
  dirY?: number;
  label?: string;
  labelZh?: string;
}

export interface RadialForceOptions {
  affectEntities?: boolean;
  excludePlayerId?: string;
}

export interface PlaySfxOptions {
  x?: number;
  y?: number;
  vol?: number;
  pitch?: number;
}

export interface SpawnParticlesOptions {
  color?: string;
  count?: number;
  emoji?: string;
}

// ---------------------------------------------------------------------------
// ModApi (22 World-Mutating Primitives + 4 Deterministic Helpers)
// ---------------------------------------------------------------------------

export interface ModApi {
  // Entities, Items, Weapons, Loot & Zones (8)
  spawnEntity(opts: SpawnEntityOptions): string;
  updateEntity(entityId: string, patch: UpdateEntityPatch): void;
  destroyEntity(entityId: string): void;
  /** Spawns a dynamic stage item; counts against per-mod entity quota. */
  spawnItem(kind: MapPickupKind, x: number, y: number): string | null;
  /** Spawns a PvE loot drop (gold, food, potion, titan tonic, etc.). */
  spawnLoot(lootKind: PveLootKind, x: number, y: number, z?: number): string | null;
  /** Equips a weapon or applies a consumable item to a player (rate-limited 2/s per mod). */
  giveWeapon(playerId: string, kind: MapPickupKind, uses?: number): void;
  spawnZone(opts: SpawnZoneOptions): string;
  destroyZone(zoneId: string): void;

  // Forces, Damage, Ultimate & Space (6)
  applyImpulse(targetId: string, ix: number, iy: number): void;
  applyRadialForce(
    x: number,
    y: number,
    radius: number,
    strength: number,
    opts?: RadialForceOptions,
  ): void;
  /** Adjusts player Damage % by delta (clamped [-35, 35], rate-limited 4/s per mod, never instant-kills). */
  addDamage(playerId: string, delta: number): void;
  /** Adjusts player Ultimate charge by delta (clamped [-50, 50], rate-limited 4/s per mod). */
  addUltimateCharge(playerId: string, delta: number): void;
  swapPlayers(playerAId: string, playerBId: string): void;
  teleportPlayer(playerId: string, x: number, y: number): void;

  // Player Comedic Modifiers (4)
  setPlayerMod<K extends PlayerModKey>(
    playerId: string,
    key: K,
    value: PlayerModValueMap[K],
    durationSec?: number,
  ): void;
  clearPlayerMod(playerId: string, key?: PlayerModKey): void;
  setGlobalPlayerMod<K extends PlayerModKey>(
    key: K,
    value: PlayerModValueMap[K],
    durationSec?: number,
  ): void;
  setTeamMod<K extends PlayerModKey>(
    team: ModTeamTarget,
    key: K,
    value: PlayerModValueMap[K],
    durationSec?: number,
  ): void;

  // Arena Rules (2)
  setArenaRule(patch: ArenaRulePatch): void;
  pulseArenaShrink(deltaRadius: number): void;

  // Sensory Feedback (4)
  playSfx(sfxId: ModSfxId, opts?: PlaySfxOptions): void;
  spawnParticles(x: number, y: number, preset: ParticlePreset, opts?: SpawnParticlesOptions): void;
  screenShake(intensity: number, durationSec?: number): void;
  announce(text: string, tone?: ModAnnounceTone, textZh?: string): void;

  // Pure Deterministic Helpers (4)
  rng(): number;
  dist(ax: number, ay: number, bx: number, by: number): number;
  angle(ax: number, ay: number, bx: number, by: number): number;
  clamp(value: number, min: number, max: number): number;
}

export interface ModHooks {
  onRoundStart?(world: WorldView, api: ModApi, store: ModStore): void;
  onTick?(world: WorldView, api: ModApi, store: ModStore): void;
  onPlayerCollide?(ev: PlayerCollideEvent, world: WorldView, api: ModApi, store: ModStore): void;
  onPlayerDash?(ev: PlayerDashEvent, world: WorldView, api: ModApi, store: ModStore): void;
  onPlayerAbility?(ev: PlayerAbilityEvent, world: WorldView, api: ModApi, store: ModStore): void;
  onPlayerOut?(ev: PlayerOutEvent, world: WorldView, api: ModApi, store: ModStore): void;
  onEntityHit?(ev: EntityHitEvent, world: WorldView, api: ModApi, store: ModStore): void;
  onPlayerHit?(ev: PlayerHitEvent, world: WorldView, api: ModApi, store: ModStore): void;
}
