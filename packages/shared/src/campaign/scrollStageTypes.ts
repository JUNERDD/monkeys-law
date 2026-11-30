import { z } from 'zod';
import type { MapPropKind } from '../maps/types.js';
import type { PveMountKind } from './lootDrops.js';
import type { StoryDialogueLine } from './stageBeatTypes.js';
import type { PveNpcId, PveTownBuffId } from './townTypes.js';
import type { CampaignMissionId, PveWaveSpawnEntry } from './types.js';

// ---------------------------------------------------------------------------
// 2.5D Belt-Scroll Stage Types (Expanded Multi-Zone Progression up to 16000px)
// ---------------------------------------------------------------------------

export const PVE_SCROLL_MIN_STAGE_WIDTH = 8800;
export const PVE_SCROLL_MAX_STAGE_WIDTH = 16000;

export const PVE_SCROLL_BIOMES = [
  'keep',
  'river',
  'canopy',
  'citadel',
  'siege',
  'glacier',
  'sunspire',
  'bamboo',
  'foundry',
  'arcade',
  'harbor',
  'crypt',
  'abyss',
  'gauntlet',
  'obsidian',
  'astral',
  'six_bridges',
] as const;

export const PVE_SCROLL_BIOME_IDS = PVE_SCROLL_BIOMES;
export type PveScrollBiome = (typeof PVE_SCROLL_BIOMES)[number];
export const PveScrollBiomeSchema = z.enum(PVE_SCROLL_BIOMES);

export const PVE_SCROLL_ZONE_KINDS = [
  'ambush',
  'gate_breach',
  'siege_gauntlet',
  'outpost_defense',
  'wayfarer_camp',
  'miniboss_lock',
  'boss_arena',
] as const;

export type PveScrollZoneKind = (typeof PVE_SCROLL_ZONE_KINDS)[number];
export const PveScrollZoneKindSchema = z.enum(PVE_SCROLL_ZONE_KINDS);

export const PVE_ROAD_ACTIONS = [
  'break_gate',
  'shatter_crystal',
  'return_to_camp',
  'return_to_outpost',
] as const;
export type PveRoadAction = (typeof PVE_ROAD_ACTIONS)[number];

export const PVE_ROAD_ACTION_LABELS = {
  break_gate: { label: 'Break the castle gate', labelZh: '击破城门' },
  shatter_crystal: { label: 'Shatter the corrupted crystal', labelZh: '击碎腐化水晶' },
  return_to_camp: { label: 'Return to the wayfarer camp', labelZh: '返回旅人营地' },
  return_to_outpost: { label: 'Return to the outpost', labelZh: '返回前哨据点' },
} as const satisfies Record<PveRoadAction, { readonly label: string; readonly labelZh: string }>;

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

export type PveScrollEnemySpawn = PveWaveSpawnEntry;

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

export interface PveScrollReinforcementWave {
  readonly delaySeconds: number;
  readonly spawns: readonly PveScrollEnemySpawn[];
}

export interface PveScrollElevatedPlatform {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly oneWay?: boolean;
}

export interface PveScrollCampEncounter {
  readonly npcId: PveNpcId;
  readonly healPct: number;
  readonly bonusGold: number;
  readonly grantBuffId?: PveTownBuffId;
  readonly rescueDialogue?: readonly StoryDialogueLine[];
  readonly cycle2Dialogue?: readonly StoryDialogueLine[];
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
  readonly spawns: readonly PveScrollEnemySpawn[];
  readonly hazard?: PveScrollHazardKind;
  readonly reinforcementWaves?: readonly PveScrollReinforcementWave[];
  readonly elevatedPlatforms?: readonly PveScrollElevatedPlatform[];
  readonly campEncounter?: PveScrollCampEncounter;
  readonly holdoutSeconds?: number;
}

export interface PveScrollStageSpec {
  readonly missionId: CampaignMissionId;
  readonly stageWidth: number;
  readonly biomeTheme: PveScrollBiome;
  readonly beltPlane: PveBeltPlaneSpec;
  readonly zones: readonly PveScrollZoneDef[];
}
