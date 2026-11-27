import {
  ClientMessageSchema,
  ServerMessageSchema,
  decodeBinaryServerFrame,
  encodeBinaryInput,
  encodeBinaryPing,
  isFastValidInputMessage,
  isFastValidSnapshotMessage,
  isPlainRecord,
} from '@monkeys-law/shared';
import type {
  ClientMessage,
  EasterEggId,
  ForgedPveGear,
  HeroPveProgress,
  MainChapterId,
  PackedPveBountyProgress,
  PveBountyId,
  PveCurioOfferId,
  PveNpcId,
  PveTownBuffId,
  ServerMessage,
  SideQuestId,
  SyncCampaignProgressMessage,
  WelcomeMessage,
  WireEncoding,
} from '@monkeys-law/shared';
import { isSessionReplacedClose, isTerminalCloseCode } from './wsTypes.js';
import type {
  ConnectParams,
  GameTransportCallbacks,
  TerminalDisconnectInfo,
  WebSocketLike,
} from './wsTypes.js';

export { isFastValidInputMessage, isFastValidSnapshotMessage };

export interface SyncCampaignProgressPayload {
  readonly completedChapters: readonly MainChapterId[];
  readonly completedSideQuests: readonly SideQuestId[];
  readonly discoveredSecrets: readonly EasterEggId[];
  readonly schemaVersion?: 1 | 2 | 3;
  readonly partyGold?: number;
  readonly unlockedNodeIds?: readonly string[];
  readonly completedNodeIds?: readonly string[];
  readonly heroProgress?: HeroPveProgress;
  readonly forgedGear?: readonly ForgedPveGear[];
  readonly talkedNpcIds?: readonly PveNpcId[];
  readonly activeTownBuff?: PveTownBuffId;
  readonly activeBounties?: readonly PackedPveBountyProgress[];
  readonly completedBountyIds?: readonly PveBountyId[];
  readonly purchasedCurioIds?: readonly PveCurioOfferId[];
}

export function buildSyncCampaignProgressMessage(
  progress: SyncCampaignProgressPayload,
): SyncCampaignProgressMessage {
  const hasV3 =
    progress.schemaVersion === 3 ||
    progress.talkedNpcIds !== undefined ||
    progress.activeTownBuff !== undefined ||
    progress.activeBounties !== undefined ||
    progress.completedBountyIds !== undefined ||
    progress.purchasedCurioIds !== undefined;
  const hasV2 =
    hasV3 ||
    progress.schemaVersion === 2 ||
    progress.partyGold !== undefined ||
    progress.unlockedNodeIds !== undefined ||
    progress.completedNodeIds !== undefined ||
    progress.heroProgress !== undefined ||
    progress.forgedGear !== undefined;
  return {
    type: 'SYNC_CAMPAIGN_PROGRESS',
    completedChapters: [...progress.completedChapters],
    completedSideQuests: [...progress.completedSideQuests],
    discoveredSecrets: [...progress.discoveredSecrets],
    ...(hasV3 ? { schemaVersion: 3 as const } : hasV2 ? { schemaVersion: 2 as const } : {}),
    ...(progress.partyGold !== undefined ? { partyGold: progress.partyGold } : {}),
    ...(progress.unlockedNodeIds !== undefined
      ? { unlockedNodeIds: [...progress.unlockedNodeIds] }
      : {}),
    ...(progress.completedNodeIds !== undefined
      ? { completedNodeIds: [...progress.completedNodeIds] }
      : {}),
    ...(progress.heroProgress !== undefined ? { heroProgress: progress.heroProgress } : {}),
    ...(progress.forgedGear !== undefined ? { forgedGear: [...progress.forgedGear] } : {}),
    ...(progress.talkedNpcIds !== undefined ? { talkedNpcIds: [...progress.talkedNpcIds] } : {}),
    ...(progress.activeTownBuff !== undefined ? { activeTownBuff: progress.activeTownBuff } : {}),
    ...(progress.activeBounties !== undefined
      ? { activeBounties: progress.activeBounties.map((b) => ({ ...b })) }
      : {}),
    ...(progress.completedBountyIds !== undefined
      ? { completedBountyIds: [...progress.completedBountyIds] }
      : {}),
    ...(progress.purchasedCurioIds !== undefined
      ? { purchasedCurioIds: [...progress.purchasedCurioIds] }
      : {}),
  };
}

export function normalizeConnectParams(
  params: ConnectParams,
  storedTokenLookup: (roomCode: string) => string | null,
): ConnectParams {
  const normalizedCode = params.roomCode?.trim().toUpperCase();
  const resolvedToken =
    params.reconnectToken ??
    (normalizedCode ? (storedTokenLookup(normalizedCode) ?? undefined) : undefined);
  return {
    playerName: params.playerName,
    ...(normalizedCode ? { roomCode: normalizedCode } : {}),
    ...(params.deckId ? { deckId: params.deckId } : {}),
    ...(resolvedToken ? { reconnectToken: resolvedToken } : {}),
    ...(params.fighterId ? { fighterId: params.fighterId } : {}),
  };
}

export function resolveRequestedWireEncoding(
  socket: WebSocketLike,
  preferred?: WireEncoding,
): WireEncoding {
  if (preferred !== undefined) return preferred;
  return socket.binaryType === 'arraybuffer' ? 'bin_v1' : 'json';
}

export function buildJoinRoomMessage(
  params: ConnectParams,
  roomCode: string | null,
  reconnectToken: string | null,
  wireEncoding?: WireEncoding,
): ClientMessage {
  const activeCode = roomCode ?? params.roomCode;
  const activeToken = reconnectToken ?? params.reconnectToken;
  return {
    type: 'JOIN_ROOM',
    playerName: params.playerName,
    ...(activeCode ? { roomCode: activeCode } : {}),
    ...(activeToken ? { reconnectToken: activeToken } : {}),
    ...(!activeCode && params.deckId ? { deckId: params.deckId } : {}),
    ...(params.fighterId ? { fighterId: params.fighterId } : {}),
    ...(wireEncoding === 'bin_v1' ? { wireEncoding: 'bin_v1' as const } : {}),
  };
}

export function serializeClientFrame(
  msg: ClientMessage,
  wireEncoding: WireEncoding,
): string | Uint8Array {
  const validated =
    msg.type === 'INPUT' && isFastValidInputMessage(msg) ? msg : ClientMessageSchema.parse(msg);
  if (wireEncoding === 'bin_v1') {
    if (validated.type === 'INPUT' && validated.seq <= 0xffffffff) {
      return encodeBinaryInput(validated);
    }
    if (validated.type === 'PING') {
      return encodeBinaryPing(validated);
    }
  }
  return JSON.stringify(validated);
}

export function parseServerFrame(
  data: unknown,
  onProtocolError?: GameTransportCallbacks['onProtocolError'],
): ServerMessage | null {
  if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
    const bytes =
      data instanceof ArrayBuffer
        ? new Uint8Array(data)
        : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const decoded = decodeBinaryServerFrame(bytes);
    if (!decoded) {
      onProtocolError?.('Invalid binary server frame', 'PROTOCOL_ERROR');
      return null;
    }
    return decoded;
  }
  if (typeof data !== 'string') {
    onProtocolError?.('Non-text WebSocket frame received', 'PROTOCOL_ERROR');
    return null;
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(data);
  } catch {
    onProtocolError?.('Malformed JSON from server', 'PROTOCOL_ERROR');
    return null;
  }

  if (isPlainRecord(parsedJson) && parsedJson.type === 'SNAPSHOT') {
    if (isFastValidSnapshotMessage(parsedJson)) {
      return parsedJson;
    }
    onProtocolError?.('Invalid ServerMessage schema', 'PROTOCOL_ERROR');
    return null;
  }

  const parsed = ServerMessageSchema.safeParse(parsedJson);
  if (!parsed.success) {
    onProtocolError?.('Invalid ServerMessage schema', 'PROTOCOL_ERROR');
    return null;
  }
  return parsed.data;
}

export function dispatchParsedServerMessage(
  msg: ServerMessage,
  callbacks: GameTransportCallbacks,
  hooks: {
    readonly onWelcomeAccepted: (msg: WelcomeMessage) => void;
    readonly onRoomNotFound: () => void;
  },
): void {
  switch (msg.type) {
    case 'WELCOME':
      hooks.onWelcomeAccepted(msg);
      callbacks.onWelcome?.(msg);
      break;
    case 'ROOM_STATE':
      callbacks.onRoomState?.(msg);
      break;
    case 'SNAPSHOT':
      callbacks.onSnapshot?.(msg);
      break;
    case 'RULE_REVEAL':
      callbacks.onRuleReveal?.(msg);
      break;
    case 'RULE_EVICTED':
      callbacks.onRuleEvicted?.(msg);
      break;
    case 'LLM_STATUS':
      callbacks.onLlmStatus?.(msg);
      break;
    case 'WISH_PROGRESS':
      callbacks.onWishProgress?.(msg);
      break;
    case 'ERROR':
      if (msg.code === 'ROOM_NOT_FOUND') {
        hooks.onRoomNotFound();
      }
      callbacks.onServerError?.(msg);
      break;
    case 'PONG':
      callbacks.onPong?.(msg);
      break;
  }
}

export function buildTerminalDisconnectInfo(
  code?: number,
  reason?: string,
): TerminalDisconnectInfo | null {
  if (!isTerminalCloseCode(code, reason)) {
    return null;
  }
  const replaced = isSessionReplacedClose(code, reason);
  const message = replaced
    ? 'Session replaced by another tab or window.'
    : reason && reason.length > 0
      ? `Disconnected (${reason}).`
      : 'Disconnected from room.';
  return {
    ...(code !== undefined ? { code } : {}),
    ...(reason !== undefined ? { reason } : {}),
    replaced,
    message,
  };
}

export class ReconnectScheduler {
  private readonly nowMs: () => number;
  private readonly reconnectWindowMs: number;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;

  private timer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private startedAtMs: number | null = null;

  constructor(
    nowMs: () => number,
    reconnectWindowMs: number,
    baseBackoffMs: number,
    maxBackoffMs: number,
  ) {
    this.nowMs = nowMs;
    this.reconnectWindowMs = reconnectWindowMs;
    this.baseBackoffMs = baseBackoffMs;
    this.maxBackoffMs = maxBackoffMs;
  }

  reset(): void {
    this.attempt = 0;
    this.startedAtMs = null;
  }

  clear(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  schedule(
    isCancelled: () => boolean,
    onReconnecting: () => void,
    onRetry: () => void,
    onExhausted: () => void,
  ): void {
    const now = this.nowMs();
    if (this.startedAtMs === null) {
      this.startedAtMs = now;
    }
    const elapsed = now - this.startedAtMs;
    if (elapsed >= this.reconnectWindowMs) {
      onExhausted();
      return;
    }
    const delay = Math.min(this.maxBackoffMs, this.baseBackoffMs * Math.pow(2, this.attempt));
    const waitMs = Math.min(delay, this.reconnectWindowMs - elapsed);
    this.attempt += 1;
    onReconnecting();
    this.clear();
    this.timer = setTimeout(() => {
      this.timer = null;
      if (isCancelled()) return;
      if (this.startedAtMs !== null && this.nowMs() - this.startedAtMs >= this.reconnectWindowMs) {
        onExhausted();
        return;
      }
      onRetry();
    }, waitMs);
  }
}
