import type { MapPickupKind, PackedPlayer } from '@monkeys-law/shared';
import { computeUnarmedAttackHands } from './mascotHandRigAttacks.js';
import { computeWeaponHandRig } from './mascotHandRigWeapons.js';
import { isAttackAction } from './mascotTypes.js';
import type { FighterHandRig, HandPose } from './mascotTypes.js';

export function computeHandRig(
  p: PackedPlayer,
  r: number,
  visibleWeapon: MapPickupKind | null,
  time: number,
  equipped = false,
): FighterHandRig {
  if (p.lifecycle === 'FALLING') {
    const flail = Math.sin(time * 24) * r * 0.2;
    return {
      back: { x: -r * 0.96, y: -r * 0.46 + flail, angle: -2.4, scale: 1, style: 'open' },
      front: { x: r * 0.96, y: -r * 0.46 - flail, angle: -0.6, scale: 1, style: 'open' },
      weaponAnchorX: r * 0.96,
      weaponAnchorY: -r * 0.46,
      weaponAngle: -0.6,
      weaponSwingActive: false,
      weaponSwingFade: 0,
    };
  }

  if (visibleWeapon !== null) {
    return computeWeaponHandRig(p, r, visibleWeapon, time);
  }

  const state = p.actionState;
  const idleBob = Math.sin(time * 4.5) * r * 0.06;
  const runCycle = Math.sin(time * 22);

  let back: HandPose = {
    x: -r * 0.62,
    y: r * 0.16 - idleBob,
    angle: 0.35,
    scale: 0.94,
    style: 'fist',
  };
  let front: HandPose = {
    x: r * 0.82,
    y: r * 0.28 + idleBob,
    angle: -0.25,
    scale: 1,
    style: 'fist',
  };

  if (p.dashing || state === 'air_dodge') {
    back = { x: -r * 0.95, y: -r * 0.06, angle: 2.9, scale: 0.94, style: 'open' };
    front = { x: -r * 0.72, y: r * 0.2, angle: 2.8, scale: 0.98, style: 'open' };
  } else if (state === 'run') {
    front = {
      x: r * 0.56 - runCycle * r * 0.38,
      y: r * 0.24 - Math.abs(runCycle) * r * 0.12,
      angle: -0.35 - runCycle * 0.55,
      scale: 1,
      style: 'fist',
    };
    back = {
      x: -r * 0.46 + runCycle * r * 0.38,
      y: r * 0.16 - Math.abs(runCycle) * r * 0.1,
      angle: 0.35 + runCycle * 0.55,
      scale: 0.94,
      style: 'fist',
    };
  } else if (state === 'jump' || state === 'fall') {
    const falling = state === 'fall' || p.vy > 80;
    front = {
      x: r * 0.76,
      y: falling ? -r * 0.42 : -r * 0.24,
      angle: falling ? -0.9 : -0.55,
      scale: 1,
      style: 'open',
    };
    back = {
      x: -r * 0.76,
      y: falling ? -r * 0.36 : -r * 0.12,
      angle: falling ? -2.2 : -2.5,
      scale: 0.94,
      style: 'open',
    };
  } else if (state === 'ledge_hang') {
    front = { x: r * 0.82, y: -r * 0.56, angle: -0.55, scale: 1, style: 'grip' };
    back = { x: r * 0.62, y: -r * 0.64, angle: -0.75, scale: 0.94, style: 'grip' };
  } else if (state === 'smash_charge') {
    const tremor = Math.sin(time * 58) * (1.2 + p.chargeRatio * 2.4);
    const pull = r * (0.25 + p.chargeRatio * 0.35);
    front = {
      x: -r * 0.2 - pull + tremor,
      y: r * 0.08 - tremor * 0.5,
      angle: -0.9,
      scale: 1.06 + p.chargeRatio * 0.12,
      style: 'fist',
    };
    back = {
      x: -r * 0.52 - pull * 0.8 - tremor,
      y: -r * 0.18 + tremor * 0.5,
      angle: -1.2,
      scale: 1,
      style: 'fist',
    };
  } else if (state === 'shield') {
    front = { x: r * 0.64, y: -r * 0.14, angle: -1.1, scale: 1.04, style: 'fist' };
    back = { x: r * 0.46, y: -r * 0.26, angle: -1.35, scale: 0.96, style: 'fist' };
  } else if (state === 'parry') {
    front = { x: r * 1.12, y: -r * 0.48, angle: -0.45, scale: 1.16, style: 'open' };
    back = { x: -r * 1.0, y: -r * 0.42, angle: -2.6, scale: 1.08, style: 'open' };
  } else if (state === 'hitstun' || state === 'dizzy') {
    const flail = Math.sin(time * 26) * r * 0.18;
    front = { x: r * 0.92, y: -r * 0.38 + flail, angle: -0.6, scale: 1, style: 'open' };
    back = { x: -r * 0.92, y: -r * 0.38 - flail, angle: -2.5, scale: 0.94, style: 'open' };
  } else if (
    isAttackAction(state) ||
    state === 'special' ||
    state === 'up_special' ||
    state === 'down_special' ||
    state === 'ultimate'
  ) {
    const attackHands = computeUnarmedAttackHands(p, r, front, back);
    front = attackHands.front;
    back = attackHands.back;
  }

  if (
    front.style === 'fist' &&
    (equipped || p.fighterId === 'bramble' || p.fighterId === 'zestlock')
  ) {
    front.style = 'grip';
  }
  return {
    back,
    front,
    weaponAnchorX: front.x,
    weaponAnchorY: front.y,
    weaponAngle: front.angle,
    weaponSwingActive: false,
    weaponSwingFade: 0,
  };
}
