import { describe, expect, it } from 'vitest';
import {
  ACTION_BUFFER_TICKS,
  AIR_ACCEL,
  AIR_DODGE_COOLDOWN_SEC,
  AIR_DODGE_DURATION_TICKS,
  AIR_DODGE_ENDLAG_TICKS,
  AIR_DODGE_IFRAME_TICKS,
  AIR_DODGE_SPEED,
  AIR_DRAG,
  ANNOUNCE_COOLDOWN_PER_MOD_SEC,
  ANNOUNCE_COOLDOWN_ROOM_SEC,
  ANNOUNCE_MAX_LEN,
  ANNOUNCER_AUDIO_PATHS,
  ANNOUNCER_AUDIO_PATHS_ZH,
  ANNOUNCER_VOICE_IDS,
  PLAYABLE_ANNOUNCER_VOICE_IDS,
  APPLY_IMPULSE_MAX,
  APPLY_IMPULSE_MIN,
  APPLY_IMPULSE_RATE_PER_SEC,
  APPLY_IMPULSE_TARGET_WINDOW_BUDGET,
  APPLY_IMPULSE_TARGET_WINDOW_SEC,
  APPLY_RADIAL_FORCE_RADIUS_MAX,
  APPLY_RADIAL_FORCE_RADIUS_MIN,
  APPLY_RADIAL_FORCE_RATE_PER_SEC,
  APPLY_RADIAL_FORCE_STRENGTH_MAX,
  APPLY_RADIAL_FORCE_STRENGTH_MIN,
  ARENA_BASE_RADIUS,
  ARENA_EVENT_FIRST_MAX_SEC,
  ARENA_EVENT_FIRST_MIN_SEC,
  ARENA_EVENT_INTERVAL_MAX_SEC,
  ARENA_EVENT_INTERVAL_MIN_SEC,
  ARENA_GRAVITY_MAX_MAGNITUDE,
  ARENA_RULE_CLAMPS,
  ARENA_RULE_COMBINATION_RULES,
  ARMOR_BASE_MAX_HP,
  ARMOR_BROKEN_BASE_KB_MULT,
  ARMOR_BROKEN_HEAVY_LETHAL_CHANCE,
  ARMOR_BROKEN_LETHAL_CHANCE,
  ARMOR_BROKEN_LETHAL_KB_FLOOR,
  ARMOR_BROKEN_LETHAL_KB_MULT,
  ARMOR_HEAVY_DEPLETION_MULT,
  ARMOR_INTACT_KB_MULT,
  ARMOR_MAX_CAP_HP,
  ARMOR_MIN_MAX_HP,
  ATTACK_KIT,
  BLAST_ZONE_DEFAULT,
  BREAKER_CONSECUTIVE_ERRORS,
  BREAKER_EXTREME_STALL_MS,
  BREAKER_INVALID_CMDS_IN_WINDOW,
  BREAKER_TIMEOUTS_IN_WINDOW,
  BREAKER_WINDOW_TICKS,
  BYOK_ROOM_HOURLY_COMPILE_CAP,
  CAMERA_DEFAULT_ZOOM,
  CAMERA_ZOOM_MAX,
  CAMERA_ZOOM_MIN,
  COLLAPSE_MIASMA_DPS_MAX,
  COLLAPSE_MIASMA_DPS_MIN,
  COLLAPSE_OVERTIME_CLOSEOUT_SEC,
  COLLAPSE_OVERTIME_DPS,
  COLLAPSE_PLATFORM_CRACK_LEAD_SEC,
  COMBO_DECAY_TICKS,
  COMBO_HITSTUN_DECAY_PER_HIT,
  COMBO_KB_ESCALATION_MAX,
  COMBO_KB_ESCALATION_PER_HIT,
  COMBO_MIN_DAMAGE_MULT,
  COMBO_PRORATION_START_HIT,
  COMBO_VICTIM_RESET_TICKS,
  COMPILE_ATTEMPT1_TIMEOUT_MS,
  COMPILE_ATTEMPT2_TIMEOUT_MS,
  COMPILE_GEMINI_MAX_OUTPUT_TOKENS,
  COMPILE_HTTP_MAX_RESPONSE_BYTES,
  COMPILE_TOTAL_BUDGET_MS,
  DAMAGE_PCT_MAX,
  DAMAGE_PCT_MIN,
  DECK_SCHEMA_VERSION,
  DECK_STORE_MAX_ENTRIES,
  DEFAULT_BYOK_MATCH_COMPILE_CAP,
  DEFAULT_PLATFORM_DAILY_COMPILE_CAP,
  DEFAULT_PLATFORM_DAILY_COMPILES_PER_IP,
  DEFAULT_ROUND_STOCKS,
  DOUBLE_JUMP_SPEED,
  DOWN_SPECIAL_COOLDOWN_SEC,
  DROP_THROUGH_TICKS,
  DT,
  EFFECTIVE_GRAVITY_Y_MAX,
  EFFECTIVE_GRAVITY_Y_MIN,
  ENGINE_ANNOUNCE_TONES,
  ENGINE_SFX_IDS,
  ENTITY_RADIUS_MAX,
  ENTITY_RADIUS_MIN,
  FAST_FALL_SPEED,
  GRAVITY_Y,
  GROUND_ACCEL,
  GROUND_FRICTION,
  HITSTOP_HEAVY_MS,
  HITSTOP_LIGHT_MS,
  HITSTOP_MAX_MS,
  HITSTOP_MIN_MS,
  HITSTOP_SMASH_MS,
  HITSTOP_ULTIMATE_MS,
  HITSTUN_MAX_TICKS,
  HITSTUN_MIN_TICKS,
  HITSTUN_TICKS_PER_KB,
  JAB_COMBO_HITS,
  JUMP_SPEED,
  KB_DAMAGE_DIVISOR,
  KB_DI_MAX_ANGLE_RAD,
  KB_QUADRATIC_DIVISOR,
  KO_ATTRIBUTION_TICKS,
  LEDGE_GRAB_RADIUS,
  LLM_ALLOWED_HOSTS,
  LLM_CONFIG_MAX_BODY_BYTES,
  LLM_MODEL_REGEX,
  MAP_PICKUP_KINDS,
  MAP_PROP_KINDS,
  MAX_ACTIVE_COMBATANTS,
  MAX_ACTIVE_ROOMS_PER_PROCESS,
  MAX_ACTIVE_RULES,
  MAX_BYOK_MATCH_COMPILE_CAP,
  MAX_CATCHUP_STEPS,
  MAX_COMMAND_BATCH_BYTES,
  MAX_COMMANDS_PER_TICK_PER_MOD,
  MAX_ENTITIES_PER_MOD,
  MAX_ENTITIES_PER_ROOM,
  MAX_FALL_SPEED,
  MAX_PLAYERS,
  MAX_PVE_HERO_STOCKS,
  MAX_STAGE_PLATFORMS,
  MAX_STAGE_PROPS,
  MAX_STORE_BYTES,
  MAX_VISIBLE_PARTICLES,
  MAX_ZONES_PER_MOD,
  MAX_ZONES_PER_ROOM,
  MOD_ADD_DAMAGE_MAX,
  MOD_ADD_DAMAGE_MIN,
  MOD_ADD_DAMAGE_RATE_PER_SEC,
  MOD_ADD_ULT_CHARGE_MAX,
  MOD_ADD_ULT_CHARGE_MIN,
  MOD_ADD_ULT_CHARGE_RATE_PER_SEC,
  MOD_ANNOUNCE_TONES,
  MOD_COMMAND_TYPES,
  MOD_CPU_HARD_MS,
  MOD_CPU_SOFT_MS,
  MOD_GIVE_WEAPON_RATE_PER_SEC,
  MOD_HEAP_LIMIT_BYTES,
  MOD_HOOK_NAMES,
  MOD_INIT_CPU_HARD_MS,
  MOD_RADIUS_FLOOR,
  MOD_SFX_IDS,
  MOD_SPAWN_ITEM_RATE_PER_SEC,
  MOD_STACK_LIMIT_BYTES,
  PARRY_WINDOW_TICKS,
  PARTICLE_PRESETS,
  PARTICLES_COUNT_MAX,
  PARTICLES_RATE_PER_MOD_PER_SEC,
  PARTICLES_RATE_ROOM_PER_SEC,
  PHASE_DURATIONS,
  PVE_PHASE_DURATIONS,
  PLATFORM_MATCH_COMPILE_CAP,
  PLATFORM_ROOM_HOURLY_COMPILE_CAP,
  PLAYER_COLORS,
  PLAYER_MOD_COMBINATION_RULES,
  PLAYER_MOD_KEYS,
  PLAYER_MOD_NUMERIC_CLAMPS,
  PLAYER_PALETTE,
  PROP_RESPAWN_MAX_SEC,
  PROP_RESPAWN_MIN_SEC,
  PROP_STATS,
  PULSE_ARENA_SHRINK_COOLDOWN_SEC,
  PULSE_ARENA_SHRINK_MAX,
  PULSE_ARENA_SHRINK_MIN,
  PULSE_ARENA_SHRINK_ROUND_BUDGET,
  R_BASE,
  R_MIN,
  ROOM_CPU_BUDGET_MS_PER_TICK,
  ROUND_DURATION_MOD_SEC,
  ROUND_DURATION_R1_SEC,
  SANDBOX_ERROR_CODES,
  SCREEN_SHAKE_INTENSITY_MAX,
  SCREEN_SHAKE_MAX_MS,
  SCREEN_SHAKE_MIN_MS,
  SCREEN_SHAKE_RATE_PER_MOD_PER_SEC,
  SFX_IDS,
  SFX_RATE_PER_MOD_PER_SEC,
  SFX_RATE_ROOM_PER_SEC,
  SHIELD_BREAK_DIZZY_SEC,
  SHIELD_DRAIN_PER_SEC,
  SHIELD_MAX_HP,
  SHIELD_REGEN_PER_SEC,
  SMASH_CHARGE_COMMIT_TICKS,
  SMASH_MAX_CHARGE_LAUNCH_MULT,
  SMASH_MAX_CHARGE_SEC,
  SOLID_OVERLAP_MAX_SEPARATION_PER_TICK,
  STAGE_DESTRUCTIBLE_REBUILD_SEC,
  STAGE_HALF_WIDTH,
  STAGE_ITEM_MAX_ACTIVE,
  STAGE_ITEM_PICKUP_RADIUS,
  STAGE_ITEM_SPAWN_MAX_SEC,
  STAGE_ITEM_SPAWN_MIN_SEC,
  STAGE_ITEM_STATS,
  SUDDEN_DEATH_DAMAGE_PCT,
  SWAP_TELEPORT_RATE_PER_SEC,
  TELEPORT_IMPULSE_IMMUNITY_SEC,
  TELEPORT_SAFE_RADIUS_RATIO,
  TERMINAL_SPEED,
  TICK_RATE,
  ULTIMATE_CHARGE_MAX,
  ULTIMATE_COMBO3_BONUS,
  ULTIMATE_COMBO5_BONUS,
  ULTIMATE_DAMAGE_DEALT_CAP_PER_HIT,
  ULTIMATE_DAMAGE_DEALT_MULT,
  ULTIMATE_DAMAGE_TAKEN_CAP_PER_HIT,
  ULTIMATE_DAMAGE_TAKEN_MULT,
  ULTIMATE_KO_CHARGE,
  ULTIMATE_PARRY_CHARGE,
  ULTIMATE_PASSIVE_CHARGE_PER_SEC,
  ULTIMATE_STARTUP_INVULN_TICKS,
  ULTIMATE_WEAPON_HIT_BONUS,
  UP_SPECIAL_BOOST_VY,
  WALL_SLAM_DESTRUCT_SPEED,
  WORLD_COORD_MAX,
  WORLD_COORD_MIN,
  ZONE_EFFECTS,
  ZONE_MAX_ALPHA,
  ZONE_RADIUS_MAX,
  ZONE_RADIUS_MIN,
  ZONE_STRENGTH_MAX,
  ZONE_STRENGTH_MIN,
  computeFighterMaxArmorHp,
  getAnnouncerAudioPath,
  hasAnnouncerAudio,
} from '../index.js';

describe('Arena 2D side-view platform fighter constants & contracts', () => {
  it('defines exact 30Hz simulation timing, 4x–5x mega-stage bounds, camera zoom, and default blast zone', () => {
    expect(TICK_RATE).toBe(30);
    expect(DT).toBeCloseTo(1 / 30, 12);
    expect(MAX_CATCHUP_STEPS).toBe(3);
    expect(STAGE_HALF_WIDTH).toBe(1300);
    expect(ARENA_BASE_RADIUS).toBe(1300);
    expect(R_BASE).toBe(1300);
    expect(R_MIN).toBe(480);
    expect(MOD_RADIUS_FLOOR).toBe(360);
    expect(BLAST_ZONE_DEFAULT).toEqual({ left: -2100, right: 2100, top: -1250, bottom: 1050 });
    expect(WORLD_COORD_MIN).toBe(-12000);
    expect(WORLD_COORD_MAX).toBe(18000);
    expect(WORLD_COORD_MIN).toBeLessThanOrEqual(BLAST_ZONE_DEFAULT.left);
    expect(WORLD_COORD_MAX).toBeGreaterThanOrEqual(BLAST_ZONE_DEFAULT.right);
    expect(TERMINAL_SPEED).toBe(1600);
    expect(CAMERA_ZOOM_MIN).toBe(0.24);
    expect(CAMERA_ZOOM_MAX).toBe(1.18);
    expect(CAMERA_DEFAULT_ZOOM).toBeGreaterThanOrEqual(CAMERA_ZOOM_MIN);
    expect(CAMERA_DEFAULT_ZOOM).toBeLessThanOrEqual(CAMERA_ZOOM_MAX);
    expect(MAX_STAGE_PLATFORMS).toBe(96);
    expect(MAX_STAGE_PROPS).toBe(72);
    expect(MAX_PLAYERS).toBe(6);
    expect(MAX_ACTIVE_COMBATANTS).toBe(16);
    expect(MAX_PVE_HERO_STOCKS).toBe(8);
  });

  it('defines side-view gravity, jump, ledge, drop-through, and movement physics', () => {
    expect(GRAVITY_Y).toBe(1500);
    expect(EFFECTIVE_GRAVITY_Y_MIN).toBeGreaterThan(0);
    expect(EFFECTIVE_GRAVITY_Y_MAX).toBeGreaterThan(GRAVITY_Y);
    expect(MAX_FALL_SPEED).toBeGreaterThan(0);
    expect(FAST_FALL_SPEED).toBeGreaterThan(MAX_FALL_SPEED);
    expect(GROUND_ACCEL).toBeGreaterThan(AIR_ACCEL);
    expect(GROUND_FRICTION).toBeGreaterThan(AIR_DRAG);
    expect(JUMP_SPEED).toBeGreaterThan(DOUBLE_JUMP_SPEED);
    expect(LEDGE_GRAB_RADIUS).toBeGreaterThan(0);
    expect(DROP_THROUGH_TICKS).toBeGreaterThan(0);
    expect(ACTION_BUFFER_TICKS).toBeGreaterThanOrEqual(4);
  });

  it('defines Arena stocks, damage %, knockback, attack kit, shield/parry, and air-dodge constants', () => {
    expect(DEFAULT_ROUND_STOCKS).toBe(3);
    expect(ROUND_DURATION_R1_SEC).toBe(75);
    expect(ROUND_DURATION_MOD_SEC).toBe(85);
    expect(SUDDEN_DEATH_DAMAGE_PCT).toBe(150);
    expect(DAMAGE_PCT_MIN).toBe(0);
    expect(DAMAGE_PCT_MAX).toBe(999);
    expect(KB_DAMAGE_DIVISOR).toBe(100);
    expect(KB_QUADRATIC_DIVISOR).toBe(135);
    expect(KB_DI_MAX_ANGLE_RAD).toBeGreaterThan(0);
    expect(HITSTUN_TICKS_PER_KB).toBeGreaterThan(0);
    expect(HITSTUN_MAX_TICKS).toBeGreaterThan(HITSTUN_MIN_TICKS);

    expect(JAB_COMBO_HITS).toBe(3);
    expect(SMASH_MAX_CHARGE_SEC).toBe(0.75);
    expect(SMASH_CHARGE_COMMIT_TICKS).toBeGreaterThanOrEqual(2);
    expect(SMASH_MAX_CHARGE_LAUNCH_MULT).toBe(1.55);
    expect(ATTACK_KIT.downAir.isMeteor).toBe(true);
    expect(ATTACK_KIT.downAir.angleDeg).toBeGreaterThan(60); // downward (+Y down)
    expect(ATTACK_KIT.upSmash.angleDeg).toBeLessThan(-60); // anti-air upward
    expect(UP_SPECIAL_BOOST_VY).toBeGreaterThan(JUMP_SPEED);

    expect(SHIELD_MAX_HP).toBe(100);
    expect(SHIELD_DRAIN_PER_SEC).toBeGreaterThan(0);
    expect(SHIELD_REGEN_PER_SEC).toBeGreaterThan(0);
    expect(PARRY_WINDOW_TICKS).toBe(4);
    expect(SHIELD_BREAK_DIZZY_SEC).toBe(2.2);

    expect(AIR_DODGE_SPEED).toBeGreaterThan(0);
    expect(AIR_DODGE_IFRAME_TICKS).toBeGreaterThan(0);
    expect(AIR_DODGE_DURATION_TICKS).toBeGreaterThanOrEqual(AIR_DODGE_IFRAME_TICKS);
    expect(AIR_DODGE_ENDLAG_TICKS).toBeGreaterThan(0);
    expect(AIR_DODGE_COOLDOWN_SEC).toBeGreaterThan(0);

    expect(HITSTOP_MIN_MS).toBe(30);
    expect(HITSTOP_MAX_MS).toBe(90);
    expect(HITSTOP_LIGHT_MS).toBeGreaterThanOrEqual(HITSTOP_MIN_MS);
    expect(HITSTOP_HEAVY_MS).toBeGreaterThan(HITSTOP_LIGHT_MS);
    expect(HITSTOP_SMASH_MS).toBeLessThanOrEqual(HITSTOP_MAX_MS);

    expect(SOLID_OVERLAP_MAX_SEPARATION_PER_TICK).toBe(12);
    expect(KO_ATTRIBUTION_TICKS).toBe(120);

    // PvP Armor & Stage Collapse constants
    expect(ARMOR_BASE_MAX_HP).toBe(80);
    expect(ARMOR_MIN_MAX_HP).toBe(60);
    expect(ARMOR_MAX_CAP_HP).toBe(110);
    expect(ARMOR_INTACT_KB_MULT).toBe(0.72);
    expect(ARMOR_BROKEN_BASE_KB_MULT).toBe(1.22);
    expect(ARMOR_HEAVY_DEPLETION_MULT).toBe(1.25);
    expect(ARMOR_BROKEN_LETHAL_CHANCE).toBe(0.65);
    expect(ARMOR_BROKEN_HEAVY_LETHAL_CHANCE).toBe(0.82);
    expect(ARMOR_BROKEN_LETHAL_KB_MULT).toBe(2.35);
    expect(ARMOR_BROKEN_LETHAL_KB_FLOOR).toBe(1380);
    expect(computeFighterMaxArmorHp(1.0)).toBe(80);
    expect(computeFighterMaxArmorHp(0.8)).toBe(64);
    expect(computeFighterMaxArmorHp(1.3)).toBe(104);
    expect(computeFighterMaxArmorHp(0.2)).toBe(64);
    expect(computeFighterMaxArmorHp(2.5)).toBe(104);
    expect(computeFighterMaxArmorHp(Number.NaN)).toBe(64);

    expect(COLLAPSE_PLATFORM_CRACK_LEAD_SEC).toBe(3.5);
    expect(COLLAPSE_OVERTIME_CLOSEOUT_SEC).toBe(14);
    expect(COLLAPSE_MIASMA_DPS_MIN).toBe(4.5);
    expect(COLLAPSE_MIASMA_DPS_MAX).toBe(16.0);
    expect(COLLAPSE_OVERTIME_DPS).toBe(24.0);
  });

  it('defines dynamic stage items, destructible interactive prop stats, and wall-slam thresholds', () => {
    expect(STAGE_ITEM_SPAWN_MIN_SEC).toBe(8);
    expect(STAGE_ITEM_SPAWN_MAX_SEC).toBe(12);
    expect(STAGE_ITEM_MAX_ACTIVE).toBe(6);
    expect(STAGE_ITEM_PICKUP_RADIUS).toBeGreaterThan(0);
    expect(Object.keys(STAGE_ITEM_STATS).sort()).toEqual([...MAP_PICKUP_KINDS].sort());
    expect(STAGE_ITEM_STATS.peach_heal.healPct).toBe(35);
    expect(STAGE_ITEM_STATS.star_orb.durationSec).toBe(5);
    expect(STAGE_ITEM_STATS.hammer.uses).toBeGreaterThan(0);
    expect(STAGE_ITEM_STATS.bomb.blastRadius).toBeGreaterThan(0);
    expect(STAGE_ITEM_STATS.slime_blaster.uses).toBeGreaterThan(1);
    expect(STAGE_ITEM_STATS.spring_mine.baseKb).toBeGreaterThan(0);

    expect(Object.keys(PROP_STATS).sort()).toEqual([...MAP_PROP_KINDS].sort());
    expect(PROP_STATS.crate).toMatchObject({ w: 44, h: 44, hp: 24, dropGuaranteedItem: true });
    expect(PROP_STATS.barrel).toMatchObject({
      w: 40,
      h: 48,
      hp: 18,
      fuseTicks: 24,
      blastRadius: 195,
      blastDamage: 26,
      blastKb: 760,
    });
    expect(PROP_STATS.pillar).toMatchObject({ w: 44, h: 128, hp: 48, blocksProjectiles: true });
    expect(PROP_STATS.crystal).toMatchObject({
      w: 38,
      h: 52,
      hp: 20,
      pulseRadius: 170,
      healPct: 16,
    });
    expect(PROP_STATS.treasure_chest).toMatchObject({
      w: 54,
      h: 42,
      hp: 30,
      dropGuaranteedItem: true,
    });
    expect(PROP_STATS.castle_gate).toMatchObject({
      w: 68,
      h: 164,
      hp: 140,
      blocksProjectiles: true,
    });
    expect(PROP_STATS.catapult).toMatchObject({ w: 96, h: 74, hp: 90, material: 'wood' });
    expect(WALL_SLAM_DESTRUCT_SPEED).toBe(560);
    expect(PROP_RESPAWN_MIN_SEC).toBe(14);
    expect(PROP_RESPAWN_MAX_SEC).toBe(20);
    expect(STAGE_DESTRUCTIBLE_REBUILD_SEC).toBe(18);
  });

  it('defines all 12 PlayerModKeys and exact per-mod & global clamps', () => {
    expect(PLAYER_MOD_KEYS).toHaveLength(12);
    expect(Object.keys(PLAYER_MOD_COMBINATION_RULES).sort()).toEqual([...PLAYER_MOD_KEYS].sort());

    expect(PLAYER_MOD_NUMERIC_CLAMPS.scale.perMod).toEqual({ min: 0.5, max: 2.5 });
    expect(PLAYER_MOD_NUMERIC_CLAMPS.scale.global).toEqual({ min: 0.45, max: 2.8 });

    expect(PLAYER_MOD_NUMERIC_CLAMPS.speedMult.perMod).toEqual({ min: 0.35, max: 2.5 });
    expect(PLAYER_MOD_NUMERIC_CLAMPS.speedMult.global).toEqual({ min: 0.3, max: 3.0 });

    expect(PLAYER_MOD_NUMERIC_CLAMPS.dashPowerMult.perMod).toEqual({ min: 0.3, max: 2.5 });
    expect(PLAYER_MOD_NUMERIC_CLAMPS.dashPowerMult.global).toEqual({ min: 0.35, max: 2.5 });

    expect(PLAYER_MOD_NUMERIC_CLAMPS.dashCooldownMult.perMod).toEqual({ min: 0.4, max: 3.0 });
    expect(PLAYER_MOD_NUMERIC_CLAMPS.dashCooldownMult.global).toEqual({ min: 0.4, max: 3.0 });

    // knockbackTakenMult NEVER < 0.35
    expect(PLAYER_MOD_NUMERIC_CLAMPS.knockbackTakenMult.perMod).toEqual({ min: 0.35, max: 3.0 });
    expect(PLAYER_MOD_NUMERIC_CLAMPS.knockbackTakenMult.global).toEqual({ min: 0.35, max: 4.0 });

    expect(PLAYER_MOD_NUMERIC_CLAMPS.bounciness.perMod).toEqual({ min: 0.2, max: 2.5 });
    expect(PLAYER_MOD_NUMERIC_CLAMPS.bounciness.global).toEqual({ min: 0.25, max: 2.5 });

    // Arena platform-fighter modifier clamps
    expect(PLAYER_MOD_NUMERIC_CLAMPS.jumpMult.perMod).toEqual({ min: 0.45, max: 2.2 });
    expect(PLAYER_MOD_NUMERIC_CLAMPS.jumpMult.global).toEqual({ min: 0.4, max: 2.5 });
    expect(PLAYER_MOD_NUMERIC_CLAMPS.gravityMult.perMod).toEqual({ min: 0.25, max: 2.5 });
    expect(PLAYER_MOD_NUMERIC_CLAMPS.gravityMult.global).toEqual({ min: 0.2, max: 2.8 });
    expect(PLAYER_MOD_NUMERIC_CLAMPS.damageDealtMult.perMod).toEqual({ min: 0.35, max: 2.5 });
    expect(PLAYER_MOD_NUMERIC_CLAMPS.damageDealtMult.global).toEqual({ min: 0.35, max: 3.0 });

    expect(PLAYER_MOD_COMBINATION_RULES.jumpMult).toBe('multiply');
    expect(PLAYER_MOD_COMBINATION_RULES.gravityMult).toBe('multiply');
    expect(PLAYER_MOD_COMBINATION_RULES.damageDealtMult).toBe('multiply');
    expect(PLAYER_MOD_COMBINATION_RULES.invertControls).toBe('xor');
    expect(PLAYER_MOD_COMBINATION_RULES.slippery).toBe('or');
    expect(PLAYER_MOD_COMBINATION_RULES.badgeEmoji).toBe('latest_slot');
  });

  it('defines exact ArenaRule clamps and combination rules for side-view gravity', () => {
    expect(ARENA_RULE_CLAMPS.frictionMult.perMod).toEqual({ min: 0.05, max: 2.5 });
    expect(ARENA_RULE_CLAMPS.frictionMult.global).toEqual({ min: 0.05, max: 3.0 });

    expect(ARENA_RULE_CLAMPS.shrinkRateMult.perMod).toEqual({ min: 0.0, max: 3.0 });
    expect(ARENA_RULE_CLAMPS.shrinkRateMult.global).toEqual({ min: 0.25, max: 3.0 });

    expect(ARENA_RULE_CLAMPS.gravityX.perMod).toEqual({ min: -450, max: 450 });
    expect(ARENA_RULE_CLAMPS.gravityX.global).toEqual({ min: -550, max: 550 });
    expect(ARENA_RULE_CLAMPS.gravityY.perMod).toEqual({ min: -1000, max: 1000 });
    expect(ARENA_RULE_CLAMPS.gravityY.global).toEqual({ min: -1100, max: 1100 });
    expect(ARENA_GRAVITY_MAX_MAGNITUDE).toBe(1200);
    expect(ARENA_RULE_COMBINATION_RULES.bumpBorder).toBe('or');
    expect(ARENA_RULE_COMBINATION_RULES.themeTint).toBe('latest_slot');
  });

  it('defines exact anti-insta-kill caps including mega-stage shrink, addDamage & spawnItem limits', () => {
    expect(PULSE_ARENA_SHRINK_MIN).toBe(-60);
    expect(PULSE_ARENA_SHRINK_MAX).toBe(60);
    expect(PULSE_ARENA_SHRINK_COOLDOWN_SEC).toBe(3);
    expect(PULSE_ARENA_SHRINK_ROUND_BUDGET).toBe(300);

    expect(TELEPORT_SAFE_RADIUS_RATIO).toBe(0.72);
    expect(TELEPORT_IMPULSE_IMMUNITY_SEC).toBe(0.35);
    expect(SWAP_TELEPORT_RATE_PER_SEC).toBe(2);

    expect(APPLY_IMPULSE_MIN).toBe(-900);
    expect(APPLY_IMPULSE_MAX).toBe(900);
    expect(APPLY_IMPULSE_RATE_PER_SEC).toBe(6);
    expect(APPLY_IMPULSE_TARGET_WINDOW_SEC).toBe(0.5);
    expect(APPLY_IMPULSE_TARGET_WINDOW_BUDGET).toBe(700);

    expect(APPLY_RADIAL_FORCE_RADIUS_MIN).toBe(20);
    expect(APPLY_RADIAL_FORCE_RADIUS_MAX).toBe(360);
    expect(APPLY_RADIAL_FORCE_STRENGTH_MIN).toBe(-700);
    expect(APPLY_RADIAL_FORCE_STRENGTH_MAX).toBe(700);
    expect(APPLY_RADIAL_FORCE_RATE_PER_SEC).toBe(4);

    expect(MOD_ADD_DAMAGE_MIN).toBe(-35);
    expect(MOD_ADD_DAMAGE_MAX).toBe(35);
    expect(MOD_ADD_DAMAGE_RATE_PER_SEC).toBe(4);
    expect(MOD_SPAWN_ITEM_RATE_PER_SEC).toBe(2);
    expect(MOD_GIVE_WEAPON_RATE_PER_SEC).toBe(2);
    expect(MOD_ADD_ULT_CHARGE_MIN).toBe(-50);
    expect(MOD_ADD_ULT_CHARGE_MAX).toBe(50);
    expect(MOD_ADD_ULT_CHARGE_RATE_PER_SEC).toBe(4);
  });

  it('defines expanded ATTACK_KIT, combo/ultimate/down-special constants, and arena event timing', () => {
    expect(ATTACK_KIT.forwardTilt.damage).toBe(8);
    expect(ATTACK_KIT.upTilt.angleDeg).toBe(-78);
    expect(ATTACK_KIT.neutralAir.radius).toBe(44);
    expect(ATTACK_KIT.forwardAir.damage).toBe(11);
    expect(ATTACK_KIT.upAir.angleDeg).toBe(-84);
    expect(ATTACK_KIT.downSpecial.damage).toBe(12);
    expect(ATTACK_KIT.ultimate.damage).toBe(28);
    expect(ATTACK_KIT.ultimate.baseKb).toBe(580);

    expect(DOWN_SPECIAL_COOLDOWN_SEC).toBe(4.0);
    expect(ULTIMATE_CHARGE_MAX).toBe(100);
    expect(ULTIMATE_STARTUP_INVULN_TICKS).toBe(14);
    expect(ULTIMATE_PASSIVE_CHARGE_PER_SEC).toBe(1.2);
    expect(ULTIMATE_DAMAGE_DEALT_MULT).toBe(1.15);
    expect(ULTIMATE_DAMAGE_DEALT_CAP_PER_HIT).toBe(22);
    expect(ULTIMATE_DAMAGE_TAKEN_MULT).toBe(0.75);
    expect(ULTIMATE_DAMAGE_TAKEN_CAP_PER_HIT).toBe(16);
    expect(ULTIMATE_PARRY_CHARGE).toBe(15);
    expect(ULTIMATE_KO_CHARGE).toBe(18);
    expect(ULTIMATE_WEAPON_HIT_BONUS).toBe(4);
    expect(ULTIMATE_COMBO3_BONUS).toBe(6);
    expect(ULTIMATE_COMBO5_BONUS).toBe(10);
    expect(HITSTOP_ULTIMATE_MS).toBe(90);
    expect(HITSTOP_ULTIMATE_MS).toBeLessThanOrEqual(HITSTOP_MAX_MS);

    expect(COMBO_DECAY_TICKS).toBe(54);
    expect(COMBO_VICTIM_RESET_TICKS).toBe(24);
    expect(COMBO_PRORATION_START_HIT).toBe(4);
    expect(COMBO_MIN_DAMAGE_MULT).toBe(0.55);
    expect(COMBO_KB_ESCALATION_PER_HIT).toBe(0.14);
    expect(COMBO_KB_ESCALATION_MAX).toBe(1.85);
    expect(COMBO_HITSTUN_DECAY_PER_HIT).toBe(2);

    expect(ARENA_EVENT_FIRST_MIN_SEC).toBe(16);
    expect(ARENA_EVENT_FIRST_MAX_SEC).toBe(20);
    expect(ARENA_EVENT_INTERVAL_MIN_SEC).toBe(18);
    expect(ARENA_EVENT_INTERVAL_MAX_SEC).toBe(24);
  });

  it('preserves QuickJS sandbox/quota/breaker caps and raises HTTP compile cap to 128 KiB', () => {
    expect(MAX_ACTIVE_RULES).toBe(6);
    expect(MAX_ENTITIES_PER_MOD).toBe(25);
    expect(MAX_ENTITIES_PER_ROOM).toBe(150);
    expect(MAX_ZONES_PER_MOD).toBe(4);
    expect(MAX_ZONES_PER_ROOM).toBe(24);
    expect(ENTITY_RADIUS_MIN).toBe(8);
    expect(ENTITY_RADIUS_MAX).toBe(120);
    expect(ZONE_RADIUS_MIN).toBe(20);
    expect(ZONE_RADIUS_MAX).toBe(260);
    expect(ZONE_STRENGTH_MIN).toBe(-600);
    expect(ZONE_STRENGTH_MAX).toBe(600);
    expect(ZONE_MAX_ALPHA).toBe(0.42);

    expect(MAX_COMMANDS_PER_TICK_PER_MOD).toBe(64);
    expect(MAX_COMMAND_BATCH_BYTES).toBe(32 * 1024);
    expect(MAX_STORE_BYTES).toBe(64 * 1024);
    expect(MOD_CPU_SOFT_MS).toBe(1.5);
    expect(MOD_CPU_HARD_MS).toBe(2.0);
    expect(MOD_INIT_CPU_HARD_MS).toBe(10.0);
    expect(ROOM_CPU_BUDGET_MS_PER_TICK).toBe(6.0);
    expect(MOD_HEAP_LIMIT_BYTES).toBe(8 * 1024 * 1024);
    expect(MOD_STACK_LIMIT_BYTES).toBe(512 * 1024);

    expect(SFX_RATE_PER_MOD_PER_SEC).toBe(4);
    expect(SFX_RATE_ROOM_PER_SEC).toBe(12);
    expect(PARTICLES_RATE_PER_MOD_PER_SEC).toBe(10);
    expect(PARTICLES_RATE_ROOM_PER_SEC).toBe(40);
    expect(PARTICLES_COUNT_MAX).toBe(24);
    expect(MAX_VISIBLE_PARTICLES).toBe(300);
    expect(SCREEN_SHAKE_RATE_PER_MOD_PER_SEC).toBe(2);
    expect(SCREEN_SHAKE_INTENSITY_MAX).toBe(1.0);
    expect(SCREEN_SHAKE_MIN_MS).toBe(50);
    expect(SCREEN_SHAKE_MAX_MS).toBe(800);
    expect(ANNOUNCE_COOLDOWN_PER_MOD_SEC).toBe(4);
    expect(ANNOUNCE_COOLDOWN_ROOM_SEC).toBe(1.5);
    expect(ANNOUNCE_MAX_LEN).toBe(80);

    expect(BREAKER_CONSECUTIVE_ERRORS).toBe(3);
    expect(BREAKER_WINDOW_TICKS).toBe(20);
    expect(BREAKER_TIMEOUTS_IN_WINDOW).toBe(3);
    expect(BREAKER_EXTREME_STALL_MS).toBe(15);
    expect(BREAKER_INVALID_CMDS_IN_WINDOW).toBe(50);

    expect(PHASE_DURATIONS).toEqual({
      ROUND_INTRO: 3,
      ROUND_ACTIVE_R1: 75,
      ROUND_ACTIVE_DEFAULT: 85,
      ROUND_END: 4,
      WISH_PHASE: 25,
      COMPILING_BUDGET: 8,
      CARD_REVEAL: 6,
      CARD_REVEAL_PER_CARD: 3,
      MATCH_AWARDS: 20,
    });
    expect(PVE_PHASE_DURATIONS).toEqual({
      WORLD_MAP: 0,
      PVE_TOWN: 0,
      PVE_CROSSROADS: 45,
      STORY_BRIEFING: 35,
      WAVE_CLEAR: 4,
      CHAPTER_COMPLETE: 25,
      CAMPAIGN_VICTORY: 30,
      CAMPAIGN_DEFEAT: 25,
    });

    expect(COMPILE_ATTEMPT1_TIMEOUT_MS).toBe(4500);
    expect(COMPILE_ATTEMPT2_TIMEOUT_MS).toBe(3000);
    expect(COMPILE_TOTAL_BUDGET_MS).toBe(8000);
    expect(COMPILE_GEMINI_MAX_OUTPUT_TOKENS).toBe(8192);
    expect(COMPILE_HTTP_MAX_RESPONSE_BYTES).toBe(131072);
    expect(LLM_CONFIG_MAX_BODY_BYTES).toBe(4 * 1024);

    expect(DEFAULT_PLATFORM_DAILY_COMPILES_PER_IP).toBe(24);
    expect(DEFAULT_PLATFORM_DAILY_COMPILE_CAP).toBe(500);
    expect(PLATFORM_MATCH_COMPILE_CAP).toBe(12);
    expect(PLATFORM_ROOM_HOURLY_COMPILE_CAP).toBe(40);
    expect(DEFAULT_BYOK_MATCH_COMPILE_CAP).toBe(12);
    expect(MAX_BYOK_MATCH_COMPILE_CAP).toBe(20);
    expect(BYOK_ROOM_HOURLY_COMPILE_CAP).toBe(60);
    expect(MAX_ACTIVE_ROOMS_PER_PROCESS).toBe(10);
    expect(DECK_STORE_MAX_ENTRIES).toBe(5000);
    expect(DECK_SCHEMA_VERSION).toBe(1);
    expect(LLM_ALLOWED_HOSTS).toHaveLength(6);
    expect(LLM_MODEL_REGEX.test('gemini-4-hydrogen')).toBe(true);
    expect(LLM_MODEL_REGEX.test('gemini-3.5-flash-lite')).toBe(true);
    expect(LLM_MODEL_REGEX.test('../files#')).toBe(false);
  });

  it('defines exact 6-color bilingual palette, 8 runtime hooks, 22 commands, and expanded Arena sensory enums', () => {
    expect(PLAYER_PALETTE).toHaveLength(6);
    expect(PLAYER_PALETTE.map((p) => p.nameZh)).toEqual([
      '珊瑚红',
      '电光青',
      '青柠绿',
      '琥珀金',
      '紫罗兰',
      '活力橙',
    ]);
    expect(PLAYER_COLORS).toEqual([
      '#FF595E',
      '#00BBF9',
      '#8AC926',
      '#FFCA3A',
      '#9B5DE5',
      '#FF8C42',
    ]);

    expect(MOD_HOOK_NAMES).toHaveLength(8);
    expect(MOD_HOOK_NAMES).toContain('onPlayerHit');
    expect(MOD_HOOK_NAMES).not.toContain('onCleanup');
    expect(MOD_COMMAND_TYPES).toHaveLength(24);
    expect(MOD_COMMAND_TYPES).toContain('addDamage');
    expect(MOD_COMMAND_TYPES).toContain('spawnItem');
    expect(MOD_COMMAND_TYPES).toContain('giveWeapon');
    expect(MOD_COMMAND_TYPES).toContain('addUltimateCharge');
    expect(MOD_COMMAND_TYPES).toContain('setTeamMod');
    expect(MOD_COMMAND_TYPES).toContain('spawnLoot');
    expect(ZONE_EFFECTS).toHaveLength(7);
    expect(SANDBOX_ERROR_CODES).toEqual([
      'BATCH_TOO_LARGE',
      'STORE_TOO_LARGE',
      'TIMEOUT',
      'OOM',
      'STACK_OVERFLOW',
      'RUNTIME_ERROR',
      'INVALID_ENVELOPE',
    ]);

    expect(MAP_PICKUP_KINDS).toHaveLength(13);
    expect(MOD_SFX_IDS).toHaveLength(12);
    expect(ENGINE_SFX_IDS).toHaveLength(57);
    expect(SFX_IDS).toHaveLength(69);
    expect(ENGINE_SFX_IDS).toEqual(
      expect.arrayContaining([
        'wood_crack',
        'wood_shatter',
        'stone_crack',
        'stone_shatter',
        'glass_shatter',
        'barrel_ignite',
        'crystal_shatter',
        'combo_hit',
        'skill_cast',
        'ultimate_burst',
        'ultimate_ready',
        'katana_slash',
        'railgun_fire',
        'frost_cast',
        'event_alert',
        'enemy_ko_crunch',
        'boss_explode_chain',
        'ko_cannon_blast',
        'loot_gold_chime',
        'chest_smash_open',
        'food_chomp',
        'potion_gulp',
        'magic_cast',
        'go_arrow_horn',
        'level_up_fanfare',
        'bargain_seal',
        'titan_transform',
        'char_effort',
        'char_hop',
        'char_hurt',
        'char_focus',
        'char_ko',
        'chalk_draw',
        'chalk_peel',
        'chalk_erase',
      ]),
    );
    expect(ANNOUNCER_VOICE_IDS).toHaveLength(25);
    expect(ANNOUNCER_VOICE_IDS).toEqual(
      expect.arrayContaining([
        'announce_sudden_death',
        'announce_stage_collapse',
        'announce_armor_break',
        'announce_combo',
        'announce_ultimate',
        'announce_event',
        'announce_wave_start',
        'announce_boss_warning',
        'announce_boss_enrage',
        'announce_chapter_clear',
        'announce_campaign_victory',
        'announce_team_defeat',
        'announce_side_quest_clear',
        'announce_easter_egg',
        'go_arrow',
        'boss_defeated',
        'ally_down',
        'level_up',
      ]),
    );
    expect(PLAYABLE_ANNOUNCER_VOICE_IDS).toContain('announce_sudden_death');
    expect(hasAnnouncerAudio('announce_sudden_death')).toBe(true);
    expect(hasAnnouncerAudio('announce_stage_collapse')).toBe(false);
    expect(hasAnnouncerAudio('announce_armor_break')).toBe(false);
    for (const voiceId of PLAYABLE_ANNOUNCER_VOICE_IDS) {
      expect(ANNOUNCER_AUDIO_PATHS[voiceId]).toMatch(/^\/audio\/announcer\/[a-z-]+\.mp3$/);
      expect(ANNOUNCER_AUDIO_PATHS_ZH[voiceId]).toMatch(/^\/audio\/announcer\/zh\/[a-z-]+\.mp3$/);
      expect(getAnnouncerAudioPath(voiceId)).toBe(ANNOUNCER_AUDIO_PATHS[voiceId]);
      expect(getAnnouncerAudioPath(voiceId, 'en')).toBe(ANNOUNCER_AUDIO_PATHS[voiceId]);
      expect(getAnnouncerAudioPath(voiceId, 'zh-CN')).toBe(ANNOUNCER_AUDIO_PATHS_ZH[voiceId]);
    }
    expect(PARTICLE_PRESETS).toHaveLength(30);
    expect(PARTICLE_PRESETS).toEqual(
      expect.arrayContaining([
        'debris_stone',
        'debris_wood',
        'debris_metal',
        'debris_glass',
        'frost',
        'petals',
        'ultimate_aura',
        'enemy_death_burst',
        'boss_explosion_chain',
        'soul_ascend',
        'armor_shatter',
        'ko_blast_cannon',
        'loot_fountain',
        'magic_cast_burst',
        'level_up_pillar',
        'chalk_dust',
      ]),
    );
    expect(MOD_ANNOUNCE_TONES).toHaveLength(4);
    expect(ENGINE_ANNOUNCE_TONES).toHaveLength(5);
  });
});
