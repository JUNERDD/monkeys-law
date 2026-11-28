import {
  COMPANION_BY_ID,
  FIGHTER_AWAKENING_BY_ID,
  PVE_ARMORY_WEAPON_BY_ID,
} from '@monkeys-law/shared';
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
import { CompanionGlyph, StatPillGlyph } from '../icons/hudEmblems.js';
import { GoldCoinPouchIcon } from './PvePartyHudParts.js';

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
  const isAwakened =
    (localPlayer.awakenedTier ?? 0) > 0 ||
    Boolean(pveState.epochState?.awakenedFighterIds.includes(localPlayer.fighterId));
  const awakeningDef = isAwakened ? FIGHTER_AWAKENING_BY_ID[localPlayer.fighterId] : null;
  const awakeningTitle = awakeningDef
    ? pickBilingualText(awakeningDef.resonanceTitle, awakeningDef.resonanceTitleZh, locale)
    : null;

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

  const companionName = companionDef
    ? pickBilingualText(companionDef.name, companionDef.nameZh, locale)
    : forgedCompanion
      ? pickBilingualText(forgedCompanion.name, forgedCompanion.nameZh, locale)
      : null;
  const weaponName = weaponDef
    ? pickBilingualText(weaponDef.name, weaponDef.nameZh, locale)
    : forgedWeapon
      ? pickBilingualText(forgedWeapon.name, forgedWeapon.nameZh, locale)
      : null;

  return (
    <aside
      data-testid="pve-hero-status-strip"
      aria-label={messages.pve.heroStatsTitle}
      className="va-overworld-hero-plaque pointer-events-none fixed left-3 bottom-14 z-30 flex w-[264px] max-w-[calc(100vw-24px)] flex-col gap-1.5 rounded-xl p-2.5"
    >
      <div className="flex items-center justify-between gap-1.5 text-[11px] font-extrabold tabular-nums">
        <div className="flex items-center gap-1.5">
          <span className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#2a210a] px-1.5 py-0.5 text-[10px] font-black text-[#f4c430] shadow-[0_1.5px_0_#12100e]">
            {messages.pve.levelShort(level)}
          </span>
          {isTitan && (
            <span className="inline-flex animate-pulse items-center gap-1 rounded-[6px] border-[1.5px] border-[#181412] bg-[#ea580c] px-1.5 py-0.5 text-[10px] font-black text-white shadow-[0_1.5px_0_#12100e]">
              <StatPillGlyph kind="tonic" size={12} className="shrink-0" />
              <span>{messages.pve.titanActiveBadge}</span>
            </span>
          )}
          {awakeningTitle && awakeningDef && (
            <span
              data-testid="pve-awakening-title-badge"
              style={{ borderColor: awakeningDef.rimStrokeHex, color: awakeningDef.rimStrokeHex }}
              className="inline-flex max-w-[140px] items-center truncate rounded-[6px] border-[1.5px] bg-[#1b150b] px-1.5 py-0.5 text-[9.5px] font-black shadow-[0_1.5px_0_#12100e]"
            >
              {awakeningTitle}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-[10px] font-black">
          <span className="inline-flex items-center gap-0.5 text-[#f4c430]">
            <GoldCoinPouchIcon />
            <span>{gold}</span>
          </span>
          <span className="inline-flex items-center gap-0.5 text-[#fda4af]">
            <StatPillGlyph kind="potion" size={13} className="shrink-0" />
            <span>{potions}</span>
          </span>
          <span className="inline-flex items-center gap-0.5 text-[#fdba74]">
            <StatPillGlyph kind="tonic" size={13} className="shrink-0" />
            <span>{tonics}</span>
          </span>
        </div>
      </div>

      {/* Real HP Bar */}
      <div>
        <div className="flex items-center justify-between text-[10px] font-extrabold tabular-nums">
          <span className="text-[#5ee08d]">{messages.pve.hpLabel}</span>
          <span className="text-[var(--ink-primary)]">
            {hp}/{maxHp}
          </span>
        </div>
        <div className="relative mt-0.5 h-2.5 w-full overflow-hidden rounded-[3px] border-[2px] border-[#181412] bg-[#14100e] shadow-[0_1.5px_0_#12100e]">
          <div
            className="relative h-full origin-left bg-gradient-to-r from-[#dc2626] via-[#ef4444] to-[#22c55e] transition-transform duration-150"
            style={{ transform: `scaleX(${hp / maxHp})` }}
          >
            <div className="h-[2.5px] w-full bg-[#fffdf5]/45" />
          </div>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-[#181412]/50"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#181412]/55"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-[#181412]/50"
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
        <div className="relative mt-0.5 h-2 w-full overflow-hidden rounded-[3px] border-[2px] border-[#181412] bg-[#10161c] shadow-[0_1.5px_0_#12100e]">
          <div
            className="relative h-full origin-left bg-gradient-to-r from-[#0284c7] to-[#38bdf8] transition-transform duration-150"
            style={{ transform: `scaleX(${mana / maxMana})` }}
          >
            <div className="h-[2px] w-full bg-[#e0f2fe]/60" />
          </div>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-[#181412]/50"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-[#181412]/50"
          />
        </div>
      </div>

      {/* Active Weapon & Spirit Companion Pills */}
      {(weaponName || companionName) && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5 text-[10px] font-extrabold">
          {weaponName && (
            <span className="inline-flex max-w-full items-center gap-1 rounded-[6px] border-[1.5px] border-[#181412] bg-[#131d17] px-1.5 py-0.5 text-[var(--ink-primary)] shadow-[0_1.5px_0_#12100e]">
              <StatPillGlyph kind="weapon" size={12} className="shrink-0" />
              <span className="truncate">{weaponName}</span>
            </span>
          )}
          {companionName && (
            <span className="inline-flex max-w-full items-center gap-1 rounded-[6px] border-[1.5px] border-[#181412] bg-[#102636] px-1.5 py-0.5 text-[#7dd3fc] shadow-[0_1.5px_0_#12100e]">
              <CompanionGlyph
                companionId={companionDef ? companionDef.id : null}
                size={13}
                className="shrink-0"
              />
              <span className="truncate">{companionName}</span>
            </span>
          )}
        </div>
      )}
    </aside>
  );
}

export const PveHeroStatusStrip = memo(PveHeroStatusStripInner);
