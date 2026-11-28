import { ATTACK_KIT, clamp } from '@monkeys-law/shared';
import type { FighterId, PackedPlayer } from '@monkeys-law/shared';

export interface MascotSpringState {
  scaleX: number;
  scaleY: number;
  velX: number;
  velY: number;
  prevLifecycle: PackedPlayer['lifecycle'];
  prevGrounded: boolean;
  prevAction: PackedPlayer['actionState'];
  prevActionTick: number;
  prevDamagePct: number;
  prevHp: number | undefined;
  prevHitstunTicks: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  hitFlashMs: number;
  hitJitterMs: number;
  hitJitterAmp: number;
  hitFreezeMs: number;
  freezeOffsetX: number;
  freezeOffsetY: number;
  recoilX: number;
  recoilY: number;
  impactAngle: number;
  impactSquashMs: number;
  contactMs: number;
  contactStrength: number;
  contactX: number;
  contactY: number;
  contactDirectional: boolean;
}

export const DEFAULT_SPRING_STATE: MascotSpringState = {
  scaleX: 1,
  scaleY: 1,
  velX: 0,
  velY: 0,
  prevLifecycle: 'ALIVE',
  prevGrounded: true,
  prevAction: 'idle',
  prevActionTick: 0,
  prevDamagePct: 0,
  prevHp: undefined,
  prevHitstunTicks: 0,
  prevX: 0,
  prevY: 0,
  prevZ: 0,
  hitFlashMs: 0,
  hitJitterMs: 0,
  hitJitterAmp: 0,
  hitFreezeMs: 0,
  freezeOffsetX: 0,
  freezeOffsetY: 0,
  recoilX: 0,
  recoilY: 0,
  impactAngle: 0,
  impactSquashMs: 0,
  contactMs: 0,
  contactStrength: 0,
  contactX: 0,
  contactY: 0,
  contactDirectional: false,
};

export interface HandPalette {
  readonly glove: string;
  readonly cuff: string;
  readonly stub: string;
}

export const FIGHTER_HAND_PALETTES: Readonly<Record<FighterId, HandPalette>> = {
  bramble: { glove: '#B77E51', cuff: '#587849', stub: '#B54345' },
  voltbean: { glove: '#BB8C4F', cuff: '#386682', stub: '#176184' },
  aubergoliath: { glove: '#9E819A', cuff: '#B38A47', stub: '#733B87' },
  peachy: { glove: '#CC9783', cuff: '#B95C6D', stub: '#DD783D' },
  zestlock: { glove: '#AB9471', cuff: '#B48243', stub: '#678336' },
  gilded: { glove: '#C1A06D', cuff: '#68477A', stub: '#AB713D' },
  aeris_playable: { glove: '#9FBCCA', cuff: '#CAAB68', stub: '#407F9E' },
  glitch_playable: { glove: '#AC9CC4', cuff: '#55B8C9', stub: '#8852AF' },
  solenne_playable: { glove: '#ADB7C0', cuff: '#C3924E', stub: '#3C4D5A' },
  vesper_playable: { glove: '#C8AC82', cuff: '#B89460', stub: '#61528B' },
};

export interface HandPose {
  x: number;
  y: number;
  angle: number;
  scale: number;
  style: 'fist' | 'open' | 'grip';
}

export interface FighterHandRig {
  back: HandPose;
  front: HandPose;
  weaponAnchorX: number;
  weaponAnchorY: number;
  weaponAngle: number;
  weaponSwingActive: boolean;
  weaponSwingFade: number;
}

export interface AttackTiming {
  readonly startupTicks: number;
  readonly activeTicks: number;
  readonly endlagTicks: number;
}

export interface ThreePhaseSample {
  readonly phase: 'startup' | 'active' | 'endlag';
  readonly windup: number;
  readonly strike: number;
  readonly activeAlpha: number;
}

export function isAttackAction(state: PackedPlayer['actionState']): boolean {
  return (
    state === 'jab_1' ||
    state === 'jab_2' ||
    state === 'jab_3' ||
    state === 'side_smash' ||
    state === 'up_smash' ||
    state === 'down_air' ||
    state === 'forward_tilt' ||
    state === 'up_tilt' ||
    state === 'neutral_air' ||
    state === 'forward_air' ||
    state === 'up_air'
  );
}

export function getAttackTiming(actionState: PackedPlayer['actionState']): AttackTiming {
  switch (actionState) {
    case 'jab_1':
      return ATTACK_KIT.jab1;
    case 'jab_2':
      return ATTACK_KIT.jab2;
    case 'jab_3':
      return ATTACK_KIT.jab3;
    case 'forward_tilt':
      return ATTACK_KIT.forwardTilt;
    case 'up_tilt':
      return ATTACK_KIT.upTilt;
    case 'side_smash':
      return ATTACK_KIT.sideSmash;
    case 'up_smash':
      return ATTACK_KIT.upSmash;
    case 'neutral_air':
      return ATTACK_KIT.neutralAir;
    case 'forward_air':
      return ATTACK_KIT.forwardAir;
    case 'up_air':
      return ATTACK_KIT.upAir;
    case 'down_air':
      return ATTACK_KIT.downAir;
    case 'special':
      return ATTACK_KIT.special;
    case 'up_special':
      return ATTACK_KIT.upSpecial;
    case 'down_special':
      return ATTACK_KIT.downSpecial;
    case 'ultimate':
      return ATTACK_KIT.ultimate;
    default:
      return ATTACK_KIT.jab1;
  }
}

/** Negative values load the pose, the first active tick extends it, and recovery unwinds it. */
export function sampleAttackDrive(
  actionTick: number,
  startupTicks: number,
  activeTicks: number,
  endlagTicks: number,
): number {
  const tick = Math.max(0, actionTick);
  const startup = Math.max(1, startupTicks);
  const active = Math.max(1, activeTicks);
  if (tick < startup) return -(0.4 + 0.6 * Math.min(1, (tick + 1) / startup));
  if (tick < startup + active) return 1 + 0.1 * (1 - (tick - startup) / active);
  const remaining = 1 - clamp((tick - startup - active) / Math.max(1, endlagTicks), 0, 1);
  return remaining * remaining;
}

export function computeThreePhaseCurve(
  actionTick: number,
  startupTicks: number,
  activeTicks: number,
  endlagTicks: number,
): ThreePhaseSample {
  const drive = sampleAttackDrive(actionTick, startupTicks, activeTicks, endlagTicks);
  if (drive < 0) return { phase: 'startup', windup: -drive, strike: 0, activeAlpha: 0 };
  if (actionTick < Math.max(1, startupTicks) + Math.max(1, activeTicks)) {
    return { phase: 'active', windup: 0, strike: drive, activeAlpha: 1 };
  }
  const elapsed = (actionTick - startupTicks - activeTicks) / Math.max(1, endlagTicks);
  return { phase: 'endlag', windup: 0, strike: drive, activeAlpha: clamp(1 - elapsed * 2.2, 0, 1) };
}

export function actorAttackDrive(p: PackedPlayer): number {
  const state = p.actionState;
  if (state === 'smash_charge') return -(0.65 + clamp(p.chargeRatio, 0, 1) * 0.35);
  if (
    !isAttackAction(state) &&
    state !== 'special' &&
    state !== 'up_special' &&
    state !== 'down_special' &&
    state !== 'ultimate'
  )
    return 0;
  const timing = getAttackTiming(state);
  return sampleAttackDrive(
    p.actionTick,
    timing.startupTicks,
    timing.activeTicks,
    timing.endlagTicks,
  );
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function getLocalAimPitch(p: PackedPlayer, maxRad = 0.55): number {
  const ax = Number.isFinite(p.aimX) ? p.aimX * p.facing : 1;
  const ay = Number.isFinite(p.aimY) ? p.aimY : 0;
  if (Math.hypot(ax, ay) < 0.08) return 0;
  // Preserve clear facing silhouette by reflecting X forward before clamping pitch
  const forwardX = Math.max(0.25, Math.abs(ax));
  return clamp(Math.atan2(ay, forwardX), -maxRad, maxRad);
}
