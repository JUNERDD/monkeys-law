import type fs from 'node:fs';
import type { ServerResponse } from 'node:http';
import { sendApiError } from './httpUtils.js';

export interface ByteRange {
  readonly start: number;
  readonly end: number;
  readonly length: number;
}

export type ParsedByteRange =
  | { readonly kind: 'none' }
  | { readonly kind: 'range'; readonly range: ByteRange }
  | { readonly kind: 'unsatisfiable' };

export type EvaluatedRangeOutcome =
  | { readonly kind: 'none' }
  | { readonly kind: 'unsatisfiable'; readonly headers: Record<string, string | number> }
  | {
      readonly kind: 'partial';
      readonly range: ByteRange;
      readonly headers: Record<string, string | number>;
    };

const SINGLE_RANGE_SPEC_RE = /^(\d*)-(\d*)$/;

/**
 * Parses a single HTTP `Range: bytes=...` header against `totalSize`.
 * Rejects multi-part ranges (`bytes=0-1,2-3`), duplicate headers, malformed ranges,
 * unsupported units, and out-of-bounds byte ranges with `{ kind: 'unsatisfiable' }`.
 */
export function parseSingleByteRange(
  rangeHeader: string | string[] | undefined,
  totalSize: number,
): ParsedByteRange {
  if (rangeHeader === undefined) {
    return { kind: 'none' };
  }
  if (Array.isArray(rangeHeader)) {
    if (rangeHeader.length !== 1) {
      return { kind: 'unsatisfiable' };
    }
    rangeHeader = rangeHeader[0];
    if (rangeHeader === undefined) {
      return { kind: 'none' };
    }
  }

  const trimmed = rangeHeader.trim();
  if (!/^bytes=/i.test(trimmed)) {
    return { kind: 'unsatisfiable' };
  }

  const rangeSet = trimmed.slice('bytes='.length).trim();
  if (rangeSet.length === 0 || rangeSet.includes(',')) {
    return { kind: 'unsatisfiable' };
  }

  const match = SINGLE_RANGE_SPEC_RE.exec(rangeSet);
  if (!match) {
    return { kind: 'unsatisfiable' };
  }

  const startStr = match[1] ?? '';
  const endStr = match[2] ?? '';
  if (startStr.length === 0 && endStr.length === 0) {
    return { kind: 'unsatisfiable' };
  }

  if (!Number.isSafeInteger(totalSize) || totalSize <= 0) {
    return { kind: 'unsatisfiable' };
  }

  // Suffix range: `bytes=-N` (last N bytes)
  if (startStr.length === 0) {
    const suffix = Number(endStr);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) {
      return { kind: 'unsatisfiable' };
    }
    const start = suffix >= totalSize ? 0 : totalSize - suffix;
    const end = totalSize - 1;
    return { kind: 'range', range: { start, end, length: end - start + 1 } };
  }

  const start = Number(startStr);
  if (!Number.isSafeInteger(start) || start < 0 || start >= totalSize) {
    return { kind: 'unsatisfiable' };
  }

  // Open-ended range: `bytes=N-`
  if (endStr.length === 0) {
    const end = totalSize - 1;
    return { kind: 'range', range: { start, end, length: end - start + 1 } };
  }

  const rawEnd = Number(endStr);
  if (!Number.isSafeInteger(rawEnd) || rawEnd < start) {
    return { kind: 'unsatisfiable' };
  }

  const end = Math.min(rawEnd, totalSize - 1);
  return { kind: 'range', range: { start, end, length: end - start + 1 } };
}

/**
 * Evaluates RFC 9110 §13.1.5 `If-Range` against the strong identity ETag or
 * `Last-Modified` HTTP-date (1-second resolution). Weak entity-tags never match.
 */
export function isIfRangeSatisfied(
  ifRangeHeader: string | string[] | undefined,
  identityEtag: string,
  lastModifiedMs: number,
): boolean {
  if (ifRangeHeader === undefined) {
    return true;
  }
  if (Array.isArray(ifRangeHeader)) {
    if (ifRangeHeader.length !== 1) {
      return false;
    }
    ifRangeHeader = ifRangeHeader[0];
    if (ifRangeHeader === undefined) {
      return true;
    }
  }

  const raw = ifRangeHeader.trim();
  if (raw.length === 0 || /^w\//i.test(raw)) {
    return false;
  }

  if (raw.startsWith('"')) {
    return raw === identityEtag;
  }

  if (/^\d+$/.test(raw)) {
    return false;
  }

  const parsedDateMs = Date.parse(raw);
  if (!Number.isFinite(parsedDateMs)) {
    return false;
  }

  const lastModifiedSecMs = Date.parse(new Date(lastModifiedMs).toUTCString());
  return Number.isFinite(lastModifiedSecMs) && parsedDateMs === lastModifiedSecMs;
}

/**
 * Evaluates `If-Range` + single-range `Range` and builds ready-to-send `206` or `416` headers.
 * Returns `{ kind: 'none' }` when no `Range` is active or `If-Range` fails (fall back to `200`).
 */
export function evaluateSingleRangeRequest(params: {
  readonly rangeHeader: string | string[] | undefined;
  readonly ifRangeHeader: string | string[] | undefined;
  readonly totalSize: number;
  readonly identityEtag: string;
  readonly lastModifiedMs: number;
  readonly lastModified: string;
  readonly contentType: string;
  readonly cacheControl: string;
  readonly vary: string | undefined;
  readonly corsHeaders: Record<string, string>;
}): EvaluatedRangeOutcome {
  if (
    params.rangeHeader === undefined ||
    !isIfRangeSatisfied(params.ifRangeHeader, params.identityEtag, params.lastModifiedMs)
  ) {
    return { kind: 'none' };
  }

  const parsed = parseSingleByteRange(params.rangeHeader, params.totalSize);
  if (parsed.kind === 'none') {
    return { kind: 'none' };
  }

  if (parsed.kind === 'unsatisfiable') {
    return {
      kind: 'unsatisfiable',
      headers: {
        'content-range': `bytes */${params.totalSize}`,
        'accept-ranges': 'bytes',
        'content-length': 0,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        ...params.corsHeaders,
        ...(params.vary ? { vary: params.vary } : {}),
      },
    };
  }

  return {
    kind: 'partial',
    range: parsed.range,
    headers: {
      'content-type': params.contentType,
      'content-length': parsed.range.length,
      'content-range': `bytes ${parsed.range.start}-${parsed.range.end}/${params.totalSize}`,
      'accept-ranges': 'bytes',
      'x-content-type-options': 'nosniff',
      'cache-control': params.cacheControl,
      etag: params.identityEtag,
      'last-modified': params.lastModified,
      ...params.corsHeaders,
      ...(params.vary ? { vary: params.vary } : {}),
    },
  };
}

export function pipeStaticStreamWithDeferredHead(
  res: ServerResponse,
  stream: fs.ReadStream,
  statusCode: 200 | 206,
  headers: Record<string, string | number>,
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (): void => {
      if (!settled) {
        settled = true;
        resolve(true);
      }
    };
    const destroyStreamOnAbort = (): void => {
      if (!stream.destroyed) {
        stream.destroy();
      }
      finish();
    };
    const detachResListeners = (): void => {
      res.off('close', destroyStreamOnAbort);
      res.off('error', destroyStreamOnAbort);
    };

    res.once('close', destroyStreamOnAbort);
    res.once('error', destroyStreamOnAbort);
    stream.once('end', detachResListeners);
    stream.once('close', () => {
      detachResListeners();
      finish();
    });

    stream.once('open', () => {
      if (res.destroyed || res.writableEnded) {
        if (!stream.destroyed) {
          stream.destroy();
        }
        detachResListeners();
        finish();
        return;
      }
      res.writeHead(statusCode, headers);
      stream.pipe(res);
      finish();
    });

    stream.once('error', (err: NodeJS.ErrnoException) => {
      detachResListeners();
      if (!res.headersSent && !res.writableEnded && !res.destroyed) {
        if (err.code === 'ENOENT') {
          sendApiError(res, 404, 'NOT_FOUND', 'Resource not found.');
        } else {
          sendApiError(res, 500, 'INTERNAL_ERROR', 'Failed to read static asset.');
        }
      } else if (!res.writableEnded && !res.destroyed) {
        res.destroy();
      }
      finish();
    });
  });
}
