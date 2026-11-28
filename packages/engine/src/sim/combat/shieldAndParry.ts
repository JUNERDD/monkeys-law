import {
  HITSTOP_HEAVY_MS,
  PARRY_STUN_TICKS,
  PARRY_WINDOW_TICKS,
  SHIELD_BREAK_DIZZY_TICKS,
  SHIELD_DAMAGE_ABSORB_MULT,
  TERMINAL_SPEED,
  ULTIMATE_PARRY_CHARGE,
  clampVector2D,
  getEffectiveAwakeningModifiers,
} from '@monkeys-law/shared';
import {
  clearTransientCombatState,
  isPveSquadHero,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { emitCharacterVocalSfx } from './characterAudio.js';
import {
  addPlayerUltimateCharge,
  isReflectableProjectileEntity,
  pushCoalescedShake,
  reflectProjectileEntity,
  type CombatHitParams,
} from './combatTypes.js';

export function triggerShieldBreak(world: WorldState, player: PlayerState): void {
  player.shieldHp = 0;
  player.actionState = 'dizzy';
  player.actionTick = 0;
  player.actionDurationTicks = SHIELD_BREAK_DIZZY_TICKS;
  player.dizzyTicks = SHIELD_BREAK_DIZZY_TICKS;
  player.attackDir = null;
  player.canHitCancel = false;
  player.activeWeaponKind = null;
  player.counterStanceTicks = 0;
  player.grounded = false;
  player.standingPlatformId = null;
  const popVel = clampVector2D(player.vx, -520, TERMINAL_SPEED);
  player.vx = popVel.x;
  player.vy = popVel.y;
  const playerY = player.y + (world.arena.beltPlane ? player.z : 0);
  world.events.push(
    { k: 'sfx', id: 'shield_break', x: player.x, y: playerY },
    { k: 'fx', preset: 'star_burst', x: player.x, y: playerY, color: '#38BDF8', count: 6 },
    { k: 'hitstop', ms: HITSTOP_HEAVY_MS },
    {
      k: 'float',
      text: 'SHIELD BREAK!',
      textZh: '破盾晕眩！',
      x: player.x,
      y: playerY - player.radius - 16,
      color: '#38BDF8',
    },
  );
  pushCoalescedShake(world, 0.38, 170);
}

export function handleShieldOrParry(
  world: WorldState,
  params: CombatHitParams,
  rawDamage: number,
  baseDirX: number,
): 'parried' | 'blocked' {
  const { attacker, victim } = params;
  if (victim.shieldRaiseTicks <= PARRY_WINDOW_TICKS) {
    // PERFECT PARRY! 0 damage, 0 shield loss, stun melee attacker or reflect projectile + Ultimate charge!
    victim.actionState = 'parry';
    victim.actionTick = 0;
    victim.actionDurationTicks = 8;
    victim.invulnTicks = Math.max(victim.invulnTicks, 10);
    addPlayerUltimateCharge(world, victim, ULTIMATE_PARRY_CHARGE);

    if (
      params.projectileEntity &&
      !params.isRemoteHazard &&
      isReflectableProjectileEntity(params.projectileEntity)
    ) {
      reflectProjectileEntity(params.projectileEntity, victim, 1.25, 0.5, 1.4);
    } else if (
      !params.isRemoteHazard &&
      !params.isUltimateHit &&
      attacker &&
      attacker.lifecycle === 'ALIVE' &&
      attacker.invulnTicks <= 0 &&
      attacker.actionState !== 'ultimate'
    ) {
      attacker.hitstunTicks = Math.max(attacker.hitstunTicks, PARRY_STUN_TICKS);
      attacker.actionState = 'hitstun';
      attacker.actionTick = 0;
      attacker.actionDurationTicks = attacker.hitstunTicks;
      clearTransientCombatState(attacker);
      attacker.ledgeGrabRefreshed = true;
      attacker.vx = -baseDirX * 180;
    }

    const victimY = victim.y + (world.arena.beltPlane ? victim.z : 0);
    world.events.push(
      { k: 'sfx', id: 'parry_clang', x: victim.x, y: victimY },
      { k: 'fx', preset: 'ring', x: victim.x, y: victimY, color: '#FACC15', count: 2 },
      { k: 'fx', preset: 'stars', x: victim.x, y: victimY, color: '#FACC15', count: 4 },
      { k: 'hitstop', ms: HITSTOP_HEAVY_MS },
      {
        k: 'float',
        text: 'PARRY!',
        textZh: '完美格挡！',
        x: victim.x,
        y: victimY - victim.radius - 14,
        color: '#FACC15',
      },
    );
    emitCharacterVocalSfx(world, victim, 'char_focus', { y: victimY });
    return 'parried';
  }

  // Standard shield block (with PvE-only awakening shieldBreakMult scaling)
  const awakenShieldMult =
    world.pve && attacker && isPveSquadHero(attacker)
      ? getEffectiveAwakeningModifiers(attacker.fighterId, {
          matchMode: world.matchMode,
          awakenedTier: attacker.awakenedTier,
        }).shieldBreakMult
      : 1;
  const shieldDrain =
    rawDamage * SHIELD_DAMAGE_ABSORB_MULT * (params.shieldBreakMult ?? 1) * awakenShieldMult;
  victim.shieldHp = Math.max(0, victim.shieldHp - shieldDrain);
  const blockedVel = clampVector2D(
    victim.vx + baseDirX * Math.min(220, params.baseKb * 0.35),
    victim.vy,
    TERMINAL_SPEED,
  );
  victim.vx = blockedVel.x;
  victim.vy = blockedVel.y;

  if (victim.shieldHp <= 0) {
    triggerShieldBreak(world, victim);
  } else {
    const victimY = victim.y + (world.arena.beltPlane ? victim.z : 0);
    world.events.push(
      { k: 'sfx', id: 'bonk', x: victim.x, y: victimY, pitch: 1.25 },
      { k: 'fx', preset: 'ring', x: victim.x, y: victimY, color: '#60A5FA', count: 1 },
    );
  }
  return 'blocked';
}
