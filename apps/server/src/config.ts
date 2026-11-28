import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_BYOK_MATCH_COMPILE_CAP,
  DEFAULT_PLATFORM_DAILY_COMPILE_CAP,
  DEFAULT_PLATFORM_DAILY_COMPILES_PER_IP,
  IDLE_ROOM_GC_SEC,
  MAX_BYOK_MATCH_COMPILE_CAP,
  OPENCODE_API_KEY_ENV,
  clamp,
  isAnthropicOAuthToken,
  isPrintableAsciiKey,
  isValidModelId,
  type LlmProvider,
} from '@monkeys-law/shared';
import { parseTrustProxy } from './config/networkContext.js';
import { resolveOpenCodeEnvSelection } from './config/opencodeEnv.js';

export {
  extractClientNetworkContext,
  isLoopbackIp,
  normalizeIpAddress,
  parseTrustProxy,
  type ClientNetworkContext,
} from './config/networkContext.js';

// ---------------------------------------------------------------------------
// Server Configuration & Environment Validation
// ---------------------------------------------------------------------------

export const CREDENTIAL_BACKEND_MODES = ['auto', 'keyring', 'encrypted-file', 'memory'] as const;
export type CredentialBackendMode = (typeof CREDENTIAL_BACKEND_MODES)[number];

export const DEFAULT_WS_MAX_CONNECTIONS = 128;
export const DEFAULT_WS_MAX_CONNECTIONS_PER_IP = 16;
export const DEFAULT_WS_UNJOINED_TIMEOUT_MS = 15_000;
export const DEFAULT_WS_HEARTBEAT_INTERVAL_MS = 15_000;

export interface ServerConfig {
  readonly host: string;
  readonly port: number;
  readonly llmProvider: LlmProvider;
  readonly llmModel: string | undefined;
  readonly llmBaseUrl: string | undefined;
  readonly llmApiKey: string | undefined;
  readonly platformDailyCompilesPerIp: number;
  readonly platformDailyCompileCap: number;
  readonly byokMatchCompileCap: number;
  readonly trustProxyHops: number;
  readonly allowLocalOllama: boolean;
  readonly allowLocalLlmProviders: boolean;
  readonly allowCustomLlmBaseUrl: boolean;
  readonly decksDbPath: string;
  readonly providersDataDir: string | undefined;
  readonly providerAdminToken: string | undefined;
  readonly credentialBackendMode: CredentialBackendMode;
  readonly providerMasterKey: string | undefined;
  readonly staticWebDir: string;
  readonly staticCorsOrigin?: string | undefined;
  readonly compileWorkerCount: number;
  readonly idleRoomGcMs: number;
  readonly unjoinedRoomGcMs: number;
  readonly wsMaxConnections: number;
  readonly wsMaxConnectionsPerIp: number;
  readonly wsUnjoinedTimeoutMs: number;
  readonly wsHeartbeatIntervalMs: number;
}

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const SERVER_PKG_ROOT = path.resolve(THIS_DIR, '..');
const DEFAULT_DECKS_DB_PATH = path.resolve(SERVER_PKG_ROOT, 'data', 'decks.sqlite');
const DEFAULT_STATIC_WEB_DIR = path.resolve(SERVER_PKG_ROOT, '..', 'web', 'dist');

function parseBoolEnv(raw: string | undefined, defaultValue: boolean): boolean {
  if (raw === undefined) {
    return defaultValue;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') {
    return true;
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'no' || normalized === '') {
    return false;
  }
  return defaultValue;
}

function parsePositiveIntEnv(raw: string | undefined, defaultValue: number): number {
  if (raw === undefined || raw.trim() === '') {
    return defaultValue;
  }
  if (!/^\d+$/.test(raw.trim())) {
    return defaultValue;
  }
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : defaultValue;
}

function parseNonNegativeIntEnv(raw: string | undefined, defaultValue: number): number {
  if (raw === undefined || raw.trim() === '') {
    return defaultValue;
  }
  if (!/^\d+$/.test(raw.trim())) {
    return defaultValue;
  }
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : defaultValue;
}

function normalizeBoundedInt(
  value: number | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const resolved = value !== undefined && Number.isFinite(value) ? Math.trunc(value) : fallback;
  return clamp(resolved, min, max);
}

function parseProviderEnv(raw: string | undefined): LlmProvider {
  const normalized = raw?.trim().toLowerCase();
  if (normalized === 'openai_compat') {
    return 'openai_compat';
  }
  if (normalized === 'anthropic') {
    return 'anthropic';
  }
  return 'gemini';
}

export function parseCredentialBackendMode(raw: string | undefined): CredentialBackendMode {
  const normalized = raw?.trim().toLowerCase();
  if (
    normalized === 'auto' ||
    normalized === 'keyring' ||
    normalized === 'encrypted-file' ||
    normalized === 'memory'
  ) {
    return normalized;
  }
  return 'auto';
}

function parseOptionalStringEnv(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Reads and validates server configuration from environment variables with optional overrides.
 */
export function loadServerConfig(
  env: Record<string, string | undefined> = process.env,
  overrides: Partial<ServerConfig> = {},
): ServerConfig {
  const rawLlmApiKey = env['LLM_API_KEY']?.trim();
  const rawOpenCodeApiKey = env[OPENCODE_API_KEY_ENV]?.trim();
  const envBaseUrl = parseOptionalStringEnv(env['LLM_BASE_URL']);
  const rawModel = env['LLM_MODEL']?.trim();
  // OpenCode (pi-ai `opencode` / `opencode-go`) may be selected by LLM_PROVIDER, an OpenCode
  // LLM_BASE_URL, or OPENCODE_API_KEY alone; it then fills protocol, endpoint, and default model.
  const openCode = resolveOpenCodeEnvSelection({
    rawProvider: env['LLM_PROVIDER'],
    baseUrl: envBaseUrl,
    hasLlmApiKey: Boolean(rawLlmApiKey),
    hasOpenCodeApiKey: Boolean(rawOpenCodeApiKey),
  });

  let llmProvider: LlmProvider;
  let llmModel: string | undefined;
  let llmBaseUrl: string | undefined;
  let llmApiKey: string | undefined;

  switch (openCode.kind) {
    case 'selected': {
      llmProvider = openCode.provider;
      llmBaseUrl = openCode.baseUrl;
      // A Gemini model id left over from the Gemini defaults must not shadow the OpenCode default.
      llmModel =
        rawModel && isValidModelId(rawModel, llmProvider) && !/^gemini/i.test(rawModel)
          ? rawModel
          : openCode.defaultModel;
      // LLM_API_KEY always wins; OPENCODE_API_KEY is only ever sent to an OpenCode endpoint.
      const rawApiKey = rawLlmApiKey || rawOpenCodeApiKey;
      llmApiKey =
        rawApiKey &&
        isPrintableAsciiKey(rawApiKey) &&
        !(llmProvider === 'anthropic' && isAnthropicOAuthToken(rawApiKey))
          ? rawApiKey
          : undefined;
      break;
    }
    case 'misconfigured': {
      // An explicit OpenCode provider with a foreign LLM_BASE_URL is a misconfiguration: never
      // fall back to gemini, which would send the operator's key to Google. Disable platform LLM.
      console.warn(
        `[config] LLM_PROVIDER=${openCode.providerAlias} requires an OpenCode LLM_BASE_URL (got "${openCode.baseUrl}"); platform LLM disabled.`,
      );
      llmProvider = parseProviderEnv(env['LLM_PROVIDER']);
      llmBaseUrl = envBaseUrl;
      llmModel = rawModel && isValidModelId(rawModel, llmProvider) ? rawModel : undefined;
      llmApiKey = undefined;
      break;
    }
    case 'none': {
      llmProvider = parseProviderEnv(env['LLM_PROVIDER']);
      llmBaseUrl = envBaseUrl;
      llmModel = rawModel && isValidModelId(rawModel, llmProvider) ? rawModel : undefined;
      llmApiKey =
        rawLlmApiKey &&
        isPrintableAsciiKey(rawLlmApiKey) &&
        !(llmProvider === 'anthropic' && isAnthropicOAuthToken(rawLlmApiKey))
          ? rawLlmApiKey
          : undefined;
      break;
    }
  }

  const providersDataDir = parseOptionalStringEnv(env['PROVIDERS_DATA_DIR']);
  const providerAdminToken = parseOptionalStringEnv(env['PROVIDER_ADMIN_TOKEN']);
  const providerMasterKey = parseOptionalStringEnv(env['PROVIDER_MASTER_KEY']);

  const rawByokCap = parsePositiveIntEnv(
    env['BYOK_MATCH_COMPILE_CAP'],
    DEFAULT_BYOK_MATCH_COMPILE_CAP,
  );
  const byokMatchCompileCap = clamp(rawByokCap, 1, MAX_BYOK_MATCH_COMPILE_CAP);

  const rawWorkerCount = parsePositiveIntEnv(env['COMPILE_WORKER_COUNT'], 1);
  const compileWorkerCount = clamp(rawWorkerCount, 1, 2);

  const base: ServerConfig = {
    host: env['HOST']?.trim() || '127.0.0.1',
    port: parsePositiveIntEnv(env['PORT'], 3001),
    llmProvider,
    llmModel,
    llmBaseUrl,
    llmApiKey,
    platformDailyCompilesPerIp: parsePositiveIntEnv(
      env['PLATFORM_DAILY_COMPILES_PER_IP'],
      DEFAULT_PLATFORM_DAILY_COMPILES_PER_IP,
    ),
    platformDailyCompileCap: parsePositiveIntEnv(
      env['PLATFORM_DAILY_COMPILE_CAP'],
      DEFAULT_PLATFORM_DAILY_COMPILE_CAP,
    ),
    byokMatchCompileCap,
    trustProxyHops: parseTrustProxy(env['TRUST_PROXY']),
    allowLocalOllama: parseBoolEnv(env['ALLOW_LOCAL_OLLAMA'], false),
    allowLocalLlmProviders: parseBoolEnv(env['ALLOW_LOCAL_LLM_PROVIDERS'], false),
    allowCustomLlmBaseUrl: parseBoolEnv(env['ALLOW_CUSTOM_LLM_BASE_URL'], false),
    decksDbPath: env['DECKS_DB_PATH']?.trim() || DEFAULT_DECKS_DB_PATH,
    providersDataDir,
    providerAdminToken,
    credentialBackendMode: parseCredentialBackendMode(
      env['MONKEYS_LAW_CREDENTIAL_BACKEND'] ?? env['VIBE_ARENA_CREDENTIAL_BACKEND'],
    ),
    providerMasterKey,
    staticWebDir: env['STATIC_WEB_DIR']?.trim() || DEFAULT_STATIC_WEB_DIR,
    staticCorsOrigin: parseOptionalStringEnv(env['STATIC_CORS_ORIGIN']),
    compileWorkerCount,
    idleRoomGcMs: IDLE_ROOM_GC_SEC * 1000,
    unjoinedRoomGcMs: parsePositiveIntEnv(env['UNJOINED_ROOM_GC_MS'], 15_000),
    wsMaxConnections: clamp(
      parsePositiveIntEnv(env['WS_MAX_CONNECTIONS'], DEFAULT_WS_MAX_CONNECTIONS),
      1,
      4096,
    ),
    wsMaxConnectionsPerIp: clamp(
      parsePositiveIntEnv(env['WS_MAX_CONNECTIONS_PER_IP'], DEFAULT_WS_MAX_CONNECTIONS_PER_IP),
      1,
      1024,
    ),
    wsUnjoinedTimeoutMs: parseNonNegativeIntEnv(
      env['WS_UNJOINED_TIMEOUT_MS'],
      DEFAULT_WS_UNJOINED_TIMEOUT_MS,
    ),
    wsHeartbeatIntervalMs: parseNonNegativeIntEnv(
      env['WS_HEARTBEAT_INTERVAL_MS'],
      DEFAULT_WS_HEARTBEAT_INTERVAL_MS,
    ),
  };

  return {
    ...base,
    ...overrides,
    byokMatchCompileCap: clamp(
      overrides.byokMatchCompileCap ?? base.byokMatchCompileCap,
      1,
      MAX_BYOK_MATCH_COMPILE_CAP,
    ),
    trustProxyHops: parseTrustProxy(overrides.trustProxyHops ?? base.trustProxyHops),
    compileWorkerCount: clamp(overrides.compileWorkerCount ?? base.compileWorkerCount, 1, 2),
    wsMaxConnections: normalizeBoundedInt(
      overrides.wsMaxConnections,
      base.wsMaxConnections,
      1,
      4096,
    ),
    wsMaxConnectionsPerIp: normalizeBoundedInt(
      overrides.wsMaxConnectionsPerIp,
      base.wsMaxConnectionsPerIp,
      1,
      1024,
    ),
    wsUnjoinedTimeoutMs: normalizeBoundedInt(
      overrides.wsUnjoinedTimeoutMs,
      base.wsUnjoinedTimeoutMs,
      0,
      300_000,
    ),
    wsHeartbeatIntervalMs: normalizeBoundedInt(
      overrides.wsHeartbeatIntervalMs,
      base.wsHeartbeatIntervalMs,
      0,
      300_000,
    ),
  };
}
