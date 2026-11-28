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
import { WalkableTownPropDrawer } from './WalkableTownPropDrawer.js';
import {
  DEFAULT_WALKABLE_HERO_PROGRESS,
  TOWN_KINGDOM_BY_ID,
  findNearbyWalkableProp,
  resolveTownCycleLayer,
} from './walkableTownHelpers.js';

export { findNearbyWalkableProp, resolveTownCycleLayer };

export interface WalkableTownHudProps {
  readonly pveState: PackedPveState;
  readonly localPlayerId?: string | null;
  readonly localPlayer?: PackedPlayer | null;
  readonly isHost: boolean;
  readonly sketchBrawlMatches?: number;
  readonly fallbackPartyGold?: number;
  readonly fallbackHeroProgress?: HeroPveProgress;
  readonly fallbackForgedGear?: readonly ForgedPveGear[];
  readonly fallbackTalkedNpcIds?: readonly AllTownNpcId[];
  readonly fallbackActiveTownBuff?: PveTownBuffId;
  readonly fallbackActiveBounties?: readonly PackedPveBountyProgress[];
  readonly fallbackCompletedBountyIds?: readonly PveBountyId[];
  readonly fallbackPurchasedCurioIds?: readonly PveCurioOfferId[];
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
    onInteractProp,
    onOpenCodex,
    onDrawerOpenChange,
  } = props;
  const { locale, messages } = useI18n();
  const [activeDrawer, setActiveDrawer] = useState<WalkableTownDrawerServiceKind | null>(null);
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
    () => findNearbyWalkableProp(stageDef.props, localPlayer?.x, cycleLayer),
    [stageDef.props, localPlayer?.x, cycleLayer],
  );
  useEffect(() => {
    onDrawerOpenChange?.(activeDrawer !== null || fullDirectoryOpen);
    return () => onDrawerOpenChange?.(false);
  }, [activeDrawer, fullDirectoryOpen, onDrawerOpenChange]);

  const handleActivateProp = useCallback(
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

  useEffect(() => {
    if (typeof window === 'undefined' || !nearbyProp || activeDrawer || fullDirectoryOpen) {
      return undefined;
    }
    const handleKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (ev.code === 'KeyE') {
        ev.preventDefault();
        handleActivateProp(nearbyProp);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeDrawer, fullDirectoryOpen, handleActivateProp, nearbyProp]);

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
      className="pointer-events-none fixed inset-0 z-35 flex flex-col justify-between p-3 sm:p-4"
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

      <div className="flex flex-col items-center gap-2">
        {nearbyProp && (
          <button
            type="button"
            data-testid="walkable-town-nearby-prompt"
            onClick={() => handleActivateProp(nearbyProp)}
            className="va-btn-brawler-gold pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-2xl border-[2.5px] border-[#181412] px-4 py-2 text-[13px] font-black shadow-[0_4px_0_#12100e]"
          >
            <ArenaIcon name="spark" size={14} />
            <span>
              {wtText.promptInteract(
                pickBilingualText(nearbyProp.label, nearbyProp.labelZh, locale),
              )}
            </span>
          </button>
        )}

        <div
          data-testid="walkable-town-prop-dock"
          className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border-2 border-[#181412] bg-[#0e1712]/90 px-2.5 py-1.5 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/30"
        >
          {visibleProps.map((prop) => {
            const label = pickBilingualText(prop.label, prop.labelZh, locale);
            const isNear = nearbyProp?.propId === prop.propId;
            return (
              <button
                key={prop.propId}
                type="button"
                data-testid={`town-prop-chip-${prop.kind}`}
                onClick={() => handleActivateProp(prop)}
                className={`cursor-pointer rounded-lg border px-2 py-1 text-[10.5px] font-extrabold transition-colors ${
                  isNear
                    ? 'border-[#f4c430] bg-[#2a210a] text-[#fde047]'
                    : 'border-[#181412] bg-[#16221b] text-[#d7cab4] hover:border-[#d4a44a] hover:text-[#fffdf5]'
                }`}
              >
                {label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setStatsOpen((open) => !open)}
            className="cursor-pointer rounded-lg border border-[#181412] bg-[#1a261f] px-2 py-1 text-[10.5px] font-extrabold text-[#5ee08d]"
          >
            {messages.pve.levelShort(heroProgress.level)}
          </button>
        </div>
      </div>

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
          onOrderMeal={props.onOrderMeal}
          onAcceptBounty={props.onAcceptBounty}
          onClaimBounty={props.onClaimBounty}
          onBuyCurio={props.onBuyCurio}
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
