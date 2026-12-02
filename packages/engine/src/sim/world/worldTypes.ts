import type {
  ArenaEventKind,
  BeltPlane,
  BlastZone,
  CombatantTeam,
  DifficultyLevel,
  EntityVisualKind,
  GamePhase,
  MapId,
  MapPickupKind,
  MatchMode,
  ModStatus,
  PveLootKind,
  PveMountKind,
  SensoryEvent,
  SketchVectorDef,
  VisualPhase,
  VisualShape,
  ZoneEffect,
  ZoneVisualKind,
} from '@monkeys-law/shared';
import type { PropAnchorBlueprint } from '../stageLayouts.js';
import type { ModModifierRegistry, PlatformState, PlayerState, PropState } from './playerTypes.js';
import type { PveWorldRuntimeState } from './pveTypes.js';

export type EngineProjectileKind =
  | 'volt_bolt'
  | 'acid_lob'
  | 'slime_shot'
  | 'thrown_bomb'
  | 'spring_mine_trap'
  | 'rail_beam'
  | 'solar_beam'
  | 'frost_lance'
  | 'boomerang'
  | 'lightning_strike'
  | 'thrown_weapon'
  | 'tesla_pylon'
  | 'petal_bomb'
  | 'vault_trap'
  | 'citrus_mortar'
  | 'arena_meteor'
  | 'arena_geyser'
  | 'supply_crate'
  | 'catapult_boulder'
  | 'companion_bolt'
  | 'magic_bolt'
  | 'dark_bolt'
  | 'goblin_bomb';

export interface EntityState {
  readonly id: string;
  readonly ownerModId: string;
  kind: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  solid: boolean;
  bounciness: number;
  color: string;
  emoji: string | null;
  ttl: number;
  tag: string | null;
  pickupKind?: MapPickupKind;
  hp?: number;
  maxHp?: number;
  static?: boolean;
  persistent?: boolean;
  z?: number;
  lootKind?: PveLootKind;
  mountKind?: PveMountKind;
  lootPayloadId?: string;
  // Semantic visual & telegraph metadata (synced to snapshots & WorldView)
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
  // Internal combat/item/event fields
  ownerPlayerId?: string;
  ownerTeam?: CombatantTeam;
  projectileKind?: EngineProjectileKind;
  motionStartX?: number;
  motionStartY?: number;
  /** Captured at launch, including for delayed impacts after the original attacker is defeated. */
  pveDamageMult?: number;
  damage?: number;
  baseKb?: number;
  kbScaling?: number;
  angleDeg?: number;
  gravityScale?: number;
  armedTimer?: number;
  bouncesLeft?: number;
  reflected?: boolean;
  meteorWarningSupport?: { readonly platformId: string; readonly offsetX: number };
  telegraphSec?: number;
  telegraphRemainingSec?: number;
  activeTtlSec?: number;
  pulseTimer?: number;
  returning?: boolean;
  outboundTimer?: number;
  hitTargetIds?: Set<string>;
  chillDurationSec?: number;
  blastRadius?: number;
  dropWeaponKind?: MapPickupKind;
  isUltimateHit?: boolean;
  isWeaponHit?: boolean;
  shieldBreakMult?: number;
}

export interface ZoneState {
  readonly id: string;
  readonly ownerModId: string;
  x: number;
  y: number;
  radius: number;
  effect: ZoneEffect;
  strength: number;
  color: string;
  ttl: number;
  tag: string | null;
  persistent?: boolean;
  // Semantic visual & telegraph metadata (synced to snapshots & WorldView)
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
  // Internal combat/event fields
  ownerPlayerId?: string;
  ownerTeam?: CombatantTeam;
  damageTimer?: number;
  ultChargePerSec?: number;
  hitPulseCount?: number;
}

export interface ActiveArenaEventState {
  readonly id: string;
  readonly kind: ArenaEventKind;
  phase: VisualPhase;
  elapsedSec: number;
  readonly telegraphSec: number;
  readonly activeSec: number;
  focusX?: number;
  focusY?: number;
  dirX?: number;
  nextSpawnSec: number;
  spawnedCount: number;
  readonly targetXs: number[];
  readonly targetYs: number[];
  readonly spawnedIds: string[];
}

export interface ArenaState {
  mapId: MapId;
  blastZone: BlastZone;
  baseBlastZone: BlastZone;
  playableBounds: BlastZone;
  worldBounds: BlastZone;
  beltPlane?: BeltPlane;
  spawnCorridorHalfWidth: number;
  platforms: PlatformState[];
  props: PropState[];
  propAnchors: readonly PropAnchorBlueprint[];
  propRespawnTimer: number;
  lavaY: number | null;
  lavaPhaseSec: number;
  lavaWarnedThisCycle: boolean;
  suddenDeath: boolean;
  suddenDeathElapsedSec: number;
  collapseElapsedSec: number;
  collapseBounds: BlastZone | null;
  collapseProgress: number;
  collapseAnnounced: boolean;
  collapseOvertimeAnnounced: boolean;
  radius: number;
  baseRadius: number;
  minRadius: number;
  shrinkWarning: boolean;
  frictionMult: number;
  shrinkRateMult: number;
  baseGravityY: number;
  gravityX: number;
  gravityY: number;
  bumpBorder: boolean;
  themeTint: string | null;
  itemSpawnTimer: number;
}

export interface ActiveModSlotInfo {
  readonly modId: string;
  readonly slotIndex: number;
  readonly activatedAtRound: number;
  readonly activatedOrder: number;
  status: ModStatus;
  readonly title?: string;
  readonly titleZh?: string;
  readonly authorId?: string;
  roundStartFired?: boolean;
}

export interface PlayerTelemetryStats {
  falls: number;
  dashes: number;
  dashHits: number;
  slapHits: number;
  kos: number;
  damageDealt: number;
  wishesSubmitted: number;
  modEffectsTriggered: number;
  edgeTicks: number;
  bossDamageDealt: number;
  teammateRevives: number;
  secretsDiscovered: number;
  aliveTicks: number;
  aerialTicks: number;
  offensiveActionTicks: number;
  itemPickups: number;
}

export interface MatchTelemetry {
  readonly byPlayer: Map<string, PlayerTelemetryStats>;
}

export interface WorldState {
  matchId: string;
  matchSeed: number;
  /** Strictly monotonic across the entire match (NEVER resets between rounds). */
  matchTick: number;
  /** Resets to 0 on entering ROUND_ACTIVE. */
  roundTick: number;
  phase: GamePhase;
  phaseTimeLeftSec: number;
  round: number;
  totalRounds: number;
  roundStocks: number;
  difficulty: DifficultyLevel;
  matchMode: MatchMode;
  koBeatTimer: number | null;
  lastKoTick: number;
  wisherId: string | null;
  arena: ArenaState;
  players: PlayerState[];
  entities: EntityState[];
  zones: ZoneState[];
  modifiers: ModModifierRegistry;
  activeModSlots: ActiveModSlotInfo[];
  events: SensoryEvent[];
  telemetry: MatchTelemetry;
  arenaEventsEnabled: boolean;
  activeArenaEvents: ActiveArenaEventState[];
  nextArenaEventTimer: number;
  nextArenaEventSeq: number;
  botRng: () => number;
  mapRng: () => number;
  eventRng: () => number;
  pveRng: () => number;
  combatRng: () => number;
  nextMapEntitySeq: number;
  nextEngineEntitySeq: number;
  sketches: SketchVectorDef[];
  nextSketchSeq: number;
  pendingDefinedSketches: {
    readonly sketch: SketchVectorDef;
    readonly peelX?: number;
    readonly peelY?: number;
  }[];
  pve: PveWorldRuntimeState | null;
}

export interface CreateWorldOptions {
  readonly matchId?: string;
  readonly matchSeed?: number;
  readonly totalRounds?: number;
  readonly roundStocks?: number;
  readonly phase?: GamePhase;
  readonly round?: number;
  readonly phaseTimeLeftSec?: number;
  readonly wisherId?: string | null;
  readonly mapId?: MapId | string;
  readonly difficulty?: DifficultyLevel;
  readonly matchMode?: MatchMode;
  readonly arenaEventsEnabled?: boolean;
}
