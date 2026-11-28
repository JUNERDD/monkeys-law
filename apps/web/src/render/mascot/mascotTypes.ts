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
  prevDamagePct: number;
  prevHp: number | undefined;
  prevHitstunTicks: number;
  prevX: number;
  prevY: number;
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
}

export const DEFAULT_SPRING_STATE: MascotSpringState = {
  scaleX: 1,
  scaleY: 1,
  velX: 0,
  velY: 0,
  prevLifecycle: 'ALIVE',
  prevGrounded: true,
  prevAction: 'idle',
  prevDamagePct: 0,
  prevHp: undefined,
  prevHitstunTicks: 0,
  prevX: 0,
  prevY: 0,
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
};

export interface HandPalette {
  readonly glove: string;
  readonly cuff: string;
  readonly stub: string;
}

export const FIGHTER_HAND_PALETTES: Readonly<Record<FighterId, HandPalette>> = {
  bramble: { glove: '#FFFDF5', cuff: '#4CC947', stub: '#DC2626' },
  voltbean: { glove: '#FEF9C3', cuff: '#0284C7', stub: '#0369A1' },
  aubergoliath: { glove: '#F8FAFC', cuff: '#FFCA3A', stub: '#7E22CE' },
  peachy: { glove: '#FFF1F2', cuff: '#FB7185', stub: '#F97316' },
  zestlock: { glove: '#ECFCCB', cuff: '#D97706', stub: '#65A30D' },
  gilded: { glove: '#FEF3C7', cuff: '#6D28D9', stub: '#B45309' },
  aeris_playable: { glove: '#E0F2FE', cuff: '#FDE047', stub: '#0284C7' },
  glitch_playable: { glove: '#E9D5FF', cuff: '#22D3EE', stub: '#7E22CE' },
  solenne_playable: { glove: '#F1F5F9', cuff: '#F59E0B', stub: '#1E293B' },
  vesper_playable: { glove: '#FEF3C7', cuff: '#FDE047', stub: '#4338CA' },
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

function easeOutBack(t: number): number {
  const c1 = 1.5;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

export function computeThreePhaseCurve(
  actionTick: number,
  startupTicks: number,
  activeTicks: number,
  endlagTicks: number,
): ThreePhaseSample {
  const s = Math.max(1, startupTicks);
  const a = Math.max(1, activeTicks);
  const e = Math.max(1, endlagTicks);
  const tick = Math.max(0, actionTick);

  if (tick < s) {
    const t = clamp(tick / s, 0, 1);
    return { phase: 'startup', windup: t * t, strike: 0, activeAlpha: 0 };
  }
  if (tick < s + a) {
    const t = clamp((tick - s + 0.5) / a, 0, 1);
    return {
      phase: 'active',
      windup: Math.max(0, 1 - t * 2.5),
      strike: easeOutBack(t),
      activeAlpha: 1,
    };
  }
  const t = clamp((tick - s - a) / e, 0, 1);
  const settle = 1 - (1 - (1 - t) * (1 - t));
  return {
    phase: 'endlag',
    windup: 0,
    strike: settle,
    activeAlpha: clamp(1 - t * 2.2, 0, 1),
  };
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
