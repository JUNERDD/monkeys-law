export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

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
