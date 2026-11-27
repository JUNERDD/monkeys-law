import type { GamePhase } from '@monkeys-law/shared';

const MODAL_BLOCKING_PHASES: ReadonlySet<GamePhase> = new Set<GamePhase>([
  'WISH_PHASE',
  'COMPILING',
  'CARD_REVEAL',
  'MATCH_AWARDS',
  'WORLD_MAP',
  'PVE_TOWN',
  'PVE_CROSSROADS',
  'STORY_BRIEFING',
  'CHAPTER_COMPLETE',
  'CAMPAIGN_VICTORY',
  'CAMPAIGN_DEFEAT',
]);

const MATCH_ACTIVE_PHASES: ReadonlySet<GamePhase> = new Set<GamePhase>([
  'ROUND_ACTIVE',
  'ROUND_INTRO',
  'ROUND_END',
  'WAVE_CLEAR',
]);

export function isModalBlockingPhase(phase: GamePhase): boolean {
  return MODAL_BLOCKING_PHASES.has(phase);
}

export function isMatchActivePhase(phase: GamePhase): boolean {
  return MATCH_ACTIVE_PHASES.has(phase);
}
