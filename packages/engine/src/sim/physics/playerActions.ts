import {
  ATTACK_KIT,
  DOUBLE_JUMP_SPEED,
  DROP_THROUGH_TICKS,
  DT,
  JUMP_SPEED,
  SHIELD_DRAIN_PER_SEC,
  SHIELD_MAX_HP,
  SHIELD_REGEN_PER_SEC,
  SMASH_MAX_CHARGE_TICKS,
  clamp,
  getFighterDef,
} from '@monkeys-law/shared';
import {
  releaseChargedSmash,
  startAirDodge,
  startPlayerAttack,
  startPlayerDownSpecial,
  startPlayerSpecial,
  startPlayerUltimate,
  stepPlayerUltimate,
  throwHeldItem,
  triggerShieldBreak,
  type TickPhysicsEvents,
} from '../combat.js';
import { emitCharacterVocalSfx } from '../combat/characterAudio.js';
import {
  clearTransientCombatState,
  findPlatform,
  isPveSquadHero,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { tryHitCancel } from './hitCancel.js';
import { consumeBufferedAction, getBufferedActionDir, hasBufferedAction } from './inputBuffer.js';

export function isActionBusy(state: PlayerState['actionState']): boolean {
  return (
    state === 'jab_1' ||
    state === 'jab_2' ||
    state === 'jab_3' ||
    state === 'forward_tilt' ||
    state === 'up_tilt' ||
    state === 'neutral_air' ||
    state === 'forward_air' ||
    state === 'up_air' ||
    state === 'smash_charge' ||
    state === 'side_smash' ||
    state === 'up_smash' ||
    state === 'down_air' ||
    state === 'special' ||
    state === 'up_special' ||
    state === 'down_special' ||
    state === 'ultimate' ||
    state === 'parry' ||
    state === 'air_dodge' ||
    state === 'item_use'
  );
}

export function performPlayerJump(world: WorldState, p: PlayerState): boolean {
  const def = getFighterDef(p.fighterId);
  if (p.grounded || p.coyoteTicks > 0) {
    p.vy = -def.jumpSpeed * p.mods.jumpMult;
    p.grounded = false;
    p.standingPlatformId = null;
    p.coyoteTicks = 0;
    p.jumpBufferTicks = 0;
    p.fastFalling = false;
    p.canHitCancel = false;
    p.activeWeaponKind = null;
    p.activeWeaponSketchId = null;
    p.activeWeaponSketchMeleeSpec = null;
    p.attackDir = null;
    p.pendingSmashChargeRatio = 0;
    p.actionState = 'jump';
    p.actionTick = 0;
    const zOff = world.arena.beltPlane ? p.z : 0;
    world.events.push(
      { k: 'sfx', id: 'jump_whoosh', x: p.x, y: p.y + zOff },
      { k: 'fx', preset: 'smoke', x: p.x, y: p.y + p.radius + zOff, count: 2 },
    );
    emitCharacterVocalSfx(world, p, 'char_hop', { y: p.y + zOff, volScale: 0.8 });
    return true;
  }
  if (p.jumpsLeft > 0) {
    p.jumpsLeft -= 1;
    const airJumpScale = def.jumpSpeed / JUMP_SPEED;
    p.vy = -DOUBLE_JUMP_SPEED * airJumpScale * p.mods.jumpMult;
    p.jumpBufferTicks = 0;
    p.fastFalling = false;
    p.canHitCancel = false;
    p.activeWeaponKind = null;
    p.activeWeaponSketchId = null;
    p.activeWeaponSketchMeleeSpec = null;
    p.attackDir = null;
    p.pendingSmashChargeRatio = 0;
    p.actionState = 'jump';
    p.actionTick = 0;
    const zOff = world.arena.beltPlane ? p.z : 0;
    world.events.push(
      { k: 'sfx', id: 'double_jump', x: p.x, y: p.y + zOff },
      {
        k: 'fx',
        preset: 'ring',
        x: p.x,
        y: p.y + p.radius * 0.6 + zOff,
        color: p.color,
        count: 1,
      },
    );
    emitCharacterVocalSfx(world, p, 'char_hop', {
      y: p.y + zOff,
      pitchScale: 1.07,
      volScale: 0.92,
    });
    return true;
  }
  return false;
}

export function stepPlayerActionState(
  world: WorldState,
  p: PlayerState,
  mx: number,
  my: number,
  events: TickPhysicsEvents,
): void {
  let canActNow = false;

  if (p.dizzyTicks > 0) {
    p.dizzyTicks -= 1;
    p.actionState = 'dizzy';
    p.actionTick += 1;
    if (p.dizzyTicks <= 0) {
      p.shieldHp = SHIELD_MAX_HP * 0.5;
      p.actionState = p.grounded ? 'idle' : 'fall';
      p.actionTick = 0;
      canActNow = true;
    }
  } else if (p.hitstunTicks > 0) {
    p.hitstunTicks -= 1;
    p.actionState = 'hitstun';
    p.actionTick += 1;
    if (p.hitstunTicks <= 0) {
      p.actionState = p.grounded ? 'idle' : 'fall';
      p.actionTick = 0;
      canActNow = true;
    }
  } else if (p.actionState === 'smash_charge') {
    p.chargeTicks += 1;
    p.actionTick += 1;
    p.chargeRatio = clamp(p.chargeTicks / SMASH_MAX_CHARGE_TICKS, 0, 1);
    if (!p.input.attack || p.chargeTicks >= SMASH_MAX_CHARGE_TICKS || !p.grounded) {
      releaseChargedSmash(world, p);
    }
  } else if (isActionBusy(p.actionState)) {
    p.actionTick += 1;
    if (p.actionState === 'ultimate') {
      stepPlayerUltimate(world, p, events);
    }

    // Hit-Cancel Graph (strictly hit-only via canHitCancel, zero whiff cancels!)
    const didHitCancel = tryHitCancel(world, p, mx, my, events, performPlayerJump);
    if (!didHitCancel) {
      // Natural Jab 1 -> Jab 2 -> Jab 3 chaining once active frames finish (allowed while moving horizontally!)
      const jab1ChainTick = ATTACK_KIT.jab1.startupTicks + ATTACK_KIT.jab1.activeTicks;
      const jab2ChainTick = ATTACK_KIT.jab2.startupTicks + ATTACK_KIT.jab2.activeTicks;
      const canChainJab =
        (p.actionState === 'jab_1' && p.actionTick >= jab1ChainTick) ||
        (p.actionState === 'jab_2' && p.actionTick >= jab2ChainTick);
      const atkDir = getBufferedActionDir(p, 'attack', mx, my);
      let didJabChain = false;
      if (
        canChainJab &&
        hasBufferedAction(p, 'attack') &&
        p.grounded &&
        (world.arena.beltPlane !== undefined || (atkDir.my >= -0.45 && atkDir.my <= 0.45))
      ) {
        if (startPlayerAttack(world, p, atkDir.mx, atkDir.my, 'jab_chain')) {
          consumeBufferedAction(p, 'attack');
          didJabChain = true;
        }
      }
      if (!didJabChain && p.actionTick >= p.actionDurationTicks) {
        clearTransientCombatState(p);
        p.actionState = p.grounded ? 'idle' : 'fall';
        p.actionTick = 0;
        p.actionDurationTicks = 0;
        canActNow = true;
      }
    }
  } else {
    canActNow = true;
  }

  if (canActNow) {
    const shieldTapBuffered = p.actionState !== 'shield' && hasBufferedAction(p, 'shield');
    if (p.grounded && (p.input.shield || shieldTapBuffered) && p.shieldHp > 0) {
      if (shieldTapBuffered) {
        consumeBufferedAction(p, 'shield');
      }
      if (p.actionState !== 'shield') {
        p.actionState = 'shield';
        p.actionTick = 0;
        p.shieldRaiseTicks = 0;
      } else {
        p.actionTick += 1;
        p.shieldRaiseTicks += 1;
      }
      p.shieldHp = Math.max(0, p.shieldHp - SHIELD_DRAIN_PER_SEC * DT);
      if (p.shieldHp <= 0) {
        triggerShieldBreak(world, p);
      }
    } else {
      if (p.actionState === 'shield') {
        p.actionState = p.grounded ? 'idle' : 'fall';
        p.actionTick = 0;
      }

      let startedAction = false;

      if (!startedAction && hasBufferedAction(p, 'ultimate')) {
        const dir = getBufferedActionDir(p, 'ultimate', mx, my);
        startedAction = startPlayerUltimate(world, p, dir.mx, events);
        if (startedAction) {
          consumeBufferedAction(p, 'ultimate');
        }
      }
      if (!startedAction && !p.grounded && hasBufferedAction(p, 'shield')) {
        const dir = getBufferedActionDir(p, 'shield', mx, my);
        startedAction = startAirDodge(world, p, dir.mx, dir.my, events);
        if (startedAction) {
          consumeBufferedAction(p, 'shield');
        }
      }
      if (!startedAction && hasBufferedAction(p, 'throwItem')) {
        const dir = getBufferedActionDir(p, 'throwItem', mx, my);
        startedAction = throwHeldItem(world, p, dir.mx, dir.my);
        if (startedAction) {
          consumeBufferedAction(p, 'throwItem');
        }
      }
      if (!startedAction && hasBufferedAction(p, 'downSkill')) {
        const dir = getBufferedActionDir(p, 'downSkill', mx, my);
        startedAction = startPlayerDownSpecial(world, p, dir.mx, events);
        if (startedAction) {
          consumeBufferedAction(p, 'downSkill');
        }
      }
      if (!startedAction && hasBufferedAction(p, 'special')) {
        const dir = getBufferedActionDir(p, 'special', mx, my);
        startedAction = startPlayerSpecial(world, p, dir.mx, dir.my, events);
        if (startedAction) {
          consumeBufferedAction(p, 'special');
        }
      }
      if (!startedAction && hasBufferedAction(p, 'attack')) {
        const dir = getBufferedActionDir(p, 'attack', mx, my);
        startedAction = startPlayerAttack(world, p, dir.mx, dir.my, 'fresh');
        if (startedAction) {
          consumeBufferedAction(p, 'attack');
        }
      }
      if (
        !startedAction &&
        !world.arena.beltPlane &&
        p.grounded &&
        my > 0.65 &&
        p.standingPlatformId
      ) {
        const standingPlat = findPlatform(world, p.standingPlatformId);
        if (standingPlat?.passThrough) {
          p.dropThroughTicks = DROP_THROUGH_TICKS;
          p.grounded = false;
          p.standingPlatformId = null;
          p.y += 4;
          p.vy = Math.max(p.vy, 110);
        }
      }
      if (!startedAction && p.jumpBufferTicks > 0) {
        performPlayerJump(world, p);
      }
    }
  }

  // Regenerate shield when not shielding or dizzy
  if (p.actionState !== 'shield' && p.actionState !== 'dizzy') {
    const shieldRegenMult =
      world.pve && isPveSquadHero(p) ? world.pve.relicBonuses.shieldRegenMult : 1;
    p.shieldHp = Math.min(SHIELD_MAX_HP, p.shieldHp + SHIELD_REGEN_PER_SEC * shieldRegenMult * DT);
  }
}
