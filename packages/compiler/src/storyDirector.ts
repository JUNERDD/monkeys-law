import {
  FIGHTER_IDS,
  StoryDialogueLineSchema,
  getCampaignMission,
  getDifficultyPreset,
  normalizeCampaignMissionId,
  normalizeDifficultyLevel,
  type CampaignCycle,
  type CampaignMissionId,
  type CampaignRelicId,
  type ConservedEpochState,
  type DifficultyLevel,
  type EasterEggId,
  type FighterId,
  type MainChapterId,
  type StoryDialogueLine,
} from '@monkeys-law/shared';
import { sanitizeSquadNames, type StoryDirectorOptions } from './directorCommon.js';
import { sanitizePlainText } from './schema.js';
import {
  ALLOWED_PORTRAIT_ID_SET,
  STORY_BRIEFING_SYSTEM_PROMPT,
  STORY_SPEAKER_MAX_LEN,
  STORY_TEXT_MAX_LEN,
  buildStoryBriefingUserPrompt,
  getStoryBriefingSystemPrompt,
  resolveEffectiveCycle,
  resolveEffectiveStoryBriefing,
} from './story/prompts.js';

export type { StoryDirectorOptions } from './directorCommon.js';
export {
  ALLOWED_PORTRAIT_ID_SET,
  STORY_BRIEFING_SYSTEM_PROMPT,
  getStoryBriefingSystemPrompt,
} from './story/prompts.js';

// Re-export Oracle Director & Boss Mutator Prompts so existing submodule imports remain intact
export {
  FALLBACK_ORACLE_PROPHECIES,
  ORACLE_PROPHECY_DEFAULT_TIMEOUT_MS,
  ORACLE_PROPHECY_JSON_SCHEMA,
  ORACLE_PROPHECY_MAX_OUTPUT_TOKENS,
  generateOracleProphecy,
  getFallbackOracleProphecy,
  type OracleProphecyInput,
  type OracleProphecyOutput,
  type OracleProphecyTemplate,
} from './oracleDirector.js';

export {
  BOSS_MUTATOR_SYSTEM_PROMPT,
  buildBossMutatorUserPrompt,
  type BossMutatorPromptInput,
  type BuildBossMutatorPromptInput,
} from './prompts.js';

// ---------------------------------------------------------------------------
// Story Briefing Constants & JSON Schema
// ---------------------------------------------------------------------------

export const STORY_BRIEFING_DEFAULT_TIMEOUT_MS = 3500;
export const STORY_BRIEFING_MAX_OUTPUT_TOKENS = 1024;

const VEIL_EXEMPT_PORTRAIT_SET: ReadonlySet<string> = new Set<string>([
  'referee',
  'oracle',
  'archon_null',
  ...FIGHTER_IDS,
]);

/**
 * JSON Schema passed via `responseJsonSchema` to Gemini Interactions API
 * for dynamic bilingual co-op story briefings.
 */
export const STORY_BRIEFING_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    lines: {
      type: 'array',
      minItems: 2,
      maxItems: 4,
      items: {
        type: 'object',
        properties: {
          speaker: { type: 'string', minLength: 1, maxLength: STORY_SPEAKER_MAX_LEN },
          speakerZh: { type: 'string', minLength: 1, maxLength: STORY_SPEAKER_MAX_LEN },
          portraitId: { type: 'string', minLength: 1, maxLength: 64 },
          text: { type: 'string', minLength: 1, maxLength: STORY_TEXT_MAX_LEN },
          textZh: { type: 'string', minLength: 1, maxLength: STORY_TEXT_MAX_LEN },
        },
        required: ['speaker', 'speakerZh', 'portraitId', 'text', 'textZh'],
        additionalProperties: false,
      },
    },
  },
  required: ['lines'],
  additionalProperties: false,
};

export interface StoryBriefingInput {
  readonly missionId: CampaignMissionId;
  readonly difficulty: DifficultyLevel;
  readonly squadNames: readonly string[];
  readonly squadFighters: readonly FighterId[];
  readonly activeRelicIds?: readonly CampaignRelicId[];
  readonly completedChapters?: readonly MainChapterId[];
  readonly discoveredSecrets?: readonly EasterEggId[];
  /** Compact run chronicle digest roasting actual squad blunders, MVPs, and past Crossroads bargains. */
  readonly chronicleSummary?: string;
  /** Optional campaign cycle (`chronicle_1` Veil, `chronicle_2` Rewind INV-3, `convergence_act5` Unwritten Dawn). */
  readonly cycle?: CampaignCycle;
  /** Optional conserved two-cycle epoch state (also supplies `cycle` when `cycle` is omitted). */
  readonly epochState?: ConservedEpochState;
}

export interface StoryBriefingOutput {
  /** Wire source tag matching shared PvE narrative contract (`'gemini' | 'fallback'`). */
  readonly source: 'gemini' | 'fallback';
  readonly lines: readonly StoryDialogueLine[];
}

function sanitizePortraitId(raw: unknown, fallbackPortraitId: string): string {
  if (typeof raw === 'string') {
    const cleaned = sanitizePlainText(raw, 64).trim();
    if (ALLOWED_PORTRAIT_ID_SET.has(cleaned)) {
      return cleaned;
    }
  }
  return ALLOWED_PORTRAIT_ID_SET.has(fallbackPortraitId) ? fallbackPortraitId : 'referee';
}

function appendWithinLimit(base: string, suffix: string, maxLen: number): string {
  const combined = `${base} ${suffix}`.trim();
  if (combined.length <= maxLen) {
    return combined;
  }
  return base.slice(0, maxLen);
}

// ---------------------------------------------------------------------------
// Story Briefing Director (LLM + Instant Curated Bilingual Fallback)
// ---------------------------------------------------------------------------

/**
 * Builds the deterministic curated bilingual story briefing from `@monkeys-law/shared`,
 * cycle-aware (`chronicle_1`, `chronicle_2` INV-3 Temporal Veil, `convergence_act5`) and
 * personalized with squad/difficulty stakes while preserving line 0's `audioClipId`.
 */
export function getFallbackStoryBriefing(input: StoryBriefingInput): readonly StoryDialogueLine[] {
  const missionId = normalizeCampaignMissionId(input.missionId);
  const difficulty = normalizeDifficultyLevel(input.difficulty);
  const mission = getCampaignMission(missionId);
  const diffPreset = getDifficultyPreset(difficulty);
  const cycle = resolveEffectiveCycle(input);
  const squadNames = sanitizeSquadNames(input.squadNames);
  const leaderName = squadNames[0]!;
  const squadSummaryEn =
    squadNames.length === 1 ? leaderName : `${leaderName}'s ${squadNames.length}-hero squad`;
  const squadSummaryZh =
    squadNames.length === 1 ? leaderName : `${leaderName} 的 ${squadNames.length} 人小队`;

  const curated = resolveEffectiveStoryBriefing(mission, cycle);
  const lastIdx = curated.length - 1;

  return curated.map((line, idx): StoryDialogueLine => {
    let text = sanitizePlainText(line.text, STORY_TEXT_MAX_LEN);
    let textZh = sanitizePlainText(line.textZh, STORY_TEXT_MAX_LEN);
    const portraitId = sanitizePortraitId(line.portraitId, 'referee');

    // Personalize the final line while honoring INV-3 Temporal Veil for past speakers in Chronicle II
    if (idx === lastIdx) {
      const obeyTemporalVeil = cycle === 'chronicle_2' && !VEIL_EXEMPT_PORTRAIT_SET.has(portraitId);
      const enTag = obeyTemporalVeil
        ? `[${diffPreset.name}] Hold the Temporal Veil, wayfarers!`
        : `[${diffPreset.name}] Ready up, ${squadSummaryEn}!`;
      const zhTag = obeyTemporalVeil
        ? `【${diffPreset.nameZh}】披稳溯时无名纱，旅人备战！`
        : `【${diffPreset.nameZh}】${squadSummaryZh}，全员备战！`;
      text = appendWithinLimit(text, enTag, STORY_TEXT_MAX_LEN);
      textZh = appendWithinLimit(textZh, zhTag, STORY_TEXT_MAX_LEN);
    }

    return {
      speaker: sanitizePlainText(line.speaker, STORY_SPEAKER_MAX_LEN) || 'Arena Referee',
      speakerZh: sanitizePlainText(line.speakerZh, STORY_SPEAKER_MAX_LEN) || '竞技场裁判',
      portraitId,
      text: text || 'Hold the stage and claim the Crown shard!',
      textZh: textZh || '守住舞台，夺回星冠碎片！',
      ...(idx === 0 && line.audioClipId ? { audioClipId: line.audioClipId } : {}),
    };
  });
}

/**
 * Parses and sanitizes raw LLM JSON output for a story briefing.
 * Accepts both the canonical `{ "lines": [...] }` object wrapper and a bare JSON array `[...]`
 * while enforcing strict Zod validation, length bounds, and HTML/bidi/Zalgo sanitization.
 */
export function parseStoryBriefingLines(
  rawText: string,
  curatedBriefing: readonly StoryDialogueLine[],
): StoryDialogueLine[] | null {
  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(rawText);
  } catch {
    return null;
  }

  let rawLines: unknown[];
  if (Array.isArray(parsedRaw)) {
    rawLines = parsedRaw;
  } else if (
    parsedRaw &&
    typeof parsedRaw === 'object' &&
    Array.isArray((parsedRaw as { lines?: unknown }).lines)
  ) {
    rawLines = (parsedRaw as { lines: unknown[] }).lines;
  } else {
    return null;
  }

  const leadAudioClipId = curatedBriefing[0]?.audioClipId;
  const sanitizedLines: StoryDialogueLine[] = [];
  for (let i = 0; i < Math.min(4, rawLines.length); i++) {
    const rawLine = rawLines[i] as Record<string, unknown> | null | undefined;
    if (!rawLine || typeof rawLine !== 'object' || Array.isArray(rawLine)) {
      continue;
    }

    const curatedRef = curatedBriefing[i] ?? curatedBriefing[0];
    const candidate = {
      speaker: sanitizePlainText(rawLine['speaker'], STORY_SPEAKER_MAX_LEN),
      speakerZh: sanitizePlainText(rawLine['speakerZh'], STORY_SPEAKER_MAX_LEN),
      portraitId: sanitizePortraitId(rawLine['portraitId'], curatedRef?.portraitId ?? 'referee'),
      text: sanitizePlainText(rawLine['text'], STORY_TEXT_MAX_LEN),
      textZh: sanitizePlainText(rawLine['textZh'], STORY_TEXT_MAX_LEN),
      ...(sanitizedLines.length === 0 && leadAudioClipId ? { audioClipId: leadAudioClipId } : {}),
    };

    const checked = StoryDialogueLineSchema.safeParse(candidate);
    if (checked.success) {
      sanitizedLines.push(checked.data);
    }
  }

  return sanitizedLines.length >= 2 ? sanitizedLines : null;
}

/**
 * Generates a dynamic bilingual story briefing via LLM (`STORY_BRIEFING_JSON_SCHEMA`),
 * sanitizing all text and preserving line 0's `audioClipId`.
 * Instantly degrades to curated squad-personalized fallback when offline, unconfigured, timed out, or invalid.
 */
export async function generateStoryBriefing(
  input: StoryBriefingInput,
  opts?: StoryDirectorOptions,
): Promise<StoryBriefingOutput> {
  const fallbackLines = getFallbackStoryBriefing(input);
  const provider = opts?.provider;
  if (!provider) {
    return { source: 'fallback', lines: fallbackLines };
  }

  const mission = getCampaignMission(normalizeCampaignMissionId(input.missionId));
  const cycle = resolveEffectiveCycle(input);
  const curated = resolveEffectiveStoryBriefing(mission, cycle);

  try {
    const response = await provider.generateJson({
      systemPrompt: getStoryBriefingSystemPrompt(cycle),
      userPrompt: buildStoryBriefingUserPrompt(input),
      timeoutMs: opts.timeoutMs ?? STORY_BRIEFING_DEFAULT_TIMEOUT_MS,
      maxOutputTokens: STORY_BRIEFING_MAX_OUTPUT_TOKENS,
      signal: opts.signal,
      taskTier: 'narrative',
      responseJsonSchema: STORY_BRIEFING_JSON_SCHEMA,
    });

    const sanitizedLines = parseStoryBriefingLines(response.rawText, curated);
    if (!sanitizedLines) {
      return { source: 'fallback', lines: fallbackLines };
    }

    return { source: 'gemini', lines: sanitizedLines };
  } catch {
    return { source: 'fallback', lines: fallbackLines };
  }
}

export { STORY_BRIEFING_SYSTEM_PROMPT as _DEFAULT_STORY_BRIEFING_SYSTEM_PROMPT };
