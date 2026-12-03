import {
  CreateDeckRequestSchema,
  CreateDeckResponseSchema,
  CreateRoomRequestSchema,
  CreateRoomResponseSchema,
  GetDeckResponseSchema,
  HostByokRefreshRequestSchema,
  HostByokVerifyRequestSchema,
  HostLlmConfigRequestSchema,
  HostLlmConfigResponseSchema,
  ProviderRefreshResponseSchema,
  ProviderVerifyResponseSchema,
} from '@monkeys-law/shared';
import type {
  CreateDeckResponse,
  CreateRoomRequest,
  CreateRoomResponse,
  DeckPreview,
  HostByokRefreshRequest,
  HostByokVerifyRequest,
  HostLlmConfigRequest,
  HostLlmConfigResponse,
  ProviderRefreshResponse,
  ProviderVerifyResponse,
} from '@monkeys-law/shared';
import { parseApiPayload, requestJson } from './httpJson.js';
import type { FetchLike } from './httpJson.js';

export interface RestRequestOptions {
  apiBaseUrl?: string;
  fetchImpl?: FetchLike;
}

export async function createRoom(
  req: CreateRoomRequest = {},
  options?: RestRequestOptions,
): Promise<CreateRoomResponse> {
  const body = CreateRoomRequestSchema.parse(req);
  const base = options?.apiBaseUrl ?? '';
  const res = await requestJson(
    `${base}/api/rooms`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    options?.fetchImpl,
  );
  return parseApiPayload(res, CreateRoomResponseSchema, 'Invalid create room response.');
}

export async function fetchDeckPreview(
  deckId: string,
  options?: RestRequestOptions,
): Promise<DeckPreview> {
  const base = options?.apiBaseUrl ?? '';
  const res = await requestJson(
    `${base}/api/decks/${encodeURIComponent(deckId)}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
    options?.fetchImpl,
  );
  const data = await parseApiPayload(res, GetDeckResponseSchema, 'Invalid deck preview response.');
  return data.preview;
}

export async function saveDeckSnapshot(
  roomId: string,
  matchId: string,
  options?: RestRequestOptions,
): Promise<CreateDeckResponse> {
  const body = CreateDeckRequestSchema.parse({ roomId, matchId });
  const base = options?.apiBaseUrl ?? '';
  const res = await requestJson(
    `${base}/api/decks`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    options?.fetchImpl,
  );
  return parseApiPayload(res, CreateDeckResponseSchema, 'Invalid save deck response.');
}

/**
 * Injects a RAM-only host BYOK LLM config for the room.
 * Authenticates via `Authorization: Bearer <reconnectToken>`.
 * NEVER persists `payload.apiKey` to browser storage or logs.
 */
export async function setHostLlmConfig(
  roomCode: string,
  reconnectToken: string,
  payload: HostLlmConfigRequest,
  options?: RestRequestOptions,
): Promise<HostLlmConfigResponse> {
  const validated = HostLlmConfigRequestSchema.parse(payload);
  const base = options?.apiBaseUrl ?? '';
  const res = await requestJson(
    `${base}/api/rooms/${encodeURIComponent(roomCode)}/llm-config`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${reconnectToken}`,
      },
      body: JSON.stringify(validated),
    },
    options?.fetchImpl,
  );
  return parseApiPayload(res, HostLlmConfigResponseSchema, 'Invalid host LLM config response.');
}

/**
 * Revokes the room's RAM-only host BYOK LLM key immediately.
 * Authenticates via `Authorization: Bearer <reconnectToken>`.
 */
export async function deleteHostLlmConfig(
  roomCode: string,
  reconnectToken: string,
  options?: RestRequestOptions,
): Promise<HostLlmConfigResponse> {
  const base = options?.apiBaseUrl ?? '';
  const res = await requestJson(
    `${base}/api/rooms/${encodeURIComponent(roomCode)}/llm-config`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${reconnectToken}` },
    },
    options?.fetchImpl,
  );
  return parseApiPayload(res, HostLlmConfigResponseSchema, 'Invalid host LLM config response.');
}

/**
 * Verifies a RAM-only host BYOK configuration (or the room's active RAM key) via a live test call.
 * Authenticates via `Authorization: Bearer <reconnectToken>`.
 * NEVER persists `payload.apiKey` to browser storage.
 */
export async function verifyHostLlmConfig(
  roomCode: string,
  reconnectToken: string,
  payload: HostByokVerifyRequest,
  options?: RestRequestOptions,
): Promise<ProviderVerifyResponse> {
  const validated = HostByokVerifyRequestSchema.parse(payload);
  const base = options?.apiBaseUrl ?? '';
  const res = await requestJson(
    `${base}/api/rooms/${encodeURIComponent(roomCode)}/llm-config/verify`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${reconnectToken}`,
      },
      body: JSON.stringify(validated),
    },
    options?.fetchImpl,
  );
  return parseApiPayload(res, ProviderVerifyResponseSchema, 'Invalid host LLM verify response.');
}

/**
 * Discovers available models for a host BYOK configuration (or the room's active RAM key).
 * Authenticates via `Authorization: Bearer <reconnectToken>`.
 * NEVER persists `payload.apiKey` to browser storage.
 */
export async function refreshHostLlmModels(
  roomCode: string,
  reconnectToken: string,
  payload: HostByokRefreshRequest,
  options?: RestRequestOptions,
): Promise<ProviderRefreshResponse> {
  const validated = HostByokRefreshRequestSchema.parse(payload);
  const base = options?.apiBaseUrl ?? '';
  const res = await requestJson(
    `${base}/api/rooms/${encodeURIComponent(roomCode)}/llm-config/refresh`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${reconnectToken}`,
      },
      body: JSON.stringify(validated),
    },
    options?.fetchImpl,
  );
  return parseApiPayload(res, ProviderRefreshResponseSchema, 'Invalid host LLM refresh response.');
}

/** Bound room/deck/BYOK REST helper base class shared with `GameTransport`. */
export class RoomRestClient {
  protected readonly apiBaseUrl: string;
  protected readonly fetchImpl: FetchLike | undefined;
  private restFetchOverride: FetchLike | undefined;
  private restApiBaseUrlOverride: string | undefined;

  constructor(apiBaseUrl = '', fetchImpl?: FetchLike) {
    this.apiBaseUrl = apiBaseUrl;
    this.fetchImpl = fetchImpl;
  }

  protected setRestTransportOverride(fetchImpl?: FetchLike, apiBaseUrl?: string): void {
    this.restFetchOverride = fetchImpl;
    this.restApiBaseUrlOverride = apiBaseUrl;
  }

  protected clearRestTransportOverride(): void {
    this.restFetchOverride = undefined;
    this.restApiBaseUrlOverride = undefined;
  }

  private centralRestOpts(): RestRequestOptions {
    return {
      apiBaseUrl: this.apiBaseUrl,
      ...(this.fetchImpl ? { fetchImpl: this.fetchImpl } : {}),
    };
  }

  private restOpts(): RestRequestOptions {
    const activeFetch = this.restFetchOverride ?? this.fetchImpl;
    const activeBase = this.restApiBaseUrlOverride ?? this.apiBaseUrl;
    return {
      apiBaseUrl: activeBase,
      ...(activeFetch ? { fetchImpl: activeFetch } : {}),
    };
  }

  createRoom(req: CreateRoomRequest = {}): Promise<CreateRoomResponse> {
    return createRoom(req, this.centralRestOpts());
  }

  fetchDeckPreview(deckId: string): Promise<DeckPreview> {
    return fetchDeckPreview(deckId, this.restOpts());
  }

  saveDeckSnapshot(roomId: string, matchId: string): Promise<CreateDeckResponse> {
    return saveDeckSnapshot(roomId, matchId, this.restOpts());
  }

  setHostLlmConfig(
    roomCode: string,
    token: string,
    payload: HostLlmConfigRequest,
  ): Promise<HostLlmConfigResponse> {
    return setHostLlmConfig(roomCode, token, payload, this.restOpts());
  }

  deleteHostLlmConfig(roomCode: string, token: string): Promise<HostLlmConfigResponse> {
    return deleteHostLlmConfig(roomCode, token, this.restOpts());
  }

  verifyHostLlmConfig(
    roomCode: string,
    token: string,
    payload: HostByokVerifyRequest,
  ): Promise<ProviderVerifyResponse> {
    return verifyHostLlmConfig(roomCode, token, payload, this.restOpts());
  }

  refreshHostLlmModels(
    roomCode: string,
    token: string,
    payload: HostByokRefreshRequest,
  ): Promise<ProviderRefreshResponse> {
    return refreshHostLlmModels(roomCode, token, payload, this.restOpts());
  }
}
