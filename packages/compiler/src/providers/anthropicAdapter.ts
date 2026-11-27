import {
  ANTHROPIC_OAUTH_TOKEN_ERROR,
  COMPILE_MAX_OUTPUT_TOKENS,
  isAnthropicOAuthToken,
  isPrintableAsciiKey,
  resolveProviderDefaultModel,
  type LlmProvider,
} from '@monkeys-law/shared';
import { anthropicModelSupportsTemperature } from './anthropicCompat.js';
import { stripMarkdownJsonFence } from './geminiHelpers.js';
import { executeHardenedJsonPost } from './httpTransport.js';
import { openCodeRequestHeaders } from './opencodeHeaders.js';
import {
  ANTHROPIC_API_VERSION,
  DEFAULT_ANTHROPIC_MODEL,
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
// AnthropicMessagesAdapter (Anthropic / MiniMax / Custom Anthropic-Compatible)
// ---------------------------------------------------------------------------

export interface AnthropicMessagesAdapterConfig {
  readonly apiKey: string;
  readonly model?: string;
  readonly baseUrl?: string;
  readonly presetId?: string;
  readonly security?: ProviderSecurityConfig;
  readonly fetchImpl?: TransportFetchFn;
}

export class AnthropicMessagesAdapter implements LlmProviderAdapter {
  readonly provider: LlmProvider = 'anthropic';
  readonly model: string;
  private readonly apiKey: string;
  private readonly endpoint: ValidatedProviderEndpoint;
  private readonly security: ProviderSecurityConfig;
  private readonly fetchImpl: TransportFetchFn | undefined;

  constructor(config: AnthropicMessagesAdapterConfig) {
    if (!isPrintableAsciiKey(config.apiKey)) {
      throw new ProviderRequestError({
        kind: 'INVALID_CONFIG',
        provider: 'anthropic',
        message: 'Anthropic apiKey must be non-empty printable ASCII (1..512 chars)',
      });
    }
    if (isAnthropicOAuthToken(config.apiKey)) {
      throw new ProviderRequestError({
        kind: 'INVALID_CONFIG',
        provider: 'anthropic',
        message: ANTHROPIC_OAUTH_TOKEN_ERROR,
      });
    }
    this.apiKey = config.apiKey;
    this.security = config.security ?? {};
    this.endpoint = validateProviderUrl('anthropic', config.baseUrl, this.security);
    const trimmedModel = config.model?.trim();
    const resolvedModel =
      trimmedModel && trimmedModel.length > 0
        ? trimmedModel
        : (resolveProviderDefaultModel({
            provider: 'anthropic',
            presetId: config.presetId,
            baseUrl: config.baseUrl,
          }) ?? DEFAULT_ANTHROPIC_MODEL);
    this.model = validateModelName(resolvedModel, 'anthropic');
    this.fetchImpl = config.fetchImpl;
  }

  async generateJson(request: LlmCompileRequest): Promise<LlmProviderResponse> {
    const maxTokens = Math.min(
      Math.max(128, request.maxOutputTokens ?? COMPILE_MAX_OUTPUT_TOKENS),
      COMPILE_MAX_OUTPUT_TOKENS,
    );

    const payload = {
      model: this.model,
      max_tokens: maxTokens,
      // Newer Claude models (e.g. OpenCode's default claude-haiku-5-5) reject `temperature`.
      ...(anthropicModelSupportsTemperature(this.model) ? { temperature: 0.7 } : {}),
      system: request.systemPrompt,
      messages: [{ role: 'user', content: request.userPrompt }],
    };

    const bodyText = await executeHardenedJsonPost({
      provider: 'anthropic',
      endpoint: this.endpoint,
      headers: {
        ...openCodeRequestHeaders(this.endpoint, request.sessionId),
        'content-type': 'application/json',
        accept: 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': ANTHROPIC_API_VERSION,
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
        provider: 'anthropic',
        httpStatus: 200,
        message: 'Anthropic returned malformed JSON envelope',
        secretsToRedact: [this.apiKey],
      });
    }

    const content = (envelope as { content?: unknown })?.content;
    if (!Array.isArray(content)) {
      throw new ProviderRequestError({
        kind: 'INVALID_RESPONSE_JSON',
        provider: 'anthropic',
        httpStatus: 200,
        message: 'Anthropic response missing content blocks',
        secretsToRedact: [this.apiKey],
      });
    }

    const rawContent = content
      .map((block) => {
        const candidate = block as { type?: unknown; text?: unknown } | null | undefined;
        return candidate?.type === 'text' && typeof candidate.text === 'string'
          ? candidate.text
          : '';
      })
      .join('')
      .trim();

    if (rawContent.length === 0) {
      throw new ProviderRequestError({
        kind: 'INVALID_RESPONSE_JSON',
        provider: 'anthropic',
        httpStatus: 200,
        message: 'Anthropic response contained empty text content',
        secretsToRedact: [this.apiKey],
      });
    }

    return {
      httpStatus: 200,
      rawText: stripMarkdownJsonFence(rawContent),
    };
  }
}
