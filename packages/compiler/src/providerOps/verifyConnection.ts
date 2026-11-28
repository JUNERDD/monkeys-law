import { COMPILE_HTTP_MAX_RESPONSE_BYTES } from '@monkeys-law/shared';
import {
  ANTHROPIC_API_VERSION,
  DEFAULT_GEMINI_MODEL,
  GEMINI_API_REVISION,
  executeHardenedHttpRequest,
  extractInteractionsOutputText,
  getGeminiInteractionFailureStatus,
  getGeminiThinkingLevel,
  isDeprecatedGeminiModel,
  isGemini4Model,
  openCodeRequestHeaders,
  validateModelName,
  validateProviderUrl,
} from '../providers.js';
import {
  VERIFY_PROVIDER_TIMEOUT_MS,
  mapProviderOpError,
  resolveDefaultModel,
  validateProviderOpApiKey,
  type VerifyProviderConnectionParams,
  type VerifyProviderConnectionResult,
} from './common.js';

/**
 * Verifies live provider connectivity using a lightweight `"Reply OK."` request
 * (`max_tokens: 16`, no `response_format` constraint) over hardened SSRF-safe HTTP.
 * Never throws unhandled and never leaks API keys or raw upstream error bodies.
 */
export async function verifyProviderConnection(
  params: VerifyProviderConnectionParams,
): Promise<VerifyProviderConnectionResult> {
  const startedAt = performance.now();
  const secrets = params.apiKey.length > 0 ? [params.apiKey] : [];
  const rawModel =
    resolveDefaultModel(params.provider, params.baseUrl, params.model, params.presetId) ?? '';
  const elapsedMs = (): number => Math.max(0, Math.round(performance.now() - startedAt));

  try {
    const security = params.security ?? {};
    const endpoint = validateProviderUrl(
      params.provider,
      params.baseUrl,
      security,
      params.provider === 'gemini' ? rawModel || DEFAULT_GEMINI_MODEL : undefined,
    );

    if (params.provider === 'anthropic') {
      const oauthCheck = validateProviderOpApiKey(params.provider, params.apiKey, endpoint);
      if (oauthCheck?.errorCode === 'ANTHROPIC_OAUTH_TOKEN_FORBIDDEN') {
        return {
          ok: false,
          model: rawModel,
          latencyMs: elapsedMs(),
          ...oauthCheck,
        };
      }
    }

    if (rawModel.length === 0) {
      return {
        ok: false,
        model: '',
        latencyMs: 0,
        errorCode: 'INVALID_CONFIG',
        message: 'A model ID is required to verify this provider.',
      };
    }

    const validModel = validateModelName(rawModel, params.provider);
    if (params.provider === 'gemini' && isDeprecatedGeminiModel(validModel)) {
      return {
        ok: false,
        model: validModel,
        latencyMs: elapsedMs(),
        errorCode: 'INVALID_CONFIG',
        message: `Deprecated Gemini model "${validModel}" is no longer supported; use "${DEFAULT_GEMINI_MODEL}" or another Gemini 4 / 3.x model.`,
      };
    }

    const keyError = validateProviderOpApiKey(params.provider, params.apiKey, endpoint);
    if (keyError) {
      return {
        ok: false,
        model: validModel,
        latencyMs: elapsedMs(),
        ...keyError,
      };
    }

    let headers: Record<string, string>;
    let bodyJson: string;

    if (params.provider === 'gemini') {
      headers = {
        'content-type': 'application/json',
        'x-goog-api-key': params.apiKey,
        'Api-Revision': GEMINI_API_REVISION,
      };
      bodyJson = JSON.stringify({
        model: validModel,
        input: 'Reply OK.',
        store: false,
        stream: false,
        generation_config: {
          thinking_level: getGeminiThinkingLevel(validModel),
          max_output_tokens: 512,
        },
      });
    } else if (params.provider === 'anthropic') {
      headers = {
        'content-type': 'application/json',
        accept: 'application/json',
        'x-api-key': params.apiKey,
        'anthropic-version': ANTHROPIC_API_VERSION,
      };
      bodyJson = JSON.stringify({
        model: validModel,
        max_tokens: 16,
        messages: [{ role: 'user', content: 'Reply OK.' }],
      });
    } else {
      headers = {
        'content-type': 'application/json',
        ...(params.apiKey.length > 0 ? { authorization: `Bearer ${params.apiKey}` } : {}),
      };
      bodyJson = JSON.stringify({
        model: validModel,
        max_tokens: isGemini4Model(validModel) ? 512 : 16,
        messages: [{ role: 'user', content: 'Reply OK.' }],
      });
    }

    const bodyText = await executeHardenedHttpRequest({
      provider: params.provider,
      url: endpoint.endpointUrl,
      isLocalEndpoint: endpoint.isLocalEndpoint,
      method: 'POST',
      // A verification is its own one-message conversation, so it gets a fresh OpenCode session.
      headers: { ...openCodeRequestHeaders(endpoint), ...headers },
      bodyJson,
      timeoutMs: params.timeoutMs ?? VERIFY_PROVIDER_TIMEOUT_MS,
      maxResponseBytes: security.maxResponseBytes ?? COMPILE_HTTP_MAX_RESPONSE_BYTES,
      signal: params.signal,
      security,
      secrets,
      fetchImpl: params.fetchImpl,
    });

    let envelope: unknown;
    try {
      envelope = JSON.parse(bodyText);
    } catch {
      return {
        ok: false,
        model: validModel,
        latencyMs: elapsedMs(),
        errorCode: 'INVALID_RESPONSE_JSON',
        message: 'Provider returned malformed JSON during verification',
        httpStatus: 200,
      };
    }

    if (params.provider === 'gemini') {
      const failureStatus = getGeminiInteractionFailureStatus(envelope);
      const outputText = extractInteractionsOutputText(envelope);
      if (failureStatus !== null || outputText === null || outputText.length === 0) {
        return {
          ok: false,
          model: validModel,
          latencyMs: elapsedMs(),
          errorCode: 'INVALID_RESPONSE_JSON',
          message:
            failureStatus !== null
              ? `Gemini verification returned non-completed status "${failureStatus}"`
              : 'Gemini verification response missing non-empty model_output text',
          httpStatus: 200,
        };
      }
      return {
        ok: true,
        model: validModel,
        latencyMs: elapsedMs(),
        httpStatus: 200,
      };
    }

    const validEnvelope =
      params.provider === 'anthropic'
        ? Array.isArray((envelope as { content?: unknown })?.content)
        : Array.isArray((envelope as { choices?: unknown })?.choices);

    if (!validEnvelope) {
      return {
        ok: false,
        model: validModel,
        latencyMs: elapsedMs(),
        errorCode: 'INVALID_RESPONSE_JSON',
        message: 'Provider returned an unexpected verification response envelope',
        httpStatus: 200,
      };
    }

    return {
      ok: true,
      model: validModel,
      latencyMs: elapsedMs(),
      httpStatus: 200,
    };
  } catch (err: unknown) {
    const mapped = mapProviderOpError(err, secrets);
    return {
      ok: false,
      model: rawModel,
      latencyMs: elapsedMs(),
      ...mapped,
    };
  }
}
