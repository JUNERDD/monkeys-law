import { clamp } from '../prng.js';
import { TICK_RATE } from './simulation.js';

// ---------------------------------------------------------------------------
// Players, Stocks, Sudden Death, Damage % Knockback & Combat Kit
// ---------------------------------------------------------------------------

export const MAX_PLAYERS = 6;
/** Maximum simultaneous active combatants in world.players (up to 6 heroes + up to 10 PvE enemies/bosses/couriers). */
export const MAX_ACTIVE_COMBATANTS = 16;
export const MIN_COMBATANTS = 2;
export const DEFAULT_BOT_FILL_COUNT = 4;
export const DEFAULT_TOTAL_ROUNDS = 5;
export const MIN_TOTAL_ROUNDS = 1;
export const MAX_TOTAL_ROUNDS = 10;
export const PLAYER_NAME_MAX_LEN = 24;

/** The half-depth of solid belt cover and the reach of melee across lanes. */
export const BELT_MELEE_Z_TOLERANCE = 44;

/** Maximum belt depth separation for an area hit, including beams and blast radii. */
export const BELT_AOE_Z_TOLERANCE = 85;

export const DEFAULT_ROUND_STOCKS = 3;
export const MIN_ROUND_STOCKS = 1;
export const MAX_ROUND_STOCKS = 5;
/** Upper stock cap for PvE heroes after difficulty bonus (+1) and persistent squad relics (+2). */
export const MAX_PVE_HERO_STOCKS = 8;
export const SUDDEN_DEATH_DAMAGE_PCT = 150;
export const SUDDEN_DEATH_DURATION_SEC = 20;

/** Reach of a teammate assisting a downed hero, measured from actor centers. */
export const REVIVE_RING_RADIUS = 96;

export const DAMAGE_PCT_MIN = 0;
export const DAMAGE_PCT_MAX = 999;

/**
 * Super-linear platform-fighter launch knockback formula constants:
 * `kb = (baseKB + scaling * (damagePct / KB_DAMAGE_DIVISOR) * (1 + damagePct / KB_QUADRATIC_DIVISOR)) / weight * knockbackTakenMult`
 */
export const KB_DAMAGE_DIVISOR = 100;
export const KB_QUADRATIC_DIVISOR = 135;
export const KB_DI_MAX_ANGLE_RAD = 0.28;
export const HITSTUN_TICKS_PER_KB = 0.022;
export const HITSTUN_MIN_TICKS = 4;
export const HITSTUN_MAX_TICKS = 45;
export const HITSTOP_LIGHT_MS = 35;
export const HITSTOP_HEAVY_MS = 55;
export const HITSTOP_SMASH_MS = 85;

// Attack Kit Parameters
export interface AttackSpec {
  readonly damage: number;
  readonly baseKb: number;
  readonly kbScaling: number;
  /** Launch angle in degrees for a right-facing attacker (+X right, +Y down; negative = upward). */
  readonly angleDeg: number;
  readonly range: number;
  readonly radius: number;
  readonly startupTicks: number;
  readonly activeTicks: number;
  readonly endlagTicks: number;
  readonly isMeteor?: boolean;
}

export const JAB_COMBO_HITS = 3;
export const JAB_COMBO_WINDOW_TICKS = 16;

export const SMASH_MAX_CHARGE_SEC = 0.75;
export const SMASH_MAX_CHARGE_TICKS = Math.round(SMASH_MAX_CHARGE_SEC * TICK_RATE);
/** Quick moving attack taps released within this many ticks unleash fast tilts instead of committing to heavy smash. */
export const SMASH_CHARGE_COMMIT_TICKS = 3;
export const SMASH_MAX_CHARGE_LAUNCH_MULT = 1.55;
export const SMASH_MAX_CHARGE_DAMAGE_MULT = 1.4;

export const SPECIAL_COOLDOWN_SEC = 1.15;
export const UP_SPECIAL_COOLDOWN_SEC = 1.7;
export const DOWN_SPECIAL_COOLDOWN_SEC = 4.0;
export const UP_SPECIAL_BOOST_VY = 760;
export const UP_SPECIAL_DRIFT_VX = 220;

export const ULTIMATE_CHARGE_MAX = 100;
export const ULTIMATE_STARTUP_INVULN_TICKS = 14;
export const ULTIMATE_PASSIVE_CHARGE_PER_SEC = 1.2;
export const ULTIMATE_DAMAGE_DEALT_MULT = 1.15;
export const ULTIMATE_DAMAGE_DEALT_CAP_PER_HIT = 22;
export const ULTIMATE_DAMAGE_TAKEN_MULT = 0.75;
export const ULTIMATE_DAMAGE_TAKEN_CAP_PER_HIT = 16;
export const ULTIMATE_PARRY_CHARGE = 15;
export const ULTIMATE_KO_CHARGE = 18;
export const ULTIMATE_WEAPON_HIT_BONUS = 4;
export const ULTIMATE_COMBO3_BONUS = 6;
export const ULTIMATE_COMBO5_BONUS = 10;
export const HITSTOP_ULTIMATE_MS = 90;

export const COMBO_DECAY_TICKS = 54;
export const COMBO_VICTIM_RESET_TICKS = 24;
export const COMBO_PRORATION_START_HIT = 4;
export const COMBO_MIN_DAMAGE_MULT = 0.55;
export const COMBO_KB_ESCALATION_PER_HIT = 0.14;
export const COMBO_KB_ESCALATION_MAX = 1.85;
export const COMBO_HITSTUN_DECAY_PER_HIT = 2;

export const ARENA_EVENT_FIRST_MIN_SEC = 16;
export const ARENA_EVENT_FIRST_MAX_SEC = 20;
export const ARENA_EVENT_INTERVAL_MIN_SEC = 18;
export const ARENA_EVENT_INTERVAL_MAX_SEC = 24;

export const SHIELD_MAX_HP = 100;
export const SHIELD_DRAIN_PER_SEC = 22;
export const SHIELD_REGEN_PER_SEC = 18;
export const SHIELD_DAMAGE_ABSORB_MULT = 1.35;
export const PARRY_WINDOW_TICKS = 4;
export const PARRY_STUN_TICKS = 20;
export const SHIELD_BREAK_DIZZY_SEC = 2.2;
export const SHIELD_BREAK_DIZZY_TICKS = Math.round(SHIELD_BREAK_DIZZY_SEC * TICK_RATE);

export const AIR_DODGE_SPEED = 520;
export const AIR_DODGE_IFRAME_TICKS = 7;
export const AIR_DODGE_DURATION_TICKS = 10;
export const AIR_DODGE_ENDLAG_TICKS = 6;
export const AIR_DODGE_COOLDOWN_SEC = 1.05;

// PvP Armor & Lethal-Break Knockback Constants
export const ARMOR_BASE_MAX_HP = 80;
export const ARMOR_MIN_MAX_HP = 60;
export const ARMOR_MAX_CAP_HP = 110;
export const ARMOR_INTACT_KB_MULT = 0.72;
export const ARMOR_BROKEN_BASE_KB_MULT = 1.22;
export const ARMOR_HEAVY_DEPLETION_MULT = 1.25;
export const ARMOR_BROKEN_LETHAL_CHANCE = 0.65;
export const ARMOR_BROKEN_HEAVY_LETHAL_CHANCE = 0.82;
export const ARMOR_BROKEN_LETHAL_KB_MULT = 2.35;
export const ARMOR_BROKEN_LETHAL_KB_FLOOR = 1380;

export function computeFighterMaxArmorHp(weight: number): number {
  return Math.round(
    clamp(ARMOR_BASE_MAX_HP * clamp(weight, 0.8, 1.3), ARMOR_MIN_MAX_HP, ARMOR_MAX_CAP_HP),
  );
}
