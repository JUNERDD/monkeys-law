import {
  GetP2pIceResponseSchema,
  normalizeP2pRoomCode,
  type IceServerConfig,
} from '@monkeys-law/shared';
import { ApiClientError, parseErrorResponse, resolveFetch, type FetchLike } from '../httpJson.js';
import { getDesktopHostSignalingUrls } from './desktopHostBridge.js';

// ---------------------------------------------------------------------------
// P2P Signaling Origin Resolution, Guest ICE Fetch & Host Expiry REST Probe
// ---------------------------------------------------------------------------

export const DEFAULT_SIGNALING_URL = 'https://signal.monkeyslaw.cc';
const DEFAULT_REST_TIMEOUT_MS = 8_000;
const MIN_PER_ORIGIN_BUDGET_MS = 250;
const HOST_EXPIRY_PROBE_TIMEOUT_MS = 5_000;

const isLoopbackHost = (hostname: string): boolean =>
  hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';

function normalizeOrigin(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const okProto =
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' && isLoopbackHost(parsed.hostname));
    return okProto && !parsed.username && !parsed.password ? parsed.origin : null;
  } catch {
    return null;
  }
}

function readViteSignalingEnv(): string | undefined {
  const env = (import.meta as { readonly env?: Record<string, unknown> }).env;
  return typeof env?.VITE_SIGNALING_URLS === 'string' && env.VITE_SIGNALING_URLS.trim()
    ? env.VITE_SIGNALING_URLS
    : undefined;
}

interface ResolvedSignalingOrigin {
  readonly origin: string;
  readonly isLoopbackFallback: boolean;
}

function resolveSignalingOriginEntries(
  configured?: readonly string[] | string,
): ResolvedSignalingOrigin[] {
  const out: ResolvedSignalingOrigin[] = [];
  const seen = new Set<string>();
  const pushUnique = (candidate: string, isLoopbackFallback: boolean): void => {
    const norm = normalizeOrigin(candidate);
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      out.push({ origin: norm, isLoopbackFallback });
    }
  };
  const collect = (items: readonly string[]): boolean => {
    const before = out.length;
    for (const item of items) if (typeof item === 'string') pushUnique(item, false);
    return out.length > before;
  };

  let hadExplicit = false;
  if (Array.isArray(configured) && configured.length > 0) {
    hadExplicit = collect(configured);
  } else if (typeof configured === 'string' && configured.trim()) {
    hadExplicit = collect(configured.split(','));
  } else {
    const desktopUrls = getDesktopHostSignalingUrls();
    if (desktopUrls.length > 0) {
      hadExplicit = collect(desktopUrls);
    }
    if (!hadExplicit) {
      const envRaw = readViteSignalingEnv();
      if (envRaw) hadExplicit = collect(envRaw.split(','));
    }
  }

  if (!hadExplicit || out.length === 0) {
    pushUnique(DEFAULT_SIGNALING_URL, false);
    if (
      typeof window !== 'undefined' &&
      window.location &&
      isLoopbackHost(window.location.hostname)
    ) {
      pushUnique(window.location.origin, true);
    }
  }
  return out;
}

/** Resolves ordered signaling origins from options, desktop preload, `VITE_SIGNALING_URLS`, or default. */
export function resolveSignalingUrls(configured?: readonly string[] | string): string[] {
  return resolveSignalingOriginEntries(configured).map((entry) => entry.origin);
}

export function toSignalingWsUrl(origin: string, roomCode: string, role: 'host' | 'guest'): string {
  return `${origin.replace(/^http/i, 'ws').replace(/\/+$/, '')}/ws/p2p/${encodeURIComponent(roomCode)}?role=${role}`;
}

export function toSignalingHttpOrigin(wsUrl: string): string | null {
  try {
    const parsed = new URL(wsUrl);
    if (parsed.protocol === 'wss:') return `https://${parsed.host}`;
    if (parsed.protocol === 'ws:' && isLoopbackHost(parsed.hostname))
      return `http://${parsed.host}`;
    return null;
  } catch {
    return null;
  }
}

export interface FetchGuestIceOptions {
  readonly signalingUrls?: readonly string[] | string;
  readonly fetchImpl?: FetchLike;
  readonly timeoutMs?: number;
  readonly totalBudgetMs?: number;
  readonly signal?: AbortSignal;
}

export interface GuestIceConfigResult {
  readonly roomCode: string;
  readonly signalingOrigin: string;
  readonly signalingWsUrl: string;
  readonly online: true;
  readonly iceServers: readonly IceServerConfig[];
  readonly expiresAt?: number;
}

function createAbortError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError');
}

function createLinkedAbortController(
  timeoutMs: number,
  parentSignal?: AbortSignal,
): { readonly controller: AbortController; readonly cleanup: () => void } {
  const controller = new AbortController();
  const onParentAbort = (): void => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) controller.abort();
    else parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return {
    controller,
    cleanup: () => {
      clearTimeout(timer);
      parentSignal?.removeEventListener('abort', onParentAbort);
    },
  };
}

export async function fetchGuestIceConfig(
  roomCode: string,
  options: FetchGuestIceOptions = {},
): Promise<GuestIceConfigResult> {
  if (options.signal?.aborted) throw createAbortError();
  const normalizedCode = normalizeP2pRoomCode(roomCode);
  if (!normalizedCode) throw new ApiClientError(400, 'BAD_REQUEST', 'Invalid P2P room code.');
  const originEntries = resolveSignalingOriginEntries(options.signalingUrls);
  const fetchFn = resolveFetch(options.fetchImpl);
  const timeoutMs = Math.max(100, options.timeoutMs ?? DEFAULT_REST_TIMEOUT_MS);
  const totalBudgetMs =
    options.totalBudgetMs !== undefined
      ? Math.max(MIN_PER_ORIGIN_BUDGET_MS, Math.trunc(options.totalBudgetMs))
      : undefined;
  const startMs = Date.now();

  let offlineError: ApiClientError | null = null;
  let hostReconnectingError: ApiClientError | null = null;
  const failures: string[] = [];
  const fallbackFailures: string[] = [];

  for (let i = 0; i < originEntries.length; i++) {
    if (options.signal?.aborted) throw createAbortError();
    const { origin, isLoopbackFallback } = originEntries[i]!;
    const failureBucket = isLoopbackFallback ? fallbackFailures : failures;
    let perOriginTimeoutMs = timeoutMs;
    if (totalBudgetMs !== undefined) {
      const remainingBudget = totalBudgetMs - Math.max(0, Date.now() - startMs);
      if (remainingBudget <= 0) break;
      const remainingOrigins = originEntries.length - i;
      const budgetShare = Math.max(
        MIN_PER_ORIGIN_BUDGET_MS,
        Math.floor(remainingBudget / remainingOrigins),
      );
      perOriginTimeoutMs = Math.min(timeoutMs, remainingBudget, budgetShare);
    }

    const { controller, cleanup } = createLinkedAbortController(perOriginTimeoutMs, options.signal);
    try {
      const res = await fetchFn(
        `${origin}/api/p2p/rooms/${encodeURIComponent(normalizedCode)}/ice`,
        { method: 'GET', headers: { Accept: 'application/json' }, signal: controller.signal },
      );
      if (!res.ok) {
        const apiErr = await parseErrorResponse(res);
        if (
          res.status === 404 &&
          (apiErr.code === 'P2P_ROOM_OFFLINE' || apiErr.code === 'ROOM_NOT_FOUND')
        ) {
          offlineError = new ApiClientError(404, 'P2P_ROOM_OFFLINE', apiErr.message);
        } else {
          failureBucket.push(`${origin}: HTTP ${res.status} (${apiErr.code})`);
        }
        continue;
      }
      const parsed = GetP2pIceResponseSchema.safeParse(await res.json());
      if (!parsed.success) {
        failureBucket.push(`${origin}: invalid ICE response payload`);
        continue;
      }
      if (!parsed.data.online) {
        hostReconnectingError = new ApiClientError(
          503,
          'P2P_HOST_RECONNECTING',
          'P2P room host is temporarily reconnecting.',
        );
        continue;
      }
      if (options.signal?.aborted) throw createAbortError();
      return {
        roomCode: normalizedCode,
        signalingOrigin: origin,
        signalingWsUrl: toSignalingWsUrl(origin, normalizedCode, 'guest'),
        online: true,
        iceServers: parsed.data.iceServers,
        ...(parsed.data.expiresAt !== undefined ? { expiresAt: parsed.data.expiresAt } : {}),
      };
    } catch (err) {
      if (options.signal?.aborted) throw err;
      failureBucket.push(`${origin}: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      cleanup();
    }
  }

  if (hostReconnectingError) throw hostReconnectingError;
  if (offlineError && failures.length === 0) throw offlineError;
  const allFailures = [...failures, ...fallbackFailures];
  throw new ApiClientError(
    503,
    'P2P_SIGNALING_FAILED',
    allFailures.length > 0 ? allFailures.join('; ') : 'Failed to reach P2P signaling service.',
  );
}

/**
 * Probes the signaling `/ice` endpoint to check whether a host's room metadata
 * has been deleted (HTTP `404` `P2P_ROOM_OFFLINE` / `ROOM_NOT_FOUND`), distinguishing
 * irreversible grace/TTL expiry from transient network failures.
 */
export async function probeHostRoomExpired(
  wsUrl: string,
  roomCode: string,
  options: { readonly fetchImpl?: FetchLike; readonly signal?: AbortSignal } = {},
): Promise<boolean> {
  if (options.signal?.aborted) return false;
  const origin = toSignalingHttpOrigin(wsUrl);
  const normalizedCode = normalizeP2pRoomCode(roomCode);
  if (!origin || !normalizedCode) return false;
  if (!options.fetchImpl && typeof globalThis.fetch !== 'function') return false;

  const fetchFn = resolveFetch(options.fetchImpl);
  const { controller, cleanup } = createLinkedAbortController(
    HOST_EXPIRY_PROBE_TIMEOUT_MS,
    options.signal,
  );
  try {
    const res = await fetchFn(`${origin}/api/p2p/rooms/${encodeURIComponent(normalizedCode)}/ice`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (res.status !== 404) return false;
    const apiErr = await parseErrorResponse(res);
    return apiErr.code === 'P2P_ROOM_OFFLINE' || apiErr.code === 'ROOM_NOT_FOUND';
  } catch {
    return false;
  } finally {
    cleanup();
  }
}
