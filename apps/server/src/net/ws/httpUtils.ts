import type { IncomingMessage, ServerResponse } from 'node:http';
import { redactSecrets } from '@monkeys-law/compiler';
import { ApiErrorResponseSchema } from '@monkeys-law/shared';

export const DEFAULT_JSON_MAX_BODY_BYTES = 16 * 1024;
export const BYOK_CONFIG_MUTATIONS_PER_MINUTE = 30;
export const ONE_MINUTE_MS = 60_000;

export class BodyReadError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'BodyReadError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Streams an HTTP request body while enforcing a hard byte ceiling on incoming chunks
 * (NEVER trusting `Content-Length`). Rejects with HTTP 413 as soon as cumulative bytes
 * exceed `maxBytes`.
 */
export async function readBoundedTextBody(req: IncomingMessage, maxBytes: number): Promise<string> {
  const declared = req.headers['content-length'];
  if (typeof declared === 'string') {
    const parsed = Number(declared);
    if (Number.isFinite(parsed) && parsed > maxBytes) {
      throw new BodyReadError(
        413,
        'PAYLOAD_TOO_LARGE',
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

    const fail = (err: BodyReadError): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      // Pause stream to stop buffering further bytes while allowing HTTP 413 response to flush cleanly
      req.pause();
      reject(err);
    };

    const onData = (chunk: Buffer | string): void => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      totalBytes += buf.byteLength;
      if (totalBytes > maxBytes) {
        fail(
          new BodyReadError(
            413,
            'PAYLOAD_TOO_LARGE',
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
      fail(new BodyReadError(400, 'BAD_REQUEST', redactSecrets(err.message)));
    };

    const onAborted = (): void => {
      fail(new BodyReadError(400, 'REQUEST_ABORTED', 'Request aborted before completion.'));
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
    throw new BodyReadError(400, 'INVALID_JSON', 'Request body must be valid JSON.');
  }
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    throw new BodyReadError(400, 'INVALID_JSON', 'Request body contains malformed JSON.');
  }
}

export function sendJson(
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
  sendJson(res, status, safePayload, {
    'cache-control': 'no-store',
    ...extraHeaders,
  });
}

export function parseBearerToken(headerValue: string | string[] | undefined): string | null {
  const raw = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (typeof raw !== 'string') {
    return null;
  }
  const match = /^Bearer\s+([^\s]+)\s*$/i.exec(raw.trim());
  return match?.[1] ? match[1] : null;
}

export function safeDecodePathSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

export function createKeyedSlidingWindowLimiter(
  limit: number,
  windowMs: number,
  nowMs: () => number,
): (key: string) => boolean {
  const timestamps = new Map<string, number[]>();
  return (key: string): boolean => {
    const now = nowMs();
    const cutoff = now - windowMs;
    for (const [bucketKey, list] of timestamps) {
      let keepIdx = 0;
      while (keepIdx < list.length && (list[keepIdx] ?? 0) <= cutoff) {
        keepIdx += 1;
      }
      if (keepIdx >= list.length) {
        timestamps.delete(bucketKey);
      } else if (keepIdx > 0) {
        list.splice(0, keepIdx);
      }
    }
    const list = timestamps.get(key) ?? [];
    if (list.length >= limit) {
      return false;
    }
    list.push(now);
    timestamps.set(key, list);
    return true;
  };
}
