import type { PveArmoryWeaponDef, PveArmoryWeaponId } from './armoryTypes.js';
import { PVE_ARMORY_WEAPONS } from './armoryWeapons.js';

export * from './armoryTypes.js';
export { PVE_ARMORY_WEAPONS };

export const PVE_ARMORY_WEAPON_BY_ID: Readonly<Record<PveArmoryWeaponId, PveArmoryWeaponDef>> =
  Object.fromEntries(PVE_ARMORY_WEAPONS.map((w) => [w.id, w])) as Record<
    PveArmoryWeaponId,
    PveArmoryWeaponDef
  >;

export function getPveArmoryWeapon(id: PveArmoryWeaponId): PveArmoryWeaponDef {
  return PVE_ARMORY_WEAPON_BY_ID[id];
}
