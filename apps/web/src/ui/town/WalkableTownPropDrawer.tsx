import { SKETCH_WALL_DISCOUNT_MULT, SOVEREIGN_SEAL_DEFS } from '@monkeys-law/shared';
import type {
  ConservedEpochState,
  ForgedPveGear,
  HeroPveProgress,
  PackedPveBountyProgress,
  PackedPlayer,
  PveBountyId,
  PveCurioOfferId,
  PveShopItemKind,
  PveTownBuffId,
  PveTownDef,
} from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { WalkableTownDrawerServiceKind } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { BlacksmithArmoryModal } from '../worldMap/BlacksmithArmoryModal.js';
import { RiftCrucibleGateModal } from './RiftCrucibleGateModal.js';
import { TownBountyBoardPanel } from './TownBountyBoardPanel.js';
import { TownMarketForgePanel } from './TownMarketForgePanel.js';
import { TownTavernPanel } from './TownTavernPanel.js';

export interface WalkableTownPropDrawerProps {
  readonly serviceKind: WalkableTownDrawerServiceKind;
  readonly compact?: boolean;
  readonly townDef: PveTownDef;
  readonly partyGold: number;
  readonly heroProgress: HeroPveProgress;
  readonly forgedGear: readonly ForgedPveGear[];
  readonly activeTownBuff?: PveTownBuffId;
  readonly activeBounties: readonly PackedPveBountyProgress[];
  readonly completedBountyIds: readonly PveBountyId[];
  readonly purchasedCurioIds: readonly PveCurioOfferId[];
  readonly epochState?: ConservedEpochState;
  readonly localPlayer?: PackedPlayer | null;
  readonly sketchBrawlMatches?: number;
  readonly isHost: boolean;
  readonly isLocalSolo?: boolean;
  readonly onOrderMeal: (buffId: PveTownBuffId) => void;
  readonly onAcceptBounty: (bountyId: PveBountyId) => void;
  readonly onClaimBounty: (bountyId: PveBountyId) => void;
  readonly onBuyCurio: (offerId: PveCurioOfferId) => void;
  readonly onOpenArmory?: () => void;
  readonly onToggleHeroStats?: () => void;
  readonly onEquipLoadout?: (payload: {
    readonly weaponId?: string;
    readonly companionId?: string | null;
  }) => void;
  readonly onBuyItem?: (itemKind: PveShopItemKind, itemId?: string) => void;
  readonly onEnterPvpMode: (mode: 'standard' | 'sketch_brawl') => void;
  readonly onOpenDeckReplay: (deckId: string) => void;
  readonly onLeaveTown: () => void;
  readonly onClose: () => void;
}

export function WalkableTownPropDrawer({
  serviceKind,
  compact = false,
  townDef,
  partyGold,
  heroProgress,
  forgedGear,
  activeTownBuff,
  activeBounties,
  completedBountyIds,
  purchasedCurioIds,
  epochState,
  localPlayer,
  sketchBrawlMatches = 0,
  isHost,
  isLocalSolo = false,
  onOrderMeal,
  onAcceptBounty,
  onClaimBounty,
  onBuyCurio,
  onOpenArmory,
  onToggleHeroStats,
  onEquipLoadout,
  onBuyItem,
  onEnterPvpMode,
  onOpenDeckReplay,
  onLeaveTown,
  onClose,
}: WalkableTownPropDrawerProps): JSX.Element | null {
  const { locale, messages } = useI18n();
  const wtText = messages.loreExpansion.walkableTown;

  if (serviceKind === 'armory' || serviceKind === 'spirit_shrine') {
    return (
      <BlacksmithArmoryModal
        heroProgress={heroProgress}
        partyGold={partyGold}
        forgedGear={forgedGear}
        initialTab={serviceKind === 'spirit_shrine' ? 'companions' : 'weapons'}
        onEquipLoadout={(payload) => onEquipLoadout?.(payload)}
        onBuyItem={(kind, id) => onBuyItem?.(kind, id)}
        onClose={onClose}
      />
    );
  }

  if (serviceKind === 'pvp_crucible' || serviceKind === 'world_map') {
    return (
      <RiftCrucibleGateModal
        isHost={isHost}
        isLocalSolo={isLocalSolo}
        sketchBrawlMatches={sketchBrawlMatches}
        onEnterPvpMode={onEnterPvpMode}
        onOpenDeckReplay={onOpenDeckReplay}
        onReturnWorldMap={onLeaveTown}
        onClose={onClose}
      />
    );
  }

  const plantedSet = new Set(epochState?.plantedSeals ?? []);
  const discountPct = Math.round((1 - SKETCH_WALL_DISCOUNT_MULT) * 100);

  return (
    <aside
      role="dialog"
      aria-label={wtText.drawerTitles[serviceKind]}
      data-testid={`walkable-town-drawer-${serviceKind}`}
      className={`va-scrollbar pointer-events-auto fixed right-3 z-40 flex w-[420px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl border-[2.5px] border-[#181412] bg-[#0e1712]/96 shadow-[var(--shadow-modal)] ring-1 ring-inset ring-[#d4a44a]/45 ${
        compact ? 'bottom-12 top-14' : 'bottom-16 top-16'
      }`}
    >
      <div
        className={`flex items-center justify-between gap-2 border-b-2 border-[#181412] bg-[#16221a] ${
          compact ? 'px-3 py-2' : 'px-4 py-3'
        }`}
      >
        <h3 className="truncate text-[14px] font-black text-[#fef08a]">
          {wtText.drawerTitles[serviceKind]}
        </h3>
        <button
          type="button"
          data-testid="walkable-town-drawer-close"
          onClick={onClose}
          className="va-btn-brawler-utility inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold"
        >
          <ArenaIcon name="close" size={12} />
          <span>{wtText.closeDrawer}</span>
        </button>
      </div>

      <div className={`va-scrollbar flex-1 overflow-y-auto ${compact ? 'p-2.5' : 'p-3.5'}`}>
        {serviceKind === 'inn' && (
          <TownTavernPanel
            townDef={townDef}
            partyGold={partyGold}
            {...(activeTownBuff ? { activeTownBuff } : {})}
            isHost={isHost}
            onOrderMeal={onOrderMeal}
          />
        )}

        {serviceKind === 'bounty_board' && (
          <TownBountyBoardPanel
            townDef={townDef}
            activeBounties={activeBounties}
            completedBountyIds={completedBountyIds}
            isHost={isHost}
            onAcceptBounty={onAcceptBounty}
            onClaimBounty={onClaimBounty}
          />
        )}

        {serviceKind === 'curios' && (
          <TownMarketForgePanel
            townDef={townDef}
            partyGold={partyGold}
            heroProgress={heroProgress}
            purchasedCurioIds={purchasedCurioIds}
            isHost={isHost}
            onBuyCurio={onBuyCurio}
            onOpenArmory={() => onOpenArmory?.()}
            onToggleHeroStats={() => onToggleHeroStats?.()}
          />
        )}

        {serviceKind === 'epoch_shrine' && (
          <div data-testid="epoch-shrine-drawer" className="space-y-3">
            <p className="rounded-xl border border-[#38bdf8]/40 bg-[#0b1f2e] p-3 text-[11.5px] leading-relaxed text-[#bae6fd]">
              {wtText.epochShrineDormantNote}
            </p>
            <div className="space-y-2">
              {SOVEREIGN_SEAL_DEFS.map((seal) => {
                const planted = plantedSet.has(seal.id);
                return (
                  <div
                    key={seal.id}
                    className={`rounded-xl border-2 border-[#181412] p-2.5 ${
                      planted
                        ? 'bg-[#1a221d] ring-1 ring-inset ring-[#38bdf8]/45'
                        : 'bg-[#111714] opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-black text-[#fffdf5]">
                        {pickBilingualText(seal.name, seal.nameZh, locale)}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                          planted
                            ? 'bg-[#0c2738] text-[#7dd3fc]'
                            : 'bg-[#1c2320] text-[var(--ink-muted)]'
                        }`}
                      >
                        {planted
                          ? messages.loreExpansion.codexLore.plantedBadge
                          : messages.loreExpansion.codexLore.unplantedBadge}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[var(--ink-muted)]">
                      {pickBilingualText(seal.description, seal.descriptionZh, locale)}
                    </p>
                  </div>
                );
              })}
            </div>
            {plantedSet.size === 0 && (
              <p className="text-[11px] font-semibold text-[#f4d474]">
                {wtText.epochShrineEmptyNote}
              </p>
            )}
          </div>
        )}

        {serviceKind === 'sparring_dummy' && (
          <div data-testid="sparring-dummy-drawer" className="space-y-3">
            <div className="rounded-xl border-2 border-[#181412] bg-[#1b160d] p-3.5 text-center">
              <div className="text-[11px] font-extrabold uppercase text-[#f4c430]">
                {wtText.sparringDummyHeading}
              </div>
              <div className="mt-1 text-[15px] font-black tabular-nums text-[#fffdf5]">
                {wtText.sparringDummyDpsLabel(
                  localPlayer?.comboCount ?? 0,
                  Math.round(localPlayer?.damagePct ?? 0),
                )}
              </div>
            </div>
            <p className="text-[12px] leading-relaxed text-[var(--ink-muted)]">
              {wtText.sparringDummyTip}
            </p>
          </div>
        )}

        {serviceKind === 'ink_practice' && (
          <div data-testid="ink-practice-drawer" className="space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-[#181412] bg-[#0e2333] p-3">
              <span className="text-[12.5px] font-black text-[#7dd3fc]">
                {wtText.inkPracticeHeading}
              </span>
              <span className="rounded-md border border-[#38bdf8]/55 bg-[#082f49] px-2 py-0.5 text-[11px] font-black text-[#fde047]">
                -{discountPct}% · {wtText.inkPracticeDiscountBadge}
              </span>
            </div>
            <p className="text-[12px] leading-relaxed text-[var(--ink-muted)]">
              {wtText.inkPracticeTip}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
