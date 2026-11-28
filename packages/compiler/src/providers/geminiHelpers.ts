import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_APEX_FORGE_MODEL,
  GEMINI_BANTER_MODEL,
  type LlmTaskTier,
} from './types.js';

// ---------------------------------------------------------------------------
// Gemini Interactions API Helpers & Markdown Fence Stripping
// ---------------------------------------------------------------------------

const GEMINI_4_MODEL_RE = /(?:^|\/)gemini-4(?:[-.]|$)/i;
const DEPRECATED_GEMINI_MODEL_RE = /(?:^|\/)gemini-(?:live-)?(?:1\.5|2\.0|2\.5)(?:[-.]|$)/i;

/**
 * Resolves the effective Gemini model for a given `taskTier` when the adapter is configured
 * with the default `gemini-4-hydrogen` tier. Explicit custom model pins remain untouched.
 */
export function resolveGeminiTaskModel(configuredModel: string, taskTier?: LlmTaskTier): string {
  if (!taskTier || configuredModel.trim().toLowerCase() !== DEFAULT_GEMINI_MODEL) {
    return configuredModel;
  }
  switch (taskTier) {
    case 'banter':
      return GEMINI_BANTER_MODEL;
    case 'apex_forge':
      return GEMINI_APEX_FORGE_MODEL;
    case 'narrative':
    case 'forge':
      return DEFAULT_GEMINI_MODEL;
  }
}

/**
 * Returns the fastest valid `thinking_level` for the target Gemini model on the Interactions API.
 * Gemini 4 models (`gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-argon`, `gemini-4-carbon`)
 * and `gemini-3.1-flash-lite` reject `"minimal"` and require at least `"low"`.
 * Only `gemini-3.5-flash-lite` uses `"minimal"`.
 */
export function getGeminiThinkingLevel(model: string): 'minimal' | 'low' {
  return model.trim().toLowerCase() === 'gemini-3.5-flash-lite' ? 'minimal' : 'low';
}

/** Returns true when a model ID targets the Gemini 4 family (direct or via gateway like OpenRouter). */
export function isGemini4Model(model: string): boolean {
  return GEMINI_4_MODEL_RE.test(model.trim());
}

/**
 * Returns true for deprecated legacy Gemini model generations (`gemini-2.5-*`, `gemini-2.0-*`,
 * `gemini-1.5-*`, including `models/` or gateway prefixes) that must be excluded from model discovery.
 */
export function isDeprecatedGeminiModel(model: string): boolean {
  return DEPRECATED_GEMINI_MODEL_RE.test(model.trim());
}

/**
 * Returns the non-completed status string if a synchronous Gemini Interactions envelope reports
 * any status other than `"completed"` (e.g. `"failed"`, `"cancelled"`, `"incomplete"`,
 * `"in_progress"`, `"queued"`, `"requires_action"`, `"requires_continuation"`).
 */
export function getGeminiInteractionFailureStatus(envelope: unknown): string | null {
  const status = (envelope as { status?: unknown } | null | undefined)?.status;
  if (typeof status !== 'string') {
    return null;
  }
  const trimmed = status.trim();
  if (trimmed.toLowerCase() === 'completed') {
    return null;
  }
  return trimmed.length > 0 ? trimmed : '(empty)';
}

/**
 * Extracts output text from a Gemini Interactions API response envelope (`steps[]`) matching
 * official SDK `output_text` semantics: the last consecutive run of `text` content blocks from
 * the trailing `model_output` steps (tolerating earlier `thought` steps with `signature` or tool
 * steps without concatenating stale intermediate output).
 * Returns `null` if `envelope.steps` is missing or not an array.
 */
export function extractInteractionsOutputText(envelope: unknown): string | null {
  const steps = (envelope as { steps?: unknown } | null | undefined)?.steps;
  if (!Array.isArray(steps)) {
    return null;
  }

  // Collect trailing `model_output` steps in chronological order.
  let firstTrailingModelOutput = steps.length;
  for (let i = steps.length - 1; i >= 0; i--) {
    const candidateStep = steps[i] as { type?: unknown } | null | undefined;
    if (candidateStep?.type === 'model_output') {
      firstTrailingModelOutput = i;
    } else {
      break;
    }
  }

  const trailingContent: unknown[] = [];
  for (let i = firstTrailingModelOutput; i < steps.length; i++) {
    const candidateStep = steps[i] as { content?: unknown } | null | undefined;
    if (Array.isArray(candidateStep?.content)) {
      for (const part of candidateStep.content) {
        trailingContent.push(part);
      }
    }
  }

  // Extract the last consecutive run of `text` blocks from the trailing `model_output` content.
  const reversedTextParts: string[] = [];
  let collecting = false;
  for (let i = trailingContent.length - 1; i >= 0; i--) {
    const candidatePart = trailingContent[i] as
      | { type?: unknown; text?: unknown }
      | null
      | undefined;
    if (candidatePart?.type === 'text' && typeof candidatePart.text === 'string') {
      collecting = true;
      reversedTextParts.push(candidatePart.text);
    } else if (collecting) {
      break;
    }
  }

  reversedTextParts.reverse();
  return reversedTextParts.join('').trim();
}

export function stripMarkdownJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i.exec(trimmed);
  return fenceMatch?.[1] !== undefined ? fenceMatch[1].trim() : trimmed;
}
