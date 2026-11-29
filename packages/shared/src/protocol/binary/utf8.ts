/** Strict RFC 3629 pure-ES2023 UTF-8 decoder (zero DOM/Node globals). */
export function decodeUtf8Strict(bytes: Uint8Array, start: number, len: number): string | null {
  const end = start + len;
  if (start < 0 || len < 0 || end > bytes.length) return null;
  if (len === 0) return '';
  const codes: number[] = [];
  for (let i = start; i < end;) {
    const b0 = bytes[i++]!;
    if (b0 < 0x80) {
      codes.push(b0);
    } else if (b0 >= 0xc2 && b0 <= 0xdf && i < end) {
      const b1 = bytes[i++]!;
      if ((b1 & 0xc0) !== 0x80) return null;
      codes.push(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if (b0 >= 0xe0 && b0 <= 0xef && i + 1 < end) {
      const b1 = bytes[i++]!;
      const b2 = bytes[i++]!;
      if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80) return null;
      if ((b0 === 0xe0 && b1 < 0xa0) || (b0 === 0xed && b1 >= 0xa0)) return null;
      codes.push(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
    } else if (b0 >= 0xf0 && b0 <= 0xf4 && i + 2 < end) {
      const b1 = bytes[i++]!;
      const b2 = bytes[i++]!;
      const b3 = bytes[i++]!;
      if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80 || (b3 & 0xc0) !== 0x80) return null;
      if ((b0 === 0xf0 && b1 < 0x90) || (b0 === 0xf4 && b1 > 0x8f)) return null;
      const cp =
        (((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f)) - 0x10000;
      codes.push(0xd800 | (cp >> 10), 0xdc00 | (cp & 0x3ff));
    } else {
      return null;
    }
  }
  let out = '';
  for (let off = 0; off < codes.length; off += 4096) {
    out += String.fromCharCode(...codes.slice(off, off + 4096));
  }
  return out;
}

/** Encodes into the caller's packet buffer, including the replacement for unpaired surrogates. */
export function writeUtf8(str: string, out: Uint8Array, offset: number): number {
  let p = offset;
  for (let i = 0; i < str.length; i++) {
    let cp = str.charCodeAt(i);
    if (cp < 0x80) {
      out[p++] = cp;
    } else if (cp < 0x800) {
      out[p++] = 0xc0 | (cp >> 6);
      out[p++] = 0x80 | (cp & 0x3f);
    } else if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < str.length) {
      const lo = str.charCodeAt(i + 1);
      if (lo >= 0xdc00 && lo <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00);
        i++;
        out[p++] = 0xf0 | (cp >> 18);
        out[p++] = 0x80 | ((cp >> 12) & 0x3f);
        out[p++] = 0x80 | ((cp >> 6) & 0x3f);
        out[p++] = 0x80 | (cp & 0x3f);
        continue;
      }
      out[p++] = 0xef;
      out[p++] = 0xbf;
      out[p++] = 0xbd;
    } else if (cp >= 0xd800 && cp <= 0xdfff) {
      out[p++] = 0xef;
      out[p++] = 0xbf;
      out[p++] = 0xbd;
    } else {
      out[p++] = 0xe0 | (cp >> 12);
      out[p++] = 0x80 | ((cp >> 6) & 0x3f);
      out[p++] = 0x80 | (cp & 0x3f);
    }
  }
  return p;
}

export function utf8ByteLength(str: string): number {
  let length = str.length;
  for (let i = 0; i < str.length; i++) {
    const unit = str.charCodeAt(i);
    if (unit < 0x80) continue;
    if (unit < 0x800) {
      length++;
      continue;
    }
    length += 2;
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) i++;
    }
  }
  return length;
}
