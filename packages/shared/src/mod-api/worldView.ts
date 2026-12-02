import type { CombatantRole, CombatantTeam } from '../campaign/types.js';
import type { EntityVisualKind, VisualPhase, VisualShape, ZoneVisualKind } from '../events.js';
import type { FighterId } from '../fighters.js';
import type {
  BlastZone,
  MapId,
  MapPickupKind,
  MapPropKind,
  PlatformKind,
  PlatformMaterial,
  PlatformState,
  PropState,
} from '../maps/types.js';

// ---------------------------------------------------------------------------
// Mod Hooks (Exact 8 Synchronous Runtime Hooks; NO onCleanup)
// ---------------------------------------------------------------------------

export const MOD_HOOK_NAMES = [
  'onRoundStart',
  'onTick',
  'onPlayerCollide',
  'onPlayerDash',
  'onPlayerAbility',
  'onPlayerOut',
  'onEntityHit',
  'onPlayerHit',
] as const;

export type ModHookName = (typeof MOD_HOOK_NAMES)[number];

// ---------------------------------------------------------------------------
// Player Modifiers (12), Zone Effects (7), Arena Rules
// ---------------------------------------------------------------------------

export const PLAYER_MOD_KEYS = [
  'scale',
  'speedMult',
  'dashPowerMult',
  'dashCooldownMult',
  'knockbackTakenMult',
  'bounciness',
  'jumpMult',
  'gravityMult',
  'damageDealtMult',
  'invertControls',
  'slippery',
  'badgeEmoji',
] as const;

export type PlayerModKey = (typeof PLAYER_MOD_KEYS)[number];

export interface PlayerModValueMap {
  scale: number;
  speedMult: number;
  dashPowerMult: number;
  dashCooldownMult: number;
  knockbackTakenMult: number;
  bounciness: number;
  jumpMult: number;
  gravityMult: number;
  damageDealtMult: number;
  invertControls: boolean;
  slippery: boolean;
  badgeEmoji: string | null;
}

export type PlayerModValue = PlayerModValueMap[PlayerModKey];

export const ZONE_EFFECTS = [
  'ice',
  'sticky',
  'bouncy',
  'gravity',
  'repel',
  'speed',
  'custom',
] as const;

export type ZoneEffect = (typeof ZONE_EFFECTS)[number];

export interface ArenaRulePatch {
  frictionMult?: number;
  shrinkRateMult?: number;
  gravityX?: number;
  gravityY?: number;
  bumpBorder?: boolean;
  themeTint?: string | null;
}

// ---------------------------------------------------------------------------
// Mod Persistent Store (Per-Mod, Cleared Each Round)
// ---------------------------------------------------------------------------

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
export type ModStore = Record<string, JsonValue | undefined>;

// ---------------------------------------------------------------------------
// Read-Only WorldView (Serialized Once Per Tick Across All Active Slots)
// ---------------------------------------------------------------------------

export interface WorldPlatformView {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly kind: PlatformKind;
  readonly passThrough: boolean;
  readonly moving: boolean;
  readonly state: PlatformState;
  readonly destructible?: boolean;
  readonly hp?: number;
  readonly maxHp?: number;
  readonly material?: PlatformMaterial;
}

export interface WorldPropView {
  readonly id: string;
  readonly kind: MapPropKind;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly w: number;
  readonly h: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly state: PropState;
  readonly fuseTicks?: number;
  readonly anchorId?: string;
  readonly corrupted?: boolean;
  readonly z?: number;
}

export interface WorldPlayerView {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly aimX: number;
  readonly aimY: number;
  readonly radius: number;
  readonly alive: boolean;
  readonly falling: boolean;
  readonly dashing: boolean;
  readonly dashCooldown: number;
  readonly abilityCooldown: number;
  readonly score: number;
  readonly isBot: boolean;
  readonly badgeEmoji: string | null;
  // Platform-Fighter State
  readonly damagePct: number;
  readonly stocks: number;
  readonly grounded: boolean;
  readonly facing: 1 | -1;
  readonly jumpsLeft: number;
  readonly shielding: boolean;
  readonly fighterId: FighterId;
  readonly heldItem: MapPickupKind | null;
  readonly heldItemUses?: number;
  readonly ultimateCharge?: number;
  readonly comboCount?: number;
  readonly team?: CombatantTeam;
  readonly role?: CombatantRole;
  readonly hp?: number;
  readonly maxHp?: number;
  readonly z?: number;
  readonly armorHp?: number;
  readonly maxArmorHp?: number;
  readonly armorBroken?: boolean;
}

export interface WorldEntityView {
  readonly id: string;
  readonly ownerModId: string;
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
  readonly solid: boolean;
  readonly bounciness: number;
  readonly color: string;
  readonly emoji: string | null;
  readonly ttl: number;
  readonly tag: string | null;
  readonly pickupKind?: MapPickupKind;
  readonly hp?: number;
  readonly maxHp?: number;
  readonly visualKind?: EntityVisualKind;
  readonly shape?: VisualShape;
  readonly w?: number;
  readonly h?: number;
  readonly rotation?: number;
  readonly phase?: VisualPhase;
  readonly telegraphProgress?: number;
  readonly dirX?: number;
  readonly dirY?: number;
  readonly label?: string;
  readonly labelZh?: string;
  readonly z?: number;
}

export interface WorldZoneView {
  readonly id: string;
  readonly ownerModId: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly effect: ZoneEffect;
  readonly strength: number;
  readonly color: string;
  readonly ttl: number;
  readonly tag: string | null;
  readonly visualKind?: ZoneVisualKind;
  readonly shape?: VisualShape;
  readonly w?: number;
  readonly h?: number;
  readonly rotation?: number;
  readonly phase?: VisualPhase;
  readonly telegraphProgress?: number;
  readonly dirX?: number;
  readonly dirY?: number;
  readonly label?: string;
  readonly labelZh?: string;
}

export interface WorldArenaView {
  readonly radius: number;
  readonly baseRadius: number;
  readonly minRadius: number;
  readonly frictionMult: number;
  readonly shrinkRateMult: number;
  readonly gravityX: number;
  readonly gravityY: number;
  readonly bumpBorder: boolean;
  readonly themeTint: string | null;
  readonly mapId: MapId;
  readonly blastZone: BlastZone;
  readonly playableBounds?: BlastZone;
  readonly worldBounds?: BlastZone;
  readonly platforms: readonly WorldPlatformView[];
  readonly props: readonly WorldPropView[];
  readonly lavaY: number | null;
  readonly suddenDeath: boolean;
  readonly collapseBounds?: BlastZone;
  readonly collapseProgress?: number;
}

export interface WorldPveView {
  readonly missionId: string;
  readonly zoneIndex: number;
  readonly waveIndex: number;
  readonly bossId: string | null;
  readonly bossHpPct: number | null;
  readonly bossPhase: number;
}

export interface WorldView {
  readonly tick: number;
  readonly matchTick: number;
  readonly dt: number;
  readonly round: number;
  readonly totalRounds: number;
  readonly timeLeftSec: number;
  readonly wisherId: string | null;
  readonly arena: WorldArenaView;
  readonly players: readonly WorldPlayerView[];
  readonly entities: readonly WorldEntityView[];
  readonly zones: readonly WorldZoneView[];
  readonly pve?: WorldPveView;
}
