import { clamp } from '../prng.js';
import {
  CHALK_PALETTE,
  SKETCH_WALL_DISCOUNT_MULT,
  isSketchConstructKind,
  type ChalkSwatch,
  type SketchConstructSpec,
  type SketchRecognitionResult,
  type SketchResolvedStats,
  type SketchWeaponModSpec,
} from './types.js';

// ---------------------------------------------------------------------------
// Deterministic Shape-to-Stats Synthesizer (Strict Server/Client Clamp)
// ---------------------------------------------------------------------------

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

export function resolveChalkSwatch(preferredColor?: string, seedIndex = 0): ChalkSwatch {
  if (preferredColor) {
    const exact = CHALK_PALETTE.find((s) => s.color.toLowerCase() === preferredColor.toLowerCase());
    if (exact) return exact;
    return { color: preferredColor, accent: '#38BDF8' };
  }
  const idx = ((seedIndex % CHALK_PALETTE.length) + CHALK_PALETTE.length) % CHALK_PALETTE.length;
  return CHALK_PALETTE[idx]!;
}

/**
 * Converts a recognized sketch + wall-proximity state into strictly bounded
 * combat/construct parameters and chalk cost.
 */
export function synthesizeSketchStats(
  rec: SketchRecognitionResult,
  peeledFromWall: boolean,
): SketchResolvedStats {
  const s = clamp(rec.sizeRatio, 0, 1);
  const attachmentBonusCost = rec.attachment !== 'none' ? 8 : 0;

  let baseChalkCost = 24;
  let construct: SketchConstructSpec | undefined;
  let weapon: SketchWeaponModSpec | undefined;

  if (isSketchConstructKind(rec.kind)) {
    if (rec.kind === 'platform') {
      baseChalkCost = Math.round(lerp(15, 32, s));
      construct = {
        platformW: Math.round(clamp(lerp(94, 248, s), 90, 260)),
        platformH: 18,
        hp: Math.round(lerp(24, 48, s)),
        ttlSec: Math.round(lerp(11, 7.5, s) * 10) / 10,
        bounceMult: 1,
        canReflect: false,
      };
    } else if (rec.kind === 'wall') {
      baseChalkCost = Math.round(lerp(20, 38, s));
      construct = {
        platformW: 22,
        platformH: Math.round(clamp(lerp(76, 176, s), 70, 180)),
        hp: Math.round(lerp(30, 68, s)),
        ttlSec: Math.round(lerp(11, 8.5, s) * 10) / 10,
        bounceMult: 1,
        canReflect: rec.curvature >= 0.13,
      };
    } else {
      baseChalkCost = Math.round(lerp(22, 35, s));
      construct = {
        platformW: Math.round(clamp(lerp(72, 124, s), 68, 128)),
        platformH: 20,
        hp: Math.round(lerp(24, 42, s)),
        ttlSec: 10,
        bounceMult: Math.round(lerp(1.0, 1.42, s) * 100) / 100,
        canReflect: false,
      };
    }
  } else {
    const weaponKind = rec.weaponKind ?? 'katana';
    if (rec.kind === 'melee') {
      const heavyBonus = rec.attachment === 'heavy_head' ? 0.12 : 0;
      baseChalkCost = Math.round(lerp(24, 46, s) + attachmentBonusCost);
      weapon = {
        weaponKind,
        damageMult: clamp(lerp(0.86, 1.28, s) + heavyBonus * 0.6, 0.8, 1.35),
        kbMult: clamp(lerp(0.88, 1.3, s) + heavyBonus, 0.85, 1.38),
        rangeMult: clamp(lerp(0.9, 1.28, s), 0.85, 1.32),
        speedPenaltyMult: clamp(lerp(1.0, 0.88, s) - heavyBonus * 0.25, 0.85, 1.0),
        projectileSpeedMult: 1,
        blastRadiusMult: 1,
        uses: Math.round(lerp(5, 3, s)),
        scopedLaser: false,
      };
    } else if (rec.kind === 'ranged') {
      const scoped = rec.attachment === 'scope';
      baseChalkCost = Math.round(lerp(26, 48, s) + attachmentBonusCost);
      weapon = {
        weaponKind,
        damageMult: clamp(lerp(0.86, 1.24, s) + (scoped ? 0.1 : 0), 0.82, 1.35),
        kbMult: clamp(lerp(0.9, 1.22, s), 0.85, 1.3),
        rangeMult: 1,
        speedPenaltyMult: clamp(lerp(1.0, 0.9, s), 0.88, 1.0),
        projectileSpeedMult: clamp(lerp(0.95, 1.22, s) + (scoped ? 0.2 : 0), 0.9, 1.4),
        blastRadiusMult: 1,
        uses: weaponKind === 'railgun' ? (scoped ? 3 : 2) : Math.round(lerp(6, 4, s)),
        scopedLaser: scoped,
      };
    } else {
      const isMine = rec.attachment === 'fuse_mine';
      baseChalkCost = Math.round(lerp(22, 42, s) + attachmentBonusCost);
      weapon = {
        weaponKind,
        damageMult: clamp(lerp(0.88, 1.26, s), 0.85, 1.3),
        kbMult: clamp(lerp(0.9, 1.28, s), 0.85, 1.35),
        rangeMult: 1,
        speedPenaltyMult: clamp(lerp(1.0, 0.92, s), 0.9, 1.0),
        projectileSpeedMult: clamp(lerp(1.12, 0.84, s), 0.82, 1.15),
        blastRadiusMult: clamp(lerp(0.84, 1.28, s), 0.8, 1.3),
        uses: isMine ? 2 : 1,
        scopedLaser: false,
      };
    }
  }

  const discounted = peeledFromWall
    ? Math.max(12, Math.round(baseChalkCost * SKETCH_WALL_DISCOUNT_MULT))
    : baseChalkCost;

  return {
    kind: rec.kind,
    attachment: rec.attachment,
    weaponKind: rec.weaponKind,
    chalkCost: clamp(discounted, 12, 60),
    baseChalkCost: clamp(baseChalkCost, 14, 60),
    peeledFromWall,
    sizeRatio: s,
    aspectRatio: rec.aspectRatio,
    worldX: rec.bounds.centerX,
    worldY: rec.bounds.centerY,
    angleRad: rec.angleRad,
    ...(construct ? { construct } : {}),
    ...(weapon ? { weapon } : {}),
  };
}
