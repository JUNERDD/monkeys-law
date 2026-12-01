import { inferBossCounterStyle, selectBossFallbackMutator } from './bossFallbackDeck.js';
import type { DryRunVerifyOptions } from './dryRunVerifier.js';
import { selectFallbackCard } from './fallbackDeck.js';
import { extractFallbackHooks } from './pipeline/helpers.js';
import { runTwoAttemptCompilePipeline } from './pipeline/runner.js';
import type {
  CompileBossMutatorInput,
  CompileBossMutatorResult,
  CompilePipelineInput,
  CompilePipelineResult,
} from './pipeline/types.js';
import {
  BOSS_MUTATOR_SYSTEM_PROMPT,
  MONKEY_PAW_SYSTEM_PROMPT,
  buildBossMutatorUserPrompt,
  buildWishUserPrompt,
} from './prompts.js';

export type {
  BeforeAttemptResult,
  CompileBossMutatorInput,
  CompileBossMutatorResult,
  CompilePipelineCommonInput,
  CompilePipelineInput,
  CompilePipelineResult,
  CompileStatus,
  VerifyCandidateFn,
} from './pipeline/types.js';

// ---------------------------------------------------------------------------
// Public Compile Pipeline Orchestrators (Wish & Boss Chaos Mutator)
// ---------------------------------------------------------------------------

/**
 * Orchestrates the full Monkey's Paw AI Referee compile lifecycle within a hard
 * `<= 8s` total budget (`Attempt 1: 4.5s` + at most 1 self-heal `Attempt 2: 3.0s`).
 */
export async function compileWish(input: CompilePipelineInput): Promise<CompilePipelineResult> {
  const fallbackSeed =
    input.fallbackSeedKey ?? `${input.wishEpoch}:${input.wisherId}:${input.wishText}`;

  const dryRunOpts: DryRunVerifyOptions = {
    wisherId: input.wisherId,
    ...(input.dryRunSeed !== undefined ? { matchSeed: input.dryRunSeed } : {}),
  };

  const outcome = await runTwoAttemptCompilePipeline({
    common: input,
    systemPrompt: MONKEY_PAW_SYSTEM_PROMPT,
    buildUserPrompt: () =>
      buildWishUserPrompt({
        wishText: input.wishText,
        wisherName: input.wisherName,
        wisherId: input.wisherId,
        round: input.round,
        existingRuleTitles: input.existingRuleTitles,
      }),
    dryRunOpts,
    selectFallback: () => {
      const card = selectFallbackCard(fallbackSeed, input.excludeFallbackIds);
      const { id: fallbackId, ...mod } = card;
      return {
        fallbackId,
        mod,
        hooks: extractFallbackHooks(card),
      };
    },
    abortLabelPrefix: 'Compile',
  });

  return {
    ...outcome,
    wishEpoch: input.wishEpoch,
  };
}

/**
 * Orchestrates the difficulty-scaled PvE Boss Chaos Mutator compile lifecycle using
 * the shared 2-attempt self-heal + budget state machine (`BOSS_MUTATOR_SYSTEM_PROMPT` +
 * `buildBossMutatorUserPrompt`), degrading deterministically to `selectBossFallbackMutator`.
 */
export async function compileBossMutator(
  input: CompileBossMutatorInput,
): Promise<CompileBossMutatorResult> {
  const fallbackSeed = input.fallbackSeedKey ?? `${input.epoch}:${input.bossId}`;
  const preferredCounterStyle = inferBossCounterStyle(input.combatTelemetry);

  const dryRunOpts: DryRunVerifyOptions = {
    wisherId: `boss_${input.bossId}`,
    mode: 'pve',
    bossId: input.bossId,
    ...(input.missionId !== undefined ? { missionId: input.missionId } : {}),
    ...(input.dryRunSeed !== undefined ? { matchSeed: input.dryRunSeed } : {}),
  };

  const outcome = await runTwoAttemptCompilePipeline({
    common: input,
    systemPrompt: BOSS_MUTATOR_SYSTEM_PROMPT,
    attempt1TaskTier: input.difficulty === 'nightmare' ? 'apex_forge' : 'forge',
    attempt2TaskTier: 'apex_forge',
    buildUserPrompt: () =>
      buildBossMutatorUserPrompt({
        bossName: input.bossName,
        bossId: input.bossId,
        chapterTitle: input.chapterTitle,
        difficulty: input.difficulty,
        mapId: input.mapId,
        ...(input.existingRuleTitles ? { existingRuleTitles: input.existingRuleTitles } : {}),
        ...(input.round !== undefined ? { round: input.round } : {}),
        ...(input.chronicleSummary ? { chronicleSummary: input.chronicleSummary } : {}),
        ...(input.combatTelemetry ? { combatTelemetry: input.combatTelemetry } : {}),
        ...(input.customCurseWish ? { customCurseWish: input.customCurseWish } : {}),
      }),
    dryRunOpts,
    selectFallback: () => {
      const card = selectBossFallbackMutator(
        input.bossId,
        fallbackSeed,
        input.excludeFallbackIds,
        preferredCounterStyle,
      );
      const {
        id: fallbackId,
        flavor: _flavor,
        counterStyle: _counterStyle,
        bossAffinities: _affinities,
        ...mod
      } = card;
      return {
        fallbackId,
        mod,
        hooks: extractFallbackHooks(card),
      };
    },
    abortLabelPrefix: 'Boss mutator compile',
  });

  return {
    ...outcome,
    epoch: input.epoch,
  };
}

export function isWishEpochCurrent(resultEpoch: string, currentEpoch: string): boolean {
  return resultEpoch === currentEpoch;
}
