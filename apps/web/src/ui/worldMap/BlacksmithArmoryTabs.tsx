import { COMPANION_CATALOG, PVE_SHOP_CONSUMABLE_PRICES } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { ArmoryWeaponsTab, formatStatDelta } from './ArmoryWeaponsTab.js';
import type { ArmoryTabProps } from './ArmoryWeaponsTab.js';

export { ArmoryWeaponsTab };
export type { ArmoryTabProps };

export function ArmoryCompanionsTab({
  heroProgress,
  partyGold,
  onEquipLoadout,
  onBuyItem,
}: ArmoryTabProps): JSX.Element {
  const { locale, messages } = useI18n();
  const unlockedCompanions = new Set(heroProgress.unlockedCompanionIds);

  return (
    <div className="va-scrollbar grid max-h-[54vh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
      {COMPANION_CATALOG.map((companion) => {
        const owned = unlockedCompanions.has(companion.id);
        const equipped = heroProgress.equippedCompanionId === companion.id;
        const canBuy = !owned && partyGold >= companion.shopCost;
        return (
          <div
            key={companion.id}
            style={{ borderColor: equipped ? companion.accentColor : undefined }}
            className={`flex flex-col justify-between gap-2 rounded-xl border-[2.5px] p-3 shadow-[0_3px_0_#12100e] ${
              equipped
                ? 'bg-[var(--surface-elevated)] ring-1 ring-[#181412]'
                : 'border-[#181412] bg-[var(--surface-input)]/95'
            }`}
          >
            <div>
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  style={{
                    backgroundColor: `${companion.primaryColor}33`,
                    color: companion.accentColor,
                  }}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#181412] shadow-[0_2px_0_#12100e]"
                >
                  <ArenaIcon name="spark" size={16} />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-extrabold text-[var(--ink-primary)]">
                    {pickBilingualText(companion.name, companion.nameZh, locale)}
                  </div>
                  <div
                    style={{ color: companion.accentColor }}
                    className="truncate text-[10px] font-bold"
                  >
                    {pickBilingualText(companion.subtitle, companion.subtitleZh, locale)} ·{' '}
                    {formatStatDelta(companion.statBonus)}
                  </div>
                </div>
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-[var(--ink-muted)]">
                {pickBilingualText(companion.description, companion.descriptionZh, locale)}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              {equipped ? (
                <button
                  type="button"
                  onClick={() => onEquipLoadout({ companionId: null })}
                  className="va-btn-brawler-utility cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
                >
                  {messages.pve.unequipAction}
                </button>
              ) : owned ? (
                <button
                  type="button"
                  onClick={() => onEquipLoadout({ companionId: companion.id })}
                  className="va-btn-brawler-primary cursor-pointer rounded-lg px-3 py-1 text-[11px] font-extrabold"
                >
                  {messages.pve.equipAction}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => onBuyItem('spirit_companion', companion.id)}
                  className="va-btn-brawler-gold cursor-pointer rounded-lg px-3 py-1 text-[11px] font-extrabold disabled:cursor-default disabled:opacity-45"
                >
                  {messages.pve.buyAction(companion.shopCost)}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ArmoryForgedTab({
  heroProgress,
  forgedGear,
  onEquipLoadout,
}: ArmoryTabProps): JSX.Element {
  const { locale, messages } = useI18n();
  if (forgedGear.length === 0) {
    return (
      <div className="rounded-xl border-2 border-dashed border-[#181412] bg-[var(--surface-input)]/85 p-6 text-center text-[13px] font-semibold text-[var(--ink-muted)]">
        {messages.pve.forgedEmptyHint}
      </div>
    );
  }
  return (
    <div className="va-scrollbar grid max-h-[54vh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
      {forgedGear.map((gear) => {
        const equipped =
          gear.slot === 'weapon'
            ? heroProgress.equippedWeaponId === gear.id
            : heroProgress.equippedCompanionId === gear.id;
        return (
          <div
            key={gear.id}
            className="flex flex-col justify-between gap-2 rounded-xl border-[2.5px] border-[#181412] bg-[#1b1128]/95 p-3 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#a855f7]/55"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[#f5d0fe]">
                  <ArenaIcon name="paw" size={14} className="shrink-0 text-[#f4c430]" />
                  <span>{pickBilingualText(gear.name, gear.nameZh, locale)}</span>
                </span>
                <span className="rounded-full border border-[#181412] bg-[#581c87] px-2 py-0.5 text-[10px] font-bold uppercase text-[#e9d5ff]">
                  {gear.element}
                </span>
              </div>
              <div className="mt-1 text-[10px] font-extrabold text-[#fde047]">
                {formatStatDelta(gear.statDelta)}
              </div>
              <p className="mt-1 text-[11px] text-[#e9d5ff]/85">
                {pickBilingualText(gear.flavor, gear.flavorZh, locale)}
              </p>
              <p className="mt-1 text-[10px] font-semibold text-[#fca5a5]">
                {messages.pve.crossroadsCurseLabel}:{' '}
                {pickBilingualText(gear.curseSummary, gear.curseSummaryZh, locale)}
              </p>
            </div>
            <div className="flex justify-end">
              {equipped ? (
                <span className="inline-flex items-center gap-1 rounded-lg border border-[#181412] bg-[#0e3322] px-2.5 py-1 text-[11px] font-extrabold text-[#5ee08d]">
                  <ArenaIcon name="check" size={11} />
                  <span>{messages.pve.equippedBadge}</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onEquipLoadout(
                      gear.slot === 'weapon' ? { weaponId: gear.id } : { companionId: gear.id },
                    )
                  }
                  className="cursor-pointer rounded-lg border-2 border-[#181412] bg-[#a855f7] px-3 py-1 text-[11px] font-extrabold text-white shadow-[0_2.5px_0_#12100e] hover:bg-[#9333ea]"
                >
                  {messages.pve.equipAction}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ArmorySuppliesTab({
  heroProgress,
  partyGold,
  onBuyItem,
}: ArmoryTabProps): JSX.Element {
  const { messages } = useI18n();
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="flex flex-col justify-between gap-3 rounded-xl border-[2.5px] border-[#181412] bg-[#241016]/95 p-4 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#fb7185]/40">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[14px] font-extrabold text-[var(--ink-primary)]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-[#181412] bg-[#3f1622] text-[#fb7185]">
                <ArenaIcon name="potion" size={15} />
              </span>
              <span>{messages.pve.potionName}</span>
            </span>
            <span className="rounded-full border border-[#181412] bg-[#3f1622] px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums text-[#fda4af]">
              {messages.pve.pocketCount(heroProgress.potions, 5)}
            </span>
          </div>
          <p className="mt-1.5 text-[12px] text-[var(--ink-muted)]">{messages.pve.potionDesc}</p>
        </div>
        <button
          type="button"
          data-testid="buy-potion-btn"
          disabled={heroProgress.potions >= 5 || partyGold < PVE_SHOP_CONSUMABLE_PRICES.potion_heal}
          onClick={() => onBuyItem('potion_heal')}
          className="w-full cursor-pointer rounded-xl border-2 border-[#181412] bg-[#e11d48] py-2 text-[12px] font-extrabold text-white shadow-[0_3px_0_#12100e] hover:bg-[#be123c] disabled:cursor-default disabled:opacity-45"
        >
          {messages.pve.buyAction(PVE_SHOP_CONSUMABLE_PRICES.potion_heal)}
        </button>
      </div>

      <div className="flex flex-col justify-between gap-3 rounded-xl border-[2.5px] border-[#181412] bg-[#26160c]/95 p-4 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#fb923c]/40">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[14px] font-extrabold text-[var(--ink-primary)]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-[#181412] bg-[#422310] text-[#fb923c]">
                <ArenaIcon name="tonic" size={15} />
              </span>
              <span>{messages.pve.tonicName}</span>
            </span>
            <span className="rounded-full border border-[#181412] bg-[#422310] px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums text-[#fdba74]">
              {messages.pve.pocketCount(heroProgress.tonics, 5)}
            </span>
          </div>
          <p className="mt-1.5 text-[12px] text-[var(--ink-muted)]">{messages.pve.tonicDesc}</p>
        </div>
        <button
          type="button"
          data-testid="buy-tonic-btn"
          disabled={heroProgress.tonics >= 5 || partyGold < PVE_SHOP_CONSUMABLE_PRICES.titan_tonic}
          onClick={() => onBuyItem('titan_tonic')}
          className="w-full cursor-pointer rounded-xl border-2 border-[#181412] bg-[#ea580c] py-2 text-[12px] font-extrabold text-white shadow-[0_3px_0_#12100e] hover:bg-[#c2410c] disabled:cursor-default disabled:opacity-45"
        >
          {messages.pve.buyAction(PVE_SHOP_CONSUMABLE_PRICES.titan_tonic)}
        </button>
      </div>
    </div>
  );
}
