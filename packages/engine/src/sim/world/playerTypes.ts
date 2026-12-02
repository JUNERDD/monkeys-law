import type {
  AttackDir,
  CombatantRole,
  CombatantTeam,
  EnemyArchetypeId,
  EnemyVisualTier,
  FighterId,
  KoType,
  MapPickupKind,
  PlayerActionState,
  PlayerFacing,
  PlayerLifecycle,
  PlayerModKey,
  PlayerModValueMap,
  PveMountKind,
  SketchWeaponModSpec,
  WeaponMeleeSpec,
} from '@monkeys-law/shared';
import type { InstantiatedPlatform, InstantiatedProp } from '../stageLayouts.js';
import type { AgentCombatControlState } from './agentTypes.js';

export const MAP_OWNER_MOD_ID = '__map__';
export const ENGINE_OWNER_MOD_ID = '__engine__';

// ---------------------------------------------------------------------------
// Input Types (Side-View Platform Fighter)
// ---------------------------------------------------------------------------

export interface PlayerInput {
  readonly seq: number;
  readonly moveX: number;
  readonly moveY: number;
  readonly jump: boolean;
  readonly attack: boolean;
  readonly special: boolean;
  readonly shield: boolean;
  readonly downSkill?: boolean;
  readonly ultimate?: boolean;
  readonly throwItem?: boolean;
  readonly aimX?: number;
  readonly aimY?: number;
}

export interface SanitizedInput {
  moveX: number;
  moveY: number;
  jump: boolean;
  attack: boolean;
  special: boolean;
  shield: boolean;
  downSkill: boolean;
  ultimate: boolean;
  throwItem: boolean;
  aimX: number;
  aimY: number;
}

export type BufferedActionKind =
  | 'attack'
  | 'special'
  | 'downSkill'
  | 'shield'
  | 'ultimate'
  | 'throwItem';

export interface BufferedActionSlot {
  ticksLeft: number;
  moveX: number;
  moveY: number;
}

export type ActionInputBuffers = Record<BufferedActionKind, BufferedActionSlot>;

// ---------------------------------------------------------------------------
// Mod Modifier Registry Types (Isolated per modId for Atomic Rollback)
// ---------------------------------------------------------------------------

export interface ModModifierRecord<K extends PlayerModKey = PlayerModKey> {
  readonly modId: string;
  readonly key: K;
  value: PlayerModValueMap[K];
  /** Virtual match time (`matchTick * DT`) when entry expires, or `null` until round reset/clear/unload. */
  expiresAtTime: number | null;
}

export interface ModArenaRuleEntry {
  readonly modId: string;
  frictionMult?: number;
  shrinkRateMult?: number;
  gravityX?: number;
  gravityY?: number;
  bumpBorder?: boolean;
  themeTint?: string | null;
}

export interface ModModifierRegistry {
  /** modId -> (playerId -> (key -> record)) */
  readonly playerMods: Map<string, Map<string, Map<PlayerModKey, ModModifierRecord>>>;
  /** modId -> arena rule patch contributions */
  readonly arenaRules: Map<string, ModArenaRuleEntry>;
  /** Tracks mod registration order when activeModSlots doesn't explicitly list a modId (useful in unit tests). */
  readonly insertionOrder: string[];
}

// ---------------------------------------------------------------------------
// Effective Computed Modifiers, Stage Geometry & Fighter State
// ---------------------------------------------------------------------------

export interface EffectivePlayerMods {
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

export type PlatformState = InstantiatedPlatform;

export interface PropState extends InstantiatedProp {
  lastHitTeam?: CombatantTeam;
  readonly pveZoneIndex?: number;
}

export interface PlayerState {
  readonly id: string;
  name: string;
  color: string;
  fighterId: FighterId;
  isBot: boolean;
  isAgent: boolean;
  isHost: boolean;
  connected: boolean;
  readonly joinedOrder: number;
  disconnectGraceTicks: number;
  lifecycle: PlayerLifecycle;
  score: number;
  roundScoreDelta: number;
  roundKoCount: number;

  // Kinematics
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimX: number;
  aimY: number;
  baseRadius: number;
  radius: number;
  facing: PlayerFacing;

  // Platform movement
  grounded: boolean;
  standingPlatformId: string | null;
  coyoteTicks: number;
  jumpBufferTicks: number;
  jumpsLeft: number;
  dropThroughTicks: number;
  fastFalling: boolean;
  upSpecialUsed: boolean;
  ledgePlatformId: string | null;
  ledgeSide: PlayerFacing | null;
  ledgeHangTicks: number;
  ledgeGrabCooldownTicks: number;
  /** True when landing on a stage platform, taking hitstun, or respawning; consumed on ledge grab to prevent planking. */
  ledgeGrabRefreshed: boolean;

  // Platform-fighter combat & stocks
  damagePct: number;
  stocks: number;
  actionState: PlayerActionState;
  actionTick: number;
  actionDurationTicks: number;
  attackDir: AttackDir | null;
  readonly attackHitTargets: Set<string>;
  jabStep: number;
  jabComboTimerTicks: number;
  chargeTicks: number;
  chargeRatio: number;
  chargeDir: 'forward' | 'up';
  pendingSmashChargeRatio: number;
  shieldHp: number;
  shieldRaiseTicks: number;
  armorHp: number;
  maxArmorHp: number;
  armorBroken: boolean;
  hitstunTicks: number;
  invulnTicks: number;
  dizzyTicks: number;

  // Cooldowns & transient timers
  dashTimer: number;
  dashCooldown: number;
  dashCooldownMax: number;
  abilityCooldown: number;
  upSpecialCooldown: number;
  downSpecialCooldown: number;
  itemFireCooldown: number;
  starArmorTimer: number;
  fallTicks: number;
  respawnTimer: number;
  impulseImmuneTimer: number;

  // Combos, Ultimates & Counter Stance
  ultimateCharge: number;
  ultimateActiveTicks: number;
  ultimateBurstPhase: number;
  comboCount: number;
  comboDamage: number;
  comboTimerTicks: number;
  comboTargetId: string | null;
  canHitCancel: boolean;
  victimComboHitsTaken: number;
  victimComboResetTicks: number;
  counterStanceTicks: number;

  // Held stage item & Ink Forge sketch state
  heldItem: MapPickupKind | null;
  heldItemUses: number;
  heldItemMaxUses: number;
  activeWeaponKind: MapPickupKind | null;
  activeWeaponSketchId: string | null;
  activeWeaponSketchMeleeSpec: WeaponMeleeSpec | null;
  chalk: number;
  sketchCooldownTicks: number;
  sketchShieldTicks: number;
  lastSketchWarnTick: number;
  heldSketchId: string | null;
  heldSketchSpec: SketchWeaponModSpec | null;

  // KO tracking
  koType: KoType | null;
  lastHitBy: string | null;
  lastHitTeam?: CombatantTeam;
  lastHitTick: number;
  knockedOutEmitted: boolean;

  // Input state & rising-edge latches
  lastAckSeq: number;
  input: SanitizedInput;
  prevJump: boolean;
  prevAttack: boolean;
  prevSpecial: boolean;
  prevShield: boolean;
  prevDownSkill: boolean;
  prevUltimate: boolean;
  prevThrowItem: boolean;
  pendingJump: boolean;
  actionBuffers: ActionInputBuffers;
  /** Transient sub-tick directional latches preserved across multi-packet-per-tick ingestion. */
  tickLatchedMoveX: number;
  tickLatchedMoveY: number;

  // Online Co-op PvE Faction, Boss, Difficulty & Revive State
  team: CombatantTeam;
  role: CombatantRole;
  enemyKind?: EnemyArchetypeId;
  hp: number;
  maxHp: number;
  bossPhase: 1 | 2 | 3;
  bossEnraged: boolean;
  scale: number;
  weightMult: number;
  pveDamageMult: number;
  pveCooldownMult: number;
  pveSpeedMult: number;
  downedReviveProgress: number;
  downedTicks: number;
  botDecisionTick: number;
  botNextAttackTick: number;
  /** Earliest tick another PvE enemy can commit to an attack against this target. */
  nextEnemyAttackTick: number;
  botLastInput?: PlayerInput;

  // 2.5D Belt-Scroller, Elemental Magic, Spirit Companions, Mounts & RPG Runtime
  z: number;
  vz: number;
  mana: number;
  maxMana: number;
  pveWeaponId?: string;
  companionId?: string | null;
  mountKind?: PveMountKind;
  mountHp: number;
  titanTicks: number;
  potions: number;
  tonics: number;
  level: number;
  companionCooldownSec: number;
  bossActionCooldownSec: number;
  bossPatternIdx: number;
  bossAim?: Readonly<Pick<PlayerState, 'x' | 'y' | 'z'>>;
  cprLastTapTick: number;
  necroSummonCooldownSec: number;

  // Two-Cycle Awakening, 3-Tier Visual Rig & Cutscene Runtime (Packed via optExt strictly in PvE)
  awakenedTier: 0 | 1 | 2;
  visualTier?: EnemyVisualTier;
  rigPartMask?: number;
  cutscenePose?: number;
  veilGlitchPct?: number;
  sealAuraMask?: number;

  mods: EffectivePlayerMods;
  agent?: AgentCombatControlState;
}
