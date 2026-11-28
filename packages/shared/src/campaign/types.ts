import { z } from 'zod';
import type { ChallengerFighterId, FighterId } from '../fightersCore.js';
import type { MapId } from '../maps/types.js';
import type { EnemyVisualRigSpec } from './enemyVisualRigTypes.js';
import type { BlindSpotFlagId, CampaignCycle, SovereignSealId } from './epochTypes.js';
import type { CampaignRelicId, EasterEggId } from './relicAndSecretTypes.js';
import type { StoryDialogueLine } from './stageBeatTypes.js';

export * from './epochTypes.js';
export * from './stageBeatTypes.js';
export * from './walkableTownTypes.js';
export * from './enemyVisualRigTypes.js';
export * from './relicAndSecretTypes.js';

// ---------------------------------------------------------------------------
// Combatant Factions, Roles & 31 Enemy / Boss Archetype Identities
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
  'ironpaw_raider',
  'vine_stalker',
  'frost_sentinel',
  'abyss_shade',
  'bastion_knight',
  'bomb_goblin',
  'necromancer_adept',
  'siege_brute',
  'treasure_mimic',
  'peach_courier',
  'dark_clone',
  'crypt_thrall',
  'foundry_riveter',
  'pixel_drone',
  'cinder_boiler_guard',
  'sky_relay_interceptor',
  'chancellery_bailiff',
  'warden_crag',
  'thornveil',
  'zephyr_aeris',
  'cryovex',
  'cinder_ignis',
  'glitch_nine',
  'maelstrom',
  'archon_null',
  'brigand_weld',
  'mirage_siren',
  'dune_sultan',
  'arch_auditor',
  'justiciar_vow',
  'censor_vellum',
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
  readonly visualRig: EnemyVisualRigSpec;
}

// ---------------------------------------------------------------------------
// Campaign Mission IDs (20 Main + 10 Side Quests), Waves & Mission Contracts
// ---------------------------------------------------------------------------

export const NG1_MAIN_CHAPTER_IDS = [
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
export type Ng1MainChapterId = (typeof NG1_MAIN_CHAPTER_IDS)[number];

export const ACT5_CHAPTER_IDS = [
  'ch17_shattered_chancellery',
  'ch18_six_realm_bridge',
  'ch19_twenty_tick_sanctuary',
  'ch20_unwritten_dawn',
] as const;
export type Act5ChapterId = (typeof ACT5_CHAPTER_IDS)[number];

export const MAIN_CHAPTER_IDS = [...NG1_MAIN_CHAPTER_IDS, ...ACT5_CHAPTER_IDS] as const;
export type MainChapterId = (typeof MAIN_CHAPTER_IDS)[number];
export const MainChapterIdSchema = z.enum(MAIN_CHAPTER_IDS);

export const NG1_SIDE_QUEST_IDS = [
  'sq_monkey_archive',
  'sq_forge_trials',
  'sq_sprite_sanctuary',
  'sq_shadow_mirror',
  'sq_caravan_escort',
  'sq_harbor_automaton',
] as const;
export type Ng1SideQuestId = (typeof NG1_SIDE_QUEST_IDS)[number];

export const CYCLE2_SIDE_QUEST_IDS = [
  'sq2_ink_apprentice',
  'sq2_sky_relay',
  'sq2_tick_sanctuary',
  'sq2_twin_crucible',
] as const;
export type Cycle2SideQuestId = (typeof CYCLE2_SIDE_QUEST_IDS)[number];

export const SIDE_QUEST_IDS = [...NG1_SIDE_QUEST_IDS, ...CYCLE2_SIDE_QUEST_IDS] as const;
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

export interface CampaignMissionCycle2Override {
  readonly title?: string;
  readonly titleZh?: string;
  readonly subtitle?: string;
  readonly subtitleZh?: string;
  readonly bossId?: EnemyArchetypeId;
  readonly allyArchetypeId?: EnemyArchetypeId;
  readonly storyBriefing?: readonly StoryDialogueLine[];
  readonly bossIntroDialogue?: readonly StoryDialogueLine[];
  readonly bossEnrageDialogue?: readonly StoryDialogueLine[];
  readonly bossPhase3Dialogue?: readonly StoryDialogueLine[];
  readonly awakenedPhase3Dialogue?: readonly StoryDialogueLine[];
  readonly chapterClearDialogue?: readonly StoryDialogueLine[];
  readonly trueEndingDialogue?: readonly StoryDialogueLine[];
  readonly grantsSealId?: SovereignSealId;
  readonly grantsBlindSpotFlag?: BlindSpotFlagId;
  readonly unlocksChallengerId?: ChallengerFighterId;
  readonly awakensFighterIds?: readonly FighterId[];
}

export interface CampaignMissionDef {
  readonly id: CampaignMissionId;
  readonly isSideQuest: boolean;
  readonly chapterNumber: number; // 1..20 for main chapters, 0 for side quests
  readonly title: string;
  readonly titleZh: string;
  readonly subtitle: string;
  readonly subtitleZh: string;
  readonly estimatedMinutes: number;
  readonly mapId: MapId;
  readonly bossId: EnemyArchetypeId;
  readonly allyArchetypeId?: EnemyArchetypeId;
  readonly requiredCycle?: CampaignCycle;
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
  readonly cycle2Override?: CampaignMissionCycle2Override;
}
