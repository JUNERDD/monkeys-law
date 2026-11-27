import { STAGE_DESTRUCTIBLE_REBUILD_SEC, TICK_RATE } from '@monkeys-law/shared';

export const STAGE_ITEM_ENTITY_RADIUS = 18;
export const CRUMBLE_DELAY_SEC = 1.15;
export const CRUMBLE_RESPAWN_SEC = 4.2;
export const LAVA_LOW_Y = 760;
export const LAVA_HIGH_Y = 440;
export const LAVA_WARN_Y = 580;
export const LAVA_CYCLE_SEC = 14;
export const SEESAW_MAX_TILT_RAD = 0.28;
export const DESTRUCTIBLE_REBUILD_TICKS = Math.round(STAGE_DESTRUCTIBLE_REBUILD_SEC * TICK_RATE);
