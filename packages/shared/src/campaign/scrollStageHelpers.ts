import type { MapPropKind } from '../maps/types.js';
import type { PveMountKind } from './lootDrops.js';
import type {
  PveScrollBiome,
  PveScrollCampEncounter,
  PveScrollElevatedPlatform,
  PveScrollEnemySpawn,
  PveScrollHazardKind,
  PveScrollMountPlacement,
  PveScrollPropPlacement,
  PveScrollReinforcementWave,
  PveScrollStageSpec,
  PveScrollZoneDef,
  PveScrollZoneKind,
} from './scrollStageTypes.js';
import type { CampaignMissionId, CombatantRole, EnemyArchetypeId } from './types.js';

// ---------------------------------------------------------------------------
// Concise Typed Builders for Expanded 5..7-Zone 2.5D Belt-Scroll Stages
// ---------------------------------------------------------------------------

export function sp(
  archetypeId: EnemyArchetypeId,
  role: CombatantRole,
  count: number,
  side: -1 | 0 | 1 = 1,
  delaySec?: number,
): PveScrollEnemySpawn {
  return delaySec !== undefined
    ? { archetypeId, role, count, side, delaySec }
    : { archetypeId, role, count, side };
}

export function pr(
  kind: MapPropKind,
  x: number,
  z: number,
  corrupted?: boolean,
): PveScrollPropPlacement {
  return corrupted ? { kind, x, z, corrupted } : { kind, x, z };
}

export function mt(kind: PveMountKind, x: number, z: number): PveScrollMountPlacement {
  return { kind, x, z };
}

export function plat(
  x: number,
  y: number,
  width: number,
  oneWay = true,
): PveScrollElevatedPlatform {
  return { x, y, width, oneWay };
}

export function reinf(
  delaySeconds: number,
  spawns: readonly PveScrollEnemySpawn[],
): PveScrollReinforcementWave {
  return { delaySeconds, spawns };
}

export interface ScrollZoneInput {
  readonly triggerX: number;
  readonly lockMinX: number;
  readonly lockMaxX: number;
  readonly kind: PveScrollZoneKind;
  readonly gateX?: number;
  readonly hazard?: PveScrollHazardKind;
  readonly props: readonly PveScrollPropPlacement[];
  readonly mounts?: readonly PveScrollMountPlacement[];
  readonly spawns: readonly PveScrollEnemySpawn[];
  readonly reinforcementWaves?: readonly PveScrollReinforcementWave[];
  readonly elevatedPlatforms?: readonly PveScrollElevatedPlatform[];
  readonly campEncounter?: PveScrollCampEncounter;
  readonly holdoutSeconds?: number;
}

export function buildScrollStage(
  missionId: CampaignMissionId,
  stageWidth: number,
  biomeTheme: PveScrollBiome,
  zones: readonly ScrollZoneInput[],
): PveScrollStageSpec {
  return {
    missionId,
    stageWidth,
    biomeTheme,
    beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme },
    zones: zones.map((z, idx): PveScrollZoneDef => ({
      zoneIndex: idx,
      triggerX: z.triggerX,
      lockMinX: z.lockMinX,
      lockMaxX: z.lockMaxX,
      kind: z.kind,
      ...(z.gateX !== undefined ? { gateX: z.gateX } : {}),
      ...(z.hazard !== undefined ? { hazard: z.hazard } : {}),
      props: z.props,
      mounts: z.mounts ?? [],
      spawns: z.spawns,
      ...(z.reinforcementWaves !== undefined ? { reinforcementWaves: z.reinforcementWaves } : {}),
      ...(z.elevatedPlatforms !== undefined ? { elevatedPlatforms: z.elevatedPlatforms } : {}),
      ...(z.campEncounter !== undefined ? { campEncounter: z.campEncounter } : {}),
      ...(z.holdoutSeconds !== undefined ? { holdoutSeconds: z.holdoutSeconds } : {}),
    })),
  };
}
