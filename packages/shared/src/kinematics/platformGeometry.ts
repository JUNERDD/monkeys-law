import { TERMINAL_SPEED } from '../constants/simulation.js';
import type { PackedPlatform } from '../maps/types.js';
import { clamp, clampVector2D } from '../prng.js';

export type KinematicPlatform = Pick<
  PackedPlatform,
  | 'id'
  | 'x'
  | 'y'
  | 'w'
  | 'h'
  | 'kind'
  | 'passThrough'
  | 'vx'
  | 'vy'
  | 'state'
  | 'conveyorSpeed'
  | 'tilt'
  | 'styleTag'
> & { readonly isSeesaw?: boolean };
export type KinematicPlatformGeometry = Pick<KinematicPlatform, 'x' | 'y' | 'w' | 'h'>;
export type KinematicPlatformSurface = KinematicPlatformGeometry &
  Pick<KinematicPlatform, 'id' | 'vy' | 'tilt' | 'isSeesaw'> &
  Partial<Pick<KinematicPlatform, 'kind' | 'passThrough'>>;
export type MutablePlatformAabb = ReturnType<typeof createMutablePlatformAabb>;
export type PlatformAabb = Readonly<MutablePlatformAabb>;
export type BumperContact = NonNullable<ReturnType<typeof computeBumperContact>>;
export interface SolidLocomotionBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly radius: number;
}

export function createMutablePlatformAabb() {
  return { halfW: 0, halfH: 0, left: 0, right: 0, top: 0, bottom: 0 };
}

export function fillPlatformAabb(
  plat: KinematicPlatformGeometry,
  out: MutablePlatformAabb,
): PlatformAabb {
  out.halfW = plat.w * 0.5;
  out.halfH = plat.h * 0.5;
  out.left = plat.x - out.halfW;
  out.right = plat.x + out.halfW;
  out.top = plat.y - out.halfH;
  out.bottom = plat.y + out.halfH;
  return out;
}

export function getPlatformAabb(plat: KinematicPlatformGeometry): PlatformAabb {
  return fillPlatformAabb(plat, createMutablePlatformAabb());
}

/** Returns true when a platform's `tilt` defines a sloped walkable seesaw surface. */
export function isTiltingSeesawPlatform(
  plat: Pick<KinematicPlatform, 'tilt' | 'isSeesaw'> &
    Partial<Pick<KinematicPlatform, 'kind' | 'passThrough'>>,
): boolean {
  if (!plat.tilt || Math.abs(plat.tilt) <= 1e-5) return false;
  if (plat.isSeesaw !== undefined) return plat.isSeesaw;
  return plat.kind === 'moving' && plat.passThrough === true;
}

/** Computes effective surface Y of a platform at world X (accounting for seesaw tilt). */
export function getPlatformSurfaceYAtX(
  plat: KinematicPlatformGeometry &
    Pick<KinematicPlatform, 'tilt' | 'isSeesaw'> &
    Partial<Pick<KinematicPlatform, 'kind' | 'passThrough'>>,
  x: number,
): number {
  const topY = plat.y - plat.h * 0.5;
  if (isTiltingSeesawPlatform(plat)) {
    return topY + Math.tan(plat.tilt!) * clamp(x - plat.x, -plat.w * 0.5, plat.w * 0.5);
  }
  return topY;
}

export function computeBumperContact(
  bx: number,
  by: number,
  br: number,
  plat: Pick<KinematicPlatform, 'x' | 'y'>,
  box: PlatformAabb,
) {
  const bumperR = Math.max(box.halfW, box.halfH);
  const dx = bx - plat.x;
  const dy = by - plat.y;
  const d = Math.hypot(dx, dy);
  const minDist = br + bumperR;
  if (d >= minDist) return null;
  return {
    nx: d > 1e-4 ? dx / d : plat.x >= 0 ? -1 : 1,
    ny: d > 1e-4 ? dy / d : -0.5,
    minDist,
    bumperR,
  };
}

export function isSpringContact(
  bx: number,
  by: number,
  halfW: number,
  halfH: number,
  xMargin: number,
  vy: number,
  minVy: number,
  box: PlatformAabb,
): boolean {
  return (
    bx + halfW * xMargin >= box.left &&
    bx - halfW * xMargin <= box.right &&
    by + halfH >= box.top - 4 &&
    by - halfH <= box.bottom + 4 &&
    vy >= minVy
  );
}

export function resolvePassThroughSurfaceY(
  x: number,
  y: number,
  prevY: number,
  vy: number,
  halfW: number,
  halfH: number,
  xMargin: number,
  standingId: string | null,
  plat: KinematicPlatformSurface,
  box: PlatformAabb,
): number | null {
  if (x + halfW * xMargin < box.left || x - halfW * xMargin > box.right) return null;
  const sy = getPlatformSurfaceYAtX(plat, x);
  const bot = y + halfH;
  const riding = standingId === plat.id && vy >= -5 && Math.abs(bot - sy) <= 14;
  return riding || (vy >= plat.vy - 45 && prevY + halfH <= sy + 14 && bot >= sy - 2) ? sy : null;
}

function sweptHit(
  pE: number,
  cE: number,
  edge: number,
  dir: 1 | -1,
  tol: number,
  pO: number,
  cO: number,
  lo: number,
  hi: number,
): boolean {
  if (dir === 1 ? pE > edge + tol || cE < edge - 1 : pE < edge - tol || cE > edge + 1) return false;
  const step = dir === 1 ? cE - pE : pE - cE;
  const c =
    pO + (cO - pO) * (step > 1e-4 ? clamp((dir === 1 ? edge - pE : pE - edge) / step, 0, 1) : 1);
  return c >= lo && c <= hi;
}

/** Pure non-hitstun solid platform swept crossing + circle-vs-AABB separation. */
export function resolveSolidPlatformLocomotion(
  b: SolidLocomotionBody,
  box: PlatformAabb,
  pX: number,
  pY: number,
  launched = false,
): boolean {
  const { left, right, top, bottom } = box;
  const r = b.radius;
  const m = r * 0.45;
  if (
    !launched &&
    b.vy >= 0 &&
    sweptHit(pY + r, b.y + r, top, 1, 8, pX, b.x, left - m, right + m)
  ) {
    b.y = top - r;
    b.vy = 0;
    return true;
  }
  if (b.vy < 0 && sweptHit(pY - r, b.y - r, bottom, -1, 8, pX, b.x, left - m, right + m)) {
    b.y = bottom + r;
    b.vy = 0;
    return false;
  }
  if (b.vx > 0 && sweptHit(pX + r, b.x + r, left, 1, 4, pY, b.y, top - m, bottom + m)) {
    b.x = left - r;
    b.vx = 0;
    return false;
  }
  if (b.vx < 0 && sweptHit(pX - r, b.x - r, right, -1, 4, pY, b.y, top - m, bottom + m)) {
    b.x = right + r;
    b.vx = 0;
    return false;
  }

  const dx = b.x - clamp(b.x, left, right);
  const dy = b.y - clamp(b.y, top, bottom);
  const distSq = dx * dx + dy * dy;
  if (distSq >= r * r) return false;

  let landed = false;
  if (b.x >= left && b.x <= right && b.y >= top && b.y <= bottom) {
    const pT = Math.abs(b.y - top);
    const pB = Math.abs(bottom - b.y);
    const pL = Math.abs(b.x - left);
    const minP = Math.min(pT, pB, pL, Math.abs(right - b.x));
    if (minP === pT) {
      b.y = top - r;
      if (b.vy > 0) b.vy = 0;
      if (!launched) landed = true;
    } else if (minP === pB) {
      b.y = bottom + r;
      if (b.vy < 0) b.vy = 0;
    } else if (minP === pL) {
      b.x = left - r;
      if (b.vx > 0) b.vx = 0;
    } else {
      b.x = right + r;
      if (b.vx < 0) b.vx = 0;
    }
  } else {
    const dist = Math.sqrt(distSq);
    const nx = dist > 1e-4 ? dx / dist : 0;
    const ny = dist > 1e-4 ? dy / dist : -1;
    b.x += nx * (r - dist);
    b.y += ny * (r - dist);
    if (ny < -0.55 && b.vy >= -20 && !launched) {
      b.y = top - r;
      b.vy = 0;
      landed = true;
    } else {
      const velInto = b.vx * nx + b.vy * ny;
      if (velInto < 0) {
        b.vx -= 1.1 * velInto * nx;
        b.vy -= 1.1 * velInto * ny;
      }
    }
  }
  const v = clampVector2D(b.vx, b.vy, TERMINAL_SPEED);
  b.vx = v.x;
  b.vy = v.y;
  return landed;
}
