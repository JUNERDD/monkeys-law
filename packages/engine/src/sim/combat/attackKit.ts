import {
  ATTACK_KIT,
  JAB_COMBO_WINDOW_TICKS,
  SMASH_CHARGE_COMMIT_TICKS,
  clamp,
  getWeaponDef,
} from '@monkeys-law/shared';
import type { PlayerState, WorldState } from '../world.js';
import { emitCharacterVocalSfx } from './characterAudio.js';
import { specTotalTicks, type HitCancelTarget } from './combatTypes.js';
import { triggerHeldItem } from './weapons.js';

export function getActionStartupTicks(player: PlayerState): number {
  switch (player.actionState) {
    case 'jab_1':
      return ATTACK_KIT.jab1.startupTicks;
    case 'jab_2':
      return ATTACK_KIT.jab2.startupTicks;
    case 'jab_3':
      return ATTACK_KIT.jab3.startupTicks;
    case 'forward_tilt':
      return ATTACK_KIT.forwardTilt.startupTicks;
    case 'up_tilt':
      return ATTACK_KIT.upTilt.startupTicks;
    case 'neutral_air':
      return ATTACK_KIT.neutralAir.startupTicks;
    case 'forward_air':
      return ATTACK_KIT.forwardAir.startupTicks;
    case 'up_air':
      return ATTACK_KIT.upAir.startupTicks;
    case 'down_air':
      return ATTACK_KIT.downAir.startupTicks;
    case 'side_smash':
      return ATTACK_KIT.sideSmash.startupTicks;
    case 'up_smash':
      return ATTACK_KIT.upSmash.startupTicks;
    case 'item_use': {
      if (player.activeWeaponKind === 'katana') {
        return getWeaponDef('katana').meleeSpec?.startupTicks ?? 2;
      }
      return 999;
    }
    default:
      return 999;
  }
}

/**
 * Checks the canonical Hit-Cancel Graph (Section 1.4). Strictly requires `player.canHitCancel === true`
 * and `player.actionTick >= startupTicks` — ZERO whiff cancels!
 */
export function canHitCancelTo(player: PlayerState, target: HitCancelTarget): boolean {
  if (!player.canHitCancel || player.actionTick < getActionStartupTicks(player)) {
    return false;
  }

  switch (player.actionState) {
    case 'jab_1':
      return (
        target === 'jab_2' ||
        target === 'forward_tilt' ||
        target === 'up_tilt' ||
        target === 'special' ||
        target === 'down_special' ||
        target === 'ultimate' ||
        target === 'jump'
      );
    case 'jab_2':
      return (
        target === 'jab_3' ||
        target === 'forward_tilt' ||
        target === 'up_tilt' ||
        target === 'special' ||
        target === 'down_special' ||
        target === 'ultimate' ||
        target === 'jump'
      );
    case 'forward_tilt':
      return (
        target === 'up_tilt' ||
        target === 'special' ||
        target === 'down_special' ||
        target === 'ultimate' ||
        target === 'jump'
      );
    case 'up_tilt':
      return (
        target === 'jump' ||
        target === 'up_special' ||
        target === 'special' ||
        target === 'ultimate'
      );
    case 'neutral_air':
      return (
        target === 'forward_air' ||
        target === 'up_air' ||
        target === 'down_air' ||
        target === 'special' ||
        target === 'down_special' ||
        target === 'ultimate'
      );
    case 'forward_air':
    case 'up_air':
      return (
        target === 'special' ||
        target === 'up_special' ||
        target === 'down_special' ||
        target === 'ultimate'
      );
    case 'jab_3':
    case 'side_smash':
    case 'up_smash':
    case 'down_air':
      return target === 'ultimate';
    case 'item_use':
      if (player.activeWeaponKind === 'katana') {
        return (
          target === 'katana_slash' ||
          target === 'jump' ||
          target === 'special' ||
          target === 'ultimate'
        );
      }
      return false;
    default:
      return false;
  }
}

export type StartAttackMode = 'fresh' | 'hit_cancel' | 'jab_chain';

function beginTiltAttack(world: WorldState, player: PlayerState, dir: 'up' | 'forward'): true {
  if (dir === 'up') {
    player.actionState = 'up_tilt';
    player.actionDurationTicks = specTotalTicks(ATTACK_KIT.upTilt);
    player.attackDir = 'up';
    world.events.push({ k: 'sfx', id: 'whoosh', x: player.x, y: player.y, pitch: 1.25 });
  } else {
    player.actionState = 'forward_tilt';
    player.actionDurationTicks = specTotalTicks(ATTACK_KIT.forwardTilt);
    player.attackDir = 'forward';
    world.events.push({ k: 'sfx', id: 'whoosh', x: player.x, y: player.y, pitch: 1.1 });
  }
  return true;
}

function beginSmashCharge(player: PlayerState, dir: 'up' | 'forward'): true {
  player.actionState = 'smash_charge';
  player.chargeDir = dir;
  player.attackDir = dir;
  player.chargeTicks = 0;
  player.chargeRatio = 0;
  player.actionDurationTicks = 0;
  return true;
}

export function startPlayerAttack(
  world: WorldState,
  player: PlayerState,
  mx: number,
  my: number,
  mode: StartAttackMode = 'fresh',
): boolean {
  // Held item intercepts fresh/jab_chain attack button (or katana hit-cancel)
  if (
    player.heldItem &&
    player.heldItemUses > 0 &&
    (mode !== 'hit_cancel' || player.heldItem === 'katana')
  ) {
    return triggerHeldItem(world, player, mx, my);
  }

  if (Math.abs(mx) > 0.2) {
    player.facing = mx > 0 ? 1 : -1;
  }

  player.attackHitTargets.clear();
  player.actionTick = 0;
  player.pendingSmashChargeRatio = 0;
  player.canHitCancel = false;
  player.activeWeaponKind = null;
  player.activeWeaponSketchId = null;
  player.activeWeaponSketchMeleeSpec = null;

  if (!player.grounded) {
    // Airborne attacks: Down-Air, Up-Air, Forward-Air, Neutral-Air
    if (my > 0.45) {
      player.actionState = 'down_air';
      player.actionDurationTicks = specTotalTicks(ATTACK_KIT.downAir);
      player.attackDir = 'down';
      world.events.push({ k: 'sfx', id: 'whoosh', x: player.x, y: player.y, pitch: 0.85 });
      return true;
    }
    if (my < -0.45) {
      player.actionState = 'up_air';
      player.actionDurationTicks = specTotalTicks(ATTACK_KIT.upAir);
      player.attackDir = 'up';
      world.events.push({ k: 'sfx', id: 'whoosh', x: player.x, y: player.y, pitch: 1.2 });
      return true;
    }
    if (Math.abs(mx) > 0.35) {
      player.actionState = 'forward_air';
      player.actionDurationTicks = specTotalTicks(ATTACK_KIT.forwardAir);
      player.attackDir = 'forward';
      world.events.push({ k: 'sfx', id: 'whoosh', x: player.x, y: player.y, pitch: 1.05 });
      return true;
    }
    player.actionState = 'neutral_air';
    player.actionDurationTicks = specTotalTicks(ATTACK_KIT.neutralAir);
    player.attackDir = 'neutral';
    world.events.push({ k: 'sfx', id: 'whoosh', x: player.x, y: player.y, pitch: 1.15 });
    return true;
  }

  // Grounded Hit-Cancel Priority (instant tilts & jab links out of jab_1/jab_2/forward_tilt)
  if (mode === 'hit_cancel') {
    if (
      (player.actionState === 'forward_tilt' || !world.arena.beltPlane) &&
      (my < -0.45 || my > 0.45)
    ) {
      return beginTiltAttack(world, player, 'up');
    }
    if (Math.abs(mx) > 0.35) {
      return beginTiltAttack(world, player, 'forward');
    }
  } else if (mode === 'fresh') {
    const isBeltPlane = world.arena.beltPlane !== undefined;
    if (player.mountKind !== undefined) {
      // Mounted attacks surge forward into an armored ram lunge!
      player.vx = clamp(player.vx + player.facing * 260, -640, 640);
    }
    // Fresh Grounded Press: on 2.5D belt-scroll stages `my` walks along `z`, so preserve L-L-L combos
    // while moving in `z` or chaining jabs; on Smash arena stages use full directional tilt/smash.
    if (!isBeltPlane) {
      if (my > 0.45) {
        return beginTiltAttack(world, player, 'up');
      }
      if (my < -0.45) {
        return player.input.attack
          ? beginSmashCharge(player, 'up')
          : beginTiltAttack(world, player, 'up');
      }
    }
    if (Math.abs(mx) > 0.35 && (!isBeltPlane || player.jabComboTimerTicks <= 0)) {
      return player.input.attack
        ? beginSmashCharge(player, 'forward')
        : beginTiltAttack(world, player, 'forward');
    }
  }

  // Grounded Neutral 3-hit Jab combo (jab_1 -> jab_2 -> jab_3)
  let nextStep = 1;
  if (player.jabComboTimerTicks > 0) {
    if (player.jabStep === 1) {
      nextStep = 2;
    } else if (player.jabStep === 2) {
      nextStep = 3;
    } else {
      nextStep = 1;
    }
  }
  player.jabStep = nextStep;
  player.jabComboTimerTicks = JAB_COMBO_WINDOW_TICKS;
  player.attackDir = 'neutral';

  if (nextStep === 1) {
    player.actionState = 'jab_1';
    player.actionDurationTicks = specTotalTicks(ATTACK_KIT.jab1);
  } else if (nextStep === 2) {
    player.actionState = 'jab_2';
    player.actionDurationTicks = specTotalTicks(ATTACK_KIT.jab2);
  } else {
    player.actionState = 'jab_3';
    player.actionDurationTicks = specTotalTicks(ATTACK_KIT.jab3);
    player.jabComboTimerTicks = 0;
  }
  world.events.push({
    k: 'sfx',
    id: 'whoosh',
    x: player.x,
    y: player.y,
    pitch: 1.15 + nextStep * 0.08,
  });
  return true;
}

export function releaseChargedSmash(world: WorldState, player: PlayerState): void {
  const quickTapTilt =
    !player.input.attack && player.grounded && player.chargeTicks <= SMASH_CHARGE_COMMIT_TICKS;
  const ratio = quickTapTilt ? 0 : clamp(player.chargeRatio, 0, 1);
  player.pendingSmashChargeRatio = ratio;
  player.chargeTicks = 0;
  player.chargeRatio = 0;
  player.actionTick = 0;
  player.attackHitTargets.clear();

  if (quickTapTilt) {
    beginTiltAttack(world, player, player.chargeDir);
    return;
  }

  if (player.chargeDir === 'up') {
    player.actionState = 'up_smash';
    player.actionDurationTicks = specTotalTicks(ATTACK_KIT.upSmash);
    player.attackDir = 'up';
  } else {
    player.actionState = 'side_smash';
    player.actionDurationTicks = specTotalTicks(ATTACK_KIT.sideSmash);
    player.attackDir = 'forward';
  }

  world.events.push(
    { k: 'sfx', id: 'whoosh', x: player.x, y: player.y, pitch: 0.8 + ratio * 0.25 },
    ...(ratio >= 0.65
      ? [
          {
            k: 'fx' as const,
            preset: 'sparks' as const,
            x: player.x,
            y: player.y,
            color: '#FACC15',
            count: 3,
          },
        ]
      : []),
  );
  emitCharacterVocalSfx(world, player, 'char_effort', { pitchScale: 0.98 + ratio * 0.06 });
}
