import {
  clamp,
  type BlastZone,
  type MapCollapsePattern,
  type MapCollapseProfile,
} from '@monkeys-law/shared';

const COLLAPSE_START_MARGIN = 80;
const OVERTIME_CORE_HALF = 20;

type EdgeTuple = readonly [left: number, right: number, top: number, bottom: number];

const PATTERN_POWER_CURVES: Partial<Record<MapCollapsePattern, EdgeTuple>> = {
  wings_inward: [0.78, 0.78, 1.18, 1.18],
  rising_inferno: [0.95, 0.95, 1.35, 0.62],
  skyline_blackout: [0.84, 0.84, 0.68, 1.25],
  mist_canopy_sweep: [0.66, 1.32, 0.92, 1.08],
  root_to_crown: [0.94, 0.94, 1.12, 0.64],
  sandstorm_encroach: [1.26, 0.68, 0.96, 1.04],
  avalanche_crest: [0.86, 0.86, 0.64, 1.3],
  abyssal_crush: [1.16, 1.16, 0.72, 0.72],
  tidal_lockdown: [0.82, 0.98, 1.22, 0.74],
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function computePatternFactors(pattern: MapCollapsePattern, p: number): EdgeTuple {
  const pw = PATTERN_POWER_CURVES[pattern];
  if (pw) return [Math.pow(p, pw[0]), Math.pow(p, pw[1]), Math.pow(p, pw[2]), Math.pow(p, pw[3])];
  if (pattern === 'archipelago_drift') {
    const wave = 0.06 * Math.sin(p * Math.PI * 3) * (1 - p);
    return [clamp(p + wave, 0, 1), clamp(p - wave, 0, 1), Math.pow(p, 1.05), Math.pow(p, 0.92)];
  }
  const s = p * p * (3 - 2 * p);
  if (pattern === 'orbital_decay') {
    const side = clamp(s * 0.85 + p * 0.15, 0, 1);
    return [side, side, Math.pow(p, 0.88), Math.pow(p, 1.08)];
  }
  const t = clamp(s * 0.65 + Math.pow(p, 1.25) * 0.35, 0, 1);
  return [t, t, t, t];
}

export function isPointOutsideCollapseBounds(x: number, y: number, b: BlastZone): boolean {
  return x < b.left || x > b.right || y < b.top || y > b.bottom;
}

export function computeCollapseBoundsForProfile(
  playableBounds: BlastZone,
  baseBlastZone: BlastZone,
  profile: MapCollapseProfile,
  progress: number,
  overtimeProgress: number,
): BlastZone {
  const sL = Math.max(baseBlastZone.left, playableBounds.left - COLLAPSE_START_MARGIN);
  const sR = Math.min(baseBlastZone.right, playableBounds.right + COLLAPSE_START_MARGIN);
  const sT = Math.max(baseBlastZone.top, playableBounds.top - COLLAPSE_START_MARGIN);
  const sB = Math.min(baseBlastZone.bottom, playableBounds.bottom + COLLAPSE_START_MARGIN);

  const [tL, tR, tT, tB] = computePatternFactors(profile.pattern, clamp(progress, 0, 1));
  let left = lerp(sL, -profile.finalHalfWidth, tL);
  let right = lerp(sR, profile.finalHalfWidth, tR);
  let top = lerp(sT, profile.finalTopY, tT);
  let bottom = lerp(sB, profile.finalBottomY, tB);

  if (overtimeProgress > 0) {
    const ot = clamp(overtimeProgress, 0, 1);
    const coreY = clamp(160, profile.finalTopY + 30, profile.finalBottomY - 30);
    left = lerp(-profile.finalHalfWidth, -OVERTIME_CORE_HALF, ot);
    right = lerp(profile.finalHalfWidth, OVERTIME_CORE_HALF, ot);
    top = lerp(profile.finalTopY, coreY - OVERTIME_CORE_HALF, ot);
    bottom = lerp(profile.finalBottomY, coreY + OVERTIME_CORE_HALF, ot);
  }

  if (right <= left + 4) {
    const midX = (left + right) * 0.5;
    left = midX - 2;
    right = midX + 2;
  }
  if (bottom <= top + 4) {
    const midY = (top + bottom) * 0.5;
    top = midY - 2;
    bottom = midY + 2;
  }
  return { left, right, top, bottom };
}
