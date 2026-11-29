import {
  DEFAULT_CAMPAIGN_MISSION_ID,
  PLAYER_NAME_MAX_LEN,
  sanitizeText,
} from '@monkeys-law/shared';
import type {
  FighterId,
  HostByokRefreshRequest,
  HostByokVerifyRequest,
  HostLlmConfigRequest,
  RoomConfigPatch,
  RoomStatePayload,
} from '@monkeys-law/shared';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { Dispatch, FormEvent, MutableRefObject, SetStateAction } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import { localizeServerError } from '../../i18n/index.js';
import type { Locale, TranslationMessages } from '../../i18n/index.js';
import type { ArenaRenderer } from '../../render/arenaRenderer.js';
import type { SnapshotInterpolator } from '../../render/interpolator.js';
import { ApiClientError } from '../../transport/GameTransport.js';
import type { GameTransport } from '../../transport/GameTransport.js';
import type { AnnouncementToast } from '../banners/CombatAlertOverlays.js';
import { getNextCameraMode, writeStoredCameraMode } from '../cameraMode.js';
import type { CameraMode } from '../cameraMode.js';
import { DEFAULT_PLAY_NETWORK_MODE } from '../playNetworkMode.js';
import type { PlayNetworkMode } from '../playNetworkMode.js';
import { pickDefaultNicknameIndices } from './pveSessionHelpers.js';
import type { ParsedRoute } from './pveSessionHelpers.js';
import type { PendingDeckConfig } from './transportCallbacks.js';

export interface UseRoomActionsParams {
  readonly initialRoute: ParsedRoute;
  readonly locale: Locale;
  readonly messages: TranslationMessages;
  readonly messagesRef: MutableRefObject<TranslationMessages>;
  readonly rendererRef: MutableRefObject<ArenaRenderer | null>;
  readonly playerName: string;
  readonly selectedFighterId: FighterId;
  readonly joinCodeInput: string;
  readonly cameraMode?: CameraMode;
  readonly playNetworkMode?: PlayNetworkMode;
  readonly transport: GameTransport;
  readonly sfx: SfxEngine;
  readonly interpolator: SnapshotInterpolator;
  readonly setPendingDeckConfig: (cfg: PendingDeckConfig | null) => void;
  readonly onResetSession: () => void;
  readonly onSyncCameraMode: (mode: CameraMode) => void;
  readonly setCustomPlayerName: Dispatch<SetStateAction<string | null>>;
  readonly setDefaultNickIndices: Dispatch<
    SetStateAction<{ readonly adjIdx: number; readonly nounIdx: number }>
  >;
  readonly setSelectedFighterId: Dispatch<SetStateAction<FighterId>>;
  readonly setPreviewDeckId: Dispatch<SetStateAction<string | null>>;
  readonly setErrorBanner: Dispatch<SetStateAction<string | null>>;
  readonly setConnectingAction: Dispatch<SetStateAction<boolean>>;
  readonly setRoomState: Dispatch<SetStateAction<RoomStatePayload | null>>;
  readonly pushToast: (
    text: string,
    tone: AnnouncementToast['tone'],
    icon?: string,
    ms?: number,
  ) => void;
}

export function useRoomActions(params: UseRoomActionsParams) {
  const { initialRoute, messagesRef, setPendingDeckConfig, transport } = params;

  const autoJoinedRef = useRef(false);
  const manualJoinRef = useRef(false);
  const initialPlayerNameRef = useRef(params.playerName);
  const initialFighterIdRef = useRef(params.selectedFighterId);
  const paramsRef = useRef(params);
  useEffect(() => {
    paramsRef.current = params;
  });

  useEffect(() => {
    if (manualJoinRef.current || autoJoinedRef.current) return;
    if (initialRoute.roomCode && !initialRoute.deckId) {
      autoJoinedRef.current = true;
      setPendingDeckConfig(null);
      const safeName =
        sanitizeText(initialPlayerNameRef.current, PLAYER_NAME_MAX_LEN) ||
        messagesRef.current.app.defaultPlayerName;
      transport.connect({
        playerName: safeName,
        roomCode: initialRoute.roomCode,
        fighterId: initialFighterIdRef.current,
      });
      return () => {
        if (!manualJoinRef.current) autoJoinedRef.current = false;
      };
    }
    return undefined;
  }, [initialRoute.roomCode, initialRoute.deckId, messagesRef, setPendingDeckConfig, transport]);

  const cleanPlayerName = useCallback(() => {
    const p = paramsRef.current;
    return sanitizeText(p.playerName, PLAYER_NAME_MAX_LEN) || p.messages.app.defaultPlayerName;
  }, []);

  const requireHostSession = useCallback(() => {
    const p = paramsRef.current;
    const session = p.transport.getSessionInfo();
    if (!session.roomCode || !session.reconnectToken) {
      throw new Error(p.messages.app.missingHostSession);
    }
    return { roomCode: session.roomCode, reconnectToken: session.reconnectToken };
  }, []);

  const handleQuickPlayOrCreate = useCallback(
    async (launchPveCampaign = false) => {
      const p = paramsRef.current;
      p.sfx.unlock();
      p.sfx.play('ui_confirm');
      manualJoinRef.current = true;
      autoJoinedRef.current = true;
      p.setPendingDeckConfig(null);
      p.setErrorBanner(null);
      p.setConnectingAction(true);
      try {
        const name = cleanPlayerName();
        if ((p.playNetworkMode ?? DEFAULT_PLAY_NETWORK_MODE) === 'local_solo') {
          p.interpolator.reset();
          p.transport.connectLocalSolo({
            playerName: name,
            fighterId: paramsRef.current.selectedFighterId,
            initialConfig: launchPveCampaign
              ? {
                  matchMode: 'pve_campaign',
                  campaignMissionId: DEFAULT_CAMPAIGN_MISSION_ID,
                }
              : {},
          });
          return;
        }
        const created = await p.transport.createRoom(
          launchPveCampaign
            ? {
                playerName: name,
                matchMode: 'pve_campaign',
                campaignMissionId: DEFAULT_CAMPAIGN_MISSION_ID,
              }
            : { playerName: name },
        );
        p.interpolator.reset();
        p.transport.connect({
          playerName: name,
          roomCode: created.roomCode,
          fighterId: paramsRef.current.selectedFighterId,
        });
      } catch (err: unknown) {
        const cur = paramsRef.current;
        const msg =
          err instanceof ApiClientError
            ? localizeServerError(err.code, err.message, cur.locale)
            : err instanceof Error
              ? localizeServerError(undefined, err.message, cur.locale)
              : cur.messages.app.createRoomFailed;
        cur.setErrorBanner(msg);
        cur.setConnectingAction(false);
      }
    },
    [cleanPlayerName],
  );

  const handleJoinByCode = useCallback(
    (ev: FormEvent) => {
      ev.preventDefault();
      const p = paramsRef.current;
      p.sfx.unlock();
      const code = p.joinCodeInput.trim().toUpperCase();
      if (!code) return;
      p.sfx.play('ui_confirm');
      manualJoinRef.current = true;
      autoJoinedRef.current = true;
      p.setPendingDeckConfig(null);
      p.setErrorBanner(null);
      p.setConnectingAction(true);
      p.interpolator.reset();
      p.transport.connect({
        playerName: cleanPlayerName(),
        roomCode: code,
        fighterId: p.selectedFighterId,
      });
    },
    [cleanPlayerName],
  );

  const handleLaunchDeck = useCallback(
    async (deckId: string, pureDeckReplay: boolean, soloMode: boolean) => {
      const p = paramsRef.current;
      p.sfx.unlock();
      p.sfx.play('ui_confirm');
      if (p.transport.isJoined()) {
        p.transport.leaveRoom();
        p.onResetSession();
      }
      manualJoinRef.current = true;
      autoJoinedRef.current = true;
      p.setErrorBanner(null);
      const name = cleanPlayerName();
      const created = await p.transport.createRoom({ deckId, playerName: name });
      p.setPendingDeckConfig({
        pureDeckReplay,
        ...(soloMode ? { autoFillBots: true } : {}),
      });
      p.setPreviewDeckId(null);
      p.interpolator.reset();
      p.transport.connect({
        playerName: name,
        roomCode: created.roomCode,
        deckId,
        fighterId: paramsRef.current.selectedFighterId,
      });
    },
    [cleanPlayerName],
  );

  const handleLeaveRoom = useCallback(() => {
    const p = paramsRef.current;
    p.sfx.play('ui_back');
    p.transport.leaveRoom();
    p.onResetSession();
    if (typeof window !== 'undefined') window.history.replaceState(null, '', '/');
  }, []);
  const handleSelectFighter = useCallback((fighterId: FighterId) => {
    const p = paramsRef.current;
    p.sfx.unlock();
    p.setSelectedFighterId(fighterId);
    if (p.transport.isJoined()) p.transport.selectFighter(fighterId);
    p.sfx.play('ui_select');
  }, []);
  const handleRandomizePlayerName = useCallback(() => {
    const p = paramsRef.current;
    p.sfx.unlock();
    p.setCustomPlayerName(null);
    p.setDefaultNickIndices((prev) => {
      const curMessages = paramsRef.current.messages;
      const adjLen = curMessages.app.nicknameAdjectives.length;
      const nounLen = curMessages.app.nicknameNouns.length;
      for (let attempt = 0; attempt < 6; attempt++) {
        const next = pickDefaultNicknameIndices(adjLen, nounLen);
        if (next.adjIdx !== prev.adjIdx || next.nounIdx !== prev.nounIdx) return next;
      }
      return pickDefaultNicknameIndices(adjLen, nounLen);
    });
    p.sfx.play('ui_select');
  }, []);

  const handleByokSubmit = useCallback(
    async (payload: HostLlmConfigRequest) => {
      const p = paramsRef.current;
      const { roomCode, reconnectToken } = requireHostSession();
      const res = await p.transport.setHostLlmConfig(roomCode, reconnectToken, payload);
      p.setRoomState((prev) => (prev ? { ...prev, llmStatus: res.llmStatus } : prev));
      p.pushToast(paramsRef.current.messages.app.byokActivatedToast, 'hype', undefined, 3200);
    },
    [requireHostSession],
  );

  const handleByokRevoke = useCallback(async () => {
    const p = paramsRef.current;
    const { roomCode, reconnectToken } = requireHostSession();
    const res = await p.transport.deleteHostLlmConfig(roomCode, reconnectToken);
    p.setRoomState((prev) => (prev ? { ...prev, llmStatus: res.llmStatus } : prev));
    p.pushToast(paramsRef.current.messages.app.byokRevokedToast, 'referee', undefined, 3200);
  }, [requireHostSession]);

  const handleByokVerify = useCallback(
    async (payload: HostByokVerifyRequest) => {
      const { roomCode, reconnectToken } = requireHostSession();
      return paramsRef.current.transport.verifyHostLlmConfig(roomCode, reconnectToken, payload);
    },
    [requireHostSession],
  );

  const handleByokRefresh = useCallback(
    async (payload: HostByokRefreshRequest) => {
      const { roomCode, reconnectToken } = requireHostSession();
      return paramsRef.current.transport.refreshHostLlmModels(roomCode, reconnectToken, payload);
    },
    [requireHostSession],
  );

  const handleChangeCameraMode = useCallback((nextMode: CameraMode) => {
    const p = paramsRef.current;
    p.onSyncCameraMode(nextMode);
    writeStoredCameraMode(nextMode);
    p.rendererRef.current?.setCameraMode(nextMode);
    if (nextMode === 'global') p.sfx.clearListenerPosition();
  }, []);

  const handleUpdateConfig = useCallback((patch: RoomConfigPatch) => {
    paramsRef.current.transport.updateRoomConfig(patch);
  }, []);
  const handleDismissError = useCallback(() => paramsRef.current.setErrorBanner(null), []);
  const handleLaunchArena = useCallback(
    () => void handleQuickPlayOrCreate(false),
    [handleQuickPlayOrCreate],
  );
  const handleLaunchCoopStory = useCallback(
    () => void handleQuickPlayOrCreate(true),
    [handleQuickPlayOrCreate],
  );
  const handleCycleCameraMode = useCallback(
    () => handleChangeCameraMode(getNextCameraMode(paramsRef.current.cameraMode ?? 'auto')),
    [handleChangeCameraMode],
  );

  return useMemo(
    () => ({
      handleQuickPlayOrCreate,
      handleJoinByCode,
      handleLaunchDeck,
      handleLeaveRoom,
      handleSelectFighter,
      handleRandomizePlayerName,
      handleByokSubmit,
      handleByokRevoke,
      handleByokVerify,
      handleByokRefresh,
      handleChangeCameraMode,
      handleUpdateConfig,
      handleDismissError,
      handleLaunchArena,
      handleLaunchCoopStory,
      handleCycleCameraMode,
    }),
    [
      handleQuickPlayOrCreate,
      handleJoinByCode,
      handleLaunchDeck,
      handleLeaveRoom,
      handleSelectFighter,
      handleRandomizePlayerName,
      handleByokSubmit,
      handleByokRevoke,
      handleByokVerify,
      handleByokRefresh,
      handleChangeCameraMode,
      handleUpdateConfig,
      handleDismissError,
      handleLaunchArena,
      handleLaunchCoopStory,
      handleCycleCameraMode,
    ],
  );
}
