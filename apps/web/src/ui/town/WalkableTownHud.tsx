import {
  PVE_TOWN_BY_ID,
  PVE_TOWN_CATALOG,
  getPveTownBuffDef,
  getWalkableTownStage,
} from '@monkeys-law/shared';
import type { HeroPveProgress, PveTownId, TownInteractivePropDef } from '@monkeys-law/shared';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { WalkableTownDrawerServiceKind } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { useTouchHudActive } from '../mobile/touchHudMode.js';
import { useDeviceCapabilities } from '../mobile/useDeviceCapabilities.js';
import { useInputMode } from '../mobile/useMobileShellEffects.js';
import { BlacksmithArmoryModal } from '../worldMap/BlacksmithArmoryModal.js';
import { HeroStatsDialog } from './HeroStatsDialog.js';
import { TownHubOverlay } from './TownHubOverlay.js';
import { WalkableTownPropDock } from './WalkableTownPropDock.js';
import { WalkableTownPropDrawer } from './WalkableTownPropDrawer.js';
import { WalkableTownTopBar } from './WalkableTownTopBar.js';
import {
  DEFAULT_WALKABLE_HERO_PROGRESS,
  TOWN_KINGDOM_BY_ID,
  findNearbyWalkableProp,
  isPlayerInPropRange,
  resolveTownCycleLayer,
  useWalkableTownControls,
} from './walkableTownHelpers.js';
import type { WalkableTownHudProps as BaseWalkableTownHudProps } from './walkableTownHelpers.js';

export { findNearbyWalkableProp, isPlayerInPropRange, resolveTownCycleLayer };
export type WalkableTownHudProps = BaseWalkableTownHudProps & {
  readonly canLaunchDeck?: boolean;
};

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
    onOpenMatchMenu,
    inputMode,
    onDrawerOpenChange,
  } = props;
  const { locale, messages } = useI18n();
  const activeInputMode = useInputMode(inputMode);
  const isTouchHud = useTouchHudActive(inputMode);
  const { viewportHeight } = useDeviceCapabilities();
  const isCompactTownHud = isTouchHud || viewportHeight < 520;
  const isTouchMode = isTouchHud || activeInputMode === 'touch';
  const [activeDrawer, setActiveDrawer] = useState<WalkableTownDrawerServiceKind | null>(null);
  const [pendingPropId, setPendingPropId] = useState<string | null>(null);
  const [armoryOpen, setArmoryOpen] = useState(false);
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
  const dialogOpen = activeDrawer !== null || fullDirectoryOpen || statsOpen || armoryOpen;
  useEffect(() => {
    onDrawerOpenChange?.(dialogOpen);
    return () => onDrawerOpenChange?.(false);
  }, [dialogOpen, onDrawerOpenChange]);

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
    disabled: dialogOpen,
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

  const directory = fullDirectoryOpen ? (
    <TownHubOverlay
      pveState={pveState}
      localPlayerId={localPlayerId}
      isHost={isHost}
      {...(props.canLaunchDeck !== undefined ? { canLaunchDeck: props.canLaunchDeck } : {})}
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
      onClose={() => setFullDirectoryOpen(false)}
      onLeaveTown={() => setFullDirectoryOpen(false)}
      {...(props.onAllocateStat ? { onAllocateStat: props.onAllocateStat } : {})}
      {...(props.onEquipLoadout ? { onEquipLoadout: props.onEquipLoadout } : {})}
      {...(props.onBuyItem ? { onBuyItem: props.onBuyItem } : {})}
      onEnterPvpMode={props.onEnterPvpMode}
      onOpenDeckReplay={props.onOpenDeckReplay}
      {...(props.onOpenCodex ? { onOpenCodex: props.onOpenCodex } : {})}
    />
  ) : null;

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
      data-compact-hud={isCompactTownHud ? 'true' : 'false'}
      style={{
        paddingTop: isCompactTownHud
          ? 'calc(env(safe-area-inset-top, 0px) + 6px)'
          : 'calc(env(safe-area-inset-top, 0px) + 10px)',
        paddingBottom: isCompactTownHud
          ? 'max(8px, calc(env(safe-area-inset-bottom, 0px) + 6px))'
          : 'max(10px, calc(env(safe-area-inset-bottom, 0px) + 10px))',
        paddingLeft: isCompactTownHud
          ? 'max(10px, env(safe-area-inset-left, 0px))'
          : 'max(12px, env(safe-area-inset-left, 0px))',
        paddingRight: isCompactTownHud
          ? 'max(10px, env(safe-area-inset-right, 0px))'
          : 'max(12px, env(safe-area-inset-right, 0px))',
      }}
      className="pointer-events-none fixed inset-0 z-[41] flex flex-col justify-between"
    >
      <WalkableTownTopBar
        townDef={townDef}
        townName={townName}
        kingdomName={kingdomName}
        epochState={pveState.epochState ?? null}
        activeBuffDef={activeBuffDef}
        partyGold={partyGold}
        isHost={isHost}
        isTouchHud={isTouchHud}
        isCompactTownHud={isCompactTownHud}
        {...(onOpenMatchMenu ? { onOpenMatchMenu } : {})}
        onOpenRiftGate={() => setActiveDrawer('pvp_crucible')}
        onOpenFullDirectory={() => setFullDirectoryOpen(true)}
        onLeaveTown={props.onLeaveTown}
      />

      <WalkableTownPropDock
        visibleProps={visibleProps}
        nearbyProp={nearbyProp}
        pendingPropId={pendingPropId}
        heroLevel={heroProgress.level}
        unspentStatPoints={heroProgress.statPoints}
        compact={isCompactTownHud}
        isTouchMode={isTouchMode}
        hasBottomUtilityRail={!isTouchHud}
        onActivateInRangeProp={handleActivateInRangeProp}
        onSelectPropChip={handleSelectPropChip}
        onToggleStats={() => setStatsOpen((open) => !open)}
      />

      {directory}
      {activeDrawer && (
        <WalkableTownPropDrawer
          serviceKind={activeDrawer}
          compact={isCompactTownHud}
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
          {...(props.canLaunchDeck !== undefined ? { canLaunchDeck: props.canLaunchDeck } : {})}
          isLocalSolo={isLocalSolo}
          onOrderMeal={props.onOrderMeal}
          onAcceptBounty={props.onAcceptBounty}
          onClaimBounty={props.onClaimBounty}
          onBuyCurio={props.onBuyCurio}
          onOpenArmory={() => setArmoryOpen(true)}
          onToggleHeroStats={() => setStatsOpen(true)}
          {...(props.onEquipLoadout ? { onEquipLoadout: props.onEquipLoadout } : {})}
          {...(props.onBuyItem ? { onBuyItem: props.onBuyItem } : {})}
          onEnterPvpMode={props.onEnterPvpMode}
          onOpenDeckReplay={props.onOpenDeckReplay}
          onLeaveTown={props.onLeaveTown}
          onClose={() => setActiveDrawer(null)}
        />
      )}
      {statsOpen && (
        <HeroStatsDialog
          onClose={() => setStatsOpen(false)}
          heroProgress={heroProgress}
          partyGold={partyGold}
          canAllocate={Boolean(props.onAllocateStat)}
          onAllocateStat={(stat) => props.onAllocateStat?.(stat)}
          onOpenArmory={() => setArmoryOpen(true)}
        />
      )}

      {armoryOpen && (
        <BlacksmithArmoryModal
          heroProgress={heroProgress}
          partyGold={partyGold}
          forgedGear={forgedGear}
          onEquipLoadout={(payload) => props.onEquipLoadout?.(payload)}
          onBuyItem={(kind, id) => props.onBuyItem?.(kind, id)}
          onClose={() => setArmoryOpen(false)}
        />
      )}
    </div>
  );
}

export const WalkableTownHud = memo(WalkableTownHudInner);
