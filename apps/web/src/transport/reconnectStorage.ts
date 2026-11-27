// ---------------------------------------------------------------------------
// SessionStorage Reconnect Token Persistence (STRICTLY NEVER BYOK KEYS!)
// ---------------------------------------------------------------------------

const RECONNECT_STORAGE_PREFIX = 'monkeys-law:reconnect:';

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

export function getReconnectStorageKey(roomCode: string): string {
  return `${RECONNECT_STORAGE_PREFIX}${roomCode.trim().toUpperCase()}`;
}

export function getStoredReconnectToken(roomCode: string, storage?: Storage | null): string | null {
  const normalized = roomCode.trim().toUpperCase();
  if (!normalized) {
    return null;
  }
  const target = storage === undefined ? getDefaultSessionStorage() : storage;
  if (!target) {
    return null;
  }
  try {
    const val = target.getItem(getReconnectStorageKey(normalized));
    return val && val.length > 0 ? val : null;
  } catch {
    return null;
  }
}

export function setStoredReconnectToken(
  roomCode: string,
  token: string,
  storage?: Storage | null,
): void {
  const normalized = roomCode.trim().toUpperCase();
  if (!normalized || !token) {
    return;
  }
  const target = storage === undefined ? getDefaultSessionStorage() : storage;
  if (!target) {
    return;
  }
  try {
    target.setItem(getReconnectStorageKey(normalized), token);
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

export function clearStoredReconnectToken(roomCode: string, storage?: Storage | null): void {
  const normalized = roomCode.trim().toUpperCase();
  if (!normalized) {
    return;
  }
  const target = storage === undefined ? getDefaultSessionStorage() : storage;
  if (!target) {
    return;
  }
  try {
    target.removeItem(getReconnectStorageKey(normalized));
  } catch {
    // Ignore storage errors
  }
}
