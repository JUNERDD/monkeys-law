import { MAIN_CHAPTER_IDS } from '@monkeys-law/shared';
import type { CampaignRelicId, WishSlotStatus } from '@monkeys-law/shared';
import { useCallback, useMemo, useState } from 'react';
import type { JSX } from 'react';
import { I18nProvider, useI18n } from '../i18n/index.js';
import { ArenaModalsAndHud } from './app/ArenaModalsAndHud.js';
import { ArenaOverlayModals } from './app/ArenaOverlayModals.js';
import {
  CAMPAIGN_PROGRESS_STORAGE_KEY,
  loadLocalCampaignProgress,
  mergeAndPersistCampaignProgress,
  mergeCampaignProgress,
  parseCampaignProgressJson,
  saveLocalCampaignProgress,
} from './app/campaignProgressStorage.js';
import type { LocalCampaignProgress } from './app/campaignProgressStorage.js';
import {
  canControlPveIntermission,
  collectDedupedSnapshotVoices,
  resolveAimOriginPlayer,
  shouldBufferRevealCards,
  shouldClearRevealCards,
} from './app/pveSessionHelpers.js';
import type { DedupedVoiceDispatch } from './app/pveSessionHelpers.js';
import { resolveActivePveState } from './app/roomSnapshotReconciler.js';
import { useArenaAudioSync } from './app/useArenaAudioSync.js';
import { useArenaCanvasLoop } from './app/useArenaCanvasLoop.js';
import { useArenaSessionState } from './app/useArenaSessionState.js';
import { useMatchMenuEscape } from './app/useMatchMenuEscape.js';
import { useRoomActions } from './app/useRoomActions.js';
import { getNextCameraMode } from './cameraMode.js';
import { findActiveBoss, hasActiveChapterBoss } from './PhaseBanners.js';
import { StartScreen } from './StartScreen.js';

export {
  CAMPAIGN_PROGRESS_STORAGE_KEY,
  canControlPveIntermission,
  collectDedupedSnapshotVoices,
  loadLocalCampaignProgress,
  mergeAndPersistCampaignProgress,
  mergeCampaignProgress,
  parseCampaignProgressJson,
  resolveAimOriginPlayer,
  saveLocalCampaignProgress,
  shouldBufferRevealCards,
  shouldClearRevealCards,
};
export type { DedupedVoiceDispatch, LocalCampaignProgress };

const EMPTY_RELIC_IDS: readonly CampaignRelicId[] = [];

export function App(): JSX.Element {
  return (
    <I18nProvider>
      <ArenaApp />
    </I18nProvider>
  );
}

function ArenaApp(): JSX.Element {
  const { locale, messages } = useI18n();
  const s = useArenaSessionState(locale, messages);
  const [startBackdropOpaque, setStartBackdropOpaque] = useState(true);

  const canControlPve = canControlPveIntermission(s.roomState, s.localPlayerId);
  const activePveState = useMemo(
    () => resolveActivePveState(s.hudSnapshot, s.roomState),
    [s.hudSnapshot, s.roomState],
  );
  const activeRelicKey = (activePveState?.activeRelicIds ?? EMPTY_RELIC_IDS).join('|');
  const stableActiveRelicIds = useMemo<readonly CampaignRelicId[]>(
    () =>
      activeRelicKey.length === 0
        ? EMPTY_RELIC_IDS
        : (activeRelicKey.split('|') as CampaignRelicId[]),
    [activeRelicKey],
  );
  const activeBoss = useMemo(
    () => (s.hudSnapshot ? findActiveBoss(s.hudSnapshot.players) : null),
    [s.hudSnapshot],
  );
  const hasBossBar = Boolean(activeBoss);
  const activeChapterBoss = useMemo(
    () => (s.hudSnapshot ? hasActiveChapterBoss(s.hudSnapshot.players) : false),
    [s.hudSnapshot],
  );

  const audio = useArenaAudioSync({
    sfx: s.sfx,
    locale,
    messages,
    localeRef: s.localeRef,
    messagesRef: s.messagesRef,
    rendererRef: s.rendererRef,
    lastNarrationKeyRef: s.lastNarrationKeyRef,
    isInRoom: s.isInRoom,
    activePhase: s.activePhase,
    activeChapterBoss,
    activePveState,
  });

  useMatchMenuEscape({
    isInRoom: s.isInRoom,
    activePhase: s.activePhase,
    matchMenuOpen: s.matchMenuOpen,
    setMatchMenuOpen: s.setMatchMenuOpen,
  });

  const modalBlocking =
    !s.isInRoom ||
    s.matchMenuOpen ||
    s.byokOpen ||
    s.codexOpen ||
    s.serverProvidersOpen ||
    s.previewDeckId !== null ||
    (s.activePhase === 'LOBBY_WARMUP' && s.lobbyDrawerOpen) ||
    s.activePhase === 'WISH_PHASE' ||
    s.activePhase === 'COMPILING' ||
    s.activePhase === 'CARD_REVEAL' ||
    s.activePhase === 'MATCH_AWARDS' ||
    s.activePhase === 'WORLD_MAP' ||
    s.activePhase === 'PVE_TOWN' ||
    s.activePhase === 'PVE_CROSSROADS' ||
    s.activePhase === 'STORY_BRIEFING' ||
    s.activePhase === 'CHAPTER_COMPLETE' ||
    s.activePhase === 'CAMPAIGN_VICTORY' ||
    s.activePhase === 'CAMPAIGN_DEFEAT';

  const isMatchActivePhase =
    s.activePhase === 'ROUND_ACTIVE' ||
    s.activePhase === 'ROUND_INTRO' ||
    s.activePhase === 'ROUND_END' ||
    s.activePhase === 'WAVE_CLEAR';
  const isBeltScrollCombat =
    Boolean(activePveState) &&
    (activePveState?.stageStyle === 'belt_scroll' || Boolean(s.hudSnapshot?.arena.beltPlane)) &&
    isMatchActivePhase;

  const isStartScreenVisible = !s.isInRoom && s.previewDeckId === null;
  const pauseCanvasRender = isStartScreenVisible && startBackdropOpaque;

  useArenaCanvasLoop({
    canvasRef: s.canvasRef,
    rendererRef: s.rendererRef,
    inputRef: s.inputRef,
    localeRef: s.localeRef,
    cameraModeRef: s.cameraModeRef,
    graphicsSettingsRef: s.graphics.graphicsSettingsRef,
    resolvedGraphicsProfileRef: s.graphics.resolvedGraphicsProfileRef,
    fpsGovernor: s.graphics.fpsGovernor,
    onAutoTierChanged: s.graphics.handleAutoTierChanged,
    localPlayerIdRef: s.localPlayerIdRef,
    latestLocalPlayerRef: s.latestLocalPlayerRef,
    sampledLocalPlayerRef: s.sampledLocalPlayerRef,
    interpolator: s.interpolator,
    sfx: s.sfx,
    transport: s.transport,
    isInRoom: s.isInRoom,
    activePhase: s.activePhase,
    hasBossBar,
    isBeltScrollCombat,
    modalBlocking,
    pauseCanvasRender,
  });

  const canOpenServerProviders = Boolean(
    s.providerAccess && (s.providerAccess.canManage || s.providerAccess.requiresToken),
  );

  const actions = useRoomActions({
    initialRoute: s.initialRoute,
    locale,
    messages,
    messagesRef: s.messagesRef,
    rendererRef: s.rendererRef,
    playerName: s.playerName,
    selectedFighterId: s.selectedFighterId,
    joinCodeInput: s.joinCodeInput,
    transport: s.transport,
    sfx: s.sfx,
    interpolator: s.interpolator,
    setPendingDeckConfig: s.setPendingDeckConfig,
    onResetSession: s.resetSession,
    onSyncCameraMode: s.syncCameraMode,
    setCustomPlayerName: s.setCustomPlayerName,
    setDefaultNickIndices: s.setDefaultNickIndices,
    setSelectedFighterId: s.setSelectedFighterId,
    setPreviewDeckId: s.setPreviewDeckId,
    setErrorBanner: s.setErrorBanner,
    setConnectingAction: s.setConnectingAction,
    setRoomState: s.setRoomState,
    pushToast: s.pushToast,
  });

  const roomActiveRules = s.roomState?.activeRules;
  const displayedRevealCards = useMemo(
    () => (s.revealCards.length > 0 ? s.revealCards : (roomActiveRules?.slice(-2) ?? [])),
    [s.revealCards, roomActiveRules],
  );
  const localPackedPlayer = useMemo(
    () =>
      s.hudSnapshot && s.localPlayerId
        ? (s.hudSnapshot.players.find((p) => p.id === s.localPlayerId) ?? null)
        : null,
    [s.hudSnapshot, s.localPlayerId],
  );
  const emptyWishSlots = useMemo<readonly WishSlotStatus[]>(() => [], []);
  const effectiveWishSlots = s.wishSlotsOverride ?? s.roomState?.wishSlots ?? emptyWishSlots;
  const effectiveTimeLeft = s.hudSnapshot?.phaseTimeLeftSec ?? s.roomState?.phaseTimeLeftSec ?? 0;

  const { setErrorBanner, sfx, setCodexOpen, setServerProvidersOpen, cameraMode } = s;
  const { handleQuickPlayOrCreate, handleChangeCameraMode } = actions;

  const handleDismissError = useCallback(() => {
    setErrorBanner(null);
  }, [setErrorBanner]);
  const handleLaunchArena = useCallback(() => {
    void handleQuickPlayOrCreate(false);
  }, [handleQuickPlayOrCreate]);
  const handleLaunchCoopStory = useCallback(() => {
    void handleQuickPlayOrCreate(true);
  }, [handleQuickPlayOrCreate]);
  const handleOpenCodexFromStart = useCallback(() => {
    sfx.unlock();
    setCodexOpen(true);
  }, [sfx, setCodexOpen]);
  const handleOpenServerProviders = useCallback(() => {
    setServerProvidersOpen(true);
  }, [setServerProvidersOpen]);
  const handleCycleCameraMode = useCallback(() => {
    handleChangeCameraMode(getNextCameraMode(cameraMode));
  }, [handleChangeCameraMode, cameraMode]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[var(--bg-stage)]">
      <canvas ref={s.canvasRef} className="relative z-0 block h-full w-full cursor-crosshair" />

      {isStartScreenVisible && (
        <StartScreen
          playerName={s.playerName}
          onChangePlayerName={s.setCustomPlayerName}
          onRandomizePlayerName={actions.handleRandomizePlayerName}
          selectedFighterId={s.selectedFighterId}
          onSelectFighter={actions.handleSelectFighter}
          joinCodeInput={s.joinCodeInput}
          onChangeJoinCode={s.setJoinCodeInput}
          onLaunchArena={handleLaunchArena}
          onLaunchCoopStory={handleLaunchCoopStory}
          onJoinByCode={actions.handleJoinByCode}
          onOpenCodex={handleOpenCodexFromStart}
          connectingAction={s.connectingAction}
          errorBanner={s.errorBanner}
          onDismissError={handleDismissError}
          completedChaptersCount={s.campaignProgress.completedChapters.length}
          totalChaptersCount={MAIN_CHAPTER_IDS.length}
          canOpenServerProviders={canOpenServerProviders}
          onOpenServerProviders={handleOpenServerProviders}
          cameraMode={s.cameraMode}
          onCycleCameraMode={handleCycleCameraMode}
          muted={audio.muted}
          musicMuted={audio.musicMuted}
          onToggleMute={audio.handleToggleMute}
          onToggleMusic={audio.handleToggleMusic}
          graphicsSettings={s.graphics.graphicsSettings}
          autoEffectiveTier={s.graphics.autoEffectiveTier}
          detectedHardwareTier={s.graphics.detectedHardwareTier}
          onChangeGraphicsSettings={s.graphics.handleChangeGraphicsSettings}
          onOpaqueBackdropChange={setStartBackdropOpaque}
        />
      )}

      {s.roomState && (
        <ArenaModalsAndHud
          transport={s.transport}
          sfx={s.sfx}
          roomState={s.roomState}
          hudSnapshot={s.hudSnapshot}
          activePhase={s.activePhase}
          activePveState={activePveState}
          localPlayerId={s.localPlayerId}
          localPackedPlayer={localPackedPlayer}
          isHost={s.isHost}
          canControlPve={canControlPve}
          selectedFighterId={s.selectedFighterId}
          campaignProgress={s.campaignProgress}
          displayedRevealCards={displayedRevealCards}
          evictedRules={s.evictedRules}
          effectiveWishSlots={effectiveWishSlots}
          effectiveTimeLeft={effectiveTimeLeft}
          toasts={s.toasts}
          connectionState={s.connectionState}
          errorBanner={s.errorBanner}
          muted={audio.muted}
          musicMuted={audio.musicMuted}
          cameraMode={s.cameraMode}
          matchMenuOpen={s.matchMenuOpen}
          graphicsSettings={s.graphics.graphicsSettings}
          autoEffectiveTier={s.graphics.autoEffectiveTier}
          detectedHardwareTier={s.graphics.detectedHardwareTier}
          canOpenServerProviders={canOpenServerProviders}
          onSelectFighter={actions.handleSelectFighter}
          onUpdateConfig={actions.handleUpdateConfig}
          onChangeCameraMode={actions.handleChangeCameraMode}
          onChangeGraphicsSettings={s.graphics.handleChangeGraphicsSettings}
          onToggleMute={audio.handleToggleMute}
          onToggleMusic={audio.handleToggleMusic}
          onDismissError={handleDismissError}
          onLeaveRoom={actions.handleLeaveRoom}
          onSetLobbyDrawerOpen={s.setLobbyDrawerOpen}
          onSetMatchMenuOpen={s.setMatchMenuOpen}
          onSetByokOpen={s.setByokOpen}
          onSetCodexOpen={s.setCodexOpen}
          onSetServerProvidersOpen={s.setServerProvidersOpen}
          onCardFlipSfx={audio.handleCardFlipSfx}
          onEvictShredSfx={audio.handleEvictShredSfx}
          onPlayStoryNarration={audio.handlePlayStoryNarration}
          onStopStoryNarration={audio.handleStopStoryNarration}
        />
      )}

      <ArenaOverlayModals
        transport={s.transport}
        hasRoom={s.isInRoom}
        llmStatus={s.roomState?.llmStatus}
        activeRelicIds={stableActiveRelicIds}
        isHost={s.isHost}
        campaignProgress={s.campaignProgress}
        byokOpen={s.byokOpen}
        codexOpen={s.codexOpen}
        serverProvidersOpen={s.serverProvidersOpen}
        previewDeckId={s.previewDeckId}
        providerAccess={s.providerAccess}
        providerAdminToken={s.providerAdminToken}
        onSetByokOpen={s.setByokOpen}
        onSetCodexOpen={s.setCodexOpen}
        onSetServerProvidersOpen={s.setServerProvidersOpen}
        onSetProviderAdminToken={s.setProviderAdminToken}
        onSetProviderAccess={s.setProviderAccess}
        onSetPreviewDeckId={s.setPreviewDeckId}
        onByokSubmit={actions.handleByokSubmit}
        onByokRevoke={actions.handleByokRevoke}
        onByokVerify={actions.handleByokVerify}
        onByokRefresh={actions.handleByokRefresh}
        onLaunchDeck={actions.handleLaunchDeck}
      />
    </div>
  );
}
