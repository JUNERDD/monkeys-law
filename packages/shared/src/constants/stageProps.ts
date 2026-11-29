// ---------------------------------------------------------------------------
// Dynamic Stage Item Spawn Limits & Destructible Interactive Props (7)
// ---------------------------------------------------------------------------

export const STAGE_ITEM_SPAWN_MIN_SEC = 8;
export const STAGE_ITEM_SPAWN_MAX_SEC = 12;
export const STAGE_ITEM_MAX_ACTIVE = 6;
export const STAGE_ITEM_PICKUP_RADIUS = 30;
export const STAGE_ITEM_TTL_SEC = 16;

/** A defended beacon is centered above the hero spawn point on its chosen deck. */
export const PVE_BEACON_GEOMETRY = { spawnRadius: 22, lift: 16, radius: 170 } as const;

/** High-speed fighter slam threshold (px/s) that damages & shatters destructible scenery/props. */
export const WALL_SLAM_DESTRUCT_SPEED = 560;
export const WALL_SLAM_BASE_DAMAGE = 18;
export const PROP_RESPAWN_MIN_SEC = 14;
export const PROP_RESPAWN_MAX_SEC = 20;
export const STAGE_DESTRUCTIBLE_REBUILD_SEC = 18;

export const PROP_STATS = {
  crate: {
    w: 44,
    h: 44,
    hp: 24,
    material: 'wood',
    solid: true,
    dropGuaranteedItem: true,
    color: '#B45309',
    emoji: '📦',
  },
  barrel: {
    w: 40,
    h: 48,
    hp: 18,
    fuseTicks: 24,
    blastRadius: 195,
    blastDamage: 26,
    blastKb: 760,
    material: 'steel',
    solid: true,
    color: '#DC2626',
    emoji: '🛢️',
  },
  pillar: {
    w: 44,
    h: 128,
    hp: 48,
    material: 'stone',
    solid: true,
    blocksProjectiles: true,
    color: '#64748B',
    emoji: '🏛️',
  },
  crystal: {
    w: 38,
    h: 52,
    hp: 20,
    pulseRadius: 170,
    pulseKb: 580,
    healPct: 16,
    material: 'crystal',
    solid: true,
    color: '#06B6D4',
    emoji: '💎',
  },
  treasure_chest: {
    w: 54,
    h: 42,
    hp: 30,
    material: 'wood',
    solid: true,
    dropGuaranteedItem: true,
    color: '#D97706',
    emoji: '💰',
  },
  castle_gate: {
    w: 68,
    h: 164,
    hp: 140,
    material: 'wood',
    solid: true,
    blocksProjectiles: true,
    requiresHeavyBreak: true,
    color: '#78350F',
    emoji: '🚪',
  },
  catapult: {
    w: 96,
    h: 74,
    hp: 90,
    material: 'wood',
    solid: true,
    blocksProjectiles: false,
    color: '#92400E',
    emoji: '☄️',
  },
} as const;
