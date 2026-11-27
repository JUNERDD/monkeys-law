// ---------------------------------------------------------------------------
// Allocation-Light Structural Primitives for High-Frequency Wire Validators
// ---------------------------------------------------------------------------

export function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function isFiniteNum(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

export function isNonNegNum(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

export function isPosNum(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val > 0;
}

export function isFiniteInRange(val: unknown, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;
}

export function isIntInRange(val: unknown, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isSafeInteger(val) && val >= min && val <= max;
}

export function isNonNegInt(val: unknown): val is number {
  return typeof val === 'number' && Number.isSafeInteger(val) && val >= 0;
}

export function isPosInt(val: unknown): val is number {
  return typeof val === 'number' && Number.isSafeInteger(val) && val > 0;
}

export function isStrLen(val: unknown, min: number, max: number): val is string {
  return typeof val === 'string' && val.length >= min && val.length <= max;
}

export function isInSet(val: unknown, set: ReadonlySet<string>): val is string {
  return typeof val === 'string' && set.has(val);
}

export function isStringArrayInSet(
  val: unknown,
  set: ReadonlySet<string>,
  maxLen: number,
): boolean {
  if (!Array.isArray(val) || val.length > maxLen) return false;
  for (let i = 0; i < val.length; i++) {
    if (!isInSet(val[i], set)) return false;
  }
  return true;
}

/**
 * Enforces Zod `.strict()` parity on plain objects whose required keys are already validated
 * as non-undefined: verifies `Object.keys(obj).length === requiredCount + presentKnownOptionalCount`.
 * Counts own optional keys (including explicit `{ opt: undefined }`) while rejecting any unknown key.
 */
export function hasOnlyKnownKeys(
  obj: Record<string, unknown>,
  requiredCount: number,
  optionalKeys?: readonly string[],
): boolean {
  let expected = requiredCount;
  if (optionalKeys !== undefined) {
    for (let i = 0; i < optionalKeys.length; i++) {
      if (Object.hasOwn(obj, optionalKeys[i]!)) {
        expected++;
      }
    }
  }
  return Object.keys(obj).length === expected;
}
