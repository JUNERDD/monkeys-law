import { MAP_PICKUP_KINDS, type MapPickupKind } from '../maps/types.js';
import { CORE_WEAPON_RECORDS } from './coreWeapons.js';
import { EXPANDED_WEAPON_RECORDS } from './expandedWeapons.js';
import type { WeaponDef } from './types.js';

// ---------------------------------------------------------------------------
// Unified 13-Weapon Catalog & Deterministic Weighted Selection
// ---------------------------------------------------------------------------

export const WEAPON_RECORDS = {
  ...CORE_WEAPON_RECORDS,
  ...EXPANDED_WEAPON_RECORDS,
} as const satisfies Record<MapPickupKind, WeaponDef>;

export const WEAPON_CATALOG: readonly WeaponDef[] = MAP_PICKUP_KINDS.map(
  (id) => WEAPON_RECORDS[id],
);

export const WEAPON_BY_ID: Readonly<Record<MapPickupKind, WeaponDef>> = WEAPON_RECORDS;

export function getWeaponDef(kind: MapPickupKind): WeaponDef {
  return WEAPON_BY_ID[kind];
}

const TOTAL_WEAPON_WEIGHT = WEAPON_CATALOG.reduce((sum, w) => sum + w.weight, 0);

/**
 * Deterministically picks a weapon kind weighted by rarity/weight using a `[0, 1)` PRNG sample.
 */
export function pickWeightedWeaponKind(
  rngVal: number,
  allowed?: readonly MapPickupKind[],
): MapPickupKind {
  const pool =
    allowed && allowed.length > 0
      ? WEAPON_CATALOG.filter((w) => allowed.includes(w.id))
      : WEAPON_CATALOG;
  const effectivePool = pool.length > 0 ? pool : WEAPON_CATALOG;
  const totalWeight =
    effectivePool === WEAPON_CATALOG
      ? TOTAL_WEAPON_WEIGHT
      : effectivePool.reduce((sum, w) => sum + w.weight, 0);

  const normalized = Number.isFinite(rngVal) ? Math.min(Math.max(rngVal, 0), 0.999999999999) : 0;
  let cursor = normalized * totalWeight;

  for (const weapon of effectivePool) {
    if (cursor < weapon.weight) {
      return weapon.id;
    }
    cursor -= weapon.weight;
  }

  return effectivePool[effectivePool.length - 1]?.id ?? 'hammer';
}
