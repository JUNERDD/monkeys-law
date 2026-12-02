import {
  SHIELD_MAX_HP,
  SKETCH_CHALK_INITIAL,
  computeFighterMaxArmorHp,
  getFighterDef,
} from '@monkeys-law/shared';
import { resetAgentTransientControlState } from './agentTypes.js';
import type { ActionInputBuffers, BufferedActionKind, PlayerState } from './playerTypes.js';

export const BUFFERED_ACTION_KINDS: readonly BufferedActionKind[] = [
  'attack',
  'special',
  'downSkill',
  'shield',
  'ultimate',
  'throwItem',
];

export function clearActionBuffers(buffers: ActionInputBuffers): void {
  for (let i = 0; i < BUFFERED_ACTION_KINDS.length; i++) {
    const kind = BUFFERED_ACTION_KINDS[i]!;
    const slot = buffers[kind];
    slot.ticksLeft = 0;
    slot.moveX = 0;
    slot.moveY = 0;
  }
}

/**
 * Clears transient buffered/latched inputs (jump buffer, sub-tick directional pulses, and multi-tick
 * action buffers) in place while preserving live held `player.input.*` and `prev*` edge states.
 */
export function clearPlayerTransientInputs(player: PlayerState): void {
  player.pendingJump = false;
  player.jumpBufferTicks = 0;
  player.tickLatchedMoveX = 0;
  player.tickLatchedMoveY = 0;
  clearActionBuffers(player.actionBuffers);
}

/**
 * Canonical in-place reset of a player's held inputs, edge latches, and transient action buffers.
 */
export function clearPlayerInputState(player: PlayerState): void {
  player.input.moveX = 0;
  player.input.moveY = 0;
  player.input.jump = false;
  player.input.attack = false;
  player.input.special = false;
  player.input.shield = false;
  player.input.downSkill = false;
  player.input.ultimate = false;
  player.input.throwItem = false;
  player.prevJump = false;
  player.prevAttack = false;
  player.prevSpecial = false;
  player.prevShield = false;
  player.prevDownSkill = false;
  player.prevUltimate = false;
  player.prevThrowItem = false;
  clearPlayerTransientInputs(player);
}

/**
 * Clears transient per-action combat flags whenever an active combat state is interrupted
 * (hitstun, lava hazard, ledge-grab, non-ultimate spring bounce, KO, or action completion).
 */
export function clearTransientCombatState(player: PlayerState): void {
  player.attackDir = null;
  player.attackHitTargets.clear();
  player.chargeTicks = 0;
  player.chargeRatio = 0;
  player.pendingSmashChargeRatio = 0;
  player.canHitCancel = false;
  player.activeWeaponKind = null;
  player.activeWeaponSketchId = null;
  player.activeWeaponSketchMeleeSpec = null;
  player.counterStanceTicks = 0;
  player.ultimateActiveTicks = 0;
  player.ultimateBurstPhase = 0;
}

/**
 * Resets a single fighter's transient combat/kinematic state for round start or respawn.
 */
export function resetPlayerTransientCombatState(
  player: PlayerState,
  options: {
    readonly resetStocksTo?: number;
    readonly invulnTicks?: number;
    readonly resetUltimateCharge?: boolean;
  } = {},
): void {
  const fighterDef = getFighterDef(player.fighterId);
  player.vx = 0;
  player.vy = 0;
  player.grounded = false;
  player.standingPlatformId = null;
  player.coyoteTicks = 0;
  player.jumpBufferTicks = 0;
  player.jumpsLeft = fighterDef.airJumps;
  player.dropThroughTicks = 0;
  player.fastFalling = false;
  player.upSpecialUsed = false;
  player.ledgePlatformId = null;
  player.ledgeSide = null;
  player.ledgeHangTicks = 0;
  player.ledgeGrabCooldownTicks = 0;
  player.ledgeGrabRefreshed = true;

  player.damagePct = 0;
  if (options.resetStocksTo !== undefined) {
    player.stocks = options.resetStocksTo;
  }
  if (options.resetUltimateCharge) {
    player.ultimateCharge = 0;
  }
  player.actionState = options.invulnTicks && options.invulnTicks > 0 ? 'respawn' : 'idle';
  player.actionTick = 0;
  player.actionDurationTicks = 0;
  clearTransientCombatState(player);
  player.jabStep = 0;
  player.jabComboTimerTicks = 0;
  player.chargeDir = 'forward';
  player.shieldHp = SHIELD_MAX_HP;
  player.shieldRaiseTicks = 0;
  const maxArmorHp = computeFighterMaxArmorHp(fighterDef.weight);
  player.maxArmorHp = maxArmorHp;
  player.armorHp = maxArmorHp;
  player.armorBroken = false;
  player.hitstunTicks = 0;
  player.invulnTicks = options.invulnTicks ?? 0;
  player.dizzyTicks = 0;

  player.dashTimer = 0;
  player.dashCooldown = 0;
  player.dashCooldownMax = 1.4;
  player.abilityCooldown = 0;
  player.upSpecialCooldown = 0;
  player.downSpecialCooldown = 0;
  player.itemFireCooldown = 0;
  player.starArmorTimer = 0;
  player.fallTicks = 0;
  player.respawnTimer = 0;
  player.impulseImmuneTimer = 0;
  player.comboCount = 0;
  player.comboDamage = 0;
  player.comboTimerTicks = 0;
  player.comboTargetId = null;
  player.victimComboHitsTaken = 0;
  player.victimComboResetTicks = 0;
  player.heldItem = null;
  player.heldItemUses = 0;
  player.heldItemMaxUses = 0;
  player.chalk = SKETCH_CHALK_INITIAL;
  player.sketchCooldownTicks = 0;
  player.sketchShieldTicks = 0;
  player.lastSketchWarnTick = -100;
  player.heldSketchId = null;
  player.heldSketchSpec = null;
  player.koType = null;
  player.lastHitBy = null;
  delete player.lastHitTeam;
  player.lastHitTick = -1;
  player.knockedOutEmitted = false;
  clearPlayerInputState(player);
  player.downedReviveProgress = 0;
  player.downedTicks = 0;
  player.botDecisionTick = -1;
  player.botNextAttackTick = 0;
  player.nextEnemyAttackTick = 0;
  delete player.botLastInput;
  player.vz = 0;
  player.titanTicks = 0;
  delete player.mountKind;
  player.mountHp = 0;
  player.companionCooldownSec = 0;
  player.bossActionCooldownSec = 0;
  player.bossPatternIdx = 0;
  delete player.bossAim;
  player.cprLastTapTick = -100;
  player.necroSummonCooldownSec = 0;
  delete player.cutscenePose;
  delete player.veilGlitchPct;
  if (player.agent) {
    resetAgentTransientControlState(player.agent);
  }
}
