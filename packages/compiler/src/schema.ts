import {
  FAIRNESS_MODES,
  FairnessModeSchema,
  MOD_CATEGORIES,
  MOD_CODE_MAX_LEN,
  MOD_CODE_MAX_LINES,
  MOD_CODE_MIN_LEN,
  MOD_NOTE_MAX_LEN,
  MOD_NOTE_MIN_LEN,
  MOD_TITLE_MAX_LEN,
  MOD_TITLE_MIN_LEN,
  ModCategorySchema,
  SafeEmojiSchema,
  WISH_TEXT_MAX_LEN,
  sanitizeEmoji,
  sanitizeText,
  type FairnessMode,
  type ModCategory,
} from '@monkeys-law/shared';
import { z } from 'zod';

// ---------------------------------------------------------------------------
// Helpers for Plain-Text Sanitization & Line Counting
// ---------------------------------------------------------------------------

const CLOSED_SCRIPT_OR_STYLE_RE = /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const UNCLOSED_SCRIPT_OR_STYLE_RE = /<(?:script|style)\b[\s\S]*$/gi;
const UNCLOSED_HTML_TAG_RE = /<[a-zA-Z/!][^>]*$/g;
const JAVASCRIPT_URI_RE = /\b(?:javascript|vbscript|data)\s*:/gi;
const INLINE_EVENT_HANDLER_RE = /\bon[a-z]{2,20}\s*=/gi;
// All combining marks except emoji variation selectors (U+FE0E / U+FE0F)
const NON_VARIATION_COMBINING_RE = /(?![\uFE0E\uFE0F])\p{M}/gu;

const CATEGORY_SET = new Set<string>(MOD_CATEGORIES);
const FAIRNESS_MODE_SET = new Set<string>(FAIRNESS_MODES);

const CATEGORY_DEFAULT_EMOJI: Record<ModCategory, string> = {
  physics: '🌀',
  hazard: '🍌',
  chaos: '🎲',
  power: '⚡',
  karma: '🦆',
};

export const DEFAULT_FALLBACK_TITLE = 'Monkey Paw Twist';
export const DEFAULT_FALLBACK_NOTE =
  'The Monkey Paw twisted this wish into pure arena chaos for everyone.';

export function countCodeLines(code: string): number {
  if (code.length === 0) {
    return 0;
  }
  const normalized = code.replace(/\r\n?/g, '\n');
  return normalized.split('\n').length;
}

/**
 * Strips HTML/script/style fragments (including unclosed tags), event handlers,
 * control characters, bidi overrides/isolates, invisible spoofers, and excessive
 * Zalgo combining marks, returning safe plain text truncated to `maxLen`.
 */
export function sanitizePlainText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string' || maxLen <= 0) {
    return '';
  }

  // Strip closed script/style blocks first, then any unclosed script/style or stray tag fragments
  const preCleaned = input
    .replace(CLOSED_SCRIPT_OR_STYLE_RE, ' ')
    .replace(UNCLOSED_SCRIPT_OR_STYLE_RE, ' ')
    .replace(UNCLOSED_HTML_TAG_RE, ' ')
    .replace(JAVASCRIPT_URI_RE, '')
    .replace(INLINE_EVENT_HANDLER_RE, '');

  let cleaned = sanitizeText(preCleaned, maxLen * 2);

  // Defense against distributed Zalgo (single combining mark placed on many characters)
  const combiningMatches = cleaned.match(NON_VARIATION_COMBINING_RE);
  if (combiningMatches && combiningMatches.length > 2) {
    cleaned = cleaned.replace(NON_VARIATION_COMBINING_RE, '');
  }

  return sanitizeText(cleaned, maxLen);
}

/**
 * Sanitizes an untrusted player wish text to clean plain text truncated to `<= 160` chars.
 */
export function sanitizeWishText(input: unknown): string {
  return sanitizePlainText(input, WISH_TEXT_MAX_LEN);
}

// ---------------------------------------------------------------------------
// CompiledMod Metadata & Schema (Zod)
// ---------------------------------------------------------------------------

export const CompiledModMetaSchema = z
  .object({
    title: z.string().min(MOD_TITLE_MIN_LEN).max(MOD_TITLE_MAX_LEN),
    titleZh: z.string().min(MOD_TITLE_MIN_LEN).max(MOD_TITLE_MAX_LEN).optional(),
    monkeyPawNote: z.string().min(MOD_NOTE_MIN_LEN).max(MOD_NOTE_MAX_LEN),
    monkeyPawNoteZh: z.string().min(MOD_NOTE_MIN_LEN).max(MOD_NOTE_MAX_LEN).optional(),
    category: ModCategorySchema,
    iconEmoji: SafeEmojiSchema,
    fairnessMode: FairnessModeSchema,
  })
  .strict();

export type CompiledModMeta = z.infer<typeof CompiledModMetaSchema>;

export const CompiledModSchema = CompiledModMetaSchema.extend({
  code: z
    .string()
    .min(MOD_CODE_MIN_LEN, `Mod code must be at least ${MOD_CODE_MIN_LEN} characters`)
    .max(MOD_CODE_MAX_LEN, `Mod code must be at most ${MOD_CODE_MAX_LEN} characters`)
    .refine((code) => countCodeLines(code) <= MOD_CODE_MAX_LINES, {
      message: `Mod code must be at most ${MOD_CODE_MAX_LINES} lines`,
    }),
}).strict();

export type CompiledMod = z.infer<typeof CompiledModSchema>;

export interface SanitizeCompiledModMetaOptions {
  /**
   * When true (default), replaces empty/too-short sanitized title or note with safe
   * referee fallback text so metadata is always display-ready.
   */
  readonly fallbackOnTooShort?: boolean;
}

export interface RawCompiledModMetaInput {
  readonly title?: unknown;
  readonly titleZh?: unknown;
  readonly monkeyPawNote?: unknown;
  readonly monkeyPawNoteZh?: unknown;
  readonly category?: unknown;
  readonly iconEmoji?: unknown;
  readonly fairnessMode?: unknown;
}

/**
 * Sanitizes compiled Mod metadata fields:
 * - Strips HTML tags/scripts, control chars, bidi overrides (`\u202A-\u202E`, `\u2066-\u2069`, `\u200E`/`\u200F`),
 *   and excessive Zalgo combining marks.
 * - Enforces length limits (`title`/`titleZh` 2..28, `monkeyPawNote`/`monkeyPawNoteZh` 10..140) and safe 1-2 emoji fallback.
 * - Produces clean plain text guaranteed safe for HUD rendering and Canvas `fillText`.
 */
export function sanitizeCompiledModMeta(
  raw: RawCompiledModMetaInput,
  options: SanitizeCompiledModMetaOptions = {},
): CompiledModMeta {
  const fallbackOnTooShort = options.fallbackOnTooShort ?? true;

  const category: ModCategory =
    typeof raw.category === 'string' && CATEGORY_SET.has(raw.category)
      ? (raw.category as ModCategory)
      : 'chaos';

  const fairnessMode: FairnessMode =
    typeof raw.fairnessMode === 'string' && FAIRNESS_MODE_SET.has(raw.fairnessMode)
      ? (raw.fairnessMode as FairnessMode)
      : 'monkey_paw_twist';

  let title = sanitizePlainText(raw.title, MOD_TITLE_MAX_LEN);
  if (fallbackOnTooShort && title.length < MOD_TITLE_MIN_LEN) {
    title = DEFAULT_FALLBACK_TITLE;
  }

  let monkeyPawNote = sanitizePlainText(raw.monkeyPawNote, MOD_NOTE_MAX_LEN);
  if (fallbackOnTooShort && monkeyPawNote.length < MOD_NOTE_MIN_LEN) {
    monkeyPawNote = DEFAULT_FALLBACK_NOTE;
  }

  const sanitizedTitleZh =
    typeof raw.titleZh === 'string' ? sanitizePlainText(raw.titleZh, MOD_TITLE_MAX_LEN) : '';
  const titleZh = sanitizedTitleZh.length >= MOD_TITLE_MIN_LEN ? sanitizedTitleZh : undefined;

  const sanitizedNoteZh =
    typeof raw.monkeyPawNoteZh === 'string'
      ? sanitizePlainText(raw.monkeyPawNoteZh, MOD_NOTE_MAX_LEN)
      : '';
  const monkeyPawNoteZh = sanitizedNoteZh.length >= MOD_NOTE_MIN_LEN ? sanitizedNoteZh : undefined;

  const defaultEmoji = CATEGORY_DEFAULT_EMOJI[category];
  const iconEmoji = sanitizeEmoji(raw.iconEmoji, defaultEmoji, 2);

  return {
    title,
    ...(titleZh !== undefined ? { titleZh } : {}),
    monkeyPawNote,
    ...(monkeyPawNoteZh !== undefined ? { monkeyPawNoteZh } : {}),
    category,
    iconEmoji,
    fairnessMode,
  };
}

export type ParseCompiledModResult =
  | { readonly ok: true; readonly mod: CompiledMod }
  | { readonly ok: false; readonly errors: readonly string[] };

/**
 * Validates and sanitizes an untrusted raw candidate object against `CompiledModSchema`.
 * Rejects structurally invalid objects, missing fields, invalid enum values, or invalid code bounds,
 * while cleaning metadata strings (HTML/bidi/Zalgo) into safe plain text.
 */
export function parseAndSanitizeCompiledMod(raw: unknown): ParseCompiledModResult {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, errors: ['Compiled mod payload must be a JSON object'] };
  }

  const record = raw as Record<string, unknown>;
  const errors: string[] = [];

  if (typeof record['title'] !== 'string') {
    errors.push('Field "title" must be a string');
  }
  if (
    record['titleZh'] !== undefined &&
    record['titleZh'] !== null &&
    typeof record['titleZh'] !== 'string'
  ) {
    errors.push('Field "titleZh" must be a string when provided');
  }
  if (typeof record['monkeyPawNote'] !== 'string') {
    errors.push('Field "monkeyPawNote" must be a string');
  }
  if (
    record['monkeyPawNoteZh'] !== undefined &&
    record['monkeyPawNoteZh'] !== null &&
    typeof record['monkeyPawNoteZh'] !== 'string'
  ) {
    errors.push('Field "monkeyPawNoteZh" must be a string when provided');
  }
  if (typeof record['category'] !== 'string' || !CATEGORY_SET.has(record['category'])) {
    errors.push(`Field "category" must be one of: ${MOD_CATEGORIES.join(', ')}`);
  }
  if (typeof record['iconEmoji'] !== 'string') {
    errors.push('Field "iconEmoji" must be a string');
  }
  if (
    typeof record['fairnessMode'] !== 'string' ||
    !FAIRNESS_MODE_SET.has(record['fairnessMode'])
  ) {
    errors.push(`Field "fairnessMode" must be one of: ${FAIRNESS_MODES.join(', ')}`);
  }
  if (typeof record['code'] !== 'string') {
    errors.push('Field "code" must be a string');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const sanitizedMeta = sanitizeCompiledModMeta(
    {
      title: record['title'],
      titleZh: record['titleZh'],
      monkeyPawNote: record['monkeyPawNote'],
      monkeyPawNoteZh: record['monkeyPawNoteZh'],
      category: record['category'],
      iconEmoji: record['iconEmoji'],
      fairnessMode: record['fairnessMode'],
    },
    { fallbackOnTooShort: true },
  );

  const normalizedCode = (record['code'] as string).replace(/\r\n?/g, '\n').trim();
  const candidate: CompiledMod = {
    ...sanitizedMeta,
    code: normalizedCode,
  };

  const parsed = CompiledModSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => {
        const pathStr = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
        return `${pathStr}${issue.message}`;
      }),
    };
  }

  return { ok: true, mod: parsed.data };
}
