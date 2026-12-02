import { z } from 'zod';
import type { CombatantRole, EnemyArchetypeId } from '../campaign/types.js';
import { WISH_TEXT_MAX_LEN } from '../constants/modLimits.js';
import type { ArenaEventKind } from '../events.js';
import {
  hasOnlyKnownKeys,
  isFiniteInRange,
  isInSet,
  isIntInRange,
  isNonNegNum,
  isPlainRecord,
} from '../protocol/fastPrimitives.js';
import { HERO_SLOT_REGEX, HeroSlotSchema } from './roles.js';

// ---------------------------------------------------------------------------
// PvE Dungeon Master Economy Constants, Spawn Packs, Arena Events & Actions
// ---------------------------------------------------------------------------

export const DM_THREAT_CONSTANTS = {
  maxThreat: 100,
  waveBaseThreat: 30,
  waveStepThreat: 10,
  regenPerSec: 3.0,
  eventCooldownSec: 18,
  eventCooldownTicks: 540,
  bossDirectiveCost: 10,
  bossDirectiveCooldownSec: 5,
  bossDirectiveCooldownTicks: 150,
  curseWindowSec: 12,
  curseWindowTicks: 360,
  minActionableThreat: 22,
} as const;

export const PVE_AGENT_INTERMISSION_DURATIONS = {
  WORLD_MAP: 20,
  PVE_TOWN: 25,
  PVE_CROSSROADS: 25,
  STORY_BRIEFING: 10,
  CHAPTER_COMPLETE: 20,
} as const;

export const DM_SPAWN_PACK_IDS = [
  'shield_wall',
  'sniper_crossfire',
  'barrel_saboteurs',
  'shadow_stalkers',
] as const;

export type DmSpawnPackId = (typeof DM_SPAWN_PACK_IDS)[number];
export const DmSpawnPackIdSchema = z.enum(DM_SPAWN_PACK_IDS);

export interface DmSpawnPackMember {
  readonly archetypeId: EnemyArchetypeId;
  readonly role: CombatantRole;
  readonly count: number;
}

export interface DmSpawnPackDef {
  readonly id: DmSpawnPackId;
  readonly en: string;
  readonly zhCN: string;
  readonly cost: number;
  readonly cooldownSec: number;
  readonly cooldownTicks: number;
  readonly members: readonly DmSpawnPackMember[];
}

export const DM_SPAWN_PACK_CATALOG: readonly DmSpawnPackDef[] = [
  {
    id: 'shield_wall',
    en: 'Bastion Shield Wall',
    zhCN: '铁壁盾阵',
    cost: 28,
    cooldownSec: 14,
    cooldownTicks: 420,
    members: [
      { archetypeId: 'bastion_knight', role: 'elite', count: 1 },
      { archetypeId: 'ironpaw_raider', role: 'minion', count: 2 },
    ],
  },
  {
    id: 'sniper_crossfire',
    en: 'Prism Crossfire',
    zhCN: '棱晶远程齐射',
    cost: 34,
    cooldownSec: 16,
    cooldownTicks: 480,
    members: [
      { archetypeId: 'frost_sentinel', role: 'elite', count: 1 },
      { archetypeId: 'necromancer_adept', role: 'elite', count: 1 },
    ],
  },
  {
    id: 'barrel_saboteurs',
    en: 'Powder Keg Saboteurs',
    zhCN: '爆弹工兵队',
    cost: 22,
    cooldownSec: 12,
    cooldownTicks: 360,
    members: [
      { archetypeId: 'bomb_goblin', role: 'minion', count: 2 },
      { archetypeId: 'cinder_boiler_guard', role: 'elite', count: 1 },
    ],
  },
  {
    id: 'shadow_stalkers',
    en: 'Abyssal Stalkers',
    zhCN: '深渊暗影突袭',
    cost: 45,
    cooldownSec: 20,
    cooldownTicks: 600,
    members: [
      { archetypeId: 'abyss_shade', role: 'elite', count: 2 },
      { archetypeId: 'sky_relay_interceptor', role: 'elite', count: 1 },
    ],
  },
] as const;

export const DM_SPAWN_PACK_BY_ID: Readonly<Record<DmSpawnPackId, DmSpawnPackDef>> =
  Object.fromEntries(DM_SPAWN_PACK_CATALOG.map((pack) => [pack.id, pack])) as Record<
    DmSpawnPackId,
    DmSpawnPackDef
  >;

export function getDmSpawnPack(id: DmSpawnPackId): DmSpawnPackDef {
  return DM_SPAWN_PACK_BY_ID[id];
}

export const DM_ARENA_EVENT_KINDS = [
  'meteor_shower',
  'lightning_storm',
  'hurricane_gale',
  'magma_geyser',
] as const satisfies readonly ArenaEventKind[];

export type DmArenaEventKind = (typeof DM_ARENA_EVENT_KINDS)[number];
export const DmArenaEventKindSchema = z.enum(DM_ARENA_EVENT_KINDS);

export const DM_ARENA_EVENT_COSTS: Readonly<Record<DmArenaEventKind, number>> = {
  meteor_shower: 42,
  lightning_storm: 38,
  hurricane_gale: 40,
  magma_geyser: 50,
};

export const DM_BOSS_AGGRESSIONS = ['measured', 'relentless', 'zoning', 'execute_low_hp'] as const;
export type DmBossAggression = (typeof DM_BOSS_AGGRESSIONS)[number];
export const DmBossAggressionSchema = z.enum(DM_BOSS_AGGRESSIONS);

export const DM_MATCH_OUTCOMES = ['ongoing', 'heroes_victory', 'dm_victory'] as const;
export type DmMatchOutcome = (typeof DM_MATCH_OUTCOMES)[number];
export const DmMatchOutcomeSchema = z.enum(DM_MATCH_OUTCOMES);

export const PveDmActionSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('spawn_pack'),
      packId: DmSpawnPackIdSchema,
      side: z.union([z.literal(-1), z.literal(0), z.literal(1)]).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('trigger_event'),
      eventKind: DmArenaEventKindSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('boss_directive'),
      focusHeroSlot: HeroSlotSchema.nullable(),
      aggression: DmBossAggressionSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('submit_curse_wish'),
      wishText: z.string().min(1).max(WISH_TEXT_MAX_LEN),
      epoch: z.string().min(1).max(96).optional(),
    })
    .strict(),
]);

export type PveDmAction = z.infer<typeof PveDmActionSchema>;

/**
 * Zero-free-text spectator summary packed into `PackedPveState.dmState`.
 */
export const PackedPveDmSummarySchema = z
  .object({
    active: z.boolean(),
    threat: z.number().finite().min(0).max(DM_THREAT_CONSTANTS.maxThreat),
    maxThreat: z.number().int().positive().max(DM_THREAT_CONSTANTS.maxThreat),
    eventCooldownSec: z.number().finite().nonnegative(),
    curseWindowRemainingSec: z.number().finite().nonnegative(),
    curseUsedThisChapter: z.boolean(),
    bossFocusSlot: HeroSlotSchema.nullable(),
    bossAggression: DmBossAggressionSchema.nullable(),
    matchOutcome: DmMatchOutcomeSchema,
  })
  .strict();

export type PackedPveDmSummary = z.infer<typeof PackedPveDmSummarySchema>;

const DM_BOSS_AGGRESSION_SET = new Set<string>(DM_BOSS_AGGRESSIONS);
const DM_MATCH_OUTCOME_SET = new Set<string>(DM_MATCH_OUTCOMES);

/**
 * Allocation-light structural validator for `PackedPveDmSummary` inside 30Hz snapshots.
 * Maintains 100% parity with `PackedPveDmSummarySchema.strict()`.
 */
export function isValidFastPveDmSummary(val: unknown): val is PackedPveDmSummary {
  if (!isPlainRecord(val)) return false;
  return (
    typeof val.active === 'boolean' &&
    isFiniteInRange(val.threat, 0, DM_THREAT_CONSTANTS.maxThreat) &&
    isIntInRange(val.maxThreat, 1, DM_THREAT_CONSTANTS.maxThreat) &&
    isNonNegNum(val.eventCooldownSec) &&
    isNonNegNum(val.curseWindowRemainingSec) &&
    typeof val.curseUsedThisChapter === 'boolean' &&
    (val.bossFocusSlot === null ||
      (typeof val.bossFocusSlot === 'string' && HERO_SLOT_REGEX.test(val.bossFocusSlot))) &&
    (val.bossAggression === null || isInSet(val.bossAggression, DM_BOSS_AGGRESSION_SET)) &&
    isInSet(val.matchOutcome, DM_MATCH_OUTCOME_SET) &&
    hasOnlyKnownKeys(val, 9)
  );
}
