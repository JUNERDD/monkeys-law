import {
  ANTHROPIC_OAUTH_TOKEN_ERROR,
  isAnthropicOAuthToken,
  isPrintableAsciiKey,
  resolveProviderDefaultModel,
  type DiscoveredModel,
  type LlmProvider,
} from '@monkeys-law/shared';
import {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENAI_COMPAT_MODEL,
  ProviderRequestError,
  redactSecrets,
  type ProviderSecurityConfig,
  type TransportFetchFn,
  type ValidatedProviderEndpoint,
} from '../providers.js';

// ---------------------------------------------------------------------------
// Constants & Types
// ---------------------------------------------------------------------------

export const VERIFY_PROVIDER_TIMEOUT_MS = 12_000;
export const DISCOVER_MODELS_TIMEOUT_MS = 10_000;
export const DISCOVER_MODELS_MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
export const DISCOVER_MODELS_MAX_COUNT = 200;

export interface VerifyProviderConnectionParams {
  readonly provider: LlmProvider;
  readonly apiKey: string;
  readonly model?: string;
  readonly baseUrl?: string;
  readonly presetId?: string;
  readonly security?: ProviderSecurityConfig;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
  readonly fetchImpl?: TransportFetchFn;
}

export interface VerifyProviderConnectionResult {
  readonly ok: boolean;
  readonly model: string;
  readonly latencyMs: number;
  readonly errorCode?: string;
  readonly message?: string;
  readonly httpStatus?: number;
}

export interface DiscoverProviderModelsParams {
  readonly provider: LlmProvider;
  readonly apiKey: string;
  readonly baseUrl?: string;
  readonly security?: ProviderSecurityConfig;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
  readonly fetchImpl?: TransportFetchFn;
}

export interface DiscoverProviderModelsResult {
  readonly ok: boolean;
  readonly models: readonly DiscoveredModel[];
  readonly errorCode?: string;
  readonly message?: string;
  readonly httpStatus?: number;
}

// ---------------------------------------------------------------------------
// Shared Provider Operations Helpers
// ---------------------------------------------------------------------------

export function isDefaultOfficialBaseUrl(provider: LlmProvider, baseUrl?: string): boolean {
  if (baseUrl === undefined) {
    return true;
  }
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (provider === 'gemini') {
    return trimmed.length === 0;
  }
  if (provider === 'anthropic') {
    return (
      trimmed === 'https://api.anthropic.com' ||
      trimmed === 'https://api.anthropic.com/v1' ||
      trimmed === 'https://api.anthropic.com/v1/messages'
    );
  }
  return (
    trimmed === 'https://api.openai.com/v1' ||
    trimmed === 'https://api.openai.com/v1/chat/completions'
  );
}

export function resolveDefaultModel(
  provider: LlmProvider,
  baseUrl?: string,
  model?: string,
  presetId?: string,
): string | null {
  if (model !== undefined && model.trim().length > 0) {
    return model.trim();
  }
  const catalogDefault = resolveProviderDefaultModel({ provider, presetId, baseUrl });
  if (catalogDefault !== undefined) {
    return catalogDefault;
  }
  if (!isDefaultOfficialBaseUrl(provider, baseUrl)) {
    return null;
  }
  if (provider === 'gemini') {
    return DEFAULT_GEMINI_MODEL;
  }
  if (provider === 'anthropic') {
    return DEFAULT_ANTHROPIC_MODEL;
  }
  return DEFAULT_OPENAI_COMPAT_MODEL;
}

export function validateProviderOpApiKey(
  provider: LlmProvider,
  apiKey: string,
  endpoint: ValidatedProviderEndpoint,
): { readonly errorCode: string; readonly message: string } | null {
  if (provider === 'anthropic' && isAnthropicOAuthToken(apiKey)) {
    return {
      errorCode: 'ANTHROPIC_OAUTH_TOKEN_FORBIDDEN',
      message: ANTHROPIC_OAUTH_TOKEN_ERROR,
    };
  }
  const requiresApiKey = provider !== 'openai_compat' || !endpoint.isLocalEndpoint;
  if (requiresApiKey && !isPrintableAsciiKey(apiKey)) {
    return {
      errorCode: 'INVALID_CONFIG',
      message: 'API key must be non-empty printable ASCII (1..512 chars)',
    };
  }
  if (apiKey.length > 0 && !isPrintableAsciiKey(apiKey)) {
    return {
      errorCode: 'INVALID_CONFIG',
      message: 'API key must be printable ASCII (1..512 chars)',
    };
  }
  return null;
}

export function mapProviderOpError(
  err: unknown,
  secrets: readonly string[],
): { readonly errorCode: string; readonly message: string; readonly httpStatus?: number } {
  if (err instanceof ProviderRequestError) {
    return {
      errorCode: err.kind,
      message: redactSecrets(err.message, secrets),
      ...(err.httpStatus !== undefined ? { httpStatus: err.httpStatus } : {}),
    };
  }
  const raw = err instanceof Error ? err.message : String(err);
  return {
    errorCode: 'NETWORK_ERROR',
    message: redactSecrets(raw, secrets),
  };
}
