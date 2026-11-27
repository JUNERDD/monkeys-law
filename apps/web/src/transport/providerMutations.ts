import {
  ProviderConnectRequestSchema,
  ProviderCreateRequestSchema,
  ProviderDefaultRequestSchema,
  ProviderDisconnectRequestSchema,
  ProviderRefreshResponseSchema,
  ProviderUpdateRequestSchema,
  ProviderVerifyRequestSchema,
  ProviderVerifyResponseSchema,
  ServerProviderConnectionSchema,
} from '@monkeys-law/shared';
import type {
  ProviderConnectRequest,
  ProviderCreateRequest,
  ProviderDefaultRequest,
  ProviderDisconnectRequest,
  ProviderRefreshResponse,
  ProviderUpdateRequest,
  ProviderVerifyRequest,
  ProviderVerifyResponse,
  ServerProviderConnection,
} from '@monkeys-law/shared';
import {
  ApiClientError,
  isRecord,
  parseApiPayload,
  parseSchemaValue,
  readJsonResponse,
  requestJson,
} from './httpJson.js';
import type { FetchLike } from './httpJson.js';

export interface ProviderApiOptions {
  readonly apiBaseUrl?: string;
  readonly fetchImpl?: FetchLike;
  /** Optional admin token held strictly in React memory; NEVER persisted to storage/cookies. */
  readonly adminToken?: string | null;
}

export interface SetDefaultServerProviderResponse {
  readonly defaultConnectionId: string;
  readonly connection: ServerProviderConnection;
}

export interface DeleteServerProviderResponse {
  readonly deleted: true;
  readonly connectionId: string;
  readonly defaultConnectionId: string | null;
}

export function buildProviderHeaders(
  options?: ProviderApiOptions,
  includeJsonContentType = false,
): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (includeJsonContentType) {
    headers['Content-Type'] = 'application/json';
  }
  const token = options?.adminToken?.trim();
  if (token && token.length > 0) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export function providerUrl(path: string, options?: ProviderApiOptions): string {
  return `${options?.apiBaseUrl ?? ''}${path}`;
}

export async function readConnectionEnvelope(res: Response): Promise<ServerProviderConnection> {
  const raw = await readJsonResponse(res);
  if (!isRecord(raw)) {
    throw new ApiClientError(
      res.status || 500,
      'INVALID_RESPONSE',
      'Expected connection object in response.',
    );
  }
  return parseSchemaValue(
    raw['connection'],
    ServerProviderConnectionSchema,
    'Invalid provider connection response.',
    res.status || 500,
  );
}

export async function createServerProvider(
  req: ProviderCreateRequest,
  options?: ProviderApiOptions,
): Promise<ServerProviderConnection> {
  const validated = ProviderCreateRequestSchema.parse(req);
  const res = await requestJson(
    providerUrl('/api/providers', options),
    {
      method: 'POST',
      headers: buildProviderHeaders(options, true),
      body: JSON.stringify(validated),
    },
    options?.fetchImpl,
  );
  return readConnectionEnvelope(res);
}

export async function updateServerProvider(
  connectionId: string,
  req: ProviderUpdateRequest,
  options?: ProviderApiOptions,
): Promise<ServerProviderConnection> {
  const validated = ProviderUpdateRequestSchema.parse(req);
  const res = await requestJson(
    providerUrl(`/api/providers/${encodeURIComponent(connectionId)}`, options),
    {
      method: 'PUT',
      headers: buildProviderHeaders(options, true),
      body: JSON.stringify(validated),
    },
    options?.fetchImpl,
  );
  return readConnectionEnvelope(res);
}

export async function connectServerProvider(
  connectionId: string,
  req: ProviderConnectRequest,
  options?: ProviderApiOptions,
): Promise<ServerProviderConnection> {
  const validated = ProviderConnectRequestSchema.parse(req);
  const res = await requestJson(
    providerUrl(`/api/providers/${encodeURIComponent(connectionId)}/connect`, options),
    {
      method: 'POST',
      headers: buildProviderHeaders(options, true),
      body: JSON.stringify(validated),
    },
    options?.fetchImpl,
  );
  return readConnectionEnvelope(res);
}

export async function disconnectServerProvider(
  connectionId: string,
  req: ProviderDisconnectRequest,
  options?: ProviderApiOptions,
): Promise<ServerProviderConnection> {
  const validated = ProviderDisconnectRequestSchema.parse(req);
  const res = await requestJson(
    providerUrl(`/api/providers/${encodeURIComponent(connectionId)}/disconnect`, options),
    {
      method: 'POST',
      headers: buildProviderHeaders(options, true),
      body: JSON.stringify(validated),
    },
    options?.fetchImpl,
  );
  return readConnectionEnvelope(res);
}

export async function setDefaultServerProvider(
  connectionId: string,
  req: ProviderDefaultRequest,
  options?: ProviderApiOptions,
): Promise<SetDefaultServerProviderResponse> {
  const validated = ProviderDefaultRequestSchema.parse(req);
  const res = await requestJson(
    providerUrl(`/api/providers/${encodeURIComponent(connectionId)}/default`, options),
    {
      method: 'POST',
      headers: buildProviderHeaders(options, true),
      body: JSON.stringify(validated),
    },
    options?.fetchImpl,
  );
  const raw = await readJsonResponse(res);
  const status = res.status || 500;
  if (!isRecord(raw) || typeof raw['defaultConnectionId'] !== 'string') {
    throw new ApiClientError(status, 'INVALID_RESPONSE', 'Invalid set-default provider response.');
  }
  return {
    defaultConnectionId: raw['defaultConnectionId'],
    connection: parseSchemaValue(
      raw['connection'],
      ServerProviderConnectionSchema,
      'Invalid set-default provider response.',
      status,
    ),
  };
}

export async function clearDefaultServerProvider(
  options?: ProviderApiOptions,
): Promise<{ readonly defaultConnectionId: null }> {
  const res = await requestJson(
    providerUrl('/api/providers/default', options),
    { method: 'DELETE', headers: buildProviderHeaders(options) },
    options?.fetchImpl,
  );
  const raw = await readJsonResponse(res);
  if (!isRecord(raw) || raw['defaultConnectionId'] !== null) {
    throw new ApiClientError(
      res.status || 500,
      'INVALID_RESPONSE',
      'Invalid clear-default provider response.',
    );
  }
  return { defaultConnectionId: null };
}

export async function deleteServerProvider(
  connectionId: string,
  expectedRevision: number,
  options?: ProviderApiOptions,
): Promise<DeleteServerProviderResponse> {
  if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
    throw new ApiClientError(400, 'INVALID_REQUEST', 'expectedRevision must be a positive integer');
  }
  const res = await requestJson(
    providerUrl(
      `/api/providers/${encodeURIComponent(connectionId)}?expectedRevision=${encodeURIComponent(String(expectedRevision))}`,
      options,
    ),
    { method: 'DELETE', headers: buildProviderHeaders(options) },
    options?.fetchImpl,
  );
  const raw = await readJsonResponse(res);
  if (
    !isRecord(raw) ||
    raw['deleted'] !== true ||
    typeof raw['connectionId'] !== 'string' ||
    (raw['defaultConnectionId'] !== null && typeof raw['defaultConnectionId'] !== 'string')
  ) {
    throw new ApiClientError(
      res.status || 500,
      'INVALID_RESPONSE',
      'Invalid delete provider response.',
    );
  }
  return {
    deleted: true,
    connectionId: raw['connectionId'],
    defaultConnectionId: raw['defaultConnectionId'],
  };
}

export async function verifyServerProvider(
  connectionId: string,
  req: ProviderVerifyRequest = {},
  options?: ProviderApiOptions,
): Promise<ProviderVerifyResponse> {
  const validated = ProviderVerifyRequestSchema.parse(req);
  const res = await requestJson(
    providerUrl(`/api/providers/${encodeURIComponent(connectionId)}/verify`, options),
    {
      method: 'POST',
      headers: buildProviderHeaders(options, true),
      body: JSON.stringify(validated),
    },
    options?.fetchImpl,
  );
  return parseApiPayload(res, ProviderVerifyResponseSchema, 'Invalid provider verify response.');
}

export async function refreshServerProviderModels(
  connectionId: string,
  options?: ProviderApiOptions,
): Promise<ProviderRefreshResponse> {
  const res = await requestJson(
    providerUrl(`/api/providers/${encodeURIComponent(connectionId)}/refresh`, options),
    { method: 'POST', headers: buildProviderHeaders(options, true), body: JSON.stringify({}) },
    options?.fetchImpl,
  );
  return parseApiPayload(res, ProviderRefreshResponseSchema, 'Invalid provider refresh response.');
}
