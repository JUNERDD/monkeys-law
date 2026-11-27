import { FIGHTER_IDS, type FighterId } from '@monkeys-law/shared';
import type { LlmProviderAdapter } from './providers.js';
import { sanitizePlainText } from './schema.js';

// ---------------------------------------------------------------------------
// Shared Story & Oracle Director Types & Squad Sanitizers
// ---------------------------------------------------------------------------

export interface StoryDirectorOptions {
  readonly provider?: LlmProviderAdapter;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

export function sanitizeSquadNames(names: readonly string[]): string[] {
  const cleaned: string[] = [];
  for (const raw of names.slice(0, 6)) {
    const clean = sanitizePlainText(raw, 24);
    if (clean.length > 0) {
      cleaned.push(clean);
    }
  }
  return cleaned.length > 0 ? cleaned : ['Heroes'];
}

export function sanitizeFighterList(fighters: readonly FighterId[]): FighterId[] {
  const valid: FighterId[] = [];
  for (const id of fighters.slice(0, 6)) {
    if (FIGHTER_IDS.includes(id)) {
      valid.push(id);
    }
  }
  return valid.length > 0 ? valid : ['bramble'];
}
