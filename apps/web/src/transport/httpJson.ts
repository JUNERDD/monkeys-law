import { ApiErrorResponseSchema } from '@monkeys-law/shared';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface SafeParseSchema<T> {
  safeParse(
    input: unknown,
  ): { readonly success: true; readonly data: T } | { readonly success: false };
}

export function resolveFetch(fetchImpl?: FetchLike): FetchLike {
  if (fetchImpl) {
    return fetchImpl;
  }
  return (input, init) => fetch(input, init);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function parseErrorResponse(res: Response): Promise<ApiClientError> {
  try {
    const raw: unknown = await res.json();
    const parsed = ApiErrorResponseSchema.safeParse(raw);
    if (parsed.success) {
      return new ApiClientError(res.status, parsed.data.error.code, parsed.data.error.message);
    }
  } catch {
    // Fall through to generic status message
  }
  return new ApiClientError(res.status, 'HTTP_ERROR', `Request failed (${res.status})`);
}

export async function readJsonResponse(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    throw new ApiClientError(
      res.status || 500,
      'INVALID_RESPONSE',
      'Server returned malformed JSON.',
    );
  }
}

export async function requestJson(
  url: string,
  init: RequestInit,
  fetchImpl?: FetchLike,
): Promise<Response> {
  const res = await resolveFetch(fetchImpl)(url, init);
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return res;
}

export function parseSchemaValue<T>(
  value: unknown,
  schema: SafeParseSchema<T>,
  invalidMessage: string,
  status = 500,
): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new ApiClientError(status || 500, 'INVALID_RESPONSE', invalidMessage);
  }
  return parsed.data;
}

export async function parseApiPayload<T>(
  res: Response,
  schema: SafeParseSchema<T>,
  invalidMessage: string,
): Promise<T> {
  const raw = await readJsonResponse(res);
  return parseSchemaValue(raw, schema, invalidMessage, res.status || 500);
}
