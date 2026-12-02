import { MAIN_CHAPTER_IDS } from '@monkeys-law/shared';
import { useCallback, useState } from 'react';
import type { JSX } from 'react';
import { I18nProvider, useI18n } from '../i18n/index.js';
import { ArenaOverlayModals } from './app/ArenaOverlayModals.js';
import { LazyArenaModalsAndHud, usePreloadArenaHud } from './app/lazyModals.js';
import { useArenaAudioSync } from './app/useArenaAudioSync.js';
import { useArenaCanvasLoop } from './app/useArenaCanvasLoop.js';
import { useArenaDerivedState } from './app/useArenaDerivedState.js';
import { useArenaSessionState } from './app/useArenaSessionState.js';
import { useRoomActions } from './app/useRoomActions.js';
import { useSketchInputBridge } from './app/useSketchInputBridge.js';
import { useSoloPauseSync } from './app/useSoloPauseSync.js';
import { MobileShellOverlays } from './mobile/OrientationGuardOverlay.js';
import { InputModeProvider, useMobileShellEffects } from './mobile/useMobileShellEffects.js';
import { LazyModalErrorBoundary } from './shared/LazyModalErrorBoundary.js';
import { StartScreen } from './StartScreen.js';
import { ArenaTouchOverlayBridge } from './touch/ArenaTouchOverlayBridge.js';
import { TouchControlsSettingsSection } from './touch/TouchControlsSettingsSection.js';

export {
  CAMPAIGN_PROGRESS_STORAGE_KEY,
  loadLocalCampaignProgress,
  mergeAndPersistCampaignProgress,
  mergeCampaignProgress,
  parseCampaignProgressJson,
  saveLocalCampaignProgress,
} from './app/campaignProgressStorage.js';
export type { LocalCampaignProgress } from './app/campaignProgressStorage.js';
export {
  canControlPveIntermission,
  collectDedupedSnapshotVoices,
  resolveAimOriginPlayer,
  shouldBufferRevealCards,
  shouldClearRevealCards,
} from './app/pveSessionHelpers.js';
export type { DedupedVoiceDispatch } from './app/pveSessionHelpers.js';

const TOUCH_SETTINGS_SLOT = <TouchControlsSettingsSection compact />;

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
  const [hostAsSpectator, setHostAsSpectator] = useState(false);
  const d = useArenaDerivedState(s);
  const handleToggleHostAsSpectator = useCallback(() => setHostAsSpectator((prev) => !prev), []);

  usePreloadArenaHud(s.connectionState);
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
    activeChapterBoss: d.activeChapterBoss,
    activeBossKind: d.activeBossKind,
    activePveState: d.activePveState,
  });

  useSoloPauseSync({
    transport: s.transport,
    isLocalSolo: s.isInRoom && s.transport.isLocalSolo(),
    isInRoom: s.isInRoom,
    activePhase: s.activePhase,
    matchMenuOpen: s.matchMenuOpen,
    setMatchMenuOpen: s.setMatchMenuOpen,
    hasOpenOverlayModal: d.hasTopOverlayOpen,
  });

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
    hasBossBar: d.hasBossBar,
    isBeltScrollCombat: d.isBeltScrollCombat,
    modalBlocking: d.modalBlocking || d.isLocalSpectator,
    pauseCanvasRender: d.isStartScreenVisible && startBackdropOpaque,
  });

  useSketchInputBridge(s, d.modalBlocking || d.isLocalSpectator);

  const mobileShell = useMobileShellEffects({
    inputRef: s.inputRef,
    sfx: s.sfx,
    isInRoom: s.isInRoom,
    roomId: s.roomState?.roomId ?? null,
    roomCode: s.roomState?.roomCode ?? null,
    activePhase: s.activePhase,
    connectionState: s.connectionState,
    hardwareTier: s.graphics.detectedHardwareTier,
    activeTier: s.graphics.autoEffectiveTier,
    muted: audio.muted,
    musicMuted: audio.musicMuted,
  });

  const actions = useRoomActions({
    ...s,
    hostAsSpectator,
    locale,
    messages,
    onResetSession: s.resetSession,
    onSyncCameraMode: s.syncCameraMode,
  });

  const { sfx, setCodexOpen, setServerProvidersOpen } = s;
  const handleOpenCodexFromStart = useCallback(() => {
    sfx.unlock();
    setCodexOpen(true);
  }, [sfx, setCodexOpen]);
  const handleOpenServerProviders = useCallback(
    () => setServerProvidersOpen(true),
    [setServerProvidersOpen],
  );

  return (
    <InputModeProvider value={mobileShell.inputMode}>
      <div className="relative h-full w-full overflow-hidden bg-[var(--bg-stage)]">
        <canvas
          ref={s.canvasRef}
          data-game-canvas
          tabIndex={0}
          aria-label={messages.startScreen.playfieldLabel}
          onPointerDownCapture={(event) => event.currentTarget.focus({ preventScroll: true })}
          className="relative z-0 block h-full w-full cursor-crosshair touch-none"
        />

        {d.isStartScreenVisible && (
          <StartScreen
            playerName={s.playerName}
            onChangePlayerName={s.setCustomPlayerName}
            onRandomizePlayerName={actions.handleRandomizePlayerName}
            selectedFighterId={s.selectedFighterId}
            onSelectFighter={actions.handleSelectFighter}
            joinCodeInput={s.joinCodeInput}
            onChangeJoinCode={s.setJoinCodeInput}
            onLaunchArena={actions.handleLaunchArena}
            onLaunchCoopStory={actions.handleLaunchCoopStory}
            onJoinByCode={actions.handleJoinByCode}
            onSpectateByCode={actions.handleSpectateByCode}
            onOpenCodex={handleOpenCodexFromStart}
            connectingAction={s.connectingAction}
            errorBanner={s.errorBanner}
            onDismissError={actions.handleDismissError}
            completedChaptersCount={s.campaignProgress.completedChapters.length}
            totalChaptersCount={MAIN_CHAPTER_IDS.length}
            canOpenServerProviders={d.canOpenServerProviders}
            onOpenServerProviders={handleOpenServerProviders}
            cameraMode={s.cameraMode}
            onCycleCameraMode={actions.handleCycleCameraMode}
            muted={audio.muted}
            musicMuted={audio.musicMuted}
            onToggleMute={audio.handleToggleMute}
            onToggleMusic={audio.handleToggleMusic}
            graphicsSettings={s.graphics.graphicsSettings}
            autoEffectiveTier={s.graphics.autoEffectiveTier}
            detectedHardwareTier={s.graphics.detectedHardwareTier}
            onChangeGraphicsSettings={s.graphics.handleChangeGraphicsSettings}
            onOpaqueBackdropChange={setStartBackdropOpaque}
            playNetworkMode={s.playNetworkMode}
            onChangePlayNetworkMode={s.setPlayNetworkMode}
            hostAsSpectator={hostAsSpectator}
            onToggleHostAsSpectator={handleToggleHostAsSpectator}
            campaignProgress={s.campaignProgress}
            sketchBrawlMatches={s.sketchBrawlMatches}
          />
        )}

        {s.roomState && (
          <LazyModalErrorBoundary
            zIndex="modal"
            resetKey={s.roomState.roomId}
            onClose={actions.handleLeaveRoom}
            blockEscapeWhileLoading
          >
            <LazyArenaModalsAndHud
              transport={s.transport}
              sfx={s.sfx}
              roomState={s.roomState}
              hudSnapshot={s.hudSnapshot}
              activePhase={s.activePhase}
              activePveState={d.activePveState}
              localPlayerId={s.localPlayerId}
              localPackedPlayer={d.localPackedPlayer}
              isHost={s.isHost}
              isLocalSpectator={d.isLocalSpectator}
              canControlPve={d.canControlPve}
              selectedFighterId={s.selectedFighterId}
              campaignProgress={s.campaignProgress}
              sketchBrawlMatches={s.sketchBrawlMatches}
              displayedRevealCards={d.displayedRevealCards}
              evictedRules={s.evictedRules}
              effectiveWishSlots={d.effectiveWishSlots}
              effectiveTimeLeft={d.effectiveTimeLeft}
              toasts={s.toasts}
              connectionState={s.connectionState}
              errorBanner={s.errorBanner}
              muted={audio.muted}
              musicMuted={audio.musicMuted}
              cameraMode={s.cameraMode}
              matchMenuOpen={s.matchMenuOpen}
              hasTopOverlayOpen={d.hasTopOverlayOpen}
              graphicsSettings={s.graphics.graphicsSettings}
              autoEffectiveTier={s.graphics.autoEffectiveTier}
              detectedHardwareTier={s.graphics.detectedHardwareTier}
              canOpenServerProviders={d.canOpenServerProviders}
              onSelectFighter={actions.handleSelectFighter}
              onUpdateConfig={actions.handleUpdateConfig}
              onChangeCameraMode={actions.handleChangeCameraMode}
              onChangeGraphicsSettings={s.graphics.handleChangeGraphicsSettings}
              onToggleMute={audio.handleToggleMute}
              onToggleMusic={audio.handleToggleMusic}
              onDismissError={actions.handleDismissError}
              onLeaveRoom={actions.handleLeaveRoom}
              onSetLobbyDrawerOpen={s.setLobbyDrawerOpen}
              onSetWalkableTownDrawerOpen={s.setWalkableTownDrawerOpen}
              onOpenDeckReplay={s.setPreviewDeckId}
              onSetMatchMenuOpen={s.setMatchMenuOpen}
              onSetByokOpen={s.setByokOpen}
              onSetCodexOpen={s.setCodexOpen}
              onSetServerProvidersOpen={s.setServerProvidersOpen}
              onCardFlipSfx={audio.handleCardFlipSfx}
              onEvictShredSfx={audio.handleEvictShredSfx}
              onPlayStoryNarration={audio.handlePlayStoryNarration}
              onStopStoryNarration={audio.handleStopStoryNarration}
              inputMode={mobileShell.inputMode}
              touchSettingsSlot={TOUCH_SETTINGS_SLOT}
              getDiagnosticsSnapshot={mobileShell.getDiagnosticsSnapshot}
            />
          </LazyModalErrorBoundary>
        )}

        {s.roomState && !d.isLocalSpectator && (
          <ArenaTouchOverlayBridge
            localPlayer={d.localPackedPlayer}
            pveState={d.activePveState}
            activePhase={s.activePhase}
            matchMode={s.roomState.config.matchMode}
            isBeltScroll={d.isBeltScrollCombat}
            modalBlocking={d.modalBlocking || mobileShell.orientationGuardActive}
            lobbyDrawerOpen={s.lobbyDrawerOpen}
            sfx={s.sfx}
          />
        )}

        <ArenaOverlayModals
          onReplaceCampaignProgress={s.replaceCampaignProgress}
          transport={s.transport}
          hasRoom={s.isInRoom}
          llmStatus={s.roomState?.llmStatus}
          activeRelicIds={d.stableActiveRelicIds}
          isHost={s.isHost}
          campaignProgress={s.campaignProgress}
          sketchBrawlMatches={s.sketchBrawlMatches}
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

        <MobileShellOverlays
          isStartScreenVisible={d.isStartScreenVisible}
          isInRoom={s.isInRoom}
          activePhase={s.activePhase}
          shell={mobileShell}
        />
      </div>
    </InputModeProvider>
  );
}
