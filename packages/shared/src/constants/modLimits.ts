// ---------------------------------------------------------------------------
// Rule Slots & Wishes
// ---------------------------------------------------------------------------

export const MAX_ACTIVE_RULES = 6;
export const MAX_WISHERS_PER_ROUND = 2;
export const WISH_TEXT_MAX_LEN = 160;
export const WISH_WIRE_MAX_LEN = 512;

// ---------------------------------------------------------------------------
// PlayerModKey Clamps (All 12 Keys: 9 Numeric + 2 Boolean + 1 Badge)
// ---------------------------------------------------------------------------

export interface NumericClampRange {
  readonly min: number;
  readonly max: number;
}

export interface StackedNumericClamp {
  readonly perMod: NumericClampRange;
  readonly global: NumericClampRange;
  readonly defaultValue: number;
  readonly combine: 'multiply' | 'sum';
}

export const PLAYER_MOD_NUMERIC_CLAMPS = {
  scale: {
    perMod: { min: 0.5, max: 2.5 },
    global: { min: 0.45, max: 2.8 },
    defaultValue: 1,
    combine: 'multiply',
  },
  speedMult: {
    perMod: { min: 0.35, max: 2.5 },
    global: { min: 0.3, max: 3.0 },
    defaultValue: 1,
    combine: 'multiply',
  },
  dashPowerMult: {
    perMod: { min: 0.3, max: 2.5 },
    global: { min: 0.35, max: 2.5 },
    defaultValue: 1,
    combine: 'multiply',
  },
  dashCooldownMult: {
    perMod: { min: 0.4, max: 3.0 },
    global: { min: 0.4, max: 3.0 },
    defaultValue: 1,
    combine: 'multiply',
  },
  knockbackTakenMult: {
    perMod: { min: 0.35, max: 3.0 },
    global: { min: 0.35, max: 4.0 },
    defaultValue: 1,
    combine: 'multiply',
  },
  bounciness: {
    perMod: { min: 0.2, max: 2.5 },
    global: { min: 0.25, max: 2.5 },
    defaultValue: 1,
    combine: 'multiply',
  },
  jumpMult: {
    perMod: { min: 0.45, max: 2.2 },
    global: { min: 0.4, max: 2.5 },
    defaultValue: 1,
    combine: 'multiply',
  },
  gravityMult: {
    perMod: { min: 0.25, max: 2.5 },
    global: { min: 0.2, max: 2.8 },
    defaultValue: 1,
    combine: 'multiply',
  },
  damageDealtMult: {
    perMod: { min: 0.35, max: 2.5 },
    global: { min: 0.35, max: 3.0 },
    defaultValue: 1,
    combine: 'multiply',
  },
} as const satisfies Record<string, StackedNumericClamp>;

export const PLAYER_MOD_COMBINATION_RULES = {
  scale: 'multiply',
  speedMult: 'multiply',
  dashPowerMult: 'multiply',
  dashCooldownMult: 'multiply',
  knockbackTakenMult: 'multiply',
  bounciness: 'multiply',
  jumpMult: 'multiply',
  gravityMult: 'multiply',
  damageDealtMult: 'multiply',
  invertControls: 'xor',
  slippery: 'or',
  badgeEmoji: 'latest_slot',
} as const;

export const PLAYER_MOD_BADGE_MAX_GRAPHEMES = 2;
export const PLAYER_MOD_DURATION_MIN_SEC = 0.05;
export const PLAYER_MOD_DURATION_MAX_SEC = 60;

// ---------------------------------------------------------------------------
// ArenaRule Clamps & Combination Rules
// ---------------------------------------------------------------------------

export const ARENA_RULE_CLAMPS = {
  frictionMult: {
    perMod: { min: 0.05, max: 2.5 },
    global: { min: 0.05, max: 3.0 },
    defaultValue: 1,
    combine: 'multiply',
  },
  shrinkRateMult: {
    perMod: { min: 0.0, max: 3.0 },
    global: { min: 0.25, max: 3.0 },
    defaultValue: 1,
    combine: 'multiply',
  },
  gravityX: {
    perMod: { min: -450, max: 450 },
    global: { min: -550, max: 550 },
    defaultValue: 0,
    combine: 'sum',
  },
  gravityY: {
    perMod: { min: -1000, max: 1000 },
    global: { min: -1100, max: 1100 },
    defaultValue: 0,
    combine: 'sum',
  },
} as const satisfies Record<string, StackedNumericClamp>;

export const ARENA_GRAVITY_MAX_MAGNITUDE = 1200;

export const ARENA_RULE_COMBINATION_RULES = {
  frictionMult: 'multiply',
  shrinkRateMult: 'multiply',
  gravityX: 'sum',
  gravityY: 'sum',
  bumpBorder: 'or',
  themeTint: 'latest_slot',
} as const;

// ---------------------------------------------------------------------------
// Entity & Zone Clamps (Scaled for 4x–5x Mega-Stages)
// ---------------------------------------------------------------------------

export const ENTITY_RADIUS_MIN = 8;
export const ENTITY_RADIUS_MAX = 120;
export const ENTITY_INITIAL_SPEED_MAX = 900;
export const ENTITY_BOUNCINESS_MIN = 0;
export const ENTITY_BOUNCINESS_MAX = 2.5;
export const ENTITY_TTL_MIN_SEC = 0.1;
export const ENTITY_TTL_MAX_SEC = 60;
export const ENTITY_DEFAULT_TTL_SEC = 10;

export const ZONE_RADIUS_MIN = 20;
export const ZONE_RADIUS_MAX = 260;
export const ZONE_STRENGTH_MIN = -600;
export const ZONE_STRENGTH_MAX = 600;
export const ZONE_TTL_MIN_SEC = 0.1;
export const ZONE_TTL_MAX_SEC = 60;
export const ZONE_DEFAULT_TTL_SEC = 10;
export const ZONE_MAX_ALPHA = 0.42;

// ---------------------------------------------------------------------------
// Anti-Insta-Kill Caps & Virtual-Time Rate Limits
// ---------------------------------------------------------------------------

export const PULSE_ARENA_SHRINK_MIN = -60;
export const PULSE_ARENA_SHRINK_MAX = 60;
export const PULSE_ARENA_SHRINK_COOLDOWN_SEC = 3;
export const PULSE_ARENA_SHRINK_ROUND_BUDGET = 300;

export const TELEPORT_SAFE_RADIUS_RATIO = 0.72;
export const TELEPORT_IMPULSE_IMMUNITY_SEC = 0.35;
export const SWAP_TELEPORT_RATE_PER_SEC = 2;

export const APPLY_IMPULSE_MIN = -900;
export const APPLY_IMPULSE_MAX = 900;
export const APPLY_IMPULSE_RATE_PER_SEC = 6;
export const APPLY_IMPULSE_TARGET_WINDOW_SEC = 0.5;
export const APPLY_IMPULSE_TARGET_WINDOW_BUDGET = 700;

export const APPLY_RADIAL_FORCE_RADIUS_MIN = 20;
export const APPLY_RADIAL_FORCE_RADIUS_MAX = 360;
export const APPLY_RADIAL_FORCE_STRENGTH_MIN = -700;
export const APPLY_RADIAL_FORCE_STRENGTH_MAX = 700;
export const APPLY_RADIAL_FORCE_RATE_PER_SEC = 4;

export const MOD_ADD_DAMAGE_MIN = -35;
export const MOD_ADD_DAMAGE_MAX = 35;
export const MOD_ADD_DAMAGE_RATE_PER_SEC = 4;
export const MOD_SPAWN_ITEM_RATE_PER_SEC = 2;
export const MOD_GIVE_WEAPON_RATE_PER_SEC = 2;
export const MOD_ADD_ULT_CHARGE_MIN = -50;
export const MOD_ADD_ULT_CHARGE_MAX = 50;
export const MOD_ADD_ULT_CHARGE_RATE_PER_SEC = 4;

// ---------------------------------------------------------------------------
// Resource & Sandbox Isolation Limits
// ---------------------------------------------------------------------------

export const MAX_ENTITIES_PER_MOD = 25;
export const MAX_ENTITIES_PER_ROOM = MAX_ENTITIES_PER_MOD * MAX_ACTIVE_RULES;
export const MAX_ZONES_PER_MOD = 4;
export const MAX_ZONES_PER_ROOM = MAX_ZONES_PER_MOD * MAX_ACTIVE_RULES;

export const MAX_COMMANDS_PER_TICK_PER_MOD = 64;
export const MAX_COMMANDS_PER_TICK_PER_ROOM = MAX_COMMANDS_PER_TICK_PER_MOD * MAX_ACTIVE_RULES;
export const MAX_COMMAND_BATCH_BYTES = 32 * 1024;
export const MAX_STORE_BYTES = 64 * 1024;
export const STORE_CHECK_INTERVAL_TICKS = 30;

export const MOD_CPU_SOFT_MS = 1.5;
export const MOD_CPU_HARD_MS = 2.0;
export const MOD_INIT_CPU_HARD_MS = 10.0;
export const ROOM_CPU_BUDGET_MS_PER_TICK = 6.0;
export const MOD_HEAP_LIMIT_BYTES = 8 * 1024 * 1024;
export const MOD_STACK_LIMIT_BYTES = 512 * 1024;
export const MOD_ERROR_MESSAGE_MAX_LEN = 512;

// ---------------------------------------------------------------------------
// Sensory Rate Limits & Clamps (Per-Mod & Room-Global)
// ---------------------------------------------------------------------------

export const SFX_RATE_PER_MOD_PER_SEC = 4;
export const SFX_RATE_ROOM_PER_SEC = 12;

export const PARTICLES_RATE_PER_MOD_PER_SEC = 10;
export const PARTICLES_RATE_ROOM_PER_SEC = 40;
export const PARTICLES_COUNT_MIN = 1;
export const PARTICLES_COUNT_MAX = 24;
export const MAX_VISIBLE_PARTICLES = 300;

export const SCREEN_SHAKE_RATE_PER_MOD_PER_SEC = 2;
export const SCREEN_SHAKE_INTENSITY_MIN = 0;
export const SCREEN_SHAKE_INTENSITY_MAX = 1.0;
export const SCREEN_SHAKE_MIN_MS = 50;
export const SCREEN_SHAKE_MAX_MS = 800;

export const ANNOUNCE_COOLDOWN_PER_MOD_SEC = 4;
export const ANNOUNCE_COOLDOWN_ROOM_SEC = 1.5;
export const ANNOUNCE_MAX_LEN = 80;

export const HITSTOP_MIN_MS = 30;
export const HITSTOP_MAX_MS = 90;

// ---------------------------------------------------------------------------
// Circuit Breaker Thresholds
// ---------------------------------------------------------------------------

export const BREAKER_CONSECUTIVE_ERRORS = 3;
export const BREAKER_WINDOW_TICKS = 20;
export const BREAKER_TIMEOUTS_IN_WINDOW = 3;
export const BREAKER_EXTREME_STALL_MS = 15;
export const BREAKER_INVALID_CMDS_IN_WINDOW = 50;
