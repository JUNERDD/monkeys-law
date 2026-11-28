import { PVE_KINGDOMS, getPveTownDef } from '@monkeys-law/shared';
import type { PveWorldMapNodeDef, PveWorldMapNodeKind } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { PlaqueCornerRivets } from '../banners/HeroDockArtwork.js';
import { ArenaIcon } from '../icons.js';
import { TownBastionGlyph } from '../icons/townEmblems.js';
import {
  OverworldCompassMedallion,
  OverworldWaxSealPip,
  RibbonSwallowtailCap,
} from './WorldMapArtwork.js';

export interface WorldMapHeaderProps {
  readonly partyGold: number;
  readonly potions: number;
  readonly tonics: number;
  readonly compact?: boolean;
  readonly onOpenArmory: () => void;
  readonly onOpenCodex?: () => void;
  readonly onClose?: () => void;
}

const KINGDOM_ACCENT: Readonly<Record<string, string>> = Object.fromEntries(
  PVE_KINGDOMS.map((k) => [k.id, k.accentHex]),
);

const NODE_KIND_SEAL_STYLE: Readonly<
  Record<PveWorldMapNodeKind, { readonly seal: string; readonly bg: string; readonly text: string }>
> = {
  stage: { seal: '#DC2626', bg: '#381512', text: '#FDE68A' },
  town: { seal: '#F59E0B', bg: '#2F220A', text: '#FEF08A' },
  shop: { seal: '#D97706', bg: '#34220B', text: '#FEF08A' },
  crossroads: { seal: '#9333EA', bg: '#2B153A', text: '#E9D5FF' },
  shrine: { seal: '#059669', bg: '#0E2E21', text: '#A7F3D0' },
};

export function WorldMapHeader({
  partyGold,
  potions,
  tonics,
  compact = false,
  onOpenArmory,
  onOpenCodex,
  onClose,
}: WorldMapHeaderProps): JSX.Element {
  const { messages } = useI18n();

  return (
    <div
      data-testid="world-map-top-bar"
      style={{
        paddingTop: compact
          ? 'max(4px, env(safe-area-inset-top, 0px))'
          : 'max(8px, env(safe-area-inset-top, 0px))',
        paddingLeft: 'max(8px, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(8px, env(safe-area-inset-right, 0px))',
      }}
      className={`va-desktop-scale order-1 z-30 flex shrink-0 flex-wrap items-center justify-between gap-1.5 ${
        compact ? 'pb-1' : 'pb-1.5'
      } min-[1152px]:pointer-events-none min-[1152px]:order-none min-[1152px]:absolute min-[1152px]:inset-x-3 min-[1152px]:top-3 min-[1152px]:p-0`}
    >
      {/* Top-Left Royal Heraldic Campaign Ribbon */}
      <div
        data-testid="world-map-title-ribbon"
        title={messages.pve.worldMapSubtitle}
        className="pointer-events-auto flex items-start"
      >
        <div className="va-overworld-ribbon relative flex h-[42px] max-w-[272px] items-center gap-2 rounded-l-[12px] rounded-r-none border-r-0 pl-2 pr-2.5">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1.5 top-1.5 h-[4.5px] w-[4.5px] rounded-full border border-[#181412] bg-[#F4C430]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 left-1.5 h-[4.5px] w-[4.5px] rounded-full border border-[#181412] bg-[#F4C430]"
          />
          <OverworldCompassMedallion />
          <h2
            className="va-cel-ink-text-sm truncate text-[13px] font-black uppercase tracking-[0.04em] text-[#FEF08A]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {messages.pve.worldMapTitle}
          </h2>
        </div>
        <RibbonSwallowtailCap />
      </div>

      {/* Top-Right War-Table Utility & Treasure Strip */}
      <div
        data-testid="world-map-utility-strip"
        className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2"
      >
        {/* Adventurer's Purse: Gold, Potions, Tonics */}
        <div
          data-testid="world-map-purse"
          className="va-overworld-purse relative flex h-[40px] items-center gap-2 rounded-[11px] px-2.5 text-[12px] font-black tabular-nums"
        >
          <span
            title={messages.pve.partyGoldLabel}
            className="inline-flex items-center gap-1 rounded-[7px] border-[1.5px] border-[#181412] bg-[#2a200b] px-2 py-0.5 text-[#F4C430] shadow-[inset_0_1px_2px_rgba(0,0,0,0.6)]"
          >
            <ArenaIcon name="coin" size={13} className="shrink-0 text-[#F4C430]" />
            <span className="va-cel-ink-text-sm text-[#FEF08A]">{partyGold}G</span>
          </span>

          <span
            aria-hidden="true"
            className="h-4 w-[1.5px] shrink-0 rounded-full bg-[#d4a44a]/45"
          />

          <span
            title={messages.pve.potionName}
            className="inline-flex items-center gap-1 text-[#FECDD3]"
          >
            <ArenaIcon name="potion" size={13} className="shrink-0 text-[#FB7185]" />
            <span className="va-cel-ink-text-sm">{messages.pve.pocketCount(potions, 5)}</span>
          </span>

          <span
            title={messages.pve.tonicName}
            className="inline-flex items-center gap-1 text-[#FED7AA]"
          >
            <ArenaIcon name="tonic" size={13} className="shrink-0 text-[#FB923C]" />
            <span className="va-cel-ink-text-sm">{messages.pve.pocketCount(tonics, 5)}</span>
          </span>
        </div>

        {onOpenCodex && (
          <button
            type="button"
            data-testid="world-map-codex-btn"
            onClick={onOpenCodex}
            className="va-hardware-switch-active inline-flex min-h-10 h-10 cursor-pointer items-center gap-1.5 rounded-[11px] px-3 text-[12.5px] font-black"
          >
            <ArenaIcon name="star" size={14} className="shrink-0 text-[#F4C430]" />
            <span>{messages.pve.codexShort}</span>
          </button>
        )}

        <button
          type="button"
          data-testid="world-map-armory-btn"
          onClick={onOpenArmory}
          className="va-btn-brawler-gold inline-flex min-h-10 h-10 cursor-pointer items-center gap-1.5 rounded-[11px] px-3 text-[12.5px] font-black"
        >
          <ArenaIcon name="anvil" size={14} className="shrink-0" />
          <span>{messages.pve.armoryButton}</span>
        </button>

        {onClose && (
          <button
            type="button"
            data-testid="world-map-close-btn"
            aria-label={messages.common.close}
            onClick={onClose}
            className="va-overworld-close-seal inline-flex min-h-10 min-w-10 h-10 w-10 cursor-pointer items-center justify-center rounded-[11px]"
          >
            <ArenaIcon name="close" size={16} />
          </button>
        )}
      </div>
    </div>
  );
}

export interface WorldMapNodeDetailCardProps {
  readonly selectedNode: PveWorldMapNodeDef;
  readonly isHost: boolean;
  readonly isSelectedUnlocked: boolean;
  readonly isSelectedCompleted: boolean;
  readonly canMarchHere: boolean;
  readonly kindLabel: string;
  readonly enterLabel: string;
  readonly onMarchHere: () => void;
  readonly onEnterSelected: () => void;
  readonly collapseDrawerLabel?: string;
  readonly onCollapseDrawer?: () => void;
}

export function WorldMapNodeDetailCard({
  selectedNode,
  isHost,
  isSelectedUnlocked,
  isSelectedCompleted,
  canMarchHere,
  kindLabel,
  enterLabel,
  onMarchHere,
  onEnterSelected,
  collapseDrawerLabel,
  onCollapseDrawer,
}: WorldMapNodeDetailCardProps): JSX.Element {
  const { locale, messages } = useI18n();
  const sealStyle = NODE_KIND_SEAL_STYLE[selectedNode.kind];
  const kingdomAccent = KINGDOM_ACCENT[selectedNode.kingdom] ?? '#F4C430';
  const townPreview =
    selectedNode.kind === 'town' && selectedNode.townId ? getPveTownDef(selectedNode.townId) : null;

  return (
    <section
      data-testid="world-map-detail-plaque"
      className="va-overworld-scroll-plaque pointer-events-auto relative flex w-full flex-col justify-between rounded-[14px] px-3 py-[6px] md:w-[336px]"
    >
      <PlaqueCornerRivets gilded />

      {/* Top Kingdom Enamel Accent Strip */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 h-[3px] rounded-b-full border-x border-b border-[#181412]"
        style={{ backgroundColor: kingdomAccent }}
      />

      {/* Row 1: Wax-Seal Node Type Ribbon + Cleared / Locked Status Seal */}
      <div className="relative z-10 flex items-center justify-between gap-1.5">
        <span
          style={{ backgroundColor: sealStyle.bg, color: sealStyle.text }}
          className="inline-flex items-center gap-1 rounded-[6px] border-[1.5px] border-[#181412] px-2 py-[1px] text-[9.5px] font-black uppercase tracking-[0.06em] shadow-[0_1.5px_0_#12100e]"
        >
          <OverworldWaxSealPip fill={sealStyle.seal} />
          <span>{kindLabel}</span>
        </span>

        <div className="flex items-center gap-1">
          {isSelectedCompleted && (
            <span className="inline-flex items-center gap-1 rounded-[6px] border-[1.5px] border-[#181412] bg-[#0e3322] px-1.5 py-[1px] text-[9.5px] font-black text-[#6EE7B7]">
              <ArenaIcon name="check" size={9} />
              <span>{messages.pve.nodeCompleted}</span>
            </span>
          )}
          {!isSelectedUnlocked && (
            <span className="inline-flex items-center gap-1 rounded-[6px] border-[1.5px] border-[#181412] bg-[#1c232d] px-1.5 py-[1px] text-[9.5px] font-bold text-[#CBD5E1]">
              <ArenaIcon name="lock" size={9} />
              <span>{messages.pve.nodeLocked}</span>
            </span>
          )}
          {onCollapseDrawer && (
            <button
              type="button"
              data-testid="world-map-collapse-drawer-btn"
              aria-label={collapseDrawerLabel ?? messages.common.close}
              title={collapseDrawerLabel ?? messages.common.close}
              onClick={onCollapseDrawer}
              className="va-hardware-switch inline-flex min-h-10 min-w-10 h-10 cursor-pointer items-center justify-center rounded-lg px-2 text-[11px] font-extrabold text-[#D7CAB4]"
            >
              <ArenaIcon name="chevronRight" size={14} className="rotate-90" />
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Cel-Inked Stage Title + Concise 1-Line Subtitle (+ Town Service Preview) */}
      <div className="relative z-10 mt-0.5 min-w-0">
        <h3
          className="va-cel-ink-text-sm truncate text-[15px] font-black leading-[1.15] text-[#FFFDF5]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {pickBilingualText(selectedNode.title, selectedNode.titleZh, locale)}
        </h3>
        <p className="truncate text-[11px] font-semibold leading-[1.2] text-[#D7CAB4]">
          {pickBilingualText(selectedNode.subtitle, selectedNode.subtitleZh, locale)}
        </p>
        {townPreview && (
          <div
            data-testid="world-map-town-services-preview"
            className="mt-1 inline-flex items-center gap-1.5 rounded-[6px] border border-[#181412] bg-[#16120c] px-2 py-[2px] text-[10px] font-extrabold text-[#FDE68A]"
          >
            <TownBastionGlyph size={12} className="shrink-0" />
            <span className="truncate">
              {messages.town.servicesSummary(
                townPreview.npcIds.length,
                townPreview.availableBuffIds.length,
                townPreview.availableBountyIds.length,
              )}
            </span>
          </div>
        )}
      </div>

      {/* Row 3: Studded Gilded-Vermilion Game CTA Banner (>= 40px tap targets) */}
      <div className="relative z-10 mt-1.5 flex items-center gap-2">
        {!isHost && selectedNode.kind !== 'shop' ? (
          <div
            title={messages.pve.hostControlsMap}
            className="flex min-h-10 w-full items-center gap-1.5 rounded-[8px] border-[1.5px] border-[#181412] bg-[#13100c] px-2.5 text-[11px] font-bold text-[#D7CAB4] shadow-[inset_0_1px_2px_rgba(0,0,0,0.6)]"
          >
            <ArenaIcon name="shield" size={12} className="shrink-0 text-[#D4A44A]" />
            <span className="truncate">{messages.pve.hostControlsMap}</span>
          </div>
        ) : (
          <>
            {canMarchHere && (
              <button
                type="button"
                data-testid="world-map-march-btn"
                onClick={onMarchHere}
                className="va-hardware-switch inline-flex min-h-10 h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] px-3 text-[12px] font-extrabold"
              >
                <ArenaIcon name="flag" size={13} className="shrink-0 text-[#F4C430]" />
                <span>{messages.pve.marchHere}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="world-map-enter-btn"
              disabled={!isSelectedUnlocked || (!isHost && selectedNode.kind !== 'shop')}
              onClick={onEnterSelected}
              className="va-btn-start-brawl inline-flex min-h-10 h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[9px] px-3.5 text-[12px] font-black uppercase tracking-[0.03em] disabled:cursor-default disabled:opacity-45"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              <ArenaIcon name="play" size={13} />
              <span className="va-cel-ink-text-sm">{enterLabel}</span>
            </button>
          </>
        )}
      </div>
    </section>
  );
}
