import {
  canHitCancelTo,
  startPlayerAttack,
  startPlayerDownSpecial,
  startPlayerSpecial,
  startPlayerUltimate,
  type HitCancelTarget,
  type TickPhysicsEvents,
} from '../combat.js';
import type { PlayerState, WorldState } from '../world.js';
import { consumeBufferedAction, getBufferedActionDir, hasBufferedAction } from './inputBuffer.js';

export function tryHitCancel(
  world: WorldState,
  p: PlayerState,
  mx: number,
  my: number,
  events: TickPhysicsEvents,
  performJump: (world: WorldState, p: PlayerState) => boolean,
): boolean {
  if (!p.canHitCancel) {
    return false;
  }

  // 1. Super Cancel -> Ultimate
  if (hasBufferedAction(p, 'ultimate') && canHitCancelTo(p, 'ultimate')) {
    const dir = getBufferedActionDir(p, 'ultimate', mx, my);
    if (startPlayerUltimate(world, p, dir.mx, events)) {
      consumeBufferedAction(p, 'ultimate');
      return true;
    }
  }

  // 2. Down-Special Cancel (dedicated button or Down+Special)
  const isBeltPlane = world.arena.beltPlane !== undefined;
  const downDir = getBufferedActionDir(p, 'downSkill', mx, my);
  const specDir = getBufferedActionDir(p, 'special', mx, my);
  const wantsDownSkill = hasBufferedAction(p, 'downSkill');
  const wantsDownViaSpecial = !isBeltPlane && hasBufferedAction(p, 'special') && specDir.my > 0.45;
  if ((wantsDownSkill || wantsDownViaSpecial) && canHitCancelTo(p, 'down_special')) {
    const effMx = wantsDownSkill ? downDir.mx : specDir.mx;
    if (startPlayerDownSpecial(world, p, effMx, events)) {
      consumeBufferedAction(p, wantsDownSkill ? 'downSkill' : 'special');
      return true;
    }
  }

  // 3. Up-Special Cancel
  if (
    !isBeltPlane &&
    hasBufferedAction(p, 'special') &&
    specDir.my < -0.45 &&
    canHitCancelTo(p, 'up_special')
  ) {
    if (startPlayerSpecial(world, p, specDir.mx, specDir.my, events)) {
      consumeBufferedAction(p, 'special');
      return true;
    }
  }

  // 4. Neutral/Side Special Cancel
  if (
    hasBufferedAction(p, 'special') &&
    (isBeltPlane || (specDir.my >= -0.45 && specDir.my <= 0.45)) &&
    canHitCancelTo(p, 'special')
  ) {
    if (startPlayerSpecial(world, p, specDir.mx, specDir.my, events)) {
      consumeBufferedAction(p, 'special');
      return true;
    }
  }

  // 5. Attack Cancel (Katana chain, Tilts, Jab links, Aerial links)
  if (hasBufferedAction(p, 'attack')) {
    const atkDir = getBufferedActionDir(p, 'attack', mx, my);
    if (
      p.actionState === 'item_use' &&
      p.activeWeaponKind === 'katana' &&
      p.heldItem === 'katana' &&
      p.heldItemUses > 0 &&
      canHitCancelTo(p, 'katana_slash')
    ) {
      if (startPlayerAttack(world, p, atkDir.mx, atkDir.my, 'hit_cancel')) {
        consumeBufferedAction(p, 'attack');
        return true;
      }
    }

    if (!p.grounded) {
      const airTarget: HitCancelTarget =
        atkDir.my > 0.45 ? 'down_air' : atkDir.my < -0.45 ? 'up_air' : 'forward_air';
      if (canHitCancelTo(p, airTarget)) {
        const effMx =
          airTarget === 'forward_air' && Math.abs(atkDir.mx) <= 0.35 ? p.facing : atkDir.mx;
        if (startPlayerAttack(world, p, effMx, atkDir.my, 'hit_cancel')) {
          consumeBufferedAction(p, 'attack');
          return true;
        }
      }
    } else {
      let groundTarget: HitCancelTarget;
      let effMy = atkDir.my;
      if (p.actionState === 'forward_tilt') {
        groundTarget = 'up_tilt';
        if (effMy >= -0.45 && effMy <= 0.45) {
          effMy = -1;
        }
      } else if (!isBeltPlane && (atkDir.my < -0.45 || atkDir.my > 0.45)) {
        groundTarget = 'up_tilt';
      } else if (Math.abs(atkDir.mx) > 0.35) {
        groundTarget = 'forward_tilt';
      } else {
        groundTarget = p.actionState === 'jab_1' ? 'jab_2' : 'jab_3';
      }

      if (canHitCancelTo(p, groundTarget)) {
        if (startPlayerAttack(world, p, atkDir.mx, effMy, 'hit_cancel')) {
          consumeBufferedAction(p, 'attack');
          return true;
        }
      }
    }
  }

  // 6. Jump Cancel (e.g., up_tilt -> jump -> aerial BnB!)
  if (p.jumpBufferTicks > 0 && canHitCancelTo(p, 'jump')) {
    if (performJump(world, p)) {
      return true;
    }
  }

  return false;
}
