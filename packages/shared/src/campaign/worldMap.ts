import { z } from 'zod';
import type { CampaignMissionId } from './types.js';
import { PVE_WORLD_MAP_NODES_EARLY } from './worldMapNodesEarly.js';
import { PVE_WORLD_MAP_NODES_LATE } from './worldMapNodesLate.js';

// ---------------------------------------------------------------------------
// Kingdom Overworld Map Graph (18 Main-Route Nodes + 4 Side-Quest Shrines)
// ---------------------------------------------------------------------------

export const PVE_KINGDOM_IDS = ['crownlands', 'highpeaks', 'ironcrypt', 'astralrealm'] as const;
export type PveKingdomId = (typeof PVE_KINGDOM_IDS)[number];
export const PveKingdomIdSchema = z.enum(PVE_KINGDOM_IDS);

export interface PveKingdomDef {
  readonly id: PveKingdomId;
  readonly name: string;
  readonly nameZh: string;
  readonly accentHex: string;
}

export const PVE_KINGDOMS: readonly PveKingdomDef[] = [
  {
    id: 'crownlands',
    name: 'Crownlands & Wilds',
    nameZh: '王冠领地与翡翠林',
    accentHex: '#22C55E',
  },
  { id: 'highpeaks', name: 'Storm & Siege Peaks', nameZh: '风暴攻城雪峰', accentHex: '#38BDF8' },
  {
    id: 'ironcrypt',
    name: 'Forge, Arcade & Crypts',
    nameZh: '熔炉街机与地窖',
    accentHex: '#F97316',
  },
  {
    id: 'astralrealm',
    name: 'Abyss & Astral Citadel',
    nameZh: '沉渊与星穹圣殿',
    accentHex: '#A855F7',
  },
] as const;

export const PVE_WORLD_MAP_NODE_KINDS = ['stage', 'shop', 'crossroads', 'shrine'] as const;
export type PveWorldMapNodeKind = (typeof PVE_WORLD_MAP_NODE_KINDS)[number];
export const PveWorldMapNodeKindSchema = z.enum(PVE_WORLD_MAP_NODE_KINDS);

export const PVE_WORLD_MAP_NODE_IDS = [
  'node_ch1_keep',
  'node_shop_keep',
  'node_ch1b_rapids',
  'node_ch2_canopy',
  'node_shrine_sprites',
  'node_crossroads_1',
  'node_ch3_citadel',
  'node_ch2b_siege',
  'node_shop_highpeaks',
  'node_ch4_glacier',
  'node_crossroads_2',
  'node_ch5_foundry',
  'node_shrine_forge',
  'node_ch6_arcade',
  'node_shrine_archive',
  'node_ch3b_crypt',
  'node_shop_citadel_gate',
  'node_ch7_abyss',
  'node_shrine_mirror',
  'node_crossroads_3',
  'node_ch4a_gauntlet',
  'node_ch8_colosseum',
] as const;

export type PveWorldMapNodeId = (typeof PVE_WORLD_MAP_NODE_IDS)[number];
export const PveWorldMapNodeIdSchema = z.enum(PVE_WORLD_MAP_NODE_IDS);

export interface PveWorldMapNodeDef {
  readonly id: PveWorldMapNodeId;
  readonly kind: PveWorldMapNodeKind;
  readonly missionId?: CampaignMissionId;
  /** Normalized map X position (0..1) over world-map-kingdom.jpg. */
  readonly x: number;
  /** Normalized map Y position (0..1) over world-map-kingdom.jpg. */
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
  ...PVE_WORLD_MAP_NODES_LATE,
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
  return ['node_ch1_keep'];
}

export const PVE_SHOP_CONSUMABLE_PRICES = {
  potion_heal: 25,
  titan_tonic: 35,
} as const;
