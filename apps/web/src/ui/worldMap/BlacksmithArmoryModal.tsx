import { COMPANION_CATALOG, PVE_ARMORY_WEAPONS } from '@monkeys-law/shared';
import type { ForgedPveGear, HeroPveProgress, PveShopItemKind } from '@monkeys-law/shared';
import { memo, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { ModalFrame } from '../primitives.js';
import {
  ArmoryCompanionsTab,
  ArmoryForgedTab,
  ArmorySuppliesTab,
  ArmoryWeaponsTab,
} from './BlacksmithArmoryTabs.js';

export type ArmoryTab = 'weapons' | 'companions' | 'forged' | 'supplies';

export interface BlacksmithArmoryModalProps {
  readonly heroProgress: HeroPveProgress;
  readonly partyGold: number;
  readonly forgedGear: readonly ForgedPveGear[];
  readonly initialTab?: ArmoryTab;
  readonly onEquipLoadout: (payload: {
    readonly weaponId?: string;
    readonly companionId?: string | null;
  }) => void;
  readonly onBuyItem: (itemKind: PveShopItemKind, itemId?: string) => void;
  readonly onClose: () => void;
}

function BlacksmithArmoryModalInner({
  heroProgress,
  partyGold,
  forgedGear,
  initialTab = 'weapons',
  onEquipLoadout,
  onBuyItem,
  onClose,
}: BlacksmithArmoryModalProps): JSX.Element {
  const { messages } = useI18n();
  const [tab, setTab] = useState<ArmoryTab>(initialTab);

  const tabs: readonly { readonly id: ArmoryTab; readonly label: string }[] = [
    { id: 'weapons', label: `${messages.pve.armoryTabWeapons} (${PVE_ARMORY_WEAPONS.length})` },
    {
      id: 'companions',
      label: `${messages.pve.armoryTabCompanions} (${COMPANION_CATALOG.length})`,
    },
    { id: 'forged', label: `${messages.pve.armoryTabForged} (${forgedGear.length})` },
    { id: 'supplies', label: messages.pve.armoryTabSupplies },
  ];

  const tabProps = { heroProgress, partyGold, forgedGear, onEquipLoadout, onBuyItem };

  return (
    <ModalFrame
      maxWidth="2xl"
      zIndex="top"
      onClose={onClose}
      title={messages.pve.armoryTitle}
      subtitle={`${messages.pve.levelShort(heroProgress.level)} · ${messages.pve.partyGoldLabel}: ${partyGold}G`}
      headerRight={
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-xl border border-[#f4c430]/60 bg-[#2a210a] px-3 py-1 text-[13px] font-extrabold tabular-nums text-[#f4c430]">
            <span aria-hidden="true">🪙</span>
            <span>{partyGold}G</span>
          </span>
          <button
            type="button"
            aria-label={messages.common.close}
            onClick={onClose}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <ArenaIcon name="close" size={16} />
          </button>
        </div>
      }
    >
      <div
        role="tablist"
        aria-label={messages.pve.armoryTitle}
        className="mb-4 flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] p-1"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`va-text-sm flex-1 cursor-pointer rounded-lg px-2.5 py-1.5 font-bold whitespace-nowrap transition-[background-color,color] duration-150 ${
              tab === t.id
                ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-sm'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'weapons' && <ArmoryWeaponsTab {...tabProps} />}
      {tab === 'companions' && <ArmoryCompanionsTab {...tabProps} />}
      {tab === 'forged' && <ArmoryForgedTab {...tabProps} />}
      {tab === 'supplies' && <ArmorySuppliesTab {...tabProps} />}
    </ModalFrame>
  );
}

export const BlacksmithArmoryModal = memo(BlacksmithArmoryModalInner);
