import { z } from 'zod';

// ---------------------------------------------------------------------------
// 30Hz Autopilot Tactical Directives, One-Shot Maneuvers & Override Timings
// ---------------------------------------------------------------------------

export const TACTICAL_STANCES = [
  'balanced',
  'rushdown',
  'keepaway',
  'edgeguard',
  'item_control',
  'protect_ally',
  'objective_focus',
] as const;

export type TacticalStance = (typeof TACTICAL_STANCES)[number];
export const TacticalStanceSchema = z.enum(TACTICAL_STANCES);

export const AGENT_MANEUVERS = [
  'trigger_ultimate',
  'throw_held_item',
  'heavy_smash_punish',
  'disengage_to_center',
  'revive_ally_now',
] as const;

export type AgentManeuver = (typeof AGENT_MANEUVERS)[number];
export const AgentManeuverSchema = z.enum(AGENT_MANEUVERS);

/** 1.5s @ 30Hz manual `/ws` override backoff before 30Hz autopilot resumes. */
export const MANUAL_OVERRIDE_BACKOFF_TICKS = 45;
/** 1.0s @ 30Hz hard cap on total expanded ticks inside a single `MACRO_BURST`. */
export const MACRO_BURST_MAX_TICKS = 30;
/** Per-step hold tick ceiling inside `MacroBurstStepSchema`. */
export const MACRO_BURST_MAX_HOLD_TICKS = 15;
/** 1.0s @ 30Hz expiration window for queued one-shot `AGENT_MANEUVERS`. */
export const MANEUVER_TTL_TICKS = 30;
/** 0.2s @ 30Hz idle manual threshold before hybrid off-stage emergency recovery triggers. */
export const EMERGENCY_RECOVERY_IDLE_TICKS = 6;
/** 2.0s @ 30Hz per-participant cooldown for preset speech-bubble callouts. */
export const CALLOUT_COOLDOWN_TICKS = 60;

export const BOT_DIRECTIVE_MIN_RANGE_PX = 60;
export const BOT_DIRECTIVE_MAX_RANGE_PX = 360;
export const BOT_DIRECTIVE_DEFAULT_RANGE_PX = 160;
export const BOT_DIRECTIVE_DEFAULT_AGGRESSION = 0.5;

export const FOCUS_TARGET_SLOT_REGEX = /^(?:P[1-6]|boss)$/;
export const FocusTargetSlotSchema = z.string().regex(FOCUS_TARGET_SLOT_REGEX);
export type FocusTargetSlot = z.infer<typeof FocusTargetSlotSchema>;

export const BotTacticalDirectiveSchema = z
  .object({
    stance: TacticalStanceSchema,
    focusTargetSlot: FocusTargetSlotSchema.nullable(),
    preferredRangePx: z
      .number()
      .finite()
      .min(BOT_DIRECTIVE_MIN_RANGE_PX)
      .max(BOT_DIRECTIVE_MAX_RANGE_PX),
    aggression: z.number().finite().min(0).max(1),
    reserveUltimate: z.boolean(),
    updatedAtTick: z.number().int().nonnegative(),
  })
  .strict();

export type BotTacticalDirective = z.infer<typeof BotTacticalDirectiveSchema>;

/**
 * Creates a deterministic balanced default tactical directive anchored at `updatedAtTick`.
 */
export function createDefaultBotTacticalDirective(updatedAtTick = 0): BotTacticalDirective {
  const safeTick =
    Number.isFinite(updatedAtTick) && updatedAtTick > 0 ? Math.trunc(updatedAtTick) : 0;
  return {
    stance: 'balanced',
    focusTargetSlot: null,
    preferredRangePx: BOT_DIRECTIVE_DEFAULT_RANGE_PX,
    aggression: BOT_DIRECTIVE_DEFAULT_AGGRESSION,
    reserveUltimate: false,
    updatedAtTick: safeTick,
  };
}
