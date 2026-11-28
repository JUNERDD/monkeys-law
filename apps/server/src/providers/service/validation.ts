import {
  DEFAULT_GEMINI_MODEL,
  ProviderRequestError,
  isDeprecatedGeminiModel,
  redactSecrets,
  validateModelName,
  validateProviderUrl,
  type ProviderSecurityConfig,
} from '@monkeys-law/compiler';
import {
  isLocalLoopbackUrl,
  isValidModelId,
  type LlmProvider,
  type ProviderAuthType,
  type ServerProviderConnection,
} from '@monkeys-law/shared';
import {
  CredentialStoreError,
  providerCredentialAccount,
  type CredentialBackend,
} from '../credentialStore.js';
import {
  ProviderServiceError,
  decodeBoundCredential,
  mapCredentialError,
  type ProviderServiceRuntime,
} from './types.js';

// ---------------------------------------------------------------------------
// Connection Validation, Secret Retrieval & Transactional Credential Hooks
// ---------------------------------------------------------------------------

export function validateConnectionConfig(
  params: {
    readonly protocol: LlmProvider;
    readonly authType: ProviderAuthType;
    readonly baseUrl: string;
    readonly defaultModel: string;
    readonly customModels: readonly string[];
  },
  serverSecurity: ProviderSecurityConfig,
): void {
  if (params.protocol === 'gemini' && params.baseUrl.length > 0) {
    throw new ProviderServiceError(
      400,
      'INVALID_REQUEST',
      'Custom baseUrl is forbidden when provider is gemini.',
    );
  }
  if (params.protocol !== 'gemini' && params.baseUrl.length === 0) {
    throw new ProviderServiceError(
      400,
      'INVALID_REQUEST',
      'Base URL is required for this provider.',
    );
  }
  if (params.authType === 'none') {
    if (params.protocol !== 'openai_compat' || !isLocalLoopbackUrl(params.baseUrl)) {
      throw new ProviderServiceError(
        400,
        'INVALID_REQUEST',
        'Keyless auth is only supported for local loopback OpenAI-compatible endpoints.',
      );
    }
  }

  if (params.defaultModel.length > 0) {
    try {
      validateModelName(params.defaultModel, params.protocol);
    } catch (err: unknown) {
      const msg =
        err instanceof ProviderRequestError ? err.message : 'Invalid defaultModel identifier.';
      throw new ProviderServiceError(400, 'INVALID_REQUEST', msg);
    }
    if (params.protocol === 'gemini' && isDeprecatedGeminiModel(params.defaultModel)) {
      throw new ProviderServiceError(
        400,
        'INVALID_REQUEST',
        `Deprecated Gemini model "${params.defaultModel}" is no longer supported; use "${DEFAULT_GEMINI_MODEL}" or another Gemini 4 / 3.x model.`,
      );
    }
  }

  for (const modelId of params.customModels) {
    if (!isValidModelId(modelId, params.protocol)) {
      throw new ProviderServiceError(
        400,
        'INVALID_REQUEST',
        `Invalid custom model identifier "${modelId}".`,
      );
    }
    if (params.protocol === 'gemini' && isDeprecatedGeminiModel(modelId)) {
      throw new ProviderServiceError(
        400,
        'INVALID_REQUEST',
        `Deprecated Gemini model "${modelId}" is no longer supported; use "${DEFAULT_GEMINI_MODEL}" or another Gemini 4 / 3.x model.`,
      );
    }
  }

  try {
    validateProviderUrl(
      params.protocol,
      params.protocol === 'gemini' ? undefined : params.baseUrl,
      serverSecurity,
      params.defaultModel.length > 0 ? params.defaultModel : undefined,
    );
  } catch (err: unknown) {
    const msg =
      err instanceof ProviderRequestError
        ? err.message
        : 'Invalid provider endpoint configuration.';
    throw new ProviderServiceError(400, 'INVALID_REQUEST', msg);
  }
}

export async function readStoredSecretOrThrow(
  runtime: Pick<ProviderServiceRuntime, 'ensureBackendProbed' | 'credentialBackend'>,
  conn: ServerProviderConnection,
  requireSecret: boolean,
): Promise<string> {
  await runtime.ensureBackendProbed();

  if (conn.authType === 'none' && !requireSecret) {
    if (!conn.hasCredential || !runtime.credentialBackend.status().available) {
      return '';
    }
    try {
      const raw = await runtime.credentialBackend.get(providerCredentialAccount(conn.connectionId));
      if (!raw) {
        return '';
      }
      const decoded = decodeBoundCredential(raw, conn.configurationId);
      return decoded.ok ? decoded.apiKey : '';
    } catch {
      return '';
    }
  }

  if (!conn.hasCredential) {
    throw new ProviderServiceError(
      400,
      'CREDENTIAL_MISSING',
      'No API key is stored for this provider connection.',
    );
  }

  if (!runtime.credentialBackend.status().available) {
    throw new ProviderServiceError(
      503,
      'CREDENTIAL_BACKEND_UNAVAILABLE',
      'Credential storage backend is unavailable.',
    );
  }

  let raw: string | null;
  try {
    raw = await runtime.credentialBackend.get(providerCredentialAccount(conn.connectionId));
  } catch (err: unknown) {
    throw mapCredentialError(err);
  }

  if (!raw || raw.length === 0) {
    throw new ProviderServiceError(
      400,
      'CREDENTIAL_MISSING',
      'No API key is stored for this provider connection.',
    );
  }

  const decoded = decodeBoundCredential(raw, conn.configurationId);
  if (!decoded.ok) {
    throw new ProviderServiceError(
      503,
      'CREDENTIAL_UNREADABLE',
      decoded.reason === 'mismatch'
        ? 'Stored credential does not match this connection endpoint configuration.'
        : 'Stored credential payload is malformed or unreadable.',
    );
  }
  return decoded.apiKey;
}

export function buildSetCredentialHooks(
  credentialBackend: CredentialBackend,
  params: {
    readonly account: string;
    readonly hadCredential: boolean;
    readonly encodedSecret: string;
  },
): { readonly beforeWrite: () => Promise<void>; readonly rollback: () => Promise<void> } {
  let previousRaw: string | null = null;
  let mutated = false;
  return {
    beforeWrite: async () => {
      try {
        if (params.hadCredential) {
          try {
            previousRaw = await credentialBackend.get(params.account);
          } catch {
            previousRaw = null;
          }
        }
        await credentialBackend.set(params.account, params.encodedSecret);
        mutated = true;
      } catch (err: unknown) {
        throw mapCredentialError(err);
      }
    },
    rollback: async () => {
      if (!mutated) {
        return;
      }
      if (previousRaw !== null) {
        await credentialBackend.set(params.account, previousRaw).catch(() => undefined);
      } else {
        await credentialBackend.delete(params.account).catch(() => undefined);
      }
    },
  };
}

export function buildDeleteCredentialHooks(
  credentialBackend: CredentialBackend,
  account: string,
  options: { readonly ignorePerEntryUnreadable?: boolean } = {},
  logger?: (line: string) => void,
): {
  readonly beforeWrite: () => Promise<void>;
  readonly rollback: () => Promise<void>;
} {
  let previousRaw: string | null = null;
  let mutated = false;
  return {
    beforeWrite: async () => {
      try {
        try {
          previousRaw = await credentialBackend.get(account);
        } catch {
          previousRaw = null;
        }
        await credentialBackend.delete(account);
        mutated = true;
      } catch (err: unknown) {
        if (
          options.ignorePerEntryUnreadable &&
          err instanceof CredentialStoreError &&
          err.code === 'CREDENTIAL_UNREADABLE'
        ) {
          // REC-02: Per-entry ACL failure during permanent connection deletion must not deadlock removal.
          // (CREDENTIAL_BACKEND_UNAVAILABLE still fails with 503!)
          logger?.(
            `[providers] Ignoring per-entry unreadable credential during permanent deletion: ${redactSecrets(err.message)}`,
          );
          return;
        }
        throw mapCredentialError(err);
      }
    },
    rollback: async () => {
      if (!mutated || previousRaw === null) {
        return;
      }
      await credentialBackend.set(account, previousRaw).catch(() => undefined);
    },
  };
}
