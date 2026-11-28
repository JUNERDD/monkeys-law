import { MAIN_CHAPTER_IDS } from '@monkeys-law/shared';
import type { CampaignRelicId, WishSlotStatus } from '@monkeys-law/shared';
import { useCallback, useMemo, useState } from 'react';
import type { JSX } from 'react';
import { I18nProvider, useI18n } from '../i18n/index.js';
import { ArenaOverlayModals } from './app/ArenaOverlayModals.js';
import {
  LazyArenaModalsAndHud,
  detectLiveBossFlags,
  usePreloadArenaHud,
} from './app/lazyModals.js';
import { isMatchActivePhase, isModalBlockingPhase } from './app/phaseFlags.js';
import { canControlPveIntermission } from './app/pveSessionHelpers.js';
import { resolveActivePveState } from './app/roomSnapshotReconciler.js';
import { useArenaAudioSync } from './app/useArenaAudioSync.js';
import { useArenaCanvasLoop } from './app/useArenaCanvasLoop.js';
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

const EMPTY_RELIC_IDS: readonly CampaignRelicId[] = [];
const EMPTY_WISH_SLOTS: readonly WishSlotStatus[] = [];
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

  const canControlPve = canControlPveIntermission(s.roomState, s.localPlayerId);
  const activePveState = useMemo(
    () => resolveActivePveState(s.hudSnapshot, s.roomState),
    [s.hudSnapshot, s.roomState],
  );
  const activeRelicKey = (activePveState?.activeRelicIds ?? EMPTY_RELIC_IDS).join('|');
  const stableActiveRelicIds = useMemo<readonly CampaignRelicId[]>(
    () => (activeRelicKey ? (activeRelicKey.split('|') as CampaignRelicId[]) : EMPTY_RELIC_IDS),
    [activeRelicKey],
  );
  const { hasBossBar, activeChapterBoss } = useMemo(
    () => detectLiveBossFlags(s.hudSnapshot?.players),
    [s.hudSnapshot],
  );
  usePreloadArenaHud();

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

  const hasTopOverlayOpen =
    s.codexOpen || s.byokOpen || s.serverProvidersOpen || s.previewDeckId !== null;
  useSoloPauseSync({
    transport: s.transport,
    isLocalSolo: s.isInRoom && s.transport.isLocalSolo(),
    isInRoom: s.isInRoom,
    activePhase: s.activePhase,
    matchMenuOpen: s.matchMenuOpen,
    setMatchMenuOpen: s.setMatchMenuOpen,
    hasOpenOverlayModal: hasTopOverlayOpen,
  });

  const modalBlocking =
    !s.isInRoom ||
    s.matchMenuOpen ||
    hasTopOverlayOpen ||
    (s.activePhase === 'LOBBY_WARMUP' && s.lobbyDrawerOpen) ||
    isModalBlockingPhase(s.activePhase);
  const isBeltScrollCombat =
    Boolean(activePveState) &&
    (activePveState?.stageStyle === 'belt_scroll' || Boolean(s.hudSnapshot?.arena.beltPlane)) &&
    isMatchActivePhase(s.activePhase);
  const isStartScreenVisible = !s.isInRoom && s.previewDeckId === null;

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
    pauseCanvasRender: isStartScreenVisible && startBackdropOpaque,
  });

  useSketchInputBridge(s, modalBlocking);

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

  const canOpenServerProviders = Boolean(
    s.providerAccess && (s.providerAccess.canManage || s.providerAccess.requiresToken),
  );

  const actions = useRoomActions({
    ...s,
    locale,
    messages,
    onResetSession: s.resetSession,
    onSyncCameraMode: s.syncCameraMode,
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
  const effectiveWishSlots = s.wishSlotsOverride ?? s.roomState?.wishSlots ?? EMPTY_WISH_SLOTS;
  const effectiveTimeLeft = s.hudSnapshot?.phaseTimeLeftSec ?? s.roomState?.phaseTimeLeftSec ?? 0;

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
          className="relative z-0 block h-full w-full cursor-crosshair touch-none"
        />

        {isStartScreenVisible && (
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
            onOpenCodex={handleOpenCodexFromStart}
            connectingAction={s.connectingAction}
            errorBanner={s.errorBanner}
            onDismissError={actions.handleDismissError}
            completedChaptersCount={s.campaignProgress.completedChapters.length}
            totalChaptersCount={MAIN_CHAPTER_IDS.length}
            canOpenServerProviders={canOpenServerProviders}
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
              onDismissError={actions.handleDismissError}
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
              inputMode={mobileShell.inputMode}
              touchSettingsSlot={TOUCH_SETTINGS_SLOT}
              getDiagnosticsSnapshot={mobileShell.getDiagnosticsSnapshot}
            />
          </LazyModalErrorBoundary>
        )}

        {s.roomState && (
          <ArenaTouchOverlayBridge
            localPlayer={localPackedPlayer}
            pveState={activePveState}
            activePhase={s.activePhase}
            matchMode={s.roomState.config.matchMode}
            isBeltScroll={isBeltScrollCombat}
            modalBlocking={modalBlocking || mobileShell.orientationGuardActive}
            lobbyDrawerOpen={s.lobbyDrawerOpen}
            sfx={s.sfx}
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

        <MobileShellOverlays
          isStartScreenVisible={isStartScreenVisible}
          isInRoom={s.isInRoom}
          activePhase={s.activePhase}
          shell={mobileShell}
        />
      </div>
    </InputModeProvider>
  );
}
