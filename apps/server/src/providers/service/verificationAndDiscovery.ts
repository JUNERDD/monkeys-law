import {
  discoverProviderModels,
  redactSecrets,
  verifyProviderConnection,
} from '@monkeys-law/compiler';
import {
  ProviderRefreshResponseSchema,
  ProviderVerifyResponseSchema,
  isValidModelId,
  type ProviderRefreshResponse,
  type ProviderVerifyRequest,
  type ProviderVerifyResponse,
  type ServerProviderConnection,
} from '@monkeys-law/shared';
import { providerCredentialAccount } from '../credentialStore.js';
import {
  ProviderServiceError,
  decodeBoundCredential,
  type ConnectionStatusResult,
  type ProviderServiceRuntime,
} from './types.js';
import { readStoredSecretOrThrow } from './validation.js';

// ---------------------------------------------------------------------------
// Connection Credential Status, Connectivity Verification & Model Discovery
// ---------------------------------------------------------------------------

export async function getProviderConnectionStatus(
  runtime: ProviderServiceRuntime,
  connectionId: string,
): Promise<ConnectionStatusResult> {
  await runtime.ensureBackendProbed();
  const conn = runtime.getConnection(connectionId);
  if (conn.authType === 'none') {
    return {
      connection: conn,
      hasCredential: conn.hasCredential,
      readable: true,
    };
  }

  if (!conn.hasCredential) {
    return {
      connection: conn,
      hasCredential: false,
      readable: false,
      ...(conn.connected ? { credentialIssue: 'missing' as const } : {}),
    };
  }

  if (!runtime.credentialBackend.status().available) {
    const updated: ServerProviderConnection = { ...conn, credentialIssue: 'unreadable' };
    return {
      connection: updated,
      hasCredential: true,
      readable: false,
      credentialIssue: 'unreadable',
    };
  }

  try {
    const raw = await runtime.credentialBackend.get(providerCredentialAccount(conn.connectionId));
    if (!raw || raw.length === 0) {
      const updated: ServerProviderConnection = { ...conn, credentialIssue: 'missing' };
      return {
        connection: updated,
        hasCredential: false,
        readable: false,
        credentialIssue: 'missing',
      };
    }
    const decoded = decodeBoundCredential(raw, conn.configurationId);
    if (!decoded.ok) {
      const updated: ServerProviderConnection = { ...conn, credentialIssue: 'unreadable' };
      return {
        connection: updated,
        hasCredential: true,
        readable: false,
        credentialIssue: 'unreadable',
      };
    }
    const cleanConn: ServerProviderConnection = { ...conn };
    delete cleanConn.credentialIssue;
    return {
      connection: cleanConn,
      hasCredential: true,
      readable: true,
    };
  } catch {
    const updated: ServerProviderConnection = { ...conn, credentialIssue: 'unreadable' };
    return {
      connection: updated,
      hasCredential: true,
      readable: false,
      credentialIssue: 'unreadable',
    };
  }
}

export async function verifyProviderConnectionById(
  runtime: ProviderServiceRuntime,
  connectionId: string,
  req: ProviderVerifyRequest = {},
): Promise<ProviderVerifyResponse> {
  const conn = runtime.getConnection(connectionId);
  if (!conn.connected) {
    throw new ProviderServiceError(
      400,
      'PROVIDER_NOT_CONNECTED',
      'Connect this provider before verifying connectivity.',
    );
  }

  const targetModel = req.model?.trim() || conn.defaultModel.trim();
  if (targetModel.length > 0 && !isValidModelId(targetModel, conn.protocol)) {
    throw new ProviderServiceError(
      400,
      'INVALID_REQUEST',
      'Invalid model identifier for selected provider.',
    );
  }

  const apiKey = await readStoredSecretOrThrow(runtime, conn, conn.authType === 'api_key');
  const pinnedRevision = conn.revision;
  const pinnedConfigId = conn.configurationId;

  const verifyResult = await verifyProviderConnection({
    provider: conn.protocol,
    apiKey,
    ...(targetModel.length > 0 ? { model: targetModel } : {}),
    ...(conn.protocol !== 'gemini' && conn.baseUrl.length > 0 ? { baseUrl: conn.baseUrl } : {}),
    ...(conn.presetId ? { presetId: conn.presetId } : {}),
    security: runtime.serverSecurity,
    ...(runtime.fetchImpl ? { fetchImpl: runtime.fetchImpl } : {}),
  });

  let updatedConnection: ServerProviderConnection | undefined;
  if (verifyResult.ok) {
    updatedConnection = await runtime.withConnectionLock(connectionId, async () => {
      return await runtime.store.change((draft) => {
        const idx = draft.connections.findIndex((c) => c.connectionId === connectionId);
        if (idx === -1) {
          return { next: draft, result: undefined, persist: false };
        }
        const live = draft.connections[idx]!;
        if (
          !live.connected ||
          live.revision !== pinnedRevision ||
          live.configurationId !== pinnedConfigId
        ) {
          return { next: draft, result: undefined, persist: false };
        }
        const nextConn: ServerProviderConnection = {
          ...live,
          verifiedModel: verifyResult.model,
          revision: live.revision + 1,
          updatedAt: new Date(runtime.nowMs()).toISOString(),
        };
        draft.connections[idx] = nextConn;
        return { next: draft, result: nextConn };
      });
    });
  }

  return ProviderVerifyResponseSchema.parse({
    ok: verifyResult.ok,
    model: verifyResult.model,
    latencyMs: verifyResult.latencyMs,
    ...(verifyResult.errorCode ? { errorCode: verifyResult.errorCode.slice(0, 64) } : {}),
    ...(verifyResult.message ? { message: redactSecrets(verifyResult.message).slice(0, 256) } : {}),
    ...(updatedConnection ? { connection: updatedConnection } : {}),
  });
}

export async function refreshProviderConnectionModels(
  runtime: ProviderServiceRuntime,
  connectionId: string,
): Promise<ProviderRefreshResponse> {
  const conn = runtime.getConnection(connectionId);
  if (!conn.connected) {
    throw new ProviderServiceError(
      400,
      'PROVIDER_NOT_CONNECTED',
      'Connect this provider before refreshing its model list.',
    );
  }

  const apiKey = await readStoredSecretOrThrow(runtime, conn, conn.authType === 'api_key');
  const pinnedRevision = conn.revision;
  const pinnedConfigId = conn.configurationId;

  const discoverResult = await discoverProviderModels({
    provider: conn.protocol,
    apiKey,
    ...(conn.protocol !== 'gemini' && conn.baseUrl.length > 0 ? { baseUrl: conn.baseUrl } : {}),
    security: runtime.serverSecurity,
    ...(runtime.fetchImpl ? { fetchImpl: runtime.fetchImpl } : {}),
  });

  const sanitizedError = discoverResult.ok
    ? undefined
    : redactSecrets(
        discoverResult.message ?? discoverResult.errorCode ?? 'Model discovery failed.',
      ).slice(0, 256);

  const updatedConnection = await runtime.withConnectionLock(connectionId, async () => {
    return await runtime.store.change((draft) => {
      const idx = draft.connections.findIndex((c) => c.connectionId === connectionId);
      if (idx === -1) {
        return { next: draft, result: undefined, persist: false };
      }
      const live = draft.connections[idx]!;
      if (live.revision !== pinnedRevision || live.configurationId !== pinnedConfigId) {
        return { next: draft, result: undefined, persist: false };
      }

      const nextConn: ServerProviderConnection = discoverResult.ok
        ? {
            ...live,
            discoveredModels: discoverResult.models.map((m) => ({ ...m })),
            revision: live.revision + 1,
            updatedAt: new Date(runtime.nowMs()).toISOString(),
          }
        : {
            ...live,
            // Failures keep the prior discoveredModels catalog intact and save sanitized catalogError
            catalogError: sanitizedError,
            revision: live.revision + 1,
            updatedAt: new Date(runtime.nowMs()).toISOString(),
          };
      if (discoverResult.ok) {
        delete nextConn.catalogError;
      }
      draft.connections[idx] = nextConn;
      return { next: draft, result: nextConn };
    });
  });

  const models = discoverResult.ok
    ? discoverResult.models.map((m) => ({ ...m }))
    : (updatedConnection?.discoveredModels ?? conn.discoveredModels).map((m) => ({ ...m }));

  return ProviderRefreshResponseSchema.parse({
    ok: discoverResult.ok,
    models,
    ...(discoverResult.errorCode ? { errorCode: discoverResult.errorCode.slice(0, 64) } : {}),
    ...(sanitizedError ? { message: sanitizedError } : {}),
    ...(updatedConnection ? { connection: updatedConnection } : {}),
  });
}
