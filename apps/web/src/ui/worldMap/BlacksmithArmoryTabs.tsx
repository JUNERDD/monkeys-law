import {
  COMPANION_CATALOG,
  PVE_ARMORY_WEAPONS,
  PVE_SHOP_CONSUMABLE_PRICES,
} from '@monkeys-law/shared';
import type {
  ForgedPveGear,
  HeroPveProgress,
  PveShopItemKind,
  PveStatDelta,
} from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';

export interface ArmoryTabProps {
  readonly heroProgress: HeroPveProgress;
  readonly partyGold: number;
  readonly forgedGear: readonly ForgedPveGear[];
  readonly onEquipLoadout: (payload: {
    readonly weaponId?: string;
    readonly companionId?: string | null;
  }) => void;
  readonly onBuyItem: (itemKind: PveShopItemKind, itemId?: string) => void;
}

function formatStatDelta(delta: PveStatDelta): string {
  const parts: string[] = [];
  if (delta.str !== 0) parts.push(`${delta.str > 0 ? '+' : ''}${delta.str} STR`);
  if (delta.mag !== 0) parts.push(`${delta.mag > 0 ? '+' : ''}${delta.mag} MAG`);
  if (delta.def !== 0) parts.push(`${delta.def > 0 ? '+' : ''}${delta.def} DEF`);
  if (delta.agi !== 0) parts.push(`${delta.agi > 0 ? '+' : ''}${delta.agi} AGI`);
  return parts.join(' · ') || '—';
}

export function ArmoryWeaponsTab({
  heroProgress,
  partyGold,
  onEquipLoadout,
  onBuyItem,
}: ArmoryTabProps): JSX.Element {
  const { locale, messages } = useI18n();
  const unlockedWeapons = new Set(heroProgress.unlockedWeaponIds);

  return (
    <div className="grid max-h-[54vh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
      {PVE_ARMORY_WEAPONS.map((weapon) => {
        const owned = unlockedWeapons.has(weapon.id) || weapon.shopCost === 0;
        const equipped = heroProgress.equippedWeaponId === weapon.id;
        const meetsLevel = heroProgress.level >= weapon.levelReq;
        const canBuy = !owned && meetsLevel && partyGold >= weapon.shopCost;
        return (
          <div
            key={weapon.id}
            style={{ borderColor: equipped ? weapon.accentHex : undefined }}
            className={`flex flex-col justify-between gap-2 rounded-xl border p-3 ${
              equipped
                ? 'bg-[var(--surface-elevated)] ring-1 ring-[#f4c430]/70'
                : 'border-[var(--border-hairline)] bg-[var(--surface-input)]/90'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span aria-hidden="true" className="text-xl leading-none">
                    {weapon.emoji}
                  </span>
                  <div>
                    <div className="text-[13px] font-extrabold text-[var(--ink-primary)]">
                      {pickBilingualText(weapon.name, weapon.nameZh, locale)}
                    </div>
                    <div
                      style={{ color: weapon.accentHex }}
                      className="text-[10px] font-extrabold uppercase tracking-wide"
                    >
                      {formatStatDelta(weapon.statDelta)}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2 py-0.5 text-[10px] font-bold text-[var(--ink-muted)]">
                  {messages.pve.levelReqLabel(weapon.levelReq)}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-[var(--ink-muted)]">
                {pickBilingualText(weapon.description, weapon.descriptionZh, locale)}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              {equipped ? (
                <span className="rounded-lg bg-[#10b981]/20 px-2.5 py-1 text-[11px] font-extrabold text-[#34d399]">
                  {messages.pve.equippedBadge}
                </span>
              ) : owned ? (
                <button
                  type="button"
                  disabled={!meetsLevel}
                  onClick={() => onEquipLoadout({ weaponId: weapon.id })}
                  className="cursor-pointer rounded-lg bg-[var(--accent-primary)] px-3 py-1 text-[11px] font-extrabold text-[var(--accent-ink)] disabled:cursor-default disabled:opacity-45"
                >
                  {messages.pve.equipAction}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => onBuyItem('armory_weapon', weapon.id)}
                  className="cursor-pointer rounded-lg border border-[#f4c430]/70 bg-[#2a210a] px-3 py-1 text-[11px] font-extrabold text-[#f4c430] hover:bg-[#3a2d10] disabled:cursor-default disabled:opacity-45"
                >
                  {messages.pve.buyAction(weapon.shopCost)}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ArmoryCompanionsTab({
  heroProgress,
  partyGold,
  onEquipLoadout,
  onBuyItem,
}: ArmoryTabProps): JSX.Element {
  const { locale, messages } = useI18n();
  const unlockedCompanions = new Set(heroProgress.unlockedCompanionIds);

  return (
    <div className="grid max-h-[54vh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
      {COMPANION_CATALOG.map((companion) => {
        const owned = unlockedCompanions.has(companion.id);
        const equipped = heroProgress.equippedCompanionId === companion.id;
        const canBuy = !owned && partyGold >= companion.shopCost;
        return (
          <div
            key={companion.id}
            style={{ borderColor: equipped ? companion.accentColor : undefined }}
            className={`flex flex-col justify-between gap-2 rounded-xl border p-3 ${
              equipped
                ? 'bg-[var(--surface-elevated)] ring-1 ring-[#38bdf8]/75'
                : 'border-[var(--border-hairline)] bg-[var(--surface-input)]/90'
            }`}
          >
            <div>
              <div className="flex items-center gap-2">
                <span
                  style={{
                    backgroundColor: `${companion.primaryColor}33`,
                    borderColor: companion.accentColor,
                  }}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-lg"
                >
                  {companion.emoji}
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
                  className="cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  {messages.pve.unequipAction}
                </button>
              ) : owned ? (
                <button
                  type="button"
                  onClick={() => onEquipLoadout({ companionId: companion.id })}
                  className="cursor-pointer rounded-lg bg-[var(--accent-primary)] px-3 py-1 text-[11px] font-extrabold text-[var(--accent-ink)]"
                >
                  {messages.pve.equipAction}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => onBuyItem('spirit_companion', companion.id)}
                  className="cursor-pointer rounded-lg border border-[#f4c430]/70 bg-[#2a210a] px-3 py-1 text-[11px] font-extrabold text-[#f4c430] hover:bg-[#3a2d10] disabled:cursor-default disabled:opacity-45"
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
      <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-input)]/75 p-6 text-center text-[13px] font-semibold text-[var(--ink-muted)]">
        {messages.pve.forgedEmptyHint}
      </div>
    );
  }
  return (
    <div className="grid max-h-[54vh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
      {forgedGear.map((gear) => {
        const equipped =
          gear.slot === 'weapon'
            ? heroProgress.equippedWeaponId === gear.id
            : heroProgress.equippedCompanionId === gear.id;
        return (
          <div
            key={gear.id}
            className="flex flex-col justify-between gap-2 rounded-xl border border-[#a855f7]/65 bg-[#1b1128]/85 p-3"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-extrabold text-[#f5d0fe]">
                  🐾 {pickBilingualText(gear.name, gear.nameZh, locale)}
                </span>
                <span className="rounded-full bg-[#581c87] px-2 py-0.5 text-[10px] font-bold uppercase text-[#e9d5ff]">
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
                <span className="rounded-lg bg-[#10b981]/20 px-2.5 py-1 text-[11px] font-extrabold text-[#34d399]">
                  {messages.pve.equippedBadge}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onEquipLoadout(
                      gear.slot === 'weapon' ? { weaponId: gear.id } : { companionId: gear.id },
                    )
                  }
                  className="cursor-pointer rounded-lg bg-[#a855f7] px-3 py-1 text-[11px] font-extrabold text-white hover:bg-[#9333ea]"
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
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#fb7185]/45 bg-[#241016]/85 p-4">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[14px] font-extrabold text-[var(--ink-primary)]">
              🧪 {messages.pve.potionName}
            </span>
            <span className="rounded-full bg-[#3f1622] px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums text-[#fda4af]">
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
          className="w-full cursor-pointer rounded-xl bg-[#e11d48] py-2 text-[12px] font-extrabold text-white hover:bg-[#be123c] disabled:cursor-default disabled:opacity-45"
        >
          {messages.pve.buyAction(PVE_SHOP_CONSUMABLE_PRICES.potion_heal)}
        </button>
      </div>

      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#fb923c]/45 bg-[#26160c]/85 p-4">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[14px] font-extrabold text-[var(--ink-primary)]">
              ⚗️ {messages.pve.tonicName}
            </span>
            <span className="rounded-full bg-[#422310] px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums text-[#fdba74]">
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
          className="w-full cursor-pointer rounded-xl bg-[#ea580c] py-2 text-[12px] font-extrabold text-white hover:bg-[#c2410c] disabled:cursor-default disabled:opacity-45"
        >
          {messages.pve.buyAction(PVE_SHOP_CONSUMABLE_PRICES.titan_tonic)}
        </button>
      </div>
    </div>
  );
}
