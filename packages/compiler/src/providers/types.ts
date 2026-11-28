import type dns from 'node:dns';
import {
  FAIRNESS_MODES,
  MOD_CATEGORIES,
  MOD_CODE_MAX_LEN,
  MOD_CODE_MIN_LEN,
  MOD_NOTE_MAX_LEN,
  MOD_NOTE_MIN_LEN,
  MOD_TITLE_MAX_LEN,
  MOD_TITLE_MIN_LEN,
  type LlmProvider,
} from '@monkeys-law/shared';
import type { RequestInit as UndiciRequestInit, Response as UndiciResponse } from 'undici';

// ---------------------------------------------------------------------------
// Provider Constants & JSON Schema
// ---------------------------------------------------------------------------

export const GEMINI_API_ORIGIN = 'https://generativelanguage.googleapis.com';
export const GEMINI_INTERACTIONS_PATH = '/v1/interactions';
export const GEMINI_INTERACTIONS_BETA_PATH = '/v1beta/interactions';
export type GeminiApiVersion = 'v1' | 'v1beta';
export const GEMINI_API_REVISION = '2026-05-20';
export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const GEMINI_BANTER_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_APEX_FORGE_MODEL = 'gemini-4-neon';
export const DEFAULT_OPENAI_COMPAT_MODEL = 'gpt-4.1-mini';
export const DEFAULT_OPENAI_COMPAT_BASE_URL = 'https://api.openai.com/v1/chat/completions';
export const DEFAULT_ANTHROPIC_BASE_URL = 'https://api.anthropic.com';
export const DEFAULT_ANTHROPIC_MODEL = 'claude-haiku-4-5';
export const ANTHROPIC_API_VERSION = '2023-06-01';

export const ALLOWED_LOCAL_OLLAMA_URLS = new Set<string>([
  'http://127.0.0.1:11434/v1/chat/completions',
  'http://localhost:11434/v1/chat/completions',
]);

/**
 * Exact JSON Schema passed to Gemini Interactions API top-level `response_format`
 * to enforce schema-constrained `CompiledMod` output on Attempt 1.
 */
export const COMPILED_MOD_JSON_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      minLength: MOD_TITLE_MIN_LEN,
      maxLength: MOD_TITLE_MAX_LEN,
    },
    titleZh: {
      type: 'string',
      minLength: MOD_TITLE_MIN_LEN,
      maxLength: MOD_TITLE_MAX_LEN,
    },
    monkeyPawNote: {
      type: 'string',
      minLength: MOD_NOTE_MIN_LEN,
      maxLength: MOD_NOTE_MAX_LEN,
    },
    monkeyPawNoteZh: {
      type: 'string',
      minLength: MOD_NOTE_MIN_LEN,
      maxLength: MOD_NOTE_MAX_LEN,
    },
    category: {
      type: 'string',
      enum: [...MOD_CATEGORIES],
    },
    iconEmoji: {
      type: 'string',
      minLength: 1,
      maxLength: 16,
    },
    fairnessMode: {
      type: 'string',
      enum: [...FAIRNESS_MODES],
    },
    code: {
      type: 'string',
      minLength: MOD_CODE_MIN_LEN,
      maxLength: MOD_CODE_MAX_LEN,
    },
  },
  required: [
    'title',
    'titleZh',
    'monkeyPawNote',
    'monkeyPawNoteZh',
    'category',
    'iconEmoji',
    'fairnessMode',
    'code',
  ],
  additionalProperties: false,
} as const;

// ---------------------------------------------------------------------------
// Error & Redaction Types
// ---------------------------------------------------------------------------

export type ProviderErrorKind =
  | 'INVALID_CONFIG'
  | 'SSRF_BLOCKED'
  | 'HTTP_ERROR'
  | 'REDIRECT_BLOCKED'
  | 'RESPONSE_TOO_LARGE'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'NETWORK_ERROR'
  | 'INVALID_RESPONSE_JSON';

export interface ProviderRequestErrorOptions {
  readonly kind: ProviderErrorKind;
  readonly message: string;
  readonly httpStatus?: number;
  readonly provider?: LlmProvider;
  readonly secretsToRedact?: readonly string[];
}

/**
 * Redacts full URLs, auth headers, query keys, and explicit API key strings so no
 * secret or raw upstream error payload can ever leak into logs, error messages, or broadcasts.
 */
export function redactSecrets(text: string, secrets?: readonly string[]): string {
  let out = text;

  if (secrets) {
    for (const secret of secrets) {
      if (secret.length === 0) {
        continue;
      }
      out = out.split(secret).join('[REDACTED]');
      const encoded = encodeURIComponent(secret);
      if (encoded !== secret) {
        out = out.split(encoded).join('[REDACTED]');
      }
    }
  }

  out = out
    .replace(/https?:\/\/[^\s"'<>)\]]+/gi, '[REDACTED_URL]')
    .replace(/(authorization\s*[:=]\s*)(?:bearer\s+)?[^\s,;'"}\]]+/gi, '$1[REDACTED]')
    .replace(/(x-goog-api-key\s*[:=]\s*)[^\s,;'"}\]]+/gi, '$1[REDACTED]')
    .replace(/(x-api-key\s*[:=]\s*)[^\s,;'"}\]]+/gi, '$1[REDACTED]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{4,}/gi, 'Bearer [REDACTED]')
    .replace(/\bsk-ant-[A-Za-z0-9_-]{8,}/g, '[REDACTED]')
    .replace(/\bsk-[A-Za-z0-9_-]{12,}/g, '[REDACTED]')
    .replace(/\bAIza[0-9A-Za-z_-]{16,}/g, '[REDACTED]')
    .replace(/([?&](?:key|api_key|apikey|token)=)[^&\s"'<>]+/gi, '$1[REDACTED]');

  return out;
}

export class ProviderRequestError extends Error {
  readonly kind: ProviderErrorKind;
  readonly httpStatus: number | undefined;
  readonly provider: LlmProvider | undefined;
  /**
   * True ONLY when the provider returned HTTP 200 OK and the body failed JSON/envelope parsing.
   * Non-200 HTTP errors (401/403/429/5xx), network errors, timeouts, SSRF blocks, aborts, and
   * oversized responses are NEVER eligible for self-heal Attempt 2.
   */
  readonly selfHealEligible: boolean;

  constructor(options: ProviderRequestErrorOptions) {
    const cleanMessage = redactSecrets(options.message, options.secretsToRedact);
    super(cleanMessage);
    this.name = 'ProviderRequestError';
    this.kind = options.kind;
    this.httpStatus = options.httpStatus;
    this.provider = options.provider;
    this.selfHealEligible = options.kind === 'INVALID_RESPONSE_JSON' && options.httpStatus === 200;
  }
}

// ---------------------------------------------------------------------------
// Transport, DNS & Adapter Contracts
// ---------------------------------------------------------------------------

export type DnsLookupCallback = (
  err: NodeJS.ErrnoException | null,
  address: string | dns.LookupAddress[],
  family?: number,
) => void;

export type DnsLookupFn = (
  hostname: string,
  options: dns.LookupOptions | number | DnsLookupCallback,
  callback?: DnsLookupCallback,
) => void;

export interface ProviderSecurityConfig {
  readonly allowLocalOllama?: boolean;
  readonly allowLocalProviders?: boolean;
  readonly allowCustomBaseUrl?: boolean;
  readonly maxResponseBytes?: number;
  readonly defaultTimeoutMs?: number;
  /** Optional custom base DNS lookup (defaults to `dns.lookup`) for deterministic SSRF tests. */
  readonly dnsLookup?: DnsLookupFn;
}

export type TransportFetchFn = (url: string, init: UndiciRequestInit) => Promise<UndiciResponse>;

export type LlmTaskTier = 'banter' | 'narrative' | 'forge' | 'apex_forge';

export interface LlmCompileRequest {
  readonly systemPrompt: string;
  readonly userPrompt: string;
  readonly timeoutMs: number;
  readonly signal?: AbortSignal;
  readonly maxOutputTokens?: number;
  /** Optional task-tier hint enabling Gemini 4 fast/apex model routing on default model configs. */
  readonly taskTier?: LlmTaskTier;
  /** Optional JSON Schema override for structured non-mod outputs (defaults to COMPILED_MOD_JSON_SCHEMA). */
  readonly responseJsonSchema?: Record<string, unknown>;
  /** Optional compile-scoped session ID shared across Attempt 1 and Attempt 2 retries. */
  readonly sessionId?: string | undefined;
}

export interface LlmProviderResponse {
  readonly httpStatus: 200;
  readonly rawText: string;
  readonly parsedJson?: unknown;
}

export interface LlmProviderAdapter {
  readonly provider: LlmProvider;
  readonly model: string;
  generateJson(request: LlmCompileRequest): Promise<LlmProviderResponse>;
}

export interface ProviderAdapterConfig {
  readonly provider: LlmProvider;
  readonly apiKey: string;
  readonly model?: string;
  readonly baseUrl?: string;
  readonly presetId?: string;
  readonly security?: ProviderSecurityConfig;
  /** Optional fetch implementation override (for deterministic local transport tests). */
  readonly fetchImpl?: TransportFetchFn;
}

export interface ValidatedProviderEndpoint {
  readonly endpointUrl: string;
  readonly host: string;
  readonly isLocalOllama: boolean;
  readonly isLocalEndpoint: boolean;
  readonly isAllowlistedHost: boolean;
}
