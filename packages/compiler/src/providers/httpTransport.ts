import {
  COMPILE_ATTEMPT1_TIMEOUT_MS,
  COMPILE_HTTP_MAX_RESPONSE_BYTES,
  type LlmProvider,
} from '@monkeys-law/shared';
import {
  Agent,
  fetch as undiciFetch,
  type RequestInit as UndiciRequestInit,
  type Response as UndiciResponse,
} from 'undici';
import { DEFAULT_DNS_LOOKUP, createSsrfSafeLookup } from './ssrf.js';
import {
  ProviderRequestError,
  redactSecrets,
  type ProviderSecurityConfig,
  type TransportFetchFn,
  type ValidatedProviderEndpoint,
} from './types.js';

// ---------------------------------------------------------------------------
// Streaming Chunk-Counted Response Body Hard Cap (<= 64 KB)
// ---------------------------------------------------------------------------

/**
 * Streams an HTTP response body while counting cumulative bytes per chunk, NEVER
 * relying on `Content-Length`. Immediately cancels the reader and triggers `onOverflow`
 * (aborting the request) if cumulative bytes exceed `maxBytes`.
 */
export async function readBoundedResponseBody(
  response: Pick<UndiciResponse, 'body' | 'headers'>,
  maxBytes: number = COMPILE_HTTP_MAX_RESPONSE_BYTES,
  options: {
    readonly provider?: LlmProvider;
    readonly onOverflow?: () => void;
    readonly secretsToRedact?: readonly string[];
  } = {},
): Promise<string> {
  // Fast-path reject if declared Content-Length already exceeds cap, while still NEVER trusting small/missing values
  const declaredLen = response.headers.get('content-length');
  if (declaredLen !== null) {
    const parsedLen = Number(declaredLen);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      options.onOverflow?.();
      await response.body?.cancel().catch(() => {});
      throw new ProviderRequestError({
        kind: 'RESPONSE_TOO_LARGE',
        provider: options.provider,
        message: `LLM response exceeded ${maxBytes} byte hard cap`,
        secretsToRedact: options.secretsToRedact,
      });
    }
  }

  if (!response.body) {
    return '';
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (value && value.byteLength > 0) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          options.onOverflow?.();
          await reader.cancel().catch(() => {});
          throw new ProviderRequestError({
            kind: 'RESPONSE_TOO_LARGE',
            provider: options.provider,
            message: `LLM response stream exceeded ${maxBytes} byte hard cap`,
            secretsToRedact: options.secretsToRedact,
          });
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(merged);
}

// ---------------------------------------------------------------------------
// Shared Hardened HTTP Execution Helper
// ---------------------------------------------------------------------------

function findCauseOfType<T>(err: unknown, predicate: (val: unknown) => val is T): T | null {
  let current: unknown = err;
  for (let depth = 0; depth < 6 && current !== undefined && current !== null; depth++) {
    if (predicate(current)) {
      return current;
    }
    if (typeof current === 'object' && 'cause' in current) {
      current = (current as { cause?: unknown }).cause;
    } else {
      break;
    }
  }
  return null;
}

function classifyFetchError(
  err: unknown,
  provider: LlmProvider,
  timedOut: boolean,
  externalAborted: boolean,
  secrets: readonly string[],
): ProviderRequestError {
  const existing = findCauseOfType(
    err,
    (v): v is ProviderRequestError => v instanceof ProviderRequestError,
  );
  if (existing) {
    return existing;
  }

  const rawMsg = err instanceof Error ? err.message : String(err);
  const causeMsg = err instanceof Error && err.cause instanceof Error ? err.cause.message : '';
  const combined = `${rawMsg} ${causeMsg}`;

  if (externalAborted) {
    return new ProviderRequestError({
      kind: 'ABORTED',
      provider,
      message: 'LLM request aborted by caller',
      secretsToRedact: secrets,
    });
  }

  if (timedOut) {
    return new ProviderRequestError({
      kind: 'TIMEOUT',
      provider,
      message: 'LLM request timed out',
      secretsToRedact: secrets,
    });
  }

  if (/ssrf|non-global-unicast|ip literal/i.test(combined)) {
    return new ProviderRequestError({
      kind: 'SSRF_BLOCKED',
      provider,
      message: 'Connection blocked by SSRF policy',
      secretsToRedact: secrets,
    });
  }

  if (/redirect/i.test(combined)) {
    return new ProviderRequestError({
      kind: 'REDIRECT_BLOCKED',
      provider,
      message: 'HTTP redirects are forbidden for LLM requests',
      secretsToRedact: secrets,
    });
  }

  return new ProviderRequestError({
    kind: 'NETWORK_ERROR',
    provider,
    message: `LLM transport error: ${redactSecrets(rawMsg, secrets)}`,
    secretsToRedact: secrets,
  });
}

export interface HardenedHttpRequestParams {
  readonly provider: LlmProvider;
  readonly url: string;
  readonly isLocalEndpoint: boolean;
  readonly method: 'GET' | 'POST';
  readonly headers: Record<string, string>;
  readonly bodyJson?: string;
  readonly timeoutMs: number;
  readonly maxResponseBytes?: number;
  readonly signal?: AbortSignal;
  readonly security: ProviderSecurityConfig;
  readonly secrets: readonly string[];
  readonly fetchImpl?: TransportFetchFn;
}

export async function executeHardenedHttpRequest(
  params: HardenedHttpRequestParams,
): Promise<string> {
  const maxBytes =
    params.maxResponseBytes ?? params.security.maxResponseBytes ?? COMPILE_HTTP_MAX_RESPONSE_BYTES;
  const boundedTimeout =
    params.security.defaultTimeoutMs !== undefined
      ? Math.min(params.timeoutMs, params.security.defaultTimeoutMs)
      : params.timeoutMs;
  const timeoutMs = Math.max(50, boundedTimeout);

  if (params.signal?.aborted) {
    throw new ProviderRequestError({
      kind: 'ABORTED',
      provider: params.provider,
      message: 'LLM request aborted before dispatch',
      secretsToRedact: params.secrets,
    });
  }

  const controller = new AbortController();
  let timedOut = false;
  let externalAborted = false;

  const onExternalAbort = (): void => {
    externalAborted = true;
    controller.abort();
  };
  params.signal?.addEventListener('abort', onExternalAbort, { once: true });

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let agent: Agent | null = null;
  try {
    const init: UndiciRequestInit = {
      method: params.method,
      headers: params.headers,
      ...(params.bodyJson !== undefined ? { body: params.bodyJson } : {}),
      redirect: 'error',
      signal: controller.signal,
    };

    if (!params.fetchImpl) {
      if (!params.isLocalEndpoint) {
        const ssrfLookup = createSsrfSafeLookup(params.security.dnsLookup ?? DEFAULT_DNS_LOOKUP);
        agent = new Agent({
          connect: {
            lookup: ssrfLookup as never,
            timeout: timeoutMs,
          },
          headersTimeout: timeoutMs,
          bodyTimeout: timeoutMs,
          keepAliveTimeout: 500,
          allowH2: false,
        });
        init.dispatcher = agent;
      } else {
        agent = new Agent({
          connect: { timeout: timeoutMs },
          headersTimeout: timeoutMs,
          bodyTimeout: timeoutMs,
          keepAliveTimeout: 500,
          allowH2: false,
        });
        init.dispatcher = agent;
      }
    }

    const doFetch = params.fetchImpl ?? undiciFetch;
    const response = await doFetch(params.url, init);

    // Belt-and-suspenders redirect block in case a custom fetchImpl returns 3xx directly
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel().catch(() => {});
      throw new ProviderRequestError({
        kind: 'REDIRECT_BLOCKED',
        provider: params.provider,
        httpStatus: response.status,
        message: `HTTP ${response.status} redirect is forbidden`,
        secretsToRedact: params.secrets,
      });
    }

    if (response.status !== 200) {
      // NEVER read or echo raw upstream error bodies (prevents 401/403 API key echoes!)
      await response.body?.cancel().catch(() => {});
      throw new ProviderRequestError({
        kind: 'HTTP_ERROR',
        provider: params.provider,
        httpStatus: response.status,
        message: `LLM provider returned HTTP ${response.status}`,
        secretsToRedact: params.secrets,
      });
    }

    return await readBoundedResponseBody(response, maxBytes, {
      provider: params.provider,
      secretsToRedact: params.secrets,
      onOverflow: () => controller.abort(),
    });
  } catch (err: unknown) {
    throw classifyFetchError(err, params.provider, timedOut, externalAborted, params.secrets);
  } finally {
    clearTimeout(timer);
    params.signal?.removeEventListener('abort', onExternalAbort);
    if (agent) {
      await agent.close().catch(() => {});
    }
  }
}

export async function executeHardenedJsonPost(params: {
  readonly provider: LlmProvider;
  readonly endpoint: ValidatedProviderEndpoint;
  readonly headers: Record<string, string>;
  readonly bodyJson: string;
  readonly timeoutMs: number;
  readonly signal?: AbortSignal;
  readonly security: ProviderSecurityConfig;
  readonly secrets: readonly string[];
  readonly fetchImpl?: TransportFetchFn;
}): Promise<string> {
  const compileTimeoutCap = params.security.defaultTimeoutMs ?? COMPILE_ATTEMPT1_TIMEOUT_MS;
  return await executeHardenedHttpRequest({
    provider: params.provider,
    url: params.endpoint.endpointUrl,
    isLocalEndpoint: params.endpoint.isLocalEndpoint,
    method: 'POST',
    headers: params.headers,
    bodyJson: params.bodyJson,
    timeoutMs: Math.min(params.timeoutMs, compileTimeoutCap),
    signal: params.signal,
    security: params.security,
    secrets: params.secrets,
    fetchImpl: params.fetchImpl,
  });
}
