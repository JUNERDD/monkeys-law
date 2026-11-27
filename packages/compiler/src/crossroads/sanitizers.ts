import {
  COMPANION_IDS,
  CROSSROADS_WAVE_TWISTS,
  DEFAULT_PVE_WEAPON_ID,
  ForgedPveGearSchema,
  PVE_ARMORY_WEAPON_IDS,
  PVE_GEAR_ELEMENTS,
  PackedCrossroadsResolutionSchema,
  clamp,
  hash32,
  type CrossroadsEncounterId,
  type CrossroadsWaveTwist,
  type ForgedPveGear,
  type PackedCrossroadsResolution,
  type PveGearElement,
} from '@monkeys-law/shared';
import { sanitizePlainText } from '../schema.js';
import {
  CROSSROADS_GEAR_CURSE_MAX_LEN,
  CROSSROADS_GEAR_FLAVOR_MAX_LEN,
  CROSSROADS_GEAR_NAME_MAX_LEN,
  CROSSROADS_SUMMARY_MAX_LEN,
} from './prompts.js';

// ---------------------------------------------------------------------------
// Strict Stat-Clamped Forged Gear & Crossroads Resolution Sanitizers
// ---------------------------------------------------------------------------

const MAX_NET_STAT_BUDGET = 14;
const STAT_MIN = -4;
const STAT_MAX = 8;
const GOLD_DELTA_MIN = -120;
const GOLD_DELTA_MAX = 120;

const VALID_WEAPON_SET: ReadonlySet<string> = new Set<string>(PVE_ARMORY_WEAPON_IDS);
const VALID_COMPANION_SET: ReadonlySet<string> = new Set<string>(COMPANION_IDS);
const VALID_ELEMENT_SET: ReadonlySet<string> = new Set<string>(PVE_GEAR_ELEMENTS);
const VALID_TWIST_SET: ReadonlySet<string> = new Set<string>(CROSSROADS_WAVE_TWISTS);

/**
 * Truncates a quoted wish or summary cleanly with `…` without cutting Latin words mid-token.
 */
export function truncateQuoteWithEllipsis(text: string, maxLen: number): string {
  const trimmedInput = text.trim();
  if (trimmedInput.length <= maxLen) {
    return trimmedInput;
  }
  const budget = Math.max(1, maxLen - 1);
  const raw = trimmedInput.slice(0, budget).trimEnd();
  const nextChar = trimmedInput[raw.length] ?? '';
  const lastSpace = raw.lastIndexOf(' ');
  const clipped =
    /[A-Za-z0-9]/.test(nextChar) && lastSpace >= Math.floor(maxLen * 0.45)
      ? raw.slice(0, lastSpace).trimEnd()
      : raw;
  return `${clipped.replace(/[,;:]+$/, '')}…`;
}

function clampStatValue(raw: unknown): number {
  const num = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : 0;
  return clamp(num, STAT_MIN, STAT_MAX);
}

function enforceNetStatBudget(stats: { str: number; mag: number; def: number; agi: number }): {
  str: number;
  mag: number;
  def: number;
  agi: number;
} {
  const out = { ...stats };
  const keys = ['str', 'mag', 'def', 'agi'] as const;
  let sum = out.str + out.mag + out.def + out.agi;
  let guard = 0;
  while (sum > MAX_NET_STAT_BUDGET && guard < 40) {
    guard += 1;
    let highestKey: (typeof keys)[number] = 'str';
    for (const k of keys) {
      if (out[k] > out[highestKey]) {
        highestKey = k;
      }
    }
    if (out[highestKey] <= 0) {
      break;
    }
    out[highestKey] -= 1;
    sum -= 1;
  }
  return out;
}

function sanitizeElement(raw: unknown, fallback: PveGearElement = 'none'): PveGearElement {
  return typeof raw === 'string' && VALID_ELEMENT_SET.has(raw) ? (raw as PveGearElement) : fallback;
}

/**
 * Validates and clamps an LLM-forged Weapon or Spirit Companion against strict stat budgets,
 * catalog `baseId` allowlists, plain-text sanitization, and `ForgedPveGearSchema`.
 */
export function sanitizeForgedPveGear(
  raw: unknown,
  encounterId: CrossroadsEncounterId,
  seedKey: string,
): ForgedPveGear | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  const obj = raw as Record<string, unknown>;
  const slot: 'weapon' | 'companion' = obj['slot'] === 'companion' ? 'companion' : 'weapon';
  const rawBaseId = typeof obj['baseId'] === 'string' ? obj['baseId'].trim() : '';
  const baseId =
    slot === 'companion'
      ? VALID_COMPANION_SET.has(rawBaseId)
        ? rawBaseId
        : COMPANION_IDS[hash32(seedKey, 'companion_base') % COMPANION_IDS.length]!
      : VALID_WEAPON_SET.has(rawBaseId)
        ? rawBaseId
        : DEFAULT_PVE_WEAPON_ID;

  const name = sanitizePlainText(obj['name'], CROSSROADS_GEAR_NAME_MAX_LEN);
  const nameZh = sanitizePlainText(obj['nameZh'], CROSSROADS_GEAR_NAME_MAX_LEN);
  const flavor = sanitizePlainText(obj['flavor'], CROSSROADS_GEAR_FLAVOR_MAX_LEN);
  const flavorZh = sanitizePlainText(obj['flavorZh'], CROSSROADS_GEAR_FLAVOR_MAX_LEN);
  const curseSummary = sanitizePlainText(obj['curseSummary'], CROSSROADS_GEAR_CURSE_MAX_LEN);
  const curseSummaryZh = sanitizePlainText(obj['curseSummaryZh'], CROSSROADS_GEAR_CURSE_MAX_LEN);

  if (name.length < 2 || nameZh.length < 2) {
    return undefined;
  }

  const rawDelta =
    obj['statDelta'] && typeof obj['statDelta'] === 'object' && !Array.isArray(obj['statDelta'])
      ? (obj['statDelta'] as Record<string, unknown>)
      : {};
  const clampedDelta = enforceNetStatBudget({
    str: clampStatValue(rawDelta['str']),
    mag: clampStatValue(rawDelta['mag']),
    def: clampStatValue(rawDelta['def']),
    agi: clampStatValue(rawDelta['agi']),
  });

  const element = sanitizeElement(obj['element'], 'fire');
  const procTag = sanitizeElement(obj['procTag'], element);
  const idHash = hash32(`${encounterId}:${name}:${seedKey}`, 'forged_gear')
    .toString(16)
    .slice(0, 8);

  const candidate = {
    id: `forged_${encounterId.slice(0, 20)}_${idHash}`,
    name,
    nameZh,
    flavor: flavor || 'Forged over a suspicious Crossroads campfire.',
    flavorZh: flavorZh || '在可疑的十字路口篝火旁淬炼而成。',
    slot,
    baseId,
    element,
    statDelta: clampedDelta,
    procTag,
    curseSummary: curseSummary || 'The Chronicler smirked while signing the receipt.',
    curseSummaryZh: curseSummaryZh || '编年史官签字时露出了不怀好意的微笑。',
  };

  const checked = ForgedPveGearSchema.safeParse(candidate);
  return checked.success ? checked.data : undefined;
}

export interface ParsedCrossroadsPayload {
  readonly resolution: PackedCrossroadsResolution;
  readonly mutatorConcept?: string;
}

export function parseCrossroadsLlmResponse(
  rawText: string,
  encounterId: CrossroadsEncounterId,
  partyGold: number,
  seedKey: string,
): ParsedCrossroadsPayload | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }
  const obj = parsed as Record<string, unknown>;
  const summary = sanitizePlainText(obj['summary'], CROSSROADS_SUMMARY_MAX_LEN);
  const summaryZh = sanitizePlainText(obj['summaryZh'], CROSSROADS_SUMMARY_MAX_LEN);
  if (summary.length < 6 || summaryZh.length < 4) {
    return null;
  }

  const rawGold =
    typeof obj['goldDelta'] === 'number' && Number.isFinite(obj['goldDelta'])
      ? Math.trunc(obj['goldDelta'])
      : 0;
  const maxDebit = -Math.min(Math.abs(GOLD_DELTA_MIN), Math.max(0, Math.trunc(partyGold)));
  const goldDelta = clamp(rawGold, maxDebit, GOLD_DELTA_MAX);

  const rawTwist = obj['waveTwist'];
  const waveTwist: CrossroadsWaveTwist =
    typeof rawTwist === 'string' && VALID_TWIST_SET.has(rawTwist)
      ? (rawTwist as CrossroadsWaveTwist)
      : 'none';

  const forgedGear =
    obj['forgedGear'] !== undefined
      ? sanitizeForgedPveGear(obj['forgedGear'], encounterId, seedKey)
      : undefined;

  const mutatorConcept =
    typeof obj['mutatorConcept'] === 'string'
      ? sanitizePlainText(obj['mutatorConcept'], 160)
      : undefined;

  const resolutionCandidate = {
    summary,
    summaryZh,
    goldDelta,
    waveTwist,
    ...(forgedGear ? { forgedGear } : {}),
    source: 'gemini' as const,
  };

  const checked = PackedCrossroadsResolutionSchema.safeParse(resolutionCandidate);
  if (!checked.success) {
    return null;
  }

  return {
    resolution: checked.data,
    ...(mutatorConcept && mutatorConcept.length >= 6 ? { mutatorConcept } : {}),
  };
}
