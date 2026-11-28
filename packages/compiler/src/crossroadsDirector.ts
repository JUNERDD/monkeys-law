import {
  PackedCrossroadsResolutionSchema,
  getCrossroadsEncounter,
  hash32,
  type BlindSpotFlagId,
  type CampaignCycle,
  type ConservedEpochState,
  type CrossroadsChoiceTone,
  type CrossroadsEncounterId,
  type DifficultyLevel,
  type FighterId,
  type ForgedPveGear,
  type PackedCrossroadsResolution,
  type SovereignSealId,
} from '@monkeys-law/shared';
import { selectBossFallbackMutator } from './bossFallbackDeck.js';
import {
  CROSSROADS_BARGAIN_JSON_SCHEMA,
  CROSSROADS_BARGAIN_SYSTEM_PROMPT,
  CROSSROADS_SUMMARY_MAX_LEN,
  buildCrossroadsBargainUserPrompt,
  buildCrossroadsMutatorUserPrompt,
  getVisibleCrossroadsChoices,
  isCrossroadsChoiceAvailable,
} from './crossroads/prompts.js';
import { parseCrossroadsLlmResponse, truncateQuoteWithEllipsis } from './crossroads/sanitizers.js';
import { sanitizeSquadNames, type StoryDirectorOptions } from './directorCommon.js';
import { extractFallbackHooks } from './pipeline/helpers.js';
import { runTwoAttemptCompilePipeline } from './pipeline/runner.js';
import type {
  CompilePipelineCommonInput,
  CompileStatus,
  VerifyCandidateFn,
} from './pipeline/types.js';
import { BOSS_MUTATOR_SYSTEM_PROMPT } from './prompts.js';
import { sanitizePlainText, sanitizeWishText, type CompiledMod } from './schema.js';

export {
  CROSSROADS_BARGAIN_JSON_SCHEMA,
  CROSSROADS_BARGAIN_SYSTEM_PROMPT,
  getVisibleCrossroadsChoices,
  isCrossroadsChoiceAvailable,
};

// ---------------------------------------------------------------------------
// Cursed Crossroads Bargain Director (2- or 3-Choice Paradox Insight +
// Free-Text Monkey's Paw Wishes + Optional Verified QuickJS Stage Mutator)
// ---------------------------------------------------------------------------

export const CROSSROADS_BARGAIN_DEFAULT_TIMEOUT_MS = 3500;
export const CROSSROADS_BARGAIN_MAX_OUTPUT_TOKENS = 1024;

export interface CrossroadsBargainInput {
  readonly nodeId: string;
  readonly encounterId: CrossroadsEncounterId;
  readonly choiceId?: string;
  readonly customWishText?: string;
  readonly difficulty: DifficultyLevel;
  readonly partyGold: number;
  readonly squadNames: readonly string[];
  readonly squadFighters: readonly FighterId[];
  readonly chronicleSummary?: string;
  readonly cycle?: CampaignCycle;
  readonly epochState?: ConservedEpochState;
  readonly seed?: string | number;
  readonly existingRuleTitles?: readonly string[];
  readonly round?: number;
}

export interface CrossroadsDirectorOptions extends StoryDirectorOptions {
  /** When true and a custom wish (or AI mutatorConcept) is present, compiles a verified QuickJS Stage Mutator. */
  readonly compileMutator?: boolean;
  readonly verifyCandidate?: VerifyCandidateFn;
  readonly beforeMutatorAttempt?: CompilePipelineCommonInput['beforeAttempt'];
  readonly mutatorTotalBudgetMs?: number;
  readonly dryRunSeed?: number;
  readonly excludeMutatorFallbackIds?: ReadonlySet<string> | readonly string[];
}

export interface CrossroadsBargainOutput {
  readonly resolution: PackedCrossroadsResolution;
  readonly potionsDelta?: number;
  readonly tonicsDelta?: number;
  readonly choiceTone?: CrossroadsChoiceTone;
  readonly grantsSealId?: SovereignSealId;
  readonly grantsBlindSpotFlag?: BlindSpotFlagId;
  readonly compiledMutator?: CompiledMod;
  readonly mutatorStatus?: CompileStatus;
  readonly mutatorFallbackId?: string;
}

function appendWithinMax(base: string, suffix: string, maxLen: number): string {
  const combined = `${base} ${suffix}`.trim();
  return combined.length <= maxLen ? combined : base.slice(0, maxLen);
}

/**
 * Deterministically resolves a Crossroads 2- or 3-choice preset (gating `'paradox_insight'`
 * behind Chronicle II + `requiresCycle2Insight`) or free-text Monkey's Paw wish when offline.
 */
export function getFallbackCrossroadsBargain(
  input: CrossroadsBargainInput,
): CrossroadsBargainOutput {
  const encounter = getCrossroadsEncounter(input.encounterId);
  const cycle: CampaignCycle = input.cycle ?? input.epochState?.cycle ?? 'chronicle_1';
  const rawChosen = input.choiceId
    ? encounter.choices.find((c) => c.id === input.choiceId)
    : undefined;
  const chosenPreset =
    rawChosen && isCrossroadsChoiceAvailable(rawChosen, input.epochState, cycle)
      ? rawChosen
      : undefined;
  const outcome = chosenPreset?.fallbackOutcome ?? encounter.defaultCustomFallbackOutcome;
  const squadNames = sanitizeSquadNames(input.squadNames);
  const leaderName = squadNames[0]!;
  const cleanWish = input.customWishText ? sanitizeWishText(input.customWishText) : '';

  let summary = sanitizePlainText(outcome.summary, CROSSROADS_SUMMARY_MAX_LEN);
  let summaryZh = sanitizePlainText(outcome.summaryZh, CROSSROADS_SUMMARY_MAX_LEN);

  if (cleanWish.length > 0) {
    const shortWish = truncateQuoteWithEllipsis(cleanWish, 42);
    summary = appendWithinMax(
      summary,
      `(${leaderName} wished: "${shortWish}")`,
      CROSSROADS_SUMMARY_MAX_LEN,
    );
    summaryZh = appendWithinMax(
      summaryZh,
      `（${leaderName} 许愿：「${shortWish}」）`,
      CROSSROADS_SUMMARY_MAX_LEN,
    );
  }

  const maxDebit = -Math.max(0, Math.trunc(input.partyGold));
  const goldDelta =
    outcome.goldDelta < 0 ? Math.max(outcome.goldDelta, maxDebit) : outcome.goldDelta;

  let forgedGear: ForgedPveGear | undefined = outcome.forgedGear;
  if (forgedGear && cleanWish.length > 0) {
    const hashSuffix = hash32(`${input.nodeId}:${cleanWish}:${String(input.seed ?? 0)}`, 'xfg')
      .toString(16)
      .slice(0, 6);
    forgedGear = {
      ...forgedGear,
      id: `${forgedGear.id.slice(0, 52)}_${hashSuffix}`,
    };
  }

  const resolution = PackedCrossroadsResolutionSchema.parse({
    summary: summary || 'The Cursed Paw seals your Crossroads bargain!',
    summaryZh: summaryZh || '诅咒猴爪盖章敲定了你的十字路口交易！',
    goldDelta,
    waveTwist: outcome.waveTwist,
    ...(forgedGear ? { forgedGear } : {}),
    source: 'fallback',
  });

  return {
    resolution,
    ...(outcome.potionsDelta !== undefined ? { potionsDelta: outcome.potionsDelta } : {}),
    ...(outcome.tonicsDelta !== undefined ? { tonicsDelta: outcome.tonicsDelta } : {}),
    ...(chosenPreset?.tone !== undefined ? { choiceTone: chosenPreset.tone } : {}),
    ...(chosenPreset?.grantsSealId !== undefined
      ? { grantsSealId: chosenPreset.grantsSealId }
      : {}),
    ...(chosenPreset?.grantsBlindSpotFlag !== undefined
      ? { grantsBlindSpotFlag: chosenPreset.grantsBlindSpotFlag }
      : {}),
  };
}

/**
 * Resolves a Cursed Crossroads preset choice (2-choice slapstick or 3rd Chronicle II
 * Paradox Insight) or free-text Monkey's Paw Bargain wish via LLM and optionally compiles
 * a verified QuickJS Stage Mutator for the next stage.
 */
export async function generateCrossroadsBargain(
  input: CrossroadsBargainInput,
  opts?: CrossroadsDirectorOptions,
): Promise<CrossroadsBargainOutput> {
  const fallback = getFallbackCrossroadsBargain(input);
  const encounter = getCrossroadsEncounter(input.encounterId);
  const provider = opts?.provider;
  const seedKey = `${input.nodeId}:${input.encounterId}:${String(input.seed ?? 0)}`;
  const cleanWish = input.customWishText ? sanitizeWishText(input.customWishText) : '';

  let resolution: PackedCrossroadsResolution = fallback.resolution;
  let potionsDelta = fallback.potionsDelta;
  let tonicsDelta = fallback.tonicsDelta;
  let mutatorConcept: string | undefined = cleanWish.length > 0 ? cleanWish : undefined;

  if (provider && !opts?.signal?.aborted) {
    try {
      const response = await provider.generateJson({
        systemPrompt: CROSSROADS_BARGAIN_SYSTEM_PROMPT,
        userPrompt: buildCrossroadsBargainUserPrompt(input),
        timeoutMs: opts?.timeoutMs ?? CROSSROADS_BARGAIN_DEFAULT_TIMEOUT_MS,
        maxOutputTokens: CROSSROADS_BARGAIN_MAX_OUTPUT_TOKENS,
        signal: opts?.signal,
        taskTier: cleanWish.length > 0 ? 'forge' : 'narrative',
        responseJsonSchema: CROSSROADS_BARGAIN_JSON_SCHEMA,
      });

      const parsed = parseCrossroadsLlmResponse(
        response.rawText,
        input.encounterId,
        input.partyGold,
        seedKey,
      );
      if (parsed) {
        resolution = parsed.resolution;
        potionsDelta = undefined;
        tonicsDelta = undefined;
        if (parsed.mutatorConcept) {
          mutatorConcept = parsed.mutatorConcept;
        }
      }
    } catch {
      // Degrade cleanly to deterministic catalog fallback
    }
  }

  const baseMeta = {
    ...(potionsDelta !== undefined ? { potionsDelta } : {}),
    ...(tonicsDelta !== undefined ? { tonicsDelta } : {}),
    ...(fallback.choiceTone !== undefined ? { choiceTone: fallback.choiceTone } : {}),
    ...(fallback.grantsSealId !== undefined ? { grantsSealId: fallback.grantsSealId } : {}),
    ...(fallback.grantsBlindSpotFlag !== undefined
      ? { grantsBlindSpotFlag: fallback.grantsBlindSpotFlag }
      : {}),
  };

  if (
    opts?.compileMutator !== true ||
    mutatorConcept === undefined ||
    mutatorConcept.length === 0 ||
    opts.signal?.aborted
  ) {
    return { resolution, ...baseMeta };
  }

  const verifiedConcept = mutatorConcept;

  const mutatorOutcome = await runTwoAttemptCompilePipeline({
    common: {
      ...(provider ? { provider } : {}),
      ...(opts.beforeMutatorAttempt ? { beforeAttempt: opts.beforeMutatorAttempt } : {}),
      ...(opts.verifyCandidate ? { verifyCandidate: opts.verifyCandidate } : {}),
      ...(opts.signal ? { signal: opts.signal } : {}),
      ...(opts.mutatorTotalBudgetMs !== undefined
        ? { totalBudgetMs: opts.mutatorTotalBudgetMs }
        : {}),
      ...(opts.dryRunSeed !== undefined ? { dryRunSeed: opts.dryRunSeed } : {}),
      fallbackOnly: !provider && !opts.beforeMutatorAttempt,
    },
    systemPrompt: BOSS_MUTATOR_SYSTEM_PROMPT,
    attempt1TaskTier: 'forge',
    attempt2TaskTier: 'apex_forge',
    buildUserPrompt: () =>
      buildCrossroadsMutatorUserPrompt({
        encounterNpc: encounter.npcName,
        wishOrConcept: verifiedConcept,
        difficulty: input.difficulty,
        ...(input.existingRuleTitles ? { existingRuleTitles: input.existingRuleTitles } : {}),
        ...(input.round !== undefined ? { round: input.round } : {}),
      }),
    dryRunOpts: {
      wisherId: 'p_hero_1',
      mode: 'pve',
      ...(opts.dryRunSeed !== undefined ? { matchSeed: opts.dryRunSeed } : {}),
    },
    selectFallback: () => {
      const card = selectBossFallbackMutator(
        'warden_crag',
        seedKey,
        opts.excludeMutatorFallbackIds,
        'slapstick',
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
    abortLabelPrefix: 'Crossroads mutator compile',
  });

  return {
    resolution,
    ...baseMeta,
    ...(mutatorOutcome.aborted
      ? {}
      : {
          compiledMutator: mutatorOutcome.mod,
          mutatorStatus: mutatorOutcome.status,
          ...(mutatorOutcome.fallbackId !== undefined
            ? { mutatorFallbackId: mutatorOutcome.fallbackId }
            : {}),
        }),
  };
}
