import {
  DEFAULT_FIGHTER_ID,
  DEFAULT_ROUND_STOCKS,
  PLAYER_COLORS,
  PLAYER_MOD_NUMERIC_CLAMPS,
  SHIELD_MAX_HP,
  SKETCH_CHALK_INITIAL,
  clamp,
  computeFighterMaxArmorHp,
  getDefaultFighterForSlot,
  getFighterDef,
  isFighterId,
  sanitizeText,
} from '@monkeys-law/shared';
import type {
  AgentControlMode,
  CombatantRole,
  CombatantTeam,
  EnemyArchetypeId,
  FighterId,
  PlayerLifecycle,
} from '@monkeys-law/shared';
import { createAgentCombatControlState } from './agentTypes.js';
import { createDefaultEffectivePlayerMods } from './registry.js';
import type { ActionInputBuffers, PlayerState } from './playerTypes.js';

export function createEmptyActionBuffers(): ActionInputBuffers {
  return {
    attack: { ticksLeft: 0, moveX: 0, moveY: 0 },
    special: { ticksLeft: 0, moveX: 0, moveY: 0 },
    downSkill: { ticksLeft: 0, moveX: 0, moveY: 0 },
    shield: { ticksLeft: 0, moveX: 0, moveY: 0 },
    ultimate: { ticksLeft: 0, moveX: 0, moveY: 0 },
    throwItem: { ticksLeft: 0, moveX: 0, moveY: 0 },
  };
}

export interface CreatePlayerOptions {
  readonly id: string;
  readonly name: string;
  readonly color?: string;
  readonly fighterId?: FighterId;
  readonly isBot?: boolean;
  readonly isAgent?: boolean;
  readonly agentControlMode?: AgentControlMode;
  readonly graceExempt?: boolean;
  readonly slotLabel?: string;
  readonly updatedAtTick?: number;
  readonly isHost?: boolean;
  readonly connected?: boolean;
  readonly joinedOrder?: number;
  readonly lifecycle?: PlayerLifecycle;
  readonly stocks?: number;
  readonly x?: number;
  readonly y?: number;
  readonly team?: CombatantTeam;
  readonly role?: CombatantRole;
  readonly enemyKind?: EnemyArchetypeId;
  readonly hp?: number;
  readonly maxHp?: number;
  readonly scale?: number;
  readonly weightMult?: number;
  readonly pveDamageMult?: number;
  readonly pveCooldownMult?: number;
}

export function createPlayerState(options: CreatePlayerOptions): PlayerState {
  const joinedOrder = options.joinedOrder ?? 0;
  const fallbackColor = PLAYER_COLORS[joinedOrder % PLAYER_COLORS.length] ?? '#FF595E';
  const cleanName = sanitizeText(options.name, 24) || 'Player';
  const fighterId: FighterId =
    options.fighterId && isFighterId(options.fighterId)
      ? options.fighterId
      : getDefaultFighterForSlot(joinedOrder > 0 ? joinedOrder - 1 : 0);
  const fighterDef = getFighterDef(fighterId);
  const maxArmorHp = computeFighterMaxArmorHp(fighterDef.weight);
  const baseScale = clamp(
    options.scale ?? 1,
    PLAYER_MOD_NUMERIC_CLAMPS.scale.global.min,
    PLAYER_MOD_NUMERIC_CLAMPS.scale.global.max,
  );
  const defaultMods = createDefaultEffectivePlayerMods();
  defaultMods.scale = baseScale;

  const isBot = options.isBot ?? false;
  const isAgent = !isBot && (options.isAgent ?? false);
  const hasAgentControl = isAgent || (!isBot && options.agentControlMode !== undefined);
  const fallbackSlotIndex = joinedOrder > 0 ? Math.min(6, joinedOrder) : 1;
  const agentState = hasAgentControl
    ? createAgentCombatControlState({
        ...(options.agentControlMode !== undefined
          ? { controlMode: options.agentControlMode }
          : {}),
        ...(options.graceExempt !== undefined ? { graceExempt: options.graceExempt } : {}),
        slotLabel: options.slotLabel ?? `P${fallbackSlotIndex}`,
        ...(options.updatedAtTick !== undefined ? { updatedAtTick: options.updatedAtTick } : {}),
      })
    : undefined;

  return {
    id: options.id,
    name: cleanName,
    color: options.color ?? fallbackColor,
    fighterId,
    isBot,
    isAgent,
    isHost: options.isHost ?? false,
    connected: options.connected ?? true,
    joinedOrder,
    disconnectGraceTicks: 0,
    lifecycle: options.lifecycle ?? 'ALIVE',
    score: 0,
    roundScoreDelta: 0,
    roundKoCount: 0,

    x: options.x ?? 0,
    y: options.y ?? 100,
    vx: 0,
    vy: 0,
    aimX: 1,
    aimY: 0,
    baseRadius: fighterDef.radius,
    radius: fighterDef.radius * baseScale,
    facing: 1,

    grounded: false,
    standingPlatformId: null,
    coyoteTicks: 0,
    jumpBufferTicks: 0,
    jumpsLeft: fighterDef.airJumps,
    dropThroughTicks: 0,
    fastFalling: false,
    upSpecialUsed: false,
    ledgePlatformId: null,
    ledgeSide: null,
    ledgeHangTicks: 0,
    ledgeGrabCooldownTicks: 0,
    ledgeGrabRefreshed: true,

    damagePct: 0,
    stocks: options.stocks ?? DEFAULT_ROUND_STOCKS,
    actionState: 'idle',
    actionTick: 0,
    actionDurationTicks: 0,
    attackDir: null,
    attackHitTargets: new Set<string>(),
    jabStep: 0,
    jabComboTimerTicks: 0,
    chargeTicks: 0,
    chargeRatio: 0,
    chargeDir: 'forward',
    pendingSmashChargeRatio: 0,
    shieldHp: SHIELD_MAX_HP,
    shieldRaiseTicks: 0,
    armorHp: maxArmorHp,
    maxArmorHp,
    armorBroken: false,
    hitstunTicks: 0,
    invulnTicks: 0,
    dizzyTicks: 0,

    dashTimer: 0,
    dashCooldown: 0,
    dashCooldownMax: 1.4,
    abilityCooldown: 0,
    upSpecialCooldown: 0,
    downSpecialCooldown: 0,
    itemFireCooldown: 0,
    starArmorTimer: 0,
    fallTicks: 0,
    respawnTimer: 0,
    impulseImmuneTimer: 0,

    ultimateCharge: 0,
    ultimateActiveTicks: 0,
    ultimateBurstPhase: 0,
    comboCount: 0,
    comboDamage: 0,
    comboTimerTicks: 0,
    comboTargetId: null,
    canHitCancel: false,
    victimComboHitsTaken: 0,
    victimComboResetTicks: 0,
    counterStanceTicks: 0,

    heldItem: null,
    heldItemUses: 0,
    heldItemMaxUses: 0,
    activeWeaponKind: null,
    activeWeaponSketchId: null,
    activeWeaponSketchMeleeSpec: null,
    chalk: SKETCH_CHALK_INITIAL,
    sketchCooldownTicks: 0,
    sketchShieldTicks: 0,
    lastSketchWarnTick: -100,
    heldSketchId: null,
    heldSketchSpec: null,

    koType: null,
    lastHitBy: null,
    lastHitTick: -1,
    knockedOutEmitted: false,

    lastAckSeq: -1,
    input: {
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: false,
      special: false,
      shield: false,
      downSkill: false,
      ultimate: false,
      throwItem: false,
      aimX: 1,
      aimY: 0,
    },
    prevJump: false,
    prevAttack: false,
    prevSpecial: false,
    prevShield: false,
    prevDownSkill: false,
    prevUltimate: false,
    prevThrowItem: false,
    pendingJump: false,
    actionBuffers: createEmptyActionBuffers(),
    tickLatchedMoveX: 0,
    tickLatchedMoveY: 0,

    team: options.team ?? 'ffa',
    role: options.role ?? 'hero',
    ...(options.enemyKind !== undefined ? { enemyKind: options.enemyKind } : {}),
    hp: options.hp ?? 0,
    maxHp: options.maxHp ?? 0,
    bossPhase: 1,
    bossEnraged: false,
    scale: baseScale,
    weightMult: Math.max(0.5, options.weightMult ?? 1),
    pveDamageMult: Math.max(0.2, options.pveDamageMult ?? 1),
    pveCooldownMult: Math.max(0.35, options.pveCooldownMult ?? 1),
    pveSpeedMult: 1,
    downedReviveProgress: 0,
    downedTicks: 0,
    botDecisionTick: -1,
    botNextAttackTick: 0,
    nextEnemyAttackTick: 0,

    z: 0,
    vz: 0,
    mana: 0,
    maxMana: 0,
    mountHp: 0,
    titanTicks: 0,
    potions: 0,
    tonics: 0,
    level: 1,
    companionCooldownSec: 0,
    bossActionCooldownSec: 0,
    bossPatternIdx: 0,
    cprLastTapTick: -100,
    necroSummonCooldownSec: 0,

    awakenedTier: 0,

    mods: defaultMods,
    ...(agentState !== undefined ? { agent: agentState } : {}),
  };
}

export function applyFighterIdentity(player: PlayerState, fighterId: FighterId): void {
  const safeId = isFighterId(fighterId) ? fighterId : DEFAULT_FIGHTER_ID;
  const def = getFighterDef(safeId);
  const maxArmorHp = computeFighterMaxArmorHp(def.weight);
  player.fighterId = safeId;
  player.baseRadius = def.radius;
  player.radius = def.radius * player.mods.scale;
  player.jumpsLeft = def.airJumps;
  player.maxArmorHp = maxArmorHp;
  player.armorHp = maxArmorHp;
  player.armorBroken = false;
}
