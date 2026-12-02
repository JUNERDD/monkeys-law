// ---------------------------------------------------------------------------
// Simulation & Timing
// ---------------------------------------------------------------------------

export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;
export const TICK_MS = 1000 / TICK_RATE;
export const MAX_CATCHUP_STEPS = 3;
export const SNAPSHOT_QUANT_SCALE = 10;
export const CLIENT_INTERP_DELAY_MS = 75;
export const CLIENT_SNAPSHOT_BUFFER_SIZE = 20;

// ---------------------------------------------------------------------------
// Arena Side-View 2D Coordinate Space (+X right, +Y down) & 4x–5x Mega-Stage Bounds
// ---------------------------------------------------------------------------

/** Nominal mega-stage half-width in world units (2600px nominal playable span). */
export const STAGE_HALF_WIDTH = 1300;
/** ModApi nominal arena radius alias (scaled to match mega-stage half-width). */
export const ARENA_BASE_RADIUS = STAGE_HALF_WIDTH;
export const R_BASE = ARENA_BASE_RADIUS;
export const R_MIN = 480;
export const MOD_RADIUS_FLOOR = 360;
export const ENDGAME_SHRINK_SEC = 10;

// PvP Stage Collapse & Endgame Miasma Constants
export const COLLAPSE_PLATFORM_CRACK_LEAD_SEC = 3.5;
export const COLLAPSE_OVERTIME_CLOSEOUT_SEC = 16;
export const COLLAPSE_MIASMA_DPS_MIN = 4.5;
export const COLLAPSE_MIASMA_DPS_MAX = 16.0;
export const COLLAPSE_OVERTIME_DPS = 24.0;

export const BLAST_ZONE_LEFT = -2100;
export const BLAST_ZONE_RIGHT = 2100;
export const BLAST_ZONE_TOP = -1250;
export const BLAST_ZONE_BOTTOM = 1050;

export const BLAST_ZONE_DEFAULT = {
  left: BLAST_ZONE_LEFT,
  right: BLAST_ZONE_RIGHT,
  top: BLAST_ZONE_TOP,
  bottom: BLAST_ZONE_BOTTOM,
} as const;

export const WORLD_COORD_MIN = -12000;
export const WORLD_COORD_MAX = 18000;
export const TERMINAL_SPEED = 1600;

/** Dynamic platform-fighter camera zoom bounds tuned for sprawling Standard to Colossal stages. */
export const CAMERA_ZOOM_MIN = 0.24;
export const CAMERA_ZOOM_MAX = 1.18;
export const CAMERA_DEFAULT_ZOOM = 0.72;

export const MAX_STAGE_PLATFORMS = 96;
export const MAX_STAGE_PROPS = 72;

// ---------------------------------------------------------------------------
// Side-View Platform Fighter Movement & Gravity Physics
// ---------------------------------------------------------------------------

export const GRAVITY_Y = 1500;
export const EFFECTIVE_GRAVITY_Y_MIN = 350;
export const EFFECTIVE_GRAVITY_Y_MAX = 2700;
export const MAX_FALL_SPEED = 780;
export const FAST_FALL_SPEED = 1120;
export const GROUND_ACCEL = 3600;
export const AIR_ACCEL = 2050;
export const GROUND_FRICTION = 13.0;
export const AIR_DRAG = 1.65;
export const JUMP_SPEED = 620;
export const DOUBLE_JUMP_SPEED = 570;
export const LEDGE_GRAB_RADIUS = 30;
export const LEDGE_INVULN_TICKS = 18;
export const LEDGE_HANG_MAX_TICKS = 75;
export const DROP_THROUGH_TICKS = 7;
export const COYOTE_TICKS = 4;
export const JUMP_BUFFER_TICKS = 5;
export const ACTION_BUFFER_TICKS = 5;
export const RESPAWN_INVULN_TICKS = 60;
export const RESPAWN_DELAY_TICKS = 30;

// ---------------------------------------------------------------------------
// Core Player & Legacy Compatibility Physics Constants + Scoring
// ---------------------------------------------------------------------------

export const PLAYER_BASE_RADIUS = 22;
export const PLAYER_MOVE_ACCEL = 1650;
export const PLAYER_MAX_MOVE_SPEED = 320;
export const PLAYER_BASE_FRICTION = 5.2;
export const PLAYER_SLIPPERY_FRICTION_MULT = 0.25;
export const PLAYER_BASE_BOUNCINESS = 0.85;

export const DASH_IMPULSE = 640;
export const DASH_DURATION_SEC = 0.18;
export const DASH_COOLDOWN_SEC = 1.4;
export const DASH_KNOCKBACK_MULT = 1.65;

export const SLAP_RADIUS = 95;
export const SLAP_COOLDOWN_SEC = 2.5;
export const SLAP_IMPULSE = 540;
export const SLAP_WINDUP_SEC = 0.08;

export const SOLID_OVERLAP_MAX_SEPARATION_PER_TICK = 12;
export const KO_ATTRIBUTION_TICKS = 120;
export const KO_ATTRIBUTION_SEC = KO_ATTRIBUTION_TICKS * DT;
export const FALL_OVERHANG_RATIO = 0.35;
export const FALL_DURATION_SEC = 0.6;
export const FALL_DURATION_TICKS = Math.round(FALL_DURATION_SEC * TICK_RATE);
export const LOBBY_RESPAWN_DELAY_SEC = 2.0;
export const ROUND_END_KO_BEAT_SEC = 2.0;

export const SCORE_SOLE_SURVIVOR = 2;
export const SCORE_SHARED_SURVIVOR = 1;
export const SCORE_KO_KILL = 1;

// ---------------------------------------------------------------------------
// Phase Durations & Session Lifecycles (seconds)
// ---------------------------------------------------------------------------

export const ROUND_DURATION_R1_SEC = 75;
export const ROUND_DURATION_MOD_SEC = 85;

export const PHASE_DURATIONS = {
  ROUND_INTRO: 3,
  ROUND_ACTIVE_R1: ROUND_DURATION_R1_SEC,
  ROUND_ACTIVE_DEFAULT: ROUND_DURATION_MOD_SEC,
  ROUND_END: 4,
  WISH_PHASE: 25,
  COMPILING_BUDGET: 8,
  CARD_REVEAL: 6,
  CARD_REVEAL_PER_CARD: 3,
  MATCH_AWARDS: 20,
} as const;

export const PVE_PHASE_DURATIONS = {
  WORLD_MAP: 0,
  PVE_TOWN: 0,
  PVE_CROSSROADS: 45,
  STORY_BRIEFING: 35,
  WAVE_CLEAR: 4,
  CHAPTER_COMPLETE: 25,
  CAMPAIGN_VICTORY: 30,
  CAMPAIGN_DEFEAT: 25,
} as const;

export const RECONNECT_GRACE_LOBBY_SEC = 45;
export const RECONNECT_GRACE_COMBAT_SEC = 25;
/** Maximum reconnect grace window (lobby/intermission); client reconnect budget aligns to this. */
export const RECONNECT_GRACE_SEC = RECONNECT_GRACE_LOBBY_SEC;
export const IDLE_ROOM_GC_SEC = 60;

// ---------------------------------------------------------------------------
// High-Contrast 6-Player Color Palette
// ---------------------------------------------------------------------------

export interface PlayerPaletteEntry {
  readonly name: string;
  readonly nameZh: string;
  readonly hex: string;
}

export const PLAYER_PALETTE = [
  { name: 'Coral', nameZh: '珊瑚红', hex: '#FF595E' },
  { name: 'Cyan', nameZh: '电光青', hex: '#00BBF9' },
  { name: 'Lime', nameZh: '青柠绿', hex: '#8AC926' },
  { name: 'Gold', nameZh: '琥珀金', hex: '#FFCA3A' },
  { name: 'Violet', nameZh: '紫罗兰', hex: '#9B5DE5' },
  { name: 'Tangerine', nameZh: '活力橙', hex: '#FF8C42' },
] as const satisfies readonly PlayerPaletteEntry[];

export const PLAYER_COLORS = [
  '#FF595E',
  '#00BBF9',
  '#8AC926',
  '#FFCA3A',
  '#9B5DE5',
  '#FF8C42',
] as const;
