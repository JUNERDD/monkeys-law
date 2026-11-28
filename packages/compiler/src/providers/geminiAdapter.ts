import {
  COMPILE_GEMINI_MAX_OUTPUT_TOKENS,
  isPrintableAsciiKey,
  type LlmProvider,
} from '@monkeys-law/shared';
import {
  extractInteractionsOutputText,
  getGeminiInteractionFailureStatus,
  getGeminiThinkingLevel,
  isDeprecatedGeminiModel,
  resolveGeminiTaskModel,
  stripMarkdownJsonFence,
} from './geminiHelpers.js';
import { executeHardenedJsonPost } from './httpTransport.js';
import {
  COMPILED_MOD_JSON_SCHEMA,
  DEFAULT_GEMINI_MODEL,
  GEMINI_API_ORIGIN,
  GEMINI_API_REVISION,
  GEMINI_INTERACTIONS_BETA_PATH,
  ProviderRequestError,
  type GeminiApiVersion,
  type LlmCompileRequest,
  type LlmProviderAdapter,
  type LlmProviderResponse,
  type ProviderSecurityConfig,
  type TransportFetchFn,
  type ValidatedProviderEndpoint,
} from './types.js';
import { validateModelName, validateProviderUrl } from './urlValidation.js';

// ---------------------------------------------------------------------------
// GeminiFlashAdapter / GeminiInteractionsAdapter
// (GA Interactions API `/v1/interactions` or opt-in `/v1beta/interactions`,
//  Hardcoded Google Origin, `x-goog-api-key` ONLY, `store: false` by default)
// ---------------------------------------------------------------------------

export interface GeminiFlashAdapterConfig {
  readonly apiKey: string;
  readonly model?: string;
  /** Always rejected if provided; included in type so callers get explicit validation. */
  readonly baseUrl?: string;
  /** Interactions API version: GA `'v1'` (default) or `'v1beta'` opt-in on the fixed Google origin. */
  readonly apiVersion?: GeminiApiVersion;
  /** Whether Google may retain the interaction server-side (1d free / 55d paid). Defaults strictly to `false`. */
  readonly store?: boolean;
  readonly security?: ProviderSecurityConfig;
  readonly fetchImpl?: TransportFetchFn;
}

export class GeminiFlashAdapter implements LlmProviderAdapter {
  readonly provider: LlmProvider = 'gemini';
  readonly model: string;
  readonly apiVersion: GeminiApiVersion;
  private readonly apiKey: string;
  private readonly store: boolean;
  private readonly endpoint: ValidatedProviderEndpoint;
  private readonly security: ProviderSecurityConfig;
  private readonly fetchImpl: TransportFetchFn | undefined;

  constructor(config: GeminiFlashAdapterConfig) {
    if (!isPrintableAsciiKey(config.apiKey)) {
      throw new ProviderRequestError({
        kind: 'INVALID_CONFIG',
        provider: 'gemini',
        message: 'Gemini apiKey must be non-empty printable ASCII (1..512 chars)',
      });
    }
    const apiVersion = config.apiVersion ?? 'v1';
    if (apiVersion !== 'v1' && apiVersion !== 'v1beta') {
      throw new ProviderRequestError({
        kind: 'INVALID_CONFIG',
        provider: 'gemini',
        message: "Gemini apiVersion must be 'v1' or 'v1beta'",
      });
    }
    this.apiKey = config.apiKey;
    this.apiVersion = apiVersion;
    this.store = config.store === true;
    this.model = validateModelName(config.model ?? DEFAULT_GEMINI_MODEL, 'gemini');
    if (isDeprecatedGeminiModel(this.model)) {
      throw new ProviderRequestError({
        kind: 'INVALID_CONFIG',
        provider: 'gemini',
        message: `Deprecated Gemini model "${this.model}" is no longer supported; use "${DEFAULT_GEMINI_MODEL}" or another Gemini 4 / 3.x model.`,
      });
    }
    this.security = config.security ?? {};
    const validatedEndpoint = validateProviderUrl(
      'gemini',
      config.baseUrl,
      this.security,
      this.model,
    );
    this.endpoint =
      apiVersion === 'v1beta'
        ? {
            ...validatedEndpoint,
            endpointUrl: `${GEMINI_API_ORIGIN}${GEMINI_INTERACTIONS_BETA_PATH}`,
          }
        : validatedEndpoint;
    this.fetchImpl = config.fetchImpl;
  }

  async generateJson(request: LlmCompileRequest): Promise<LlmProviderResponse> {
    const maxOutputTokens = Math.min(
      Math.max(256, request.maxOutputTokens ?? COMPILE_GEMINI_MAX_OUTPUT_TOKENS),
      COMPILE_GEMINI_MAX_OUTPUT_TOKENS,
    );

    const effectiveModel = resolveGeminiTaskModel(this.model, request.taskTier);

    // GA Gemini Interactions API payload:
    // - No temperature / top_p / top_k / thinkingConfig.thinkingBudget (deprecated/rejected on Gemini 4)
    // - thinking_level: 'low' on Gemini 4 & 3.1 Flash-Lite ('minimal' is only valid on gemini-3.5-flash-lite)
    // - store: false by default (zero server retention of player wishes unless explicitly opted in), stream: false
    // - top-level response_format enforcing exact JSON Schema
    const payload = {
      model: effectiveModel,
      system_instruction: request.systemPrompt,
      input: request.userPrompt,
      store: this.store,
      stream: false,
      generation_config: {
        thinking_level: getGeminiThinkingLevel(effectiveModel),
        max_output_tokens: maxOutputTokens,
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: request.responseJsonSchema ?? COMPILED_MOD_JSON_SCHEMA,
      },
    };

    // STRICT: Always send `x-goog-api-key` + `Api-Revision` headers, NEVER `?key=` query param
    const bodyText = await executeHardenedJsonPost({
      provider: 'gemini',
      endpoint: this.endpoint,
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': this.apiKey,
        'Api-Revision': GEMINI_API_REVISION,
      },
      bodyJson: JSON.stringify(payload),
      timeoutMs: request.timeoutMs,
      signal: request.signal,
      security: this.security,
      secrets: [this.apiKey],
      fetchImpl: this.fetchImpl,
    });

    let envelope: unknown;
    try {
      envelope = JSON.parse(bodyText);
    } catch {
      throw new ProviderRequestError({
        kind: 'INVALID_RESPONSE_JSON',
        provider: 'gemini',
        httpStatus: 200,
        message: 'Gemini returned malformed JSON envelope',
        secretsToRedact: [this.apiKey],
      });
    }

    const failureStatus = getGeminiInteractionFailureStatus(envelope);
    if (failureStatus !== null) {
      throw new ProviderRequestError({
        kind: 'INVALID_RESPONSE_JSON',
        provider: 'gemini',
        httpStatus: 200,
        message: `Gemini Interactions returned non-completed status "${failureStatus}"`,
        secretsToRedact: [this.apiKey],
      });
    }

    const rawContent = extractInteractionsOutputText(envelope);
    if (rawContent === null) {
      throw new ProviderRequestError({
        kind: 'INVALID_RESPONSE_JSON',
        provider: 'gemini',
        httpStatus: 200,
        message: 'Gemini Interactions response missing steps array',
        secretsToRedact: [this.apiKey],
      });
    }

    if (rawContent.length === 0) {
      throw new ProviderRequestError({
        kind: 'INVALID_RESPONSE_JSON',
        provider: 'gemini',
        httpStatus: 200,
        message: 'Gemini Interactions response contained empty model_output text',
        secretsToRedact: [this.apiKey],
      });
    }

    return {
      httpStatus: 200,
      rawText: stripMarkdownJsonFence(rawContent),
    };
  }
}

export const GeminiInteractionsAdapter = GeminiFlashAdapter;
