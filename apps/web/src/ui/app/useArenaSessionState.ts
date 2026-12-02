import {
  CLIENT_INTERP_DELAY_MS,
  CLIENT_SNAPSHOT_BUFFER_SIZE,
  DEFAULT_FIGHTER_ID,
  isPveMatchMode,
} from '@monkeys-law/shared';
import type {
  ActiveRuleSlot,
  FighterId,
  GamePhase,
  PackedPlayer,
  ProviderAccessResponse,
  RoomStatePayload,
  RuleEvictedMessage,
  ServerSnapshot,
  WishSlotStatus,
} from '@monkeys-law/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SfxEngine } from '../../audio/sfxEngine.js';
import type { Locale, TranslationMessages } from '../../i18n/index.js';
import type { InputController } from '../../input/inputController.js';
import type { ArenaRenderer } from '../../render/arenaRenderer.js';
import { SnapshotInterpolator } from '../../render/interpolator.js';
import { GameTransport } from '../../transport/GameTransport.js';
import type { ConnectionState } from '../../transport/GameTransport.js';
import { fetchProviderAccess } from '../../transport/providerApi.js';
import type { AnnouncementToast } from '../banners/CombatAlertOverlays.js';
import { readStoredCameraModePreference, resolveDefaultCameraMode } from '../cameraMode.js';
import type { CameraMode } from '../cameraMode.js';
import { readStoredPlayNetworkMode, writeStoredPlayNetworkMode } from '../playNetworkMode.js';
import type { PlayNetworkMode } from '../playNetworkMode.js';
import { useTimeoutRegistry } from '../shared/timeoutRegistry.js';
import {
  deriveIsLocalSpectator,
  parseCurrentRoute,
  pickDefaultNicknameIndices,
} from './pveSessionHelpers.js';
import { createTransportCallbacks, resetRoomSessionState } from './transportCallbacks.js';
import type { ArenaSessionRefs, PendingDeckConfig, SensoryFrame } from './transportCallbacks.js';
import { useCampaignProgress } from './useCampaignProgress.js';
import { useGraphicsSettings } from './useGraphicsSettings.js';

export function useArenaSessionState(locale: Locale, messages: TranslationMessages) {
  const localeRef = useRef(locale);
  const messagesRef = useRef(messages);
  const [initialRoute] = useState(() => parseCurrentRoute());

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<ArenaRenderer | null>(null);
  const inputRef = useRef<InputController | null>(null);
  const [interpolator] = useState(
    () =>
      new SnapshotInterpolator(CLIENT_SNAPSHOT_BUFFER_SIZE, CLIENT_INTERP_DELAY_MS, {
        adaptiveDelay: true,
      }),
  );
  const [sfx] = useState(() => {
    const engine = new SfxEngine();
    engine.setLocale(locale);
    return engine;
  });
  const [transport] = useState(() => new GameTransport());

  const localPlayerIdRef = useRef<string | null>(null);
  const latestLocalPlayerRef = useRef<PackedPlayer | null>(null);
  const sampledLocalPlayerRef = useRef<PackedPlayer | null>(null);
  const lastSensoryFrameRef = useRef<SensoryFrame | null>(null);
  const lastCountdownSecRef = useRef<number | null>(null);
  const pendingDeckConfigRef = useRef<PendingDeckConfig | null>(null);
  const lastNarrationKeyRef = useRef<string | null>(null);
  const currentPhaseRef = useRef<GamePhase>('LOBBY_WARMUP');
  const isPveModeRef = useRef(false);

  const [defaultNickIndices, setDefaultNickIndices] = useState(() =>
    pickDefaultNicknameIndices(
      messages.app.nicknameAdjectives.length,
      messages.app.nicknameNouns.length,
    ),
  );
  const [customPlayerName, setCustomPlayerName] = useState<string | null>(null);
  const playerName =
    customPlayerName ??
    `${messages.app.nicknameAdjectives[defaultNickIndices.adjIdx] ?? messages.app.nicknameAdjectives[0] ?? ''}${messages.app.nicknameNouns[defaultNickIndices.nounIdx] ?? messages.app.nicknameNouns[0] ?? ''}`;
  const [selectedFighterId, setSelectedFighterId] = useState<FighterId>(DEFAULT_FIGHTER_ID);
  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialRoute.roomCode ?? '');
  const [previewDeckId, setPreviewDeckId] = useState<string | null>(initialRoute.deckId);

  const [connectionState, setConnectionState] = useState<ConnectionState>('idle');
  const [localPlayerId, setLocalPlayerId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomStatePayload | null>(null);
  const [hudSnapshot, setHudSnapshot] = useState<ServerSnapshot | null>(null);
  const [wishSlotsOverride, setWishSlotsOverride] = useState<WishSlotStatus[] | null>(null);
  const [revealCards, setRevealCards] = useState<ActiveRuleSlot[]>([]);
  const [evictedRules, setEvictedRules] = useState<RuleEvictedMessage[]>([]);
  const [toasts, setToasts] = useState<AnnouncementToast[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [byokOpen, setByokOpen] = useState(false);
  const [codexOpen, setCodexOpen] = useState(false);
  const [serverProvidersOpen, setServerProvidersOpen] = useState(false);
  const [lobbyDrawerOpen, setLobbyDrawerOpen] = useState(false);
  const [walkableTownDrawerOpen, setWalkableTownDrawerOpen] = useState(false);
  const [matchMenuOpen, setMatchMenuOpen] = useState(false);
  const [providerAccess, setProviderAccess] = useState<ProviderAccessResponse | null>(null);
  const [providerAdminToken, setProviderAdminToken] = useState('');
  const [cameraModeOverride, setCameraModeOverride] = useState<CameraMode | null>(() =>
    readStoredCameraModePreference(),
  );
  const isPveRoom =
    Boolean(hudSnapshot?.pveState) ||
    Boolean(roomState && isPveMatchMode(roomState.config.matchMode));
  const cameraMode: CameraMode = cameraModeOverride ?? resolveDefaultCameraMode(isPveRoom);
  const cameraModeRef = useRef<CameraMode>(cameraMode);
  const [playNetworkMode, setPlayNetworkModeState] = useState<PlayNetworkMode>(() =>
    initialRoute.roomCode || initialRoute.deckId ? 'online' : readStoredPlayNetworkMode(),
  );
  const setPlayNetworkMode = useCallback((nextMode: PlayNetworkMode) => {
    setPlayNetworkModeState(nextMode);
    writeStoredPlayNetworkMode(nextMode);
  }, []);
  const graphics = useGraphicsSettings(rendererRef);
  const [connectingAction, setConnectingAction] = useState<boolean>(
    Boolean(initialRoute.roomCode && !initialRoute.deckId),
  );

  const syncCameraMode = useCallback((nextMode: CameraMode) => {
    cameraModeRef.current = nextMode;
    setCameraModeOverride(nextMode);
  }, []);

  useEffect(() => {
    cameraModeRef.current = cameraMode;
    rendererRef.current?.setCameraMode(cameraMode);
  }, [cameraMode]);

  const setPendingDeckConfig = useCallback((cfg: PendingDeckConfig | null) => {
    pendingDeckConfigRef.current = cfg;
  }, []);

  const toastTimers = useTimeoutRegistry();

  const pushToast = useCallback(
    (text: string, tone: AnnouncementToast['tone'], icon?: string, ms = 3200) => {
      const id = Date.now() + Math.random();
      setToasts([{ id, text, tone, ...(icon ? { icon } : {}) }]);
      toastTimers.schedule(
        () => {
          setToasts((prev) => prev.filter((item) => item.id !== id));
        },
        Math.min(6000, Math.max(1500, ms)),
      );
    },
    [toastTimers],
  );

  const activePhase = hudSnapshot?.phase ?? roomState?.phase ?? 'LOBBY_WARMUP';
  const isInRoom = roomState !== null;
  const isHost = Boolean(roomState && localPlayerId && roomState.hostPlayerId === localPlayerId);
  const isLocalSpectator = deriveIsLocalSpectator(
    roomState,
    localPlayerId,
    transport.getParticipantRole?.(),
  );

  const {
    campaignProgress,
    sketchBrawlMatches,
    recordSketchBrawlMatchCompleted,
    replaceCampaignProgress,
    mergeServerPveProgress,
  } = useCampaignProgress(transport, isInRoom, isHost, activePhase, isLocalSpectator);

  const sessionRefs = useMemo<ArenaSessionRefs>(
    () => ({
      localPlayerIdRef,
      latestLocalPlayerRef,
      sampledLocalPlayerRef,
      lastSensoryFrameRef,
      lastCountdownSecRef,
      pendingDeckConfigRef,
      lastNarrationKeyRef,
      currentPhaseRef,
      isPveModeRef,
      rendererRef,
      localeRef,
      messagesRef,
    }),
    [],
  );

  const resetDeps = useMemo(
    () => ({
      refs: sessionRefs,
      sfx,
      interpolator,
      setLocalPlayerId,
      setRoomState,
      setHudSnapshot,
      setWishSlotsOverride,
      setRevealCards,
      setEvictedRules,
      setByokOpen,
      setCodexOpen,
      setLobbyDrawerOpen,
      setMatchMenuOpen,
    }),
    [interpolator, sessionRefs, sfx],
  );

  const resetSession = useCallback(() => {
    resetRoomSessionState(resetDeps);
  }, [resetDeps]);

  useEffect(() => {
    transport.setCallbacks(
      createTransportCallbacks({
        ...resetDeps,
        transport,
        sfx,
        interpolator,
        mergeServerPveProgress,
        recordSketchBrawlMatchCompleted,
        pushToast,
        setConnectionState,
        setConnectingAction,
        setErrorBanner,
        setSelectedFighterId,
      }),
    );
  }, [
    interpolator,
    mergeServerPveProgress,
    pushToast,
    recordSketchBrawlMatchCompleted,
    resetDeps,
    sfx,
    transport,
  ]);

  useEffect(() => {
    return () => {
      transport.disconnect();
    };
  }, [transport]);

  useEffect(() => {
    if (playNetworkMode !== 'online') return;
    let active = true;
    void fetchProviderAccess()
      .then((res) => {
        if (active) {
          setProviderAccess(res);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [playNetworkMode]);

  return {
    initialRoute,
    canvasRef,
    rendererRef,
    inputRef,
    localeRef,
    messagesRef,
    localPlayerIdRef,
    latestLocalPlayerRef,
    sampledLocalPlayerRef,
    lastNarrationKeyRef,
    cameraModeRef,
    interpolator,
    sfx,
    transport,
    playerName,
    selectedFighterId,
    joinCodeInput,
    previewDeckId,
    connectionState,
    localPlayerId,
    roomState,
    hudSnapshot,
    wishSlotsOverride,
    revealCards,
    evictedRules,
    toasts,
    errorBanner,
    byokOpen,
    codexOpen,
    serverProvidersOpen,
    lobbyDrawerOpen,
    walkableTownDrawerOpen,
    matchMenuOpen,
    providerAccess,
    providerAdminToken,
    cameraMode,
    playNetworkMode,
    graphics,
    connectingAction,
    activePhase,
    isInRoom,
    isHost,
    campaignProgress,
    sketchBrawlMatches,
    replaceCampaignProgress,
    setPendingDeckConfig,
    resetSession,
    syncCameraMode,
    setPlayNetworkMode,
    pushToast,
    setDefaultNickIndices,
    setCustomPlayerName,
    setSelectedFighterId,
    setJoinCodeInput,
    setPreviewDeckId,
    setRoomState,
    setErrorBanner,
    setByokOpen,
    setCodexOpen,
    setServerProvidersOpen,
    setLobbyDrawerOpen,
    setWalkableTownDrawerOpen,
    setMatchMenuOpen,
    setProviderAccess,
    setProviderAdminToken,
    setConnectingAction,
  };
}
