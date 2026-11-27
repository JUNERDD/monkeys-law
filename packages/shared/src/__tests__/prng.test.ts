import { describe, expect, it } from 'vitest';
import {
  angle,
  clamp,
  clampVector2D,
  createModRng,
  dist,
  hash32,
  isFiniteNumber,
  isPrintableAsciiKey,
  isSafeEmoji,
  mulberry32,
  normalize2D,
  quantize,
  sanitizeClamped,
  sanitizeEmoji,
  sanitizeFinite,
  sanitizeHexColor,
  sanitizeText,
} from '../prng.js';

describe('PRNG and deterministic hashing', () => {
  it('produces identical Mulberry32 sequences for identical seeds', () => {
    const a = mulberry32(123456);
    const b = mulberry32(123456);
    const seqA = Array.from({ length: 20 }, () => a());
    const seqB = Array.from({ length: 20 }, () => b());

    expect(seqA).toEqual(seqB);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('diverges across different seeds and hashes parts with domain separation', () => {
    const h1 = hash32(42, 1, 'mod_banana');
    const h2 = hash32(42, 1, 'mod_banana');
    const h3 = hash32(42, 2, 'mod_banana');
    const h4 = hash32(42, 1, 'mod_anvil');

    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).not.toBe(h4);
    expect(hash32('ab', 'c')).not.toBe(hash32('a', 'bc'));
    expect(h1).toBeGreaterThanOrEqual(0);
    expect(h1).toBeLessThanOrEqual(0xffffffff);

    const rng1 = createModRng(999, 3, 'mod_x');
    const rng2 = createModRng(999, 3, 'mod_x');
    expect(Array.from({ length: 10 }, () => rng1())).toEqual(
      Array.from({ length: 10 }, () => rng2()),
    );
  });
});

describe('finite-number sanitizers and 2D geometry helpers', () => {
  it('sanitizes NaN, Infinity, and non-numbers safely', () => {
    expect(isFiniteNumber(42)).toBe(true);
    expect(isFiniteNumber(Number.NaN)).toBe(false);
    expect(isFiniteNumber(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isFiniteNumber('42')).toBe(false);

    expect(sanitizeFinite(Number.NaN, 7)).toBe(7);
    expect(sanitizeFinite(Number.POSITIVE_INFINITY, 7)).toBe(7);
    expect(sanitizeFinite(null, 7)).toBe(7);
    expect(sanitizeFinite(-3.5, 7)).toBe(-3.5);

    expect(clamp(Number.NaN, 1, 5)).toBe(1);
    expect(clamp(Number.POSITIVE_INFINITY, 1, 5)).toBe(5);
    expect(clamp(Number.NEGATIVE_INFINITY, 1, 5)).toBe(1);
    expect(clamp(3, 1, 5)).toBe(3);

    expect(sanitizeClamped(Number.POSITIVE_INFINITY, 0, 10, 5)).toBe(5);
    expect(sanitizeClamped(999, 0, 10, 5)).toBe(10);
    expect(sanitizeClamped(-999, 0, 10, 5)).toBe(0);
    expect(sanitizeClamped('bad', 0, 10, 5)).toBe(5);
  });

  it('quantizes numbers cleanly without -0 and handles 2D math safely', () => {
    expect(quantize(12.3456)).toBe(12.3);
    expect(Object.is(quantize(-0.0001), 0)).toBe(true);
    expect(quantize(Number.NaN)).toBe(0);

    expect(dist(0, 0, 3, 4)).toBe(5);
    expect(dist(Number.NaN, 0, 3, 4)).toBe(0);
    expect(angle(0, 0, 0, 10)).toBeCloseTo(Math.PI / 2, 10);
    expect(angle(0, 0, Number.POSITIVE_INFINITY, 0)).toBe(0);

    expect(normalize2D(0, 0)).toEqual({ x: 0, y: 0, length: 0 });
    expect(normalize2D(Number.NaN, 1)).toEqual({ x: 0, y: 0, length: 0 });
    const unit = normalize2D(3, 4);
    expect(unit.x).toBeCloseTo(0.6, 10);
    expect(unit.y).toBeCloseTo(0.8, 10);
    expect(unit.length).toBeCloseTo(5, 10);

    expect(clampVector2D(600, 800, 500)).toEqual({ x: 300, y: 400 });
    expect(clampVector2D(10, 20, 500)).toEqual({ x: 10, y: 20 });
    expect(clampVector2D(Number.NaN, 20, 500)).toEqual({ x: 0, y: 0 });
  });
});

describe('text, XSS, bidi, Zalgo, emoji, hex color, and API key sanitization', () => {
  it('strips HTML tags, script payloads, control chars, bidi overrides, and Zalgo stacks', () => {
    expect(sanitizeText('<script>alert("xss")</script>Hello <b>World</b>!', 100)).toBe(
      'Hello World !',
    );
    expect(sanitizeText('<img src=x onerror=alert(1)>Banana<', 100)).toBe('Banana');

    // Control characters and newlines
    expect(sanitizeText('Line1\r\n\tLine2\u0000\u001B[31m', 100)).toBe('Line1 Line2[31m');

    // Bidi overrides (RTL override U+202E, isolates U+2066..U+2069, invisible U+200B/U+FEFF)
    expect(sanitizeText('\u202Egpj.exe\u202C\u200B\uFEFFSafe', 100)).toBe('gpj.exeSafe');

    // Zalgo excessive combining marks stripped while preserving valid CJK, accented, and emoji VS16
    const zalgo = 'B\u0300\u0301\u0302\u0303a\u0304\u0305\u0306n\u0307\u0308ana';
    expect(sanitizeText(zalgo, 100)).toBe('Banana');
    expect(sanitizeText('香蕉皮滑倒 ❤️ Café', 100)).toBe('香蕉皮滑倒 ❤️ Café');

    // Surrogate-pair-safe truncation
    expect(sanitizeText('🔥🚀🍌⚡', 2)).toBe('🔥🚀');
    expect(sanitizeText(null, 20)).toBe('');
  });

  it('validates and sanitizes 1-2 safe emoji graphemes only', () => {
    expect(isSafeEmoji('🍌')).toBe(true);
    expect(isSafeEmoji('🔥💀')).toBe(true);
    expect(isSafeEmoji('❤️')).toBe(true);
    expect(isSafeEmoji('👍🏽')).toBe(true);
    expect(isSafeEmoji('👨‍🚀')).toBe(true);
    expect(isSafeEmoji('🇯🇵')).toBe(true);
    expect(isSafeEmoji('1️⃣')).toBe(true);

    // Rejects > 2 graphemes, text, HTML, bidi, Zalgo, and ZWJ bombs
    expect(isSafeEmoji('🔥💀🎲')).toBe(false);
    expect(isSafeEmoji('abc')).toBe(false);
    expect(isSafeEmoji('<img src=x>')).toBe(false);
    expect(isSafeEmoji('\u202E🔥')).toBe(false);
    expect(isSafeEmoji('🔥\u0300\u0301\u0302')).toBe(false);
    expect(isSafeEmoji('👩' + '\u200D👩'.repeat(30))).toBe(false);
    expect(isSafeEmoji(' 🔥 ')).toBe(false);

    expect(sanitizeEmoji('<script>x</script>\u202E🔥💀🎲', '🎲', 2)).toBe('🔥💀');
    expect(sanitizeEmoji('not an emoji!', '🍌', 2)).toBe('🍌');
  });

  it('validates hex colors and printable ASCII API keys', () => {
    expect(sanitizeHexColor('#FF595E')).toBe('#FF595E');
    expect(sanitizeHexColor('#abc')).toBe('#abc');
    expect(sanitizeHexColor('javascript:alert(1)', '#000000')).toBe('#000000');

    expect(isPrintableAsciiKey('sk-live-1234567890_ABC')).toBe(true);
    expect(isPrintableAsciiKey('')).toBe(false);
    expect(isPrintableAsciiKey('   ')).toBe(false);
    expect(isPrintableAsciiKey('sk-bad\r\nHeader: evil')).toBe(false);
    expect(isPrintableAsciiKey('sk-bad\n')).toBe(false);
    expect(isPrintableAsciiKey('sk-非ASCII')).toBe(false);
    expect(isPrintableAsciiKey('a'.repeat(513))).toBe(false);
    expect(isPrintableAsciiKey('a'.repeat(512))).toBe(true);
  });
});
