import {
  AGENT_WAIT_CLIENT_TIMEOUT_MS,
  AgentActRequestSchema,
  AgentActResponseSchema,
  AgentCreateRoomRequestSchema,
  AgentCreateRoomResponseSchema,
  AgentJoinRequestSchema,
  AgentJoinResponseSchema,
  AgentPveActionRequestSchema,
  AgentPveActionResponseSchema,
  AgentStatusResponseSchema,
  AgentWaitRequestSchema,
  AgentWaitResponseSchema,
  AgentWishRequestSchema,
  AgentWishResponseSchema,
  ApiErrorResponseSchema,
  redactSecrets,
  type AgentActRequest,
  type AgentActResponse,
  type AgentCreateRoomRequest,
  type AgentCreateRoomResponse,
  type AgentJoinRequest,
  type AgentJoinResponse,
  type AgentPveActionRequest,
  type AgentPveActionResponse,
  type AgentStatusResponse,
  type AgentWaitRequest,
  type AgentWaitResponse,
  type AgentWishRequest,
  type AgentWishResponse,
} from '@monkeys-law/shared';
import { deriveArenaWsUrl, normalizeArenaServerUrl } from './serverUrl.js';
import { normalizeAndValidateRoomCode } from './sessionStore.js';

export { deriveArenaWsUrl, normalizeArenaServerUrl };

export const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;
export const DEFAULT_WAIT_TIMEOUT_MS = AGENT_WAIT_CLIENT_TIMEOUT_MS;
export const MAX_WAIT_CLIENT_TIMEOUT_MS = AGENT_WAIT_CLIENT_TIMEOUT_MS;

interface SafeParseSchema<T> {
  safeParse(
    input: unknown,
  ): { success: true; data: T } | { success: false; error: { message: string } };
}

export class ArenaHttpError extends Error {
  readonly status: number | undefined;
  readonly code: string | undefined;

  constructor(
    message: string,
    opts?: {
      readonly status?: number;
      readonly code?: string;
      readonly secrets?: readonly string[];
    },
  ) {
    super(redactSecrets(message, opts?.secrets));
    this.name = 'ArenaHttpError';
    this.status = opts?.status;
    this.code = opts?.code;
  }
}

export interface ArenaHttpClientOptions {
  readonly serverUrl: string;
  readonly fetchImpl?: typeof fetch;
  readonly requestTimeoutMs?: number;
  readonly waitTimeoutMs?: number;
}

export interface ArenaHttpClient {
  readonly serverUrl: string;
  createRoom(req?: AgentCreateRoomRequest): Promise<AgentCreateRoomResponse>;
  joinRoom(roomCode: string, req?: AgentJoinRequest): Promise<AgentJoinResponse>;
  waitNextTurn(
    roomCode: string,
    sessionToken: string,
    req?: AgentWaitRequest,
    clientTimeoutMs?: number,
  ): Promise<AgentWaitResponse>;
  submitAction(
    roomCode: string,
    sessionToken: string,
    req: AgentActRequest,
  ): Promise<AgentActResponse>;
  submitWish(
    roomCode: string,
    sessionToken: string,
    req: AgentWishRequest,
  ): Promise<AgentWishResponse>;
  submitPveAction(
    roomCode: string,
    sessionToken: string,
    req: AgentPveActionRequest,
  ): Promise<AgentPveActionResponse>;
  getStatus(roomCode: string, sessionToken: string): Promise<AgentStatusResponse>;
}

interface JsonRequestParams<T> {
  readonly method: 'GET' | 'POST';
  readonly path: string;
  readonly body?: unknown;
  readonly sessionToken?: string;
  readonly timeoutMs: number;
  readonly responseSchema: SafeParseSchema<T>;
}

function clampTimeoutMs(raw: number | undefined, fallback: number, max: number): number {
  if (raw === undefined || !Number.isFinite(raw) || raw <= 0) return fallback;
  return Math.min(Math.max(1, Math.trunc(raw)), max);
}

function parseJsonBody(text: string): unknown {
  if (text.trim().length === 0) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function validateInput<T>(schema: SafeParseSchema<T>, input: unknown, label: string): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new ArenaHttpError(`Invalid ${label}: ${parsed.error.message}`);
  return parsed.data;
}

export function createArenaHttpClient(options: ArenaHttpClientOptions): ArenaHttpClient {
  let serverUrl: string;
  try {
    serverUrl = normalizeArenaServerUrl(options.serverUrl);
  } catch (err: unknown) {
    throw new ArenaHttpError(err instanceof Error ? err.message : String(err));
  }
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const defaultTimeout = clampTimeoutMs(
    options.requestTimeoutMs,
    DEFAULT_REQUEST_TIMEOUT_MS,
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  const defaultWaitTimeout = clampTimeoutMs(
    options.waitTimeoutMs,
    DEFAULT_WAIT_TIMEOUT_MS,
    MAX_WAIT_CLIENT_TIMEOUT_MS,
  );

  async function requestJson<T>(params: JsonRequestParams<T>): Promise<T> {
    const secrets = params.sessionToken ? [params.sessionToken] : undefined;
    const headers: Record<string, string> = { accept: 'application/json' };
    if (params.body !== undefined) headers['content-type'] = 'application/json';
    if (params.sessionToken !== undefined) {
      if (params.sessionToken.length === 0) throw new ArenaHttpError('Missing arena session token');
      headers['authorization'] = `Bearer ${params.sessionToken}`;
    }

    let res: Response;
    try {
      res = await fetchFn(`${serverUrl}${params.path}`, {
        method: params.method,
        headers,
        body: params.body !== undefined ? JSON.stringify(params.body) : undefined,
        signal: AbortSignal.timeout(params.timeoutMs),
      });
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new ArenaHttpError(
        `Arena HTTP request failed (${params.method} ${params.path}): ${detail}`,
        { secrets },
      );
    }

    const rawText = await res.text();
    const parsedJson = parseJsonBody(rawText);

    if (!res.ok) {
      const apiErr = ApiErrorResponseSchema.safeParse(parsedJson);
      if (apiErr.success) {
        throw new ArenaHttpError(
          `Arena API error ${res.status} (${apiErr.data.error.code}): ${apiErr.data.error.message}`,
          { status: res.status, code: apiErr.data.error.code, secrets },
        );
      }
      const snippet = rawText.slice(0, 240).trim();
      throw new ArenaHttpError(
        `Arena API error ${res.status}${snippet.length > 0 ? `: ${snippet}` : ''}`,
        { status: res.status, secrets },
      );
    }

    const validated = params.responseSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new ArenaHttpError(
        `Invalid Arena API response (${params.method} ${params.path}): ${validated.error.message}`,
        { status: res.status, secrets },
      );
    }
    return validated.data;
  }

  return {
    serverUrl,
    createRoom: (req = {}) =>
      requestJson({
        method: 'POST',
        path: '/api/agent/rooms',
        body: validateInput(AgentCreateRoomRequestSchema, req, 'createRoom request'),
        timeoutMs: defaultTimeout,
        responseSchema: AgentCreateRoomResponseSchema,
      }),
    joinRoom: (roomCode, req = {}) =>
      requestJson({
        method: 'POST',
        path: `/api/agent/rooms/${normalizeAndValidateRoomCode(roomCode)}/join`,
        body: validateInput(AgentJoinRequestSchema, req, 'joinRoom request'),
        timeoutMs: defaultTimeout,
        responseSchema: AgentJoinResponseSchema,
      }),
    waitNextTurn: (roomCode, sessionToken, req = {}, clientTimeoutMs) =>
      requestJson({
        method: 'POST',
        path: `/api/agent/rooms/${normalizeAndValidateRoomCode(roomCode)}/wait`,
        body: validateInput(AgentWaitRequestSchema, req, 'waitNextTurn request'),
        sessionToken,
        timeoutMs: clampTimeoutMs(clientTimeoutMs, defaultWaitTimeout, MAX_WAIT_CLIENT_TIMEOUT_MS),
        responseSchema: AgentWaitResponseSchema,
      }),
    submitAction: (roomCode, sessionToken, req) =>
      requestJson({
        method: 'POST',
        path: `/api/agent/rooms/${normalizeAndValidateRoomCode(roomCode)}/act`,
        body: validateInput(AgentActRequestSchema, req, 'submitAction request'),
        sessionToken,
        timeoutMs: defaultTimeout,
        responseSchema: AgentActResponseSchema,
      }),
    submitWish: (roomCode, sessionToken, req) =>
      requestJson({
        method: 'POST',
        path: `/api/agent/rooms/${normalizeAndValidateRoomCode(roomCode)}/wish`,
        body: validateInput(AgentWishRequestSchema, req, 'submitWish request'),
        sessionToken,
        timeoutMs: defaultTimeout,
        responseSchema: AgentWishResponseSchema,
      }),
    submitPveAction: (roomCode, sessionToken, req) =>
      requestJson({
        method: 'POST',
        path: `/api/agent/rooms/${normalizeAndValidateRoomCode(roomCode)}/pve`,
        body: validateInput(AgentPveActionRequestSchema, req, 'submitPveAction request'),
        sessionToken,
        timeoutMs: defaultTimeout,
        responseSchema: AgentPveActionResponseSchema,
      }),
    getStatus: (roomCode, sessionToken) =>
      requestJson({
        method: 'GET',
        path: `/api/agent/rooms/${normalizeAndValidateRoomCode(roomCode)}/status`,
        sessionToken,
        timeoutMs: defaultTimeout,
        responseSchema: AgentStatusResponseSchema,
      }),
  };
}
