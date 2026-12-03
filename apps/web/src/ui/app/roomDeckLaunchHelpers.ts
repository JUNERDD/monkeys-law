import { isP2pRoomCode } from '@monkeys-law/shared';
import type { FighterId, RoomStatePayload } from '@monkeys-law/shared';
import type { Dispatch, SetStateAction } from 'react';
import { localizeServerError } from '../../i18n/index.js';
import type { Locale, TranslationMessages } from '../../i18n/index.js';
import type { SnapshotInterpolator } from '../../render/interpolator.js';
import { ApiClientError } from '../../transport/GameTransport.js';
import type { GameTransport, GameTransportP2pPathMode } from '../../transport/GameTransport.js';
import { getDesktopHostBridge, type DesktopHostBridge } from '../../transport/webrtc/index.js';
import { getP2pUiStatusSnapshot } from '../lobby/p2pStatusStore.js';
import { DEFAULT_PLAY_NETWORK_MODE } from '../playNetworkMode.js';
import type { PlayNetworkMode } from '../playNetworkMode.js';
import type { PendingDeckConfig } from './transportCallbacks.js';

export interface P2pHostDeckLaunchOptions {
  readonly deckId?: string;
  readonly pendingDeckConfig?: PendingDeckConfig;
}

const IPC_PREFIX_RE = /^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/;
const CODE_PREFIX_RE = /^([A-Z][A-Z0-9_]{2,39}):\s*(.*)$/;
const BARE_CODE_RE = /^[A-Z][A-Z0-9_]{2,39}$/;

function shouldUseCanonicalP2pErrorCopy(code: string): boolean {
  return (
    code.startsWith('P2P_') ||
    code.startsWith('HOST_') ||
    code === 'FORBIDDEN' ||
    code === 'REQUEST_ABORTED'
  );
}

export function localizeP2pHostError(
  err: unknown,
  locale: Locale,
  messages: TranslationMessages,
): string {
  if (err instanceof ApiClientError) {
    const rawDetail = shouldUseCanonicalP2pErrorCopy(err.code) ? '' : err.message;
    return localizeServerError(err.code, rawDetail, locale);
  }
  if (err instanceof Error) {
    const cleaned = err.message.replace(IPC_PREFIX_RE, '').trim();
    const codeMatch = CODE_PREFIX_RE.exec(cleaned);
    if (codeMatch?.[1]) {
      const code = codeMatch[1];
      const rawDetail = shouldUseCanonicalP2pErrorCopy(code) ? '' : (codeMatch[2] ?? cleaned);
      return localizeServerError(code, rawDetail, locale);
    }
    if (BARE_CODE_RE.test(cleaned)) {
      return localizeServerError(cleaned, '', locale);
    }
    if (cleaned.length > 0) {
      return localizeServerError(undefined, cleaned, locale);
    }
  }
  return messages.p2pHost.hostStartFailed;
}

export function localizeRoomActionError(
  err: unknown,
  locale: Locale,
  fallbackMessage: string,
): string {
  if (err instanceof ApiClientError) {
    return localizeServerError(err.code, err.message, locale);
  }
  if (err instanceof Error) {
    return localizeServerError(undefined, err.message, locale);
  }
  return fallbackMessage;
}

export interface ResolveP2pDeckLaunchParams {
  readonly isHostingP2p: boolean;
  readonly isHost?: boolean | undefined;
  readonly playNetworkMode?: PlayNetworkMode | undefined;
  readonly activeRoomCode?: string | null | undefined;
  readonly transportPathMode?: GameTransportP2pPathMode | undefined;
  readonly getHostBridge?: (() => DesktopHostBridge | null) | undefined;
}

export function shouldRouteDeckLaunchToP2pHost(params: ResolveP2pDeckLaunchParams): boolean {
  const bridge = (params.getHostBridge ?? getDesktopHostBridge)();
  if (!bridge) return false;
  if (params.isHostingP2p) return true;

  const roomCode = params.activeRoomCode?.trim() ?? '';
  if (roomCode.length > 0) {
    if (!isP2pRoomCode(roomCode)) return false;
    if (params.isHost === false) return false;
    const pathMode = params.transportPathMode ?? getP2pUiStatusSnapshot().pathMode;
    return pathMode !== 'direct' && pathMode !== 'relay';
  }

  return (params.playNetworkMode ?? DEFAULT_PLAY_NETWORK_MODE) === 'p2p_host';
}

export interface DeckLaunchExecutionParams {
  readonly locale: Locale;
  readonly messages: TranslationMessages;
  readonly selectedFighterId: FighterId;
  readonly isHost?: boolean | undefined;
  readonly roomState?: RoomStatePayload | null | undefined;
  readonly playNetworkMode?: PlayNetworkMode | undefined;
  readonly transport: GameTransport;
  readonly interpolator: SnapshotInterpolator;
  readonly getHostBridge?: (() => DesktopHostBridge | null) | undefined;
  readonly onResetSession: () => void;
  readonly setPendingDeckConfig: (cfg: PendingDeckConfig | null) => void;
  readonly setPreviewDeckId: Dispatch<SetStateAction<string | null>>;
  readonly setErrorBanner: Dispatch<SetStateAction<string | null>>;
  readonly setConnectingAction: Dispatch<SetStateAction<boolean>>;
}

export interface DeckLaunchExecutionDeps {
  readonly deckId: string;
  readonly pureDeckReplay: boolean;
  readonly soloMode: boolean;
  readonly playerName: string;
  readonly getParams: () => DeckLaunchExecutionParams;
  readonly isHostingP2pRoom: () => boolean;
  readonly launchP2pHostRoom: (
    playerName: string,
    launchPveCampaign: boolean,
    spectateHost: boolean,
    deckOptions?: P2pHostDeckLaunchOptions,
  ) => Promise<void>;
  readonly stopP2pHostSession: () => boolean;
}

export async function executeRoomDeckLaunch(deps: DeckLaunchExecutionDeps): Promise<void> {
  const { deckId, pureDeckReplay, soloMode, playerName, getParams } = deps;
  const p = getParams();
  p.setErrorBanner(null);
  p.setConnectingAction(true);
  const pendingDeckConfig: PendingDeckConfig = {
    pureDeckReplay,
    ...(soloMode ? { autoFillBots: true } : {}),
  };
  const activeRoomCode =
    p.roomState?.roomCode ??
    (p.transport.isJoined() ? (p.transport.getSessionInfo?.().roomCode ?? null) : null);

  if (
    shouldRouteDeckLaunchToP2pHost({
      isHostingP2p: deps.isHostingP2pRoom(),
      isHost: p.isHost,
      playNetworkMode: p.playNetworkMode,
      activeRoomCode,
      transportPathMode: p.transport.getP2pPathMode?.(),
      getHostBridge: p.getHostBridge,
    })
  ) {
    await deps.launchP2pHostRoom(playerName, false, false, { deckId, pendingDeckConfig });
    return;
  }

  try {
    deps.stopP2pHostSession();
    if (p.transport.isJoined()) {
      p.transport.leaveRoom();
      p.onResetSession();
    } else if (typeof p.transport.disconnect === 'function') {
      p.transport.disconnect();
    }
    p.setConnectingAction(true);
    const created = await p.transport.createRoom({ deckId, playerName });
    const cur = getParams();
    cur.setPendingDeckConfig(pendingDeckConfig);
    cur.setPreviewDeckId(null);
    cur.interpolator.reset();
    cur.transport.connect({
      playerName,
      roomCode: created.roomCode,
      deckId,
      fighterId: cur.selectedFighterId,
    });
  } catch (err: unknown) {
    const cur = getParams();
    cur.setErrorBanner(localizeRoomActionError(err, cur.locale, cur.messages.app.createRoomFailed));
    cur.setConnectingAction(false);
    cur.setPreviewDeckId(null);
  }
}
