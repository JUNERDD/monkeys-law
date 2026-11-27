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
const GEMINI_FAILED_INTERACTION_STATUSES = new Set<string>(['failed', 'cancelled', 'incomplete']);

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
 * reject `"minimal"` and require at least `"low"`. Only `gemini-3.5-flash-lite` uses `"minimal"`.
 */
export function getGeminiThinkingLevel(model: string): 'minimal' | 'low' {
  return model.trim().toLowerCase() === 'gemini-3.5-flash-lite' ? 'minimal' : 'low';
}

/** Returns true when a model ID targets the Gemini 4 family (direct or via gateway like OpenRouter). */
export function isGemini4Model(model: string): boolean {
  return GEMINI_4_MODEL_RE.test(model.trim());
}

/** Returns the terminal failure status string if a Gemini Interactions envelope did not complete cleanly. */
export function getGeminiInteractionFailureStatus(envelope: unknown): string | null {
  const status = (envelope as { status?: unknown } | null | undefined)?.status;
  if (typeof status === 'string' && GEMINI_FAILED_INTERACTION_STATUSES.has(status)) {
    return status;
  }
  return null;
}

/**
 * Extracts concatenated output text from a Gemini Interactions API response envelope (`steps[]`).
 * Returns `null` if `envelope.steps` is missing or not an array.
 */
export function extractInteractionsOutputText(envelope: unknown): string | null {
  const steps = (envelope as { steps?: unknown } | null | undefined)?.steps;
  if (!Array.isArray(steps)) {
    return null;
  }

  const textParts: string[] = [];
  for (const step of steps) {
    const candidateStep = step as { type?: unknown; content?: unknown } | null | undefined;
    if (candidateStep?.type !== 'model_output' || !Array.isArray(candidateStep.content)) {
      continue;
    }
    for (const part of candidateStep.content) {
      const candidatePart = part as { type?: unknown; text?: unknown } | null | undefined;
      if (candidatePart?.type === 'text' && typeof candidatePart.text === 'string') {
        textParts.push(candidatePart.text);
      }
    }
  }

  return textParts.join('').trim();
}

export function stripMarkdownJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i.exec(trimmed);
  return fenceMatch?.[1] !== undefined ? fenceMatch[1].trim() : trimmed;
}
