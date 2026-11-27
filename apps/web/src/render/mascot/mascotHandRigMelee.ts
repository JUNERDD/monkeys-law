import { clamp, getWeaponDef } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { computeThreePhaseCurve, lerp } from './mascotTypes.js';
import type { FighterHandRig } from './mascotTypes.js';

/**
 * 3-phase keyframed hand rigs for heavy 2H melee (`hammer`, `greatsword`) and draw-slash (`katana`).
 */
export function computeMeleeWeaponHandRig(
  p: PackedPlayer,
  r: number,
  weaponKind: 'hammer' | 'greatsword' | 'katana',
  usingItem: boolean,
  runBob: number,
  idleBob: number,
  time: number,
): FighterHandRig {
  if (weaponKind === 'hammer' || weaponKind === 'greatsword') {
    const spec = getWeaponDef(weaponKind).meleeSpec;
    const curve = usingItem
      ? computeThreePhaseCurve(
          p.actionTick,
          spec?.startupTicks ?? 4,
          spec?.activeTicks ?? 7,
          spec?.endlagTicks ?? 7,
        )
      : null;

    let anchorX = r * 0.62 + runBob * r * 0.08;
    let anchorY = r * 0.12 + idleBob - Math.abs(runBob) * r * 0.06;
    let angle = -0.82 + Math.sin(time * 4) * 0.07 + runBob * 0.12;
    let punchScale = 1;

    if (curve) {
      if (curve.phase === 'startup') {
        anchorX = lerp(r * 0.52, -r * 0.28, curve.windup);
        anchorY = lerp(r * 0.04, -r * 0.72, curve.windup);
        angle = lerp(-0.9, -2.05, curve.windup);
      } else if (curve.phase === 'active') {
        anchorX = lerp(-r * 0.28, r * 1.02, clamp(curve.strike, 0, 1.12));
        anchorY = lerp(-r * 0.72, r * 0.36, clamp(curve.strike, 0, 1.12));
        angle = lerp(-2.05, 0.88, curve.strike);
        punchScale = 1.16;
      } else {
        anchorX = lerp(r * 0.62, r * 0.98, curve.strike);
        anchorY = lerp(r * 0.12, r * 0.36, curve.strike);
        angle = lerp(-0.82, 0.82, curve.strike);
      }
    }

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const pommelGap = r * 0.28;
    return {
      front: { x: anchorX, y: anchorY, angle, scale: punchScale, style: 'grip' },
      back: {
        x: anchorX - cosA * pommelGap,
        y: anchorY - sinA * pommelGap,
        angle,
        scale: punchScale * 0.94,
        style: 'grip',
      },
      weaponAnchorX: anchorX,
      weaponAnchorY: anchorY,
      weaponAngle: angle,
      weaponSwingActive: curve !== null && curve.activeAlpha > 0.02,
      weaponSwingFade: curve ? curve.activeAlpha : 0,
    };
  }

  const spec = getWeaponDef('katana').meleeSpec;
  const curve = usingItem
    ? computeThreePhaseCurve(
        p.actionTick,
        spec?.startupTicks ?? 2,
        spec?.activeTicks ?? 5,
        spec?.endlagTicks ?? 4,
      )
    : null;

  let frontX = r * 0.72 + runBob * r * 0.1;
  let frontY = r * 0.14 + idleBob;
  let backX = -r * 0.45 - runBob * r * 0.15;
  let backY = r * 0.18 - idleBob;
  let angle = -0.52 + Math.sin(time * 5) * 0.06;
  let punchScale = 1;

  if (curve) {
    if (curve.phase === 'startup') {
      frontX = lerp(r * 0.65, -r * 0.18, curve.windup);
      frontY = lerp(r * 0.14, r * 0.36, curve.windup);
      angle = lerp(-0.52, -1.65, curve.windup);
      backX = lerp(-r * 0.45, -r * 0.76, curve.windup);
      backY = r * 0.12;
    } else if (curve.phase === 'active') {
      frontX = lerp(-r * 0.18, r * 1.14, clamp(curve.strike, 0, 1.14));
      frontY = lerp(r * 0.36, -r * 0.12, clamp(curve.strike, 0, 1.14));
      angle = lerp(-1.65, 0.72, curve.strike);
      backX = -r * 0.85;
      backY = -r * 0.1;
      punchScale = 1.16;
    } else {
      frontX = lerp(r * 0.72, r * 1.08, curve.strike);
      frontY = lerp(r * 0.14, -r * 0.08, curve.strike);
      angle = lerp(-0.52, 0.65, curve.strike);
      backX = lerp(-r * 0.45, -r * 0.82, curve.strike);
    }
  }

  return {
    front: { x: frontX, y: frontY, angle, scale: punchScale, style: 'grip' },
    back: { x: backX, y: backY, angle: -2.4, scale: 0.94, style: 'open' },
    weaponAnchorX: frontX,
    weaponAnchorY: frontY,
    weaponAngle: angle,
    weaponSwingActive: curve !== null && curve.activeAlpha > 0.02,
    weaponSwingFade: curve ? curve.activeAlpha : 0,
  };
}
