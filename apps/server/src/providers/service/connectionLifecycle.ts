import {
  ANTHROPIC_OAUTH_TOKEN_ERROR,
  isAnthropicOAuthToken,
  type ProviderConnectRequest,
  type ProviderDefaultRequest,
  type ProviderDisconnectRequest,
  type ServerProviderConnection,
} from '@monkeys-law/shared';
import { providerCredentialAccount } from '../credentialStore.js';
import {
  ProviderServiceError,
  encodeBoundCredential,
  type ProviderServiceRuntime,
} from './types.js';
import {
  buildDeleteCredentialHooks,
  buildSetCredentialHooks,
  readStoredSecretOrThrow,
} from './validation.js';

// ---------------------------------------------------------------------------
// Provider Connection Lifecycle & Default Routing Mutations
// ---------------------------------------------------------------------------

export async function connectProviderConnection(
  runtime: ProviderServiceRuntime,
  connectionId: string,
  req: ProviderConnectRequest,
): Promise<ServerProviderConnection> {
  await runtime.ensureBackendProbed();
  return await runtime.withConnectionLock(connectionId, async () => {
    const updated = await runtime.store.change(async (draft) => {
      const idx = draft.connections.findIndex((c) => c.connectionId === connectionId);
      if (idx === -1) {
        throw new ProviderServiceError(404, 'NOT_FOUND', 'Provider connection not found.');
      }
      const existing = draft.connections[idx]!;
      if (existing.revision !== req.expectedRevision) {
        throw new ProviderServiceError(
          409,
          'CONFLICT',
          `Connection revision mismatch (expected ${req.expectedRevision}, current ${existing.revision}).`,
        );
      }

      const rawKey = req.apiKey?.trim() ?? '';
      if (existing.protocol === 'anthropic' && rawKey.length > 0 && isAnthropicOAuthToken(rawKey)) {
        throw new ProviderServiceError(
          400,
          'ANTHROPIC_OAUTH_TOKEN_FORBIDDEN',
          ANTHROPIC_OAUTH_TOKEN_ERROR,
        );
      }

      const account = providerCredentialAccount(connectionId);
      let nextHasCredential = existing.hasCredential;
      let beforeWrite: (() => Promise<void>) | undefined;
      let rollback: (() => Promise<void>) | undefined;

      if (rawKey.length > 0) {
        if (!runtime.credentialBackend.status().available) {
          throw new ProviderServiceError(
            503,
            'CREDENTIAL_BACKEND_UNAVAILABLE',
            'Credential storage backend is unavailable; cannot store API key.',
          );
        }
        nextHasCredential = true;
        const hooks = buildSetCredentialHooks(runtime.credentialBackend, {
          account,
          hadCredential: existing.hasCredential,
          encodedSecret: encodeBoundCredential(rawKey, existing.configurationId),
        });
        beforeWrite = hooks.beforeWrite;
        rollback = hooks.rollback;
      } else if (existing.authType === 'api_key') {
        // SEC-02: Never resurrect an orphaned credential when metadata marks `hasCredential: false`
        if (!existing.hasCredential) {
          throw new ProviderServiceError(
            400,
            'CREDENTIAL_MISSING',
            'API key is required to connect this provider.',
          );
        }
        await readStoredSecretOrThrow(runtime, existing, true);
        nextHasCredential = true;
      }

      const nextConn: ServerProviderConnection = {
        ...existing,
        connected: true,
        hasCredential: nextHasCredential,
        verifiedModel: rawKey.length > 0 ? null : existing.verifiedModel,
        revision: existing.revision + 1,
        updatedAt: new Date(runtime.nowMs()).toISOString(),
      };
      delete nextConn.credentialIssue;
      draft.connections[idx] = nextConn;

      return {
        next: draft,
        result: nextConn,
        ...(beforeWrite ? { beforeWrite } : {}),
        ...(rollback ? { rollback } : {}),
      };
    });

    await runtime.refreshActiveProviderSnapshot(true);
    return updated;
  });
}

export async function disconnectProviderConnection(
  runtime: ProviderServiceRuntime,
  connectionId: string,
  req: ProviderDisconnectRequest,
): Promise<ServerProviderConnection> {
  await runtime.ensureBackendProbed();
  return await runtime.withConnectionLock(connectionId, async () => {
    const updated = await runtime.store.change((draft) => {
      const idx = draft.connections.findIndex((c) => c.connectionId === connectionId);
      if (idx === -1) {
        throw new ProviderServiceError(404, 'NOT_FOUND', 'Provider connection not found.');
      }
      const existing = draft.connections[idx]!;
      if (existing.revision !== req.expectedRevision) {
        throw new ProviderServiceError(
          409,
          'CONFLICT',
          `Connection revision mismatch (expected ${req.expectedRevision}, current ${existing.revision}).`,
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
            'Credential storage backend is unavailable; cannot remove stored API key.',
          );
        }
        const hooks = buildDeleteCredentialHooks(
          runtime.credentialBackend,
          account,
          {},
          runtime.logger,
        );
        beforeWrite = hooks.beforeWrite;
        rollback = hooks.rollback;
      }

      const nextConn: ServerProviderConnection = {
        ...existing,
        connected: false,
        hasCredential: false,
        verifiedModel: null,
        revision: existing.revision + 1,
        updatedAt: new Date(runtime.nowMs()).toISOString(),
      };
      delete nextConn.credentialIssue;
      draft.connections[idx] = nextConn;

      if (draft.defaultConnectionId === connectionId) {
        draft.defaultConnectionId = null;
      }

      return {
        next: draft,
        result: nextConn,
        ...(beforeWrite ? { beforeWrite } : {}),
        ...(rollback ? { rollback } : {}),
      };
    });

    await runtime.refreshActiveProviderSnapshot(true);
    return updated;
  });
}

export async function setDefaultProviderConnection(
  runtime: ProviderServiceRuntime,
  connectionId: string,
  req: ProviderDefaultRequest,
): Promise<{
  readonly defaultConnectionId: string;
  readonly connection: ServerProviderConnection;
}> {
  await runtime.ensureBackendProbed();
  return await runtime.withConnectionLock(connectionId, async () => {
    const outcome = await runtime.store.change(async (draft) => {
      const existing = draft.connections.find((c) => c.connectionId === connectionId);
      if (!existing) {
        throw new ProviderServiceError(404, 'NOT_FOUND', 'Provider connection not found.');
      }
      if (existing.revision !== req.expectedRevision) {
        throw new ProviderServiceError(
          409,
          'CONFLICT',
          `Connection revision mismatch (expected ${req.expectedRevision}, current ${existing.revision}).`,
        );
      }
      if (!existing.connected) {
        throw new ProviderServiceError(
          400,
          'PROVIDER_NOT_CONNECTED',
          'Connect this provider before setting it as default.',
        );
      }
      if (existing.defaultModel.trim().length === 0) {
        throw new ProviderServiceError(
          400,
          'INVALID_REQUEST',
          'Select a default model before setting this provider as default.',
        );
      }
      if (existing.authType === 'api_key') {
        await readStoredSecretOrThrow(runtime, existing, true);
      }

      draft.defaultConnectionId = connectionId;
      return {
        next: draft,
        result: { defaultConnectionId: connectionId, connection: existing },
      };
    });

    await runtime.refreshActiveProviderSnapshot(true);
    return outcome;
  });
}

export async function clearDefaultProviderConnection(
  runtime: ProviderServiceRuntime,
): Promise<{ readonly defaultConnectionId: null }> {
  await runtime.store.change((draft) => {
    draft.defaultConnectionId = null;
    return {
      next: draft,
      result: { defaultConnectionId: null as null },
    };
  });
  await runtime.refreshActiveProviderSnapshot(true);
  return { defaultConnectionId: null };
}
