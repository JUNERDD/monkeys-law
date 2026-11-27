import type { IncomingMessage, ServerResponse } from 'node:http';
import { redactSecrets } from '@monkeys-law/compiler';
import { ANTHROPIC_OAUTH_TOKEN_ERROR, ApiErrorResponseSchema } from '@monkeys-law/shared';
import { ProviderServiceError } from '../providerService.js';

// ---------------------------------------------------------------------------
// HTTP Body Parsing, Response Formatting, Error Mapping & Minute Rate Limiter
// ---------------------------------------------------------------------------

export const ADMIN_JSON_MAX_BODY_BYTES = 32 * 1024;
export const MAX_VERIFY_REFRESH_PER_MINUTE = 10;

const ONE_MINUTE_MS = 60_000;

export class RouteBodyReadError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'RouteBodyReadError';
    this.status = status;
    this.code = code;
  }
}

export function safeDecodePathSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

export async function readBoundedTextBody(req: IncomingMessage, maxBytes: number): Promise<string> {
  const declared = req.headers['content-length'];
  if (typeof declared === 'string') {
    const parsed = Number(declared);
    if (Number.isFinite(parsed) && parsed > maxBytes) {
      throw new RouteBodyReadError(
        413,
        'BODY_TOO_LARGE',
        `Request body exceeds ${maxBytes} byte limit.`,
      );
    }
  }

  return await new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const cleanup = (): void => {
      req.removeListener('data', onData);
      req.removeListener('end', onEnd);
      req.removeListener('error', onError);
      req.removeListener('aborted', onAborted);
    };

    const fail = (err: RouteBodyReadError): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      req.pause();
      reject(err);
    };

    const onData = (chunk: Buffer | string): void => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      totalBytes += buf.byteLength;
      if (totalBytes > maxBytes) {
        fail(
          new RouteBodyReadError(
            413,
            'BODY_TOO_LARGE',
            `Request body exceeds ${maxBytes} byte limit.`,
          ),
        );
        return;
      }
      chunks.push(buf);
    };

    const onEnd = (): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve(Buffer.concat(chunks, totalBytes).toString('utf8'));
    };

    const onError = (err: Error): void => {
      fail(new RouteBodyReadError(400, 'INVALID_REQUEST', redactSecrets(err.message)));
    };

    const onAborted = (): void => {
      fail(new RouteBodyReadError(400, 'INVALID_REQUEST', 'Request aborted before completion.'));
    };

    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
    req.on('aborted', onAborted);
  });
}

export async function readBoundedJsonBody(
  req: IncomingMessage,
  maxBytes: number,
  allowEmptyObject = false,
): Promise<unknown> {
  const rawText = await readBoundedTextBody(req, maxBytes);
  const trimmed = rawText.trim();
  if (trimmed.length === 0) {
    if (allowEmptyObject) {
      return {};
    }
    throw new RouteBodyReadError(400, 'INVALID_REQUEST', 'Request body must be valid JSON.');
  }
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    throw new RouteBodyReadError(400, 'INVALID_REQUEST', 'Request body contains malformed JSON.');
  }
}

export function sendNoStoreJson(
  res: ServerResponse,
  status: number,
  payload: unknown,
  extraHeaders: Record<string, string> = {},
): void {
  if (res.writableEnded || res.destroyed) {
    return;
  }
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body, 'utf8'),
    'x-content-type-options': 'nosniff',
    'cache-control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

export function sendApiError(
  res: ServerResponse,
  status: number,
  code: string,
  message: string,
  extraHeaders: Record<string, string> = {},
): void {
  const safePayload = ApiErrorResponseSchema.parse({
    error: {
      code: code.slice(0, 64),
      message: redactSecrets(message).slice(0, 256),
    },
  });
  sendNoStoreJson(res, status, safePayload, extraHeaders);
}

export function sendZodValidationError(
  res: ServerResponse,
  issues: readonly { readonly message: string }[],
  fallbackMessage: string,
): void {
  const oauthIssue = issues.find((i) => i.message === ANTHROPIC_OAUTH_TOKEN_ERROR);
  if (oauthIssue) {
    sendApiError(res, 400, 'ANTHROPIC_OAUTH_TOKEN_FORBIDDEN', ANTHROPIC_OAUTH_TOKEN_ERROR);
    return;
  }
  sendApiError(res, 400, 'INVALID_REQUEST', issues[0]?.message ?? fallbackMessage);
}

export function handleProviderRouteError(res: ServerResponse, err: unknown): void {
  if (err instanceof ProviderServiceError) {
    sendApiError(res, err.status, err.code, err.message);
    return;
  }
  if (err instanceof RouteBodyReadError) {
    sendApiError(
      res,
      err.status,
      err.code,
      err.message,
      err.status === 413 ? { connection: 'close' } : {},
    );
    return;
  }
  sendApiError(res, 500, 'INTERNAL_ERROR', 'Internal provider management error.');
}

export class SlidingMinuteRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly limit: number;
  private readonly nowMs: () => number;

  constructor(limit: number, nowMs: () => number) {
    this.limit = limit;
    this.nowMs = nowMs;
  }

  tryConsume(key: string): boolean {
    const now = this.nowMs();
    const cutoff = now - ONE_MINUTE_MS;
    for (const [bucketKey, timestamps] of this.buckets) {
      let keepIdx = 0;
      while (keepIdx < timestamps.length && (timestamps[keepIdx] ?? 0) <= cutoff) {
        keepIdx += 1;
      }
      if (keepIdx >= timestamps.length) {
        this.buckets.delete(bucketKey);
      } else if (keepIdx > 0) {
        timestamps.splice(0, keepIdx);
      }
    }

    const list = this.buckets.get(key) ?? [];
    if (list.length >= this.limit) {
      return false;
    }
    list.push(now);
    this.buckets.set(key, list);
    return true;
  }
}
