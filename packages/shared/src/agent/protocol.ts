import { z } from 'zod';
import { CombatantTeamSchema } from '../campaign/types.js';
import {
  DAMAGE_PCT_MAX,
  DAMAGE_PCT_MIN,
  MAX_ACTIVE_COMBATANTS,
  MAX_PVE_HERO_STOCKS,
} from '../constants/combat.js';
import { MAX_ACTIVE_RULES, MAX_ZONES_PER_ROOM } from '../constants/modLimits.js';
import { ArenaEventKindSchema, MAX_ACTIVE_ARENA_EVENTS, ZoneVisualKindSchema } from '../events.js';
import { FighterIdSchema } from '../fighters.js';
import { MapIdSchema, MapPickupKindSchema } from '../maps/types.js';
import { MOD_HOOK_NAMES, PLAYER_MOD_KEYS } from '../mod-api/worldView.js';
import { GamePhaseSchema } from '../protocol/common.js';
import { MatchModeSchema, SafeEmojiSchema } from '../rules.js';
import { CalloutPresetIdSchema } from './callouts.js';
import {
  BOT_DIRECTIVE_MAX_RANGE_PX,
  BOT_DIRECTIVE_MIN_RANGE_PX,
  FocusTargetSlotSchema,
  MACRO_BURST_MAX_HOLD_TICKS,
  MACRO_BURST_MAX_TICKS,
  TacticalStanceSchema,
} from './directives.js';
import { PackedAgentPveContextSchema } from './pveContext.js';
import {
  AgentSlotSchema,
  MAX_AGENT_TURNS_PER_MATCH,
  ParticipantRoleSchema,
  ROOM_CODE_REGEX,
} from './roles.js';

// ---------------------------------------------------------------------------
// High-Frequency Scripted Frame Combo (`MACRO_BURST` <= 30 Expanded Ticks)
// ---------------------------------------------------------------------------

export const MacroBurstStepSchema = z
  .object({
    moveX: z.number().finite().min(-1).max(1),
    moveY: z.number().finite().min(-1).max(1),
    jump: z.boolean(),
    attack: z.boolean(),
    special: z.boolean(),
    shield: z.boolean(),
    downSkill: z.boolean().optional(),
    ultimate: z.boolean().optional(),
    throwItem: z.boolean().optional(),
    aimX: z.number().finite().min(-1).max(1).optional(),
    aimY: z.number().finite().min(-1).max(1).optional(),
    holdTicks: z.number().int().min(1).max(MACRO_BURST_MAX_HOLD_TICKS).optional(),
  })
  .strict();

export type MacroBurstStep = z.infer<typeof MacroBurstStepSchema>;

export const MacroBurstMessageSchema = z
  .object({
    type: z.literal('MACRO_BURST'),
    seq: z.number().int().nonnegative(),
    frames: z.array(MacroBurstStepSchema).min(1).max(MACRO_BURST_MAX_TICKS),
  })
  .strict()
  .superRefine((val, ctx) => {
    let totalTicks = 0;
    for (const step of val.frames) {
      totalTicks += step.holdTicks ?? 1;
    }
    if (totalTicks > MACRO_BURST_MAX_TICKS) {
      ctx.addIssue({
        code: 'custom',
        path: ['frames'],
        message: `MACRO_BURST expanded tick count (${totalTicks}) exceeds maximum ${MACRO_BURST_MAX_TICKS}`,
      });
    }
  });

export type MacroBurstMessage = z.infer<typeof MacroBurstMessageSchema>;

// ---------------------------------------------------------------------------
// Wake Reasons, Style Telemetry & Zero-Free-Text `AgentObservation`
// ---------------------------------------------------------------------------

export const AGENT_WAKE_REASONS = [
  'phase_changed',
  'tactical_checkpoint',
  'stock_lost',
  'ultimate_ready',
  'high_tier_item_spawned',
  'wish_phase_open',
  'pve_intermission',
  'dm_curse_window',
  'dm_threat_ready',
  'match_ended',
  'timeout',
] as const;

export type AgentWakeReason = (typeof AGENT_WAKE_REASONS)[number];
export const AgentWakeReasonSchema = z.enum(AGENT_WAKE_REASONS);

export const AGENT_AVAILABLE_ACTIONS = [
  'wait',
  'set_directive',
  'issue_maneuver',
  'emit_callout',
  'commit_sketch',
  'stream_ws_input',
  'submit_wish',
  'vote_evict',
  'select_map_node',
  'enter_map_node',
  'leave_town',
  'town_talk_npc',
  'town_order_meal',
  'town_accept_bounty',
  'town_claim_bounty',
  'town_buy_curio',
  'buy_shop_item',
  'allocate_stat_point',
  'equip_loadout',
  'pick_relic',
  'submit_crossroads_bargain',
  'advance_story',
  'skip_story',
  'next_chapter',
  'retry_chapter',
  'spawn_pack',
  'trigger_event',
  'boss_directive',
  'submit_curse_wish',
] as const;

export type AgentAvailableAction = (typeof AGENT_AVAILABLE_ACTIONS)[number];
export const AgentAvailableActionSchema = z.enum(AGENT_AVAILABLE_ACTIONS);

export const CombatantStyleTelemetrySchema = z
  .object({
    aerialRate: z.number().finite().min(0).max(1),
    aggressionScore: z.number().finite().min(0).max(1),
    itemPickups: z.number().int().nonnegative(),
    kosDealt: z.number().int().nonnegative(),
  })
  .strict();

export type CombatantStyleTelemetry = z.infer<typeof CombatantStyleTelemetrySchema>;

const RULE_ID_REGEX = /^[A-Za-z0-9_.:-]{1,64}$/;
const RULE_OWNER_SLOT_REGEX = /^(?:P[1-6]|BOSS|SYSTEM)$/;
const COMBATANT_SLOT_REGEX =
  /^(?:P[1-6]|ALLY_[1-9][0-9]?|BOSS_[1-9][0-9]?|MINIBOSS_[1-9][0-9]?|ELITE_[1-9][0-9]?|MINION_[1-9][0-9]?|ENEMY_[1-9][0-9]?|COURIER_[1-9][0-9]?)$/;

/**
 * Sanitized active-rule mechanic summary strictly excluding `wishText`,
 * `monkeyPawNote`, `title`, and `authorName` to block cross-player prompt injection.
 */
export const AgentRuleMechanicSummarySchema = z
  .object({
    ruleId: z.string().regex(RULE_ID_REGEX),
    ownerSlot: z.string().regex(RULE_OWNER_SLOT_REGEX),
    hookNames: z.array(z.enum(MOD_HOOK_NAMES)).max(MOD_HOOK_NAMES.length),
    modifiedKeys: z.array(z.enum(PLAYER_MOD_KEYS)).max(PLAYER_MOD_KEYS.length),
  })
  .strict();

export type AgentRuleMechanicSummary = z.infer<typeof AgentRuleMechanicSummarySchema>;

/**
 * Sanitized combatant view strictly excluding player nicknames.
 */
export const AgentCombatantViewSchema = z
  .object({
    slot: z.string().regex(COMBATANT_SLOT_REGEX),
    team: CombatantTeamSchema,
    fighterId: FighterIdSchema,
    stocks: z.number().int().min(0).max(MAX_PVE_HERO_STOCKS),
    damagePct: z.number().finite().min(DAMAGE_PCT_MIN).max(DAMAGE_PCT_MAX),
    hpRatio: z.number().finite().min(0).max(1).optional(),
    x: z.number().finite(),
    y: z.number().finite(),
    grounded: z.boolean(),
    ultimateReady: z.boolean(),
    heldItem: MapPickupKindSchema.nullable(),
    currentStance: TacticalStanceSchema.optional(),
    styleTelemetry: CombatantStyleTelemetrySchema.optional(),
    armorRatio: z.number().finite().min(0).max(1).optional(),
    armorBroken: z.boolean().optional(),
  })
  .strict();

export type AgentCombatantView = z.infer<typeof AgentCombatantViewSchema>;

export const AgentArenaMechanicsSchema = z
  .object({
    mapId: MapIdSchema,
    gravityX: z.number().finite(),
    gravityY: z.number().finite(),
    frictionMult: z.number().finite().positive(),
    bumpBorder: z.boolean(),
    suddenDeath: z.boolean(),
    collapseProgress: z.number().finite().min(0).max(1).optional(),
    activeEvents: z.array(ArenaEventKindSchema).max(MAX_ACTIVE_ARENA_EVENTS),
    activeZoneKinds: z.array(ZoneVisualKindSchema).max(MAX_ZONES_PER_ROOM),
  })
  .strict();

export type AgentArenaMechanics = z.infer<typeof AgentArenaMechanicsSchema>;

/**
 * Authoritative, 100% zero-cross-player-free-text observation payload returned by
 * `POST /api/agent/rooms/:code/wait`, `GET /api/agent/rooms/:code/status`, and MCP tools.
 */
export const AgentObservationSchema = z
  .object({
    roomCode: z.string().regex(ROOM_CODE_REGEX),
    matchMode: MatchModeSchema,
    phase: GamePhaseSchema,
    round: z.number().int().nonnegative(),
    totalRounds: z.number().int().positive(),
    tick: z.number().int().nonnegative(),
    phaseTimeLeftSec: z.number().finite().nonnegative(),
    mySlot: AgentSlotSchema,
    myRole: ParticipantRoleSchema,
    wakeReason: AgentWakeReasonSchema,
    matchEnded: z.boolean(),
    turnsRemaining: z.number().int().min(0).max(MAX_AGENT_TURNS_PER_MATCH),
    arenaMechanics: AgentArenaMechanicsSchema,
    activeRules: z.array(AgentRuleMechanicSummarySchema).max(MAX_ACTIVE_RULES),
    combatants: z.array(AgentCombatantViewSchema).max(MAX_ACTIVE_COMBATANTS),
    availableActions: z.array(AgentAvailableActionSchema).max(AGENT_AVAILABLE_ACTIONS.length),
    pveContext: PackedAgentPveContextSchema.optional(),
  })
  .strict();

export type AgentObservation = z.infer<typeof AgentObservationSchema>;

// ---------------------------------------------------------------------------
// Shared Directive Patch & Preset Callout Request Building Blocks
// ---------------------------------------------------------------------------

export const AgentDirectivePatchSchema = z
  .object({
    stance: TacticalStanceSchema.optional(),
    focusTargetSlot: FocusTargetSlotSchema.nullable().optional(),
    preferredRangePx: z
      .number()
      .finite()
      .min(BOT_DIRECTIVE_MIN_RANGE_PX)
      .max(BOT_DIRECTIVE_MAX_RANGE_PX)
      .optional(),
    aggression: z.number().finite().min(0).max(1).optional(),
    reserveUltimate: z.boolean().optional(),
  })
  .strict()
  .refine(
    (val) =>
      val.stance !== undefined ||
      val.focusTargetSlot !== undefined ||
      val.preferredRangePx !== undefined ||
      val.aggression !== undefined ||
      val.reserveUltimate !== undefined,
    { message: 'Directive update requires at least one tactical field' },
  );

export type AgentDirectivePatch = z.infer<typeof AgentDirectivePatchSchema>;
export const AgentDirectiveUpdateSchema = AgentDirectivePatchSchema;
export type AgentDirectiveUpdate = AgentDirectivePatch;

export const AgentCalloutRequestSchema = z
  .object({
    presetId: CalloutPresetIdSchema,
    emoji: SafeEmojiSchema.optional(),
  })
  .strict();

export type AgentCalloutRequest = z.infer<typeof AgentCalloutRequestSchema>;
