import type { ConservedEpochState, PveTownBuffDef, PveTownDef } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { TownBastionGlyph, TownMealGlyph } from '../icons/townEmblems.js';
import { EpochCycleBanner } from './EpochCycleBanner.js';

export interface WalkableTownTopBarProps {
  readonly townDef: PveTownDef;
  readonly townName: string;
  readonly kingdomName: string;
  readonly epochState: ConservedEpochState | null;
  readonly activeBuffDef: PveTownBuffDef | null;
  readonly partyGold: number;
  readonly isHost: boolean;
  readonly isTouchHud: boolean;
  readonly isCompactTownHud: boolean;
  readonly onOpenMatchMenu?: () => void;
  readonly onOpenRiftGate: () => void;
  readonly onOpenFullDirectory: () => void;
  readonly onLeaveTown: () => void;
}

export function WalkableTownTopBar({
  townDef,
  townName,
  kingdomName,
  epochState,
  activeBuffDef,
  partyGold,
  isHost,
  isTouchHud,
  isCompactTownHud,
  onOpenMatchMenu,
  onOpenRiftGate,
  onOpenFullDirectory,
  onLeaveTown,
}: WalkableTownTopBarProps): JSX.Element {
  const { locale, messages } = useI18n();
  const wtText = messages.loreExpansion.walkableTown;

  return (
    <div
      data-testid="walkable-town-top-bar"
      className={
        isCompactTownHud
          ? 'flex h-9 w-full flex-nowrap items-center justify-between gap-1.5'
          : 'va-desktop-scale flex flex-nowrap items-center justify-between gap-2'
      }
    >
      <div
        className={
          isCompactTownHud
            ? 'pointer-events-auto flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            : 'pointer-events-auto flex min-w-0 flex-wrap items-center gap-2'
        }
      >
        {isTouchHud && onOpenMatchMenu && (
          <button
            type="button"
            data-testid="walkable-town-menu-btn"
            onClick={(ev) => {
              onOpenMatchMenu();
              ev.currentTarget.blur();
            }}
            title={messages.matchMenu.buttonTitle}
            aria-label={messages.matchMenu.buttonTitle}
            className="va-hardware-switch inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#F4C430]"
          >
            <ArenaIcon name="menu" size={14} />
          </button>
        )}
        <div
          className={`va-overworld-ribbon flex shrink-0 items-center rounded-xl ${
            isCompactTownHud ? 'h-8 gap-1.5 px-2 py-0.5' : 'gap-2 px-3 py-1.5'
          }`}
        >
          <TownBastionGlyph size={isCompactTownHud ? 15 : 20} />
          <h2
            className={`truncate font-black text-[#fef08a] ${
              isCompactTownHud ? 'max-w-[144px] text-[11.5px]' : 'text-[13.5px]'
            }`}
          >
            {townName}
          </h2>
          {!isCompactTownHud && kingdomName && (
            <span
              style={{ color: townDef.accentHex }}
              className="hidden rounded border border-[#181412] bg-[#14110c] px-1.5 py-[1px] text-[9.5px] font-black xl:inline"
            >
              {kingdomName}
            </span>
          )}
        </div>
        <EpochCycleBanner epochState={epochState} compact={isCompactTownHud} />
      </div>

      <div
        className={
          isCompactTownHud
            ? 'pointer-events-auto flex shrink-0 flex-nowrap items-center gap-1'
            : 'pointer-events-auto flex shrink-0 flex-nowrap items-center gap-1.5'
        }
      >
        {!isCompactTownHud && activeBuffDef && (
          <div className="va-overworld-purse hidden items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-black text-[#fef08a] xl:flex">
            <TownMealGlyph buffId={activeBuffDef.id} size={16} />
            <span>{pickBilingualText(activeBuffDef.name, activeBuffDef.nameZh, locale)}</span>
          </div>
        )}
        <div
          className={`va-overworld-purse flex shrink-0 items-center whitespace-nowrap rounded-xl font-black tabular-nums text-[#fef08a] ${
            isCompactTownHud
              ? 'h-8 gap-1 px-1.5 text-[10.5px]'
              : 'gap-1.5 px-2.5 py-1.5 text-[12px]'
          }`}
        >
          <ArenaIcon name="coin" size={12} className="text-[#f4c430]" />
          <span>{partyGold}G</span>
        </div>
        <button
          type="button"
          data-testid="walkable-town-rift-gate-btn"
          onClick={onOpenRiftGate}
          className={`va-btn-brawler-slate inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl font-black text-[#7dd3fc] ${
            isCompactTownHud ? 'h-8 px-2 text-[10px]' : 'px-2.5 py-1.5 text-[11.5px]'
          }`}
        >
          <ArenaIcon name="spark" size={12} />
          <span>{messages.loreExpansion.riftGate.openButton}</span>
        </button>
        <button
          type="button"
          data-testid="walkable-town-directory-btn"
          onClick={onOpenFullDirectory}
          title={wtText.fullMenuButton}
          aria-label={wtText.fullMenuButton}
          className={`va-hardware-switch inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl font-black ${
            isCompactTownHud ? 'h-8 px-2 text-[10px]' : 'px-2.5 py-1.5 text-[11.5px]'
          }`}
        >
          <span>{isCompactTownHud ? wtText.fullMenuShortButton : wtText.fullMenuButton}</span>
        </button>
        <button
          type="button"
          data-testid="walkable-town-leave-btn"
          disabled={!isHost}
          onClick={onLeaveTown}
          title={messages.town.leaveTown}
          aria-label={messages.town.leaveTown}
          className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border-[2px] border-[#181412] bg-gradient-to-b from-[#3d2d14] to-[#23190b] font-black text-[#FEF08A] shadow-[0_3px_0_#12100e,inset_0_1px_0_rgba(254,240,138,0.28)] ring-1 ring-inset ring-[#F4C430]/60 transition-[transform,background-color] duration-150 hover:from-[#4c381a] hover:to-[#2c200e] active:translate-y-0.5 disabled:cursor-default disabled:opacity-45 ${
            isCompactTownHud ? 'h-8 px-2 text-[10px]' : 'px-3 py-1.5 text-[11.5px]'
          }`}
        >
          <ArenaIcon name="map" size={12} className="shrink-0 text-[#F4C430]" />
          <span>{isCompactTownHud ? messages.town.leaveTownShort : messages.town.leaveTown}</span>
        </button>
      </div>
    </div>
  );
}
