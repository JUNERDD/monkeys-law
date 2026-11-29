import type { GamePhase, PackedPveState } from '@monkeys-law/shared';

const MATCH_MODAL_PHASES: ReadonlySet<GamePhase> = new Set<GamePhase>([
  'WISH_PHASE',
  'COMPILING',
  'CARD_REVEAL',
  'MATCH_AWARDS',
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
  return (
    phase === 'WORLD_MAP' ||
    phase === 'PVE_TOWN' ||
    phase === 'PVE_CROSSROADS' ||
    isBlockingMatchModalPhase(phase)
  );
}

export function isMatchActivePhase(phase: GamePhase): boolean {
  return MATCH_ACTIVE_PHASES.has(phase);
}

/** Older servers may still send a clear interval and a countdown between PvE waves. */
export function getCombatPresentationPhase(
  phase: GamePhase,
  pveState: PackedPveState | null | undefined,
): GamePhase {
  return pveState && (phase === 'WAVE_CLEAR' || (phase === 'ROUND_INTRO' && pveState.waveIndex > 1))
    ? 'ROUND_ACTIVE'
    : phase;
}

export function isBlockingMatchModalPhase(phase: GamePhase): boolean {
  return MATCH_MODAL_PHASES.has(phase);
}
