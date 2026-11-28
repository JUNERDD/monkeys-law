import type { GamePhase, PackedPveState } from '@monkeys-law/shared';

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

export function isWalkableTownPhase(
  phase: GamePhase,
  pveState: PackedPveState | null | undefined,
): boolean {
  return phase === 'PVE_TOWN' && pveState?.stageStyle === 'walkable_town';
}

export function isInteractiveCutsceneActive(pveState?: PackedPveState | null): boolean {
  const mode = pveState?.activeCutscene?.mode;
  return mode === 'playable_setpiece' || mode === 'non_blocking_overlay';
}

export function isModalBlockingPhase(phase: GamePhase, pveState?: PackedPveState | null): boolean {
  if (isWalkableTownPhase(phase, pveState)) return false;
  if (isInteractiveCutsceneActive(pveState)) return false;
  return MODAL_BLOCKING_PHASES.has(phase);
}

export function isMatchActivePhase(phase: GamePhase): boolean {
  return MATCH_ACTIVE_PHASES.has(phase);
}
