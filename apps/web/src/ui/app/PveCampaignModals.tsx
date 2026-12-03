import {
  getWorldMapNode,
  isP2pRoomCode,
  resolveWorldMapNavigationTarget,
} from '@monkeys-law/shared';
import type {
  GamePhase,
  PackedPlayer,
  PackedPveState,
  RoomConfigPatch,
  RoomStatePayload,
} from '@monkeys-law/shared';
import { memo, useState } from 'react';
import type { JSX } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import type { InputMode } from '../../input/touchCapabilities.js';
import type { GameTransport } from '../../transport/GameTransport.js';
import { CutsceneSkipOverlay } from '../banners/CutsceneSkipOverlay.js';
import { CampaignOutcomeModal } from '../CampaignOutcomeModal.js';
import { RelicDraftModal } from '../RelicDraftModal.js';
import { LazyModalErrorBoundary } from '../shared/LazyModalErrorBoundary.js';
import type { LocalCampaignProgress } from './campaignProgressStorage.js';
import {
  LazyCrossroadsBargainModal,
  LazyStoryBriefingModal,
  LazyWorldMapOverlay,
} from './lazyModals.js';
import { PveTownModalHost } from './PveTownModalHost.js';

export interface PveCampaignModalsProps {
  readonly transport: GameTransport;
  readonly sfx: SfxEngine;
  readonly roomState: RoomStatePayload;
  readonly activePhase: GamePhase;
  readonly activePveState: PackedPveState | null;
  readonly localPlayerId: string | null;
  readonly localPackedPlayer?: PackedPlayer | null;
  readonly isHost: boolean;
  readonly canControlPve: boolean;
  readonly campaignProgress: LocalCampaignProgress;
  readonly sketchBrawlMatches?: number;
  readonly effectiveTimeLeft: number;
  readonly hasBossBar?: boolean;
  readonly onUpdateConfig?: (patch: RoomConfigPatch) => void;
  readonly onOpenDeckReplay?: (deckId: string) => void;
  readonly onWalkableTownDrawerOpenChange?: (open: boolean) => void;
  readonly onOpenCodex: () => void;
  readonly onOpenMatchMenu?: () => void;
  readonly onLeaveRoom: () => void;
  readonly onPlayStoryNarration: (clipId: string) => void;
  readonly onStopStoryNarration: () => void;
  readonly inputMode?: InputMode;
}

const EMPTY_AWARDS: NonNullable<RoomStatePayload['awards']> = [];

function PveCampaignModalsInner({
  transport,
  sfx,
  roomState,
  activePhase,
  activePveState,
  localPlayerId,
  localPackedPlayer = null,
  isHost,
  canControlPve,
  campaignProgress,
  sketchBrawlMatches = 0,
  effectiveTimeLeft,
  hasBossBar = false,
  onUpdateConfig,
  onOpenDeckReplay,
  onWalkableTownDrawerOpenChange,
  onOpenCodex,
  onOpenMatchMenu,
  onLeaveRoom,
  onPlayStoryNarration,
  onStopStoryNarration,
  inputMode,
}: PveCampaignModalsProps): JSX.Element {
  const [archiveOpen, setArchiveOpen] = useState(false);
  const mapTarget =
    activePveState && (activePhase === 'CHAPTER_COMPLETE' || activePhase === 'PVE_CROSSROADS')
      ? resolveWorldMapNavigationTarget(activePveState)
      : null;
  const nextChapterOpensMap = Boolean(
    mapTarget &&
    activePveState?.nextMissionId &&
    getWorldMapNode(mapTarget).missionId !== activePveState.nextMissionId,
  );

  const selectNextMapNode = () => {
    if (!mapTarget) return;
    sfx.unlock();
    transport.selectMapNode(mapTarget);
  };

  const handleEnterPvpMode = (mode: 'standard' | 'sketch_brawl') => {
    sfx.unlock();
    transport.abortMatch();
    onUpdateConfig?.({ matchMode: mode });
  };
  const canLaunchTownDeck =
    Boolean(onOpenDeckReplay) && (isP2pRoomCode(roomState.roomCode) ? isHost : canControlPve);

  return (
    <>
      {activePveState?.activeCutscene && activePhase !== 'STORY_BRIEFING' && (
        <CutsceneSkipOverlay
          cutscene={activePveState.activeCutscene}
          hasTranscript={Boolean(activePveState.dialogueLines?.length)}
          archiveOpen={archiveOpen}
          hasBossBar={hasBossBar}
          {...(inputMode ? { inputMode } : {})}
          onSkipCutscene={(scriptId) => {
            sfx.unlock();
            transport.send({ type: 'SKIP_STAGE_CUTSCENE', scriptId });
          }}
          onToggleArchive={() => setArchiveOpen((open) => !open)}
        />
      )}

      {archiveOpen && activePveState && activePhase !== 'STORY_BRIEFING' && (
        <LazyModalErrorBoundary zIndex="modal" resetKey={`archive:${activePveState.missionId}`}>
          <LazyStoryBriefingModal
            pveState={activePveState}
            timeLeftSec={effectiveTimeLeft}
            isHost={canControlPve}
            mode="archive"
            onAdvanceStory={() => {}}
            onSkipStory={() => setArchiveOpen(false)}
            onCloseArchive={() => setArchiveOpen(false)}
            onPlayNarration={onPlayStoryNarration}
            onStopNarration={onStopStoryNarration}
          />
        </LazyModalErrorBoundary>
      )}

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
        <PveTownModalHost
          transport={transport}
          sfx={sfx}
          activePveState={activePveState}
          localPlayerId={localPlayerId}
          localPackedPlayer={localPackedPlayer}
          canControlPve={canControlPve}
          canLaunchDeck={canLaunchTownDeck}
          campaignProgress={campaignProgress}
          sketchBrawlMatches={sketchBrawlMatches}
          onEnterPvpMode={handleEnterPvpMode}
          onOpenDeckReplay={(deckId) => onOpenDeckReplay?.(deckId)}
          onOpenCodex={onOpenCodex}
          {...(onOpenMatchMenu ? { onOpenMatchMenu } : {})}
          {...(inputMode ? { inputMode } : {})}
          {...(onWalkableTownDrawerOpenChange ? { onWalkableTownDrawerOpenChange } : {})}
        />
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
            onContinueFromCrossroads={selectNextMapNode}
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

      {activePhase === 'CHAPTER_COMPLETE' && activePveState && !activePveState.activeCutscene && (
        <RelicDraftModal
          pveState={activePveState}
          timeLeftSec={effectiveTimeLeft}
          isHost={canControlPve}
          nextChapterOpensMap={nextChapterOpensMap}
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
          onExploreWorldMap={selectNextMapNode}
        />
      )}

      {(activePhase === 'CAMPAIGN_VICTORY' || activePhase === 'CAMPAIGN_DEFEAT') &&
        !activePveState?.activeCutscene && (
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
