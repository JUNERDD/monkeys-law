// ---------------------------------------------------------------------------
// Reconnect Token Persistence (sessionStorage primary + bounded 90s localStorage
// fallback; STRICTLY NEVER BYOK KEYS OR providerAdminToken!)
// ---------------------------------------------------------------------------

const RECONNECT_STORAGE_PREFIX = 'monkeys-law:reconnect:';

export const RECONNECT_FALLBACK_TTL_MS = 90_000;
export const RECONNECT_FALLBACK_MAX_KEYS = 2;

export interface ClearReconnectTokenOptions {
  /**
   * When set (e.g. on WS close 4000 `replaced_by_reconnect`), only deletes a stored
   * token if its current value equals `expectedToken`, preventing a superseded tab
   * from wiping a newer tab's token.
   */
  readonly expectedToken?: string | null;
}

interface FallbackTokenEnvelope {
  readonly token: string;
  readonly savedAtMs: number;
  readonly expiresAtMs: number;
}

function getDefaultSessionStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function getDefaultLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function resolveStorageTargets(
  storage?: Storage | null,
  fallbackStorage?: Storage | null,
): { readonly primary: Storage | null; readonly fallback: Storage | null } {
  const primary = storage === undefined ? getDefaultSessionStorage() : storage;
  const fallback =
    fallbackStorage !== undefined
      ? fallbackStorage
      : storage === undefined
        ? getDefaultLocalStorage()
        : null;
  return {
    primary,
    fallback: fallback && fallback !== primary ? fallback : null,
  };
}

function parseFallbackEnvelope(raw: string | null): FallbackTokenEnvelope | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    const rec = parsed as Record<string, unknown>;
    if (
      typeof rec['token'] !== 'string' ||
      rec['token'].length === 0 ||
      typeof rec['savedAtMs'] !== 'number' ||
      !Number.isFinite(rec['savedAtMs']) ||
      typeof rec['expiresAtMs'] !== 'number' ||
      !Number.isFinite(rec['expiresAtMs'])
    ) {
      return null;
    }
    return {
      token: rec['token'],
      savedAtMs: rec['savedAtMs'],
      expiresAtMs: rec['expiresAtMs'],
    };
  } catch {
    return null;
  }
}

function safeRemove(target: Storage | null, key: string): void {
  if (!target) return;
  try {
    target.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

function pruneFallbackStorage(fallback: Storage, now: number, preserveKey?: string): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < fallback.length; i++) {
      const k = fallback.key(i);
      if (k && k.startsWith(RECONNECT_STORAGE_PREFIX)) {
        keys.push(k);
      }
    }

    const valid: Array<{ readonly key: string; readonly savedAtMs: number }> = [];
    for (const k of keys) {
      const env = parseFallbackEnvelope(fallback.getItem(k));
      if (!env || now >= env.expiresAtMs) {
        safeRemove(fallback, k);
      } else {
        valid.push({ key: k, savedAtMs: env.savedAtMs });
      }
    }

    if (valid.length <= RECONNECT_FALLBACK_MAX_KEYS) {
      return;
    }

    valid.sort((a, b) => {
      if (a.key === preserveKey && b.key !== preserveKey) return 1;
      if (b.key === preserveKey && a.key !== preserveKey) return -1;
      if (a.savedAtMs !== b.savedAtMs) return a.savedAtMs - b.savedAtMs;
      return a.key.localeCompare(b.key);
    });

    const removeCount = valid.length - RECONNECT_FALLBACK_MAX_KEYS;
    for (let i = 0; i < removeCount; i++) {
      const victim = valid[i];
      if (victim) {
        safeRemove(fallback, victim.key);
      }
    }
  } catch {
    // Ignore storage iteration errors
  }
}

export function getReconnectStorageKey(roomCode: string): string {
  return `${RECONNECT_STORAGE_PREFIX}${roomCode.trim().toUpperCase()}`;
}

export function getStoredReconnectToken(
  roomCode: string,
  storage?: Storage | null,
  fallbackStorage?: Storage | null,
  nowMs: () => number = () => Date.now(),
): string | null {
  const normalized = roomCode.trim().toUpperCase();
  if (!normalized) {
    return null;
  }
  const key = getReconnectStorageKey(normalized);
  const { primary, fallback } = resolveStorageTargets(storage, fallbackStorage);

  // Primary: per-tab sessionStorage
  if (primary) {
    try {
      const val = primary.getItem(key);
      if (val && val.length > 0) {
        return val;
      }
    } catch {
      // Fall through to bounded localStorage fallback
    }
  }

  // Fallback: bounded 90s TTL localStorage ONLY when sessionStorage has no entry
  if (!fallback) {
    return null;
  }
  try {
    const raw = fallback.getItem(key);
    if (!raw) {
      return null;
    }
    const env = parseFallbackEnvelope(raw);
    const now = nowMs();
    if (!env || now >= env.expiresAtMs) {
      safeRemove(primary, key);
      safeRemove(fallback, key);
      return null;
    }
    return env.token;
  } catch {
    return null;
  }
}

export function setStoredReconnectToken(
  roomCode: string,
  token: string,
  storage?: Storage | null,
  fallbackStorage?: Storage | null,
  nowMs: () => number = () => Date.now(),
): void {
  const normalized = roomCode.trim().toUpperCase();
  if (!normalized || !token) {
    return;
  }
  const key = getReconnectStorageKey(normalized);
  const { primary, fallback } = resolveStorageTargets(storage, fallbackStorage);

  if (primary) {
    try {
      primary.setItem(key, token);
    } catch {
      // Ignore storage quota/privacy mode errors
    }
  }

  if (fallback) {
    try {
      const now = nowMs();
      const envelope: FallbackTokenEnvelope = {
        token,
        savedAtMs: now,
        expiresAtMs: now + RECONNECT_FALLBACK_TTL_MS,
      };
      fallback.setItem(key, JSON.stringify(envelope));
      pruneFallbackStorage(fallback, now, key);
    } catch {
      // Ignore storage quota/privacy mode errors
    }
  }
}

export function clearStoredReconnectToken(
  roomCode: string,
  storage?: Storage | null,
  fallbackStorage?: Storage | null,
  options?: ClearReconnectTokenOptions,
): void {
  const normalized = roomCode.trim().toUpperCase();
  if (!normalized) {
    return;
  }
  const key = getReconnectStorageKey(normalized);
  const { primary, fallback } = resolveStorageTargets(storage, fallbackStorage);

  if (options && 'expectedToken' in options) {
    const expected = options.expectedToken;
    if (!expected) {
      return;
    }
    if (primary) {
      try {
        if (primary.getItem(key) === expected) {
          safeRemove(primary, key);
        }
      } catch {
        // Ignore storage errors
      }
    }
    if (fallback) {
      try {
        const raw = fallback.getItem(key);
        if (raw !== null) {
          const env = parseFallbackEnvelope(raw);
          if (!env || env.token === expected) {
            safeRemove(fallback, key);
          }
        }
      } catch {
        // Ignore storage errors
      }
    }
    return;
  }

  safeRemove(primary, key);
  safeRemove(fallback, key);
}
