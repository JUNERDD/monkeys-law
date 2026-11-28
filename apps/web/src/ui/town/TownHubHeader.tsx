import type { HeroPveProgress, PveTownBuffDef, PveTownDef } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import {
  BountySealGlyph,
  CurioSatchelGlyph,
  TownBastionGlyph,
  TownMealGlyph,
} from '../icons/townEmblems.js';
import { OverworldSpGemIcon, RibbonSwallowtailCap } from '../worldMap/WorldMapArtwork.js';
import type { TownDistrictTab } from './TownHubOverlay.js';

export interface TownHubHeaderProps {
  readonly townDef: PveTownDef;
  readonly kingdomName: string;
  readonly partyGold: number;
  readonly heroProgress: HeroPveProgress;
  readonly activeBuffDef: PveTownBuffDef | null;
  readonly statsOpen: boolean;
  readonly isHost: boolean;
  readonly onToggleStats: () => void;
  readonly onOpenCodex?: () => void;
  readonly onLeaveTown: () => void;
}

export function TownHubHeader({
  townDef,
  kingdomName,
  partyGold,
  heroProgress,
  activeBuffDef,
  statsOpen,
  isHost,
  onToggleStats,
  onOpenCodex,
  onLeaveTown,
}: TownHubHeaderProps): JSX.Element {
  const { locale, messages } = useI18n();
  const townName = pickBilingualText(townDef.name, townDef.nameZh, locale);
  const townSubtitle = pickBilingualText(townDef.subtitle, townDef.subtitleZh, locale);

  return (
    <header className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 pt-3 sm:px-5">
      <div className="flex items-start">
        <div className="va-overworld-ribbon relative flex h-[48px] items-center gap-2.5 rounded-l-[12px] rounded-r-none border-r-0 pl-2.5 pr-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#181412] bg-[#1a140c]">
            <TownBastionGlyph size={22} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2
                className="va-cel-ink-text-sm truncate text-[14.5px] font-black uppercase tracking-[0.03em] text-[#FEF08A]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {townName}
              </h2>
              {kingdomName && (
                <span
                  style={{ color: townDef.accentHex }}
                  className="hidden rounded-[5px] border border-[#181412] bg-[#14110c] px-1.5 py-[1px] text-[9.5px] font-black sm:inline-block"
                >
                  {kingdomName}
                </span>
              )}
            </div>
            <p className="truncate text-[10.5px] font-bold text-[#D7CAB4]">{townSubtitle}</p>
          </div>
        </div>
        <RibbonSwallowtailCap />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
        {/* Active Hearth Meal Indicator */}
        <div
          data-testid="town-active-buff-badge"
          className="va-overworld-purse flex h-[40px] items-center gap-1.5 rounded-[11px] px-2.5 text-[11px] font-black"
        >
          {activeBuffDef ? (
            <>
              <TownMealGlyph buffId={activeBuffDef.id} size={20} />
              <span className="text-[#FEF08A]">
                {pickBilingualText(activeBuffDef.name, activeBuffDef.nameZh, locale)}
              </span>
            </>
          ) : (
            <span className="text-[#D7CAB4]">{messages.town.noMealActive}</span>
          )}
        </div>

        {/* Party Gold & Pocket Purse */}
        <div
          data-testid="town-gold-purse"
          className="va-overworld-purse flex h-[40px] items-center gap-2 rounded-[11px] px-2.5 text-[12px] font-black tabular-nums"
        >
          <span className="inline-flex items-center gap-1 rounded-[7px] border-[1.5px] border-[#181412] bg-[#2a200b] px-2 py-0.5 text-[#F4C430]">
            <ArenaIcon name="coin" size={13} />
            <span className="va-cel-ink-text-sm text-[#FEF08A]">{partyGold}G</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[#FECDD3]">
            <ArenaIcon name="potion" size={13} className="text-[#FB7185]" />
            <span>{messages.pve.pocketCount(heroProgress.potions, 5)}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[#FED7AA]">
            <ArenaIcon name="tonic" size={13} className="text-[#FB923C]" />
            <span>{messages.pve.pocketCount(heroProgress.tonics, 5)}</span>
          </span>
        </div>

        <button
          type="button"
          data-testid="town-hero-stats-btn"
          aria-expanded={statsOpen}
          onClick={onToggleStats}
          className="va-hardware-switch-active inline-flex h-[40px] cursor-pointer items-center gap-1.5 rounded-[11px] px-3 text-[12px] font-black"
        >
          <OverworldSpGemIcon />
          <span>
            {messages.pve.levelShort(heroProgress.level)}
            {heroProgress.statPoints > 0 ? ` · +${heroProgress.statPoints}` : ''}
          </span>
        </button>

        {onOpenCodex && (
          <button
            type="button"
            data-testid="town-codex-btn"
            onClick={onOpenCodex}
            className="va-hardware-switch inline-flex h-[40px] cursor-pointer items-center gap-1.5 rounded-[11px] px-3 text-[12px] font-black"
          >
            <ArenaIcon name="star" size={14} className="text-[#F4C430]" />
            <span>{messages.pve.codexShort}</span>
          </button>
        )}

        <button
          type="button"
          data-testid="town-leave-btn"
          disabled={!isHost}
          title={isHost ? messages.town.leaveTown : messages.town.hostControlsTown}
          onClick={onLeaveTown}
          className="va-btn-start-brawl inline-flex h-[40px] cursor-pointer items-center gap-1.5 rounded-[11px] px-3.5 text-[12px] font-black disabled:cursor-default disabled:opacity-45"
        >
          <ArenaIcon name="map" size={14} />
          <span className="va-cel-ink-text-sm">{messages.town.leaveTown}</span>
        </button>
      </div>
    </header>
  );
}

export interface TownDistrictNavProps {
  readonly activeTab: TownDistrictTab;
  readonly unclaimedGiftsCount: number;
  readonly claimableBountiesCount: number;
  readonly onSelectTab: (tab: TownDistrictTab) => void;
}

export function TownDistrictNav({
  activeTab,
  unclaimedGiftsCount,
  claimableBountiesCount,
  onSelectTab,
}: TownDistrictNavProps): JSX.Element {
  const { messages } = useI18n();
  const tabs: readonly {
    readonly id: TownDistrictTab;
    readonly label: string;
    readonly badge?: number;
  }[] = [
    {
      id: 'npcs',
      label: messages.town.tabNpcs,
      ...(unclaimedGiftsCount > 0 ? { badge: unclaimedGiftsCount } : {}),
    },
    { id: 'inn', label: messages.town.tabInn },
    {
      id: 'bounties',
      label: messages.town.tabBounties,
      ...(claimableBountiesCount > 0 ? { badge: claimableBountiesCount } : {}),
    },
    { id: 'market', label: messages.town.tabMarket },
  ];

  return (
    <nav
      role="tablist"
      aria-label={messages.town.districtNavAria}
      className="grid grid-cols-2 gap-2 rounded-2xl border-[2.5px] border-[#181412] bg-[#121914] p-1.5 shadow-[0_4px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/35 sm:grid-cols-4"
    >
      {tabs.map((tab) => {
        const selected = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            data-testid={`town-tab-${tab.id}`}
            aria-selected={selected}
            onClick={() => onSelectTab(tab.id)}
            className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2 text-[12.5px] font-black transition-[transform,background-color] duration-150 ${
              selected
                ? 'va-hardware-switch-active text-[#FEF08A]'
                : 'va-hardware-switch text-[#D7CAB4]'
            }`}
          >
            {tab.id === 'npcs' && <TownBastionGlyph size={17} />}
            {tab.id === 'inn' && <TownMealGlyph buffId="hearth_stew" size={17} />}
            {tab.id === 'bounties' && <BountySealGlyph size={17} />}
            {tab.id === 'market' && <CurioSatchelGlyph kind="consumable_pack" size={17} />}
            <span className="truncate">{tab.label}</span>
            {tab.badge !== undefined && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-[#181412] bg-[#F4C430] px-1 text-[10px] font-black text-[#181412]">
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
