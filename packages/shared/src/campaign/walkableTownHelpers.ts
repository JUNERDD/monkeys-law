import type { TownCycleLayer, WalkableTownStageDef } from './walkableTownTypes.js';

// ---------------------------------------------------------------------------
// Concise Typed Builders for 6 Walkable Sanctuary Town Stage Definitions
// ---------------------------------------------------------------------------

export type TownCutawayInput = WalkableTownStageDef['cutaways'][number];
export type TownZoneInput = WalkableTownStageDef['zones'][number];
export type TownPropInput = WalkableTownStageDef['props'][number];
export type TownNpcScheduleInput = WalkableTownStageDef['npcSchedules'][number];
export type TownCycleVariantInput = WalkableTownStageDef['cycleVariants'][TownCycleLayer];

export function zone(
  id: string,
  minX: number,
  maxX: number,
  name: string,
  nameZh: string,
): TownZoneInput {
  return { id, minX, maxX, name, nameZh };
}

export function cut(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  facadeStyle: TownCutawayInput['facadeStyle'],
): TownCutawayInput {
  return { id, x, y, width, height, facadeStyle };
}

export function prop(
  propId: string,
  kind: TownPropInput['kind'],
  x: number,
  z: number,
  elevationTier: TownPropInput['elevationTier'],
  serviceKind: TownPropInput['serviceKind'],
  label: string,
  labelZh: string,
  interactRadius = 92,
  cycleMask?: readonly TownCycleLayer[],
): TownPropInput {
  return {
    propId,
    kind,
    x,
    z,
    elevationTier,
    interactRadius,
    serviceKind,
    label,
    labelZh,
    ...(cycleMask ? { cycleMask: [...cycleMask] } : {}),
  };
}

export function npc(
  npcId: TownNpcScheduleInput['npcId'],
  homeX: number,
  homeZ: number,
  idlePose: TownNpcScheduleInput['idlePose'],
  patrolWaypoints: readonly (readonly [number, number])[],
  ambientBarkCycle1: string,
  ambientBarkCycle1Zh: string,
  ambientBarkCycle2: string,
  ambientBarkCycle2Zh: string,
): TownNpcScheduleInput {
  return {
    npcId,
    homeX,
    homeZ,
    patrolWaypoints: patrolWaypoints.map(([px, pz]) => [px, pz] as [number, number]),
    idlePose,
    ambientBarkCycle1,
    ambientBarkCycle1Zh,
    ambientBarkCycle2,
    ambientBarkCycle2Zh,
  };
}

export function variants(
  c1: Omit<TownCycleVariantInput, 'layer'>,
  c2: Omit<TownCycleVariantInput, 'layer'>,
  a5: Omit<TownCycleVariantInput, 'layer'>,
): WalkableTownStageDef['cycleVariants'] {
  return {
    cycle1_veiled: { layer: 'cycle1_veiled', ...c1 },
    cycle2_crisis: { layer: 'cycle2_crisis', ...c2 },
    act5_convergence: { layer: 'act5_convergence', ...a5 },
  };
}
