import { SoloSessionHost } from '@monkeys-law/engine';
import {
  ClientMessageSchema,
  TICK_MS,
  isFastValidClientVisibilityMessage,
  isFastValidInputMessage,
  isPlainRecord,
  type ClientMessage,
  type ServerMessage,
} from '@monkeys-law/shared';
import type { SoloWorkerInitEnvelope } from './workerProtocol.js';

export interface DedicatedWorkerScopeLike {
  onmessage: ((ev: { readonly data: unknown }) => void) | null;
  postMessage(message: unknown): void;
}

function parseInboundClientMessage(raw: unknown): ClientMessage | null {
  let candidate: unknown = raw;
  if (typeof candidate === 'string') {
    try {
      candidate = JSON.parse(candidate);
    } catch {
      return null;
    }
  }
  if (isFastValidInputMessage(candidate) || isFastValidClientVisibilityMessage(candidate)) {
    return candidate;
  }
  const parsed = ClientMessageSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

export function bindSoloWorkerScope(scope: DedicatedWorkerScopeLike): {
  readonly dispose: () => void;
} {
  let host: SoloSessionHost | null = null;
  let configuredTickMs = TICK_MS;

  const createHost = (init?: SoloWorkerInitEnvelope): SoloSessionHost => {
    host?.dispose();
    configuredTickMs =
      init?.tickMs !== undefined && Number.isFinite(init.tickMs) && init.tickMs > 0
        ? init.tickMs
        : TICK_MS;
    const nextHost = new SoloSessionHost({
      ...(init?.roomId !== undefined ? { roomId: init.roomId } : {}),
      ...(init?.roomCode !== undefined ? { roomCode: init.roomCode } : {}),
      ...(init?.matchSeed !== undefined ? { matchSeed: init.matchSeed } : {}),
      ...(init?.initialConfig !== undefined ? { initialConfig: init.initialConfig } : {}),
      onServerMessage: (msg: ServerMessage) => {
        scope.postMessage(msg);
      },
    });
    nextHost.startLoop(configuredTickMs);
    return nextHost;
  };

  scope.onmessage = (ev) => {
    const data = ev.data;
    if (isPlainRecord(data) && data.kind === 'init') {
      host = createHost(data as unknown as SoloWorkerInitEnvelope);
      return;
    }
    if (isPlainRecord(data) && data.kind === 'dispose') {
      host?.dispose();
      host = null;
      return;
    }
    const clientMsg = parseInboundClientMessage(data);
    if (!clientMsg) return;
    if (!host) {
      host = createHost();
    }
    host.handleClientMessage(clientMsg);
    if (clientMsg.type === 'JOIN_ROOM') {
      host.startLoop(configuredTickMs);
    }
  };

  return {
    dispose: () => {
      host?.dispose();
      host = null;
      scope.onmessage = null;
    },
  };
}

if (
  typeof self !== 'undefined' &&
  typeof document === 'undefined' &&
  typeof (self as { postMessage?: unknown }).postMessage === 'function'
) {
  bindSoloWorkerScope(self as unknown as DedicatedWorkerScopeLike);
}
