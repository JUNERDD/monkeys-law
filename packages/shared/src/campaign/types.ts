import { z } from 'zod';
import type { FighterId } from '../fighters.js';
import type { MapId } from '../maps/types.js';

// ---------------------------------------------------------------------------
// Combatant Factions, Roles & Enemy / Boss Archetype Identity
// ---------------------------------------------------------------------------

export const COMBATANT_TEAMS = ['ffa', 'heroes', 'enemies', 'neutral'] as const;
export type CombatantTeam = (typeof COMBATANT_TEAMS)[number];
export const CombatantTeamSchema = z.enum(COMBATANT_TEAMS);

export const COMBATANT_ROLES = [
  'hero',
  'ally',
  'minion',
  'elite',
  'miniboss',
  'boss',
  'courier',
] as const;
export type CombatantRole = (typeof COMBATANT_ROLES)[number];
export const CombatantRoleSchema = z.enum(COMBATANT_ROLES);

export const ENEMY_AI_STYLES = [
  'brawler',
  'skirmisher',
  'zoning',
  'juggernaut',
  'mimic_flee',
  'courier_flee',
  'boss_guardian',
  'boss_valkyrie',
  'boss_glitch',
  'boss_archon',
] as const;
export type EnemyAiStyle = (typeof ENEMY_AI_STYLES)[number];
export const EnemyAiStyleSchema = z.enum(ENEMY_AI_STYLES);

export const ENEMY_ARCHETYPE_IDS = [
  // 4 Core Minion / Elite Archetypes (pre-generated portraits)
  'ironpaw_raider',
  'vine_stalker',
  'frost_sentinel',
  'abyss_shade',
  // 4 2.5D Belt-Scroll Specialist Roles
  'bastion_knight',
  'bomb_goblin',
  'necromancer_adept',
  'siege_brute',
  // 3 Special Encounter Actors
  'treasure_mimic',
  'peach_courier',
  'dark_clone',
  // 8 Main Chapter Bosses (pre-generated portraits)
  'warden_crag',
  'thornveil',
  'zephyr_aeris',
  'cryovex',
  'cinder_ignis',
  'glitch_nine',
  'maelstrom',
  'archon_null',
] as const;
export type EnemyArchetypeId = (typeof ENEMY_ARCHETYPE_IDS)[number];
export const EnemyArchetypeIdSchema = z.enum(ENEMY_ARCHETYPE_IDS);

export interface EnemyArchetypeDef {
  readonly id: EnemyArchetypeId;
  readonly baseFighterId: FighterId;
  readonly defaultRole: CombatantRole;
  readonly name: string;
  readonly nameZh: string;
  readonly title: string;
  readonly titleZh: string;
  readonly baseHp: number;
  readonly scale: number;
  readonly weightMult: number;
  readonly damageMult: number;
  readonly aiStyle: EnemyAiStyle;
  readonly portraitPath: string;
  readonly primaryColor: string;
  readonly accentColor: string;
  readonly bossPhases: 1 | 2 | 3;
}

// ---------------------------------------------------------------------------
// Story Dialogue Line Schema (Shared Across Campaign & Protocol)
// ---------------------------------------------------------------------------

export const StoryDialogueLineSchema = z
  .object({
    speaker: z.string().min(1).max(48),
    speakerZh: z.string().min(1).max(48),
    portraitId: z.string().min(1).max(64),
    text: z.string().min(1).max(240),
    textZh: z.string().min(1).max(240),
    audioClipId: z.string().min(1).max(64).optional(),
  })
  .strict();

export type StoryDialogueLine = z.infer<typeof StoryDialogueLineSchema>;

// ---------------------------------------------------------------------------
// Campaign Mission IDs, Encounter Kinds, Relics & Easter Eggs
// ---------------------------------------------------------------------------

export const MAIN_CHAPTER_IDS = [
  'ch1_crownhold_keep',
  'ch_1b_river_rapids',
  'ch2_emerald_canopy',
  'ch3_sky_citadel',
  'ch_2b_goblin_siege',
  'ch4_frostpeak_glacier',
  'ch_2c_sunspire_caravan',
  'ch_2d_mirage_citadel',
  'ch5_magma_foundry',
  'ch6_neon_arcade',
  'ch_3c_clockwork_docks',
  'ch_3b_necromancer_crypt',
  'ch7_sunken_abyss',
  'ch_4a_astral_gauntlet',
  'ch_4b_obsidian_tribunal',
  'ch8_astral_colosseum',
] as const;
export type MainChapterId = (typeof MAIN_CHAPTER_IDS)[number];
export const MainChapterIdSchema = z.enum(MAIN_CHAPTER_IDS);

export const SIDE_QUEST_IDS = [
  'sq_monkey_archive',
  'sq_forge_trials',
  'sq_sprite_sanctuary',
  'sq_shadow_mirror',
  'sq_caravan_escort',
  'sq_harbor_automaton',
] as const;
export type SideQuestId = (typeof SIDE_QUEST_IDS)[number];
export const SideQuestIdSchema = z.enum(SIDE_QUEST_IDS);

export const CAMPAIGN_MISSION_IDS = [...MAIN_CHAPTER_IDS, ...SIDE_QUEST_IDS] as const;
export type CampaignMissionId = (typeof CAMPAIGN_MISSION_IDS)[number];
export const CampaignMissionIdSchema = z.enum(CAMPAIGN_MISSION_IDS);
export const DEFAULT_CAMPAIGN_MISSION_ID: CampaignMissionId = 'ch1_crownhold_keep';
export const DEFAULT_SIDE_QUEST_ID: SideQuestId = 'sq_monkey_archive';

export const PVE_ENCOUNTER_KINDS = [
  'elimination',
  'crystal_purge',
  'beacon_holdout',
  'mimic_hunt',
  'vanguard_miniboss',
  'mirror_duel',
  'boss_battle',
] as const;
export type PveEncounterKind = (typeof PVE_ENCOUNTER_KINDS)[number];
export const PveEncounterKindSchema = z.enum(PVE_ENCOUNTER_KINDS);

export const STANDARD_RELIC_IDS = [
  'relic_titan_heart',
  'relic_vamp_fang',
  'relic_volt_tempo',
  'relic_iron_guard',
  'relic_crit_edge',
  'relic_sky_feather',
  'relic_item_smith',
  'relic_revive_spark',
] as const;
export type StandardRelicId = (typeof STANDARD_RELIC_IDS)[number];

export const LEGENDARY_RELIC_IDS = [
  'relic_canopy_grace',
  'relic_molten_edge',
  'relic_paw_blessing',
  'relic_astral_aegis',
  'relic_sunspire_compass',
  'relic_brass_chronometer',
] as const;
export type LegendaryRelicId = (typeof LEGENDARY_RELIC_IDS)[number];

export const CAMPAIGN_RELIC_IDS = [...STANDARD_RELIC_IDS, ...LEGENDARY_RELIC_IDS] as const;
export type CampaignRelicId = (typeof CAMPAIGN_RELIC_IDS)[number];
export const CampaignRelicIdSchema = z.enum(CAMPAIGN_RELIC_IDS);

export interface CampaignRelicModifiers {
  readonly extraStocks?: number;
  readonly healOnKoPct?: number;
  readonly speedMult?: number;
  readonly ultChargeMult?: number;
  readonly knockbackTakenMult?: number;
  readonly shieldRegenMult?: number;
  readonly damageDealtMult?: number;
  readonly weaponAndSmashDamageMult?: number;
  readonly jumpMult?: number;
  readonly upSpecialCooldownMult?: number;
  readonly weaponBonusUses?: number;
  readonly reviveTimeMult?: number;
  readonly reviveDamageReductionPct?: number;
  readonly healingMult?: number;
}

export interface CampaignRelicDef {
  readonly id: CampaignRelicId;
  readonly rarity: 'standard' | 'legendary';
  readonly iconEmoji: string;
  readonly accentHex: string;
  readonly name: string;
  readonly nameZh: string;
  readonly description: string;
  readonly descriptionZh: string;
  readonly sourceSideQuestId?: SideQuestId;
  readonly modifiers: CampaignRelicModifiers;
}

export interface SquadRelicBonuses {
  readonly extraStocks: number;
  readonly healOnKoPct: number;
  readonly speedMult: number;
  readonly ultChargeMult: number;
  readonly knockbackTakenMult: number;
  readonly shieldRegenMult: number;
  readonly damageDealtMult: number;
  readonly weaponAndSmashDamageMult: number;
  readonly jumpMult: number;
  readonly upSpecialCooldownMult: number;
  readonly weaponBonusUses: number;
  readonly reviveTimeMult: number;
  readonly reviveDamageReductionPct: number;
  readonly healingMult: number;
}

export const EASTER_EGG_IDS = [
  'easter_golden_paw',
  'easter_arcade_ghost',
  'easter_referee_tearoom',
  'easter_mercy_courier',
  'easter_oracle_prophecy',
  'easter_true_ending',
] as const;
export type EasterEggId = (typeof EASTER_EGG_IDS)[number];
export const EasterEggIdSchema = z.enum(EASTER_EGG_IDS);

export interface EasterEggDef {
  readonly id: EasterEggId;
  readonly name: string;
  readonly nameZh: string;
  readonly hint: string;
  readonly hintZh: string;
  readonly lore: string;
  readonly loreZh: string;
  readonly iconEmoji: string;
  readonly mapIds: readonly MapId[];
  readonly rewardSummary: string;
  readonly rewardSummaryZh: string;
}

export interface PveWaveSpawnEntry {
  readonly archetypeId: EnemyArchetypeId;
  readonly role: CombatantRole;
  readonly count: number;
  readonly side?: -1 | 0 | 1;
  readonly delaySec?: number;
}

export interface PveWaveDef {
  readonly waveIndex: number;
  readonly kind: PveEncounterKind;
  readonly label: string;
  readonly labelZh: string;
  readonly spawns: readonly PveWaveSpawnEntry[];
  readonly objectiveTarget: number;
  readonly durationSec?: number;
  readonly spawnMercyCourier?: boolean;
  readonly triggerBossMutator?: boolean;
  readonly mutatorCount?: number;
  readonly weaponRain?: boolean;
  readonly mirrorHeroSquad?: boolean;
  readonly introDialogue?: readonly StoryDialogueLine[];
}

export const PVE_SIDE_OBJECTIVE_KINDS = [
  'crystal_speed',
  'beacon_integrity',
  'no_stock_loss',
  'mimic_ko',
  'holdout_with_rule',
  'squad_stock_limit',
] as const;
export type PveSideObjectiveKind = (typeof PVE_SIDE_OBJECTIVE_KINDS)[number];

export interface PveSideObjectiveDef {
  readonly id: string;
  readonly kind: PveSideObjectiveKind;
  readonly waveIndex: number;
  readonly title: string;
  readonly titleZh: string;
  readonly description: string;
  readonly descriptionZh: string;
  readonly target: number;
  readonly timeLimitSec?: number;
  readonly bonusUltCharge: number;
}

export interface CampaignMissionDef {
  readonly id: CampaignMissionId;
  readonly isSideQuest: boolean;
  readonly chapterNumber: number; // 1..16 for main chapters, 0 for side quests
  readonly title: string;
  readonly titleZh: string;
  readonly subtitle: string;
  readonly subtitleZh: string;
  readonly estimatedMinutes: number;
  readonly mapId: MapId;
  readonly bossId: EnemyArchetypeId;
  readonly waves: readonly PveWaveDef[];
  readonly sideObjective?: PveSideObjectiveDef;
  readonly easterEggIds: readonly EasterEggId[];
  readonly unlocksSideQuestId?: SideQuestId;
  readonly guaranteedRelicId?: CampaignRelicId;
  readonly nextChapterId?: MainChapterId | null;
  readonly mutatorOnBossEnrage?: boolean;
  readonly storyBriefing: readonly StoryDialogueLine[];
  readonly bossIntroDialogue: readonly StoryDialogueLine[];
  readonly bossEnrageDialogue: readonly StoryDialogueLine[];
  readonly bossPhase3Dialogue?: readonly StoryDialogueLine[];
  readonly awakenedPhase3Dialogue?: readonly StoryDialogueLine[];
  readonly chapterClearDialogue: readonly StoryDialogueLine[];
  readonly trueEndingDialogue?: readonly StoryDialogueLine[];
}
