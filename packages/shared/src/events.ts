import { z } from 'zod';
import type { LocalizedText } from './providers.js';
import type { ParticlePreset } from './sensory/events.js';

// ---------------------------------------------------------------------------
// Semantic Visual Shapes, Phases & Silhouettes (Entities & Zones)
// ---------------------------------------------------------------------------

export const VISUAL_SHAPES = ['circle', 'rect', 'beam', 'cone', 'column', 'polygon'] as const;
export type VisualShape = (typeof VISUAL_SHAPES)[number];
export const VisualShapeSchema = z.enum(VISUAL_SHAPES);

/** Vertical distance between an Overdrive field's center and its chosen surface. */
export const OVERDRIVE_BEACON_LIFT = 40;

/** The warning markers and their damaging shapes use the same ground anchor. */
export const MAGMA_GEYSER_GEOMETRY = {
  markerOffsetY: -12,
  columnOffsetY: -300,
  width: 96,
  height: 620,
} as const;
export const METEOR_IMPACT_GEOMETRY = { markerOffsetY: -10, blastRadius: 110 } as const;
export const METEOR_IMPACT_DEBRIS = [
  ['debris_stone', '#F59A5F', 5],
  ['flame', '#F98544', 2],
  ['smoke', '#736873', 3],
  ['shockwave', '#D39A73', 1],
] as const satisfies readonly (readonly [ParticlePreset, string, number])[];

/** Several non-electrical boss attacks also use the lightning column projectile. */
export function isThunderColumnTag(tag: string | null | undefined): boolean {
  return (
    tag === 'lightning_storm' ||
    tag === 'boss_strike' ||
    tag === 'lightning_rod' ||
    tag === 'thunder_overdrive' ||
    tag === 'audit_proof_overload'
  );
}

export const VISUAL_PHASES = ['telegraph', 'active', 'decay'] as const;
export type VisualPhase = (typeof VISUAL_PHASES)[number];
export const VisualPhaseSchema = z.enum(VISUAL_PHASES);

export const ENTITY_VISUAL_KINDS = [
  'generic',
  'anvil',
  'meteor',
  'lightning_bolt',
  'pinball_bumper',
  'karma_duck',
  'banana_peel',
  'bowling_ball',
  'supply_crate',
  'acid_flask',
  'rail_beam',
  'solar_beam',
  'boomerang',
  'frost_lance',
  'tesla_pylon',
  'petal_bomb',
  'vault_trap',
  'citrus_mortar',
  'thrown_weapon',
  'magma_geyser',
  'hazard_saw',
] as const;
export type EntityVisualKind = (typeof ENTITY_VISUAL_KINDS)[number];
export const EntityVisualKindSchema = z.enum(ENTITY_VISUAL_KINDS);

export const ZONE_VISUAL_KINDS = [
  'generic',
  'ice_sheet',
  'wind_tunnel',
  'trampoline_pad',
  'gravity_vortex',
  'acid_pool',
  'overdrive_beacon',
  'blossom_vortex',
  'magma_vent',
  'sticky_honey',
] as const;
export type ZoneVisualKind = (typeof ZONE_VISUAL_KINDS)[number];
export const ZoneVisualKindSchema = z.enum(ZONE_VISUAL_KINDS);

// ---------------------------------------------------------------------------
// Built-In Deterministic Dynamic Stage Random Events (6 Spectacles)
// ---------------------------------------------------------------------------

export const ARENA_EVENT_KINDS = [
  'meteor_shower',
  'lightning_storm',
  'supply_airlift',
  'hurricane_gale',
  'magma_geyser',
  'overdrive_surge',
] as const;
export type ArenaEventKind = (typeof ARENA_EVENT_KINDS)[number];
export const ArenaEventKindSchema = z.enum(ARENA_EVENT_KINDS);

export const MAX_ACTIVE_ARENA_EVENTS = 3;

export const PackedArenaEventSchema = z
  .object({
    id: z.string().min(1).max(64),
    kind: ArenaEventKindSchema,
    phase: VisualPhaseSchema,
    progress: z.number().finite().min(0).max(1),
    timeLeftSec: z.number().finite().nonnegative(),
    focusX: z.number().finite().optional(),
    focusY: z.number().finite().optional(),
    dirX: z.number().finite().min(-1).max(1).optional(),
  })
  .strict();

export type PackedArenaEvent = z.infer<typeof PackedArenaEventSchema>;

export interface ArenaEventDef {
  readonly id: ArenaEventKind;
  readonly name: LocalizedText;
  readonly subtitle: LocalizedText;
  readonly color: string;
  readonly accentColor: string;
  readonly emoji: string;
  readonly artPath: string;
  readonly telegraphSec: number;
  readonly activeSec: number;
}

export const ARENA_EVENT_CATALOG: readonly ArenaEventDef[] = [
  {
    id: 'meteor_shower',
    name: { en: 'Meteor Shower', 'zh-CN': '陨石天降' },
    subtitle: {
      en: 'Flaming meteors incoming — watch the bridges!',
      'zh-CN': '炽热陨石即将砸落，小心桥面坍塌！',
    },
    color: '#EF4444',
    accentColor: '#FB923C',
    emoji: '☄️',
    artPath: '/art/events/meteor_shower.webp',
    telegraphSec: 2.2,
    activeSec: 6.5,
  },
  {
    id: 'lightning_storm',
    name: { en: 'Thunderstorm Strike', 'zh-CN': '雷霆风暴' },
    subtitle: {
      en: 'Sky-to-floor lightning pillars locking on!',
      'zh-CN': '高压雷柱即将垂直劈落！',
    },
    color: '#38BDF8',
    accentColor: '#FACC15',
    emoji: '⚡',
    artPath: '/art/events/lightning_storm.webp',
    telegraphSec: 1.8,
    activeSec: 6.0,
  },
  {
    id: 'supply_airlift',
    name: { en: 'Supply Airlift', 'zh-CN': '空投补给' },
    subtitle: {
      en: 'Parachuting high-tier weapons dropping across stage!',
      'zh-CN': '高阶武器补给箱正乘降落伞空投全场！',
    },
    color: '#10B981',
    accentColor: '#F4C430',
    emoji: '📦',
    artPath: '/art/events/supply_airlift.webp',
    telegraphSec: 1.5,
    activeSec: 5.5,
  },
  {
    id: 'hurricane_gale',
    name: { en: 'Hurricane Gale', 'zh-CN': '飓风过境' },
    subtitle: {
      en: 'Howling crosswind tunnel sweeping every deck!',
      'zh-CN': '狂暴侧向飓风通道横扫全舞台！',
    },
    color: '#06B6D4',
    accentColor: '#E0F2FE',
    emoji: '🌪️',
    artPath: '/art/events/hurricane_gale.webp',
    telegraphSec: 2.0,
    activeSec: 7.5,
  },
  {
    id: 'magma_geyser',
    name: { en: 'Volcanic Geysers', 'zh-CN': '熔岩喷泉' },
    subtitle: {
      en: 'Floor vents superheating — high-altitude launch!',
      'zh-CN': '火山裂隙蓄压喷发，准备冲上云霄！',
    },
    color: '#EA580C',
    accentColor: '#FDE047',
    emoji: '🌋',
    artPath: '/art/events/magma_geyser.webp',
    telegraphSec: 2.0,
    activeSec: 5.0,
  },
  {
    id: 'overdrive_surge',
    name: { en: 'Overdrive Surge', 'zh-CN': '终极能量涌动' },
    subtitle: {
      en: 'Stand inside the beacon to supercharge Ultimate!',
      'zh-CN': '占领能量信标极速充能终极大招！',
    },
    color: '#A855F7',
    accentColor: '#F4C430',
    emoji: '✨',
    artPath: '/art/events/overdrive_surge.webp',
    telegraphSec: 1.5,
    activeSec: 7.5,
  },
] as const;

export const ARENA_EVENT_BY_ID: Readonly<Record<ArenaEventKind, ArenaEventDef>> =
  Object.fromEntries(ARENA_EVENT_CATALOG.map((ev) => [ev.id, ev])) as Record<
    ArenaEventKind,
    ArenaEventDef
  >;

export function getArenaEventDef(kind: ArenaEventKind): ArenaEventDef {
  return ARENA_EVENT_BY_ID[kind];
}
