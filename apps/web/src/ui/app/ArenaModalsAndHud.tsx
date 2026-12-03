import { isP2pRoomCode, isPveMatchMode, isSketchBrawlMode } from '@monkeys-law/shared';
import type { PackedPlayer, RoomStatePayload, ServerSnapshot } from '@monkeys-law/shared';
import { memo, useCallback, useMemo } from 'react';
import type { JSX } from 'react';
import { CardReveal } from '../CardReveal.js';
import { LobbyOverlay } from '../LobbyOverlay.js';
import { PhaseBanners } from '../PhaseBanners.js';
import { LazyModalErrorBoundary } from '../shared/LazyModalErrorBoundary.js';
import { SpectatorHud } from '../spectator/SpectatorHud.js';
import { TopRuleBar } from '../TopRuleBar.js';
import type { ArenaRoomHudProps } from './arenaRoomHudTypes.js';
import { LazyMatchAwardsModal, LazyWishModal, detectLiveBossFlags } from './lazyModals.js';
import { MatchMenuOverlay } from './MatchMenuOverlay.js';
import { isMatchActivePhase } from './phaseFlags.js';
import { PveCampaignModals } from './PveCampaignModals.js';

export type { ArenaRoomHudProps };

const EMPTY_PACKED_PLAYERS: readonly PackedPlayer[] = [];
const EMPTY_ARENA_EVENTS: NonNullable<ServerSnapshot['arenaEvents']> = [];
const EMPTY_AWARDS: NonNullable<RoomStatePayload['awards']> = [];

export const ArenaModalsAndHud = memo(function ArenaModalsAndHud({
  transport,
  sfx,
  roomState,
  hudSnapshot,
  activePhase,
  activePveState,
  localPlayerId,
  localPackedPlayer,
  isHost,
  isLocalSpectator = false,
  canControlPve,
  selectedFighterId,
  campaignProgress,
  sketchBrawlMatches = 0,
  displayedRevealCards,
  evictedRules,
  effectiveWishSlots,
  effectiveTimeLeft,
  toasts,
  connectionState,
  errorBanner,
  muted,
  musicMuted,
  cameraMode,
  matchMenuOpen,
  hasTopOverlayOpen = false,
  graphicsSettings,
  autoEffectiveTier,
  detectedHardwareTier,
  canOpenServerProviders,
  onSelectFighter,
  onUpdateConfig,
  onChangeCameraMode,
  onChangeGraphicsSettings,
  onToggleMute,
  onToggleMusic,
  onDismissError,
  onLeaveRoom,
  onSetLobbyDrawerOpen,
  onSetWalkableTownDrawerOpen,
  onOpenDeckReplay,
  onSetMatchMenuOpen,
  onSetByokOpen,
  onSetCodexOpen,
  onSetServerProvidersOpen,
  onCardFlipSfx,
  onEvictShredSfx,
  onPlayStoryNarration,
  onStopStoryNarration,
  inputMode,
  touchSettingsSlot,
  getDiagnosticsSnapshot,
}: ArenaRoomHudProps): JSX.Element {
  const handleStartMatch = useCallback(() => {
    sfx.unlock();
    transport.startMatch();
  }, [sfx, transport]);
  const handleOpenByok = useCallback(() => onSetByokOpen(true), [onSetByokOpen]);
  const handleOpenCodex = useCallback(() => onSetCodexOpen(true), [onSetCodexOpen]);
  const handleOpenServerProviders = useCallback(
    () => onSetServerProvidersOpen(true),
    [onSetServerProvidersOpen],
  );
  const handleOpenMatchMenu = useCallback(() => onSetMatchMenuOpen(true), [onSetMatchMenuOpen]);
  const handleCloseMatchMenu = useCallback(() => onSetMatchMenuOpen(false), [onSetMatchMenuOpen]);
  const handleAbortMatch = useCallback(() => {
    transport.abortMatch();
    onSetMatchMenuOpen(false);
  }, [onSetMatchMenuOpen, transport]);

  const { hasBossBar } = useMemo(
    () => detectLiveBossFlags(hudSnapshot?.players),
    [hudSnapshot?.players],
  );
  const isBeltScrollCombat =
    Boolean(activePveState) &&
    (activePveState?.stageStyle === 'belt_scroll' || Boolean(hudSnapshot?.arena.beltPlane)) &&
    isMatchActivePhase(activePhase);
  const isWalkableTown =
    activePhase === 'PVE_TOWN' && activePveState?.stageStyle === 'walkable_town';
  const isPlayableSetpiece =
    (activePhase === 'CHAPTER_COMPLETE' || activePhase === 'CAMPAIGN_VICTORY') &&
    activePveState?.activeCutscene?.mode === 'playable_setpiece';
  const isLocalSolo = typeof transport.isLocalSolo === 'function' && transport.isLocalSolo();

  return (
    <>
      {!isWalkableTown && (
        <TopRuleBar
          activeRules={roomState.activeRules}
          isPve={Boolean(activePveState) || isPveMatchMode(roomState.config.matchMode)}
          isBeltScrollCombat={isBeltScrollCombat}
        />
      )}

      {isLocalSpectator && (
        <SpectatorHud
          roomState={roomState}
          pveState={activePveState}
          isHost={isHost}
          isBeltScrollCombat={isBeltScrollCombat}
          onOpenByok={handleOpenByok}
        />
      )}

      {activePhase === 'LOBBY_WARMUP' && (
        <LobbyOverlay
          isLocalSolo={isLocalSolo}
          roomState={roomState}
          localPlayerId={localPlayerId}
          isHost={isHost}
          isLocalSpectator={isLocalSpectator}
          selectedFighterId={selectedFighterId}
          completedChapters={campaignProgress.completedChapters}
          completedSideQuests={campaignProgress.completedSideQuests}
          discoveredSecrets={campaignProgress.discoveredSecrets}
          campaignProgress={campaignProgress}
          sketchBrawlMatches={sketchBrawlMatches}
          onSelectFighter={onSelectFighter}
          onUpdateConfig={onUpdateConfig}
          onStartMatch={handleStartMatch}
          onOpenByok={handleOpenByok}
          onOpenCodex={handleOpenCodex}
          {...(!isLocalSpectator
            ? {
                onSelectNode: (nodeId) => {
                  sfx.unlock();
                  transport.selectMapNode(nodeId);
                },
                onEnterNode: (nodeId) => {
                  sfx.unlock();
                  transport.enterMapNode(nodeId);
                },
                onAllocateStat: (stat) => transport.allocateStatPoint(stat),
                onEquipLoadout: (payload) => transport.equipPveLoadout(payload),
                onBuyItem: (itemKind, itemId) => transport.buyShopItem(itemKind, itemId),
              }
            : {})}
          canManageServerProviders={canOpenServerProviders}
          onOpenServerProviders={handleOpenServerProviders}
          onDrawerOpenChange={onSetLobbyDrawerOpen}
          cameraMode={cameraMode}
          onChangeCameraMode={onChangeCameraMode}
          graphicsSettings={graphicsSettings}
          autoEffectiveTier={autoEffectiveTier}
          detectedHardwareTier={detectedHardwareTier}
          onChangeGraphicsSettings={onChangeGraphicsSettings}
          muted={muted}
          musicMuted={musicMuted}
          onToggleMute={onToggleMute}
          onToggleMusic={onToggleMusic}
          onLeaveRoom={onLeaveRoom}
        />
      )}

      <PveCampaignModals
        transport={transport}
        sfx={sfx}
        roomState={roomState}
        activePhase={activePhase}
        activePveState={activePveState}
        localPlayerId={localPlayerId}
        localPackedPlayer={localPackedPlayer}
        isHost={isHost}
        canControlPve={canControlPve}
        campaignProgress={campaignProgress}
        sketchBrawlMatches={sketchBrawlMatches}
        effectiveTimeLeft={effectiveTimeLeft}
        hasBossBar={hasBossBar}
        onUpdateConfig={onUpdateConfig}
        {...(onOpenDeckReplay ? { onOpenDeckReplay } : {})}
        {...(onSetWalkableTownDrawerOpen
          ? { onWalkableTownDrawerOpenChange: onSetWalkableTownDrawerOpen }
          : {})}
        onOpenCodex={handleOpenCodex}
        onOpenMatchMenu={handleOpenMatchMenu}
        onLeaveRoom={onLeaveRoom}
        onPlayStoryNarration={onPlayStoryNarration}
        onStopStoryNarration={onStopStoryNarration}
        {...(inputMode ? { inputMode } : {})}
      />

      {activePhase === 'WISH_PHASE' && (
        <LazyModalErrorBoundary zIndex="modal" resetKey={`${roomState.matchId}:${roomState.round}`}>
          <LazyWishModal
            key={`${roomState.matchId}:${roomState.round}`}
            round={roomState.round}
            matchId={roomState.matchId}
            timeLeftSec={effectiveTimeLeft}
            localPlayerId={localPlayerId}
            isLocalSpectator={isLocalSpectator}
            wishSlots={effectiveWishSlots}
            activeRules={roomState.activeRules}
            onSubmitWish={(text, wishEpoch) => transport.submitWish(text, wishEpoch)}
            {...(!isLocalSpectator ? { onVoteEvict: (ruleId) => transport.voteEvict(ruleId) } : {})}
            onVibeReact={(emoji) => transport.sendVibeReact(emoji)}
          />
        </LazyModalErrorBoundary>
      )}

      {activePhase === 'CARD_REVEAL' && (
        <CardReveal
          key={`${roomState.matchId}:${roomState.round}`}
          round={roomState.round}
          cards={displayedRevealCards}
          evictedRules={evictedRules}
          onCardFlipSfx={onCardFlipSfx}
          onEvictShredSfx={onEvictShredSfx}
        />
      )}

      {activePhase === 'MATCH_AWARDS' && (
        <LazyModalErrorBoundary zIndex="modal" resetKey={roomState.matchId}>
          <LazyMatchAwardsModal
            roomId={roomState.roomId}
            matchId={roomState.matchId}
            timeLeftSec={effectiveTimeLeft}
            players={roomState.players}
            awards={roomState.awards ?? EMPTY_AWARDS}
            activeRules={roomState.activeRules}
            isHost={isHost}
            isLocalSolo={isLocalSolo}
            hideDeckShare={isP2pRoomCode(roomState.roomCode)}
            onSaveDeck={(roomId, matchId) => transport.saveDeckSnapshot(roomId, matchId)}
            onPlayAgain={(mode) => {
              transport.playAgain(mode);
            }}
            onLeaveRoom={onLeaveRoom}
          />
        </LazyModalErrorBoundary>
      )}

      <PhaseBanners
        phase={activePhase}
        phaseTimeLeftSec={effectiveTimeLeft}
        round={hudSnapshot?.round ?? roomState.round}
        totalRounds={hudSnapshot?.totalRounds ?? roomState.totalRounds}
        shrinkWarning={hudSnapshot?.arena.shrinkWarning ?? false}
        suddenDeath={hudSnapshot?.arena.suddenDeath ?? false}
        {...(hudSnapshot?.arena.collapseProgress !== undefined
          ? { collapseProgress: hudSnapshot.arena.collapseProgress }
          : {})}
        maxStocks={roomState.config.stocks}
        activeMapId={hudSnapshot?.arena.mapId ?? roomState.config.mapId}
        localPlayer={localPackedPlayer}
        localPlayerId={localPlayerId}
        players={hudSnapshot?.players ?? roomState.players}
        packedPlayers={hudSnapshot?.players ?? EMPTY_PACKED_PLAYERS}
        arenaEvents={hudSnapshot?.arenaEvents ?? EMPTY_ARENA_EVENTS}
        pveState={activePveState}
        hasBeltPlane={Boolean(hudSnapshot?.arena.beltPlane)}
        {...(roomState.lastRoundSummary ? { lastRoundSummary: roomState.lastRoundSummary } : {})}
        wishSlots={effectiveWishSlots}
        toasts={toasts}
        connectionState={connectionState}
        errorBanner={errorBanner}
        muted={muted}
        musicMuted={musicMuted}
        cameraMode={cameraMode}
        onChangeCameraMode={onChangeCameraMode}
        onToggleMute={onToggleMute}
        onToggleMusic={onToggleMusic}
        onDismissError={onDismissError}
        onOpenCodex={handleOpenCodex}
        onOpenMatchMenu={handleOpenMatchMenu}
        activeRules={roomState.activeRules}
        sketchEnabled={isSketchBrawlMode(roomState.config.matchMode)}
        {...(inputMode ? { inputMode } : {})}
      />

      <MatchMenuOverlay
        roomCode={roomState.roomCode}
        activePhase={activePhase}
        isHost={isHost}
        matchMenuOpen={matchMenuOpen}
        isPlayableSetpiece={isPlayableSetpiece}
        suppressFloatingTrigger={hasTopOverlayOpen}
        onOpenMatchMenu={handleOpenMatchMenu}
        onCloseMatchMenu={handleCloseMatchMenu}
        onAbortMatch={handleAbortMatch}
        onLeaveRoom={onLeaveRoom}
        cameraMode={cameraMode}
        onChangeCameraMode={onChangeCameraMode}
        muted={muted}
        musicMuted={musicMuted}
        onToggleMute={onToggleMute}
        onToggleMusic={onToggleMusic}
        graphicsSettings={graphicsSettings}
        autoEffectiveTier={autoEffectiveTier}
        detectedHardwareTier={detectedHardwareTier}
        onChangeGraphicsSettings={onChangeGraphicsSettings}
        {...(inputMode ? { inputMode } : {})}
        {...(touchSettingsSlot !== undefined ? { touchSettingsSlot } : {})}
        {...(getDiagnosticsSnapshot ? { getDiagnosticsSnapshot } : {})}
      />
    </>
  );
});
