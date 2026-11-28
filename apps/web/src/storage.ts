export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const SKETCH_BRAWL_MATCHES_STORAGE_KEY = 'monkeys-law:sketch-brawl-matches:v1';
export const EPOCH_PROFILE_ID_STORAGE_KEY = 'monkeys-law:epoch-profile-id:v1';
export const EPOCH_PROFILE_ID_RE = /^[A-Za-z0-9_-]{16,32}$/;
export const VESPER_SKETCH_BRAWL_MATCHES_REQUIRED = 5;

const PROFILE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';

function generateEpochProfileId(): string {
  const bytes = new Uint8Array(24);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = (Date.now() + i * 73) & 0xff;
    }
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += PROFILE_ALPHABET[bytes[i]! % PROFILE_ALPHABET.length]!;
  }
  return out;
}

export function loadOrCreateEpochProfileId(storage?: StorageLike | null): string {
  const target = getSafeLocalStorage(storage);
  if (target) {
    try {
      const existing = target.getItem(EPOCH_PROFILE_ID_STORAGE_KEY)?.trim();
      if (existing && EPOCH_PROFILE_ID_RE.test(existing)) return existing;
    } catch {
      // Ignore storage read errors
    }
  }
  const created = generateEpochProfileId();
  if (target) {
    try {
      target.setItem(EPOCH_PROFILE_ID_STORAGE_KEY, created);
    } catch {
      // Ignore storage quota/privacy mode errors
    }
  }
  return created;
}

export function getSafeLocalStorage(explicit?: StorageLike | null): StorageLike | null {
  if (explicit !== undefined) {
    return explicit;
  }
  try {
    return typeof window !== 'undefined' ? (window.localStorage ?? null) : null;
  } catch {
    return null;
  }
}

export function loadSketchBrawlMatchCount(storage?: StorageLike | null): number {
  const target = getSafeLocalStorage(storage);
  if (!target) return 0;
  try {
    const raw = target.getItem(SKETCH_BRAWL_MATCHES_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? Math.min(9999, parsed) : 0;
  } catch {
    return 0;
  }
}

export function saveSketchBrawlMatchCount(count: number, storage?: StorageLike | null): number {
  const normalized = Number.isFinite(count) ? Math.max(0, Math.min(9999, Math.floor(count))) : 0;
  const target = getSafeLocalStorage(storage);
  if (!target) return normalized;
  try {
    target.setItem(SKETCH_BRAWL_MATCHES_STORAGE_KEY, String(normalized));
  } catch {
    // Ignore storage quota/privacy mode errors
  }
  return normalized;
}

export function incrementSketchBrawlMatchCount(storage?: StorageLike | null): number {
  return saveSketchBrawlMatchCount(loadSketchBrawlMatchCount(storage) + 1, storage);
}
