import {
  AIR_DODGE_COOLDOWN_SEC,
  AIR_DODGE_DURATION_TICKS,
  AIR_DODGE_ENDLAG_TICKS,
  AIR_DODGE_IFRAME_TICKS,
  AIR_DODGE_SPEED,
  DAMAGE_PCT_MAX,
  DAMAGE_PCT_MIN,
  DT,
  KB_DAMAGE_DIVISOR,
  KB_DI_MAX_ANGLE_RAD,
  KB_QUADRATIC_DIVISOR,
  TERMINAL_SPEED,
  clamp,
  clampVector2D,
  normalize2D,
} from '@monkeys-law/shared';
import type { CombatantTeam } from '@monkeys-law/shared';
import {
  checkBossPhaseTransitions,
  finalizePveEnemyDefeat,
  onPveHeroStockLoss,
  tryAutoSaveWithPotion,
  tryTriggerCh20ClashLockHold,
} from '../pve.js';
import {
  clearTransientCombatState,
  getOrCreatePlayerTelemetry,
  isOwnerHostileToVictim,
  isPveSquadHero,
  isTelemetryTrackedActor,
  isTelemetryTrackedActorId,
  recomputePlayerModifiers,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { emitCharacterVocalSfx } from './characterAudio.js';
import type { TickPhysicsEvents } from './combatTypes.js';

export function computeArenaKnockback(params: {
  readonly damagePct: number;
  readonly baseKb: number;
  readonly kbScaling: number;
  readonly victimWeight: number;
  readonly knockbackTakenMult: number;
  readonly attackerDamageDealtMult: number;
  readonly chargeLaunchMult?: number;
  readonly hasStarArmor?: boolean;
}): number {
  const d = Math.max(0, params.damagePct);
  const weight = Math.max(0.4, params.victimWeight);
  const scaledTerm = params.kbScaling * (d / KB_DAMAGE_DIVISOR) * (1 + d / KB_QUADRATIC_DIVISOR);
  const starArmorMult = params.hasStarArmor ? 0.5 : 1.0;
  const chargeMult = params.chargeLaunchMult ?? 1.0;
  const kb =
    ((params.baseKb + scaledTerm) / weight) *
    params.knockbackTakenMult *
    params.attackerDamageDealtMult *
    chargeMult *
    starArmorMult;
  return clamp(kb, 0, TERMINAL_SPEED);
}

/**
 * Rotates a unit launch direction vector `(dirX, dirY)` by up to `±KB_DI_MAX_ANGLE_RAD`
 * based on the victim's perpendicular stick input (Directional Influence).
 */
export function applyDirectionalInfluence(
  dirX: number,
  dirY: number,
  moveX: number,
  moveY: number,
  invertControls: boolean,
): { readonly x: number; readonly y: number } {
  const diX = invertControls ? -moveX : moveX;
  const diY = invertControls ? -moveY : moveY;
  // Perpendicular vector to launch direction
  const perpX = -dirY;
  const perpY = dirX;
  const perpDot = clamp(diX * perpX + diY * perpY, -1, 1);
  const deltaAngle = perpDot * KB_DI_MAX_ANGLE_RAD;
  const cos = Math.cos(deltaAngle);
  const sin = Math.sin(deltaAngle);
  return {
    x: dirX * cos - dirY * sin,
    y: dirX * sin + dirY * cos,
  };
}

export function markMercyCourierDamagedIfApplicable(
  world: WorldState,
  victim: PlayerState,
  attacker: PlayerState | null,
  attackerTeam?: CombatantTeam,
): void {
  if (
    world.pve &&
    victim.role === 'courier' &&
    victim.team === 'neutral' &&
    (attacker?.team === 'heroes' || attackerTeam === 'heroes')
  ) {
    world.pve.mercyCourierDamaged = true;
  }
}

export function applyPveHpDamageAndTransitions(
  world: WorldState,
  victim: PlayerState,
  attacker: PlayerState | null,
  damage: number,
  attackerId?: string | null,
  attackerTeam?: CombatantTeam,
): void {
  if (victim.maxHp <= 0 || damage <= 0) {
    return;
  }

  // 2.5D belt-scroll PvE hero HP & mount armor path
  if (world.pve !== null && isPveSquadHero(victim)) {
    let effectiveDmg = damage;
    if (victim.mountKind !== undefined && victim.mountHp > 0) {
      const absorbed = Math.ceil(damage * 0.5);
      victim.mountHp = Math.max(0, victim.mountHp - absorbed);
      effectiveDmg = Math.max(1, damage - absorbed);
      if (victim.mountHp <= 0) {
        delete victim.mountKind;
        victim.mountHp = 0;
        recomputePlayerModifiers(world, victim);
        world.events.push({
          k: 'float',
          text: 'MOUNT DOWN!',
          textZh: '坐骑撤退！',
          x: victim.x,
          y: victim.y + (world.arena.beltPlane ? victim.z : 0) - victim.radius - 16,
          color: '#F59E0B',
        });
      }
    }
    victim.hp = Math.max(0, victim.hp - effectiveDmg);
    if (victim.hp <= 0) {
      if (tryAutoSaveWithPotion(world, victim)) {
        return;
      }
      victim.stocks = 0;
      victim.lifecycle = 'ELIMINATED';
      victim.vx = 0;
      victim.vy = 0;
      clearTransientCombatState(victim);
      onPveHeroStockLoss(world, victim);
    }
    return;
  }

  victim.hp = Math.max(0, victim.hp - damage);
  const resolvedId = attacker?.id ?? attackerId ?? null;
  const resolvedTeam = attacker?.team ?? attackerTeam;
  if (
    resolvedId &&
    resolvedTeam === 'heroes' &&
    (victim.role === 'boss' || victim.role === 'miniboss') &&
    (attacker ? isTelemetryTrackedActor(attacker) : isTelemetryTrackedActorId(world, resolvedId))
  ) {
    getOrCreatePlayerTelemetry(world.telemetry, resolvedId).bossDamageDealt += damage;
  }
  if (tryTriggerCh20ClashLockHold(world, victim)) {
    return;
  }
  if (victim.hp <= 0) {
    finalizePveEnemyDefeat(world, victim, attacker, 'hp');
  } else if (victim.role === 'boss') {
    checkBossPhaseTransitions(world, victim);
  }
}

export interface PassiveCorrosionParams {
  readonly attacker: PlayerState | null;
  readonly attackerId?: string | null;
  readonly attackerTeam?: CombatantTeam;
  readonly victim: PlayerState;
  readonly damage: number;
  readonly fxColor?: string;
}

/**
 * Applies non-knockback periodic corrosion damage (e.g. Zestlock's `acid_pool`) through
 * canonical combat accounting: hostility checks, neutral Peach Courier mercy voiding,
 * `damageDealt` / `bossDamageDealt` telemetry, KO attribution, and PvE HP/boss phase transitions.
 */
export function applyPassiveCorrosionDamage(
  world: WorldState,
  params: PassiveCorrosionParams,
): boolean {
  const { attacker, attackerId, attackerTeam, victim, damage } = params;
  if (
    damage <= 0 ||
    victim.lifecycle !== 'ALIVE' ||
    victim.invulnTicks > 0 ||
    (attackerId && victim.id === attackerId) ||
    !isOwnerHostileToVictim(attacker, attackerTeam, victim)
  ) {
    return false;
  }

  markMercyCourierDamagedIfApplicable(world, victim, attacker, attackerTeam);

  victim.damagePct = clamp(victim.damagePct + damage, DAMAGE_PCT_MIN, DAMAGE_PCT_MAX);
  const resolvedAttackerId = attacker?.id ?? attackerId ?? null;
  if (resolvedAttackerId && resolvedAttackerId !== victim.id) {
    victim.lastHitBy = resolvedAttackerId;
    const hitTeam = attacker?.team ?? attackerTeam;
    if (hitTeam !== undefined) {
      victim.lastHitTeam = hitTeam;
    } else {
      delete victim.lastHitTeam;
    }
    victim.lastHitTick = world.matchTick;
    if (
      attacker
        ? isTelemetryTrackedActor(attacker)
        : isTelemetryTrackedActorId(world, resolvedAttackerId)
    ) {
      getOrCreatePlayerTelemetry(world.telemetry, resolvedAttackerId).damageDealt += damage;
    }
  }

  world.events.push({
    k: 'fx',
    preset: 'splash',
    x: victim.x,
    y: victim.y,
    color: params.fxColor ?? '#84CC16',
    count: 3,
  });

  applyPveHpDamageAndTransitions(world, victim, attacker, damage, resolvedAttackerId, attackerTeam);
  return true;
}

export function startAirDodge(
  world: WorldState,
  player: PlayerState,
  mx: number,
  my: number,
  events: TickPhysicsEvents,
): boolean {
  if (player.grounded || player.dashCooldown > 0) {
    return false;
  }
  const moveNorm = normalize2D(mx, my);
  const dirX = moveNorm.length > 0.15 ? moveNorm.x : 0;
  const dirY = moveNorm.length > 0.15 ? moveNorm.y : 0;

  if (dirX !== 0 || dirY !== 0) {
    const burst = AIR_DODGE_SPEED * player.mods.dashPowerMult;
    const clamped = clampVector2D(dirX * burst, dirY * burst, TERMINAL_SPEED);
    player.vx = clamped.x;
    player.vy = clamped.y;
  } else {
    player.vx *= 0.35;
    player.vy *= 0.25;
  }

  player.actionState = 'air_dodge';
  player.actionTick = 0;
  player.actionDurationTicks = AIR_DODGE_DURATION_TICKS + AIR_DODGE_ENDLAG_TICKS;
  player.invulnTicks = Math.max(player.invulnTicks, AIR_DODGE_IFRAME_TICKS);
  player.dashTimer = AIR_DODGE_DURATION_TICKS * DT;
  player.dashCooldownMax = AIR_DODGE_COOLDOWN_SEC * player.mods.dashCooldownMult;
  player.dashCooldown = player.dashCooldownMax;
  player.fastFalling = false;

  if (isTelemetryTrackedActor(player)) {
    getOrCreatePlayerTelemetry(world.telemetry, player.id).dashes += 1;
  }
  world.events.push(
    { k: 'sfx', id: 'dash_whoosh', x: player.x, y: player.y },
    { k: 'fx', preset: 'ring', x: player.x, y: player.y, color: '#E2E8F0', count: 1 },
  );
  emitCharacterVocalSfx(world, player, 'char_focus', { volScale: 0.85 });
  events.dashEvents.push({
    playerId: player.id,
    x: player.x,
    y: player.y,
    dirX: dirX !== 0 || dirY !== 0 ? dirX : player.facing,
    dirY,
  });
  return true;
}
