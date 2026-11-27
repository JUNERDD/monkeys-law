import type { FighterDef } from '@monkeys-law/shared';

export const FIGHTER_STAT_MIN_PCT = 20;
export const FIGHTER_STAT_MAX_PCT = 100;

export interface FighterStatBars {
  readonly weightPct: number;
  readonly speedPct: number;
  readonly totalJumps: number;
}

function clampStatPct(rawPct: number): number {
  return Math.min(FIGHTER_STAT_MAX_PCT, Math.max(FIGHTER_STAT_MIN_PCT, Math.round(rawPct)));
}

/**
 * Normalizes fighter weight, run speed, and jump count into consistent display bars
 * across the Start Screen spotlight and Lobby Fighter Picker cards.
 */
export function computeFighterStatBars(
  fighter: Pick<FighterDef, 'weight' | 'runSpeed' | 'airJumps'>,
): FighterStatBars {
  return {
    weightPct: clampStatPct(((fighter.weight - 0.7) / 0.65) * 100),
    speedPct: clampStatPct(((fighter.runSpeed - 300) / 170) * 100),
    totalJumps: 1 + fighter.airJumps,
  };
}
