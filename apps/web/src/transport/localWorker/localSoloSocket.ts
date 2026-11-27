import type { SoloSessionHost } from '@monkeys-law/engine';
import {
  ClientMessageSchema,
  TICK_MS,
  isFastValidClientVisibilityMessage,
  isFastValidInputMessage,
  type ClientMessage,
  type RoomConfigPatch,
  type ServerMessage,
} from '@monkeys-law/shared';
import type { WebSocketCloseEventLike, WebSocketLike } from '../wsTypes.js';
import type { SoloWorkerInitEnvelope } from './workerProtocol.js';

const WS_CONNECTING = 0;
const WS_OPEN = 1;
const WS_CLOSED = 3;

let cachedSoloHostCtor: typeof SoloSessionHost | null = null;

export interface LocalSoloSocketOptions {
  readonly roomId?: string;
  readonly roomCode?: string;
  readonly matchSeed?: number;
  readonly initialConfig?: RoomConfigPatch;
  readonly tickMs?: number;
  readonly nowMs?: () => number;
  readonly forceInThread?: boolean;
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
      const clientMsg = parseOutgoingClientPayload(data);
      if (!clientMsg) return;
      worker.postMessage(clientMsg);
    },
    close(code?: number, reason?: string) {
      if (closed) return;
      closed = true;
      readyState = WS_CLOSED;
      worker.onmessage = null;
      worker.onerror = null;
      try {
        worker.postMessage({ kind: 'dispose' });
      } catch {
        // Ignore teardown postMessage failures
      }
      worker.terminate();
      const closeEv: WebSocketCloseEventLike = {
        code: code ?? 1000,
        reason: reason ?? 'client_close',
      };
      socket.onclose?.(closeEv);
    },
  };

  worker.onmessage = (ev: MessageEvent<unknown>) => {
    if (closed) return;
    socket.onmessage?.({ data: ev.data });
  };
  worker.onerror = (ev: ErrorEvent) => {
    if (closed) return;
    socket.onerror?.(ev);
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

  queueMicrotask(() => {
    if (closed) return;
    readyState = WS_OPEN;
    socket.onopen?.({});
  });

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
        if (clientMsg.type === 'JOIN_ROOM') {
          activeHost.startLoop(tickMs);
        }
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
