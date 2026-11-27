import { clamp } from '@monkeys-law/shared';
import type { MapPickupKind, PackedPlayer } from '@monkeys-law/shared';
import { computeMeleeWeaponHandRig } from './mascotHandRigMelee.js';
import { computeThreePhaseCurve, getLocalAimPitch, lerp } from './mascotTypes.js';
import type { FighterHandRig } from './mascotTypes.js';

export function computeWeaponHandRig(
  p: PackedPlayer,
  r: number,
  weaponKind: MapPickupKind,
  time: number,
): FighterHandRig {
  const usingItem = p.actionState === 'item_use';
  const runBob = p.actionState === 'run' ? Math.sin(time * 22) : 0;
  const idleBob = Math.sin(time * 4.5) * r * 0.05;
  const aimPitch = getLocalAimPitch(p, 0.52);

  if (p.actionState === 'ledge_hang') {
    return {
      back: { x: r * 0.62, y: -r * 0.62, angle: -0.7, scale: 1, style: 'grip' },
      front: { x: r * 0.82, y: -r * 0.56, angle: -0.5, scale: 1, style: 'grip' },
      weaponAnchorX: r * 0.82,
      weaponAnchorY: -r * 0.56,
      weaponAngle: -0.9,
      weaponSwingActive: false,
      weaponSwingFade: 0,
    };
  }
  if (p.actionState === 'hitstun' || p.actionState === 'dizzy') {
    const flail = Math.sin(time * 26) * r * 0.16;
    return {
      back: { x: -r * 0.92, y: -r * 0.42 + flail, angle: -2.4, scale: 1, style: 'open' },
      front: { x: r * 0.88, y: -r * 0.36 - flail, angle: -0.5, scale: 1, style: 'open' },
      weaponAnchorX: r * 0.88,
      weaponAnchorY: -r * 0.36 - flail,
      weaponAngle: -0.6 + flail * 0.04,
      weaponSwingActive: false,
      weaponSwingFade: 0,
    };
  }

  if (weaponKind === 'hammer' || weaponKind === 'greatsword' || weaponKind === 'katana') {
    return computeMeleeWeaponHandRig(p, r, weaponKind, usingItem, runBob, idleBob, time);
  }

  // 3) 2H Horizontal Ranged / Beam: slime_blaster & railgun
  if (weaponKind === 'slime_blaster' || weaponKind === 'railgun') {
    const isRail = weaponKind === 'railgun';
    const recoilT = usingItem ? clamp(1 - p.actionTick / (isRail ? 12 : 8), 0, 1) : 0;
    const recoilKick = recoilT * recoilT * r * (isRail ? 0.56 : 0.34);
    const breathPitch = Math.sin(time * 4.2) * 0.02;
    const muzzleKick = -recoilT * recoilT * (isRail ? 0.055 : 0.035);
    const angle = clamp(breathPitch + muzzleKick, -0.06, 0.06);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    const anchorX = r * 0.54 - recoilKick + runBob * r * 0.05;
    const anchorY = r * 0.04 + idleBob;
    const supportDist = r * (isRail ? 0.62 : 0.46);

    return {
      front: { x: anchorX, y: anchorY, angle, scale: 1, style: 'grip' },
      back: {
        x: anchorX + cosA * supportDist,
        y: anchorY + sinA * supportDist + r * 0.08,
        angle,
        scale: 0.94,
        style: 'grip',
      },
      weaponAnchorX: anchorX,
      weaponAnchorY: anchorY,
      weaponAngle: angle,
      weaponSwingActive: usingItem && recoilT > 0.2,
      weaponSwingFade: recoilT,
    };
  }

  // 4a) 2H Horizontal Frost Lance Staff: frost_staff
  if (weaponKind === 'frost_staff') {
    const curve = usingItem ? computeThreePhaseCurve(p.actionTick, 3, 5, 6) : null;
    let anchorX = r * 0.66 + runBob * r * 0.06;
    const anchorY = r * 0.08 + idleBob;
    let angle = clamp(Math.sin(time * 4.2) * 0.03, -0.06, 0.06);
    let punchScale = 1;

    if (curve) {
      if (curve.phase === 'startup') {
        anchorX = lerp(r * 0.66, r * 0.38, curve.windup);
        angle = lerp(0, -0.05, curve.windup);
      } else if (curve.phase === 'active') {
        anchorX = lerp(r * 0.38, r * 1.0, clamp(curve.strike, 0, 1.08));
        angle = clamp(lerp(-0.05, 0.04, curve.strike), -0.06, 0.06);
        punchScale = 1.14;
      } else {
        anchorX = lerp(r * 0.66, r * 0.94, curve.strike);
        angle = clamp(lerp(0, 0.03, curve.strike), -0.06, 0.06);
      }
    }

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    return {
      front: { x: anchorX, y: anchorY, angle, scale: punchScale, style: 'grip' },
      back: {
        x: anchorX - cosA * r * 0.26,
        y: anchorY - sinA * r * 0.26 + r * 0.14,
        angle,
        scale: 0.94,
        style: 'grip',
      },
      weaponAnchorX: anchorX,
      weaponAnchorY: anchorY,
      weaponAngle: angle,
      weaponSwingActive: curve !== null && curve.activeAlpha > 0.02,
      weaponSwingFade: curve ? curve.activeAlpha : 0,
    };
  }

  // 4b) 2H Sky-Calling Elemental Staff: lightning_rod
  if (weaponKind === 'lightning_rod') {
    const curve = usingItem ? computeThreePhaseCurve(p.actionTick, 3, 5, 6) : null;
    const basePitch = getLocalAimPitch(p, 0.4);
    let anchorX = r * 0.66 + runBob * r * 0.06;
    let anchorY = r * 0.08 + idleBob;
    let angle = -0.35 + basePitch * 0.5 + Math.sin(time * 4.2) * 0.06;
    let punchScale = 1;

    if (curve) {
      if (curve.phase === 'startup') {
        anchorX = lerp(r * 0.66, r * 0.35, curve.windup);
        anchorY = lerp(r * 0.08, -r * 0.25, curve.windup);
        angle = lerp(-0.35, -0.92, curve.windup);
      } else if (curve.phase === 'active') {
        anchorX = lerp(r * 0.35, r * 1.05, clamp(curve.strike, 0, 1.1));
        anchorY = lerp(-r * 0.25, -r * 0.08 + basePitch * r * 0.4, clamp(curve.strike, 0, 1.1));
        angle = lerp(-0.92, 0.22 + basePitch * 0.7, curve.strike);
        punchScale = 1.14;
      } else {
        anchorX = lerp(r * 0.66, r * 1.0, curve.strike);
        anchorY = lerp(r * 0.08, -r * 0.08, curve.strike);
        angle = lerp(-0.35, 0.2 + basePitch * 0.6, curve.strike);
      }
    }

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    return {
      front: { x: anchorX, y: anchorY, angle, scale: punchScale, style: 'grip' },
      back: {
        x: anchorX - cosA * r * 0.26,
        y: anchorY - sinA * r * 0.26 + r * 0.14,
        angle,
        scale: 0.94,
        style: 'grip',
      },
      weaponAnchorX: anchorX,
      weaponAnchorY: anchorY,
      weaponAngle: angle,
      weaponSwingActive: curve !== null && curve.activeAlpha > 0.02,
      weaponSwingFade: curve ? curve.activeAlpha : 0,
    };
  }

  // 5) 1H Overhand Throwables / Explosives / Traps: bomb, boomerang, spring_mine
  if (weaponKind === 'bomb' || weaponKind === 'boomerang' || weaponKind === 'spring_mine') {
    const curve = usingItem ? computeThreePhaseCurve(p.actionTick, 2, 4, 5) : null;
    let frontX = r * 0.78 + runBob * r * 0.1;
    let frontY = -r * 0.04 + idleBob;
    let backX = -r * 0.56 - runBob * r * 0.14;
    let backY = r * 0.16;
    let angle = -0.25 + aimPitch * 0.45;
    let punchScale = 1;

    if (curve) {
      if (curve.phase === 'startup') {
        frontX = lerp(r * 0.72, -r * 0.48, curve.windup);
        frontY = lerp(-r * 0.04, -r * 0.74, curve.windup);
        angle = lerp(-0.25, -1.6, curve.windup);
        backX = lerp(-r * 0.5, r * 0.58, curve.windup);
        backY = -r * 0.08;
      } else if (curve.phase === 'active') {
        frontX = lerp(-r * 0.48, r * 1.18, clamp(curve.strike, 0, 1.12));
        frontY = lerp(-r * 0.74, -r * 0.1 + aimPitch * r * 0.5, clamp(curve.strike, 0, 1.12));
        angle = lerp(-1.6, 0.55 + aimPitch, curve.strike);
        backX = -r * 0.72;
        backY = r * 0.2;
        punchScale = 1.15;
      } else {
        frontX = lerp(r * 0.78, r * 1.12, curve.strike);
        frontY = lerp(-r * 0.04, -r * 0.06, curve.strike);
        angle = lerp(-0.25, 0.5, curve.strike);
      }
    }

    return {
      front: { x: frontX, y: frontY, angle, scale: punchScale, style: 'grip' },
      back: { x: backX, y: backY, angle: 0.2, scale: 0.94, style: 'open' },
      weaponAnchorX: frontX,
      weaponAnchorY: frontY,
      weaponAngle: angle,
      weaponSwingActive: curve !== null && curve.activeAlpha > 0.02,
      weaponSwingFade: curve ? curve.activeAlpha : 0,
    };
  }

  // 6) Consumables held up proudly: peach_heal, star_orb, ult_core
  const raiseLift = usingItem ? -r * 0.42 : -r * 0.22;
  const frontX = r * 0.68 + runBob * r * 0.08;
  const frontY = raiseLift + idleBob;
  return {
    front: { x: frontX, y: frontY, angle: -0.4, scale: usingItem ? 1.12 : 1, style: 'grip' },
    back: {
      x: -r * 0.56 - runBob * r * 0.12,
      y: r * 0.18 - idleBob,
      angle: 0.3,
      scale: 0.94,
      style: 'open',
    },
    weaponAnchorX: frontX,
    weaponAnchorY: frontY - r * 0.14,
    weaponAngle: Math.sin(time * 5) * 0.1,
    weaponSwingActive: false,
    weaponSwingFade: 0,
  };
}
