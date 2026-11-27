// ---------------------------------------------------------------------------
// Deterministic PRNG & Hashing (Zero DOM / Node APIs)
// ---------------------------------------------------------------------------

/**
 * Deterministic 32-bit FNV-1a hash combining arbitrary string/number parts
 * with a domain separator between parts so `hash32('ab', 'c') !== hash32('a', 'bc')`.
 */
export function hash32(...parts: readonly (string | number)[]): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < parts.length; i++) {
    const part = String(parts[i]);
    for (let j = 0; j < part.length; j++) {
      hash ^= part.charCodeAt(j);
      hash = Math.imul(hash, 0x01000193);
    }
    hash ^= 0xff;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic Mulberry32 PRNG producing floats in [0, 1).
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Per-mod deterministic RNG seeded from `(matchSeed, roundIndex, modId)`.
 */
export function createModRng(matchSeed: number, roundIndex: number, modId: string): () => number {
  return mulberry32(hash32(matchSeed, roundIndex, modId));
}

// ---------------------------------------------------------------------------
// Finite-Number Sanitizers & 2D Geometry Helpers
// ---------------------------------------------------------------------------

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function sanitizeFinite(value: unknown, fallback: number): number {
  return isFiniteNumber(value) ? value : fallback;
}

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) {
    return min;
  }
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
}

export function sanitizeClamped(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (!isFiniteNumber(value)) {
    return clamp(fallback, min, max);
  }
  return clamp(value, min, max);
}

export function quantize(value: number, scale = 10): number {
  if (!Number.isFinite(value) || !Number.isFinite(scale) || scale <= 0) {
    return 0;
  }
  const rounded = Math.round(value * scale) / scale;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  if (
    !Number.isFinite(ax) ||
    !Number.isFinite(ay) ||
    !Number.isFinite(bx) ||
    !Number.isFinite(by)
  ) {
    return 0;
  }
  return Math.hypot(bx - ax, by - ay);
}

export function angle(ax: number, ay: number, bx: number, by: number): number {
  if (
    !Number.isFinite(ax) ||
    !Number.isFinite(ay) ||
    !Number.isFinite(bx) ||
    !Number.isFinite(by)
  ) {
    return 0;
  }
  return Math.atan2(by - ay, bx - ax);
}

export interface NormalizedVector2D {
  readonly x: number;
  readonly y: number;
  readonly length: number;
}

export function normalize2D(x: number, y: number): NormalizedVector2D {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { x: 0, y: 0, length: 0 };
  }
  const length = Math.hypot(x, y);
  if (!Number.isFinite(length) || length === 0) {
    return { x: 0, y: 0, length: 0 };
  }
  return { x: x / length, y: y / length, length };
}

export function clampVector2D(x: number, y: number, maxMag: number): { x: number; y: number } {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(maxMag) || maxMag <= 0) {
    return { x: 0, y: 0 };
  }
  const mag = Math.hypot(x, y);
  if (!Number.isFinite(mag) || mag === 0) {
    return { x: 0, y: 0 };
  }
  if (mag <= maxMag) {
    return { x, y };
  }
  const factor = maxMag / mag;
  return { x: x * factor, y: y * factor };
}

// ---------------------------------------------------------------------------
// Text, Emoji, Color & Key Sanitizers
// ---------------------------------------------------------------------------

const SCRIPT_OR_STYLE_BLOCK_RE = /<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi;
const HTML_TAG_RE = /<[^>]*>/g;
const ANGLE_BRACKETS_RE = /[<>]/g;
// Whitespace controls replaced with single space
const WHITESPACE_CONTROL_RE = /[\t\n\r\f\v]+/g;
// C0/C1 control chars (excluding space)
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F-\u009F]/g;
// Bidirectional overrides, isolates, embeddings, marks + invisible spoofers
const BIDI_AND_INVISIBLE_RE =
  /[\u00AD\u061C\u180E\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
// Runs of 2+ combining marks (excluding emoji variation selectors U+FE0E/U+FE0F) -> Zalgo
const ZALGO_RUN_RE = /(?:(?![\uFE0E\uFE0F])\p{M}){2,}/gu;
// Leading or space-preceded standalone combining marks
const ISOLATED_COMBINING_RE = /(^|\s)(?:(?![\uFE0E\uFE0F])\p{M})+/gu;
const MULTI_SPACE_RE = / {2,}/g;

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const PRINTABLE_ASCII_KEY_RE = /^[\x20-\x7E]{1,512}$/;

const KEYCAP_EMOJI_RE = /^[0-9#*]\uFE0F?\u20E3$/u;
const FLAG_EMOJI_RE = /^\p{Regional_Indicator}{2}$/u;
const PICTOGRAPHIC_EMOJI_RE =
  /^(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)$/u;

const MAX_SINGLE_EMOJI_CODE_UNITS = 16;

let cachedSegmenter: Intl.Segmenter | null = null;
function getGraphemeSegmenter(): Intl.Segmenter {
  if (cachedSegmenter === null) {
    cachedSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  }
  return cachedSegmenter;
}

/**
 * Strips HTML tags/scripts, control characters, Unicode bidi overrides/isolates,
 * invisible spoofers, and Zalgo combining mark stacks, then truncates safely by
 * Unicode code points to `maxLen`.
 */
export function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string' || maxLen <= 0) {
    return '';
  }

  const cleaned = input
    .replace(SCRIPT_OR_STYLE_BLOCK_RE, ' ')
    .replace(HTML_TAG_RE, ' ')
    .replace(ANGLE_BRACKETS_RE, '')
    .replace(WHITESPACE_CONTROL_RE, ' ')
    .replace(CONTROL_CHARS_RE, '')
    .replace(BIDI_AND_INVISIBLE_RE, '')
    .replace(ZALGO_RUN_RE, '')
    .normalize('NFC')
    .replace(ZALGO_RUN_RE, '')
    .replace(ISOLATED_COMBINING_RE, '$1')
    .replace(MULTI_SPACE_RE, ' ')
    .trim();

  if (cleaned.length === 0) {
    return '';
  }

  const codePoints = Array.from(cleaned);
  if (codePoints.length <= maxLen) {
    return cleaned;
  }
  return codePoints.slice(0, maxLen).join('').trim();
}

function isSingleSafeEmojiGrapheme(grapheme: string): boolean {
  if (grapheme.length === 0 || grapheme.length > MAX_SINGLE_EMOJI_CODE_UNITS) {
    return false;
  }
  return (
    PICTOGRAPHIC_EMOJI_RE.test(grapheme) ||
    FLAG_EMOJI_RE.test(grapheme) ||
    KEYCAP_EMOJI_RE.test(grapheme)
  );
}

/**
 * Validates that `input` consists solely of `1..maxGraphemes` safe emoji graphemes
 * with zero HTML, control, bidi, Zalgo, or ASCII text payloads.
 */
export function isSafeEmoji(input: unknown, maxGraphemes = 2): boolean {
  if (typeof input !== 'string' || maxGraphemes < 1) {
    return false;
  }
  const trimmed = input.trim();
  if (trimmed.length === 0 || trimmed !== input) {
    return false;
  }
  const segments = Array.from(getGraphemeSegmenter().segment(trimmed), (s) => s.segment);
  if (segments.length < 1 || segments.length > maxGraphemes) {
    return false;
  }
  return segments.every(isSingleSafeEmojiGrapheme);
}

/**
 * Extracts `1..maxGraphemes` safe emoji graphemes from arbitrary input, or returns `fallback`.
 */
export function sanitizeEmoji(input: unknown, fallback = '🎲', maxGraphemes = 2): string {
  if (typeof input !== 'string' || maxGraphemes < 1) {
    return fallback;
  }
  const stripped = input
    .replace(SCRIPT_OR_STYLE_BLOCK_RE, '')
    .replace(HTML_TAG_RE, '')
    .replace(CONTROL_CHARS_RE, '')
    .replace(BIDI_AND_INVISIBLE_RE, '')
    .replace(ZALGO_RUN_RE, '');

  const valid: string[] = [];
  for (const { segment } of getGraphemeSegmenter().segment(stripped)) {
    if (isSingleSafeEmojiGrapheme(segment)) {
      valid.push(segment);
      if (valid.length >= maxGraphemes) {
        break;
      }
    }
  }
  return valid.length > 0 ? valid.join('') : fallback;
}

export function sanitizeHexColor(input: unknown, fallback?: string): string | undefined {
  if (typeof input !== 'string') {
    return fallback;
  }
  const trimmed = input.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

/**
 * Validates BYOK API key format: non-empty printable ASCII (0x20..0x7E), length 1..512, no CR/LF.
 */
export function isPrintableAsciiKey(input: unknown): input is string {
  return typeof input === 'string' && PRINTABLE_ASCII_KEY_RE.test(input) && input.trim().length > 0;
}
