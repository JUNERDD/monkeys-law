import {
  CredentialIssueSchema,
  PROVIDER_SERVICES,
  ProviderAccessResponseSchema,
  ProviderListResponseSchema,
  ServerProviderConnectionSchema,
} from '@monkeys-law/shared';
import type {
  CredentialIssue,
  ProviderAccessResponse,
  ProviderListResponse,
  ProviderServiceCatalogEntry,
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
import {
  buildProviderHeaders,
  clearDefaultServerProvider,
  connectServerProvider,
  createServerProvider,
  deleteServerProvider,
  disconnectServerProvider,
  providerUrl,
  readConnectionEnvelope,
  refreshServerProviderModels,
  setDefaultServerProvider,
  updateServerProvider,
  verifyServerProvider,
} from './providerMutations.js';
import type {
  DeleteServerProviderResponse,
  ProviderApiOptions,
  SetDefaultServerProviderResponse,
} from './providerMutations.js';

export {
  clearDefaultServerProvider,
  connectServerProvider,
  createServerProvider,
  deleteServerProvider,
  disconnectServerProvider,
  refreshServerProviderModels,
  setDefaultServerProvider,
  updateServerProvider,
  verifyServerProvider,
};
export type { DeleteServerProviderResponse, ProviderApiOptions, SetDefaultServerProviderResponse };

export interface ServerProviderStatusResponse {
  readonly connection: ServerProviderConnection;
  readonly hasCredential: boolean;
  readonly readable: boolean;
  readonly credentialIssue?: CredentialIssue;
}

export async function fetchProviderCatalog(
  options?: ProviderApiOptions,
): Promise<readonly ProviderServiceCatalogEntry[]> {
  const res = await requestJson(
    providerUrl('/api/providers/catalog', options),
    { method: 'GET', headers: { Accept: 'application/json' } },
    options?.fetchImpl,
  );
  const raw = await readJsonResponse(res);
  if (!isRecord(raw) || !Array.isArray(raw['services'])) {
    return PROVIDER_SERVICES;
  }
  return raw['services'] as readonly ProviderServiceCatalogEntry[];
}

export async function fetchProviderAccess(
  options?: ProviderApiOptions,
): Promise<ProviderAccessResponse> {
  const res = await requestJson(
    providerUrl('/api/providers/access', options),
    { method: 'GET', headers: buildProviderHeaders(options) },
    options?.fetchImpl,
  );
  return parseApiPayload(res, ProviderAccessResponseSchema, 'Invalid provider access response.');
}

export async function listServerProviders(
  options?: ProviderApiOptions,
): Promise<ProviderListResponse> {
  const res = await requestJson(
    providerUrl('/api/providers', options),
    { method: 'GET', headers: buildProviderHeaders(options) },
    options?.fetchImpl,
  );
  return parseApiPayload(res, ProviderListResponseSchema, 'Invalid provider list response.');
}

export async function getServerProvider(
  connectionId: string,
  options?: ProviderApiOptions,
): Promise<ServerProviderConnection> {
  const res = await requestJson(
    providerUrl(`/api/providers/${encodeURIComponent(connectionId)}`, options),
    { method: 'GET', headers: buildProviderHeaders(options) },
    options?.fetchImpl,
  );
  return readConnectionEnvelope(res);
}

export async function getServerProviderStatus(
  connectionId: string,
  options?: ProviderApiOptions,
): Promise<ServerProviderStatusResponse> {
  const res = await requestJson(
    providerUrl(`/api/providers/${encodeURIComponent(connectionId)}/status`, options),
    { method: 'GET', headers: buildProviderHeaders(options) },
    options?.fetchImpl,
  );
  const raw = await readJsonResponse(res);
  const status = res.status || 500;
  if (!isRecord(raw)) {
    throw new ApiClientError(status, 'INVALID_RESPONSE', 'Invalid provider status response.');
  }
  const connection = parseSchemaValue(
    raw['connection'],
    ServerProviderConnectionSchema,
    'Invalid provider status response.',
    status,
  );
  const credentialIssue =
    raw['credentialIssue'] !== undefined
      ? parseSchemaValue(
          raw['credentialIssue'],
          CredentialIssueSchema,
          'Invalid provider credential issue response.',
          status,
        )
      : undefined;
  return {
    connection,
    hasCredential: Boolean(raw['hasCredential']),
    readable: Boolean(raw['readable']),
    ...(credentialIssue !== undefined ? { credentialIssue } : {}),
  };
}
