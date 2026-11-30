import { clamp, isCircleOverlappingZone, normalize2D, type PackedZone } from '@monkeys-law/shared';

export interface ZoneLocomotionInfluence {
  readonly speedMult: number;
  readonly frictionMult: number;
  readonly forceX: number;
  readonly forceY: number;
  readonly touchesBouncy: boolean;
}
export function computeZoneLocomotionInfluence(
  x: number,
  y: number,
  radius: number,
  zones: readonly PackedZone[],
): ZoneLocomotionInfluence {
  let speedMult = 1;
  let frictionMult = 1;
  let forceX = 0;
  let forceY = 0;
  let touchesBouncy = false;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (!z || !isCircleOverlappingZone(x, y, radius, z)) continue;
    if (z.effect === 'bouncy') {
      touchesBouncy = true;
      continue;
    }
    if (z.visualKind === 'acid_pool' || z.visualKind === 'blossom_vortex') continue;
    const dx = x - z.x;
    const dy = y - z.y;
    const d = Math.hypot(dx, dy);
    if (z.effect === 'ice') frictionMult *= 0.12;
    else if (z.effect === 'sticky') {
      speedMult *= 0.45;
      frictionMult *= 2.4;
    } else if (z.effect === 'speed') {
      speedMult *=
        z.visualKind === 'overdrive_beacon'
          ? 1.25
          : clamp(1 + Math.abs(z.strength) / 350, 1.3, 2.2);
    } else if (z.effect === 'gravity' && d > 4) {
      forceX += (-dx / d) * z.strength * 2.5;
      forceY += (-dy / d) * z.strength * 2.5;
    } else if (
      z.effect === 'repel' ||
      (z.effect === 'custom' &&
        (z.visualKind === 'wind_tunnel' || z.dirX !== undefined || z.dirY !== undefined))
    ) {
      const hasDir = z.visualKind === 'wind_tunnel' || z.dirX !== undefined || z.dirY !== undefined;
      const dir = hasDir ? normalize2D(z.dirX ?? 1, z.dirY ?? 0) : null;
      const ux = dir ? (dir.length > 1e-4 ? dir.x : 1) : d > 1e-4 ? dx / d : 1;
      const uy = dir ? (dir.length > 1e-4 ? dir.y : 0) : d > 1e-4 ? dy / d : 0;
      forceX += ux * z.strength * 2.5;
      forceY += uy * z.strength * 2.5;
    }
  }
  return { speedMult, frictionMult, forceX, forceY, touchesBouncy };
}
