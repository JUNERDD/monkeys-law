import { isP2pRoomCode } from '@monkeys-law/shared';
import type {
  AllTownNpcId,
  PackedPlayer,
  PackedPveState,
  PveBountyId,
  PveCurioOfferId,
  PveShopItemKind,
  PveStatKey,
  PveTownBuffId,
} from '@monkeys-law/shared';
import type { JSX } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import type { InputMode } from '../../input/touchCapabilities.js';
import type { GameTransport } from '../../transport/GameTransport.js';
import { LazyModalErrorBoundary } from '../shared/LazyModalErrorBoundary.js';
import { WalkableTownHud } from '../town/WalkableTownHud.js';
import type { LocalCampaignProgress } from './campaignProgressStorage.js';
import { LazyTownHubOverlay } from './lazyModals.js';

export interface PveTownModalHostProps {
  readonly transport: GameTransport;
  readonly sfx: SfxEngine;
  readonly activePveState: PackedPveState | null;
  readonly localPlayerId: string | null;
  readonly localPackedPlayer: PackedPlayer | null;
  readonly canControlPve: boolean;
  readonly canLaunchDeck?: boolean;
  readonly isRoomHost?: boolean;
  readonly campaignProgress: LocalCampaignProgress;
  readonly sketchBrawlMatches: number;
  readonly onEnterPvpMode: (mode: 'standard' | 'sketch_brawl') => void;
  readonly onOpenDeckReplay: (deckId: string) => void;
  readonly onOpenCodex: () => void;
  readonly onOpenMatchMenu?: () => void;
  readonly inputMode?: InputMode;
  readonly onWalkableTownDrawerOpenChange?: (open: boolean) => void;
}

export function PveTownModalHost({
  transport,
  sfx,
  activePveState,
  localPlayerId,
  localPackedPlayer,
  canControlPve,
  canLaunchDeck,
  isRoomHost,
  campaignProgress,
  sketchBrawlMatches,
  onEnterPvpMode,
  onOpenDeckReplay,
  onOpenCodex,
  onOpenMatchMenu,
  inputMode,
  onWalkableTownDrawerOpenChange,
}: PveTownModalHostProps): JSX.Element {
  const isLocalSolo = typeof transport.isLocalSolo === 'function' && transport.isLocalSolo();
  const transportPathMode = transport.getP2pPathMode?.() ?? null;
  const sessionRoomCode = transport.getSessionInfo?.().roomCode ?? null;
  const isP2pGuestSession =
    transportPathMode === 'direct' ||
    transportPathMode === 'relay' ||
    (Boolean(sessionRoomCode && isP2pRoomCode(sessionRoomCode)) && isRoomHost === false);
  const effectiveCanLaunchDeck =
    !isLocalSolo && !isP2pGuestSession && (canLaunchDeck ?? isRoomHost ?? canControlPve);

  const sharedProps = {
    localPlayerId,
    isHost: canControlPve,
    canLaunchDeck: effectiveCanLaunchDeck,
    sketchBrawlMatches,
    ...(campaignProgress.partyGold !== undefined
      ? { fallbackPartyGold: campaignProgress.partyGold }
      : {}),
    ...(campaignProgress.heroProgress
      ? { fallbackHeroProgress: campaignProgress.heroProgress }
      : {}),
    ...(campaignProgress.forgedGear ? { fallbackForgedGear: campaignProgress.forgedGear } : {}),
    ...(campaignProgress.talkedNpcIds
      ? { fallbackTalkedNpcIds: campaignProgress.talkedNpcIds }
      : {}),
    ...(campaignProgress.activeTownBuff
      ? { fallbackActiveTownBuff: campaignProgress.activeTownBuff }
      : {}),
    ...(campaignProgress.activeBounties
      ? { fallbackActiveBounties: campaignProgress.activeBounties }
      : {}),
    ...(campaignProgress.completedBountyIds
      ? { fallbackCompletedBountyIds: campaignProgress.completedBountyIds }
      : {}),
    ...(campaignProgress.purchasedCurioIds
      ? { fallbackPurchasedCurioIds: campaignProgress.purchasedCurioIds }
      : {}),
    onTalkNpc: (npcId: AllTownNpcId) => {
      sfx.unlock();
      sfx.play('item_pickup', { vol: 0.55 });
      transport.send({ type: 'TOWN_TALK_NPC', npcId });
    },
    onOrderMeal: (buffId: PveTownBuffId) => {
      sfx.unlock();
      sfx.play('loot_gold_chime', { vol: 0.65 });
      transport.send({ type: 'TOWN_ORDER_MEAL', buffId });
    },
    onAcceptBounty: (bountyId: PveBountyId) => {
      sfx.unlock();
      sfx.play('bargain_seal', { vol: 0.6 });
      transport.send({ type: 'TOWN_ACCEPT_BOUNTY', bountyId });
    },
    onClaimBounty: (bountyId: PveBountyId) => {
      sfx.unlock();
      sfx.play('loot_gold_chime', { vol: 0.7 });
      transport.send({ type: 'TOWN_CLAIM_BOUNTY', bountyId });
    },
    onBuyCurio: (offerId: PveCurioOfferId) => {
      sfx.unlock();
      sfx.play('loot_gold_chime', { vol: 0.65 });
      transport.send({ type: 'TOWN_BUY_CURIO', offerId });
    },
    onLeaveTown: () => {
      sfx.unlock();
      transport.send({ type: 'LEAVE_TOWN' });
    },
    onAllocateStat: (stat: PveStatKey) => {
      sfx.unlock();
      sfx.play('item_pickup', { vol: 0.5 });
      transport.allocateStatPoint(stat);
    },
    onEquipLoadout: (payload: {
      readonly weaponId?: string;
      readonly companionId?: string | null;
    }) => {
      sfx.unlock();
      sfx.play('item_pickup', { vol: 0.5 });
      transport.equipPveLoadout(payload);
    },
    onBuyItem: (itemKind: PveShopItemKind, itemId?: string) => {
      sfx.unlock();
      sfx.play('loot_gold_chime', { vol: 0.65 });
      transport.buyShopItem(itemKind, itemId);
    },
    onEnterPvpMode,
    onOpenDeckReplay: (deckId: string) => {
      if (!effectiveCanLaunchDeck) return;
      onOpenDeckReplay(deckId);
    },
    onOpenCodex,
  };

  if (activePveState?.stageStyle === 'walkable_town') {
    return (
      <WalkableTownHud
        pveState={activePveState}
        localPlayer={localPackedPlayer}
        isLocalSolo={isLocalSolo}
        {...sharedProps}
        onMoveToProp={(targetX, targetZ) => {
          sfx.unlock();
          transport.send({ type: 'TOWN_MOVE_INTENT', targetX, targetZ });
        }}
        onInteractProp={(propId) => {
          sfx.unlock();
          sfx.play('item_pickup', { vol: 0.5 });
          transport.send({ type: 'INTERACT_TOWN_PROP', propId });
        }}
        {...(onOpenMatchMenu ? { onOpenMatchMenu } : {})}
        {...(inputMode ? { inputMode } : {})}
        {...(onWalkableTownDrawerOpenChange
          ? { onDrawerOpenChange: onWalkableTownDrawerOpenChange }
          : {})}
      />
    );
  }

  return (
    <LazyModalErrorBoundary zIndex="modal" resetKey="PVE_TOWN">
      <LazyTownHubOverlay pveState={activePveState} isLocalSolo={isLocalSolo} {...sharedProps} />
    </LazyModalErrorBoundary>
  );
}
