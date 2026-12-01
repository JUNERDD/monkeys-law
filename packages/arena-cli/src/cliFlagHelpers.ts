import {
  MatchModeSchema,
  SketchCommitPayloadSchema,
  SketchGamepadPresetSchema,
  SketchKindSchema,
  isPlainRecord,
  type MatchMode,
} from '@monkeys-law/shared';

export interface FlagParseResult {
  readonly positionals: string[];
  readonly flags: Map<string, string>;
}

export function parseFlags(tokens: readonly string[]): FlagParseResult {
  const positionals: string[] = [];
  const flags = new Map<string, string>();
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === undefined) continue;
    if (token === '-h' || token === '--help') {
      flags.set('help', 'true');
      continue;
    }
    if (!token.startsWith('--')) {
      positionals.push(token);
      continue;
    }
    const eqIdx = token.indexOf('=');
    if (eqIdx !== -1) {
      const key = token.slice(2, eqIdx);
      const val = token.slice(eqIdx + 1);
      if (key.length === 0) throw new Error(`Invalid flag "${token}"`);
      flags.set(key, val);
      continue;
    }
    const key = token.slice(2);
    const next = tokens[i + 1];
    if (key.length === 0 || next === undefined) {
      throw new Error(`Flag --${key} requires a value`);
    }
    flags.set(key, next);
    i += 1;
  }
  return { positionals, flags };
}

export function assertAllowedFlags(flags: Map<string, string>, allowed: ReadonlySet<string>): void {
  for (const key of flags.keys()) {
    if (!allowed.has(key)) throw new Error(`Unknown flag "--${key}"`);
  }
}

export function parseBoolFlag(raw: string, flag: string): boolean {
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  throw new Error(`Flag --${flag} expects "true" or "false"`);
}

export function parseFiniteNumFlag(raw: string, flag: string): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`Flag --${flag} expects a finite number`);
  return value;
}

export function parseIntFlag(raw: string, flag: string): number {
  const value = parseFiniteNumFlag(raw, flag);
  if (!Number.isInteger(value)) throw new Error(`Flag --${flag} expects an integer`);
  return value;
}

export function parseNullableSlotFlag(raw: string): string | null {
  const lower = raw.trim().toLowerCase();
  return lower === 'none' || lower === 'null' ? null : raw.trim();
}

export function parseMatchModeFlag(raw: string): MatchMode {
  const lower = raw.trim().toLowerCase();
  if (lower === 'pvp') return 'standard';
  if (lower === 'pve') return 'pve_campaign';
  const parsed = MatchModeSchema.safeParse(lower);
  if (!parsed.success) throw new Error(`Invalid --mode "${raw}"`);
  return parsed.data;
}

export function parseSketchPresetFlag(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed) as unknown;
    } catch {
      throw new Error('Flag --sketch-preset contains invalid JSON');
    }
    if (SketchCommitPayloadSchema.safeParse(parsed).success) return parsed;
    const preset = SketchGamepadPresetSchema.safeParse(parsed);
    if (preset.success) return { gamepadPreset: preset.data };
    throw new Error('Flag --sketch-preset JSON is not a valid sketch payload or gamepadPreset');
  }
  const kind = SketchKindSchema.safeParse(trimmed);
  if (!kind.success) throw new Error(`Invalid --sketch-preset "${raw}"`);
  return { gamepadPreset: { kind: kind.data, sizeRatio: 0.5, angleRad: 0 } };
}

const PVE_STRING_FLAG_MAP: readonly [string, string][] = [
  ['node', 'nodeId'],
  ['npc', 'npcId'],
  ['buff', 'buffId'],
  ['bounty', 'bountyId'],
  ['offer', 'offerId'],
  ['item-kind', 'itemKind'],
  ['item-id', 'itemId'],
  ['stat', 'stat'],
  ['weapon', 'weaponId'],
  ['relic', 'relicId'],
  ['choice', 'choiceId'],
  ['mission', 'missionId'],
  ['pack', 'packId'],
  ['event', 'eventKind'],
  ['aggression', 'aggression'],
  ['epoch', 'epoch'],
];

export function buildPveActionFromFlags(flags: Map<string, string>): Record<string, unknown> {
  const payloadRaw = flags.get('payload');
  let base: Record<string, unknown> = {};
  if (payloadRaw !== undefined) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(payloadRaw) as unknown;
    } catch {
      throw new Error('Flag --payload must be valid JSON');
    }
    if (!isPlainRecord(parsed)) throw new Error('Flag --payload must be a JSON object');
    base = { ...parsed };
  }
  const actionKind = flags.get('action');
  if (actionKind !== undefined) base['kind'] = actionKind;
  for (const [flag, key] of PVE_STRING_FLAG_MAP) {
    const val = flags.get(flag);
    if (val !== undefined) base[key] = val;
  }
  const companion = flags.get('companion');
  if (companion !== undefined) base['companionId'] = parseNullableSlotFlag(companion);
  const focus = flags.get('focus');
  if (focus !== undefined) base['focusHeroSlot'] = parseNullableSlotFlag(focus);
  const side = flags.get('side');
  if (side !== undefined) base['side'] = parseIntFlag(side, 'side');
  const text = flags.get('text') ?? flags.get('wish');
  if (text !== undefined) {
    base[base['kind'] === 'submit_crossroads_bargain' ? 'customWishText' : 'wishText'] = text;
  }
  return base;
}
