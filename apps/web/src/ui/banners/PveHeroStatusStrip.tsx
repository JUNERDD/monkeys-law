import { COMPANION_BY_ID, PVE_ARMORY_WEAPON_BY_ID } from '@monkeys-law/shared';
import type {
  CompanionId,
  PackedPlayer,
  PackedPveState,
  PveArmoryWeaponId,
} from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';

export interface PveHeroStatusStripProps {
  readonly localPlayer: PackedPlayer;
  readonly pveState: PackedPveState;
}

function PveHeroStatusStripInner({ localPlayer, pveState }: PveHeroStatusStripProps): JSX.Element {
  const { locale, messages } = useI18n();
  const maxHp = Math.max(1, Math.round(localPlayer.maxHp ?? 100));
  const hp = Math.max(0, Math.min(maxHp, Math.round(localPlayer.hp ?? maxHp)));
  const maxMana = Math.max(1, Math.round(localPlayer.maxMana ?? 100));
  const mana = Math.max(0, Math.min(maxMana, Math.round(localPlayer.mana ?? maxMana)));
  const level = localPlayer.level ?? pveState.heroProgress?.[localPlayer.id]?.level ?? 1;
  const potions = localPlayer.potions ?? pveState.heroProgress?.[localPlayer.id]?.potions ?? 0;
  const tonics = localPlayer.tonics ?? pveState.heroProgress?.[localPlayer.id]?.tonics ?? 0;
  const gold = pveState.partyGold ?? 0;
  const isTitan = (localPlayer.titanTicks ?? 0) > 0;

  const companionId =
    localPlayer.companionId ?? pveState.heroProgress?.[localPlayer.id]?.equippedCompanionId ?? null;
  const weaponId =
    localPlayer.pveWeaponId ?? pveState.heroProgress?.[localPlayer.id]?.equippedWeaponId ?? null;

  const companionDef =
    companionId && companionId in COMPANION_BY_ID
      ? COMPANION_BY_ID[companionId as CompanionId]
      : null;
  const forgedCompanion =
    !companionDef && companionId ? pveState.forgedGear?.find((g) => g.id === companionId) : null;
  const weaponDef =
    weaponId && weaponId in PVE_ARMORY_WEAPON_BY_ID
      ? PVE_ARMORY_WEAPON_BY_ID[weaponId as PveArmoryWeaponId]
      : null;
  const forgedWeapon =
    !weaponDef && weaponId ? pveState.forgedGear?.find((g) => g.id === weaponId) : null;

  const companionLabel = companionDef
    ? `${companionDef.emoji} ${pickBilingualText(companionDef.name, companionDef.nameZh, locale)}`
    : forgedCompanion
      ? `🐾 ${pickBilingualText(forgedCompanion.name, forgedCompanion.nameZh, locale)}`
      : null;
  const weaponLabel = weaponDef
    ? `${weaponDef.emoji} ${pickBilingualText(weaponDef.name, weaponDef.nameZh, locale)}`
    : forgedWeapon
      ? `⚔️ ${pickBilingualText(forgedWeapon.name, forgedWeapon.nameZh, locale)}`
      : null;

  return (
    <aside
      data-testid="pve-hero-status-strip"
      aria-label={messages.pve.heroStatsTitle}
      className="pointer-events-none fixed left-3 bottom-14 z-30 flex w-[264px] max-w-[calc(100vw-24px)] flex-col gap-1.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-panel-glass)] p-2.5 shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)]"
    >
      <div className="flex items-center justify-between gap-1.5 text-[11px] font-extrabold tabular-nums">
        <div className="flex items-center gap-1.5">
          <span className="rounded-md border border-[#f4c430]/70 bg-[#2a210a] px-1.5 py-0.5 text-[10px] text-[#f4c430]">
            {messages.pve.levelShort(level)}
          </span>
          {isTitan && (
            <span className="animate-pulse rounded-md bg-[#ea580c] px-1.5 py-0.5 text-[10px] text-white">
              ⚗️ {messages.pve.titanActiveBadge}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-[10px]">
          <span className="text-[#f4c430]">🪙{gold}</span>
          <span className="text-[#fda4af]">🧪{potions}</span>
          <span className="text-[#fdba74]">⚗️{tonics}</span>
        </div>
      </div>

      {/* Real HP Bar */}
      <div>
        <div className="flex items-center justify-between text-[10px] font-extrabold tabular-nums">
          <span className="text-[#4ade80]">{messages.pve.hpLabel}</span>
          <span className="text-[var(--ink-primary)]">
            {hp}/{maxHp}
          </span>
        </div>
        <div className="mt-0.5 h-2 w-full overflow-hidden rounded-full border border-[#09120c] bg-[#0e1a13]">
          <div
            className="h-full origin-left bg-gradient-to-r from-[#dc2626] via-[#ef4444] to-[#22c55e] transition-transform duration-150"
            style={{ transform: `scaleX(${hp / maxHp})` }}
          />
        </div>
      </div>

      {/* Blue Mana Bar */}
      <div>
        <div className="flex items-center justify-between text-[10px] font-extrabold tabular-nums">
          <span className="text-[#38bdf8]">{messages.pve.manaLabel}</span>
          <span className="text-[#bae6fd]">
            {mana}/{maxMana}
          </span>
        </div>
        <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full border border-[#09120c] bg-[#0e1a13]">
          <div
            className="h-full origin-left bg-gradient-to-r from-[#0284c7] to-[#38bdf8] transition-transform duration-150"
            style={{ transform: `scaleX(${mana / maxMana})` }}
          />
        </div>
      </div>

      {/* Active Weapon & Spirit Companion Pills */}
      {(weaponLabel || companionLabel) && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5 text-[10px] font-bold">
          {weaponLabel && (
            <span className="max-w-full truncate rounded-md border border-[var(--border-hairline)] bg-[var(--surface-input)] px-1.5 py-0.5 text-[var(--ink-primary)]">
              {weaponLabel}
            </span>
          )}
          {companionLabel && (
            <span className="max-w-full truncate rounded-md border border-[#38bdf8]/45 bg-[#0c2334] px-1.5 py-0.5 text-[#7dd3fc]">
              {companionLabel}
            </span>
          )}
        </div>
      )}
    </aside>
  );
}

export const PveHeroStatusStrip = memo(PveHeroStatusStripInner);
