import { COMPANION_BY_ID, PVE_ARMORY_WEAPON_BY_ID } from '@monkeys-law/shared';
import type {
  CompanionId,
  PackedPlayer,
  PackedPveState,
  PveArmoryWeaponId,
} from '@monkeys-law/shared';
import { pickBilingualText } from '../../i18n/serverText.js';
import type { HeroMedallionKind } from './PvePartyHudParts.js';

export const SLOT_ACCENT_FALLBACKS: readonly string[] = [
  '#F59E0B',
  '#22C55E',
  '#EF4444',
  '#38BDF8',
];

export interface ResolvedHeroMedallion {
  readonly kind: HeroMedallionKind;
  readonly count: number;
  readonly companionId: CompanionId | null;
  readonly companionEmoji: string | null;
  readonly summaryLabel: string;
}

export function resolveHeroMedallion(
  player: PackedPlayer,
  pveState: PackedPveState | null,
  locale: 'en' | 'zh-CN',
  potions: number,
  tonics: number,
  isTitan: boolean,
): ResolvedHeroMedallion {
  const heroProg = pveState?.heroProgress?.[player.id];
  const weaponId = player.pveWeaponId ?? heroProg?.equippedWeaponId ?? null;
  const companionId = player.companionId ?? heroProg?.equippedCompanionId ?? null;

  const weaponDef =
    weaponId && weaponId in PVE_ARMORY_WEAPON_BY_ID
      ? PVE_ARMORY_WEAPON_BY_ID[weaponId as PveArmoryWeaponId]
      : null;
  const forgedWeapon =
    !weaponDef && weaponId ? pveState?.forgedGear?.find((g) => g.id === weaponId) : null;
  const companionDef =
    companionId && companionId in COMPANION_BY_ID
      ? COMPANION_BY_ID[companionId as CompanionId]
      : null;
  const forgedCompanion =
    !companionDef && companionId ? pveState?.forgedGear?.find((g) => g.id === companionId) : null;

  const weaponName = weaponDef
    ? pickBilingualText(weaponDef.name, weaponDef.nameZh, locale)
    : forgedWeapon
      ? pickBilingualText(forgedWeapon.name, forgedWeapon.nameZh, locale)
      : null;
  const companionName = companionDef
    ? pickBilingualText(companionDef.name, companionDef.nameZh, locale)
    : forgedCompanion
      ? pickBilingualText(forgedCompanion.name, forgedCompanion.nameZh, locale)
      : null;
  const resolvedCompanionId: CompanionId | null = companionDef ? companionDef.id : null;
  const hasCompanion = Boolean(companionDef || forgedCompanion);
  const companionEmoji = companionDef ? companionDef.emoji : forgedCompanion ? '🐾' : null;

  const detailParts: string[] = [];
  if (tonics > 0) detailParts.push(`${pickBilingualText('Tonic', '狂暴饮', locale)} ×${tonics}`);
  if (potions > 0) detailParts.push(`${pickBilingualText('Potion', '药水', locale)} ×${potions}`);
  if (companionName) detailParts.push(companionName);
  if (weaponName) detailParts.push(weaponName);
  const summaryLabel =
    detailParts.length > 0
      ? detailParts.join(' · ')
      : pickBilingualText('Empty Slot', '空槽位', locale);

  if (isTitan) {
    return {
      kind: 'titan',
      count: tonics,
      companionId: resolvedCompanionId,
      companionEmoji,
      summaryLabel,
    };
  }
  if (tonics > 0) {
    return {
      kind: 'tonic',
      count: tonics,
      companionId: resolvedCompanionId,
      companionEmoji,
      summaryLabel,
    };
  }
  if (potions > 0) {
    return {
      kind: 'potion',
      count: potions,
      companionId: resolvedCompanionId,
      companionEmoji,
      summaryLabel,
    };
  }
  if (hasCompanion) {
    return {
      kind: 'companion',
      count: 0,
      companionId: resolvedCompanionId,
      companionEmoji,
      summaryLabel,
    };
  }
  if (weaponName) {
    return {
      kind: 'weapon',
      count: 0,
      companionId: null,
      companionEmoji: null,
      summaryLabel,
    };
  }
  return { kind: 'empty', count: 0, companionId: null, companionEmoji: null, summaryLabel };
}

export function pveHeroCardSignature(p: PackedPlayer, pveState: PackedPveState | null): string {
  const heroProg = pveState?.heroProgress?.[p.id];
  return `${p.id}|${p.name}|${p.color}|${p.fighterId}|${p.enemyKind ?? ''}|${p.lifecycle}|${Math.round(p.hp ?? 0)}|${Math.round(p.maxHp ?? 0)}|${Math.round(p.mana ?? 0)}|${Math.round(p.maxMana ?? 0)}|${p.level ?? heroProg?.level ?? 1}|${heroProg?.xp ?? 0}|${heroProg?.xpToNext ?? 0}|${p.potions ?? heroProg?.potions ?? 0}|${p.tonics ?? heroProg?.tonics ?? 0}|${p.pveWeaponId ?? heroProg?.equippedWeaponId ?? ''}|${p.companionId ?? heroProg?.equippedCompanionId ?? ''}|${p.titanTicks ?? 0}|${Math.round(p.ultimateCharge ?? 0)}|${Math.round((p.downedReviveProgress ?? 0) * 100)}|${pveState?.partyGold ?? 0}`;
}
