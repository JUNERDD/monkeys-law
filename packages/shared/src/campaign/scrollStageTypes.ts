import { z } from 'zod';
import type { MapPropKind } from '../maps/types.js';
import type { PveMountKind } from './lootDrops.js';
import type { MainChapterId, PveWaveSpawnEntry } from './types.js';

// ---------------------------------------------------------------------------
// 2.5D Belt-Scroll Stage Types (Multi-Zone Progression)
// ---------------------------------------------------------------------------

export const PVE_SCROLL_BIOMES = [
  'keep',
  'river',
  'canopy',
  'citadel',
  'siege',
  'glacier',
  'foundry',
  'arcade',
  'crypt',
  'abyss',
  'gauntlet',
  'astral',
] as const;

export type PveScrollBiome = (typeof PVE_SCROLL_BIOMES)[number];
export const PveScrollBiomeSchema = z.enum(PVE_SCROLL_BIOMES);

export const PVE_SCROLL_ZONE_KINDS = [
  'ambush',
  'gate_breach',
  'siege_gauntlet',
  'miniboss_lock',
  'boss_arena',
] as const;

export type PveScrollZoneKind = (typeof PVE_SCROLL_ZONE_KINDS)[number];
export const PveScrollZoneKindSchema = z.enum(PVE_SCROLL_ZONE_KINDS);

export const PVE_SCROLL_HAZARD_KINDS = [
  'none',
  'catapult_barrage',
  'rolling_barrels',
  'ice_gust',
  'lava_plumes',
  'void_beams',
  'rapid_current',
] as const;

export type PveScrollHazardKind = (typeof PVE_SCROLL_HAZARD_KINDS)[number];
export const PveScrollHazardKindSchema = z.enum(PVE_SCROLL_HAZARD_KINDS);

export interface PveBeltPlaneSpec {
  readonly minZ: number;
  readonly maxZ: number;
  readonly groundY: number;
  readonly biomeTheme: PveScrollBiome;
}

export interface PveScrollPropPlacement {
  readonly kind: MapPropKind;
  readonly x: number;
  readonly z: number;
  readonly corrupted?: boolean;
}

export interface PveScrollMountPlacement {
  readonly kind: PveMountKind;
  readonly x: number;
  readonly z: number;
}

export interface PveScrollZoneDef {
  readonly zoneIndex: number;
  readonly triggerX: number;
  readonly lockMinX: number;
  readonly lockMaxX: number;
  readonly kind: PveScrollZoneKind;
  readonly gateX?: number;
  readonly props: readonly PveScrollPropPlacement[];
  readonly mounts: readonly PveScrollMountPlacement[];
  readonly spawns: readonly PveWaveSpawnEntry[];
  readonly hazard?: PveScrollHazardKind;
}

export interface PveScrollStageSpec {
  readonly missionId: MainChapterId;
  readonly stageWidth: number;
  readonly biomeTheme: PveScrollBiome;
  readonly beltPlane: PveBeltPlaneSpec;
  readonly zones: readonly PveScrollZoneDef[];
}
