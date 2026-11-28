import { isSafeEmoji } from '../../prng.js';

// ---------------------------------------------------------------------------
// Zero-Dependency Pure-ES2023 Binary Wire Primitives (`bin_v1`, Little-Endian)
// ---------------------------------------------------------------------------

export const SNAPSHOT_BINARY_VERSION = 2;
export const BIN_V1_OP_INPUT = 0x11;
export const BIN_V1_OP_PING = 0x12;
export const BIN_V1_OP_SNAPSHOT = 0x91;
export const BIN_V1_OP_PONG = 0x92;
export const BIN_V1_OP_SNAPSHOT_DELTA = 0x93;

export const MAX_BINARY_C2S_BYTES = 24;
export const MAX_BINARY_SNAPSHOT_BYTES = 512 * 1024;
export const MAX_BINARY_PVE_JSON_BYTES = 256 * 1024;
export const MAX_BINARY_ENTITIES = MAX_BINARY_SNAPSHOT_BYTES;
export const MAX_BINARY_ZONES = MAX_BINARY_SNAPSHOT_BYTES;
export const MAX_BINARY_EVENTS = MAX_BINARY_SNAPSHOT_BYTES;

const NULL_ENUM_SENTINEL = 0xff;
const RATIO_F64_SENTINEL = 0xff;
const MAX_SCALED_INT = 10_000_000;

const ENUM_CACHE = new WeakMap<readonly string[], ReadonlyMap<string, number>>();

export function getEnumIndexMap(values: readonly string[]): ReadonlyMap<string, number> {
  let map = ENUM_CACHE.get(values);
  if (!map) {
    const built = new Map<string, number>();
    for (let i = 0; i < values.length; i++) built.set(values[i]!, i);
    ENUM_CACHE.set(values, built);
    map = built;
  }
  return map;
}

export function bitMask(...flags: readonly boolean[]): number {
  let m = 0;
  for (let i = 0; i < flags.length; i++) if (flags[i]) m |= 1 << i;
  return m >>> 0;
}

export function optMask(...vals: readonly unknown[]): number {
  let m = 0;
  for (let i = 0; i < vals.length; i++) if (vals[i] !== undefined) m |= 1 << i;
  return m >>> 0;
}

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

/** Pure-ES2023 UTF-8 encoder (zero DOM/Node globals). */
export function encodeUtf8(str: string): Uint8Array {
  const out = new Uint8Array(str.length * 3);
  let p = 0;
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
  return out.subarray(0, p);
}

export class BinaryWriter {
  private buf: Uint8Array;
  private view: DataView;
  private offset = 0;

  constructor(initialCapacity = 512) {
    this.buf = new Uint8Array(Math.max(32, initialCapacity));
    this.view = new DataView(this.buf.buffer);
  }

  private ensure(extra: number): void {
    const needed = this.offset + extra;
    if (needed <= this.buf.length) return;
    let cap = this.buf.length * 2;
    while (cap < needed) cap *= 2;
    const next = new Uint8Array(cap);
    next.set(this.buf.subarray(0, this.offset));
    this.buf = next;
    this.view = new DataView(next.buffer);
  }

  u8(v: number): void {
    this.ensure(1);
    this.buf[this.offset++] = v & 0xff;
  }
  u16(v: number): void {
    this.ensure(2);
    this.view.setUint16(this.offset, v & 0xffff, true);
    this.offset += 2;
  }
  u32(v: number): void {
    this.ensure(4);
    this.view.setUint32(this.offset, v >>> 0, true);
    this.offset += 4;
  }
  f64(v: number): void {
    this.ensure(8);
    this.view.setFloat64(this.offset, v, true);
    this.offset += 8;
  }
  vu(v: number): void {
    if (!Number.isSafeInteger(v) || v < 0) {
      throw new RangeError(`Binary varuint requires safe non-negative integer, got: ${v}`);
    }
    let n = v;
    this.ensure(8);
    while (n >= 0x80) {
      this.buf[this.offset++] = (n & 0x7f) | 0x80;
      n = Math.floor(n / 128);
    }
    this.buf[this.offset++] = n & 0x7f;
  }
  num(v: number): void {
    const x = v === 0 ? 0 : v;
    for (let tag = 0, scale = 10; tag < 3; tag++, scale *= 10) {
      const q = Math.round(x * scale);
      if (Math.abs(q) <= MAX_SCALED_INT && q / scale === x) {
        return this.vu((q < 0 ? -2 * q - 1 : 2 * q) * 4 + tag);
      }
    }
    this.u8(3);
    this.f64(x);
  }
  nums(...vals: readonly number[]): void {
    for (let i = 0; i < vals.length; i++) this.num(vals[i]!);
  }
  ratio(v: number): void {
    const x = v === 0 ? 0 : v;
    const pct = Math.round(x * 100);
    if (pct >= 0 && pct <= 100 && pct / 100 === x) return this.u8(pct);
    this.u8(RATIO_F64_SENTINEL);
    this.f64(x);
  }
  str(s: string): void {
    const enc = encodeUtf8(s);
    this.vu(enc.length);
    this.ensure(enc.length);
    this.buf.set(enc, this.offset);
    this.offset += enc.length;
  }
  en(val: string, values: readonly string[]): void {
    const idx = getEnumIndexMap(values).get(val);
    if (idx === undefined) throw new RangeError(`Unknown binary enum value: ${val}`);
    this.u8(idx);
  }
  nullEn(val: string | null, values: readonly string[]): void {
    if (val === null) this.u8(NULL_ENUM_SENTINEL);
    else this.en(val, values);
  }
  toUint8Array(): Uint8Array {
    return this.buf.slice(0, this.offset);
  }
}

/** Bounds-checked sticky-error binary reader (never throws; sets `failed = true` on invalid bytes). */
export class BinaryReader {
  private readonly buf: Uint8Array;
  private readonly view: DataView;
  private offset = 0;
  failed = false;

  constructor(bytes: Uint8Array) {
    this.buf = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get isEof(): boolean {
    return !this.failed && this.offset === this.buf.length;
  }
  fail(): number {
    this.failed = true;
    return 0;
  }
  check(ok: boolean): boolean {
    if (!ok) this.failed = true;
    return !this.failed;
  }
  u8(min = 0, max = 255): number {
    if (this.failed || this.offset + 1 > this.buf.length) return this.fail();
    const v = this.buf[this.offset++]!;
    return v < min || v > max ? this.fail() : v;
  }
  mask8(usedBits: number): number {
    const v = this.u8();
    return !this.failed && (v & ~((1 << usedBits) - 1) & 0xff) !== 0 ? this.fail() : v;
  }
  u16(): number {
    if (this.failed || this.offset + 2 > this.buf.length) return this.fail();
    const v = this.view.getUint16(this.offset, true);
    this.offset += 2;
    return v;
  }
  u32(): number {
    if (this.failed || this.offset + 4 > this.buf.length) return this.fail();
    const v = this.view.getUint32(this.offset, true);
    this.offset += 4;
    return v;
  }
  f64(): number {
    if (this.failed || this.offset + 8 > this.buf.length) return this.fail();
    const v = this.view.getFloat64(this.offset, true);
    this.offset += 8;
    return Number.isFinite(v) ? (v === 0 ? 0 : v) : this.fail();
  }
  vu(min = 0): number {
    if (this.failed) return 0;
    let val = 0;
    for (let i = 0, mult = 1; i < 8; i++, mult *= 128) {
      if (this.offset >= this.buf.length) return this.fail();
      const b = this.buf[this.offset++]!;
      if (i === 7 && b > 0x0f) return this.fail();
      val += (b & 0x7f) * mult;
      if ((b & 0x80) === 0) return val < min ? this.fail() : val;
    }
    return this.fail();
  }
  num(): number {
    const raw = this.vu();
    if (this.failed) return 0;
    const tag = raw & 3;
    if (tag === 3) return raw === 3 ? this.f64() : this.fail();
    const zz = Math.floor(raw / 4);
    const signed = (zz & 1) === 1 ? -(zz + 1) / 2 : zz / 2;
    return signed / (tag === 0 ? 10 : tag === 1 ? 100 : 1000);
  }
  numIn(min: number, max = Infinity, exclMin = false): number {
    const v = this.num();
    const ok = exclMin ? v > min && v <= max : v >= min && v <= max;
    return !this.failed && !ok ? this.fail() : v;
  }
  ratio(): number {
    const tag = this.u8();
    if (this.failed) return 0;
    if (tag <= 100) return tag / 100;
    if (tag !== RATIO_F64_SENTINEL) return this.fail();
    const v = this.f64();
    return !this.failed && !(v >= 0 && v <= 1) ? this.fail() : v;
  }
  str(minChars: number, maxChars: number, maxBytes = maxChars * 4): string {
    const byteLen = this.vu();
    if (this.failed || byteLen > maxBytes || this.offset + byteLen > this.buf.length) {
      return ((this.failed = true), '');
    }
    const s = decodeUtf8Strict(this.buf, this.offset, byteLen);
    this.offset += byteLen;
    if (s === null || s.length < minChars || s.length > maxChars) return ((this.failed = true), '');
    return s;
  }
  safeEmoji(): string {
    const s = this.str(1, 32, 128);
    if (!this.failed && !isSafeEmoji(s, 2)) this.failed = true;
    return s;
  }
  en<T extends string>(values: readonly T[]): T {
    const idx = this.u8();
    if (!this.failed && idx < values.length) return values[idx]!;
    this.failed = true;
    return values[0]!;
  }
  nullEn<T extends string>(values: readonly T[]): T | null {
    const idx = this.u8();
    if (this.failed || idx === NULL_ENUM_SENTINEL) return null;
    if (idx < values.length) return values[idx]!;
    this.failed = true;
    return null;
  }
  list<T>(count: number, max: number, readItem: (r: BinaryReader) => T | null): T[] | null {
    if (!this.check(count <= max && count <= this.buf.length - this.offset)) return null;
    const out: T[] = [];
    for (let i = 0; i < count; i++) {
      const item = readItem(this);
      if (!item) return null;
      out.push(item);
    }
    return out;
  }
}
