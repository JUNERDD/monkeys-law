import { DEFAULT_CAMPAIGN_MISSION_ID } from '@monkeys-law/shared';
import type { CreateRoomRequest, FighterId, ProviderAccessResponse } from '@monkeys-law/shared';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Locale, TranslationMessages } from '../../i18n/index.js';
import type { SnapshotInterpolator } from '../../render/interpolator.js';
import type { GameTransport } from '../../transport/GameTransport.js';
import { attachArenaTransportCallbacks } from '../../transport/createArenaTransport.js';
import { fetchProviderAccess } from '../../transport/providerApi.js';
import {
  HostP2pBridgeController,
  getDesktopHostBridge,
  type DesktopHostBridge,
  type HostP2pBridgeOptions,
} from '../../transport/webrtc/index.js';
import { resetP2pUiStatus, setP2pHostStats, setP2pPathMode } from '../lobby/p2pStatusStore.js';
import type { PlayNetworkMode } from '../playNetworkMode.js';
import { localizeP2pHostError, type P2pHostDeckLaunchOptions } from './roomDeckLaunchHelpers.js';
import {
  createTransportCallbacks,
  resetRoomSessionState,
  type PendingDeckConfig,
  type RoomSessionResetDeps,
  type TransportCallbackDeps,
} from './transportCallbacks.js';

export { localizeP2pHostError, type P2pHostDeckLaunchOptions } from './roomDeckLaunchHelpers.js';

export interface P2pTeardownOptions {
  readonly fromTransportDisconnect?: boolean;
  readonly skipBridgeStop?: boolean;
}

export type P2pTeardownHandler = (options?: P2pTeardownOptions) => boolean | void;

export interface UseP2pRoomActionsParams {
  readonly locale: Locale;
  readonly messages: TranslationMessages;
  readonly selectedFighterId: FighterId;
  readonly transport: GameTransport;
  readonly interpolator: SnapshotInterpolator;
  readonly setErrorBanner: Dispatch<SetStateAction<string | null>>;
  readonly setConnectingAction: Dispatch<SetStateAction<boolean>>;
  readonly onResetSession?: () => void;
  readonly setPendingDeckConfig?: (cfg: PendingDeckConfig | null) => void;
  readonly setPreviewDeckId?: Dispatch<SetStateAction<string | null>>;
  readonly onRegisterP2pTeardown?: (fn: P2pTeardownHandler | null) => void;
  readonly getHostBridge?: () => DesktopHostBridge | null;
  readonly createBridgeController?: (
    options: HostP2pBridgeOptions,
  ) => Pick<HostP2pBridgeController, 'start' | 'stop' | 'getStats' | 'onStatsChange'>;
}

interface ActiveP2pHostHandle {
  readonly bridge: DesktopHostBridge;
  readonly controller: Pick<
    HostP2pBridgeController,
    'start' | 'stop' | 'getStats' | 'onStatsChange'
  >;
  readonly unsubscribeStats: () => void;
}

export function useP2pRoomActions(paramsRef: MutableRefObject<UseP2pRoomActionsParams>) {
  const activeHostRef = useRef<ActiveP2pHostHandle | null>(null);
  const launchSeqRef = useRef(0);
  const launchingHostRef = useRef(false);
  const unmountedRef = useRef(false);

  const isHostingP2pRoom = useCallback(() => activeHostRef.current !== null, []);

  const stopP2pHostSession = useCallback((options?: P2pTeardownOptions): boolean => {
    if (options?.fromTransportDisconnect && launchingHostRef.current) {
      return false;
    }
    launchingHostRef.current = false;
    launchSeqRef.current += 1;
    const active = activeHostRef.current;
    activeHostRef.current = null;
    if (!active) {
      setP2pHostStats(null, null);
      return true;
    }
    try {
      active.unsubscribeStats();
    } catch {
      // Ignore cleanup errors.
    }
    try {
      active.controller.stop('host_closed');
    } catch {
      // Ignore cleanup errors.
    }
    setP2pHostStats(null, null);
    if (!options?.skipBridgeStop) {
      void active.bridge.stopHostSession().catch(() => {});
    }
    return true;
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    const register = paramsRef.current.onRegisterP2pTeardown;
    register?.(stopP2pHostSession);
    return () => {
      unmountedRef.current = true;
      register?.(null);
      stopP2pHostSession();
    };
  }, [paramsRef, stopP2pHostSession]);

  const launchP2pHostRoom = useCallback(
    async (
      playerName: string,
      launchPveCampaign: boolean,
      spectateHost: boolean,
      deckOptions?: P2pHostDeckLaunchOptions,
    ): Promise<void> => {
      const prevActiveBridge = activeHostRef.current?.bridge ?? null;
      stopP2pHostSession({ skipBridgeStop: Boolean(deckOptions) });
      const p = paramsRef.current;
      if (p.transport.isJoined()) {
        p.transport.leaveRoom();
        p.onResetSession?.();
        paramsRef.current.setConnectingAction(true);
      }
      const mySeq = launchSeqRef.current;
      const bridge = (p.getHostBridge ?? getDesktopHostBridge)();
      if (!bridge) {
        if (prevActiveBridge) void prevActiveBridge.stopHostSession().catch(() => {});
        p.setErrorBanner(p.messages.p2pHost.hostBridgeUnavailable);
        p.setConnectingAction(false);
        if (deckOptions) p.setPreviewDeckId?.(null);
        return;
      }

      launchingHostRef.current = true;
      if (typeof p.transport.disconnect === 'function') {
        const state = p.transport.getConnectionState?.();
        if (state === 'connecting' || state === 'reconnecting' || state === 'connected') {
          p.transport.disconnect();
          paramsRef.current.setConnectingAction(true);
        }
      }

      const initPayload: CreateRoomRequest = {
        playerName,
        ...(launchPveCampaign
          ? {
              matchMode: 'pve_campaign',
              campaignMissionId: DEFAULT_CAMPAIGN_MISSION_ID,
            }
          : {}),
        ...(deckOptions?.deckId ? { deckId: deckOptions.deckId } : {}),
      };

      let startedBridge = false;
      try {
        const session = await bridge.startHostSession(initPayload);
        startedBridge = true;
        if (unmountedRef.current || launchSeqRef.current !== mySeq) {
          if (!launchingHostRef.current && !activeHostRef.current) {
            void bridge.stopHostSession().catch(() => {});
          }
          return;
        }
        const factory =
          paramsRef.current.createBridgeController ??
          ((opts: HostP2pBridgeOptions) => new HostP2pBridgeController(opts));
        const controller = factory({ bridge, session });
        const unsubscribeStats = controller.onStatsChange((stats) => {
          setP2pHostStats(stats, session.roomCode);
        });
        activeHostRef.current = { bridge, controller, unsubscribeStats };
        setP2pHostStats(controller.getStats(), session.roomCode);
        controller.start();

        launchingHostRef.current = false;
        const cur = paramsRef.current;
        if (deckOptions) {
          cur.setPendingDeckConfig?.(deckOptions.pendingDeckConfig ?? null);
          cur.setPreviewDeckId?.(null);
        }
        cur.interpolator.reset();
        cur.transport.connectHostP2p({
          playerName,
          roomCode: session.roomCode,
          bridge,
          ...(deckOptions?.deckId ? { deckId: deckOptions.deckId } : {}),
          ...(spectateHost
            ? { participantRole: 'spectator' as const }
            : { fighterId: cur.selectedFighterId }),
        });
      } catch (err: unknown) {
        const isCurrentLaunch = launchSeqRef.current === mySeq;
        if (isCurrentLaunch) {
          launchingHostRef.current = false;
        }
        if (isCurrentLaunch && activeHostRef.current) {
          stopP2pHostSession();
        } else if (
          (startedBridge || prevActiveBridge) &&
          !launchingHostRef.current &&
          !activeHostRef.current
        ) {
          void (prevActiveBridge ?? bridge).stopHostSession().catch(() => {});
        }
        if (!unmountedRef.current && isCurrentLaunch) {
          const cur = paramsRef.current;
          cur.setErrorBanner(localizeP2pHostError(err, cur.locale, cur.messages));
          if (deckOptions) cur.setPreviewDeckId?.(null);
          cur.setConnectingAction(false);
        }
      }
    },
    [paramsRef, stopP2pHostSession],
  );

  return useMemo(
    () => ({
      isHostingP2pRoom,
      launchP2pHostRoom,
      stopP2pHostSession,
    }),
    [isHostingP2pRoom, launchP2pHostRoom, stopP2pHostSession],
  );
}

export interface ArenaTransportBindingParams {
  readonly transport: GameTransport;
  readonly resetDeps: RoomSessionResetDeps;
  readonly callbackDeps: Omit<
    TransportCallbackDeps,
    Exclude<keyof RoomSessionResetDeps, 'sfx' | 'interpolator'> | 'transport'
  >;
  readonly playNetworkMode: PlayNetworkMode;
  readonly setProviderAccess: Dispatch<SetStateAction<ProviderAccessResponse | null>>;
}

export function useArenaTransportBinding({
  transport,
  resetDeps,
  callbackDeps,
  playNetworkMode,
  setProviderAccess,
}: ArenaTransportBindingParams) {
  const p2pTeardownRef = useRef<P2pTeardownHandler | null>(null);
  const onRegisterP2pTeardown = useCallback((fn: P2pTeardownHandler | null) => {
    p2pTeardownRef.current = fn;
  }, []);

  const resetSession = useCallback(() => {
    p2pTeardownRef.current?.();
    resetP2pUiStatus();
    resetRoomSessionState(resetDeps);
  }, [resetDeps]);

  const {
    sfx,
    interpolator,
    mergeServerPveProgress,
    recordSketchBrawlMatchCompleted,
    pushToast,
    setConnectionState,
    setConnectingAction,
    setErrorBanner,
    setSelectedFighterId,
  } = callbackDeps;

  useEffect(() => {
    const baseCallbacks = createTransportCallbacks({
      ...resetDeps,
      transport,
      sfx,
      interpolator,
      mergeServerPveProgress,
      ...(recordSketchBrawlMatchCompleted ? { recordSketchBrawlMatchCompleted } : {}),
      pushToast,
      setConnectionState,
      setConnectingAction,
      setErrorBanner,
      setSelectedFighterId,
    });
    attachArenaTransportCallbacks(transport, baseCallbacks, {
      onP2pPathModeChange: setP2pPathMode,
      onSessionDisconnected: () => {
        const toreDown = p2pTeardownRef.current?.({ fromTransportDisconnect: true });
        if (toreDown !== false) {
          resetP2pUiStatus();
        }
      },
    });
  }, [
    interpolator,
    mergeServerPveProgress,
    pushToast,
    recordSketchBrawlMatchCompleted,
    resetDeps,
    setConnectingAction,
    setConnectionState,
    setErrorBanner,
    setSelectedFighterId,
    sfx,
    transport,
  ]);

  useEffect(() => {
    return () => {
      p2pTeardownRef.current?.();
      resetP2pUiStatus();
      transport.disconnect();
    };
  }, [transport]);

  useEffect(() => {
    if (playNetworkMode !== 'online') return;
    let active = true;
    void fetchProviderAccess()
      .then((res) => {
        if (active) setProviderAccess(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [playNetworkMode, setProviderAccess]);

  return { resetSession, onRegisterP2pTeardown };
}
