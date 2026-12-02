import { z } from 'zod';

// ---------------------------------------------------------------------------
// 12 Multi-Zone Arena Side-View Stages (5 Standard + 7 Large/Grand/Colossal)
// ---------------------------------------------------------------------------

export const MAP_IDS = [
  'crownhold_keep',
  'sky_citadel',
  'magma_foundry',
  'neon_arcade',
  'emerald_canopy',
  'frostpeak_glacier',
  'sunken_abyss',
  'astral_colosseum',
  'sunspire_bazaar',
  'clockwork_harbor',
  'whispering_bamboo',
  'obsidian_throne',
] as const;

export type MapId = (typeof MAP_IDS)[number];
export const MapIdSchema = z.enum(MAP_IDS);
export const DEFAULT_MAP_ID: MapId = 'crownhold_keep';

export const MAP_SIZE_TIERS = ['standard', 'large', 'grand', 'colossal'] as const;
export type MapSizeTier = (typeof MAP_SIZE_TIERS)[number];
export const MapSizeTierSchema = z.enum(MAP_SIZE_TIERS);

export const MAP_THEME_STYLES = [
  'keep',
  'citadel',
  'foundry',
  'arcade',
  'canopy',
  'glacier',
  'abyss',
  'astral',
] as const;
export type MapThemeStyle = (typeof MAP_THEME_STYLES)[number];
export const MapThemeStyleSchema = z.enum(MAP_THEME_STYLES);

export const MAP_COLLAPSE_PATTERNS = [
  'wings_inward',
  'archipelago_drift',
  'rising_inferno',
  'skyline_blackout',
  'mist_canopy_sweep',
  'root_to_crown',
  'sandstorm_encroach',
  'avalanche_crest',
  'abyssal_crush',
  'tidal_lockdown',
  'orbital_decay',
  'decree_annihilation',
] as const;
export type MapCollapsePattern = (typeof MAP_COLLAPSE_PATTERNS)[number];
export const MapCollapsePatternSchema = z.enum(MAP_COLLAPSE_PATTERNS);

export interface MapCollapseProfile {
  readonly pattern: MapCollapsePattern;
  readonly startSec: number;
  readonly durationSec: number;
  readonly finalHalfWidth: number;
  readonly finalTopY: number;
  readonly finalBottomY: number;
  readonly hazardHex: string;
}

/**
 * Legacy top-down map ID aliases mapped to their canonical arena side-view stage IDs
 * so old share URLs, saved decks, and configs never crash.
 */
export const LEGACY_MAP_ID_ALIASES = {
  porcelain_court: 'crownhold_keep',
  glacier_rink: 'sky_citadel',
  obsidian_foundry: 'magma_foundry',
  pinball_parlor: 'neon_arcade',
} as const satisfies Record<string, MapId>;

export const LEGACY_MAP_IDS = [
  'porcelain_court',
  'glacier_rink',
  'obsidian_foundry',
  'pinball_parlor',
] as const;

export type LegacyMapId = (typeof LEGACY_MAP_IDS)[number];
export const LegacyMapIdSchema = z.enum(LEGACY_MAP_IDS);

/**
 * Accepts canonical `MapId` or a known legacy alias in `LEGACY_MAP_ID_ALIASES`
 * and normalizes to the canonical `MapId`, while rejecting unknown map IDs.
 */
export const MapIdInputSchema = z
  .union([MapIdSchema, LegacyMapIdSchema])
  .transform((value): MapId => normalizeMapId(value));

const MAP_ID_SET: ReadonlySet<string> = new Set<string>(MAP_IDS);

export function isMapId(value: unknown): value is MapId {
  return typeof value === 'string' && MAP_ID_SET.has(value);
}

/**
 * Resolves canonical or legacy map IDs to a valid `MapId`, falling back to `DEFAULT_MAP_ID`.
 */
export function normalizeMapId(input: unknown): MapId {
  if (typeof input === 'string') {
    if (MAP_ID_SET.has(input)) {
      return input as MapId;
    }
    if (Object.prototype.hasOwnProperty.call(LEGACY_MAP_ID_ALIASES, input)) {
      return LEGACY_MAP_ID_ALIASES[input as LegacyMapId];
    }
  }
  return DEFAULT_MAP_ID;
}

// ---------------------------------------------------------------------------
// Side-View Platforms (Destructible & Static), Props, Blast Zones & Pickups
// ---------------------------------------------------------------------------

export const PLATFORM_KINDS = [
  'solid',
  'passthrough',
  'moving',
  'conveyor',
  'crumbling',
  'spring',
  'bumper',
  'breakable_floor',
  'breakable_wall',
] as const;

export type PlatformKind = (typeof PLATFORM_KINDS)[number];
export const PlatformKindSchema = z.enum(PLATFORM_KINDS);

export const PLATFORM_STATES = ['intact', 'cracked', 'broken', 'active'] as const;
export type PlatformState = (typeof PLATFORM_STATES)[number];
export const PlatformStateSchema = z.enum(PLATFORM_STATES);

export const PLATFORM_MATERIALS = ['stone', 'wood', 'steel', 'glass', 'crystal', 'earth'] as const;
export type PlatformMaterial = (typeof PLATFORM_MATERIALS)[number];
export const PlatformMaterialSchema = z.enum(PLATFORM_MATERIALS);

export const PLATFORM_STYLE_TAGS = [
  'bridge',
  'tower',
  'vault',
  'balcony',
  'catwalk',
  'island',
  'billboard',
  'rail',
  'arch',
  'deck',
  'ink_platform',
  'ink_wall',
  'ink_spring',
] as const;
export type PlatformStyleTag = (typeof PLATFORM_STYLE_TAGS)[number];

/**
 * Center-anchored side-view platform geometry (`+X` right, `+Y` down):
 * `left = x - w / 2`, `right = x + w / 2`, `top = y - h / 2`, `bottom = y + h / 2`.
 * `tilt` (radians) rotates symmetrically around `(x, y)` (used e.g. for seesaws).
 */
export const PackedPlatformSchema = z
  .object({
    id: z.string().min(1).max(64),
    x: z.number().finite(),
    y: z.number().finite(),
    w: z.number().finite().positive(),
    h: z.number().finite().positive(),
    kind: PlatformKindSchema,
    passThrough: z.boolean(),
    vx: z.number().finite(),
    vy: z.number().finite(),
    state: PlatformStateSchema,
    conveyorSpeed: z.number().finite().optional(),
    tilt: z.number().finite().optional(),
    hp: z.number().finite().nonnegative().optional(),
    maxHp: z.number().finite().positive().optional(),
    destructible: z.boolean().optional(),
    material: PlatformMaterialSchema.optional(),
    styleTag: z.string().min(1).max(32).optional(),
  })
  .strict();

export type PackedPlatform = z.infer<typeof PackedPlatformSchema>;

export const MAP_PROP_KINDS = [
  'crate',
  'barrel',
  'pillar',
  'crystal',
  'treasure_chest',
  'castle_gate',
  'catapult',
] as const;
export type MapPropKind = (typeof MAP_PROP_KINDS)[number];
export const MapPropKindSchema = z.enum(MAP_PROP_KINDS);

export const PROP_STATES = ['intact', 'cracked', 'ignited'] as const;
export type PropState = (typeof PROP_STATES)[number];
export const PropStateSchema = z.enum(PROP_STATES);

/**
 * Center-anchored destructible interactive stage prop (`+X` right, `+Y` down):
 * `left = x - w / 2`, `right = x + w / 2`, `top = y - h / 2`, `bottom = y + h / 2`.
 */
export const PackedPropSchema = z
  .object({
    id: z.string().min(1).max(64),
    kind: MapPropKindSchema,
    x: z.number().finite(),
    y: z.number().finite(),
    vx: z.number().finite(),
    vy: z.number().finite(),
    w: z.number().finite().positive(),
    h: z.number().finite().positive(),
    hp: z.number().finite().nonnegative(),
    maxHp: z.number().finite().positive(),
    state: PropStateSchema,
    fuseTicks: z.number().int().nonnegative().optional(),
    anchorId: z.string().min(1).max(64).optional(),
    corrupted: z.boolean().optional(),
    z: z.number().finite().optional(),
  })
  .strict();

export type PackedProp = z.infer<typeof PackedPropSchema>;

export const BlastZoneSchema = z
  .object({
    left: z.number().finite(),
    right: z.number().finite(),
    top: z.number().finite(),
    bottom: z.number().finite(),
  })
  .strict()
  .refine((bz) => bz.left < bz.right && bz.top < bz.bottom, {
    message: 'BlastZone must satisfy left < right and top < bottom',
  });

export type BlastZone = z.infer<typeof BlastZoneSchema>;

export const MAP_PICKUP_KINDS = [
  // Core 6
  'hammer',
  'bomb',
  'peach_heal',
  'star_orb',
  'slime_blaster',
  'spring_mine',
  // Expanded 7 (Melee, Beam, Elemental, Returning Throwable, Ultimate Consumable)
  'katana',
  'greatsword',
  'railgun',
  'frost_staff',
  'boomerang',
  'lightning_rod',
  'ult_core',
] as const;

export type MapPickupKind = (typeof MAP_PICKUP_KINDS)[number];
export const MapPickupKindSchema = z.enum(MAP_PICKUP_KINDS);

export interface MapCatalogEntry {
  readonly id: MapId;
  readonly name: string;
  readonly nameZh: string;
  readonly tagline: string;
  readonly taglineZh: string;
  readonly artPath: string;
  readonly sizeTier: MapSizeTier;
  readonly themeStyle: MapThemeStyle;
  readonly blastZone: BlastZone;
  /** Playable stage platform extents (used by spawns, recovery, arena events, minimap). */
  readonly playableBounds: BlastZone;
  /** Safe simulation coordinate clamp bounds (strictly wider than blastZone). */
  readonly worldBounds: BlastZone;
  /** Half-width of the central PvP/lobby spawn corridor (420 for standard maps). */
  readonly spawnCorridorHalfWidth: number;
  readonly cameraMinZoom: number;
  readonly cameraMaxZoom: number;
  readonly ambientTint: string;
  readonly accentHex: string;
  readonly deckHex: string;
  readonly hasLavaHazard: boolean;
  readonly defaultGravityY: number;
  readonly collapseProfile: MapCollapseProfile;
  readonly summaryKey: string;
  readonly featureSummary: string;
  readonly featureSummaryZh: string;
}
