import { z } from 'zod';
import type { CampaignCycle } from './epochTypes.js';
import {
  PVE_KINGDOMS,
  PVE_KINGDOM_IDS,
  PveKingdomIdSchema,
  type PveKingdomDef,
  type PveKingdomId,
  type PveTownId,
} from './townTypes.js';
import type { CampaignMissionId } from './types.js';
import { PVE_WORLD_MAP_NODES_ACT5 } from './worldMapNodesAct5.js';
import { PVE_WORLD_MAP_NODES_EARLY } from './worldMapNodesEarly.js';
import { PVE_WORLD_MAP_NODES_LATE } from './worldMapNodesLate.js';
import { PVE_WORLD_MAP_NODES_MID } from './worldMapNodesMid.js';

export { PVE_KINGDOMS, PVE_KINGDOM_IDS, PveKingdomIdSchema, type PveKingdomDef, type PveKingdomId };

// ---------------------------------------------------------------------------
// Kingdom Overworld Map Graph (6 Realms: 20 Stages, 6 Towns, 3 Shops, 3 Crossroads, 10 Shrines)
// ---------------------------------------------------------------------------

export const PVE_WORLD_MAP_NODE_KINDS = ['stage', 'town', 'shop', 'crossroads', 'shrine'] as const;
export type PveWorldMapNodeKind = (typeof PVE_WORLD_MAP_NODE_KINDS)[number];
export const PveWorldMapNodeKindSchema = z.enum(PVE_WORLD_MAP_NODE_KINDS);

export const PVE_WORLD_MAP_NODE_IDS = [
  'node_ch1_keep',
  'node_town_oakhaven',
  'node_shop_keep',
  'node_ch1b_rapids',
  'node_ch2_canopy',
  'node_shrine_sprites',
  'node_crossroads_1',
  'node_ch3_citadel',
  'node_ch2b_siege',
  'node_town_frosthearth',
  'node_shop_highpeaks',
  'node_ch4_glacier',
  'node_crossroads_2',
  'node_town_sunspire',
  'node_ch2c_caravan',
  'node_shrine_caravan',
  'node_ch2d_mirage',
  'node_town_undercity',
  'node_ch5_foundry',
  'node_shrine_forge',
  'node_ch6_arcade',
  'node_shrine_archive',
  'node_town_brass',
  'node_ch3c_harbor',
  'node_shrine_harbor',
  'node_ch3b_crypt',
  'node_shop_citadel_gate',
  'node_town_cloister',
  'node_ch7_abyss',
  'node_shrine_mirror',
  'node_crossroads_3',
  'node_ch4a_gauntlet',
  'node_ch4b_tribunal',
  'node_ch8_colosseum',
  'node_shrine_ink_apprentice',
  'node_shrine_sky_relay',
  'node_shrine_tick_sanctuary',
  'node_shrine_twin_crucible',
  'node_ch17_chancellery',
  'node_ch18_six_bridges',
  'node_ch19_sanctuary',
  'node_ch20_dawn',
] as const;

export type PveWorldMapNodeId = (typeof PVE_WORLD_MAP_NODE_IDS)[number];
export const PveWorldMapNodeIdSchema = z.enum(PVE_WORLD_MAP_NODE_IDS);

export interface PveWorldMapNodeDef {
  readonly id: PveWorldMapNodeId;
  readonly kind: PveWorldMapNodeKind;
  readonly missionId?: CampaignMissionId;
  readonly townId?: PveTownId;
  readonly requiredCycle?: CampaignCycle;
  /** Normalized map X position (0..1) over world-map-kingdom.webp. */
  readonly x: number;
  /** Normalized map Y position (0..1) over world-map-kingdom.webp. */
  readonly y: number;
  readonly kingdom: PveKingdomId;
  readonly parentIds: readonly PveWorldMapNodeId[];
  readonly title: string;
  readonly titleZh: string;
  readonly subtitle: string;
  readonly subtitleZh: string;
}

export const PVE_WORLD_MAP_NODES: readonly PveWorldMapNodeDef[] = [
  ...PVE_WORLD_MAP_NODES_EARLY,
  ...PVE_WORLD_MAP_NODES_MID,
  ...PVE_WORLD_MAP_NODES_LATE,
  ...PVE_WORLD_MAP_NODES_ACT5,
];

export const PVE_WORLD_MAP_NODE_BY_ID: Readonly<Record<PveWorldMapNodeId, PveWorldMapNodeDef>> =
  Object.fromEntries(PVE_WORLD_MAP_NODES.map((n) => [n.id, n])) as Record<
    PveWorldMapNodeId,
    PveWorldMapNodeDef
  >;

export function getWorldMapNode(id: PveWorldMapNodeId): PveWorldMapNodeDef {
  return PVE_WORLD_MAP_NODE_BY_ID[id];
}

export function getInitialUnlockedMapNodeIds(): readonly PveWorldMapNodeId[] {
  return ['node_ch1_keep', 'node_town_oakhaven'];
}

export const PVE_SHOP_CONSUMABLE_PRICES = {
  potion_heal: 25,
  titan_tonic: 35,
} as const;
