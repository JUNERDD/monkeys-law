import crypto from 'node:crypto';
import {
  ANTHROPIC_OAUTH_TOKEN_ERROR,
  getProviderPreset,
  isAnthropicOAuthToken,
  type ProviderCreateRequest,
  type ServerProviderConnection,
} from '@monkeys-law/shared';
import { computeConfigurationId } from '../connectionStore.js';
import { providerCredentialAccount } from '../credentialStore.js';
import {
  MAX_CONNECTIONS,
  ProviderServiceError,
  dedupeStrings,
  encodeBoundCredential,
  mapCredentialError,
  type ProviderServiceRuntime,
} from './types.js';
import { buildDeleteCredentialHooks, validateConnectionConfig } from './validation.js';

// ---------------------------------------------------------------------------
// Provider Connection Creation & Permanent Deletion Mutations
// ---------------------------------------------------------------------------

export async function createProviderConnection(
  runtime: ProviderServiceRuntime,
  req: ProviderCreateRequest,
): Promise<ServerProviderConnection> {
  await runtime.ensureBackendProbed();
  const rawKey = req.apiKey?.trim() ?? '';
  if (req.protocol === 'anthropic' && rawKey.length > 0 && isAnthropicOAuthToken(rawKey)) {
    throw new ProviderServiceError(
      400,
      'ANTHROPIC_OAUTH_TOKEN_FORBIDDEN',
      ANTHROPIC_OAUTH_TOKEN_ERROR,
    );
  }

  const preset = getProviderPreset(req.presetId);
  const serviceId = req.serviceId?.trim() || preset?.serviceId || req.presetId;
  const baseUrl = req.protocol === 'gemini' ? '' : req.baseUrl.trim() || preset?.baseUrl || '';
  const defaultModel = req.defaultModel.trim();
  const customModels = dedupeStrings(req.customModels ?? []);

  validateConnectionConfig(
    {
      protocol: req.protocol,
      authType: req.authType,
      baseUrl,
      defaultModel,
      customModels,
    },
    runtime.serverSecurity,
  );

  const willStoreKey = rawKey.length > 0;
  if (willStoreKey && !runtime.credentialBackend.status().available) {
    throw new ProviderServiceError(
      503,
      'CREDENTIAL_BACKEND_UNAVAILABLE',
      'Credential storage backend is unavailable; cannot save API key.',
    );
  }

  const connectionId = `conn_${crypto.randomBytes(8).toString('hex')}`;
  const account = providerCredentialAccount(connectionId);
  const nowIso = new Date(runtime.nowMs()).toISOString();
  const configurationId = computeConfigurationId({
    protocol: req.protocol,
    baseUrl,
    authType: req.authType,
  });

  const connection: ServerProviderConnection = {
    connectionId,
    presetId: req.presetId,
    serviceId,
    name: req.name.trim(),
    protocol: req.protocol,
    authType: req.authType,
    baseUrl,
    defaultModel,
    customModels,
    discoveredModels: [],
    connected: req.authType === 'none' || willStoreKey,
    hasCredential: willStoreKey,
    verifiedModel: null,
    configurationId,
    revision: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const encodedSecret = willStoreKey ? encodeBoundCredential(rawKey, configurationId) : null;

  return await runtime.store.change((draft) => {
    if (draft.connections.length >= MAX_CONNECTIONS) {
      throw new ProviderServiceError(
        400,
        'INVALID_REQUEST',
        `Maximum of ${MAX_CONNECTIONS} saved provider connections reached.`,
      );
    }
    draft.connections.push(connection);
    return {
      next: draft,
      result: connection,
      ...(encodedSecret !== null
        ? {
            beforeWrite: async () => {
              try {
                await runtime.credentialBackend.set(account, encodedSecret);
              } catch (err: unknown) {
                throw mapCredentialError(err);
              }
            },
            rollback: async () => {
              await runtime.credentialBackend.delete(account).catch(() => undefined);
            },
          }
        : {}),
    };
  });
}

export async function deleteProviderConnection(
  runtime: ProviderServiceRuntime,
  connectionId: string,
  expectedRevision: number,
): Promise<{
  readonly deleted: true;
  readonly connectionId: string;
  readonly defaultConnectionId: string | null;
}> {
  await runtime.ensureBackendProbed();
  return await runtime.withConnectionLock(connectionId, async () => {
    const res = await runtime.store.change((draft) => {
      const idx = draft.connections.findIndex((c) => c.connectionId === connectionId);
      if (idx === -1) {
        throw new ProviderServiceError(404, 'NOT_FOUND', 'Provider connection not found.');
      }
      const existing = draft.connections[idx]!;
      if (existing.revision !== expectedRevision) {
        throw new ProviderServiceError(
          409,
          'CONFLICT',
          `Connection revision mismatch (expected ${expectedRevision}, current ${existing.revision}).`,
        );
      }

      const account = providerCredentialAccount(connectionId);
      let beforeWrite: (() => Promise<void>) | undefined;
      let rollback: (() => Promise<void>) | undefined;
      if (existing.hasCredential) {
        if (!runtime.credentialBackend.status().available) {
          throw new ProviderServiceError(
            503,
            'CREDENTIAL_BACKEND_UNAVAILABLE',
            'Credential storage backend is unavailable; cannot delete stored API key.',
          );
        }
        const hooks = buildDeleteCredentialHooks(
          runtime.credentialBackend,
          account,
          { ignorePerEntryUnreadable: true },
          runtime.logger,
        );
        beforeWrite = hooks.beforeWrite;
        rollback = hooks.rollback;
      }

      draft.connections.splice(idx, 1);
      if (draft.defaultConnectionId === connectionId) {
        draft.defaultConnectionId = null;
      }

      return {
        next: draft,
        result: {
          deleted: true as const,
          connectionId,
          defaultConnectionId: draft.defaultConnectionId,
        },
        ...(beforeWrite ? { beforeWrite } : {}),
        ...(rollback ? { rollback } : {}),
      };
    });

    await runtime.refreshActiveProviderSnapshot(true);
    return res;
  });
}
