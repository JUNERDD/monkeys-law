import {
  ANTHROPIC_OAUTH_TOKEN_ERROR,
  isAnthropicOAuthToken,
  type ProviderUpdateRequest,
  type ServerProviderConnection,
} from '@monkeys-law/shared';
import { computeConfigurationId } from '../connectionStore.js';
import { providerCredentialAccount } from '../credentialStore.js';
import {
  ProviderServiceError,
  dedupeStrings,
  encodeBoundCredential,
  type ProviderServiceRuntime,
} from './types.js';
import {
  buildDeleteCredentialHooks,
  buildSetCredentialHooks,
  validateConnectionConfig,
} from './validation.js';

// ---------------------------------------------------------------------------
// Provider Connection Update Mutation (Revision-Guarded + Config Binding)
// ---------------------------------------------------------------------------

export async function updateProviderConnection(
  runtime: ProviderServiceRuntime,
  connectionId: string,
  req: ProviderUpdateRequest,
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

      if (
        existing.protocol === 'anthropic' &&
        req.credential.action === 'replace' &&
        isAnthropicOAuthToken(req.credential.apiKey)
      ) {
        throw new ProviderServiceError(
          400,
          'ANTHROPIC_OAUTH_TOKEN_FORBIDDEN',
          ANTHROPIC_OAUTH_TOKEN_ERROR,
        );
      }

      const nextBaseUrl = existing.protocol === 'gemini' ? '' : req.baseUrl.trim();
      const nextDefaultModel = req.defaultModel.trim();
      const nextCustomModels = dedupeStrings(req.customModels ?? existing.customModels);

      validateConnectionConfig(
        {
          protocol: existing.protocol,
          authType: existing.authType,
          baseUrl: nextBaseUrl,
          defaultModel: nextDefaultModel,
          customModels: nextCustomModels,
        },
        runtime.serverSecurity,
      );

      const baseUrlChanged = nextBaseUrl !== existing.baseUrl;
      if (
        existing.authType === 'api_key' &&
        existing.hasCredential &&
        baseUrlChanged &&
        req.credential.action === 'keep'
      ) {
        throw new ProviderServiceError(
          400,
          'BASE_URL_KEY_REENTRY_REQUIRED',
          'Changing baseUrl on a connection with a stored API key requires re-entering or removing the key.',
        );
      }

      const nextConfigId = computeConfigurationId({
        protocol: existing.protocol,
        baseUrl: nextBaseUrl,
        authType: existing.authType,
      });

      const account = providerCredentialAccount(connectionId);
      let nextHasCredential = existing.hasCredential;
      let nextConnected = existing.connected;
      let beforeWrite: (() => Promise<void>) | undefined;
      let rollback: (() => Promise<void>) | undefined;

      if (req.credential.action === 'replace') {
        if (!runtime.credentialBackend.status().available) {
          throw new ProviderServiceError(
            503,
            'CREDENTIAL_BACKEND_UNAVAILABLE',
            'Credential storage backend is unavailable; cannot update API key.',
          );
        }
        const newSecret = req.credential.apiKey.trim();
        nextHasCredential = true;
        nextConnected = true;
        const hooks = buildSetCredentialHooks(runtime.credentialBackend, {
          account,
          hadCredential: existing.hasCredential,
          encodedSecret: encodeBoundCredential(newSecret, nextConfigId),
        });
        beforeWrite = hooks.beforeWrite;
        rollback = hooks.rollback;
      } else if (req.credential.action === 'remove') {
        nextHasCredential = false;
        nextConnected = existing.authType === 'none';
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
      }

      const configChanged = nextConfigId !== existing.configurationId;
      const credChanged = req.credential.action !== 'keep';

      const nextConn: ServerProviderConnection = {
        ...existing,
        name: req.name.trim(),
        baseUrl: nextBaseUrl,
        defaultModel: nextDefaultModel,
        customModels: nextCustomModels,
        discoveredModels: configChanged ? [] : existing.discoveredModels,
        connected: nextConnected,
        hasCredential: nextHasCredential,
        verifiedModel: configChanged || credChanged ? null : existing.verifiedModel,
        configurationId: nextConfigId,
        revision: existing.revision + 1,
        updatedAt: new Date(runtime.nowMs()).toISOString(),
      };
      if (configChanged || credChanged) {
        delete nextConn.catalogError;
        delete nextConn.credentialIssue;
      }

      draft.connections[idx] = nextConn;
      if (
        draft.defaultConnectionId === connectionId &&
        (!nextConn.connected || nextConn.defaultModel.length === 0)
      ) {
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
