import {
  COMPILE_GEMINI_MAX_OUTPUT_TOKENS,
  COMPILE_MAX_OUTPUT_TOKENS,
  isPrintableAsciiKey,
  resolveProviderDefaultModel,
  type LlmProvider,
} from '@monkeys-law/shared';
import { isGemini4Model, stripMarkdownJsonFence } from './geminiHelpers.js';
import { executeHardenedJsonPost } from './httpTransport.js';
import { openCodeRequestHeaders } from './opencodeHeaders.js';
import {
  DEFAULT_OPENAI_COMPAT_MODEL,
  ProviderRequestError,
  type LlmCompileRequest,
  type LlmProviderAdapter,
  type LlmProviderResponse,
  type ProviderSecurityConfig,
  type TransportFetchFn,
  type ValidatedProviderEndpoint,
} from './types.js';
import { validateModelName, validateProviderUrl } from './urlValidation.js';

// ---------------------------------------------------------------------------
// OpenAICompatibleAdapter (OpenAI / Groq / DeepSeek / OpenRouter / SiliconFlow / Ollama)
// ---------------------------------------------------------------------------

export interface OpenAICompatibleAdapterConfig {
  readonly apiKey: string;
  readonly model?: string;
  readonly baseUrl?: string;
  readonly presetId?: string;
  readonly security?: ProviderSecurityConfig;
  readonly fetchImpl?: TransportFetchFn;
}

export class OpenAICompatibleAdapter implements LlmProviderAdapter {
  readonly provider: LlmProvider = 'openai_compat';
  readonly model: string;
  private readonly apiKey: string;
  private readonly endpoint: ValidatedProviderEndpoint;
  private readonly security: ProviderSecurityConfig;
  private readonly fetchImpl: TransportFetchFn | undefined;

  constructor(config: OpenAICompatibleAdapterConfig) {
    this.security = config.security ?? {};
    this.endpoint = validateProviderUrl('openai_compat', config.baseUrl, this.security);
    const trimmedModel = config.model?.trim();
    const resolvedModel =
      trimmedModel && trimmedModel.length > 0
        ? trimmedModel
        : (resolveProviderDefaultModel({
            provider: 'openai_compat',
            presetId: config.presetId,
            baseUrl: config.baseUrl,
          }) ?? DEFAULT_OPENAI_COMPAT_MODEL);
    this.model = validateModelName(resolvedModel, 'openai_compat');

    if (!this.endpoint.isLocalEndpoint && !isPrintableAsciiKey(config.apiKey)) {
      throw new ProviderRequestError({
        kind: 'INVALID_CONFIG',
        provider: 'openai_compat',
        message: 'API key must be non-empty printable ASCII (1..512 chars)',
      });
    }
    if (config.apiKey.length > 0 && !isPrintableAsciiKey(config.apiKey)) {
      throw new ProviderRequestError({
        kind: 'INVALID_CONFIG',
        provider: 'openai_compat',
        message: 'API key must be printable ASCII (1..512 chars)',
      });
    }

    this.apiKey = config.apiKey;
    this.fetchImpl = config.fetchImpl;
  }

  async generateJson(request: LlmCompileRequest): Promise<LlmProviderResponse> {
    const gemini4 = isGemini4Model(this.model);
    const maxCap = gemini4 ? COMPILE_GEMINI_MAX_OUTPUT_TOKENS : COMPILE_MAX_OUTPUT_TOKENS;
    const maxTokens = Math.min(Math.max(128, request.maxOutputTokens ?? maxCap), maxCap);

    // Gemini 4 models (e.g. `google/gemini-4-hydrogen` on OpenRouter) reject deprecated
    // `temperature` and share thinking + output tokens, so omit `temperature` and use 8192 cap.
    const payload: Record<string, unknown> = {
      model: this.model,
      messages: [
        { role: 'system', content: request.systemPrompt },
        { role: 'user', content: request.userPrompt },
      ],
      max_tokens: maxTokens,
      ...(gemini4 ? {} : { temperature: 0.7 }),
      response_format: { type: 'json_object' },
    };

    const headers: Record<string, string> = {
      ...openCodeRequestHeaders(this.endpoint, request.sessionId),
      'content-type': 'application/json',
    };
    if (this.apiKey.length > 0) {
      headers['authorization'] = `Bearer ${this.apiKey}`;
    }

    const secrets = this.apiKey.length > 0 ? [this.apiKey] : [];
    const bodyText = await executeHardenedJsonPost({
      provider: 'openai_compat',
      endpoint: this.endpoint,
      headers,
      bodyJson: JSON.stringify(payload),
      timeoutMs: request.timeoutMs,
      signal: request.signal,
      security: this.security,
      secrets,
      fetchImpl: this.fetchImpl,
    });

    let envelope: unknown;
    try {
      envelope = JSON.parse(bodyText);
    } catch {
      throw new ProviderRequestError({
        kind: 'INVALID_RESPONSE_JSON',
        provider: 'openai_compat',
        httpStatus: 200,
        message: 'OpenAI-compatible provider returned malformed JSON envelope',
        secretsToRedact: secrets,
      });
    }

    const choices = (envelope as { choices?: unknown })?.choices;
    const first = Array.isArray(choices) ? choices[0] : undefined;
    const content = (first as { message?: { content?: unknown } } | undefined)?.message?.content;

    let rawContent = '';
    if (typeof content === 'string') {
      rawContent = content.trim();
    } else if (Array.isArray(content)) {
      rawContent = content
        .map((part) =>
          typeof (part as { text?: unknown })?.text === 'string'
            ? (part as { text: string }).text
            : '',
        )
        .join('')
        .trim();
    }

    if (rawContent.length === 0) {
      throw new ProviderRequestError({
        kind: 'INVALID_RESPONSE_JSON',
        provider: 'openai_compat',
        httpStatus: 200,
        message: 'OpenAI-compatible response missing message content',
        secretsToRedact: secrets,
      });
    }

    return {
      httpStatus: 200,
      rawText: stripMarkdownJsonFence(rawContent),
    };
  }
}
