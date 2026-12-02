import { z } from 'zod';
import { EnemyVisualTierSchema } from '../campaign/enemyVisualRigTypes.js';
import { PveLootKindSchema, PveMountKindSchema } from '../campaign/lootDrops.js';
import {
  CombatantRoleSchema,
  CombatantTeamSchema,
  EnemyArchetypeIdSchema,
} from '../campaign/types.js';
import {
  ARMOR_MAX_CAP_HP,
  DAMAGE_PCT_MAX,
  DAMAGE_PCT_MIN,
  MAX_ACTIVE_COMBATANTS,
  MAX_PVE_HERO_STOCKS,
  PLAYER_NAME_MAX_LEN,
  SHIELD_MAX_HP,
} from '../constants/combat.js';
import { MAX_STAGE_PLATFORMS, MAX_STAGE_PROPS } from '../constants/simulation.js';
import {
  EntityVisualKindSchema,
  MAX_ACTIVE_ARENA_EVENTS,
  PackedArenaEventSchema,
  VisualPhaseSchema,
  VisualShapeSchema,
  ZoneVisualKindSchema,
} from '../events.js';
import { FighterIdSchema } from '../fighters.js';
import {
  BlastZoneSchema,
  MapIdSchema,
  MapPickupKindSchema,
  PackedPlatformSchema,
  PackedPropSchema,
} from '../maps/types.js';
import { SafeEmojiSchema } from '../rules.js';
import { SensoryEventSchema } from '../sensory/events.js';
import {
  AttackDirSchema,
  GamePhaseSchema,
  KoTypeSchema,
  PlayerActionStateSchema,
  PlayerFacingSchema,
  PlayerLifecycleSchema,
  ZoneEffectSchema,
} from './common.js';
import { PackedPveStateSchema } from './pve.js';

// ---------------------------------------------------------------------------
// Quantized 30Hz Simulation Snapshots (Side-View Platform Fighter)
// ---------------------------------------------------------------------------

export const PackedPlayerSchema = z
  .object({
    // Core Identity & Kinematics
    id: z.string().min(1).max(64),
    name: z.string().min(1).max(PLAYER_NAME_MAX_LEN),
    color: z.string().min(4).max(16),
    isBot: z.boolean(),
    isHost: z.boolean(),
    connected: z.boolean(),
    lifecycle: PlayerLifecycleSchema,
    x: z.number().finite(),
    y: z.number().finite(),
    vx: z.number().finite(),
    vy: z.number().finite(),
    aimX: z.number().finite(),
    aimY: z.number().finite(),
    radius: z.number().finite().positive(),
    scale: z.number().finite().positive(),
    dashing: z.boolean(),
    dashCooldownRatio: z.number().finite().min(0).max(1),
    abilityCooldownRatio: z.number().finite().min(0).max(1),
    fallProgress: z.number().finite().min(0).max(1),
    score: z.number().int().nonnegative(),
    badgeEmoji: SafeEmojiSchema.nullable(),
    invertControls: z.boolean(),
    slippery: z.boolean(),
    impulseImmune: z.boolean(),
    // Platform-Fighter Combat & Character State
    fighterId: FighterIdSchema,
    damagePct: z.number().finite().min(DAMAGE_PCT_MIN).max(DAMAGE_PCT_MAX),
    stocks: z.number().int().min(0).max(MAX_PVE_HERO_STOCKS),
    facing: PlayerFacingSchema,
    grounded: z.boolean(),
    jumpsLeft: z.number().int().min(0).max(4),
    actionState: PlayerActionStateSchema,
    actionTick: z.number().int().nonnegative(),
    attackDir: AttackDirSchema.nullable(),
    shieldHp: z.number().finite().min(0).max(SHIELD_MAX_HP),
    hitstunTicks: z.number().int().nonnegative(),
    invulnTicks: z.number().int().nonnegative(),
    chargeRatio: z.number().finite().min(0).max(1),
    heldItem: MapPickupKindSchema.nullable(),
    heldItemUses: z.number().int().nonnegative(),
    koType: KoTypeSchema.nullable(),
    // Upgraded Combat, Cooldowns, Combo, Ultimate & Weapon HUD Telemetry (Optional for backward compat)
    upSpecialCooldownRatio: z.number().finite().min(0).max(1).optional(),
    downSpecialCooldownRatio: z.number().finite().min(0).max(1).optional(),
    ultimateCharge: z.number().finite().min(0).max(100).optional(),
    ultimateActiveTicks: z.number().int().nonnegative().optional(),
    comboCount: z.number().int().nonnegative().optional(),
    comboDamage: z.number().finite().nonnegative().optional(),
    activeWeaponKind: MapPickupKindSchema.nullable().optional(),
    heldItemMaxUses: z.number().int().nonnegative().optional(),
    // Online Co-op PvE Faction, Boss & Revive Telemetry (Optional for backward compat)
    team: CombatantTeamSchema.optional(),
    role: CombatantRoleSchema.optional(),
    enemyKind: EnemyArchetypeIdSchema.optional(),
    hp: z.number().finite().nonnegative().optional(),
    maxHp: z.number().finite().positive().optional(),
    bossPhase: z.number().int().min(1).max(3).optional(),
    bossEnraged: z.boolean().optional(),
    downedReviveProgress: z.number().finite().min(0).max(1).optional(),
    // 2.5D Belt-Scroller & RPG Combatant Telemetry (Optional; omitted in PvP)
    z: z.number().finite().optional(),
    mana: z.number().finite().min(0).max(200).optional(),
    maxMana: z.number().finite().positive().max(200).optional(),
    pveWeaponId: z.string().min(1).max(64).optional(),
    companionId: z.string().min(1).max(64).optional(),
    mountKind: PveMountKindSchema.optional(),
    titanTicks: z.number().int().nonnegative().optional(),
    potions: z.number().int().min(0).max(9).optional(),
    tonics: z.number().int().min(0).max(9).optional(),
    level: z.number().int().min(1).max(99).optional(),
    // Client-Side Locomotion Prediction & Reconciliation Telemetry (Optional; omitted when default)
    lastAckSeq: z.number().int().nonnegative().optional(),
    speedMult: z.number().finite().positive().max(10).optional(),
    jumpMult: z.number().finite().positive().max(10).optional(),
    gravityMult: z.number().finite().nonnegative().max(10).optional(),
    // Ink Forge Sketchcraft Telemetry (Uses remaining bits 30..31 of PackedPlayer bin_v1 optMask)
    chalk: z.number().finite().min(0).max(100).optional(),
    heldSketchId: z.string().min(1).max(32).optional(),
    // Two-Cycle Awakening, 3-Tier Visual Rig & Cutscene Telemetry (Conditional optExt u16)
    awakenedTier: z.number().int().min(0).max(2).optional(),
    visualTier: EnemyVisualTierSchema.optional(),
    rigPartMask: z.number().int().min(0).max(0xffff).optional(),
    cutscenePose: z.number().int().min(0).max(255).optional(),
    veilGlitchPct: z.number().finite().min(0).max(1).optional(),
    sealAuraMask: z.number().int().min(0).max(0x3f).optional(),
    // PvP Combat Armor Telemetry (Conditional optExt u16 bits 6..8)
    armorHp: z.number().finite().min(0).max(ARMOR_MAX_CAP_HP).optional(),
    maxArmorHp: z.number().finite().positive().max(ARMOR_MAX_CAP_HP).optional(),
    armorBroken: z.boolean().optional(),
  })
  .strict();

export type PackedPlayer = z.infer<typeof PackedPlayerSchema>;

export const PackedEntitySchema = z
  .object({
    id: z.string().min(1).max(96),
    ownerModId: z.string().min(1).max(64),
    kind: z.string().min(1).max(32),
    x: z.number().finite(),
    y: z.number().finite(),
    vx: z.number().finite(),
    vy: z.number().finite(),
    radius: z.number().finite().positive(),
    solid: z.boolean(),
    color: z.string().min(4).max(16),
    emoji: SafeEmojiSchema.nullable(),
    ttl: z.number().finite().nonnegative(),
    pickupKind: MapPickupKindSchema.optional(),
    hp: z.number().int().nonnegative().optional(),
    maxHp: z.number().int().positive().optional(),
    static: z.boolean().optional(),
    z: z.number().finite().optional(),
    lootKind: PveLootKindSchema.optional(),
    // Semantic Visual & Telegraph Metadata (Optional for backward compat)
    visualKind: EntityVisualKindSchema.optional(),
    shape: VisualShapeSchema.optional(),
    w: z.number().finite().min(8).max(3600).optional(),
    h: z.number().finite().min(8).max(2400).optional(),
    rotation: z.number().finite().optional(),
    phase: VisualPhaseSchema.optional(),
    telegraphProgress: z.number().finite().min(0).max(1).optional(),
    dirX: z.number().finite().min(-1).max(1).optional(),
    dirY: z.number().finite().min(-1).max(1).optional(),
    label: z.string().min(1).max(32).optional(),
    labelZh: z.string().min(1).max(32).optional(),
    tag: z.string().max(32).nullable().optional(),
  })
  .strict();

export type PackedEntity = z.infer<typeof PackedEntitySchema>;

export const PackedZoneSchema = z
  .object({
    id: z.string().min(1).max(96),
    ownerModId: z.string().min(1).max(64),
    x: z.number().finite(),
    y: z.number().finite(),
    radius: z.number().finite().positive(),
    effect: ZoneEffectSchema,
    strength: z.number().finite(),
    color: z.string().min(4).max(16),
    ttl: z.number().finite().nonnegative(),
    // Semantic Visual & Telegraph Metadata (Optional for backward compat)
    visualKind: ZoneVisualKindSchema.optional(),
    shape: VisualShapeSchema.optional(),
    w: z.number().finite().min(20).max(5600).optional(),
    h: z.number().finite().min(16).max(2400).optional(),
    rotation: z.number().finite().optional(),
    phase: VisualPhaseSchema.optional(),
    telegraphProgress: z.number().finite().min(0).max(1).optional(),
    dirX: z.number().finite().min(-1).max(1).optional(),
    dirY: z.number().finite().min(-1).max(1).optional(),
    label: z.string().min(1).max(32).optional(),
    labelZh: z.string().min(1).max(32).optional(),
    tag: z.string().max(32).nullable().optional(),
  })
  .strict();

export type PackedZone = z.infer<typeof PackedZoneSchema>;

export const BeltPlaneSchema = z
  .object({
    minZ: z.number().finite(),
    maxZ: z.number().finite(),
    groundY: z.number().finite(),
    biomeTheme: z.string().min(1).max(32).optional(),
  })
  .strict()
  .refine((bp) => bp.minZ < bp.maxZ, {
    message: 'BeltPlane must satisfy minZ < maxZ',
  });

export type BeltPlane = z.infer<typeof BeltPlaneSchema>;

export const PackedArenaSchema = z
  .object({
    mapId: MapIdSchema,
    blastZone: BlastZoneSchema,
    playableBounds: BlastZoneSchema.optional(),
    worldBounds: BlastZoneSchema.optional(),
    beltPlane: BeltPlaneSchema.optional(),
    platforms: z.array(PackedPlatformSchema).max(MAX_STAGE_PLATFORMS),
    props: z.array(PackedPropSchema).max(MAX_STAGE_PROPS),
    lavaY: z.number().finite().nullable(),
    suddenDeath: z.boolean(),
    /** Nominal mega-stage half-width / ModApi radius alias for backward clarity. */
    radius: z.number().finite().positive(),
    baseRadius: z.number().finite().positive(),
    minRadius: z.number().finite().positive(),
    shrinkWarning: z.boolean(),
    bumpBorder: z.boolean(),
    gravityX: z.number().finite(),
    gravityY: z.number().finite(),
    frictionMult: z.number().finite().positive(),
    themeTint: z.string().min(4).max(16).nullable(),
    collapseBounds: BlastZoneSchema.optional(),
    collapseProgress: z.number().finite().min(0).max(1).optional(),
  })
  .strict();

export type PackedArena = z.infer<typeof PackedArenaSchema>;

export const ServerSnapshotSchema = z
  .object({
    tick: z.number().int().nonnegative(),
    roundTick: z.number().int().nonnegative(),
    phase: GamePhaseSchema,
    phaseTimeLeftSec: z.number().finite().nonnegative(),
    round: z.number().int().nonnegative(),
    totalRounds: z.number().int().positive(),
    arena: PackedArenaSchema,
    players: z.array(PackedPlayerSchema).max(MAX_ACTIVE_COMBATANTS),
    entities: z.array(PackedEntitySchema),
    zones: z.array(PackedZoneSchema),
    events: z.array(SensoryEventSchema),
    arenaEvents: z.array(PackedArenaEventSchema).max(MAX_ACTIVE_ARENA_EVENTS).optional(),
    pveState: PackedPveStateSchema.optional(),
  })
  .strict();

export type ServerSnapshot = z.infer<typeof ServerSnapshotSchema>;
