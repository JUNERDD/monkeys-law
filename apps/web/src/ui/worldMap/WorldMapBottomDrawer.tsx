import type { HeroPveProgress, PveStatKey, PveWorldMapNodeDef } from '@monkeys-law/shared';
import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { HeroStatsPanel } from './HeroStatsPanel.js';
import { OverworldSpGemIcon } from './WorldMapArtwork.js';
import { WorldMapNodeDetailCard } from './WorldMapDock.js';

export interface WorldMapZoomControlsProps {
  readonly scale: number;
  readonly isCompactViewport: boolean;
  readonly isShortLandscape?: boolean;
  readonly hidden?: boolean;
  readonly isZoomedOrPanned: boolean;
  readonly onZoomIn: () => void;
  readonly onZoomOut: () => void;
  readonly onReset: () => void;
}

export function WorldMapZoomControls({
  scale,
  isCompactViewport,
  isShortLandscape = false,
  hidden = false,
  isZoomedOrPanned,
  onZoomIn,
  onZoomOut,
  onReset,
}: WorldMapZoomControlsProps): JSX.Element | null {
  const { messages } = useI18n();
  const [panHintFaded, setPanHintFaded] = useState(false);

  useEffect(() => {
    if (!isCompactViewport || hidden || isZoomedOrPanned || panHintFaded) return;
    if (typeof window === 'undefined' || typeof window.setTimeout !== 'function') return;
    const timer = window.setTimeout(() => setPanHintFaded(true), 2400);
    return () => window.clearTimeout(timer);
  }, [hidden, isCompactViewport, isZoomedOrPanned, panHintFaded]);

  if (hidden) return null;
  const zoomInLabel = messages.mobile.worldMapZoomIn;
  const zoomOutLabel = messages.mobile.worldMapZoomOut;
  const resetZoomLabel = messages.mobile.worldMapResetZoom;
  const panHintLabel = messages.mobile.worldMapPanHint;
  const zoomPercent = Math.round(scale * 100);
  const shortLandscapeBottomStyle = isShortLandscape
    ? { bottom: 'calc(58px + max(8px, var(--sab, env(safe-area-inset-bottom, 0px))))' }
    : undefined;
  const panHintStyle = isShortLandscape
    ? { bottom: 'calc(52px + max(4px, var(--sab, env(safe-area-inset-bottom, 0px))))' }
    : undefined;

  return (
    <>
      <div
        data-testid="world-map-zoom-controls"
        onPointerDown={(ev) => ev.stopPropagation()}
        style={shortLandscapeBottomStyle}
        className={`pointer-events-auto absolute right-2 ${
          isShortLandscape ? '' : 'bottom-2'
        } z-30 flex items-center gap-1 rounded-xl border-[2px] border-[#181412] bg-[#0f1913]/92 p-1 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/45 min-[1152px]:bottom-[138px] min-[1152px]:right-3 min-[1152px]:top-auto`}
      >
        <button
          type="button"
          data-testid="world-map-zoom-out-btn"
          aria-label={zoomOutLabel}
          title={zoomOutLabel}
          onClick={onZoomOut}
          className="va-hardware-switch inline-flex min-h-10 min-w-10 h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-[16px] font-black"
        >
          −
        </button>
        <button
          type="button"
          data-testid="world-map-zoom-reset-btn"
          aria-label={resetZoomLabel}
          title={resetZoomLabel}
          onClick={onReset}
          className="va-hardware-switch inline-flex min-h-10 h-10 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-extrabold tabular-nums text-[#F4D474]"
        >
          <ArenaIcon name="refresh" size={13} className="shrink-0" />
          <span>{zoomPercent}%</span>
        </button>
        <button
          type="button"
          data-testid="world-map-zoom-in-btn"
          aria-label={zoomInLabel}
          title={zoomInLabel}
          onClick={onZoomIn}
          className="va-hardware-switch inline-flex min-h-10 min-w-10 h-10 w-10 cursor-pointer items-center justify-center rounded-lg"
        >
          <ArenaIcon name="plus" size={15} />
        </button>
      </div>

      {isCompactViewport && !isZoomedOrPanned && !panHintFaded && (
        <div
          data-testid="world-map-pan-hint"
          style={panHintStyle}
          className={`pointer-events-none absolute left-2 ${
            isShortLandscape ? '' : 'bottom-1.5'
          } z-25 whitespace-nowrap rounded-md border border-[#181412] bg-[#0e1712]/80 px-1.5 py-[1px] text-[8.5px] font-bold text-[#D7CAB4]/90`}
        >
          {panHintLabel}
        </div>
      )}
    </>
  );
}

export interface WorldMapBottomDockProps {
  readonly isCompactViewport: boolean;
  readonly isShortLandscape?: boolean;
  readonly compactDrawerOpen: boolean;
  readonly onSetCompactDrawerOpen: (open: boolean) => void;
  readonly selectedNode: PveWorldMapNodeDef;
  readonly isHost: boolean;
  readonly isSelectedUnlocked: boolean;
  readonly isSelectedCompleted: boolean;
  readonly canMarchHere: boolean;
  readonly kindLabel: string;
  readonly enterLabel: string;
  readonly heroProgress: HeroPveProgress;
  readonly partyGold: number;
  readonly canAllocate: boolean;
  readonly onMarchHere: () => void;
  readonly onEnterSelected: () => void;
  readonly onAllocateStat: (stat: PveStatKey) => void;
}

export function WorldMapBottomDock({
  isCompactViewport,
  isShortLandscape = false,
  compactDrawerOpen,
  onSetCompactDrawerOpen,
  selectedNode,
  isHost,
  isSelectedUnlocked,
  isSelectedCompleted,
  canMarchHere,
  kindLabel,
  enterLabel,
  heroProgress,
  partyGold,
  canAllocate,
  onMarchHere,
  onEnterSelected,
  onAllocateStat,
}: WorldMapBottomDockProps): JSX.Element {
  const { locale, messages } = useI18n();
  const closeDrawerLabel = messages.mobile.worldMapCloseDrawer;
  const safeBottomStyle = {
    paddingBottom: 'max(8px, env(safe-area-inset-bottom, 0px))',
    paddingLeft: 'max(8px, env(safe-area-inset-left, 0px))',
    paddingRight: 'max(8px, env(safe-area-inset-right, 0px))',
  };

  if (isCompactViewport) {
    return (
      <div
        data-testid="world-map-bottom-drawer"
        data-floating={isShortLandscape ? 'true' : 'false'}
        style={safeBottomStyle}
        className={`va-scrollbar flex shrink-0 flex-col gap-2 overflow-y-auto border-t-2 border-[#181412] bg-[#0b140e]/94 pt-1.5 ${
          isShortLandscape
            ? 'pointer-events-auto absolute inset-x-0 bottom-0 z-35 max-h-[58dvh] shadow-[0_-6px_18px_rgba(0,0,0,0.6)]'
            : 'order-3 z-30 max-h-[46dvh]'
        }`}
      >
        {compactDrawerOpen ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
            <WorldMapNodeDetailCard
              selectedNode={selectedNode}
              isHost={isHost}
              isSelectedUnlocked={isSelectedUnlocked}
              isSelectedCompleted={isSelectedCompleted}
              canMarchHere={canMarchHere}
              kindLabel={kindLabel}
              enterLabel={enterLabel}
              onMarchHere={onMarchHere}
              onEnterSelected={onEnterSelected}
              collapseDrawerLabel={closeDrawerLabel}
              onCollapseDrawer={() => onSetCompactDrawerOpen(false)}
            />
            <HeroStatsPanel
              heroProgress={heroProgress}
              partyGold={partyGold}
              canAllocate={canAllocate}
              onAllocateStat={onAllocateStat}
            />
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="world-map-expand-drawer-btn"
              onClick={() => onSetCompactDrawerOpen(true)}
              className="va-hardware-switch inline-flex min-h-10 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-xl px-3 text-left text-[12px] font-extrabold text-[#FFFDF5]"
            >
              <span className="truncate">
                {pickBilingualText(selectedNode.title, selectedNode.titleZh, locale)}
              </span>
              <ArenaIcon
                name="chevronRight"
                size={15}
                className="shrink-0 -rotate-90 text-[#F4C430]"
              />
            </button>
            <button
              type="button"
              data-testid="world-map-collapsed-stats-btn"
              aria-label={messages.pve.heroStatsTitle}
              title={
                heroProgress.statPoints > 0
                  ? messages.pve.statPointsAvailable(heroProgress.statPoints)
                  : messages.pve.heroStatsTitle
              }
              onClick={() => onSetCompactDrawerOpen(true)}
              className={`inline-flex min-h-10 h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border-[2px] border-[#181412] px-2.5 text-[11px] font-black tabular-nums shadow-[0_2px_0_#12100e] ${
                heroProgress.statPoints > 0
                  ? 'bg-gradient-to-b from-[#166534] to-[#0c3a1f] text-[#FEF08A] ring-1 ring-inset ring-[#F4C430]/75'
                  : 'bg-[#1a160f] text-[#F4D474] ring-1 ring-inset ring-[#d4a44a]/45'
              }`}
            >
              <span>{messages.pve.levelShort(heroProgress.level)}</span>
              {heroProgress.statPoints > 0 && (
                <span className="inline-flex items-center gap-0.5 rounded bg-[#0c2617] px-1 py-[1px] text-[9.5px] font-black text-[#6EE7B7]">
                  <OverworldSpGemIcon />
                  <span>+{heroProgress.statPoints}</span>
                </span>
              )}
            </button>
            <button
              type="button"
              data-testid="world-map-enter-btn"
              disabled={!isSelectedUnlocked || (!isHost && selectedNode.kind !== 'shop')}
              onClick={onEnterSelected}
              className="va-btn-start-brawl inline-flex min-h-10 h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-[12px] font-black uppercase tracking-[0.03em] disabled:cursor-default disabled:opacity-45"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              <ArenaIcon name="play" size={12} />
              <span className="va-cel-ink-text-sm">{enterLabel}</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      style={safeBottomStyle}
      className="va-desktop-scale order-3 z-30 flex shrink-0 flex-col items-stretch gap-2 pt-2 md:flex-row md:items-end md:justify-between min-[1152px]:pointer-events-none min-[1152px]:order-none min-[1152px]:absolute min-[1152px]:inset-x-3 min-[1152px]:bottom-3 min-[1152px]:p-0"
    >
      <WorldMapNodeDetailCard
        selectedNode={selectedNode}
        isHost={isHost}
        isSelectedUnlocked={isSelectedUnlocked}
        isSelectedCompleted={isSelectedCompleted}
        canMarchHere={canMarchHere}
        kindLabel={kindLabel}
        enterLabel={enterLabel}
        onMarchHere={onMarchHere}
        onEnterSelected={onEnterSelected}
      />
      <HeroStatsPanel
        heroProgress={heroProgress}
        partyGold={partyGold}
        canAllocate={canAllocate}
        onAllocateStat={onAllocateStat}
      />
    </div>
  );
}
