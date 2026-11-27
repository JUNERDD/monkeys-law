import { PVE_ARMORY_WEAPONS } from '@monkeys-law/shared';
import type {
  ForgedPveGear,
  HeroPveProgress,
  PveShopItemKind,
  PveStatDelta,
} from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';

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

export function formatStatDelta(delta: PveStatDelta): string {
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
    <div className="va-scrollbar grid max-h-[54vh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
      {PVE_ARMORY_WEAPONS.map((weapon) => {
        const owned = unlockedWeapons.has(weapon.id) || weapon.shopCost === 0;
        const equipped = heroProgress.equippedWeaponId === weapon.id;
        const meetsLevel = heroProgress.level >= weapon.levelReq;
        const canBuy = !owned && meetsLevel && partyGold >= weapon.shopCost;
        return (
          <div
            key={weapon.id}
            style={{ borderColor: equipped ? weapon.accentHex : undefined }}
            className={`flex flex-col justify-between gap-2 rounded-xl border-[2.5px] p-3 shadow-[0_3px_0_#12100e] ${
              equipped
                ? 'bg-[var(--surface-elevated)] ring-1 ring-[#181412]'
                : 'border-[#181412] bg-[var(--surface-input)]/95'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    style={{
                      backgroundColor: `${weapon.accentHex}24`,
                      color: weapon.accentHex,
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#181412] shadow-[0_2px_0_#12100e]"
                  >
                    <ArenaIcon name="sword" size={17} />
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
                <span className="shrink-0 rounded-full border border-[#181412] bg-[var(--surface-panel)] px-2 py-0.5 text-[10px] font-bold text-[var(--ink-muted)]">
                  {messages.pve.levelReqLabel(weapon.levelReq)}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-[var(--ink-muted)]">
                {pickBilingualText(weapon.description, weapon.descriptionZh, locale)}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              {equipped ? (
                <span className="inline-flex items-center gap-1 rounded-lg border border-[#181412] bg-[#0e3322] px-2.5 py-1 text-[11px] font-extrabold text-[#5ee08d]">
                  <ArenaIcon name="check" size={11} />
                  <span>{messages.pve.equippedBadge}</span>
                </span>
              ) : owned ? (
                <button
                  type="button"
                  disabled={!meetsLevel}
                  onClick={() => onEquipLoadout({ weaponId: weapon.id })}
                  className="va-btn-brawler-primary cursor-pointer rounded-lg px-3 py-1 text-[11px] font-extrabold disabled:cursor-default disabled:opacity-45"
                >
                  {messages.pve.equipAction}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => onBuyItem('armory_weapon', weapon.id)}
                  className="va-btn-brawler-gold cursor-pointer rounded-lg px-3 py-1 text-[11px] font-extrabold disabled:cursor-default disabled:opacity-45"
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
