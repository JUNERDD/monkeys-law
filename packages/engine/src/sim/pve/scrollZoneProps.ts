import { PROP_STATS, type MapPropKind } from '@monkeys-law/shared';
import type { PropState, WorldState } from '../world.js';

export function createBeltScrollProp(
  id: string,
  kind: MapPropKind,
  x: number,
  groundY: number,
  z: number,
  opts?: { readonly anchorId?: string; readonly corrupted?: boolean; readonly zoneIndex?: number },
): PropState {
  const stats = PROP_STATS[kind];
  return {
    id,
    anchorId: opts?.anchorId ?? null,
    kind,
    x,
    y: groundY - stats.h * 0.5,
    vx: 0,
    vy: 0,
    w: stats.w,
    h: stats.h,
    hp: stats.hp,
    maxHp: stats.hp,
    state: 'intact',
    fuseTicks: 0,
    grounded: true,
    standingPlatformId: 'belt_road_floor',
    lastHitBy: null,
    z,
    ...(opts?.zoneIndex !== undefined ? { pveZoneIndex: opts.zoneIndex } : {}),
    ...(opts?.corrupted ? { corrupted: true } : {}),
  };
}

export function findScrollObjectiveProp(world: WorldState): PropState | undefined {
  const pve = world.pve;
  if (!pve?.scrollZoneActive) return undefined;
  return world.arena.props.find(
    (prop) =>
      prop.pveZoneIndex === pve.scrollZoneIndex && (prop.kind === 'castle_gate' || prop.corrupted),
  );
}
