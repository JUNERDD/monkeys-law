import path from 'node:path';
import {
  ALLOWED_LOCAL_OLLAMA_URLS,
  redactSecrets,
  type ProviderSecurityConfig,
  type TransportFetchFn,
} from '@monkeys-law/compiler';
import {
  isLocalLoopbackUrl,
  type CredentialIssue,
  type LlmProvider,
  type ServerProviderConnection,
} from '@monkeys-law/shared';
import { isLoopbackIp, type ServerConfig } from '../../config.js';
import type { ConnectionStore } from '../connectionStore.js';
import { CredentialStoreError, type CredentialBackend } from '../credentialStore.js';

// ---------------------------------------------------------------------------
// Provider Service Types, Bound Credential Envelope & Utility Helpers
// ---------------------------------------------------------------------------

export const MAX_CONNECTIONS = 50;

interface BoundCredentialEnvelope {
  readonly v: 1;
  readonly apiKey: string;
  readonly configurationId: string;
}

export function encodeBoundCredential(apiKey: string, configurationId: string): string {
  return JSON.stringify({
    v: 1,
    apiKey,
    configurationId,
  } satisfies BoundCredentialEnvelope);
}

export function decodeBoundCredential(
  raw: string,
  expectedConfigurationId: string,
):
  | { readonly ok: true; readonly apiKey: string }
  | { readonly ok: false; readonly reason: 'mismatch' | 'malformed' } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'malformed' };
  }
  const obj = parsed as Partial<BoundCredentialEnvelope>;
  if (
    obj.v !== 1 ||
    typeof obj.apiKey !== 'string' ||
    obj.apiKey.length === 0 ||
    typeof obj.configurationId !== 'string' ||
    obj.configurationId.length === 0
  ) {
    return { ok: false, reason: 'malformed' };
  }
  if (obj.configurationId !== expectedConfigurationId) {
    return { ok: false, reason: 'mismatch' };
  }
  return { ok: true, apiKey: obj.apiKey };
}

export class ProviderServiceError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(redactSecrets(message));
    this.name = 'ProviderServiceError';
    this.status = status;
    this.code = code;
  }
}

export interface ResolvedPlatformProvider {
  readonly source: 'saved_connection';
  readonly connectionId: string;
  readonly connectionName: string;
  readonly presetId: string;
  readonly provider: LlmProvider;
  readonly apiKey: string;
  readonly model: string;
  readonly baseUrl: string | undefined;
  readonly security: ProviderSecurityConfig;
}

export interface ConnectionStatusResult {
  readonly connection: ServerProviderConnection;
  readonly hasCredential: boolean;
  readonly readable: boolean;
  readonly credentialIssue?: CredentialIssue;
}

export interface ProviderServiceOptions {
  readonly config: ServerConfig;
  readonly credentialBackend?: CredentialBackend;
  readonly nowMs?: () => number;
  readonly fetchImpl?: TransportFetchFn;
  readonly logger?: (line: string) => void;
  readonly onActiveProviderChanged?: () => void;
}

export interface ProviderServiceRuntime {
  readonly store: ConnectionStore;
  readonly credentialBackend: CredentialBackend;
  readonly serverSecurity: ProviderSecurityConfig;
  readonly nowMs: () => number;
  readonly fetchImpl: TransportFetchFn | undefined;
  readonly logger: ((line: string) => void) | undefined;
  readonly ensureBackendProbed: () => Promise<void>;
  readonly refreshActiveProviderSnapshot: (notifyIfChanged: boolean) => Promise<void>;
  readonly withConnectionLock: <T>(connectionId: string, fn: () => Promise<T>) => Promise<T>;
  readonly getConnection: (connectionId: string) => ServerProviderConnection;
}

export function dedupeStrings(items: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const trimmed = item.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

export function isSameActiveProvider(
  a: ResolvedPlatformProvider | null,
  b: ResolvedPlatformProvider | null,
): boolean {
  if (a === b) {
    return true;
  }
  if (a === null || b === null) {
    return false;
  }
  return (
    a.connectionId === b.connectionId &&
    a.connectionName === b.connectionName &&
    a.presetId === b.presetId &&
    a.provider === b.provider &&
    a.model === b.model &&
    a.baseUrl === b.baseUrl &&
    a.apiKey === b.apiKey
  );
}

export function resolveProvidersDataDir(config: ServerConfig): string | null {
  if (config.providersDataDir !== undefined) {
    return path.resolve(config.providersDataDir);
  }
  if (config.decksDbPath === ':memory:') {
    return null;
  }
  return path.resolve(path.dirname(config.decksDbPath), 'providers');
}

export function buildServerProviderSecurity(config: ServerConfig): ProviderSecurityConfig {
  const isLocalDirectServer = config.trustProxyHops === 0 && isLoopbackIp(config.host);
  return {
    allowLocalOllama:
      config.allowLocalOllama || config.allowLocalLlmProviders || isLocalDirectServer,
    allowLocalProviders: config.allowLocalLlmProviders || isLocalDirectServer,
    allowCustomBaseUrl: config.allowCustomLlmBaseUrl || isLocalDirectServer,
  };
}

export function hasEnvFallbackConfigured(config: ServerConfig): boolean {
  if (config.llmApiKey !== undefined) {
    return true;
  }
  if (
    config.llmProvider === 'openai_compat' &&
    config.llmBaseUrl !== undefined &&
    ((config.allowLocalOllama && ALLOWED_LOCAL_OLLAMA_URLS.has(config.llmBaseUrl)) ||
      (config.allowLocalLlmProviders && isLocalLoopbackUrl(config.llmBaseUrl)))
  ) {
    return true;
  }
  return false;
}

export function mapCredentialError(err: unknown): ProviderServiceError {
  if (err instanceof ProviderServiceError) {
    return err;
  }
  if (err instanceof CredentialStoreError) {
    return new ProviderServiceError(503, err.code, err.message);
  }
  return new ProviderServiceError(
    503,
    'CREDENTIAL_BACKEND_UNAVAILABLE',
    'Credential storage operation failed.',
  );
}
