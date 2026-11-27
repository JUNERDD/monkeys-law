import { clamp, getWeaponDef } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { computeThreePhaseCurve, lerp } from './mascotTypes.js';
import type { FighterHandRig, HandPose } from './mascotTypes.js';

const SCRATCH_BACK_HAND: HandPose = { x: 0, y: 0, angle: 0, scale: 1, style: 'open' };
const SCRATCH_FRONT_HAND: HandPose = { x: 0, y: 0, angle: 0, scale: 1, style: 'grip' };
const SCRATCH_WEAPON_RIG: FighterHandRig = {
  back: SCRATCH_BACK_HAND,
  front: SCRATCH_FRONT_HAND,
  weaponAnchorX: 0,
  weaponAnchorY: 0,
  weaponAngle: 0,
  weaponSwingActive: false,
  weaponSwingFade: 0,
};

/**
 * Populates and returns a reusable scratch `FighterHandRig` (zero per-frame object allocations).
 * Callers consume the returned rig immediately within the same fighter render pass.
 */
export function fillScratchWeaponHandRig(
  backX: number,
  backY: number,
  backAngle: number,
  backScale: number,
  backStyle: HandPose['style'],
  frontX: number,
  frontY: number,
  frontAngle: number,
  frontScale: number,
  frontStyle: HandPose['style'],
  weaponAnchorX: number,
  weaponAnchorY: number,
  weaponAngle: number,
  weaponSwingActive: boolean,
  weaponSwingFade: number,
): FighterHandRig {
  SCRATCH_BACK_HAND.x = backX;
  SCRATCH_BACK_HAND.y = backY;
  SCRATCH_BACK_HAND.angle = backAngle;
  SCRATCH_BACK_HAND.scale = backScale;
  SCRATCH_BACK_HAND.style = backStyle;

  SCRATCH_FRONT_HAND.x = frontX;
  SCRATCH_FRONT_HAND.y = frontY;
  SCRATCH_FRONT_HAND.angle = frontAngle;
  SCRATCH_FRONT_HAND.scale = frontScale;
  SCRATCH_FRONT_HAND.style = frontStyle;

  SCRATCH_WEAPON_RIG.weaponAnchorX = weaponAnchorX;
  SCRATCH_WEAPON_RIG.weaponAnchorY = weaponAnchorY;
  SCRATCH_WEAPON_RIG.weaponAngle = weaponAngle;
  SCRATCH_WEAPON_RIG.weaponSwingActive = weaponSwingActive;
  SCRATCH_WEAPON_RIG.weaponSwingFade = weaponSwingFade;
  return SCRATCH_WEAPON_RIG;
}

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
    return fillScratchWeaponHandRig(
      anchorX - cosA * pommelGap,
      anchorY - sinA * pommelGap,
      angle,
      punchScale * 0.94,
      'grip',
      anchorX,
      anchorY,
      angle,
      punchScale,
      'grip',
      anchorX,
      anchorY,
      angle,
      curve !== null && curve.activeAlpha > 0.02,
      curve ? curve.activeAlpha : 0,
    );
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

  return fillScratchWeaponHandRig(
    backX,
    backY,
    -2.4,
    0.94,
    'open',
    frontX,
    frontY,
    angle,
    punchScale,
    'grip',
    frontX,
    frontY,
    angle,
    curve !== null && curve.activeAlpha > 0.02,
    curve ? curve.activeAlpha : 0,
  );
}
