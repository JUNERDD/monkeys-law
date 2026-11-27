import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { computeThreePhaseCurve, getAttackTiming, lerp } from './mascotTypes.js';
import type { HandPose } from './mascotTypes.js';

export function computeUnarmedAttackHands(
  p: PackedPlayer,
  r: number,
  defaultFront: HandPose,
  defaultBack: HandPose,
): { front: HandPose; back: HandPose } {
  const state = p.actionState;
  const timing = getAttackTiming(state);
  const c = computeThreePhaseCurve(
    p.actionTick,
    timing.startupTicks,
    timing.activeTicks,
    timing.endlagTicks,
  );
  const sClamped = clamp(c.strike, 0, 1.16);
  const isAct = c.phase === 'active';

  let front = defaultFront;
  let back = defaultBack;

  switch (state) {
    case 'jab_1': {
      const fx =
        c.phase === 'startup'
          ? lerp(r * 0.65, -r * 0.15, c.windup)
          : c.phase === 'active'
            ? lerp(-r * 0.15, r * 1.28, sClamped)
            : lerp(r * 0.72, r * 1.22, sClamped);
      front = { x: fx, y: -r * 0.04, angle: 0.05, scale: isAct ? 1.16 : 1, style: 'fist' };
      back = { x: -r * 0.42, y: -r * 0.08, angle: -0.4, scale: 0.94, style: 'fist' };
      break;
    }
    case 'jab_2': {
      const bx =
        c.phase === 'startup'
          ? lerp(-r * 0.55, -r * 0.85, c.windup)
          : c.phase === 'active'
            ? lerp(-r * 0.85, r * 1.24, sClamped)
            : lerp(-r * 0.55, r * 1.18, sClamped);
      back = { x: bx, y: -r * 0.14, angle: -0.05, scale: isAct ? 1.16 : 0.96, style: 'fist' };
      front = { x: -r * 0.15, y: r * 0.24, angle: 0.5, scale: 0.96, style: 'fist' };
      break;
    }
    case 'jab_3': {
      const fx =
        c.phase === 'startup'
          ? lerp(r * 0.6, -r * 0.38, c.windup)
          : c.phase === 'active'
            ? lerp(-r * 0.38, r * 1.3, sClamped)
            : lerp(r * 0.72, r * 1.24, sClamped);
      const fy =
        c.phase === 'startup'
          ? lerp(r * 0.15, r * 0.46, c.windup)
          : c.phase === 'active'
            ? lerp(r * 0.46, -r * 0.62, sClamped)
            : lerp(r * 0.12, -r * 0.52, sClamped);
      front = {
        x: fx,
        y: fy,
        angle: c.phase === 'startup' ? 0.6 : -0.75,
        scale: isAct ? 1.2 : 1,
        style: 'fist',
      };
      back = { x: -r * 0.72, y: r * 0.24, angle: 2.5, scale: 0.94, style: 'fist' };
      break;
    }
    case 'forward_tilt':
    case 'forward_air': {
      const fx =
        c.phase === 'startup'
          ? lerp(r * 0.6, -r * 0.35, c.windup)
          : c.phase === 'active'
            ? lerp(-r * 0.35, r * 1.34, sClamped)
            : lerp(r * 0.72, r * 1.28, sClamped);
      front = {
        x: fx,
        y: state === 'forward_air' ? r * 0.06 : -r * 0.04,
        angle: 0,
        scale: isAct ? 1.17 : 1,
        style: 'fist',
      };
      back = { x: -r * 0.78, y: r * 0.1, angle: 2.7, scale: 0.94, style: 'open' };
      break;
    }
    case 'up_tilt':
    case 'up_air': {
      const fx =
        c.phase === 'startup'
          ? lerp(r * 0.6, r * 0.2, c.windup)
          : c.phase === 'active'
            ? lerp(r * 0.2, r * 0.48, sClamped)
            : lerp(r * 0.72, r * 0.45, sClamped);
      const fy =
        c.phase === 'startup'
          ? lerp(r * 0.15, r * 0.5, c.windup)
          : c.phase === 'active'
            ? lerp(r * 0.5, -r * 1.3, sClamped)
            : lerp(r * 0.12, -r * 1.2, sClamped);
      front = { x: fx, y: fy, angle: -1.35, scale: isAct ? 1.16 : 1, style: 'fist' };
      back = { x: -r * 0.68, y: r * 0.28, angle: 2.2, scale: 0.94, style: 'open' };
      break;
    }
    case 'side_smash': {
      const fx =
        c.phase === 'startup'
          ? lerp(r * 0.45, -r * 0.78, c.windup)
          : c.phase === 'active'
            ? lerp(-r * 0.78, r * 1.44, sClamped)
            : lerp(r * 0.72, r * 1.36, sClamped);
      const fy =
        c.phase === 'startup'
          ? lerp(0, -r * 0.34, c.windup)
          : c.phase === 'active'
            ? lerp(-r * 0.34, r * 0.04, sClamped)
            : lerp(r * 0.12, r * 0.04, sClamped);
      front = {
        x: fx,
        y: fy,
        angle: c.phase === 'startup' ? -1.4 : 0.08,
        scale: isAct ? 1.22 : 1.04,
        style: 'fist',
      };
      back = {
        x: c.phase === 'startup' ? -r * 0.92 : -r * 0.84,
        y: c.phase === 'startup' ? r * 0.1 : -r * 0.18,
        angle: 2.6,
        scale: 0.96,
        style: 'fist',
      };
      break;
    }
    case 'up_smash': {
      const fy =
        c.phase === 'startup'
          ? lerp(r * 0.16, r * 0.62, c.windup)
          : c.phase === 'active'
            ? lerp(r * 0.62, -r * 1.38, sClamped)
            : lerp(r * 0.12, -r * 1.24, sClamped);
      front = { x: r * 0.36, y: fy, angle: -1.48, scale: isAct ? 1.2 : 1.02, style: 'fist' };
      back = {
        x: -r * 0.26,
        y: fy + r * 0.06,
        angle: -1.62,
        scale: isAct ? 1.14 : 0.96,
        style: 'fist',
      };
      break;
    }
    case 'neutral_air': {
      const reach = isAct ? r * 1.22 : r * 1.04;
      front = { x: reach, y: -r * 0.08, angle: 0, scale: isAct ? 1.14 : 1, style: 'open' };
      back = { x: -reach, y: r * 0.08, angle: Math.PI, scale: isAct ? 1.1 : 0.96, style: 'open' };
      break;
    }
    case 'down_air': {
      const fy =
        c.phase === 'startup'
          ? lerp(0, -r * 0.98, c.windup)
          : c.phase === 'active'
            ? lerp(-r * 0.98, r * 1.28, sClamped)
            : lerp(r * 0.14, r * 1.18, sClamped);
      front = { x: r * 0.28, y: fy, angle: 1.45, scale: isAct ? 1.18 : 1, style: 'fist' };
      back = {
        x: -r * 0.2,
        y: fy - r * 0.06,
        angle: 1.65,
        scale: isAct ? 1.12 : 0.96,
        style: 'fist',
      };
      break;
    }
    case 'special': {
      const fx =
        c.phase === 'startup'
          ? lerp(r * 0.5, -r * 0.25, c.windup)
          : c.phase === 'active'
            ? lerp(-r * 0.25, r * 1.28, sClamped)
            : lerp(r * 0.72, r * 1.18, sClamped);
      front = { x: fx, y: -r * 0.06, angle: 0, scale: isAct ? 1.16 : 1, style: 'open' };
      back = {
        x: c.phase === 'active' ? r * 0.72 : -r * 0.48,
        y: -r * 0.12,
        angle: 0,
        scale: 0.96,
        style: 'open',
      };
      break;
    }
    case 'up_special': {
      const fy =
        c.phase === 'startup'
          ? lerp(r * 0.1, r * 0.45, c.windup)
          : c.phase === 'active'
            ? lerp(r * 0.45, -r * 1.32, sClamped)
            : lerp(r * 0.1, -r * 1.15, sClamped);
      front = { x: r * 0.44, y: fy, angle: -1.3, scale: isAct ? 1.16 : 1, style: 'open' };
      back = { x: -r * 0.56, y: r * 0.34, angle: 2.1, scale: 0.94, style: 'open' };
      break;
    }
    case 'down_special': {
      const spread = isAct ? r * 0.96 : r * 0.72;
      front = { x: spread, y: r * 0.48, angle: 0.85, scale: isAct ? 1.14 : 1, style: 'fist' };
      back = {
        x: -spread * 0.9,
        y: r * 0.48,
        angle: 2.3,
        scale: isAct ? 1.1 : 0.96,
        style: 'fist',
      };
      break;
    }
    case 'ultimate': {
      const surge = isAct ? 1 : c.phase === 'startup' ? 0 : sClamped;
      front = {
        x: lerp(r * 0.65, r * 1.22, surge),
        y: lerp(-r * 0.88, -r * 0.22, surge),
        angle: lerp(-1.2, -0.2, surge),
        scale: isAct ? 1.2 : 1.08,
        style: 'open',
      };
      back = {
        x: lerp(-r * 0.65, -r * 0.98, surge),
        y: lerp(-r * 0.82, -r * 0.45, surge),
        angle: -2.2,
        scale: isAct ? 1.14 : 1.02,
        style: 'open',
      };
      break;
    }
  }

  return { front, back };
}
