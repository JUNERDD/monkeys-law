import type { IncomingMessage } from 'node:http';
import net from 'node:net';
import { clamp } from '@monkeys-law/shared';

// ---------------------------------------------------------------------------
// Trusted Proxy Parsing & Client Network Context Extraction
// ---------------------------------------------------------------------------

export interface ClientNetworkContext {
  readonly clientIp: string | null;
  readonly remoteAddress: string | null;
  readonly isSecureTransport: boolean;
  readonly trustProxyHops: number;
}

const MAX_TRUST_PROXY_HOPS = 32;

/**
 * Parses `TRUST_PROXY` hop count with strict fail-closed semantics:
 * - `0`, `'0'`, `'false'`, `false`, `''`, `undefined`, invalid -> `0` (direct / no trusted proxy)
 * - `'true'`, `true` -> `1`
 * - positive integer `N >= 1` -> `N` (clamped to `<= 32`)
 */
export function parseTrustProxy(raw: unknown): number {
  if (raw === undefined || raw === null) {
    return 0;
  }
  if (typeof raw === 'boolean') {
    return raw ? 1 : 0;
  }
  if (typeof raw === 'number') {
    if (!Number.isInteger(raw) || raw < 1) {
      return 0;
    }
    return clamp(raw, 1, MAX_TRUST_PROXY_HOPS);
  }
  if (typeof raw !== 'string') {
    return 0;
  }

  const trimmed = raw.trim().toLowerCase();
  if (trimmed === '' || trimmed === '0' || trimmed === 'false') {
    return 0;
  }
  if (trimmed === 'true') {
    return 1;
  }
  if (/^\d+$/.test(trimmed)) {
    const parsed = Number.parseInt(trimmed, 10);
    if (Number.isInteger(parsed) && parsed >= 1) {
      return clamp(parsed, 1, MAX_TRUST_PROXY_HOPS);
    }
  }
  return 0;
}

/**
 * Normalizes an IPv4 or IPv6 literal, unwrapping brackets and IPv4-mapped IPv6
 * (`::ffff:127.0.0.1` -> `127.0.0.1`). Returns `null` if invalid.
 */
export function normalizeIpAddress(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  let candidate = raw.trim();
  if (candidate.length === 0 || candidate.includes('%') || /\s/.test(candidate)) {
    return null;
  }

  if (candidate.startsWith('[') && candidate.endsWith(']')) {
    candidate = candidate.slice(1, -1);
  }

  const lower = candidate.toLowerCase();
  if (lower.startsWith('::ffff:')) {
    const mappedV4 = candidate.slice(7);
    if (net.isIP(mappedV4) === 4) {
      return mappedV4;
    }
  }

  const family = net.isIP(candidate);
  if (family === 4) {
    return candidate;
  }
  if (family === 6) {
    return lower;
  }
  return null;
}

/**
 * Returns `true` iff `rawIp` is a valid IPv4 `127.0.0.0/8` or IPv6 `::1` loopback address.
 */
export function isLoopbackIp(rawIp: string | null | undefined): boolean {
  const normalized = normalizeIpAddress(rawIp);
  if (normalized === null) {
    return false;
  }
  const family = net.isIP(normalized);
  if (family === 4) {
    return normalized.startsWith('127.');
  }
  if (family === 6) {
    if (normalized === '::1') {
      return true;
    }
    // Handle expanded forms like 0:0:0:0:0:0:0:1 or 0000:...:0001
    const parts = normalized.split(':');
    if (parts.length === 8) {
      const nums = parts.map((p) => Number.parseInt(p, 16));
      return (
        nums[0] === 0 &&
        nums[1] === 0 &&
        nums[2] === 0 &&
        nums[3] === 0 &&
        nums[4] === 0 &&
        nums[5] === 0 &&
        nums[6] === 0 &&
        nums[7] === 1
      );
    }
  }
  return false;
}

function getHeaderAsString(
  headers: IncomingMessage['headers'] | undefined,
  name: string,
): string | undefined {
  if (!headers) {
    return undefined;
  }
  const val = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(val)) {
    return val.join(', ');
  }
  return typeof val === 'string' ? val : undefined;
}

/**
 * Extracts verified client IP and transport security strictly honoring `TRUST_PROXY`:
 *
 * - `trustProxyHops === 0`:
 *   - Client IP = normalized `req.socket.remoteAddress` (IGNORES `X-Forwarded-For` / `X-Forwarded-Proto`)
 *   - `isSecureTransport` iff `req.socket.encrypted || isLoopbackIp(remoteAddress)`
 *
 * - `trustProxyHops >= 1`:
 *   - Client IP = STRICTLY `xffIps[xffIps.length - trustProxyHops]` (NEVER `xffIps[0]`;
 *     if insufficient entries or unparseable, `clientIp: null` — NEVER falls back to `remoteAddress`!)
 *   - `isSecureTransport` iff `req.socket.encrypted || rightmostTrustedProto === 'https'`
 *     (ZERO loopback exemption on proxy branch!)
 */
export function extractClientNetworkContext(
  req: {
    readonly headers?: IncomingMessage['headers'];
    readonly socket?: { readonly remoteAddress?: string; readonly encrypted?: boolean };
  },
  trustProxyHops: number,
): ClientNetworkContext {
  const hops = parseTrustProxy(trustProxyHops);
  const remoteAddress = normalizeIpAddress(req.socket?.remoteAddress);
  const socketEncrypted = req.socket?.encrypted === true;

  if (hops === 0) {
    return {
      clientIp: remoteAddress,
      remoteAddress,
      isSecureTransport: socketEncrypted || isLoopbackIp(remoteAddress),
      trustProxyHops: 0,
    };
  }

  // Proxy mode (hops >= 1): strictly rightmost-N entry from X-Forwarded-For, NEVER fallback to remoteAddress
  const rawXff = getHeaderAsString(req.headers, 'x-forwarded-for');
  let clientIp: string | null = null;
  if (rawXff !== undefined) {
    const xffEntries = rawXff
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
    if (xffEntries.length >= hops) {
      const targetEntry = xffEntries[xffEntries.length - hops];
      clientIp = normalizeIpAddress(targetEntry);
    }
  }

  // Proxy mode transport security: STRICTLY rightmost X-Forwarded-Proto === 'https' || socketEncrypted.
  // Never index earlier entries (which may be client-spoofed when inner proxies forward unchanged)
  // and ZERO loopback exemption on proxy branch!
  const rawXfp = getHeaderAsString(req.headers, 'x-forwarded-proto');
  let rightmostTrustedProto: string | null = null;
  if (rawXfp !== undefined) {
    const protoEntries = rawXfp
      .split(',')
      .map((entry) => entry.trim().toLowerCase())
      .filter((entry) => entry.length > 0);
    if (protoEntries.length > 0) {
      rightmostTrustedProto = protoEntries[protoEntries.length - 1] ?? null;
    }
  }

  return {
    clientIp,
    remoteAddress,
    isSecureTransport: socketEncrypted || rightmostTrustedProto === 'https',
    trustProxyHops: hops,
  };
}
