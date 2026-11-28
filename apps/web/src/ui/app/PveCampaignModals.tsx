import type {
  GamePhase,
  PackedPveState,
  PveWorldMapNodeId,
  RoomStatePayload,
} from '@monkeys-law/shared';
import { PVE_WORLD_MAP_NODES } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import type { GameTransport } from '../../transport/GameTransport.js';
import { CampaignOutcomeModal } from '../CampaignOutcomeModal.js';
import { RelicDraftModal } from '../RelicDraftModal.js';
import { LazyModalErrorBoundary } from '../shared/LazyModalErrorBoundary.js';
import type { LocalCampaignProgress } from './campaignProgressStorage.js';
import {
  LazyCrossroadsBargainModal,
  LazyStoryBriefingModal,
  LazyTownHubOverlay,
  LazyWorldMapOverlay,
} from './lazyModals.js';

export interface PveCampaignModalsProps {
  readonly transport: GameTransport;
  readonly sfx: SfxEngine;
  readonly roomState: RoomStatePayload;
  readonly activePhase: GamePhase;
  readonly activePveState: PackedPveState | null;
  readonly localPlayerId: string | null;
  readonly isHost: boolean;
  readonly canControlPve: boolean;
  readonly campaignProgress: LocalCampaignProgress;
  readonly effectiveTimeLeft: number;
  readonly onOpenCodex: () => void;
  readonly onLeaveRoom: () => void;
  readonly onPlayStoryNarration: (clipId: string) => void;
  readonly onStopStoryNarration: () => void;
}

const EMPTY_AWARDS: NonNullable<RoomStatePayload['awards']> = [];

function findNextMapNodeId(pveState: PackedPveState): PveWorldMapNodeId {
  if (pveState.nextMissionId) {
    const match = PVE_WORLD_MAP_NODES.find((n) => n.missionId === pveState.nextMissionId);
    if (match) return match.id;
  }
  const unlocked = pveState.unlockedNodeIds ?? [];
  const completed = new Set(pveState.completedNodeIds ?? []);
  const candidate = unlocked.find((id) => !completed.has(id));
  if (candidate && PVE_WORLD_MAP_NODES.some((n) => n.id === candidate)) {
    return candidate as PveWorldMapNodeId;
  }
  return 'node_ch1_keep';
}

function PveCampaignModalsInner({
  transport,
  sfx,
  roomState,
  activePhase,
  activePveState,
  localPlayerId,
  isHost,
  canControlPve,
  campaignProgress,
  effectiveTimeLeft,
  onOpenCodex,
  onLeaveRoom,
  onPlayStoryNarration,
  onStopStoryNarration,
}: PveCampaignModalsProps): JSX.Element {
  return (
    <>
      {activePhase === 'WORLD_MAP' && (
        <LazyModalErrorBoundary zIndex="modal" resetKey={activePhase}>
          <LazyWorldMapOverlay
            pveState={activePveState}
            localPlayerId={localPlayerId}
            isHost={canControlPve}
            variant="fullscreen"
            {...(campaignProgress.unlockedNodeIds
              ? { fallbackUnlockedNodeIds: campaignProgress.unlockedNodeIds }
              : {})}
            {...(campaignProgress.completedNodeIds
              ? { fallbackCompletedNodeIds: campaignProgress.completedNodeIds }
              : {})}
            {...(campaignProgress.partyGold !== undefined
              ? { fallbackPartyGold: campaignProgress.partyGold }
              : {})}
            {...(campaignProgress.heroProgress
              ? { fallbackHeroProgress: campaignProgress.heroProgress }
              : {})}
            {...(campaignProgress.forgedGear
              ? { fallbackForgedGear: campaignProgress.forgedGear }
              : {})}
            onSelectNode={(nodeId) => {
              sfx.unlock();
              transport.selectMapNode(nodeId);
            }}
            onEnterNode={(nodeId) => {
              sfx.unlock();
              transport.enterMapNode(nodeId);
            }}
            onAllocateStat={(stat) => {
              sfx.unlock();
              sfx.play('item_pickup', { vol: 0.5 });
              transport.allocateStatPoint(stat);
            }}
            onEquipLoadout={(payload) => {
              sfx.unlock();
              sfx.play('item_pickup', { vol: 0.5 });
              transport.equipPveLoadout(payload);
            }}
            onBuyItem={(itemKind, itemId) => {
              sfx.unlock();
              sfx.play('loot_gold_chime', { vol: 0.65 });
              transport.buyShopItem(itemKind, itemId);
            }}
            onOpenCodex={onOpenCodex}
          />
        </LazyModalErrorBoundary>
      )}

      {activePhase === 'PVE_TOWN' && (
        <LazyModalErrorBoundary zIndex="modal" resetKey={activePhase}>
          <LazyTownHubOverlay
            pveState={activePveState}
            localPlayerId={localPlayerId}
            isHost={canControlPve}
            {...(campaignProgress.partyGold !== undefined
              ? { fallbackPartyGold: campaignProgress.partyGold }
              : {})}
            {...(campaignProgress.heroProgress
              ? { fallbackHeroProgress: campaignProgress.heroProgress }
              : {})}
            {...(campaignProgress.forgedGear
              ? { fallbackForgedGear: campaignProgress.forgedGear }
              : {})}
            {...(campaignProgress.talkedNpcIds
              ? { fallbackTalkedNpcIds: campaignProgress.talkedNpcIds }
              : {})}
            {...(campaignProgress.activeTownBuff
              ? { fallbackActiveTownBuff: campaignProgress.activeTownBuff }
              : {})}
            {...(campaignProgress.activeBounties
              ? { fallbackActiveBounties: campaignProgress.activeBounties }
              : {})}
            {...(campaignProgress.completedBountyIds
              ? { fallbackCompletedBountyIds: campaignProgress.completedBountyIds }
              : {})}
            {...(campaignProgress.purchasedCurioIds
              ? { fallbackPurchasedCurioIds: campaignProgress.purchasedCurioIds }
              : {})}
            onTalkNpc={(npcId) => {
              sfx.unlock();
              sfx.play('item_pickup', { vol: 0.55 });
              transport.send({ type: 'TOWN_TALK_NPC', npcId });
            }}
            onOrderMeal={(buffId) => {
              sfx.unlock();
              sfx.play('loot_gold_chime', { vol: 0.65 });
              transport.send({ type: 'TOWN_ORDER_MEAL', buffId });
            }}
            onAcceptBounty={(bountyId) => {
              sfx.unlock();
              sfx.play('bargain_seal', { vol: 0.6 });
              transport.send({ type: 'TOWN_ACCEPT_BOUNTY', bountyId });
            }}
            onClaimBounty={(bountyId) => {
              sfx.unlock();
              sfx.play('loot_gold_chime', { vol: 0.7 });
              transport.send({ type: 'TOWN_CLAIM_BOUNTY', bountyId });
            }}
            onBuyCurio={(offerId) => {
              sfx.unlock();
              sfx.play('loot_gold_chime', { vol: 0.65 });
              transport.send({ type: 'TOWN_BUY_CURIO', offerId });
            }}
            onLeaveTown={() => {
              sfx.unlock();
              transport.send({ type: 'LEAVE_TOWN' });
            }}
            onAllocateStat={(stat) => {
              sfx.unlock();
              sfx.play('item_pickup', { vol: 0.5 });
              transport.allocateStatPoint(stat);
            }}
            onEquipLoadout={(payload) => {
              sfx.unlock();
              sfx.play('item_pickup', { vol: 0.5 });
              transport.equipPveLoadout(payload);
            }}
            onBuyItem={(itemKind, itemId) => {
              sfx.unlock();
              sfx.play('loot_gold_chime', { vol: 0.65 });
              transport.buyShopItem(itemKind, itemId);
            }}
            onOpenCodex={onOpenCodex}
          />
        </LazyModalErrorBoundary>
      )}

      {activePhase === 'PVE_CROSSROADS' && activePveState && (
        <LazyModalErrorBoundary zIndex="modal" resetKey={activePhase}>
          <LazyCrossroadsBargainModal
            pveState={activePveState}
            timeLeftSec={effectiveTimeLeft}
            isHost={canControlPve}
            onSubmitBargain={(payload) => {
              sfx.unlock();
              sfx.play('bargain_seal', { vol: 0.7 });
              transport.submitCrossroadsBargain(payload);
            }}
            onContinueFromCrossroads={() => {
              sfx.unlock();
              transport.selectMapNode(findNextMapNodeId(activePveState));
            }}
          />
        </LazyModalErrorBoundary>
      )}

      {activePhase === 'STORY_BRIEFING' && activePveState && (
        <LazyModalErrorBoundary zIndex="modal" resetKey={activePhase}>
          <LazyStoryBriefingModal
            pveState={activePveState}
            timeLeftSec={effectiveTimeLeft}
            isHost={canControlPve}
            onAdvanceStory={() => {
              sfx.unlock();
              transport.advanceStory();
            }}
            onSkipStory={() => {
              sfx.unlock();
              sfx.stopStoryNarration();
              transport.skipStory();
            }}
            onPlayNarration={onPlayStoryNarration}
            onStopNarration={onStopStoryNarration}
          />
        </LazyModalErrorBoundary>
      )}

      {activePhase === 'CHAPTER_COMPLETE' && activePveState && (
        <RelicDraftModal
          pveState={activePveState}
          timeLeftSec={effectiveTimeLeft}
          isHost={canControlPve}
          onPickRelic={(relicId) => {
            if (activePveState.relicPickedId) return;
            sfx.unlock();
            sfx.play('item_pickup', { vol: 0.65 });
            transport.pickRelic(relicId);
          }}
          onNextChapter={(missionId) => {
            sfx.unlock();
            transport.nextChapter(missionId);
          }}
          onExploreWorldMap={() => {
            sfx.unlock();
            transport.selectMapNode(findNextMapNodeId(activePveState));
          }}
        />
      )}

      {(activePhase === 'CAMPAIGN_VICTORY' || activePhase === 'CAMPAIGN_DEFEAT') && (
        <CampaignOutcomeModal
          phase={activePhase}
          timeLeftSec={effectiveTimeLeft}
          players={roomState.players}
          awards={roomState.awards ?? EMPTY_AWARDS}
          pveState={activePveState}
          isHost={isHost}
          canRetryChapter={canControlPve}
          onPlayAgain={(mode) => {
            transport.playAgain(mode);
          }}
          onRetryChapter={() => {
            sfx.unlock();
            transport.retryChapter();
          }}
          onLeaveRoom={onLeaveRoom}
        />
      )}
    </>
  );
}

export const PveCampaignModals = memo(PveCampaignModalsInner);
