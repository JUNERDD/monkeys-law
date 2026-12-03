import { gameMenuScope } from '../shared/gameKeyboard.js';
import {
  DEFAULT_PVE_WEAPON_ID,
  PVE_KINGDOMS,
  PVE_TOWN_BY_ID,
  PVE_TOWN_CATALOG,
  getPveTownBuffDef,
} from '@monkeys-law/shared';
import type {
  AllTownNpcId,
  ForgedPveGear,
  HeroPveProgress,
  PackedPveBountyProgress,
  PackedPveState,
  PveBountyId,
  PveCurioOfferId,
  PveNpcServiceKind,
  PveShopItemKind,
  PveStatKey,
  PveTownBuffId,
  PveTownId,
} from '@monkeys-law/shared';
import { memo, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { ArenaIcon } from '../icons.js';
import { BlacksmithArmoryModal } from '../worldMap/BlacksmithArmoryModal.js';
import type { ArmoryTab } from '../worldMap/BlacksmithArmoryModal.js';
import { HeroStatsDialog } from './HeroStatsDialog.js';
import { useModalEscape } from '../shared/modalStack.js';
import { OverworldCornerBrackets } from '../worldMap/WorldMapArtwork.js';
import { EpochCycleBanner } from './EpochCycleBanner.js';
import { RiftCrucibleGateModal } from './RiftCrucibleGateModal.js';
import { TownBountyBoardPanel } from './TownBountyBoardPanel.js';
import { TownDistrictNav, TownHubHeader } from './TownHubHeader.js';
import { TownMarketForgePanel } from './TownMarketForgePanel.js';
import { TownNpcPlazaPanel } from './TownNpcPlazaPanel.js';
import { TownTavernPanel } from './TownTavernPanel.js';

export type TownDistrictTab = 'npcs' | 'inn' | 'bounties' | 'market';

export interface TownHubOverlayProps {
  readonly pveState?: PackedPveState | null;
  readonly localPlayerId?: string | null;
  readonly isHost: boolean;
  readonly canLaunchDeck?: boolean;
  readonly isLocalSolo?: boolean;
  readonly initialTab?: TownDistrictTab;
  readonly initialRiftGateOpen?: boolean;
  readonly sketchBrawlMatches?: number;
  readonly fallbackTownId?: PveTownId;
  readonly fallbackPartyGold?: number;
  readonly fallbackHeroProgress?: HeroPveProgress;
  readonly fallbackForgedGear?: readonly ForgedPveGear[];
  readonly fallbackTalkedNpcIds?: readonly AllTownNpcId[];
  readonly fallbackActiveTownBuff?: PveTownBuffId;
  readonly fallbackActiveBounties?: readonly PackedPveBountyProgress[];
  readonly fallbackCompletedBountyIds?: readonly PveBountyId[];
  readonly fallbackPurchasedCurioIds?: readonly PveCurioOfferId[];
  readonly onTalkNpc: (npcId: AllTownNpcId) => void;
  readonly onOrderMeal: (buffId: PveTownBuffId) => void;
  readonly onAcceptBounty: (bountyId: PveBountyId) => void;
  readonly onClaimBounty: (bountyId: PveBountyId) => void;
  readonly onBuyCurio: (offerId: PveCurioOfferId) => void;
  readonly onClose?: () => void;
  readonly onLeaveTown: () => void;
  readonly onAllocateStat?: (stat: PveStatKey) => void;
  readonly onEquipLoadout?: (payload: {
    readonly weaponId?: string;
    readonly companionId?: string | null;
  }) => void;
  readonly onBuyItem?: (itemKind: PveShopItemKind, itemId?: string) => void;
  readonly onEnterPvpMode?: (mode: 'standard' | 'sketch_brawl') => void;
  readonly onOpenDeckReplay?: (deckId: string) => void;
  readonly onOpenCodex?: () => void;
}

const DEFAULT_HERO_PROGRESS: HeroPveProgress = {
  level: 1,
  xp: 0,
  xpToNext: 100,
  statPoints: 0,
  stats: { str: 1, mag: 1, def: 1, agi: 1 },
  equippedWeaponId: DEFAULT_PVE_WEAPON_ID,
  equippedCompanionId: null,
  unlockedWeaponIds: [DEFAULT_PVE_WEAPON_ID],
  unlockedCompanionIds: [],
  potions: 1,
  tonics: 0,
};

const KINGDOM_BY_ID = Object.fromEntries(PVE_KINGDOMS.map((k) => [k.id, k]));

function TownHubOverlayInner({
  pveState = null,
  localPlayerId = null,
  isHost,
  canLaunchDeck,
  isLocalSolo = false,
  initialTab = 'npcs',
  initialRiftGateOpen = false,
  sketchBrawlMatches = 0,
  fallbackTownId = 'town_oakhaven',
  fallbackPartyGold = 0,
  fallbackHeroProgress,
  fallbackForgedGear = [],
  fallbackTalkedNpcIds = [],
  fallbackActiveTownBuff,
  fallbackActiveBounties = [],
  fallbackCompletedBountyIds = [],
  fallbackPurchasedCurioIds = [],
  onTalkNpc,
  onOrderMeal,
  onAcceptBounty,
  onClaimBounty,
  onBuyCurio,
  onClose,
  onLeaveTown,
  onAllocateStat,
  onEquipLoadout,
  onBuyItem,
  onEnterPvpMode,
  onOpenDeckReplay,
  onOpenCodex,
}: TownHubOverlayProps): JSX.Element {
  const { locale, messages } = useI18n();
  useModalEscape(Boolean(onClose), 'modal', onClose);
  const [activeTab, setActiveTab] = useState<TownDistrictTab>(initialTab);
  const [statsOpen, setStatsOpen] = useState(false);
  const [riftGateOpen, setRiftGateOpen] = useState(initialRiftGateOpen);
  const [armoryState, setArmoryState] = useState<{ open: boolean; tab: ArmoryTab }>({
    open: false,
    tab: 'weapons',
  });

  const resolvedTownId = pveState?.currentTownId ?? fallbackTownId;
  const townDef = PVE_TOWN_BY_ID[resolvedTownId] ?? PVE_TOWN_CATALOG[0]!;
  const kingdomDef = KINGDOM_BY_ID[townDef.kingdomId];
  const partyGold = pveState?.partyGold ?? fallbackPartyGold;
  const forgedGear = pveState?.forgedGear ?? fallbackForgedGear;
  const heroProgress: HeroPveProgress =
    (localPlayerId && pveState?.heroProgress?.[localPlayerId]) ||
    fallbackHeroProgress ||
    DEFAULT_HERO_PROGRESS;

  const talkedNpcIds = pveState?.talkedNpcIds ?? fallbackTalkedNpcIds;
  const activeTownBuff = pveState?.activeTownBuff ?? fallbackActiveTownBuff;
  const activeBounties = pveState?.activeBounties ?? fallbackActiveBounties;
  const completedBountyIds = pveState?.completedBountyIds ?? fallbackCompletedBountyIds;
  const purchasedCurioIds = pveState?.purchasedCurioIds ?? fallbackPurchasedCurioIds;

  const activeBuffDef = activeTownBuff ? getPveTownBuffDef(activeTownBuff) : null;
  const talkedSet = new Set<AllTownNpcId>(talkedNpcIds);
  const unclaimedGiftsCount = townDef.npcIds.filter((id) => !talkedSet.has(id)).length;
  const claimableBountiesCount = activeBounties.filter((b) => b.completed).length;

  const handleNavigateService = (serviceKind: PveNpcServiceKind) => {
    if (serviceKind === 'inn') setActiveTab('inn');
    else if (serviceKind === 'bounty_board') setActiveTab('bounties');
    else if (serviceKind === 'curios') setActiveTab('market');
    else if (serviceKind === 'armory') setArmoryState({ open: true, tab: 'weapons' });
    else if (serviceKind === 'spirit_shrine') setArmoryState({ open: true, tab: 'companions' });
    else if (serviceKind === 'chronicle') onOpenCodex?.();
  };

  const townName = pickBilingualText(townDef.name, townDef.nameZh, locale);
  const kingdomName = kingdomDef
    ? pickBilingualText(kingdomDef.name, kingdomDef.nameZh, locale)
    : '';

  return (
    <div
      ref={gameMenuScope}
      role="dialog"
      aria-modal="true"
      aria-label={messages.town.overlayAria}
      data-testid="pve-town-hub-overlay"
      className="fixed inset-0 z-45 flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-[#07100a]"
    >
      {/* Full-Bleed Framed Town Scenic Vista Backdrop */}
      <img
        {...resolveAssetImgProps(townDef.artPath)}
        alt={townName}
        data-testid="town-backdrop-img"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,14,10,0.82) 0%, rgba(10,16,12,0.58) 38%, rgba(8,13,10,0.88) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="va-overworld-vignette pointer-events-none absolute inset-0"
      />
      <OverworldCornerBrackets />

      {statsOpen && (
        <HeroStatsDialog
          onClose={() => setStatsOpen(false)}
          heroProgress={heroProgress}
          partyGold={partyGold}
          canAllocate={Boolean(onAllocateStat)}
          onAllocateStat={(stat) => onAllocateStat?.(stat)}
          onOpenArmory={() => setArmoryState({ open: true, tab: 'weapons' })}
        />
      )}

      <TownHubHeader
        townDef={townDef}
        kingdomName={kingdomName}
        partyGold={partyGold}
        heroProgress={heroProgress}
        activeBuffDef={activeBuffDef}
        statsOpen={statsOpen}
        isHost={isHost}
        onToggleStats={() => setStatsOpen((open) => !open)}
        {...(onOpenCodex ? { onOpenCodex } : {})}
        onLeaveTown={onLeaveTown}
      />

      {/* Main Town Square Workspace */}
      <main className="va-scrollbar relative z-20 mx-auto flex w-full max-w-[1120px] flex-1 flex-col gap-3 overflow-y-auto px-3 py-3 sm:px-5">
        {(pveState?.epochState || onEnterPvpMode) && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {pveState?.epochState ? (
              <EpochCycleBanner epochState={pveState.epochState} />
            ) : (
              <span />
            )}
            {onEnterPvpMode && onOpenDeckReplay && (
              <button
                type="button"
                data-testid="town-hub-rift-gate-btn"
                onClick={() => setRiftGateOpen(true)}
                className="va-btn-brawler-slate inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11.5px] font-black text-[#7dd3fc]"
              >
                <ArenaIcon name="spark" size={13} />
                <span>{messages.loreExpansion.riftGate.openButton}</span>
              </button>
            )}
          </div>
        )}

        <TownDistrictNav
          activeTab={activeTab}
          unclaimedGiftsCount={unclaimedGiftsCount}
          claimableBountiesCount={claimableBountiesCount}
          onSelectTab={setActiveTab}
        />

        {activeTab === 'npcs' && (
          <TownNpcPlazaPanel
            townDef={townDef}
            talkedNpcIds={talkedNpcIds}
            {...(pveState?.epochState?.cycle ? { cycle: pveState.epochState.cycle } : {})}
            isHost={isHost}
            onTalkNpc={onTalkNpc}
            onNavigateService={handleNavigateService}
          />
        )}
        {activeTab === 'inn' && (
          <TownTavernPanel
            townDef={townDef}
            partyGold={partyGold}
            {...(activeTownBuff ? { activeTownBuff } : {})}
            isHost={isHost}
            onOrderMeal={onOrderMeal}
          />
        )}
        {activeTab === 'bounties' && (
          <TownBountyBoardPanel
            townDef={townDef}
            activeBounties={activeBounties}
            completedBountyIds={completedBountyIds}
            isHost={isHost}
            onAcceptBounty={onAcceptBounty}
            onClaimBounty={onClaimBounty}
          />
        )}
        {activeTab === 'market' && (
          <TownMarketForgePanel
            townDef={townDef}
            partyGold={partyGold}
            heroProgress={heroProgress}
            purchasedCurioIds={purchasedCurioIds}
            isHost={isHost}
            onBuyCurio={onBuyCurio}
            onOpenArmory={() => setArmoryState({ open: true, tab: 'weapons' })}
            onToggleHeroStats={() => setStatsOpen((open) => !open)}
          />
        )}
      </main>

      {armoryState.open && (
        <BlacksmithArmoryModal
          heroProgress={heroProgress}
          partyGold={partyGold}
          forgedGear={forgedGear}
          initialTab={armoryState.tab}
          onEquipLoadout={(payload) => onEquipLoadout?.(payload)}
          onBuyItem={(kind, id) => onBuyItem?.(kind, id)}
          onClose={() => setArmoryState((prev) => ({ ...prev, open: false }))}
        />
      )}

      {riftGateOpen && onEnterPvpMode && onOpenDeckReplay && (
        <RiftCrucibleGateModal
          isHost={isHost}
          {...(canLaunchDeck !== undefined ? { canLaunchDeck } : {})}
          isLocalSolo={isLocalSolo}
          sketchBrawlMatches={sketchBrawlMatches}
          onEnterPvpMode={onEnterPvpMode}
          onOpenDeckReplay={onOpenDeckReplay}
          onReturnWorldMap={onLeaveTown}
          onClose={() => setRiftGateOpen(false)}
        />
      )}
    </div>
  );
}

export const TownHubOverlay = memo(TownHubOverlayInner);
