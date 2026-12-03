// ---------------------------------------------------------------------------
// P2P Host Room Addressing (`P2P-XXXXXX`, 10 chars, zero Node/DOM imports)
// ---------------------------------------------------------------------------

export const P2P_ROOM_PREFIX = 'P2P-' as const;
export const P2P_ROOM_SUFFIX_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' as const;
export const P2P_ROOM_SUFFIX_LENGTH = 6 as const;
export const P2P_ROOM_CODE_RE = /^P2P-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

/**
 * Normalizes a user-supplied or URL-supplied P2P room code into canonical
 * uppercase `P2P-XXXXXX` format, returning `null` if invalid.
 */
export function normalizeP2pRoomCode(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toUpperCase();
  return P2P_ROOM_CODE_RE.test(normalized) ? normalized : null;
}

/**
 * Returns `true` when `code` is a valid `P2P-XXXXXX` Listen Server room code
 * (ignoring surrounding whitespace and letter casing).
 */
export function isP2pRoomCode(code: string | null | undefined): boolean {
  return normalizeP2pRoomCode(code) !== null;
}
