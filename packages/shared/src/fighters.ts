import { CHALLENGER_FIGHTER_CATALOG } from './fightersChallengers.js';
import {
  CHALLENGER_FIGHTER_IDS,
  CORE_FIGHTER_CATALOG,
  CORE_FIGHTER_IDS,
  DEFAULT_FIGHTER_ID,
  FIGHTER_IDS,
  type ChallengerFighterId,
  type CoreFighterId,
  type FighterDef,
  type FighterId,
} from './fightersCore.js';

export * from './fightersCore.js';
export * from './fightersChallengers.js';
export * from './fightersAwakening.js';

export const FIGHTER_CATALOG: readonly FighterDef[] = [
  ...CORE_FIGHTER_CATALOG,
  ...CHALLENGER_FIGHTER_CATALOG,
] as const;

const FIGHTER_ID_SET: ReadonlySet<string> = new Set<string>(FIGHTER_IDS);
const CORE_FIGHTER_ID_SET: ReadonlySet<string> = new Set<string>(CORE_FIGHTER_IDS);
const CHALLENGER_FIGHTER_ID_SET: ReadonlySet<string> = new Set<string>(CHALLENGER_FIGHTER_IDS);

export const FIGHTER_BY_ID: Readonly<Record<FighterId, FighterDef>> = Object.fromEntries(
  FIGHTER_CATALOG.map((fighter) => [fighter.id, fighter]),
) as Record<FighterId, FighterDef>;

export function isFighterId(value: unknown): value is FighterId {
  return typeof value === 'string' && FIGHTER_ID_SET.has(value);
}

export function isCoreFighterId(value: unknown): value is CoreFighterId {
  return typeof value === 'string' && CORE_FIGHTER_ID_SET.has(value);
}

export function isChallengerFighterId(value: unknown): value is ChallengerFighterId {
  return typeof value === 'string' && CHALLENGER_FIGHTER_ID_SET.has(value);
}

export function getFighterDef(id: FighterId): FighterDef {
  return FIGHTER_BY_ID[id];
}

/**
 * Deterministically assigns one of the 6 core starter fighters to a player slot index.
 */
export function getDefaultFighterForSlot(slotIndex: number): FighterId {
  if (!Number.isFinite(slotIndex)) {
    return DEFAULT_FIGHTER_ID;
  }
  const len = CORE_FIGHTER_IDS.length;
  const idx = ((Math.trunc(slotIndex) % len) + len) % len;
  return CORE_FIGHTER_IDS[idx] ?? DEFAULT_FIGHTER_ID;
}
