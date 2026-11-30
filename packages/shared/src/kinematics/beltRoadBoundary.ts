import { PROP_STATS } from '../constants/stageProps.js';
import type { BlastZone, PackedProp } from '../maps/types.js';
import { clamp } from '../prng.js';

export interface BeltRoadPoint {
  readonly x: number;
  readonly z?: number | undefined;
}

interface BeltRoadBody extends BeltRoadPoint {
  x: number;
  vx: number;
  readonly radius: number;
}

export type BeltRoadProp = Pick<PackedProp, 'kind' | 'x' | 'z' | 'w' | 'hp'>;

export function clampBeltRoadX(
  body: BeltRoadBody,
  bounds: Pick<BlastZone, 'left' | 'right'>,
): void {
  const left = bounds.left + body.radius;
  const right = bounds.right - body.radius;
  if (body.x <= left) {
    body.x = left;
    body.vx = Math.max(0, body.vx);
  } else if (body.x >= right) {
    body.x = right;
    body.vx = Math.min(0, body.vx);
  }
}

export const BELT_GATE_REAR_JOIN_DEPTH = 20;

type GateFootprint = Pick<BeltRoadProp, 'x' | 'z' | 'w'>;

/** Edges of the closed wall along a road lane, shared with the gate's stonework. */
export function getBeltGateEdgeX(
  gate: GateFootprint,
  minZ: number,
  z: number,
  side: -1 | 1,
): number {
  const joinZ = (gate.z ?? 0) - BELT_GATE_REAR_JOIN_DEPTH;
  const reach = joinZ - minZ;
  const doorEdge = gate.x + side * gate.w * 0.5;
  if (reach <= 0 || z >= joinZ) return doorEdge;

  const farFace = -60 - clamp((reach - 4) * 0.83, 26, 104);
  const farEdge = gate.x + ((farFace + (side === 1 ? 16 : 0)) / PROP_STATS.castle_gate.w) * gate.w;
  return doorEdge + (farEdge - doorEdge) * Math.min(1, (joinZ - z) / reach);
}

export function getBeltGateCenterX(gate: GateFootprint, minZ: number, z: number): number {
  return (getBeltGateEdgeX(gate, minZ, z, -1) + getBeltGateEdgeX(gate, minZ, z, 1)) * 0.5;
}

export function clampBeltGateX(
  body: BeltRoadBody,
  previousX: number,
  previousZ: number,
  minZ: number,
  props: readonly BeltRoadProp[],
): void {
  const desiredX = body.x;
  for (const prop of props) {
    if (prop.kind !== 'castle_gate' || prop.hp <= 0) continue;
    const side = previousX <= getBeltGateCenterX(prop, minZ, previousZ) ? -1 : 1;
    const edge = getBeltGateEdgeX(prop, minZ, body.z ?? 0, side) + side * body.radius;
    body.x = side === -1 ? Math.min(body.x, edge) : Math.max(body.x, edge);
  }
  if ((desiredX - body.x) * body.vx > 0) body.vx = 0;
}
