/**
 * Guest bootstrap deterministic PRNG (matches `packages/shared/src/prng.ts`)
 * and UTF-8 / JSON string byte-length estimators using only captured intrinsics.
 */
export const DETERMINISTIC_HELPERS_SCRIPT = `
  function hash32(a, b, c) {
    let hash = 0x811c9dc5;
    const parts = [StringFn(a), StringFn(b), StringFn(c)];
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      for (let j = 0; j < part.length; j++) {
        hash ^= stringCharCodeAt(part, j);
        hash = MathImul(hash, 0x01000193);
      }
      hash ^= 0xff;
      hash = MathImul(hash, 0x01000193);
    }
    return hash >>> 0;
  }

  function createMulberry32(seed) {
    let state = seed >>> 0;
    return function () {
      state = (state + 0x6d2b79f5) | 0;
      let t = MathImul(state ^ (state >>> 15), 1 | state);
      t = (t + MathImul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function utf8ByteLength(str) {
    let bytes = 0;
    const len = str.length;
    for (let i = 0; i < len; i++) {
      const code = stringCharCodeAt(str, i);
      if (code < 0x80) {
        bytes += 1;
      } else if (code < 0x800) {
        bytes += 2;
      } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < len) {
        const next = stringCharCodeAt(str, i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          bytes += 4;
          i += 1;
        } else {
          bytes += 3;
        }
      } else {
        bytes += 3;
      }
    }
    return bytes;
  }

  function jsonStringByteLength(str, limit) {
    // Fast lower-bound reject before scanning individual code units
    if (str.length + 2 > limit) {
      return -1;
    }
    let bytes = 2; // surrounding quotes
    const len = str.length;
    for (let i = 0; i < len; i++) {
      const code = stringCharCodeAt(str, i);
      if (code === 0x22 || code === 0x5c || code === 0x08 || code === 0x0c || code === 0x0a || code === 0x0d || code === 0x09) {
        bytes += 2;
      } else if (code < 0x20) {
        bytes += 6; // \\u00xx
      } else if (code < 0x80) {
        bytes += 1;
      } else if (code < 0x800) {
        bytes += 2;
      } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < len) {
        const next = stringCharCodeAt(str, i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          bytes += 4;
          i += 1;
        } else {
          bytes += 6; // lone surrogate escaped
        }
      } else if (code >= 0xd800 && code <= 0xdfff) {
        bytes += 6;
      } else {
        bytes += 3;
      }
      if (bytes > limit) {
        return -1;
      }
    }
    return bytes;
  }
`;
