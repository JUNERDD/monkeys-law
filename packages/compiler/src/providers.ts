import { AnthropicMessagesAdapter } from './providers/anthropicAdapter.js';
import { GeminiFlashAdapter } from './providers/geminiAdapter.js';
import { OpenAICompatibleAdapter } from './providers/openaiAdapter.js';
import type { LlmProviderAdapter, ProviderAdapterConfig } from './providers/types.js';

export {
  ALLOWED_LOCAL_OLLAMA_URLS,
  ANTHROPIC_API_VERSION,
  COMPILED_MOD_JSON_SCHEMA,
  DEFAULT_ANTHROPIC_BASE_URL,
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENAI_COMPAT_BASE_URL,
  DEFAULT_OPENAI_COMPAT_MODEL,
  GEMINI_APEX_FORGE_MODEL,
  GEMINI_API_ORIGIN,
  GEMINI_API_REVISION,
  GEMINI_BANTER_MODEL,
  GEMINI_INTERACTIONS_BETA_PATH,
  GEMINI_INTERACTIONS_PATH,
  ProviderRequestError,
  redactSecrets,
  type DnsLookupCallback,
  type DnsLookupFn,
  type GeminiApiVersion,
  type LlmCompileRequest,
  type LlmProviderAdapter,
  type LlmProviderResponse,
  type LlmTaskTier,
  type ProviderAdapterConfig,
  type ProviderErrorKind,
  type ProviderRequestErrorOptions,
  type ProviderSecurityConfig,
  type TransportFetchFn,
  type ValidatedProviderEndpoint,
} from './providers/types.js';

export {
  extractInteractionsOutputText,
  getGeminiInteractionFailureStatus,
  getGeminiThinkingLevel,
  isDeprecatedGeminiModel,
  isGemini4Model,
  resolveGeminiTaskModel,
} from './providers/geminiHelpers.js';

export { createSsrfSafeLookup, isGlobalUnicastIp } from './providers/ssrf.js';

export { validateModelName, validateProviderUrl } from './providers/urlValidation.js';

export { isOpenCodeEndpoint, openCodeRequestHeaders } from './providers/opencodeHeaders.js';

export { anthropicModelSupportsTemperature } from './providers/anthropicCompat.js';

export {
  executeHardenedHttpRequest,
  readBoundedResponseBody,
  type HardenedHttpRequestParams,
} from './providers/httpTransport.js';

export {
  GeminiFlashAdapter,
  GeminiInteractionsAdapter,
  type GeminiFlashAdapterConfig,
} from './providers/geminiAdapter.js';

export {
  OpenAICompatibleAdapter,
  type OpenAICompatibleAdapterConfig,
} from './providers/openaiAdapter.js';

export {
  AnthropicMessagesAdapter,
  type AnthropicMessagesAdapterConfig,
} from './providers/anthropicAdapter.js';

export function createLlmProviderAdapter(config: ProviderAdapterConfig): LlmProviderAdapter {
  if (config.provider === 'gemini') {
    return new GeminiFlashAdapter({
      apiKey: config.apiKey,
      model: config.model,
      baseUrl: config.baseUrl,
      security: config.security,
      fetchImpl: config.fetchImpl,
    });
  }
  if (config.provider === 'anthropic') {
    return new AnthropicMessagesAdapter({
      apiKey: config.apiKey,
      model: config.model,
      baseUrl: config.baseUrl,
      presetId: config.presetId,
      security: config.security,
      fetchImpl: config.fetchImpl,
    });
  }
  return new OpenAICompatibleAdapter({
    apiKey: config.apiKey,
    model: config.model,
    baseUrl: config.baseUrl,
    presetId: config.presetId,
    security: config.security,
    fetchImpl: config.fetchImpl,
  });
}
