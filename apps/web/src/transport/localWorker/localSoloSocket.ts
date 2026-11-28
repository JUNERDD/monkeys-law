import type { SoloSessionHost } from '@monkeys-law/engine';
import {
  ClientMessageSchema,
  TICK_MS,
  isFastValidClientVisibilityMessage,
  isFastValidInputMessage,
  isPlainRecord,
  type ClientMessage,
  type RoomConfigPatch,
  type ServerMessage,
} from '@monkeys-law/shared';
import type { WebSocketCloseEventLike, WebSocketLike } from '../wsTypes.js';
import type { SoloWorkerInitEnvelope } from './workerProtocol.js';

const WS_CONNECTING = 0;
const WS_OPEN = 1;
const WS_CLOSED = 3;

export const WORKER_READY_TIMEOUT_MS = 2_000;

let cachedSoloHostCtor: typeof SoloSessionHost | null = null;

export interface LocalSoloSocketOptions {
  readonly roomId?: string;
  readonly roomCode?: string;
  readonly matchSeed?: number;
  readonly initialConfig?: RoomConfigPatch;
  readonly tickMs?: number;
  readonly nowMs?: () => number;
  readonly forceInThread?: boolean;
  readonly workerReadyTimeoutMs?: number;
}

function isWorkerReadyEnvelope(data: unknown): boolean {
  return isPlainRecord(data) && data.type === 'ready';
}

function parseOutgoingClientPayload(data: string | Uint8Array | ArrayBuffer): ClientMessage | null {
  if (typeof data !== 'string') {
    return null;
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(data);
  } catch {
    return null;
  }
  if (isFastValidInputMessage(parsedJson) || isFastValidClientVisibilityMessage(parsedJson)) {
    return parsedJson;
  }
  const parsed = ClientMessageSchema.safeParse(parsedJson);
  return parsed.success ? parsed.data : null;
}

function deriveSoloSeed(options: LocalSoloSocketOptions): number {
  if (options.matchSeed !== undefined && Number.isFinite(options.matchSeed)) {
    return Math.trunc(options.matchSeed) >>> 0 || 1337;
  }
  const now = options.nowMs ? options.nowMs() : Date.now();
  return (Math.trunc(now) * 2654435761) >>> 0 || 1337;
}

function createWorkerBackedSocket(options: LocalSoloSocketOptions): WebSocketLike | null {
  if (options.forceInThread || typeof Worker !== 'function') {
    return null;
  }
  let worker: Worker;
  try {
    worker = new Worker(new URL('./soloEngine.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }

  let readyState = WS_CONNECTING;
  let closed = false;
  let settled = false;
  let activeMode: 'pending' | 'worker' | 'in_thread' = 'pending';
  let fallbackSocket: WebSocketLike | null = null;
  let readyTimer: ReturnType<typeof setTimeout> | null = null;

  const clearReadyTimer = (): void => {
    if (readyTimer !== null) {
      clearTimeout(readyTimer);
      readyTimer = null;
    }
  };

  const terminateWorkerQuietly = (sendDispose: boolean): void => {
    worker.onmessage = null;
    worker.onerror = null;
    if (sendDispose) {
      try {
        worker.postMessage({ kind: 'dispose' });
      } catch {
        // Ignore teardown postMessage failures
      }
    }
    try {
      worker.terminate();
    } catch {
      // Ignore terminate failures
    }
  };

  const socket: WebSocketLike = {
    get readyState() {
      return readyState;
    },
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
    send(data: string | Uint8Array | ArrayBuffer) {
      if (closed || readyState !== WS_OPEN) return;
      if (activeMode === 'in_thread') {
        fallbackSocket?.send(data);
        return;
      }
      if (activeMode !== 'worker') return;
      const clientMsg = parseOutgoingClientPayload(data);
      if (!clientMsg) return;
      worker.postMessage(clientMsg);
    },
    close(code?: number, reason?: string) {
      if (closed) return;
      closed = true;
      settled = true;
      readyState = WS_CLOSED;
      clearReadyTimer();

      const closeEv: WebSocketCloseEventLike = {
        code: code ?? 1000,
        reason: reason ?? 'client_close',
      };

      if (activeMode === 'in_thread' && fallbackSocket) {
        const delegate = fallbackSocket;
        fallbackSocket = null;
        delegate.onopen = null;
        delegate.onmessage = null;
        delegate.onerror = null;
        delegate.onclose = null;
        delegate.close(closeEv.code, closeEv.reason);
      } else {
        terminateWorkerQuietly(activeMode === 'worker');
      }

      socket.onclose?.(closeEv);
    },
  };

  const fallbackToInThread = (): void => {
    if (settled || closed) return;
    settled = true;
    activeMode = 'in_thread';
    clearReadyTimer();
    // Atomic split-brain guard: terminate the failed/timed-out worker FIRST!
    terminateWorkerQuietly(false);

    const delegate = createInThreadSoloSocket(options);
    fallbackSocket = delegate;
    delegate.onopen = (ev) => {
      if (closed) return;
      readyState = WS_OPEN;
      socket.onopen?.(ev);
    };
    delegate.onmessage = (ev) => {
      if (closed) return;
      socket.onmessage?.(ev);
    };
    delegate.onerror = (ev) => {
      if (closed) return;
      socket.onerror?.(ev);
    };
    delegate.onclose = (ev) => {
      if (closed) return;
      closed = true;
      readyState = WS_CLOSED;
      fallbackSocket = null;
      socket.onclose?.(ev);
    };
  };

  worker.onmessage = (ev: MessageEvent<unknown>) => {
    if (closed) return;
    if (isWorkerReadyEnvelope(ev.data)) {
      if (settled) return;
      settled = true;
      activeMode = 'worker';
      clearReadyTimer();
      readyState = WS_OPEN;
      socket.onopen?.({});
      return;
    }
    if (activeMode !== 'worker') return;
    socket.onmessage?.({ data: ev.data });
  };

  worker.onerror = (ev: ErrorEvent) => {
    if (closed) return;
    if (!settled) {
      fallbackToInThread();
      return;
    }
    if (activeMode !== 'worker') return;
    // Post-ready runtime error: NEVER fall back to a second host; close cleanly with 1011.
    closed = true;
    readyState = WS_CLOSED;
    clearReadyTimer();
    terminateWorkerQuietly(false);
    socket.onerror?.(ev);
    socket.onclose?.({ code: 1011, reason: 'solo_worker_runtime_error' });
  };

  const initEnvelope: SoloWorkerInitEnvelope = {
    kind: 'init',
    ...(options.roomId !== undefined ? { roomId: options.roomId } : {}),
    ...(options.roomCode !== undefined ? { roomCode: options.roomCode } : {}),
    matchSeed: deriveSoloSeed(options),
    ...(options.initialConfig !== undefined ? { initialConfig: options.initialConfig } : {}),
    tickMs: options.tickMs ?? TICK_MS,
  };
  worker.postMessage(initEnvelope);

  const timeoutMs = Math.max(
    1,
    Math.trunc(options.workerReadyTimeoutMs ?? WORKER_READY_TIMEOUT_MS),
  );
  readyTimer = setTimeout(() => {
    readyTimer = null;
    fallbackToInThread();
  }, timeoutMs);

  return socket;
}

function createInThreadSoloSocket(options: LocalSoloSocketOptions): WebSocketLike {
  let readyState = WS_CONNECTING;
  let closed = false;
  let host: SoloSessionHost | null = null;
  const tickMs = options.tickMs ?? TICK_MS;

  const socket: WebSocketLike = {
    get readyState() {
      return readyState;
    },
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
    send(data: string | Uint8Array | ArrayBuffer) {
      if (closed || readyState !== WS_OPEN || !host) return;
      const activeHost = host;
      const clientMsg = parseOutgoingClientPayload(data);
      if (!clientMsg) return;
      queueMicrotask(() => {
        if (closed) return;
        activeHost.handleClientMessage(clientMsg);
      });
    },
    close(code?: number, reason?: string) {
      if (closed) return;
      closed = true;
      readyState = WS_CLOSED;
      host?.dispose();
      host = null;
      const closeEv: WebSocketCloseEventLike = {
        code: code ?? 1000,
        reason: reason ?? 'client_close',
      };
      socket.onclose?.(closeEv);
    },
  };

  const initHost = (HostCtor: typeof SoloSessionHost) => {
    if (closed) return;
    host = new HostCtor({
      ...(options.roomId !== undefined ? { roomId: options.roomId } : {}),
      ...(options.roomCode !== undefined ? { roomCode: options.roomCode } : {}),
      matchSeed: deriveSoloSeed(options),
      ...(options.initialConfig !== undefined ? { initialConfig: options.initialConfig } : {}),
      tickMs,
      ...(options.nowMs !== undefined ? { nowMs: options.nowMs } : {}),
      onServerMessage: (msg: ServerMessage) => {
        queueMicrotask(() => {
          if (closed) return;
          socket.onmessage?.({ data: msg });
        });
      },
    });
    readyState = WS_OPEN;
    socket.onopen?.({});
  };

  if (cachedSoloHostCtor) {
    const ctor = cachedSoloHostCtor;
    queueMicrotask(() => initHost(ctor));
  } else {
    void import('@monkeys-law/engine').then(
      ({ SoloSessionHost: HostCtor }) => {
        cachedSoloHostCtor = HostCtor;
        initHost(HostCtor);
      },
      (err: unknown) => {
        if (closed) return;
        closed = true;
        readyState = WS_CLOSED;
        socket.onerror?.(err);
        socket.onclose?.({ code: 1011, reason: 'solo_host_load_failed' });
      },
    );
  }

  return socket;
}

export function createLocalSoloSocket(options: LocalSoloSocketOptions = {}): WebSocketLike {
  return createWorkerBackedSocket(options) ?? createInThreadSoloSocket(options);
}
