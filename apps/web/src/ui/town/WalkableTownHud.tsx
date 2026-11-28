import {
  PVE_TOWN_BY_ID,
  PVE_TOWN_CATALOG,
  getPveTownBuffDef,
  getWalkableTownStage,
} from '@monkeys-law/shared';
import type {
  AllTownNpcId,
  ForgedPveGear,
  HeroPveProgress,
  PackedPlayer,
  PackedPveBountyProgress,
  PackedPveState,
  PveBountyId,
  PveCurioOfferId,
  PveShopItemKind,
  PveStatKey,
  PveTownBuffId,
  PveTownId,
  TownInteractivePropDef,
} from '@monkeys-law/shared';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { WalkableTownDrawerServiceKind } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { TownBastionGlyph, TownMealGlyph } from '../icons/townEmblems.js';
import { HeroStatsPanel } from '../worldMap/HeroStatsPanel.js';
import { EpochCycleBanner } from './EpochCycleBanner.js';
import { TownHubOverlay } from './TownHubOverlay.js';
import { WalkableTownPropDock } from './WalkableTownPropDock.js';
import { WalkableTownPropDrawer } from './WalkableTownPropDrawer.js';
import {
  DEFAULT_WALKABLE_HERO_PROGRESS,
  TOWN_KINGDOM_BY_ID,
  findNearbyWalkableProp,
  isPlayerInPropRange,
  resolveTownCycleLayer,
  useWalkableTownControls,
} from './walkableTownHelpers.js';

export { findNearbyWalkableProp, isPlayerInPropRange, resolveTownCycleLayer };

export interface WalkableTownHudProps {
  readonly pveState: PackedPveState;
  readonly localPlayerId?: string | null;
  readonly localPlayer?: PackedPlayer | null;
  readonly isHost: boolean;
  readonly isLocalSolo?: boolean;
  readonly sketchBrawlMatches?: number;
  readonly fallbackPartyGold?: number;
  readonly fallbackHeroProgress?: HeroPveProgress;
  readonly fallbackForgedGear?: readonly ForgedPveGear[];
  readonly fallbackTalkedNpcIds?: readonly AllTownNpcId[];
  readonly fallbackActiveTownBuff?: PveTownBuffId;
  readonly fallbackActiveBounties?: readonly PackedPveBountyProgress[];
  readonly fallbackCompletedBountyIds?: readonly PveBountyId[];
  readonly fallbackPurchasedCurioIds?: readonly PveCurioOfferId[];
  readonly onMoveToProp?: (targetX: number, targetZ: number) => void;
  readonly onInteractProp: (propId: string) => void;
  readonly onTalkNpc: (npcId: AllTownNpcId) => void;
  readonly onOrderMeal: (buffId: PveTownBuffId) => void;
  readonly onAcceptBounty: (bountyId: PveBountyId) => void;
  readonly onClaimBounty: (bountyId: PveBountyId) => void;
  readonly onBuyCurio: (offerId: PveCurioOfferId) => void;
  readonly onLeaveTown: () => void;
  readonly onAllocateStat?: (stat: PveStatKey) => void;
  readonly onEquipLoadout?: (payload: {
    readonly weaponId?: string;
    readonly companionId?: string | null;
  }) => void;
  readonly onBuyItem?: (itemKind: PveShopItemKind, itemId?: string) => void;
  readonly onEnterPvpMode: (mode: 'standard' | 'sketch_brawl') => void;
  readonly onOpenDeckReplay: (deckId: string) => void;
  readonly onOpenCodex?: () => void;
  readonly onDrawerOpenChange?: (open: boolean) => void;
}

function WalkableTownHudInner(props: WalkableTownHudProps): JSX.Element {
  const {
    pveState,
    localPlayerId = null,
    localPlayer = null,
    isHost,
    isLocalSolo = false,
    onMoveToProp,
    onInteractProp,
    onOpenCodex,
    onDrawerOpenChange,
  } = props;
  const { locale, messages } = useI18n();
  const [activeDrawer, setActiveDrawer] = useState<WalkableTownDrawerServiceKind | null>(null);
  const [pendingPropId, setPendingPropId] = useState<string | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);
  const [fullDirectoryOpen, setFullDirectoryOpen] = useState(false);
  const resolvedTownId: PveTownId = pveState.currentTownId ?? 'town_oakhaven';
  const townDef = PVE_TOWN_BY_ID[resolvedTownId] ?? PVE_TOWN_CATALOG[0]!;
  const stageDef = getWalkableTownStage(townDef.id);
  const kingdomDef = TOWN_KINGDOM_BY_ID[townDef.kingdomId];
  const cycleLayer = resolveTownCycleLayer(pveState.epochState?.cycle);
  const visibleProps = useMemo(
    () => stageDef.props.filter((p) => !p.cycleMask || p.cycleMask.includes(cycleLayer)),
    [stageDef.props, cycleLayer],
  );
  const nearbyProp = useMemo(
    () => findNearbyWalkableProp(stageDef.props, localPlayer?.x, localPlayer?.z, cycleLayer),
    [stageDef.props, localPlayer?.x, localPlayer?.z, cycleLayer],
  );
  useEffect(() => {
    onDrawerOpenChange?.(activeDrawer !== null || fullDirectoryOpen);
    return () => onDrawerOpenChange?.(false);
  }, [activeDrawer, fullDirectoryOpen, onDrawerOpenChange]);

  const clearPendingProp = useCallback(() => setPendingPropId(null), []);
  const handleActivateInRangeProp = useCallback(
    (prop: TownInteractivePropDef) => {
      onInteractProp(prop.propId);
      if (prop.serviceKind === 'chronicle') {
        onOpenCodex?.();
        return;
      }
      setActiveDrawer(prop.serviceKind);
    },
    [onInteractProp, onOpenCodex],
  );
  const handleSelectPropChip = useCallback(
    (prop: TownInteractivePropDef) => {
      if (isPlayerInPropRange(prop, localPlayer?.x, localPlayer?.z)) {
        setPendingPropId(null);
        handleActivateInRangeProp(prop);
        return;
      }
      setPendingPropId(prop.propId);
      onMoveToProp?.(prop.x, prop.z);
    },
    [handleActivateInRangeProp, localPlayer?.x, localPlayer?.z, onMoveToProp],
  );

  useWalkableTownControls({
    stageDef,
    visibleProps,
    nearbyProp,
    playerX: localPlayer?.x,
    playerZ: localPlayer?.z,
    pendingPropId,
    disabled: activeDrawer !== null || fullDirectoryOpen,
    onClearPendingProp: clearPendingProp,
    onActivateInRangeProp: handleActivateInRangeProp,
    ...(onMoveToProp ? { onMoveToProp } : {}),
  });

  const partyGold = pveState.partyGold ?? props.fallbackPartyGold ?? 0;
  const forgedGear = pveState.forgedGear ?? props.fallbackForgedGear ?? [];
  const heroProgress: HeroPveProgress =
    (localPlayerId && pveState.heroProgress?.[localPlayerId]) ||
    props.fallbackHeroProgress ||
    DEFAULT_WALKABLE_HERO_PROGRESS;
  const activeTownBuff = pveState.activeTownBuff ?? props.fallbackActiveTownBuff;
  const activeBuffDef = activeTownBuff ? getPveTownBuffDef(activeTownBuff) : null;
  const activeBounties = pveState.activeBounties ?? props.fallbackActiveBounties ?? [];
  const completedBountyIds = pveState.completedBountyIds ?? props.fallbackCompletedBountyIds ?? [];
  const purchasedCurioIds = pveState.purchasedCurioIds ?? props.fallbackPurchasedCurioIds ?? [];
  const talkedNpcIds = pveState.talkedNpcIds ?? props.fallbackTalkedNpcIds ?? [];

  if (fullDirectoryOpen) {
    return (
      <TownHubOverlay
        pveState={pveState}
        localPlayerId={localPlayerId}
        isHost={isHost}
        isLocalSolo={isLocalSolo}
        fallbackPartyGold={partyGold}
        fallbackHeroProgress={heroProgress}
        fallbackForgedGear={forgedGear}
        fallbackTalkedNpcIds={talkedNpcIds}
        {...(activeTownBuff ? { fallbackActiveTownBuff: activeTownBuff } : {})}
        fallbackActiveBounties={activeBounties}
        fallbackCompletedBountyIds={completedBountyIds}
        fallbackPurchasedCurioIds={purchasedCurioIds}
        sketchBrawlMatches={props.sketchBrawlMatches ?? 0}
        onTalkNpc={props.onTalkNpc}
        onOrderMeal={props.onOrderMeal}
        onAcceptBounty={props.onAcceptBounty}
        onClaimBounty={props.onClaimBounty}
        onBuyCurio={props.onBuyCurio}
        onLeaveTown={() => setFullDirectoryOpen(false)}
        {...(props.onAllocateStat ? { onAllocateStat: props.onAllocateStat } : {})}
        {...(props.onEquipLoadout ? { onEquipLoadout: props.onEquipLoadout } : {})}
        {...(props.onBuyItem ? { onBuyItem: props.onBuyItem } : {})}
        onEnterPvpMode={props.onEnterPvpMode}
        onOpenDeckReplay={props.onOpenDeckReplay}
        {...(props.onOpenCodex ? { onOpenCodex: props.onOpenCodex } : {})}
      />
    );
  }

  const townName = pickBilingualText(townDef.name, townDef.nameZh, locale);
  const kingdomName = kingdomDef
    ? pickBilingualText(kingdomDef.name, kingdomDef.nameZh, locale)
    : '';
  const wtText = messages.loreExpansion.walkableTown;

  return (
    <div
      role="region"
      aria-label={wtText.hudAria}
      data-testid="walkable-town-hud"
      className="pointer-events-none fixed inset-0 z-35 flex flex-col justify-between px-3 pb-12 pt-12 sm:px-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <div className="va-overworld-ribbon flex items-center gap-2 rounded-xl px-3 py-1.5">
            <TownBastionGlyph size={20} />
            <h2 className="truncate text-[13.5px] font-black text-[#fef08a]">{townName}</h2>
            {kingdomName && (
              <span
                style={{ color: townDef.accentHex }}
                className="hidden rounded border border-[#181412] bg-[#14110c] px-1.5 py-[1px] text-[9.5px] font-black sm:inline"
              >
                {kingdomName}
              </span>
            )}
          </div>
          <EpochCycleBanner epochState={pveState.epochState ?? null} />
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {activeBuffDef && (
            <div className="va-overworld-purse hidden items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-black text-[#fef08a] md:flex">
              <TownMealGlyph buffId={activeBuffDef.id} size={16} />
              <span>{pickBilingualText(activeBuffDef.name, activeBuffDef.nameZh, locale)}</span>
            </div>
          )}
          <div className="va-overworld-purse flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-black tabular-nums text-[#fef08a]">
            <ArenaIcon name="coin" size={13} className="text-[#f4c430]" />
            <span>{partyGold}G</span>
          </div>
          <button
            type="button"
            data-testid="walkable-town-rift-gate-btn"
            onClick={() => setActiveDrawer('pvp_crucible')}
            className="va-btn-brawler-slate inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11.5px] font-black text-[#7dd3fc]"
          >
            <ArenaIcon name="spark" size={13} />
            <span>{messages.loreExpansion.riftGate.openButton}</span>
          </button>
          <button
            type="button"
            data-testid="walkable-town-directory-btn"
            onClick={() => setFullDirectoryOpen(true)}
            className="va-hardware-switch inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11.5px] font-black"
          >
            <span>{wtText.fullMenuButton}</span>
          </button>
          <button
            type="button"
            data-testid="walkable-town-leave-btn"
            disabled={!isHost}
            onClick={props.onLeaveTown}
            className="va-btn-start-brawl inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11.5px] font-black disabled:cursor-default disabled:opacity-45"
          >
            <ArenaIcon name="map" size={13} />
            <span>{messages.town.leaveTown}</span>
          </button>
        </div>
      </div>

      {statsOpen && (
        <div className="pointer-events-auto flex justify-end">
          <HeroStatsPanel
            heroProgress={heroProgress}
            partyGold={partyGold}
            canAllocate={Boolean(props.onAllocateStat)}
            onAllocateStat={(stat) => props.onAllocateStat?.(stat)}
            onOpenArmory={() => setActiveDrawer('armory')}
          />
        </div>
      )}

      <WalkableTownPropDock
        visibleProps={visibleProps}
        nearbyProp={nearbyProp}
        pendingPropId={pendingPropId}
        heroLevel={heroProgress.level}
        onActivateInRangeProp={handleActivateInRangeProp}
        onSelectPropChip={handleSelectPropChip}
        onToggleStats={() => setStatsOpen((open) => !open)}
      />

      {activeDrawer && (
        <WalkableTownPropDrawer
          serviceKind={activeDrawer}
          townDef={townDef}
          partyGold={partyGold}
          heroProgress={heroProgress}
          forgedGear={forgedGear}
          {...(activeTownBuff ? { activeTownBuff } : {})}
          activeBounties={activeBounties}
          completedBountyIds={completedBountyIds}
          purchasedCurioIds={purchasedCurioIds}
          {...(pveState.epochState ? { epochState: pveState.epochState } : {})}
          localPlayer={localPlayer}
          sketchBrawlMatches={props.sketchBrawlMatches ?? 0}
          isHost={isHost}
          isLocalSolo={isLocalSolo}
          onOrderMeal={props.onOrderMeal}
          onAcceptBounty={props.onAcceptBounty}
          onClaimBounty={props.onClaimBounty}
          onBuyCurio={props.onBuyCurio}
          onOpenArmory={() => setActiveDrawer('armory')}
          onToggleHeroStats={() => {
            setActiveDrawer(null);
            setStatsOpen((open) => !open);
          }}
          {...(props.onEquipLoadout ? { onEquipLoadout: props.onEquipLoadout } : {})}
          {...(props.onBuyItem ? { onBuyItem: props.onBuyItem } : {})}
          onEnterPvpMode={props.onEnterPvpMode}
          onOpenDeckReplay={props.onOpenDeckReplay}
          onLeaveTown={props.onLeaveTown}
          onClose={() => setActiveDrawer(null)}
        />
      )}
    </div>
  );
}

export const WalkableTownHud = memo(WalkableTownHudInner);
