import { extractValidBaseUrlHost } from '@monkeys-law/shared';

const LOOPBACK_HOSTS = new Set<string>(['localhost', '127.0.0.1', '[::1]']);

/**
 * Validates and normalizes an Arena server base URL.
 * Allows `https://` for any structurally valid host and `http://` strictly for
 * explicit loopback hosts (`localhost`, `127.0.0.1`, `[::1]`).
 */
export function normalizeArenaServerUrl(raw: string): string {
  const parsed = extractValidBaseUrlHost(raw);
  if (!parsed) {
    throw new Error(
      'Invalid arena server URL: must be a valid http(s) URL without credentials, query, fragment, or path traversal',
    );
  }
  if (parsed.scheme === 'http' && !LOOPBACK_HOSTS.has(parsed.host)) {
    throw new Error(
      'Insecure arena server URL: plaintext http:// is only permitted for localhost, 127.0.0.1, or [::1]; use https:// for remote servers',
    );
  }
  const trimmed = raw.replace(/\/+$/, '');
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error('Invalid arena server URL format');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error(
      'Invalid arena server URL: userinfo, query parameters, and fragments are forbidden',
    );
  }
  return trimmed;
}

/**
 * Derives the WebSocket `/ws` endpoint URL from a validated Arena server URL.
 */
export function deriveArenaWsUrl(serverUrl: string): string {
  const normalized = normalizeArenaServerUrl(serverUrl);
  const url = new URL(normalized);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  const basePath = url.pathname.replace(/\/+$/, '');
  url.pathname = `${basePath}/ws`;
  return url.toString();
}
